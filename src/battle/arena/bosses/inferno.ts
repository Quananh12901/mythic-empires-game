/** Viêm Ma Vương: nhiệt dồn tới 100 thì Phun Trào rồi nguội đá, thân lửa đốt người áp sát, xích kéo người về. */
import type { Unit } from '../types';
import type { BossKit } from './types';
import { addZone, floorDist, heroesAlive, onFloor, spotOf } from './zones';
import { fx, moveDef, root, shove, startMove, sting } from './core';

export const INFERNO = {
  /** Nhiệt mỗi giây theo giai đoạn, mỗi chiêu, và tụt mỗi giây khi đang ướt. */
  heatPerSec: [3.6, 4.6, 5.6],
  heatPerMove: 7,
  wetLoss: 9,
  burnFrom: 50,
  burn: 0.85,
  burnGap: 500,
  coolMs: 4500,
  coolTaken: 0.35,
  slamR: 150,
  poolR: 104,
  poolMs: 5000,
  poolEvery: 500,
  poolMult: 1.5,
  chainLen: 560,
  chainR: 40,
  meteorR: 86,
  meteors: [0, 8, 11],
  meteorGap: 170,
  ringGap: 560,
  waves: 3,
  waveGap: 720,
  waveSpots: 6,
  waveR: 96,
} as const;

function heat(u: Unit, add: number): void {
  const b = u.boss!;
  b.gauge = Math.max(0, Math.min(100, b.gauge + add));
}

export const infernoKit: BossKit = {
  tick(sim, u, dt) {
    const b = u.boss!;
    if (b.memo.coolAt && sim.time >= b.memo.coolAt) {
      // Vừa phun xong: đá nguội lại, đứng im.
      b.memo.coolAt = 0;
      b.memo.coolUntil = sim.time + INFERNO.coolMs;
      b.idleUntil = b.memo.coolUntil;
      b.nextMove = Math.max(b.nextMove, b.idleUntil + 400);
      fx(sim, u, 'cool');
    }
    if (sim.time < (b.memo.coolUntil ?? 0) || sim.time < b.braceUntil || sim.time < b.brokenUntil || b.memo.coolAt) return;
    heat(u, ((sim.time < u.wetUntil ? -INFERNO.wetLoss : INFERNO.heatPerSec[b.phase - 1]) * dt) / 1000);
    if (b.gauge < 100 || u.action) return;
    const target = heroesAlive(sim).sort((p, q) => floorDist(p, u) - floorDist(q, u))[0];
    if (!target) return;
    fx(sim, u, 'overheat');
    startMove(sim, u, moveDef('eruption'), target);
  },
  taken: (sim, u) => (sim.time < (u.boss!.memo.coolUntil ?? 0) ? 1 + INFERNO.coolTaken : 1),
  exposed: (sim, u) => sim.time < (u.boss!.memo.coolUntil ?? 0),
  onTouched(sim, u, who) {
    const b = u.boss!;
    if (b.gauge >= INFERNO.burnFrom && sim.time >= (b.memo.coolUntil ?? 0)) sting(sim, u, who, INFERNO.burn, INFERNO.burnGap, 'burn');
  },
  onPhase(_sim, u) {
    // Sang giai đoạn thì lửa bùng lên ngay, lần Phun Trào kế tiếp tới sớm hơn.
    u.boss!.memo.coolAt = u.boss!.memo.coolUntil = 0;
    heat(u, 25);
  },
  can(sim, u, m, target) {
    if (m.id === 'lavaHammer') return Math.abs(target.x - u.x) <= sim.reach(u) + 100 && Math.abs(target.y - u.y) <= 70;
    return true;
  },
  cast(sim, u, m, a, target) {
    const T = INFERNO;
    const b = u.boss!;
    if (m.id !== 'eruption') heat(u, T.heatPerMove);
    switch (m.id) {
      case 'lavaHammer': {
        const at = { x: u.x + u.facing * sim.reach(u) * 0.9, y: u.y };
        addZone(sim, u, m, {
          shape: 'circle',
          ...at,
          r: T.slamR,
          act: a,
          onStrike: () => {
            const hitAt = sim.time + 500;
            addZone(sim, u, m, { shape: 'circle', ...at, r: T.poolR, mult: 0, hitAt, endAt: hitAt + T.poolMs, every: T.poolEvery, tickMult: T.poolMult });
          },
        });
        return;
      }
      case 'fireChain': {
        const angle = Math.atan2((target.y - u.y) * 2, target.x - u.x);
        addZone(sim, u, m, {
          shape: 'line',
          x: u.x,
          y: u.y,
          r: T.chainR,
          len: T.chainLen,
          angle,
          act: a,
          onHit: (who) => {
            if (who.kind === 'unit' && who.u.shiki) return;
            const side = who.u.x >= u.x ? 1 : -1;
            fx(sim, u, 'pull', who.u, { toX: u.x, toY: u.y });
            shove(sim, who.u, { x: u.x + side * 112, y: u.y }, 300);
            root(sim, who, 900);
            // Kéo được người về thì nện búa ngay.
            b.ready.lavaHammer = Math.min(b.ready.lavaHammer, sim.time);
            b.nextMove = Math.min(b.nextMove, a.end);
            b.lastMove = 'fireChain';
          },
        });
        return;
      }
      case 'meteorRain': {
        const n = T.meteors[b.phase - 1] || 8;
        const list = heroesAlive(sim).map((h) => h.id);
        for (let i = 0; i < n; i++) {
          const warnAt = sim.time + i * T.meteorGap;
          const id = list[(i / 2) % list.length | 0];
          addZone(sim, u, m, {
            shape: 'circle',
            r: T.meteorR,
            warnAt,
            hitAt: warnAt + m.windup,
            // Quả chẵn rơi đúng chân một tướng, quả lẻ rơi quanh đó.
            place: () => {
              const p = spotOf(sim, id, u);
              if (!p) return null;
              return i % 2 === 0 ? p : onFloor({ x: p.x + (sim.rand() - 0.5) * 460, y: 465 + (sim.rand() - 0.5) * 230 }, 80);
            },
          });
        }
        return;
      }
      case 'fireRings': {
        const at = { x: u.x, y: u.y };
        const rings = [
          { inner: 310, r: 460 },
          { inner: 165, r: 310 },
          { inner: 0, r: 165 },
        ];
        rings.forEach((ring, i) => addZone(sim, u, m, { shape: i === 2 ? 'circle' : 'ring', ...at, ...ring, warnAt: sim.time + i * 200, hitAt: sim.time + m.windup + i * T.ringGap, act: a }));
        return;
      }
      case 'eruption': {
        for (let w = 0; w < T.waves; w++) {
          const warnAt = sim.time + w * T.waveGap;
          const spin = sim.rand() * Math.PI * 2;
          // Các vòng cùng đợt có thể chồng nhau: mỗi người chỉ trúng một lần mỗi đợt.
          const seen = new Set<number>();
          for (let i = 0; i < T.waveSpots; i++) {
            addZone(sim, u, m, {
              shape: 'circle',
              r: T.waveR,
              warnAt,
              hitAt: warnAt + m.windup,
              seen,
              // Mỗi đợt có một hai cột nhắm thẳng tướng, các cột khác rải quanh boss.
              place: () => {
                const hero = i < 2 ? heroesAlive(sim)[i] : undefined;
                if (hero) return { x: hero.x, y: hero.y };
                const ang = spin + (i * Math.PI * 2) / T.waveSpots;
                const d = 170 + 110 * w;
                return onFloor({ x: u.x + Math.cos(ang) * d, y: 465 + (Math.sin(ang) * d) / 2.4 }, 80);
              },
            });
          }
        }
        b.gauge = 0;
        b.memo.coolAt = sim.time + m.windup + (T.waves - 1) * T.waveGap + 300;
        return;
      }
    }
  },
};
