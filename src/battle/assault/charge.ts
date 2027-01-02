/**
 * Khí thế và Xung phong, có ở mọi trận trên sân làng trừ Đấu người chơi và Đánh thử (`raid.noCharge`), vì bên giữ làng ở đó vắng mặt.
 * Hạ địch hay phá làng thì thanh Khí thế của phe mình đầy dần, đồng đội ngã cũng làm đầy thêm một đoạn. Đầy rồi thì Xung phong:
 * cả phe hô lớn, địch ở sát bên bị hất lùi và choáng, ai đang bị choáng hay bị trói thì thoát ra, chiêu 1 và chiêu 2 của mọi tướng
 * hồi xong ngay, rồi tất cả chạy nhanh hơn, đánh nhanh và mạnh hơn trong vài giây.
 *
 * Thống lĩnh, Phó tướng và lính nhận cùng một mức. Người chơi tự bấm; bật Tự chiêu thì máy bấm giúp. Ở Thử trận phe đỏ cũng có
 * Khí thế, tính giống hệt, và tự dùng khi đầy. Số đo ở `CHARGE` trong config/field.ts.
 */
import { isBossId } from '../../config/bosses';
import { applyMark } from '../../config/counters';
import { CHARGE, type FieldSide } from '../../config/field';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import { defenseKitOf } from '../heroes/defenseKit';
import type { AssaultSim } from './AssaultSim';
import { targetId } from './defenders';
import { fielded } from './field';
import { tilesBetween } from './grid';

interface SideCharge {
  /** 0..CHARGE.max. */
  gauge: number;
  /** Đang Xung phong tới mốc này. */
  until: number;
  /** Phần đáng giá còn lại của phe kia ở nhịp trước. */
  seen: number;
  /** Số người của phe này ở nhịp trước: bớt đi nghĩa là có người vừa ngã. */
  heroes: number;
  troops: number;
}

export interface ChargeState {
  /** Phe nào không có Khí thế thì null. */
  readonly sides: Record<FieldSide, SideCharge | null>;
  /** Hạ trọn một người thì phe kia được bao nhiêu Khí thế, theo mã mục tiêu. */
  readonly worth: Map<number, number>;
  tickAt: number;
}

const other = (side: FieldSide): FieldSide => (side === 'ally' ? 'enemy' : 'ally');
const fresh = (): SideCharge => ({ gauge: CHARGE.start, until: 0, seen: 0, heroes: 0, troops: 0 });

/** `both`: phe địch cũng có Khí thế (Thử trận). */
export const newCharge = (both: boolean): ChargeState => ({ sides: { ally: fresh(), enemy: both ? fresh() : null }, worth: new Map(), tickAt: 0 });

const isLead = (f: GuardFoe): boolean => ('kind' in f ? f.hero !== null || !!f.guard || isBossId(f.beast) : true);

/**
 * Ghi giá của những người vừa ra sân, chia theo máu. Cả nhóm đáng `total`; không ghi thì đáng `CHARGE.pack`, nhóm có boss hay
 * tướng thì đáng hơn theo phần máu của họ.
 */
export function enroll(sim: AssaultSim, side: FieldSide, list: readonly GuardFoe[], total?: number): void {
  const ch = sim.charge;
  const gain = ch?.sides[other(side)];
  const hp = list.reduce((s, f) => s + f.maxHp, 0);
  if (!ch || !gain || !hp) return;
  const lead = list.reduce((s, f) => s + (isLead(f) ? f.maxHp : 0), 0) / hp;
  const sum = total ?? CHARGE.pack + (CHARGE.leadPack - CHARGE.pack) * lead;
  for (const f of list) ch.worth.set(targetId(f), (sum * f.maxHp) / hp);
  gain.seen += sum;
}

/** Đánh làng: ghi giá của ngôi làng, xem `CHARGE.village`. */
export function enrollVillage(sim: AssaultSim): void {
  const gain = sim.charge?.sides.ally;
  if (!gain || !sim.buildings.length) return;
  const half = CHARGE.village / 2;
  enroll(sim, 'enemy', fielded(sim, 'enemy'), half);
  for (const b of sim.buildings) sim.charge!.worth.set(b.unit.id, half / sim.buildings.length);
  gain.seen += half;
}

/** Thứ phe `side` phải hạ: người của phe kia, và cả công trình khi người chơi đi đánh làng. */
function prey(sim: AssaultSim, side: FieldSide): GuardFoe[] {
  const out = fielded(sim, other(side));
  if (side === sim.raidSide) for (const b of sim.buildings) if (!b.gone) out.push(b.unit);
  return out;
}

/** Chỗ của một mục tiêu. Điểm đứng của công trình bị dời theo người đang nhìn nó, nên lấy tâm. */
const placeOf = (sim: AssaultSim, f: GuardFoe): { x: number; y: number } => sim.buildings[('kind' in f ? sim.buildingIds.get(f.id) : undefined) ?? -1] ?? f;

/** Tướng đổi chỗ cầm lái thì máu hai người đổi cho nhau, nên mọi tướng phe mình phải đáng giá bằng nhau. */
export function enrollAllies(sim: AssaultSim): void {
  const list = fielded(sim, 'ally');
  enroll(sim, 'ally', list);
  const { worth } = sim.charge!;
  const heroes = list.filter(isLead);
  const each = heroes.reduce((s, f) => s + (worth.get(targetId(f)) ?? 0), 0) / Math.max(1, heroes.length);
  for (const f of heroes) if (worth.has(targetId(f))) worth.set(targetId(f), each);
}

const value = (sim: AssaultSim, f: GuardFoe): number => (sim.charge!.worth.get(targetId(f)) ?? 0) * (Math.max(0, f.hp) / f.maxHp);

export const charging = (sim: AssaultSim, side: FieldSide): boolean => sim.time < (sim.charge?.sides[side]?.until ?? 0);

/** Thanh Khí thế cho bảng trận: đầy bao nhiêu (0..1), bấm được chưa, đang Xung phong thì còn bao lâu (ms). */
export function chargeInfo(sim: AssaultSim, side: FieldSide = 'ally'): { fill: number; ready: boolean; left: number } | null {
  const s = sim.charge?.sides[side];
  if (!s) return null;
  const left = Math.max(0, s.until - sim.time);
  return { fill: s.gauge / CHARGE.max, ready: s.gauge >= CHARGE.max && !left, left };
}

/** Địch ở sát bên bị tiếng hô hất ra xa người gần nhất. Boss, tướng và công trình đứng yên; phe đang Xung phong thì không sợ. */
function shout(sim: AssaultSim, side: FieldSide, ours: readonly GuardFoe[]): void {
  if (charging(sim, other(side))) return;
  for (const u of sim.units as DefenseUnit[]) {
    if (!u.alive || u.side === side || !sim.controllable(u)) continue;
    let near: GuardFoe | null = null;
    let d: number = CHARGE.shoutTiles;
    for (const f of ours) {
      const t = tilesBetween(f.x, f.y, u.x, u.y);
      if (t >= d) continue;
      d = t;
      near = f;
    }
    if (!near) continue;
    const dx = u.x - near.x || (side === 'ally' ? 1 : -1);
    const dy = u.y - near.y;
    const len = Math.hypot(dx, dy) || 1;
    const push = CHARGE.pushPx * (1 - (0.5 * d) / CHARGE.shoutTiles);
    sim.pushUnit(u, (dx / len) * push, (dy / len) * push * 0.6);
    u.stunnedUntil = Math.max(u.stunnedUntil, sim.time + CHARGE.stunMs);
  }
}

/** Chiêu 1 và chiêu 2 của một tướng hồi xong ngay. */
function freshen(sim: AssaultSim, f: GuardFoe): void {
  const now = sim.time;
  const g = 'kind' in f ? f.guard : f;
  const cd = g && ('cd' in g ? g.cd : g.skillCd);
  if (g && cd) {
    for (const slot of [1, 2]) if (cd[slot]) cd[slot] = Math.min(cd[slot], now);
    g.nextAssist = Math.min(g.nextAssist, now);
    return;
  }
  const st = sim.cmdState;
  if (!st || f !== sim.commander) return;
  for (const k of defenseKitOf(st.heroId).quick ?? (['skill1', 'skill2'] as const)) st.cooldowns[k] = Math.min(st.cooldowns[k], now);
  st.dashCdEnd = Math.min(st.dashCdEnd, now);
}

/** Xung phong. Trả về false khi chưa đầy Khí thế, đang Xung phong, hoặc không còn ai. */
export function startCharge(sim: AssaultSim, side: FieldSide): boolean {
  const s = sim.charge?.sides[side];
  if (!s || s.gauge < CHARGE.max || sim.time < s.until) return false;
  const ours = fielded(sim, side);
  if (!ours.length) return false;
  s.gauge = 0;
  s.until = sim.time + CHARGE.ms;
  for (const f of ours) {
    f.stunnedUntil = f.rootedUntil = f.chillUntil = 0;
    if ('kind' in f) f.slowedUntil = 0;
    applyMark(f, 'rally', s.until);
    if (isLead(f)) freshen(sim, f);
  }
  shout(sim, side, ours);
  const n = ours.length;
  sim.raidQueue.push({ type: 'charge', t: sim.time, side, x: ours.reduce((a, f) => a + f.x, 0) / n, y: ours.reduce((a, f) => a + f.y, 0) / n });
  return true;
}

/** Một đợt địch ở trận này đáng giá bao nhiêu. Ngôi làng thì coi như tám đợt. */
const packWorth = (sim: AssaultSim): number => (sim.raid.tide ? CHARGE.tide : sim.hold ? CHARGE.pack : CHARGE.village / 8);

/** Máy bấm giúp khi trước mặt có cả nhóm địch, hoặc có boss hay tướng, chứ không phí vào vài con sót lại. */
function worthIt(sim: AssaultSim, side: FieldSide): boolean {
  const ours = fielded(sim, side);
  let sum = 0;
  for (const e of prey(sim, side)) {
    const at = placeOf(sim, e);
    if (!ours.some((f) => tilesBetween(f.x, f.y, at.x, at.y) <= CHARGE.nearTiles)) continue;
    if (isLead(e) && e.hp > e.maxHp * 0.12) return true;
    sum += value(sim, e);
  }
  return sum >= packWorth(sim) * CHARGE.crowd;
}

export function tickCharge(sim: AssaultSim): void {
  const ch = sim.charge;
  if (!ch || sim.time < ch.tickAt) return;
  const dt = CHARGE.everyMs;
  ch.tickAt = sim.time + dt;
  for (const side of ['ally', 'enemy'] as const) {
    const s = ch.sides[side];
    if (!s) continue;
    const ours = fielded(sim, side);
    const heroes = ours.reduce((n, f) => n + (isLead(f) ? 1 : 0), 0);
    const troops = ours.length - heroes;
    const left = prey(sim, side).reduce((sum, f) => sum + value(sim, f), 0);
    let gain = Math.max(0, s.seen - left) + (CHARGE.perSecond * dt) / 1000;
    gain += Math.max(0, s.heroes - heroes) * CHARGE.heroFall + Math.max(0, s.troops - troops) * CHARGE.troopFall;
    Object.assign(s, { seen: left, heroes, troops });
    // Đang Xung phong thì thanh đứng yên, để hai lần Xung phong không dính vào nhau. Ai ra sân lúc này cũng được Chiến ý.
    if (sim.time >= s.until) s.gauge = Math.min(CHARGE.max, s.gauge + gain);
    else for (const f of ours) applyMark(f, 'rally', s.until);
    if (s.gauge >= CHARGE.max && (side === 'enemy' || sim.autoSkill) && worthIt(sim, side)) startCharge(sim, side);
  }
}

/** Thời gian ngưng (tuyệt kỹ của Kael): lùi mốc hết Xung phong. */
export function shiftCharge(sim: AssaultSim, dt: number): void {
  const ch = sim.charge;
  if (!ch) return;
  ch.tickAt += dt;
  for (const s of Object.values(ch.sides)) if (s?.until) s.until += dt;
}
