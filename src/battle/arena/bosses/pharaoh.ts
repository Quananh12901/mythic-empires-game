/** Pharaoh Bất Tử: cất mạng trong ba bình linh hồn, đặt ấn nguyền lên tướng, hồi sinh thành hiện thân mặt trời. */
import { BOSS_HEX } from '../../../config/bosses';
import { ARENA } from '../types';
import { callMinions } from '../enemies';
import type { BossKit } from './types';
import { addZone, floorDist, heroesAlive } from './zones';
import { curse, fx, plantProp, propsOf } from './core';

export const PHARAOH = {
  jars: 3,
  jarHp: 0.045,
  /** Máu khi đứng dậy: gốc, cộng thêm cho mỗi bình còn nguyên. */
  riseBase: 0.25,
  risePerJar: 0.12,
  scarabR: 138,
  scarabs: { unit: 'scarab', count: 2, max: 4, hpScale: 0.55 },
  sandR: 132,
  sandMs: 4000,
  sandEvery: 500,
  sandPull: 62,
  sandSlowMs: 700,
  /** Số cột nắng quét ngang sân và nhịp giữa hai cột. */
  columns: 7,
  columnGap: 340,
  markR: 150,
  markMs: 2600,
  beamR: 72,
  beamSpeed: 138,
  beamMs: 4000,
  beamEvery: 330,
} as const;

export const pharaohKit: BossKit = {
  tick(sim, u) {
    u.boss!.gauge = propsOf(sim, u).length;
  },
  onPhase(sim, u, phase) {
    if (phase !== 2) return;
    // Ba bình dựng sau lưng Pharaoh, cách nhau đủ xa để không trúng chung một đòn.
    const hero = heroesAlive(sim)[0];
    const side = hero && hero.x > u.x ? -1 : 1;
    for (let i = 0; i < PHARAOH.jars; i++) {
      const x = i === 1 ? u.x + side * 170 : u.x - side * (60 + 70 * sim.rand());
      const o = plantProp(sim, u, 'jar', 'Bình Linh Hồn', { x, y: 370 + i * 100 }, PHARAOH.jarHp);
      fx(sim, u, 'jarRise', o);
    }
    u.boss!.gauge = PHARAOH.jars;
  },
  riseHp: (sim, u) => PHARAOH.riseBase + PHARAOH.risePerJar * propsOf(sim, u).length,
  onRise(sim, u) {
    // Bình còn lại đã dùng hết để gọi hồn về.
    for (const o of propsOf(sim, u)) {
      o.alive = false;
      o.hp = 0;
      fx(sim, u, 'jarBreak', o, { toX: u.x, toY: u.y });
    }
    u.boss!.gauge = 0;
  },
  onPropDown(sim, u, prop) {
    fx(sim, u, 'jarBreak', prop);
  },
  dealt: (sim, _u, who) => 1 + BOSS_HEX.curse.taken * (who.u.hex && sim.time < who.u.hex.curseUntil ? who.u.hex.curse : 0),
  onLand(sim, _u, who, lingering) {
    if (!lingering) curse(sim, who, 1);
  },
  cast(sim, u, m, a, target) {
    const T = PHARAOH;
    switch (m.id) {
      case 'scarabCall':
        addZone(sim, u, m, {
          shape: 'circle',
          x: u.x,
          y: u.y,
          r: T.scarabR,
          act: a,
          onStrike: () => {
            fx(sim, u, 'summon');
            callMinions(sim, u, T.scarabs);
          },
        });
        return;
      case 'quicksand': {
        const hitAt = sim.time + m.windup;
        addZone(sim, u, m, {
          shape: 'circle',
          x: target.x,
          y: target.y,
          r: T.sandR,
          mult: m.mult,
          endAt: hitAt + T.sandMs,
          every: T.sandEvery,
          tickMult: 1.1,
          onStrike: () => {
            const z = sim.bossZones.find((o) => o.skill === 'quicksand' && o.struck && !o.pull);
            if (z) z.pull = { speed: T.sandPull, reach: T.sandR };
          },
          onHit: (who) => {
            if (who.kind === 'unit') who.u.slowedUntil = Math.max(who.u.slowedUntil, sim.time + T.sandSlowMs);
          },
        });
        return;
      }
      case 'sunSweep': {
        const w = ARENA.width / T.columns;
        // Quét từ phía Pharaoh sang phía bên kia, nên chạy ngược về phía nó là vào chỗ vừa tắt.
        const fromRight = u.x > ARENA.width / 2;
        const seen = new Set<number>();
        for (let i = 0; i < T.columns; i++) {
          const k = fromRight ? T.columns - 1 - i : i;
          const warnAt = sim.time + Math.max(0, i - 2) * T.columnGap;
          addZone(sim, u, m, { shape: 'column', x: w * (k + 0.5), y: 465, r: w / 2, warnAt, hitAt: sim.time + m.windup + i * T.columnGap, act: a, seen });
        }
        return T.columns * T.columnGap;
      }
      case 'sunMark': {
        // Đặt lên tướng chính nếu còn đứng, không thì lên người đang bị nhắm.
        const hero = sim.player.hero.alive ? sim.player.hero : target;
        addZone(sim, u, m, {
          shape: 'circle',
          x: hero.x,
          y: hero.y,
          r: T.markR,
          warnAt: sim.time + m.windup,
          hitAt: sim.time + m.windup + T.markMs,
          chase: { id: hero.id, speed: Infinity },
        });
        return;
      }
      case 'raBeam': {
        const far = heroesAlive(sim).sort((p, q) => floorDist(q, u) - floorDist(p, u))[0] ?? target;
        const hitAt = sim.time + m.windup;
        addZone(sim, u, m, {
          shape: 'circle',
          x: u.x + u.facing * 150,
          y: u.y,
          r: T.beamR,
          endAt: hitAt + T.beamMs,
          every: T.beamEvery,
          tickMult: m.mult,
          chase: { id: far.id, speed: T.beamSpeed },
        });
        return;
      }
    }
  },
};
