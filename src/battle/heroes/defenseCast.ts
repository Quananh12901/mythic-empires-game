/** Các bước chung khi tướng thống lĩnh tung chiêu: ngắm quái gần nhất, kẹp chỗ đến trong sân, gây choáng, báo cho phần vẽ. */
import { FIELD } from '../../config/defense';
import type { HeroId } from '../../config/heroes';
import type { HeroCueKind } from '../arena/types';
import * as combat from '../defense/combat';
import type { DefenseUnit } from '../defense/types';
import type { DefenseSim } from '../DefenseSim';

type Spot = { x: number; y: number };

export function aim(sim: DefenseSim): DefenseUnit | undefined {
  const c = sim.commander!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  return foe;
}

export const fitX = (sim: DefenseSim, x: number): number => Math.max(FIELD.gateX + 20, Math.min(sim.commanderReachX() + 140, x));
export const fitY = (sim: DefenseSim, y: number): number => Math.max(sim.laneTop, Math.min(sim.laneBottom, y));

export const span = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, (b.y - a.y) * 1.25);

export const inCircle = (sim: DefenseSim, at: Spot, radius: number): DefenseUnit[] => sim.enemies().filter((e) => span(at, e) <= radius);

export function cue(sim: DefenseSim, heroId: HeroId, kind: HeroCueKind, at: Spot, to: Spot = at, n = 0, ms = 0): void {
  sim.events.push({ type: 'heroCue', t: sim.time, unit: sim.commander!.id, heroId, cue: kind, x: at.x, y: at.y, toX: to.x, toY: to.y, n, ms });
}

export function stun(sim: DefenseSim, e: DefenseUnit, ms: number): void {
  if (e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + ms);
}

export function slow(sim: DefenseSim, e: DefenseUnit, ms: number): void {
  if (e.alive) e.slowedUntil = Math.max(e.slowedUntil, sim.time + ms);
}

/** Choáng quái và lính. Tướng trấn thủ, boss và công trình không bị. */
export function daze(sim: DefenseSim, e: DefenseUnit, ms: number): void {
  if (sim.controllable(e)) stun(sim, e, ms);
}

/** Gỡ mọi khống chế đang dính. */
export function breakFree(c: DefenseUnit): void {
  c.stunnedUntil = c.rootedUntil = c.slowedUntil = 0;
}

/** Khiên của chiêu: giữ lượng lớn hơn nếu đang có khiên. */
export function giveShield(sim: DefenseSim, pct: number, ms: number): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  st.shield = Math.max(st.shield, Math.round(c.maxHp * pct));
  st.shieldUntil = Math.max(st.shieldUntil, sim.time + ms);
  sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
}
