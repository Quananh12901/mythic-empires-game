/** Các bước chung khi tướng tung chiêu ở Đấu trường: ngắm, kẹp chỗ đến trong sân, gây choáng, báo cho phần vẽ. */
import { SKILL_TUNING, type HeroId } from '../../config/heroes';
import * as combat from '../arena/combat';
import * as enemies from '../arena/enemies';
import { ARENA, type HeroCueKind, type Unit } from '../arena/types';
import type { BattleSim } from '../BattleSim';

/** Quay về phía đối thủ gần nhất (hoặc đối thủ người chơi đã chỉ định). */
export function aim(sim: BattleSim): Unit | null {
  const h = sim.hero;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  return target;
}

export const fitX = (x: number, pad = 44): number => Math.min(ARENA.width - pad, Math.max(pad, x));
export const fitY = (y: number): number => Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, y));

/** `form`: chiêu của dạng biến hình (Pháp Tướng), có tên và hiệu ứng riêng. */
export function announce(sim: BattleSim, h: Unit, heroId: HeroId, slot: 1 | 2 | 3, toX: number, toY: number, form = false): void {
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId, slot, x: h.x, y: h.y, toX, toY, facing: h.facing, ...(form && { form }) });
}

export function cue(sim: BattleSim, h: Unit, heroId: HeroId, kind: HeroCueKind, at: { x: number; y: number }, to: { x: number; y: number } = at, n = 0, ms = 0): void {
  sim.emit({ type: 'heroCue', t: sim.time, unit: h.id, heroId, cue: kind, x: at.x, y: at.y, toX: to.x, toY: to.y, n, ms });
}

export function gain(h: Unit, amount: number): void {
  h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + amount);
}

export function stun(sim: BattleSim, e: Unit, ms: number): void {
  if (!e.alive) return;
  e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + ms);
  combat.cutAction(sim, e);
}

export function slow(sim: BattleSim, e: Unit, ms: number): void {
  if (e.alive) e.slowedUntil = Math.max(e.slowedUntil, sim.time + ms);
}

/** Trói chân: vẫn ra đòn được nhưng không đi được. Boss không bị. */
export function root(sim: BattleSim, e: Unit, ms: number): void {
  if (!e.alive || enemies.isBoss(e)) return;
  if (sim.heroCtx(e)) e.rootedUntil = Math.max(e.rootedUntil, sim.time + ms);
  else e.snareUntil = Math.max(e.snareUntil ?? 0, sim.time + ms);
}

/** Gỡ mọi khống chế đang dính. */
export function breakFree(h: Unit): void {
  h.stunnedUntil = h.rootedUntil = h.slowedUntil = 0;
}

/** Đối thủ đứng trong vòng tròn quanh `at` (chiều sâu nén một nửa như mọi khoảng cách trên sàn, tính tới mép thân to). */
export function inCircle(sim: BattleSim, h: Unit, at: { x: number; y: number }, radius: number): Unit[] {
  return sim.foes(h).filter((e) => sim.dist(at, e) <= radius + sim.bodyExtra(h, e));
}

/** Khiên của chiêu: giữ lượng lớn hơn nếu đang có khiên. */
export function giveShield(sim: BattleSim, h: Unit, pct: number, ms: number): void {
  h.shield = Math.max(h.shield, Math.round(h.maxHp * pct));
  h.shieldUntil = Math.max(h.shieldUntil, sim.time + ms);
  sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: h.shield, on: true });
}
