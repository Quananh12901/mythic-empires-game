/**
 * Vùng chiêu của boss trên sân làng: báo trước, nổ, đọng lại, hút người vào giữa. Vùng khoá chỗ từ lúc báo nên bước ra
 * là tránh được. Phó tướng tự bước ra. Tướng dẫn đầu không tự né, kể cả lúc bật Tự động: người chơi phải lái.
 * Hình của vùng, cách né và cách hất người dùng chung cho Thú triều và Săn boss; phần gây sát thương ở đây là của Thú triều.
 * Công trình và tường nằm trong vùng cũng trúng. Toạ độ và bán kính tính bằng ô lưới.
 */
import { TIDE_BOSS } from '../../config/tide';
import type { AllyHeroUnit } from '../arena/types';
import * as combat from '../defense/combat';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { houseTaken } from './beasts';
import { targetId } from './defenders';
import { rectDist, toField, toTile, type Pt, type Rect } from './grid';
import { stepTile, walkTo, type Body } from './move';
import type { Hazard, HazardBook, TideBoss, TideZone, ZoneShape } from './tideTypes';

/** Sổ vùng chiêu của trận đang đánh. Vùng của La Hầu tính theo đồng hồ riêng của boss. */
const bookOf = (sim: AssaultSim): HazardBook => sim.hunt ?? sim.tide!;
const nowOf = (sim: AssaultSim): number => sim.hunt?.clock ?? sim.time;

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Góc quay từ `b` sang `a`, trong khoảng -π tới π. */
export const turnOf = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Điểm có nằm trong vùng không. `pad` nới vùng ra: người né chừa một khoảng. */
export function inZone(z: ZoneShape, p: Pt, pad = 0): boolean {
  let hit: boolean;
  if (z.shape === 'line') {
    const c = Math.cos(z.angle ?? 0);
    const s = Math.sin(z.angle ?? 0);
    const dx = p.x - z.x;
    const dy = p.y - z.y;
    const along = dx * c + dy * s;
    hit = along >= -pad && along <= (z.len ?? 0) + pad && Math.abs(dy * c - dx * s) <= z.r + pad;
  } else {
    const d = dist(z, p);
    hit = d <= z.r + pad && (z.shape !== 'ring' || d >= (z.inner ?? 0) - pad);
    if (hit && z.shape === 'fan') {
      const off = Math.abs(turnOf(Math.atan2(p.y - z.y, p.x - z.x), z.angle ?? 0));
      hit = d < 0.05 || off <= (z.arc ?? 0) + Math.asin(Math.max(-1, Math.min(1, pad / d)));
    }
  }
  return hit && !(z.safe ?? []).some((o) => dist(o, p) <= o.r - pad);
}

/** Vùng có chạm nền công trình không. Vòng an toàn chỉ che người, không che nhà. */
export function touchesRect(z: ZoneShape, r: Rect): boolean {
  if (z.shape === 'line') {
    const bare = { ...z, safe: undefined };
    for (let y = 0.5; y < r.size; y++) for (let x = 0.5; x < r.size; x++) if (inZone(bare, { x: r.x + x, y: r.y + y }, 0.35)) return true;
    return false;
  }
  if (rectDist(r, z.x, z.y) > z.r) return false;
  if (z.shape === 'circle') return true;
  const far = Math.max(...[0, r.size].flatMap((dx) => [0, r.size].map((dy) => dist(z, { x: r.x + dx, y: r.y + dy }))));
  return far >= (z.inner ?? 0);
}

export const shapeOf = (z: ZoneShape): ZoneShape => ({
  shape: z.shape,
  x: z.x,
  y: z.y,
  r: z.r,
  inner: z.inner,
  angle: z.angle,
  arc: z.arc,
  len: z.len,
  safe: z.safe?.map((s) => ({ ...s })),
});

/** Tướng của người chơi còn đứng trên sân, gần `near` trước. */
export function heroesUp(sim: AssaultSim, near: Pt): GuardFoe[] {
  const list: GuardFoe[] = sim.allyHeroes.filter((a) => a.alive);
  if (sim.commander!.alive) list.unshift(sim.commander!);
  return list.sort((a, b) => dist(toTile(a.x, a.y), near) - dist(toTile(b.x, b.y), near));
}

const byKey = (sim: AssaultSim, key: number): GuardFoe | undefined => (key < 0 ? sim.allyHeroes.find((a) => a.id === -key) : sim.unit(key));

/** Chỗ đứng hiện tại của một người; người đó đã gục thì lấy tướng gần `near` nhất. */
export function spotOf(sim: AssaultSim, key: number, near: Pt): Pt | null {
  const f = byKey(sim, key);
  const at = f?.alive ? f : heroesUp(sim, near)[0];
  return at ? toTile(at.x, at.y) : null;
}

const shareOf = (f: GuardFoe): number => (!('kind' in f) ? TIDE_BOSS.vsSub : f.hero ? 1 : f.shiki ? TIDE_BOSS.vsShiki : TIDE_BOSS.vsSoldier);

function strike(sim: AssaultSim, z: TideZone, boss: DefenseUnit): void {
  const tick = z.ticks;
  const mult = tick === 0 ? z.mult : (z.tickMult ?? 0);
  const raw = boss.atk * mult;
  let hits = 0;
  const show = (target: number, damage: number, x: number, y: number) =>
    sim.events.push({ type: 'hit', t: sim.time, attacker: boss.id, target, damage, fromX: boss.x, fromY: boss.y, x, y, kind: -1, hits: [{ x, y }] });
  for (const f of [...sim.homeFolk()]) {
    if (sim.ended || !boss.alive) break;
    if (!f.alive || !inZone(z, toTile(f.x, f.y))) continue;
    const key = targetId(f);
    if (tick === 0 && z.seen) {
      if (z.seen.has(key)) continue;
      z.seen.add(key);
    }
    if (mult > 0) {
      const { x, y } = f;
      // Vùng đọng không phải một cú đánh: không ai gạt rồi phản đòn lại được.
      const dealt = tick > 0 && 'kind' in f ? combat.damageUnit(sim, f, raw * shareOf(f)) : guards.hurtGuardFoe(sim, f, raw * shareOf(f), boss);
      if (dealt <= 0) continue;
      show(key, dealt, x, y);
    }
    hits++;
    if (f.alive) z.onHit?.(f, tick);
  }
  const house = raw * (z.wide ? TIDE_BOSS.vsHouseWide : TIDE_BOSS.vsHouse) * houseTaken(sim);
  if (boss.alive && (house > 0 || z.onHouse)) {
    for (const b of sim.buildings) {
      if (!b.unit.alive || !touchesRect(z, b.rect)) continue;
      const dealt = house > 0 ? combat.damageUnit(sim, b.unit, house, undefined, boss) : 0;
      if (dealt > 0) show(b.unit.id, dealt, b.x, b.y);
      if (tick === 0 && b.unit.alive) z.onHouse?.(b);
    }
    if (house > 0) for (const w of sim.walls) if (w.unit.alive && touchesRect(z, w.rect)) combat.damageUnit(sim, w.unit, house, undefined, boss);
  }
  sim.raidQueue.push({ type: 'bossStrike', t: sim.time, unit: boss.id, boss: z.boss, move: z.move, tick, hits, zone: shapeOf(z) });
  if (tick === 0) z.onStrike?.();
}

export const place = (u: { x: number; y: number }, p: Pt): void => {
  const f = toField(p.x, p.y);
  u.x = f.x;
  u.y = f.y;
};

/** Đang lướt, nhảy hay bay thì không bị kéo. */
export const free = (sim: AssaultSim, f: GuardFoe): boolean => !('kind' in f && f.hero && sim.cmdState?.cast);

export function drag(sim: AssaultSim, f: GuardFoe, to: Pt, tiles: number): void {
  if (!free(sim, f)) return;
  const at = toTile(f.x, f.y);
  if (dist(at, to) < 0.25) return;
  place(f, stepTile(sim, at, to, tiles, 'guard'));
}

/** Kéo hoặc hất một người tới `to` trong `ms`. */
export function shove(sim: AssaultSim, who: GuardFoe, to: Pt, ms: number): void {
  if (!free(sim, who)) return;
  bookOf(sim).shoves.push({ who, from: toTile(who.x, who.y), to, start: sim.time, end: sim.time + ms });
}

export function tickShoves(sim: AssaultSim): void {
  const t = bookOf(sim);
  if (!t.shoves.length) return;
  for (const s of t.shoves) {
    if (!s.who.alive || !free(sim, s.who)) continue;
    const k = Math.min(1, (sim.time - s.start) / (s.end - s.start));
    const goal = { x: s.from.x + (s.to.x - s.from.x) * k, y: s.from.y + (s.to.y - s.from.y) * k };
    place(s.who, stepTile(sim, toTile(s.who.x, s.who.y), goal, 9, 'guard'));
  }
  t.shoves = t.shoves.filter((s) => s.who.alive && sim.time < s.end);
}

export function tickZones(sim: AssaultSim, dt: number): void {
  const t = sim.tide!;
  tickShoves(sim);
  if (!t.zones.length) return;
  const drop = new Set<TideZone>();
  for (const z of [...t.zones]) {
    const b = t.bosses.find((o) => o.unit.id === z.by);
    // Boss gục, hoặc chiêu bị bỏ dở trước khi chạm: vùng tan.
    if (!b?.unit.alive || (!z.struck && z.act && sim.time < z.act.end && b.act !== z.act)) {
      drop.add(z);
      continue;
    }
    if (sim.time < z.warnAt) continue;
    if (z.place) {
      const p = z.place();
      z.place = undefined;
      if (!p) {
        drop.add(z);
        continue;
      }
      z.x = p.x;
      z.y = p.y;
    }
    if (z.chase && sim.time < Math.max(z.hitAt, z.endAt)) {
      const to = spotOf(sim, z.chase.key, z);
      if (to) {
        const d = dist(z, to);
        const k = d < 0.01 ? 1 : Math.min(1, (z.chase.speed * dt) / 1000 / d);
        z.x += (to.x - z.x) * k;
        z.y += (to.y - z.y) * k;
      }
    }
    for (const s of z.safe ?? []) if (s.onBoss) Object.assign(s, toTile(b.unit.x, b.unit.y));
    if (z.pull) for (const f of sim.homeFolk()) if (f.alive && dist(toTile(f.x, f.y), z) <= z.pull.reach) drag(sim, f, z, (z.pull.speed * dt) / 1000);
    if (!z.struck) {
      if (sim.time < z.hitAt) continue;
      z.struck = true;
      strike(sim, z, b.unit);
      if (z.every) z.nextTick = sim.time + z.every;
    } else if (z.every && sim.time >= z.nextTick! && sim.time < z.endAt) {
      z.ticks++;
      z.nextTick! += z.every;
      strike(sim, z, b.unit);
    }
    if (sim.ended) return;
    if (sim.time >= z.endAt) drop.add(z);
  }
  if (drop.size) t.zones = t.zones.filter((z) => !drop.has(z));
}

type ZoneSpec = Partial<Omit<TideZone, 'id' | 'by' | 'boss' | 'move' | 'struck' | 'ticks'>> & Pick<TideZone, 'shape' | 'r'>;

/** Đặt một vùng. Mặc định: hiện ngay, nổ đúng lúc động tác chạm, hết ngay sau khi nổ. */
export function addZone(sim: AssaultSim, b: TideBoss, spec: ZoneSpec): TideZone {
  const t = sim.tide!;
  const act = b.act!;
  const warnAt = spec.warnAt ?? sim.time;
  const hitAt = spec.hitAt ?? act.hitAt;
  const z: TideZone = {
    ...toTile(b.unit.x, b.unit.y),
    mult: act.move.mult,
    ...spec,
    id: ++t.zoneSeq,
    by: b.unit.id,
    boss: b.id,
    move: act.move.id,
    warnAt,
    hitAt,
    endAt: Math.max(hitAt, spec.endAt ?? hitAt),
    struck: false,
    ticks: 0,
  };
  t.zones.push(z);
  return z;
}

// ------------------------------------------------------------ tránh vùng

/** Từ lúc vùng hiện tới lúc Phó tướng bắt đầu bước ra. */
export const REACT_MS = 380;
const PAD = 0.22;

const visible = (sim: AssaultSim, z: Hazard, react: number): boolean => nowOf(sim) >= z.warnAt + react && !z.place && (z.struck ? !!z.every && nowOf(sim) < z.endAt : true);

/** Đang phải đứng trong một vòng an toàn cho tới lúc chiêu nổ: không dùng chiêu lướt. */
export const mustStay = (sim: AssaultSim): boolean => bookOf(sim).zones.some((z) => !!z.safe && !z.struck && nowOf(sim) >= z.warnAt);

/** Bước này đi vào một vùng đang báo trong khi hiện đang đứng ngoài. */
export const stepsIn = (sim: AssaultSim, from: Pt, to: Pt, react = REACT_MS): boolean =>
  bookOf(sim).zones.some((z) => visible(sim, z, react) && !z.chase && inZone(z, to, 0.12) && !inZone(z, from, 0.12));

/**
 * Người chơi đã lái tướng ra sau khi vùng hiện thì tướng không tự đuổi địch vào lại vùng đó. Chưa lái thì tướng cứ đánh
 * như thường: đây là giữ lệnh của người chơi, không phải tự né.
 */
export const keepsOut = (sim: AssaultSim, from: Pt, to: Pt): boolean =>
  bookOf(sim).zones.some((z) => sim.steeredAt - sim.time + nowOf(sim) >= z.warnAt && visible(sim, z, 0) && !z.chase && inZone(z, to, 0.12) && !inZone(z, from, 0.12));

/**
 * Người chơi đang cho tướng chạy ra khỏi vùng đỏ, hoặc đã ra rồi mà địch ở `foe` còn trong đó: máy khoan tung chiêu hộ, kẻo tướng
 * đứng lại múa chiêu giữa vùng hay bị chiêu lướt đưa trở vào. Xét cả chỗ đứng sát bên địch, nơi chiêu lướt thường dừng lại.
 */
export function dodging(sim: AssaultSim, at: Pt, foe: Pt): boolean {
  const going = !!sim.moveOrder || Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05;
  const k = Math.min(1, 1.6 / Math.max(0.1, Math.hypot(foe.x - at.x, foe.y - at.y)));
  const beside = { x: foe.x + (at.x - foe.x) * k, y: foe.y + (at.y - foe.y) * k };
  const steeredAt = sim.steeredAt - sim.time + nowOf(sim);
  return bookOf(sim).zones.some((z) => {
    if (z.chase || !visible(sim, z, 0)) return false;
    if (inZone(z, at, going ? 0.12 : 0)) return going;
    return steeredAt >= z.warnAt && (inZone(z, foe, 0.12) || inZone(z, beside, 0.12));
  });
}

/** Chỗ gần nhất để bước ra khỏi các vùng đang phủ `at`; null nếu không cần tránh. Đã chọn chỗ thì giữ tới khi ra khỏi vùng. */
export function escapeTile(sim: AssaultSim, at: Pt, key: number, react = REACT_MS): Pt | null {
  const t = bookOf(sim);
  // Vùng dính chặt vào mình thì chạy cũng không thoát.
  const list = t.zones.filter((z) => visible(sim, z, react) && !(z.chase?.key === key && z.chase.speed === Infinity));
  const now = list.filter((z) => inZone(z, at, z.pull ? 0.7 : PAD));
  if (!now.length) {
    t.fleeing.delete(key);
    return null;
  }
  const clear = (p: Pt) => !sim.grid.solidAt(p.x, p.y) && !list.some((z) => inZone(z, p, PAD));
  const kept = t.fleeing.get(key);
  if (kept && dist(kept, at) > 0.1 && clear(kept)) return kept;
  const spots: Pt[] = [];
  for (const z of now) {
    for (const s of z.safe ?? []) {
      spots.push(s);
      for (let k = 0; k < 6; k++) spots.push({ x: s.x + Math.cos((k * Math.PI) / 3 + key) * s.r * 0.6, y: s.y + Math.sin((k * Math.PI) / 3 + key) * s.r * 0.6 });
    }
  }
  for (const d of [0.7, 1.2, 1.8, 2.5, 3.3, 4.3, 5.5]) for (let k = 0; k < 16; k++) spots.push({ x: at.x + Math.cos((k * Math.PI) / 8) * d, y: at.y + Math.sin((k * Math.PI) / 8) * d });
  let best: Pt | null = null;
  let cost = Infinity;
  for (const p of spots) {
    // Săn boss: tránh né vào chỗ khuất sau lưng La Hầu khi còn chỗ khác gần như vậy.
    const d = dist(p, at) + (sim.hunt?.hides(p) ? 1.6 : 0);
    if (d >= cost || !clear(p) || sim.grid.firstSolid(at.x, at.y, p.x, p.y)) continue;
    cost = d;
    best = p;
  }
  if (best) t.fleeing.set(key, { x: best.x, y: best.y });
  else t.fleeing.delete(key);
  return best;
}

/** Phó tướng bước ra khỏi vùng nguy hiểm. Trả true khi nhịp này đã dùng để né. */
export function evade(sim: AssaultSim, a: AllyHeroUnit, index: number, at: Pt, step: number): boolean {
  if (!bookOf(sim).zones.length || sim.time < (a.rootedUntil ?? 0)) return false;
  const to = escapeTile(sim, at, -a.id, REACT_MS + index * 50);
  if (!to) return false;
  walkTo(sim, a as Body, at, to, step * 1.1, 'guard');
  return true;
}

/** Thời gian ngưng (tuyệt kỹ của Kael): mọi vùng chờ thêm đúng chừng đó. */
export function shiftZones(sim: AssaultSim, ms: number): void {
  for (const z of sim.tide!.zones) {
    if (z.warnAt > sim.time - ms) z.warnAt += ms;
    if (!z.struck) z.hitAt += ms;
    if (z.nextTick !== undefined) z.nextTick += ms;
    z.endAt += ms;
  }
}
