/** Chiêu hỗ trợ ở Bảo vệ thành, Công thành và các trận trên sân làng: hồi máu, phủ khiên, gọi Phó tướng đứng dậy; và khiêu khích, trói chân, hất lùi. */
import type { DefenseSim } from '../DefenseSim';
import type { AllyHeroUnit } from '../BattleSim';
import { yankSteps, type AllyKitSkill, type Yank } from '../../config/allyKit';
import { addWard, applyMark, healFactor, mend } from '../../config/counters';
import { soloMend, soloSpill } from '../../config/soloTraits';
import * as cmd from './commander';
import type { DefenseSide, DefenseUnit, GuardFoe } from './types';

/** Số lính tối đa hiện số máu hồi trong một nhịp, để sân đông quân không ngập chữ. */
const SHOWN_TROOPS = 6;

const isUnit = (f: GuardFoe): f is DefenseUnit => 'kind' in f;

/** Tướng còn sống của một phe. */
export function heroesOf(sim: DefenseSim, side: DefenseSide): GuardFoe[] {
  if (side === 'enemy') return sim.units.filter((u) => u.guard && u.alive);
  const out: GuardFoe[] = sim.allyHeroes.filter((a) => a.alive);
  if (sim.commander?.alive) out.unshift(sim.commander);
  return out;
}

/** Hồi máu cho một tướng (Trọng thương vẫn giảm). Trả về phần hồi thừa. */
export function heal(sim: DefenseSim, f: GuardFoe, amount: number): number {
  const want = Math.round(amount * healFactor(f, sim.time));
  const room = f.maxHp - f.hp;
  if (isUnit(f) && f.hero) cmd.healCommander(sim, amount);
  else {
    const gain = mend(f, amount, sim.time);
    if (gain > 0) (isUnit(f) ? sim.guardQueue : sim.allyQueue).push({ type: 'heal', t: sim.time, x: f.x, y: f.y, amount: gain });
  }
  return Math.max(0, want - room);
}

/** Lính của một phe được hồi `pct` máu tối đa của từng người. */
export function healTroops(sim: DefenseSim, side: DefenseSide, by: { id: number; x: number; y: number }, pct: number): void {
  let shown = 0;
  for (const t of sim.army(side)) {
    const gain = Math.min(t.maxHp - t.hp, Math.max(1, Math.round(t.maxHp * pct * healFactor(t, sim.time))));
    if (gain <= 0) continue;
    t.hp += gain;
    if (++shown <= SHOWN_TROOPS) sim.events.push({ type: 'heal', t: sim.time, unit: by.id, target: t.id, amount: gain, fromX: by.x, fromY: by.y, x: t.x, y: t.y });
  }
}

/** Phó tướng gục gần nhất đứng dậy tại chỗ với `pct` máu. Trả về null khi không ai gục. */
export function revive(sim: DefenseSim, pct: number): AllyHeroUnit | null {
  const down = sim.allyHeroes.filter((a) => !a.alive).sort((p, q) => q.deadAt - p.deadAt)[0];
  if (!down) return null;
  down.alive = true;
  down.hp = Math.max(1, Math.round(down.maxHp * pct));
  down.hurtAt = sim.time;
  down.actionKind = null;
  down.impact = 0;
  sim.allyQueue.push({ type: 'heal', t: sim.time, x: down.x, y: down.y, amount: down.hp });
  return down;
}

/** Giật `e` về trước mặt `by` từng nấc một. Boss, tướng và công trình đứng yên. `token`: chiêu bị ngắt thì thôi giật. */
export function yank(sim: DefenseSim, by: { x: number; y: number; facing: 1 | -1; alive: boolean }, e: DefenseUnit, c: Yank, token = 0): void {
  if (!sim.controllable(e)) return;
  for (const s of yankSteps(c)) {
    sim.schedule(s.at, token, () => {
      if (e.alive && by.alive) sim.pushUnit(e, (by.x + by.facing * c.gap - e.x) * s.share, (Math.max(by.y - c.spread, Math.min(by.y + c.spread, e.y)) - e.y) * s.share);
    });
  }
}

/** Khiêu khích, trói chân, hất lùi, giật về kẻ vừa trúng chiêu của `by` (`hub`: mục tiêu chính, tâm của cú hút `center`). Boss, tướng và công trình không bị. */
export function hinder(sim: DefenseSim, by: { id: number; x: number; y: number; facing: 1 | -1; alive: boolean }, e: DefenseUnit, fx: { tauntMs?: number; rootMs?: number; pushPx?: number; yank?: Yank }, hub: { x: number; y: number } = by): void {
  if (!sim.controllable(e)) return;
  if (fx.tauntMs) {
    e.tauntUntil = sim.time + fx.tauntMs;
    e.tauntBy = by.id;
  }
  if (fx.rootMs) e.rootedUntil = Math.max(e.rootedUntil ?? 0, sim.time + fx.rootMs);
  if (fx.pushPx) sim.pushUnit(e, by.facing * fx.pushPx);
  if (fx.yank) yank(sim, fx.yank.center ? { x: hub.x, y: hub.y, facing: 1, alive: true } : by, e, fx.yank);
}

/** Phần hỗ trợ trong một nhịp chiêu của Phó tướng (`ally`) hoặc tướng trấn thủ địch (`enemy`). */
export function squadAid(sim: DefenseSim, side: DefenseSide, by: GuardFoe, sk: AllyKitSkill, first: boolean, last: boolean): void {
  const wardUntil = sim.time + (sk.wardMs ?? 0);
  if (sk.selfWardPct && first) addWard(by, by.maxHp * sk.selfWardPct, wardUntil, sim.time);
  if (sk.squadHealPct) {
    const id = isUnit(by) ? by.guard!.heroId : by.heroId;
    for (const f of heroesOf(sim, side)) soloSpill(id, by.level, f, heal(sim, f, f.maxHp * sk.squadHealPct * soloMend(id, by.level, f)), sim.time);
    healTroops(sim, side, by, sk.squadHealPct);
  }
  if (!last) return;
  // Tướng giữ làng gục là hết trận nên chỉ phe người chơi mới gọi được người đã gục.
  if (sk.reviveHpPct && side === 'ally') revive(sim, sk.reviveHpPct);
  if (!sk.squadWardPct && !sk.rallyMs) return;
  for (const f of heroesOf(sim, side)) {
    if (sk.squadWardPct) addWard(f, f.maxHp * sk.squadWardPct, wardUntil, sim.time);
    if (sk.rallyMs) applyMark(f, 'rally', sim.time + sk.rallyMs);
  }
}
