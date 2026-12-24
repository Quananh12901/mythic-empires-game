/** Cổ Thụ Ma Thần: Tâm Rễ hồi máu, Vỏ Gai, rễ trồi dưới chân và cơn thịnh nộ chừa vài vòng lá xanh. */
import type { BattleSim } from '../../BattleSim';
import type { Unit } from '../types';
import type { BossKit, Pt, SafeSpot } from './types';
import { addZone, floorDist, heroesAlive, onFloor, spotOf } from './zones';
import { fx, healBoss, plantProp, propsOf, root, sting, stun } from './core';

export const TREANT = {
  /** Mốc máu mọc Tâm Rễ, số Tâm Rễ mỗi lần và tối đa cùng lúc. */
  heartAt: [0.75, 0.5, 0.25],
  hearts: 2,
  maxHearts: 4,
  heartHp: 0.035,
  /** Mỗi Tâm Rễ: hồi chừng này máu boss mỗi giây và giảm sát thương boss nhận. */
  heartHeal: 0.006,
  heartGuard: 0.12,
  /** Vỏ Gai: sát thương trả lại và khoảng cách giữa hai lần cho một người. */
  thorn: 0.9,
  thornGap: 450,
  slamR: 150,
  secondSlamMs: 620,
  cageR: 88,
  rootMs: 1500,
  sporeR: 96,
  sporeMs: 5000,
  sporeEvery: 500,
  spearR: 58,
  spearStep: 96,
  spearCount: 7,
  spearGap: 100,
  leafR: 112,
} as const;

/** Dựng Tâm Rễ hai bên boss, lệch về phía các tướng để với tới được. */
function plantHearts(sim: BattleSim, u: Unit): void {
  const room = TREANT.maxHearts - propsOf(sim, u).length;
  const hero = heroesAlive(sim)[0];
  const side = hero && hero.x > u.x ? 1 : -1;
  for (let i = 0; i < Math.min(TREANT.hearts, room); i++) {
    const at = { x: u.x + side * (120 + 90 * sim.rand()), y: 465 + (i % 2 ? 1 : -1) * (62 + 34 * sim.rand()) };
    const o = plantProp(sim, u, 'heart', 'Tâm Rễ', at, TREANT.heartHp);
    fx(sim, u, 'heartGrow', o);
  }
}

/** Các vòng lá an toàn: một vòng gần tướng chính, một vòng gần boss, một vòng ở xa. */
export function leafCircles(sim: BattleSim, u: Unit): SafeSpot[] {
  const out: SafeSpot[] = [];
  const hero = spotOf(sim, sim.player.hero.id, u) ?? u;
  // Không vòng nào mọc sẵn dưới chân tướng: phải chạy mới thoát.
  const add = (p: Pt) => {
    const at = onFloor(p, 110);
    if (floorDist(at, hero) > TREANT.leafR + 30 && out.every((s) => floorDist(s, at) > TREANT.leafR * 2.1)) out.push({ ...at, r: TREANT.leafR });
  };
  // Gần mép sân thì vòng đầu mọc về phía giữa sân.
  const turn = hero.x < 340 ? 1 : hero.x > 860 ? -1 : sim.rand() < 0.5 ? 1 : -1;
  // Đủ xa để phải chạy, đủ gần để kịp chạy.
  add({ x: hero.x + turn * (170 + 60 * sim.rand()), y: 370 + 190 * sim.rand() });
  add({ x: u.x - turn * (150 + 60 * sim.rand()), y: 370 + 190 * sim.rand() });
  // Vòng thứ ba ở đâu đó trên sân; hai vòng đầu dính nhau thì thử thêm vài chỗ cho đủ.
  for (let i = 0; i < 8 && out.length < 3; i++) add({ x: 150 + 900 * sim.rand(), y: 370 + 190 * sim.rand() });
  return out;
}

export const treantKit: BossKit = {
  init(_sim, u) {
    u.boss!.memo.nextHeart = 0;
  },
  tick(sim, u, dt) {
    const b = u.boss!;
    const rate = u.hp / u.maxHp;
    // Mỗi mốc máu mọc một lứa Tâm Rễ, kể cả khi một đòn đánh tụt qua nhiều mốc.
    while (b.memo.nextHeart < TREANT.heartAt.length && rate <= TREANT.heartAt[b.memo.nextHeart]) {
      b.memo.nextHeart++;
      plantHearts(sim, u);
    }
    const hearts = propsOf(sim, u);
    b.gauge = hearts.length;
    if (!hearts.length || sim.time < b.braceUntil) return;
    b.memo.heal = (b.memo.heal ?? 0) + dt;
    if (b.memo.heal < 1000) return;
    b.memo.heal -= 1000;
    const got = healBoss(sim, u, u.maxHp * TREANT.heartHeal * hearts.length);
    if (got > 0) for (const [i, o] of hearts.entries()) fx(sim, u, 'heartHeal', o, { toX: u.x, toY: u.y, amount: i ? 0 : got });
  },
  taken: (_sim, u) => 1 - TREANT.heartGuard * u.boss!.gauge,
  onTouched(sim, u, who) {
    if (u.boss!.phase >= 2 && u.boss!.gauge > 0) sting(sim, u, who, TREANT.thorn, TREANT.thornGap, 'thorn');
  },
  onPropDown(sim, u, prop) {
    fx(sim, u, 'heartBreak', prop);
  },
  can(sim, u, m, target) {
    if (m.id !== 'rootSlam') return true;
    return Math.abs(target.x - u.x) <= sim.reach(u) + 100 && Math.abs(target.y - u.y) <= 70;
  },
  cast(sim, u, m, a, target) {
    const T = TREANT;
    switch (m.id) {
      case 'rootSlam': {
        const front = () => ({ x: u.x + u.facing * sim.reach(u) * 0.9, y: u.y });
        addZone(sim, u, m, { shape: 'circle', ...front(), r: T.slamR, act: a });
        if (u.boss!.phase < 2) return;
        // Cú thứ hai nhắm lại vào chỗ tướng vừa chạy tới.
        const warnAt = sim.time + m.windup + 60;
        addZone(sim, u, m, {
          shape: 'circle',
          r: T.slamR * 0.9,
          warnAt,
          hitAt: warnAt + T.secondSlamMs,
          act: a,
          place: () => {
            const p = spotOf(sim, target.id, u);
            if (!p) return front();
            const d = Math.max(1, floorDist(u, p));
            const k = Math.min(1, 190 / d);
            sim.face(u, p.x - u.x, 1);
            return { x: u.x + (p.x - u.x) * k, y: u.y + (p.y - u.y) * k };
          },
        });
        return T.secondSlamMs + 60;
      }
      case 'rootCage': {
        const seen = new Set<number>();
        for (const h of heroesAlive(sim)) {
          addZone(sim, u, m, { shape: 'circle', x: h.x, y: h.y, r: T.cageR, act: a, seen, onHit: (who) => root(sim, who, T.rootMs) });
        }
        return;
      }
      case 'sporeField': {
        const aim = spotOf(sim, target.id, u)!;
        const turn = sim.rand() * Math.PI * 2;
        for (let i = 0; i < 3; i++) {
          const at = i === 0 ? aim : onFloor({ x: aim.x + Math.cos(turn + i * 2.2) * 200, y: aim.y + Math.sin(turn + i * 2.2) * 95 }, 90);
          const hitAt = sim.time + m.windup + i * 140;
          addZone(sim, u, m, { shape: 'circle', ...at, r: T.sporeR, hitAt, endAt: hitAt + T.sporeMs, every: T.sporeEvery, tickMult: m.mult });
        }
        return;
      }
      case 'rootSpear': {
        const ang = Math.atan2((target.y - u.y) * 2, target.x - u.x);
        const seen = new Set<number>();
        for (let i = 0; i < T.spearCount; i++) {
          const d = 70 + i * T.spearStep;
          const at = { x: u.x + Math.cos(ang) * d, y: u.y + (Math.sin(ang) * d) / 2 };
          if (at.x < 20 || at.x > 1180 || at.y < 315 || at.y > 615) break;
          addZone(sim, u, m, { shape: 'circle', ...at, r: T.spearR, hitAt: sim.time + m.windup + i * T.spearGap, act: a, seen, onHit: (who) => stun(sim, who, 550) });
        }
        return T.spearCount * T.spearGap * 0.6;
      }
      case 'forestWrath':
        addZone(sim, u, m, { shape: 'field', r: 0, safe: leafCircles(sim, u), act: a });
        return;
    }
  },
};
