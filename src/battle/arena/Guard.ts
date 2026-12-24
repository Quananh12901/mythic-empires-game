import type { BattleSim } from '../BattleSim';
import { FOREST_UNITS, forestIdOf, impactMs, skillDef } from '../../config/forest';
import { bossMove, type BossSkillId } from '../../config/bosses';
import { inZone } from './bosses/zones';
import { ENEMY_PUNCH, type Unit } from './types';
import { skillAim } from './enemies';

/** Mọi mốc đều dùng mili giây của trận, kể cả khi đổi tốc độ. */
export const GUARD = { duration: 800, perfect: 400, cooldown: 4500, counter: 1.4, streak: 2000 } as const;

export class BattleGuard {
  readyAt = 0;
  until = 0;
  blocked = 0;
  counters = 0;
  streak = 0;
  best = 0;
  lastHit = -Infinity;

  raise(now: number): boolean {
    if (now < this.readyAt) return false;
    this.until = now + GUARD.duration;
    this.readyAt = now + GUARD.cooldown;
    return true;
  }

  intercept(now: number): 'perfect' | 'block' | null {
    if (now >= this.until) return null;
    const perfect = now <= this.until - GUARD.duration + GUARD.perfect;
    this.until = 0;
    this.blocked++;
    if (perfect) this.counters++;
    return perfect ? 'perfect' : 'block';
  }

  recordStrike(now: number): void {
    this.streak = now - this.lastHit <= GUARD.streak ? this.streak + 1 : 1;
    this.best = Math.max(this.best, this.streak);
    this.lastHit = now;
  }
}

export interface Threat {
  source: Unit;
  name: string;
  /** Tâm vùng sát thương tính theo vị trí hiện tại, có thể đổi khi mục tiêu di chuyển. */
  x: number;
  y: number;
  radius: number;
  remaining: number;
  progress: number;
  skill: boolean;
  /** Vùng chiêu của boss Đấu trường: sàn đã tự vẽ hình vùng. */
  zone?: BossSkillId;
}

/** Chỉ báo đòn đang nhắm vào chủ tướng. Ưu tiên đòn sắp chạm trước. */
export function incoming(sim: BattleSim): Threat | null {
  const hero = sim.player.hero;
  if (sim.ended || !hero.alive || hero.untargetable || sim.time < sim.cinematicUntil) return null;
  let soonest: Threat | null = null;
  for (const u of sim.units) {
    const a = u.action;
    if (!u.alive || u.team !== 'enemy' || !a) continue;
    let x = hero.x, y = hero.y, radius = 76, delay: number;
    let name = 'Đòn đánh';
    if (a.kind === 'enemySkill' && a.skill) {
      const skill = skillDef(a.skill);
      if (!skill) continue;
      delay = impactMs(skill);
      radius = skill.radius;
      name = skill.name;
      if (sim.time >= a.start + delay) continue;
      const point = skillAim(sim, u, skill, a.targetId ?? -1)
        .find(p => Math.hypot(p.x - hero.x, (p.y - hero.y) * 2) <= radius);
      if (!point) continue;
      x = point.x;
      y = point.y;
    } else if (a.kind === 'enemyPunch' && a.targetId === hero.id) {
      if (sim.dist(u, hero) > sim.reach(u) * 1.7) continue;
      const id = forestIdOf(u.look);
      delay = id ? FOREST_UNITS[id].attack.hitAt : ENEMY_PUNCH.hitAt;
    } else continue;
    const remaining = a.start + delay - sim.time;
    if (remaining <= 0 || (soonest && remaining >= soonest.remaining)) continue;
    soonest = { source: u, name, x, y, radius, remaining, progress: 1 - remaining / delay, skill: a.kind === 'enemySkill' };
  }
  // Vùng chiêu của boss Đấu trường đang phủ chỗ đứng của chủ tướng.
  for (const z of sim.bossZones) {
    if (z.struck || z.place || sim.time < z.warnAt || z.mult <= 0 || !inZone(z, hero)) continue;
    const remaining = z.hitAt - sim.time;
    const source = sim.unit(z.by);
    if (!source || remaining <= 0 || (soonest && remaining >= soonest.remaining)) continue;
    const total = Math.max(1, z.hitAt - z.warnAt);
    soonest = { source, name: bossMove(z.skill)?.name ?? 'Chiêu của boss', x: hero.x, y: hero.y, radius: 62, remaining, progress: 1 - remaining / total, skill: true, zone: z.skill };
  }
  return soonest;
}
