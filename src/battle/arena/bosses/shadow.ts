/** Chúa Tể Hắc Ám: nhặt linh hồn của người gục, tan vào bóng tối rồi hiện ra sau lưng, gọi lính bóng, mở hố đen. */
import type { BattleSim } from '../../BattleSim';
import { callMinions } from '../enemies';
import type { AllyHeroUnit, Unit } from '../types';
import type { BossKit, Pt } from './types';
import { addZone, heroesAlive, onFloor, spotOf } from './zones';
import { appear, fx, moveDef, refreshPower, startMove, vanish } from './core';

export const SHADOW = {
  maxSouls: 8,
  soulPower: 0.04,
  hammerR: 128,
  /** Hai vòng chấn động lan ra sau cú nện. */
  rings: [
    { inner: 128, r: 235, after: 420 },
    { inner: 235, r: 345, after: 840 },
  ],
  legion: { unit: 'shadowSoldier', count: 2, max: 4, hpScale: 0.5 },
  /** Bước Bóng: hồi theo giai đoạn, thời gian biến mất, bán kính cú nện. */
  stepEvery: [9500, 7500, 5800],
  stepHideMs: 420,
  stepR: 118,
  huntHits: [0, 4, 6],
  huntGap: 460,
  huntWarn: 700,
  huntR: 106,
  holeR: 195,
  holePull: 92,
  holeReach: 480,
} as const;

function setSouls(u: Unit, n: number): void {
  const b = u.boss!;
  b.gauge = n;
  b.rage = 1 + SHADOW.soulPower * n;
  refreshPower(u);
}

/** Người yếu máu nhất trong các tướng còn đứng. */
const weakest = (sim: BattleSim): Unit | AllyHeroUnit | undefined => heroesAlive(sim).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];

/** Chỗ đứng sau lưng một người, còn trong sân. */
function behind(h: Unit | AllyHeroUnit): Pt {
  const x = h.x - h.facing * 96;
  return onFloor({ x: x < 190 || x > 1010 ? h.x + h.facing * 96 : x, y: h.y }, 190);
}

export const shadowKit: BossKit = {
  init(sim, u) {
    u.boss!.memo.stepAt = sim.time + moveDef('shadowStep').first;
  },
  tick(sim, u) {
    const b = u.boss!;
    if (sim.time < b.memo.stepAt || u.action || sim.time < b.braceUntil || sim.time < b.brokenUntil || sim.time < b.hiddenUntil) return;
    const prey = weakest(sim);
    if (!prey) return;
    b.memo.stepAt = sim.time + SHADOW.stepEvery[b.phase - 1];
    startMove(sim, u, moveDef('shadowStep'), prey);
  },
  onDeathNear(sim, u, dead) {
    const b = u.boss!;
    if (b.gauge >= SHADOW.maxSouls) return;
    fx(sim, u, 'soul', dead, { toX: u.x, toY: u.y });
    setSouls(u, b.gauge + 1);
  },
  onBreak(sim, u) {
    if (!u.boss!.gauge) return;
    fx(sim, u, 'soulFree', u, { amount: u.boss!.gauge });
    setSouls(u, 0);
  },
  onPhase(sim, u) {
    u.boss!.memo.stepAt = Math.max(u.boss!.memo.stepAt, sim.time + 5000);
  },
  can(sim, u, m, target) {
    if (m.id === 'darkHammer') return Math.abs(target.x - u.x) <= sim.reach(u) + 110 && Math.abs(target.y - u.y) <= 75;
    if (m.id === 'shadowLegion') return sim.units.filter((o) => o.alive && o.calledBy === u.id).length <= SHADOW.legion.max - 2;
    return true;
  },
  cast(sim, u, m, a, target) {
    const T = SHADOW;
    const b = u.boss!;
    switch (m.id) {
      case 'darkHammer': {
        const at = { x: u.x + u.facing * sim.reach(u) * 0.9, y: u.y };
        const hitAt = sim.time + m.windup;
        addZone(sim, u, m, { shape: 'circle', ...at, r: T.hammerR, act: a });
        for (const g of T.rings) addZone(sim, u, m, { shape: 'ring', ...at, r: g.r, inner: g.inner, mult: m.mult * 0.7, warnAt: sim.time + m.windup * 0.45, hitAt: hitAt + g.after, act: a });
        return;
      }
      case 'shadowLegion':
        sim.schedule(sim.time + m.windup, a.token, () => {
          fx(sim, u, 'summon');
          callMinions(sim, u, T.legion);
        });
        return;
      case 'shadowStep': {
        // Tan biến, chọn chỗ sau lưng con mồi, hiện ra rồi mới nện: có đủ thời gian bước đi.
        vanish(sim, u, T.stepHideMs);
        sim.schedule(sim.time + T.stepHideMs, a.token, () => {
          const prey = heroesAlive(sim).find((h) => h.id === target.id) ?? weakest(sim);
          if (!prey) return;
          appear(sim, u, behind(prey));
          sim.face(u, prey.x - u.x, 1);
          addZone(sim, u, m, { shape: 'circle', x: prey.x, y: prey.y, r: T.stepR, act: a });
        });
        return T.stepHideMs;
      }
      case 'nightHunt': {
        const n = T.huntHits[b.phase - 1] || 4;
        const total = m.windup + n * T.huntGap + T.huntWarn;
        vanish(sim, u, total);
        const list = heroesAlive(sim).map((h) => h.id);
        for (let i = 0; i < n; i++) {
          const warnAt = sim.time + m.windup + i * T.huntGap;
          addZone(sim, u, m, { shape: 'circle', r: T.huntR, warnAt, hitAt: warnAt + T.huntWarn, place: () => spotOf(sim, list[i % list.length], u) });
        }
        // Hiện ra ở chỗ nhát cuối.
        sim.schedule(sim.time + total, a.token, () => {
          const prey = weakest(sim);
          appear(sim, u, prey ? behind(prey) : undefined);
        });
        return Math.max(0, total + 350 - (m.windup + m.recover));
      }
      case 'blackHole': {
        const mid = heroesAlive(sim);
        const at = onFloor({ x: mid.reduce((s, h) => s + h.x, 0) / mid.length, y: mid.reduce((s, h) => s + h.y, 0) / mid.length }, 200);
        addZone(sim, u, m, { shape: 'circle', ...at, r: T.holeR, act: a, pull: { speed: T.holePull, reach: T.holeReach } });
        return;
      }
    }
  },
};
