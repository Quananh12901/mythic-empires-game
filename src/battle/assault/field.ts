/**
 * Trận trực diện trên sân trống: hai phe đứng hai bên, vào trận là cùng lao vào nhau. Không nhà, không tường, không ai hồi
 * sinh; bên nào hết quân trước thì thua. Luật và số đo sân ở config/field.ts, từng ải lấy quân ở fieldSides.ts.
 *
 * Người và quái dùng nguyên lối đánh sẵn có: phe mình như người giữ làng (heroes.ts, defenders.ts), phe địch như kẻ đổ bộ
 * (troops.ts, waves.ts), boss và vùng chiêu như ở Thú triều (tideBoss.ts, zones.ts). File này lo đợt quân và lúc khép trận.
 */
import { isBossId } from '../../config/bosses';
import { FIELD, HORDE, spotTile, type FieldSide } from '../../config/field';
import type { ForestUnitId } from '../../config/forest';
import type { BeastId } from '../../config/tide';
import type { HeroId } from '../../config/heroes';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { spawnBeast, willRise } from './beasts';
import { enroll, enrollAllies } from './charge';
import { spawnSoldier } from './defenders';
import { toField } from './grid';
import { raise, tallyFallen } from './tide';
import { spawnBoss } from './tideBoss';

export interface FieldStats {
  hp: number;
  atk: number;
  def: number;
}

/** Quái đứng sẵn trên sân, đã tính xong máu và sức đánh. */
export interface FieldBeast extends FieldStats {
  id: ForestUnitId;
  along: number;
  across: number;
}

/** Lính địch. `hp`, `atk`: hệ số nhân. */
export interface FieldTroop {
  kind: number;
  level: number;
  /** Phần trăm sức mạnh cộng thêm từ Lò rèn. */
  power?: number;
  hp?: number;
  atk?: number;
  along: number;
  across: number;
}

export interface FieldHero {
  heroId: HeroId;
  level: number;
  hp?: number;
  atk?: number;
  def?: number;
  along: number;
  across: number;
}

export interface FieldWave {
  beasts?: readonly FieldBeast[];
  troops?: readonly FieldTroop[];
  heroes?: readonly FieldHero[];
  /** Tướng của người chơi hồi chừng này máu trước khi đợt này ra. Thiếu thì theo mức chung `FIELD.waveHeal`. */
  heal?: number;
  /** Đợt trước còn chừng này phần quân thì đợt này đã kéo tới. Thiếu thì chờ quét sạch. */
  rush?: number;
}

export interface FieldSpec {
  /** Hướng của phe địch (radian theo ô lưới), xem `fieldAngle`. */
  angle: number;
  /** Cấp của trận. */
  level: number;
  timeMs: number;
  waves: readonly FieldWave[];
  /** Sức của quái mà boss gọi thêm. */
  call?: Partial<Record<BeastId, FieldStats>>;
  /** Hết giờ thì bên còn nhiều máu hơn thắng (Thử trận). Không có thì hết giờ là thua. */
  even?: true;
  /** Phe mình không có tướng, chỉ có lính. */
  noHero?: true;
}

export interface FieldState {
  readonly spec: FieldSpec;
  /** Số đợt đã ra sân. */
  wave: number;
  /** Lúc đợt kế tiếp ra; 0 là chưa hẹn. */
  nextAt: number;
  /** Số địch trên sân lúc đợt gần nhất vừa ra, để biết khi nào đợt đó sắp hết. */
  sent: number;
  /** Lúc đợt gần nhất vừa ra. */
  sentAt: number;
  /** Từ lúc nào một bên đã hết quân; 0 là cả hai còn. */
  doneAt: number;
  /** Tổng máu từng phe đã đưa ra sân, để vẽ thanh so sức. */
  full: Record<FieldSide, number>;
}

export const newField = (spec: FieldSpec): FieldState => ({ spec, wave: 0, nextAt: 0, sent: 0, sentAt: 0, doneAt: 0, full: { ally: 0, enemy: 0 } });

const fighter = (u: DefenseUnit): boolean => u.alive && !u.shiki;

/** Người còn đánh được của một phe, không kể thức thần, phân thân và công trình. */
export function fielded(sim: AssaultSim, side: FieldSide): GuardFoe[] {
  const out: GuardFoe[] = sim.units.filter((u) => u.side === side && fighter(u) && !sim.structs.has(u.id));
  if (side === 'ally') for (const a of sim.allyHeroes) if (a.alive) out.push(a);
  return out;
}

/** Tổng máu còn lại của một phe chia cho tổng máu phe đó đã đưa ra sân, 0..1. */
export function strength(sim: AssaultSim, side: FieldSide): number {
  const { full } = sim.field!;
  return full[side] ? Math.max(0, Math.min(1, fielded(sim, side).reduce((s, f) => s + Math.max(0, f.hp), 0) / full[side])) : 0;
}

/** Phe mình quay sang phải, phe địch quay sang trái: ở cả màn ngang lẫn màn dọc, hai bên đều nhìn vào nhau. */
export const facingOf = (side: FieldSide): 1 | -1 => (side === 'ally' ? 1 : -1);

/** Dựng tướng phe địch. */
export function spawnFoeHero(sim: AssaultSim, h: FieldHero): DefenseUnit {
  const p = spotTile(sim.field!.spec.angle, h);
  const from = sim.units.length;
  guards.spawnGuards(sim, [{ heroId: h.heroId, level: h.level, ...toField(p.x, p.y) }]);
  const u = sim.units[from];
  u.name = u.name.replace(' trấn thủ', '');
  u.maxHp = u.hp = Math.round(u.maxHp * (h.hp ?? 1));
  u.atk = Math.round(u.atk * (h.atk ?? 1) * 10) / 10;
  u.def = Math.round(u.def * (h.def ?? 1));
  return u;
}

export function spawnFoeTroop(sim: AssaultSim, t: FieldTroop): DefenseUnit {
  const u = spawnSoldier(sim, 'enemy', t.kind, t.level, t.power ?? 0, spotTile(sim.field!.spec.angle, t));
  u.maxHp = u.hp = Math.round(u.maxHp * (t.hp ?? 1));
  u.atk = Math.round(u.atk * (t.atk ?? 1) * 10) / 10;
  return u;
}

/** Đưa một đợt địch ra sân. `late`: tiếp viện, ra từ dải cuối sân. Đợt bầy (`rush`) đã ghi sẵn chỗ tràn ra. */
function sendWave(sim: AssaultSim, index: number, late: boolean): void {
  const f = sim.field!;
  const w = f.spec.waves[index];
  if (!w) return;
  const from = sim.units.length;
  const placed = w.rush !== undefined;
  const spot = <T extends { along: number; across: number }>(s: T): T => (late && !placed ? { ...s, along: Math.min(FIELD.gap + FIELD.depth, FIELD.back + (s.along - 5) * 0.4) } : s);
  for (const b of w.beasts ?? []) {
    const p = spotTile(f.spec.angle, spot(b));
    if (isBossId(b.id)) spawnBoss(sim, b.id, index + 1, p, { ...b, hp: Math.round(b.hp * (1 + FIELD.bossPerMate * (sim.squadOrder.length - 1))) });
    else spawnBeast(sim, b.id, index + 1, p, b);
  }
  for (const t of w.troops ?? []) {
    const u = spawnFoeTroop(sim, spot(t));
    sim.used++;
    if (late) sim.events.push({ type: 'foeSummon', t: sim.time, unit: u.id, kind: u.kind, x: u.x, y: u.y });
  }
  for (const h of w.heroes ?? []) {
    const u = spawnFoeHero(sim, spot(h));
    sim.used++;
    if (late) sim.raidQueue.push({ type: 'captain', t: sim.time, heroId: h.heroId, x: u.x, y: u.y });
  }
  const fresh = sim.units.slice(from);
  for (const u of fresh) {
    u.facing = facingOf('enemy');
    f.full.enemy += u.maxHp;
  }
  enroll(sim, 'enemy', fresh);
  f.wave = index + 1;
  f.sent = foesLeft(sim);
  f.sentAt = sim.time;
}

/** Dựng sân: đợt địch đầu tiên đứng sẵn để người chơi nhìn mà xếp quân. */
export function setupField(sim: AssaultSim): void {
  sendWave(sim, 0, false);
}

/** Vào trận. Lúc xếp quân đồng hồ hình ảnh vẫn chạy, nên mọi mốc hẹn giờ của người trên sân phải dời theo. */
export function beginField(sim: AssaultSim): void {
  const f = sim.field!;
  const ms = sim.time;
  for (const u of sim.units) {
    u.next = ms + 350 + (u.id % 5) * 40;
    if (!u.guard) continue;
    u.guard.cd = u.guard.cd.map((v) => (v ? v + ms : 0));
    u.guard.nextAssist += ms;
  }
  for (const a of sim.allyHeroes) {
    a.nextAttack += ms;
    a.nextAssist += ms;
    a.skillCd = a.skillCd?.map((v) => (v ? v + ms : 0));
  }
  for (const b of sim.tide!.bosses) {
    b.nextMove += ms;
    for (const [id, at] of b.ready) b.ready.set(id, at + ms);
  }
  f.full.ally = fielded(sim, 'ally').reduce((s, u) => s + u.maxHp, 0);
  enrollAllies(sim);
}

/** Điểm giữa chỗ đợt kế tiếp sẽ ra (toạ độ sân). */
export function waveDoor(sim: AssaultSim): { x: number; y: number } {
  const p = spotTile(sim.field!.spec.angle, { along: FIELD.back, across: 0 });
  return toField(p.x, p.y);
}

/** Tướng còn đứng lấy lại sức trước đợt khó. */
function restHeroes(sim: AssaultSim, part: number): void {
  const c = sim.commander!;
  for (const u of [...(c.alive ? [c] : []), ...sim.allyHeroes.filter((a) => a.alive)]) {
    const amount = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * part));
    if (amount <= 0) continue;
    u.hp += amount;
    sim.raidQueue.push({ type: 'mend', t: sim.time, x: u.x, y: u.y, amount });
  }
}

export function tickField(sim: AssaultSim): void {
  const f = sim.field!;
  const { waves } = f.spec;
  raise(sim);
  tallyFallen(sim, () => {});
  if (f.wave >= waves.length) return;
  if (!f.nextAt) {
    const { rush = 0 } = waves[f.wave];
    if (foesLeft(sim) > f.sent * rush) return;
    const inMs = rush ? HORDE.warnMs : FIELD.waveMs;
    f.nextAt = sim.time + inMs;
    const p = waveDoor(sim);
    sim.raidQueue.push({ type: 'waveSoon', t: sim.time, n: f.wave + 1, of: waves.length, ...p, inMs, heroes: (waves[f.wave].heroes ?? []).map((h) => h.heroId) });
  }
  if (sim.time < f.nextAt) return;
  f.nextAt = 0;
  restHeroes(sim, waves[f.wave].heal ?? FIELD.waveHeal);
  sendWave(sim, f.wave, true);
  sim.raidQueue.push({ type: 'wave', t: sim.time, n: f.wave, of: waves.length, ...waveDoor(sim) });
}

/** Số địch còn trên sân, kể cả con đang nằm chờ đứng dậy. */
const foesLeft = (sim: AssaultSim): number => sim.units.reduce((n, u) => n + (u.side === 'enemy' && (fighter(u) || willRise(sim, u)) ? 1 : 0), 0);

/** Phe mình còn ai đánh được không: tướng, lính biết đánh, thức thần, phân thân. */
function oursLeft(sim: AssaultSim): boolean {
  if (sim.commander!.alive || sim.clones.length || sim.allyHeroes.some((a) => a.alive)) return true;
  return sim.units.some((u) => u.alive && u.side === 'ally' && u.atk > 0);
}

/** Phe địch chỉ còn lính hồi máu thì cũng coi như hết sức đánh, trừ khi còn đợt sau. */
const foesArmed = (sim: AssaultSim): boolean => sim.units.some((u) => u.side === 'enemy' && ((u.alive && u.atk > 0) || willRise(sim, u)));

export function checkField(sim: AssaultSim): void {
  const f = sim.field!;
  const more = f.wave < f.spec.waves.length;
  const won = !more && !foesLeft(sim);
  const lost = !oursLeft(sim);
  if (!won && !lost) f.doneAt = 0;
  else if (!f.doneAt) f.doneAt = sim.time;
  else if (sim.time - f.doneAt > FIELD.endMs) return sim.finish(won ? 'victory' : 'defeat');
  if (sim.time < sim.endsAt) return;
  const ahead = !!f.spec.even && (!foesArmed(sim) || strength(sim, 'ally') >= strength(sim, 'enemy'));
  sim.finish(ahead ? 'victory' : 'defeat');
}
