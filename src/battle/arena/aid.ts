/** Chiêu hỗ trợ ở Đấu trường: hồi máu, phủ khiên, gọi Phó tướng đứng dậy; và khiêu khích, trói chân, hất lùi quái thường. */
import type { BattleSim } from '../BattleSim';
import { yankSteps, type AllyKitSkill, type Yank } from '../../config/allyKit';
import { addWard, applyMark, healFactor, mend } from '../../config/counters';
import { soloMend, soloSpill } from '../../config/soloTraits';
import * as enemies from './enemies';
import * as movement from './movement';
import { ARENA, type AllyHeroUnit, type Team, type Unit } from './types';

export type Friend = Unit | AllyHeroUnit;

const isUnit = (f: Friend): f is Unit => 'team' in f;

/** Đồng đội còn sống của một phe: tướng, thức thần, và Phó tướng nếu là phe người chơi. */
export function friends(sim: BattleSim, team: Team): Friend[] {
  const out: Friend[] = sim.units.filter((u) => u.team === team && u.alive && !u.untargetable && !u.prop && !u.boss && (u.ownerId === null || !!u.shiki));
  if (team === 'hero') out.push(...sim.allyHeroes.filter((a) => a.alive));
  return out;
}

/** Hồi máu cho một đồng đội (Trọng thương vẫn giảm). Trả về phần hồi thừa. */
export function heal(sim: BattleSim, f: Friend, amount: number): number {
  const want = Math.round(amount * healFactor(f, sim.time));
  const gain = mend(f, amount, sim.time);
  if (gain > 0) {
    if (isUnit(f)) sim.emit({ type: 'heroHeal', t: sim.time, unit: f.id, amount: gain });
    else sim.allyQueue.push({ type: 'heal', t: sim.time, x: f.x, y: f.y, amount: gain });
  }
  return Math.max(0, want - gain);
}

/** Lính đi cùng người chơi được hồi `pct` máu tối đa của từng người. */
export function healTroops(sim: BattleSim, pct: number): void {
  for (const t of sim.troops) {
    const gain = Math.min(t.maxHp - t.hp, Math.max(1, Math.round(t.maxHp * pct)));
    if (gain <= 0) continue;
    t.hp += gain;
    sim.allyQueue.push({ type: 'heal', t: sim.time, x: t.x, y: t.y, amount: gain });
  }
}

/** Phó tướng gục gần nhất đứng dậy tại chỗ với `pct` máu. Trả về null khi không ai gục. */
export function revive(sim: BattleSim, pct: number): AllyHeroUnit | null {
  const down = sim.allyHeroes.filter((a) => !a.alive).sort((p, q) => q.deadAt - p.deadAt)[0];
  if (!down) return null;
  down.alive = true;
  down.hp = Math.max(1, Math.round(down.maxHp * pct));
  down.hurtAt = sim.time;
  down.actionKind = null;
  sim.allyQueue.push({ type: 'heal', t: sim.time, x: down.x, y: down.y, amount: down.hp });
  return down;
}

/** Hất ngang `dx` px, dừng ở mép sân. */
export function push(e: Unit, dx: number): void {
  const edge = movement.edge(e);
  e.x = Math.min(ARENA.width - edge, Math.max(edge, e.x + dx));
}

/** Giật `e` về trước mặt `by` từng nấc một. Boss và vật cản đứng yên. `token`: động tác bị ngắt thì thôi giật. */
export function yank(sim: BattleSim, by: { x: number; y: number; facing: 1 | -1; alive: boolean }, e: Unit, c: Yank, token = 0): void {
  if (!e.alive || enemies.isBoss(e)) return;
  for (const s of yankSteps(c)) {
    sim.schedule(sim.time + s.at, token, () => {
      if (!e.alive || !by.alive) return;
      push(e, (by.x + by.facing * c.gap - e.x) * s.share);
      e.y += (Math.max(by.y - c.spread, Math.min(by.y + c.spread, e.y)) - e.y) * s.share;
    });
  }
}

/** Khiêu khích, trói chân, hất lùi, giật về kẻ vừa trúng chiêu của `by` (`hub`: mục tiêu chính, tâm của cú hút `center`). Boss, tướng và vật cản không bị. */
export function hinder(sim: BattleSim, by: { id: number; x: number; y: number; facing: 1 | -1; alive: boolean }, e: Unit, fx: { tauntMs?: number; rootMs?: number; pushPx?: number; yank?: Yank }, hub: { x: number; y: number } = by): void {
  if (!e.alive || enemies.isBoss(e) || sim.heroCtx(e)) return;
  if (fx.tauntMs) {
    e.tauntUntil = sim.time + fx.tauntMs;
    e.tauntBy = by.id;
  }
  if (fx.rootMs) e.snareUntil = Math.max(e.snareUntil ?? 0, sim.time + fx.rootMs);
  if (fx.pushPx) push(e, by.facing * fx.pushPx);
  if (fx.yank) yank(sim, fx.yank.center ? { x: hub.x, y: hub.y, facing: 1, alive: true } : by, e, fx.yank);
}

/** Phần hỗ trợ trong một nhịp chiêu của Phó tướng (gọi trước khi trừ `hitsLeft`). */
export function squadAid(sim: BattleSim, a: AllyHeroUnit, sk: AllyKitSkill): void {
  const left = a.hitsLeft ?? 1;
  const wardUntil = sim.time + (sk.wardMs ?? 0);
  if (sk.selfWardPct && (!sk.hits || left >= sk.hits)) addWard(a, a.maxHp * sk.selfWardPct, wardUntil, sim.time);
  if (sk.squadHealPct) {
    for (const f of friends(sim, 'hero')) soloSpill(a.heroId, a.level, f, heal(sim, f, f.maxHp * sk.squadHealPct * soloMend(a.heroId, a.level, f)), sim.time);
    healTroops(sim, sk.squadHealPct);
  }
  if (left > 1) return;
  if (sk.reviveHpPct) revive(sim, sk.reviveHpPct);
  if (!sk.squadWardPct && !sk.rallyMs) return;
  for (const f of friends(sim, 'hero')) {
    if (sk.squadWardPct) addWard(f, f.maxHp * sk.squadWardPct, wardUntil, sim.time);
    if (sk.rallyMs) applyMark(f, 'rally', sim.time + sk.rallyMs);
  }
}
