/** Tháp canh và bẫy của làng: chọn mục tiêu, bắn, đạn rơi, làm chậm. Khoảng cách tính bằng ô lưới. */
import { towerDamage, TOWERS, type TowerId } from '../../config/towers';
import * as combat from '../defense/combat';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { towerBoost } from './beasts';
import { tilesBetween, toField, toTile } from './grid';
import type { RaidBuilding } from './types';

/** Tháp không thấy ai thì chờ chừng này rồi nhìn lại. */
const SCAN_MS = 120;
/** Quân đứng quanh một điểm trong chừng này ô thì tính là đông (tháp bắn chỗ đông). */
const CROWD_TILES = 1.8;

/** Kẻ này đang ở trên không: lính bay và Nue của Megumi. */
export const isAirborne = (sim: AssaultSim, f: GuardFoe): boolean => 'kind' in f && ((f.kind >= 0 && sim.flies(f.kind)) || f.shiki?.id === 'nue');

/** Trừ máu một kẻ tấn công. Nguồn đòn là tháp nên không ai phản đòn lại được. */
export function hurtRaider(sim: AssaultSim, f: GuardFoe, raw: number, from: DefenseUnit, move: string, pierce = 0): number {
  if ('kind' in f) {
    const def = pierce ? (f.hero ? sim.cmdDef() : f.def) * (1 - pierce) : undefined;
    return combat.damageUnit(sim, f, raw, def, undefined, move);
  }
  return guards.hurtGuardFoe(sim, f, raw, from);
}

function pickTowerTarget(sim: AssaultSim, b: RaidBuilding, foes: readonly GuardFoe[]): GuardFoe | null {
  const def = b.tower!.def;
  let best: GuardFoe | null = null;
  let score = -Infinity;
  for (const f of foes) {
    const d = tilesBetween(b.x, b.y, f.x, f.y);
    if (d > def.range || (def.minRange && d < def.minRange)) continue;
    if (!def.air && isAirborne(sim, f)) continue;
    let s = -d;
    if (def.aim === 'strong') s = f.hp;
    else if (def.aim === 'crowd') {
      let n = 0;
      for (const o of foes) if (tilesBetween(f.x, f.y, o.x, o.y) <= CROWD_TILES) n++;
      s = n - d * 0.05;
    }
    if (s > score) {
      score = s;
      best = f;
    }
  }
  return best;
}

export function tickTowers(sim: AssaultSim): void {
  let foes: GuardFoe[] | null = null;
  for (const b of sim.buildings) {
    const t = b.tower;
    if (!t || !b.unit.alive || sim.time < t.next) continue;
    // Choáng thì tháp ngừng bắn, bị câm lặng hay làm chậm thì bắn thưa hơn.
    if (sim.time < b.unit.stunnedUntil) continue;
    foes ??= sim.raiders();
    const target = pickTowerTarget(sim, b, foes);
    if (!target) {
      t.next = sim.time + SCAN_MS;
      continue;
    }
    t.next = sim.time + t.def.everyMs * (sim.time < b.unit.slowedUntil ? 1.5 : 1);
    t.shotAt = sim.time;
    t.aimX = target.x;
    t.aimY = target.y;
    sim.shots.push({ at: sim.time + t.def.flightMs, from: b, target, aim: { x: target.x, y: target.y } });
    sim.raidQueue.push({ type: 'shot', t: sim.time, tower: t.id, level: b.level, x: b.x, y: b.y, toX: target.x, toY: target.y, flightMs: t.def.flightMs });
  }
}

/** Đạn tới nơi: đạn nổ lan rơi đúng chỗ đã ngắm, tên và đạn thẳng bám theo mục tiêu. */
export function tickShots(sim: AssaultSim): void {
  if (!sim.shots.length) return;
  for (let i = 0; i < sim.shots.length; i++) {
    const s = sim.shots[i];
    if (sim.time < s.at) continue;
    sim.shots.splice(i--, 1);
    const t = s.from.tower!;
    const def = t.def;
    const at = def.splash ? s.aim : { x: s.target.x, y: s.target.y };
    sim.raidQueue.push({ type: 'land', t: sim.time, tower: t.id, x: at.x, y: at.y, splash: def.splash ?? 0 });
    const dmg = t.dmg * towerBoost(sim);
    if (def.splash) blast(sim, t.id, dmg, at, s.from.unit);
    else if (s.target.alive) hurtRaider(sim, s.target, dmg, s.from.unit, `tower:${t.id}`, def.pierce ?? 0);
  }
}

/** Nổ quanh một điểm trên sân: ai trong bán kính đều trúng, càng xa tâm càng nhẹ. */
function blast(sim: AssaultSim, id: TowerId, dmg: number, at: { x: number; y: number }, from: DefenseUnit): void {
  const def = TOWERS[id];
  for (const f of sim.raiders()) {
    if (!def.air && isAirborne(sim, f)) continue;
    const d = tilesBetween(at.x, at.y, f.x, f.y);
    if (d > def.splash!) continue;
    hurtRaider(sim, f, dmg * (1 - 0.4 * (d / def.splash!)), from, `tower:${id}`);
    if (def.slow && f.alive) f.chillUntil = Math.max(f.chillUntil ?? 0, sim.time + def.slow.ms);
  }
}

/** Bẫy Chông giấu dưới đất: kẻ đi bộ bước tới gần thì sập, trúng cả nhóm đứng quanh. */
export function tickTraps(sim: AssaultSim): void {
  if (!sim.traps.length || sim.time < sim.trapAt) return;
  sim.trapAt = sim.time + 50;
  const def = TOWERS.spiketrap;
  let foes: GuardFoe[] | null = null;
  for (const trap of sim.traps) {
    if (trap.sprung) continue;
    if (trap.fireAt) {
      if (sim.time < trap.fireAt) continue;
      trap.sprung = true;
      sim.raidQueue.push({ type: 'land', t: sim.time, tower: 'spiketrap', x: trap.x, y: trap.y, splash: def.splash! });
      blast(sim, 'spiketrap', towerDamage('spiketrap', trap.level), trap, sim.trapSource);
      continue;
    }
    foes ??= sim.raiders();
    if (!foes.some((f) => !isAirborne(sim, f) && tilesBetween(trap.x, trap.y, f.x, f.y) <= def.range)) continue;
    trap.fireAt = sim.time + def.flightMs;
    sim.raidQueue.push({ type: 'trap', t: sim.time, x: trap.x, y: trap.y });
  }
}

/** Tổng sát thương mỗi giây mà tháp còn đứng gây được tại ô (gx, gy), để chọn hướng tấn công. */
export function threatAt(sim: AssaultSim, gx: number, gy: number): number {
  const p = toField(gx, gy);
  let sum = 0;
  for (const b of sim.buildings) {
    if (!b.tower || b.gone) continue;
    const d = tilesBetween(b.x, b.y, p.x, p.y);
    const def = b.tower.def;
    if (d > def.range || (def.minRange && d < def.minRange)) continue;
    sum += ((b.tower.dmg * 1000) / def.everyMs) * (def.splash ? 2 : 1);
  }
  return sum;
}

export const tileOf = (f: { x: number; y: number }): { x: number; y: number } => toTile(f.x, f.y);
