/** Vô Minh ở Đấu trường: nuốt năng lượng, làm câm lặng, và ra phép tính mà chỉ vòng có đáp án đúng là an toàn. */
import { applyMark } from '../../../config/counters';
import type { BattleSim } from '../../BattleSim';
import type { Unit } from '../types';
import type { BossKit, SafeSpot } from './types';
import { addZone, heroesAlive, onFloor, spotOf } from './zones';
import { fx, healBoss, moveDef, startMove } from './core';

export const VO_MINH = {
  /** Ra câu hỏi mỗi khi mất chừng này máu. */
  riddleEvery: 0.2,
  answerR: 104,
  /** Mỗi đòn trúng: năng lượng tướng mất và phần máu nó hồi. */
  drainEnergy: 8,
  drainHeal: 0.006,
  orbs: [3, 4, 5],
  orbGap: 430,
  orbR: 96,
  bellR: 215,
  silenceMs: 2500,
  tideGapR: 74,
} as const;

export interface Riddle {
  text: string;
  answer: number;
  options: [number, number, number];
}

/** Phép tính vừa sức: cộng, trừ trong 100 và bảng nhân. Hai đáp án sai nằm gần đáp án đúng. */
export function makeRiddle(rand: () => number): Riddle {
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const kind = int(0, 2);
  let text: string;
  let answer: number;
  if (kind === 0) {
    const a = int(3, 9);
    const b = int(4, 9);
    text = `${a} × ${b}`;
    answer = a * b;
  } else if (kind === 1) {
    const a = int(17, 58);
    const b = int(14, 39);
    text = `${a} + ${b}`;
    answer = a + b;
  } else {
    const a = int(45, 98);
    const b = int(16, 39);
    text = `${a} − ${b}`;
    answer = a - b;
  }
  const near = [-10, -3, -2, -1, 1, 2, 3, 10].filter((d) => answer + d > 0);
  const i = int(0, near.length - 1);
  const j = (i + int(1, near.length - 1)) % near.length;
  const options = [answer, answer + near[i], answer + near[j]];
  // Xáo thứ tự ba vòng.
  for (let k = 2; k > 0; k--) {
    const r = int(0, k);
    [options[k], options[r]] = [options[r], options[k]];
  }
  return { text, answer, options: options as [number, number, number] };
}

function ask(sim: BattleSim, u: Unit): void {
  const target = heroesAlive(sim)[0];
  if (target) startMove(sim, u, moveDef('riddle'), target);
}

export const voMinhKit: BossKit = {
  init(_sim, u) {
    u.boss!.memo.nextRiddle = 1 - VO_MINH.riddleEvery;
  },
  tick(sim, u) {
    const b = u.boss!;
    const rate = u.hp / u.maxHp;
    if (rate > b.memo.nextRiddle || u.action || sim.time < b.braceUntil || sim.time < b.brokenUntil) return;
    // Một đòn đánh tụt nhiều mốc thì cũng chỉ hỏi một câu.
    while (b.memo.nextRiddle >= rate && b.memo.nextRiddle > 0) b.memo.nextRiddle -= VO_MINH.riddleEvery;
    ask(sim, u);
  },
  onLand(sim, u, who, lingering) {
    if (lingering) return;
    if (who.kind === 'unit' && who.u === sim.player.hero && !who.u.saint) who.u.energy = Math.max(0, who.u.energy - VO_MINH.drainEnergy);
    healBoss(sim, u, u.maxHp * VO_MINH.drainHeal);
    fx(sim, u, 'drain', who.u, { toX: u.x, toY: u.y });
  },
  cast(sim, u, m, a, target) {
    const T = VO_MINH;
    const b = u.boss!;
    switch (m.id) {
      case 'mindOrbs':
        for (let i = 0; i < T.orbs[b.phase - 1]; i++) {
          const warnAt = sim.time + i * T.orbGap;
          addZone(sim, u, m, { shape: 'circle', r: T.orbR, warnAt, hitAt: warnAt + m.windup, place: () => spotOf(sim, target.id, u) });
        }
        return;
      case 'hushBell':
        addZone(sim, u, m, {
          shape: 'circle',
          x: u.x,
          y: u.y,
          r: T.bellR,
          act: a,
          onHit: (who) => {
            applyMark(who.u, 'silence', sim.time + T.silenceMs);
            fx(sim, u, 'silence', who.u);
          },
        });
        return;
      case 'memoryTide': {
        const hero = spotOf(sim, target.id, u)!;
        const turn = hero.x < 600 ? 1 : -1;
        const x = Math.max(140, Math.min(1060, hero.x + turn * (130 + 90 * sim.rand())));
        addZone(sim, u, m, { shape: 'field', r: 0, gap: { x, r: T.tideGapR }, act: a });
        return;
      }
      case 'riddle': {
        const q = makeRiddle(sim.rand);
        const mid = spotOf(sim, sim.player.hero.id, u) ?? u;
        const cx = Math.max(330, Math.min(870, mid.x));
        const safe: SafeSpot[] = q.options.map((n, i) => ({
          ...onFloor({ x: cx + (i - 1) * 225, y: i === 1 ? 400 : 535 }, 110),
          r: T.answerR,
          label: String(n),
          right: n === q.answer,
        }));
        const right = safe.find((s) => s.right)!;
        addZone(sim, u, m, {
          shape: 'field',
          r: 0,
          safe,
          act: a,
          onStrike: () => {
            const inside = sim.player.hero.alive && Math.hypot(sim.player.hero.x - right.x, (sim.player.hero.y - right.y) * 2) <= right.r;
            fx(sim, u, inside ? 'riddleRight' : 'riddleWrong', right, { amount: q.answer });
          },
        });
        sim.emit({ type: 'bossRiddle', t: sim.time, unit: u.id, text: q.text, ms: m.windup });
        return;
      }
    }
  },
};
