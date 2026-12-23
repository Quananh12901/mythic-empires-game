/** Nữ Hoàng Băng: phủ tầng lạnh tới khi đóng băng, khiên dội đòn, bão chừa mắt bão, và Kén Băng phải phá cho kịp giờ. */
import type { BattleSim } from '../../BattleSim';
import type { Unit } from '../types';
import type { BossKit } from './types';
import { addZone, floorDist, heroesAlive } from './zones';
import { breakPoise, chill, fx, moveDef, startMove, sting, stun, victimOf } from './core';

export const FROST = {
  /** Hàn khí toả quanh Nữ Hoàng: đứng trong bán kính này thì cứ một nhịp dính thêm một tầng lạnh. */
  auraR: 170,
  auraEvery: 2500,
  lanceLen: 640,
  lanceR: 34,
  /** Góc lệch giữa hai ngọn thương (radian trên sàn). */
  lanceSpread: 0.42,
  bloomR: 92,
  bloomCold: 2,
  wallR: 140,
  wallShield: 0.05,
  wallMs: 6000,
  /** Khiên băng dội lại một phần đòn cận chiến. */
  reflect: 1,
  reflectGap: 600,
  eyeR: 172,
  stormMs: 2700,
  stormEvery: 450,
  cocoonShield: 0.11,
  cocoonMs: 9000,
  cocoonBreakMs: 3600,
  icicleR: 74,
  icicleEvery: 1150,
  icicleWarn: 900,
  icicleMult: 3.8,
  blastFreezeMs: 1800,
} as const;

const inCocoon = (u: Unit) => (u.boss!.memo.cocoonUntil ?? 0) > 0;

function raise(sim: BattleSim, u: Unit, pct: number, ms: number): void {
  u.shield = Math.round(u.maxHp * pct);
  u.shieldUntil = sim.time + ms;
  sim.emit({ type: 'shield', t: sim.time, unit: u.id, amount: u.shield, on: true });
}

/** Phá được kén trước giờ: Nữ Hoàng vỡ thế. */
function crackCocoon(sim: BattleSim, u: Unit): void {
  u.boss!.memo.cocoonUntil = 0;
  u.shield = 0;
  sim.bossZones = sim.bossZones.filter((z) => z.by !== u.id);
  fx(sim, u, 'cocoonBreak');
  breakPoise(sim, u, FROST.cocoonBreakMs);
}

export const frostKit: BossKit = {
  tick(sim, u) {
    const b = u.boss!;
    if (sim.time >= (b.memo.auraAt ?? 0) && sim.time >= b.brokenUntil && sim.time >= b.braceUntil) {
      b.memo.auraAt = sim.time + FROST.auraEvery;
      for (const h of heroesAlive(sim)) if (floorDist(h, u) <= FROST.auraR) chill(sim, u, victimOf(h), 1);
    }
    if (b.memo.cocoonDue && sim.time >= b.braceUntil && !u.action) {
      b.memo.cocoonDue = 0;
      const target = heroesAlive(sim)[0];
      if (target) startMove(sim, u, moveDef('iceCocoon'), target);
    }
    if (!inCocoon(u)) return;
    b.poiseLockUntil = Math.max(b.poiseLockUntil, sim.time + 100);
    if (sim.time >= b.memo.cocoonUntil) {
      // Hết giờ mà kén còn nguyên: cả sân bị đóng băng.
      b.memo.cocoonUntil = 0;
      u.shield = 0;
      const m = moveDef('iceCocoon');
      addZone(sim, u, m, { shape: 'field', r: 0, hitAt: sim.time, onHit: (who) => stun(sim, who, FROST.blastFreezeMs) });
      return;
    }
    if (sim.time < b.memo.icicleAt) return;
    b.memo.icicleAt = sim.time + FROST.icicleEvery;
    const seen = new Set<number>();
    for (const h of heroesAlive(sim).slice(0, 3)) {
      addZone(sim, u, moveDef('iceCocoon'), { shape: 'circle', x: h.x, y: h.y, r: FROST.icicleR, mult: FROST.icicleMult, hitAt: sim.time + FROST.icicleWarn, seen });
    }
  },
  onPhase(_sim, u) {
    // Gồng xong thì vào kén (tick lo). Kén cũ còn dở thì bỏ.
    u.shield = 0;
    u.boss!.memo.cocoonUntil = 0;
    u.boss!.memo.cocoonDue = 1;
  },
  onShieldBroken(sim, u) {
    if (inCocoon(u)) crackCocoon(sim, u);
  },
  onLand(sim, u, who, lingering) {
    // Đòn dội lại từ khiên không phủ lạnh.
    if (!lingering || u.boss!.lastMove === 'blizzardEye') chill(sim, u, who, 1);
  },
  onTouched(sim, u, who) {
    if (u.shield > 0 && !inCocoon(u)) sting(sim, u, who, FROST.reflect, FROST.reflectGap, 'reflect');
  },
  can(sim, u, m, target) {
    if (inCocoon(u) || u.boss!.memo.cocoonDue) return false;
    if (m.id === 'iceWall') return Math.abs(target.x - u.x) <= sim.reach(u) + 100 && Math.abs(target.y - u.y) <= 70;
    return true;
  },
  cast(sim, u, m, a, target) {
    const T = FROST;
    switch (m.id) {
      case 'iceLance': {
        const mid = Math.atan2((target.y - u.y) * 2, target.x - u.x);
        const n = u.boss!.phase >= 3 ? 5 : 3;
        const seen = new Set<number>();
        for (let i = 0; i < n; i++) {
          addZone(sim, u, m, { shape: 'line', x: u.x, y: u.y, r: T.lanceR, len: T.lanceLen, angle: mid + (i - (n - 1) / 2) * T.lanceSpread, act: a, seen });
        }
        return;
      }
      case 'iceBloom': {
        const seen = new Set<number>();
        for (const h of heroesAlive(sim)) {
          addZone(sim, u, m, { shape: 'circle', x: h.x, y: h.y, r: T.bloomR, act: a, seen, onHit: (who) => chill(sim, u, who, T.bloomCold) });
        }
        return;
      }
      case 'iceWall':
        addZone(sim, u, m, {
          shape: 'circle',
          x: u.x + u.facing * sim.reach(u) * 0.9,
          y: u.y,
          r: T.wallR,
          act: a,
          onStrike: () => raise(sim, u, T.wallShield, T.wallMs),
        });
        return;
      case 'blizzardEye':
        addZone(sim, u, m, {
          shape: 'field',
          r: 0,
          safe: [{ x: u.x, y: u.y, r: T.eyeR, onBoss: true }],
          endAt: sim.time + m.windup + T.stormMs,
          every: T.stormEvery,
          tickMult: m.mult,
          act: a,
        });
        return;
      case 'iceCocoon': {
        const b = u.boss!;
        raise(sim, u, T.cocoonShield, T.cocoonMs + m.windup + 200);
        b.memo.cocoonUntil = sim.time + m.windup + T.cocoonMs;
        b.memo.icicleAt = sim.time + m.windup;
        // Kén đang khép thì chưa đập được, để người chơi kịp dồn chiêu.
        b.braceUntil = Math.max(b.braceUntil, sim.time + m.windup);
        // Tuyệt kỹ dừng hình có ngắt động tác thì Nữ Hoàng vẫn đứng yên trong kén.
        b.idleUntil = b.memo.cocoonUntil;
        fx(sim, u, 'cocoon');
        return;
      }
    }
  },
};
