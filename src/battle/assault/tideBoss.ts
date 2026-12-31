/**
 * Boss trong Thú triều. Boss đi về Nhà chính, gặp người thì dừng lại đánh, gặp tường thì phá, và tung chiêu theo vùng báo
 * trước. Tên chiêu, nhịp và tư thế lấy ở config/bosses.ts, khoảng cách ở đây tính bằng ô lưới của làng.
 * Boss không có thanh thế đứng và không bị ngắt chiêu; choáng chỉ làm nó khựng một nhịp ngắn.
 */
import { BOSSES, bossMove, type BossId, type BossMoveDef, type BossSkillId } from '../../config/bosses';
import { addWard, applyMark, isSilenced } from '../../config/counters';
import type { RaidTraits } from '../../config/assault';
import { FOREST_UNITS } from '../../config/forest';
import { TIDE_BOSS, TIDE_BOSSES, tidePower, type BeastId } from '../../config/tide';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { spawnBeast, tidePace } from './beasts';
import { pace, targetId } from './defenders';
import { rectDist, tilesBetween, toField, toTile, type Pt } from './grid';
import { routeToBuilding, walkTo } from './move';
import type { SafeTile, TideAct, TideBoss } from './tideTypes';
import { mark, nearestDefender, strike, swing } from './troops';
import type { Mind, RaidBuilding } from './types';
import { nearestBuilding } from './village';
import { addZone, heroesUp, shove, spotOf } from './zones';

const THINK_MS = 220;
/** Boss hiện ra xong đứng nhìn một lúc rồi mới bắt đầu tính chiêu đầu tiên. */
const FIRST_MOVE_MS = 2600;

export const BOSS_TRAITS: RaidTraits = { space: 0, speed: 0, range: TIDE_BOSS.range, prefer: 'any', preferMult: 1, splash: TIDE_BOSS.splash };

/** Kích thước các chiêu, tính bằng ô; thời gian tính bằng mili giây. */
export const TB = {
  /** Cú nện trước mặt đặt cách boss chừng này. */
  ahead: 1.7,
  slamR: 2.2,
  secondSlamMs: 640,
  cageR: 1.25,
  rootMs: 1500,
  poolR: 1.6,
  poolMs: 5000,
  poolEvery: 500,
  poolMult: 0.55,
  spearR: 0.95,
  spearStep: 1.45,
  spears: 6,
  spearGap: 100,
  wrathR: 8,
  leafR: 1.7,
  hammerR: 1.9,
  rings: [
    { inner: 1.9, r: 3.4, after: 420 },
    { inner: 3.4, r: 5, after: 840 },
  ],
  legion: 3,
  legionMax: 6,
  stepHideMs: 480,
  stepR: 1.8,
  stepReach: 14,
  holeR: 2.9,
  holePull: 1.45,
  holeReach: 6.5,
  chainLen: 8,
  chainR: 0.6,
  meteorR: 1.3,
  meteors: [0, 7, 10],
  meteorGap: 170,
  fireRings: [
    { inner: 4.6, r: 6.8 },
    { inner: 2.4, r: 4.6 },
    { inner: 0, r: 2.4 },
  ],
  ringGap: 600,
  lanceLen: 9,
  lanceR: 0.55,
  lanceSpread: 0.42,
  bloomR: 1.35,
  /** Hoa băng nở dưới chân tháp làm tháp ngừng bắn chừng này. */
  towerFreezeMs: 4000,
  chillMs: 2500,
  freezeMs: 900,
  iceWallR: 2.1,
  iceShield: 0.05,
  iceShieldMs: 7000,
  stormR: 7,
  eyeR: 2.3,
  stormMs: 2700,
  stormEvery: 450,
  stormMult: 0.7,
  scarabR: 2.1,
  scarabs: 3,
  scarabMax: 6,
  sandR: 1.95,
  sandMs: 4000,
  sandPull: 0.9,
  rays: 5,
  rayLen: 8,
  rayR: 0.75,
  raySpread: 0.5,
  rayGap: 320,
  markR: 2.3,
  markMs: 2600,
  beamR: 1.15,
  beamSpeed: 2.1,
  beamMs: 4000,
  beamEvery: 330,
  beamMult: 0.8,
  orbs: [3, 4, 5],
  orbR: 1.4,
  orbGap: 430,
  bellR: 3.1,
  hushMs: 2500,
  tideRings: 4,
  tideStep: 2,
  tideGap: 480,
  tideMult: 0.7,
} as const;

export function spawnBoss(sim: AssaultSim, id: BossId, wave: number, at: Pt, own?: { hp: number; atk: number; def: number }): TideBoss {
  const def = FOREST_UNITS[id];
  const s = { ...TIDE_BOSSES[id], ...(own && { hp: own.hp, atk: own.atk, def: own.def }) };
  const power = own ? 1 : tidePower(wave);
  const p = toField(at.x, at.y);
  const u = sim.add({
    side: 'enemy',
    kind: -1,
    hero: null,
    enemyType: null,
    look: `forest:${id}`,
    name: BOSSES[id].name,
    x: p.x,
    y: p.y,
    hp: Math.round(s.hp * power),
    atk: s.atk * power,
    def: s.def,
    heal: 0,
    level: wave,
    speed: 0,
    range: 0,
    cooldownMs: def.attackInterval,
    windupMs: def.attack.hitAt,
    actionMs: def.attack.duration,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  u.beast = id;
  u.next = sim.time + 900;
  u.facing = u.x <= sim.midX ? 1 : -1;
  sim.used++;
  const b: TideBoss = {
    unit: u,
    id,
    wave,
    phase: 1,
    act: null,
    ready: new Map(s.moves.map((m) => [m, sim.time + FIRST_MOVE_MS + bossMove(m)!.first * 0.6] as const)),
    nextMove: sim.time + FIRST_MOVE_MS,
    last: null,
    braceUntil: 0,
    hiddenUntil: 0,
    stunUntil: 0,
    stunFreeAt: 0,
  };
  sim.tide!.waveOf.set(u.id, wave);
  sim.tide!.bosses.push(b);
  sim.raidQueue.push({ type: 'bossEnter', t: sim.time, unit: u.id, boss: id, x: u.x, y: u.y });
  return b;
}

/** Boss vừa đứng dậy sau lần gục đầu: sang giai đoạn cuối. */
export function risenBoss(sim: AssaultSim, u: DefenseUnit): void {
  const b = sim.tide!.bosses.find((o) => o.unit === u);
  if (!b) return;
  b.act = null;
  enterPhase(sim, b, BOSSES[b.id].phases.length);
}

// ------------------------------------------------------------ giai đoạn

function enterPhase(sim: AssaultSim, b: TideBoss, phase: number): void {
  const u = b.unit;
  b.phase = phase;
  b.act = null;
  u.impact = 0;
  show(sim, b);
  b.braceUntil = sim.time + TIDE_BOSS.braceMs;
  u.actionEnd = b.braceUntil;
  b.nextMove = b.braceUntil + 300;
  addWard(u, u.maxHp * TIDE_BOSS.braceShield, sim.time + TIDE_BOSS.braceMs + 2500, sim.time);
  // Tiếng gầm đẩy người đứng sát ra.
  const at = toTile(u.x, u.y);
  for (const f of sim.homeFolk()) {
    const p = toTile(f.x, f.y);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d > TIDE_BOSS.roarTiles) continue;
    const k = (d + TIDE_BOSS.roarPush) / Math.max(0.2, d);
    shove(sim, f, { x: at.x + (p.x - at.x) * k, y: at.y + (p.y - at.y) * k }, 300);
  }
  sim.raidQueue.push({ type: 'bossPhase', t: sim.time, unit: u.id, boss: b.id, phase, x: u.x, y: u.y });
}

function checkPhase(sim: AssaultSim, b: TideBoss): void {
  const { phases } = BOSSES[b.id];
  const rate = b.unit.hp / b.unit.maxHp;
  // Mốc 0 là giai đoạn sau khi đứng dậy, risenBoss lo.
  const next = phases.findIndex((p, i) => i >= b.phase && p.at > 0 && rate <= p.at);
  if (next >= 0) enterPhase(sim, b, next + 1);
}

/** Choáng chỉ ăn một phần, đang ra chiêu thì không ăn, và sau đó có một quãng miễn choáng. */
function shrug(sim: AssaultSim, b: TideBoss): void {
  const u = b.unit;
  if (u.stunnedUntil <= sim.time || u.stunnedUntil === b.stunUntil) return;
  if (b.act || sim.time < b.braceUntil || sim.time < b.stunFreeAt) {
    u.stunnedUntil = b.stunUntil > sim.time ? b.stunUntil : 0;
    return;
  }
  b.stunUntil = u.stunnedUntil = sim.time + Math.min(600, (u.stunnedUntil - sim.time) * TIDE_BOSS.stunKeep);
  b.stunFreeAt = b.stunUntil + TIDE_BOSS.stunLockMs;
}

/** Hiện ra trở lại sau khi tan vào bóng tối. */
function show(sim: AssaultSim, b: TideBoss, at?: Pt): void {
  if (at) {
    const p = toField(at.x, at.y);
    b.unit.x = p.x;
    b.unit.y = p.y;
  }
  if (!b.hiddenUntil) return;
  b.hiddenUntil = 0;
  b.unit.immune = false;
  sim.forgetMind(b.unit.id);
  sim.raidQueue.push({ type: 'bossShow', t: sim.time, unit: b.unit.id, x: b.unit.x, y: b.unit.y });
}

// ------------------------------------------------------------ chọn mục tiêu của chiêu

interface Aim extends Pt {
  /** Mã người (như `DefenseUnit.target`), 0 khi nhắm vào công trình. */
  key: number;
}

/** Những chỗ đáng nhắm trong tầm chiêu: tướng trước, rồi lính gác, rồi tháp và nhà. Gần trước. */
function aims(sim: AssaultSim, at: Pt, max: number, reach: number = TIDE_BOSS.castTiles): Aim[] {
  const near = (p: Pt) => Math.hypot(p.x - at.x, p.y - at.y);
  const out: Aim[] = heroesUp(sim, at)
    .map((h) => ({ key: targetId(h as GuardFoe), ...toTile(h.x, h.y) }))
    .filter((p) => near(p) <= reach);
  if (out.length < max) {
    const guards = sim.homeFolk().filter((f): f is DefenseUnit => 'kind' in f && !f.hero && f.alive);
    out.push(
      ...guards
        .map((f) => ({ key: f.id, ...toTile(f.x, f.y) }))
        .filter((p) => near(p) <= reach)
        .sort((p, q) => near(p) - near(q))
        .slice(0, max - out.length),
    );
  }
  if (out.length < max) out.push(...houses(sim, at, reach, max - out.length).map((b) => ({ key: 0, x: b.cx, y: b.cy })));
  return out.slice(0, max);
}

/** Công trình còn đứng trong `reach` ô, tháp canh xếp trước. */
function houses(sim: AssaultSim, at: Pt, reach: number, max: number, towersOnly = false): RaidBuilding[] {
  return sim.buildings
    .filter((b) => !b.gone && b.unit.alive && (!towersOnly || !!b.tower))
    .map((b) => ({ b, d: rectDist(b.rect, at.x, at.y) }))
    .filter((o) => o.d <= reach)
    .sort((p, q) => Number(!!q.b.tower) - Number(!!p.b.tower) || p.d - q.d)
    .slice(0, max)
    .map((o) => o.b);
}

const toward = (from: Pt, to: Pt, d: number): Pt => {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  if (len < 0.05) return { x: from.x + d * 0.7, y: from.y + d * 0.7 };
  return { x: from.x + ((to.x - from.x) * d) / len, y: from.y + ((to.y - from.y) * d) / len };
};
const angleTo = (from: Pt, to: Pt): number => Math.atan2(to.y - from.y, to.x - from.x);

// ------------------------------------------------------------ tác dụng kèm

const root = (sim: AssaultSim, f: GuardFoe, ms: number): void => {
  f.rootedUntil = Math.max(f.rootedUntil ?? 0, sim.time + ms);
};
const stun = (sim: AssaultSim, f: GuardFoe, ms: number): void => {
  f.stunnedUntil = Math.max(f.stunnedUntil ?? 0, sim.time + ms);
};
/** Trúng băng: đi chậm lại, đang lạnh sẵn mà trúng nữa thì đông cứng. */
function frost(sim: AssaultSim, f: GuardFoe): void {
  if ((f.chillUntil ?? 0) > sim.time + 200) {
    stun(sim, f, TB.freezeMs);
    f.chillUntil = 0;
  } else f.chillUntil = sim.time + TB.chillMs;
}
const chill = (sim: AssaultSim, f: GuardFoe, ms: number): void => {
  f.chillUntil = Math.max(f.chillUntil ?? 0, sim.time + ms);
};
const stopTower = (sim: AssaultSim, ms: number) => (b: RaidBuilding) => {
  if (b.tower) b.unit.stunnedUntil = Math.max(b.unit.stunnedUntil, sim.time + ms);
};

/** Boss gọi thêm quân quanh mình, tối đa `max` con cùng loài trên sân. */
function callPack(sim: AssaultSim, b: TideBoss, id: BeastId, count: number, max: number): void {
  const at = toTile(b.unit.x, b.unit.y);
  const room = max - sim.defenders().filter((u) => u.alive && u.beast === id && sim.tide!.waveOf.get(u.id) === b.wave).length;
  for (let i = 0; i < Math.min(count, room); i++) {
    const a = sim.tide!.rand() * Math.PI * 2;
    const p = sim.grid.nearestOpen(at.x + Math.cos(a) * 1.7, at.y + Math.sin(a) * 1.7);
    const u = spawnBeast(sim, id, b.wave, p);
    u.hp = u.maxHp = Math.round(u.maxHp * 0.7);
  }
  sim.raidQueue.push({ type: 'bossCall', t: sim.time, unit: b.unit.id, x: b.unit.x, y: b.unit.y });
}

/** Các vòng lá an toàn của Cơn Thịnh Nộ: chỗ trống quanh boss, cách nhau đủ xa để người ở phía nào cũng kịp chạy tới. */
function leaves(sim: AssaultSim, at: Pt): SafeTile[] {
  const out: SafeTile[] = [];
  const turn = sim.tide!.rand() * Math.PI * 2;
  for (let i = 0; i < 18 && out.length < 3; i++) {
    const a = turn + i * 2.1;
    const d = 3 + 3 * sim.tide!.rand();
    const p = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d };
    if (sim.grid.solidAt(p.x, p.y) || out.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < TB.leafR * 2.4)) continue;
    out.push({ ...p, r: TB.leafR });
  }
  return out;
}

// ------------------------------------------------------------ các chiêu

interface Cast {
  sim: AssaultSim;
  b: TideBoss;
  act: TideAct;
  /** Chỗ boss đứng và chỗ đang nhắm. */
  at: Pt;
  aim: Aim;
}

/** Mỗi chiêu đặt các vùng của mình và trả về phần thời gian cần thêm sau lúc chạm (nhiều nhịp, nhiều vòng). */
const MOVES: Partial<Record<BossSkillId, (c: Cast) => number | void>> = {
  // ---- Cổ Thụ Ma Thần
  rootSlam({ sim, b, act, at, aim }) {
    addZone(sim, b, { shape: 'circle', ...toward(at, aim, TB.ahead), r: TB.slamR, act });
    if (b.phase < 2) return;
    const warnAt = act.hitAt + 60;
    addZone(sim, b, {
      shape: 'circle',
      r: TB.slamR * 0.9,
      warnAt,
      hitAt: warnAt + TB.secondSlamMs,
      act,
      place: () => {
        const p = spotOf(sim, aim.key, at) ?? aim;
        return toward(at, p, Math.min(2.8, Math.max(1, Math.hypot(p.x - at.x, p.y - at.y))));
      },
    });
    return TB.secondSlamMs + 60;
  },
  rootCage({ sim, b, act, at }) {
    const seen = new Set<number>();
    for (const p of aims(sim, at, 4)) addZone(sim, b, { shape: 'circle', x: p.x, y: p.y, r: TB.cageR, act, seen, onHit: (f) => root(sim, f, TB.rootMs) });
  },
  sporeField({ sim, b, act, aim }) {
    const turn = sim.tide!.rand() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const a = turn + i * 2.1;
      const hitAt = act.hitAt + i * 140;
      addZone(sim, b, {
        shape: 'circle',
        x: aim.x + (i ? Math.cos(a) * 2.9 : 0),
        y: aim.y + (i ? Math.sin(a) * 2.9 : 0),
        r: TB.poolR,
        hitAt,
        endAt: hitAt + TB.poolMs,
        every: TB.poolEvery,
        tickMult: TB.poolMult,
      });
    }
  },
  rootSpear({ sim, b, act, at, aim }) {
    const seen = new Set<number>();
    for (let i = 0; i < TB.spears; i++) {
      addZone(sim, b, { shape: 'circle', ...toward(at, aim, 1.2 + i * TB.spearStep), r: TB.spearR, hitAt: act.hitAt + i * TB.spearGap, act, seen, onHit: (f) => stun(sim, f, 500) });
    }
    return TB.spears * TB.spearGap;
  },
  forestWrath({ sim, b, act, at }) {
    addZone(sim, b, { shape: 'circle', ...at, r: TB.wrathR, act, safe: leaves(sim, at), wide: true });
  },

  // ---- Viêm Ma Vương
  lavaHammer({ sim, b, act, at, aim }) {
    const p = toward(at, aim, TB.ahead);
    addZone(sim, b, {
      shape: 'circle',
      ...p,
      r: TB.slamR,
      act,
      onStrike: () => {
        const hitAt = sim.time + 500;
        addZone(sim, b, { shape: 'circle', ...p, r: TB.poolR, mult: 0, hitAt, endAt: hitAt + TB.poolMs, every: TB.poolEvery, tickMult: TB.poolMult });
      },
    });
  },
  fireChain({ sim, b, act, at, aim }) {
    addZone(sim, b, {
      shape: 'line',
      r: TB.chainR,
      len: TB.chainLen,
      angle: angleTo(at, aim),
      act,
      onHit: (f) => {
        const p = toTile(f.x, f.y);
        shove(sim, f, toward(at, p, Math.min(1.4, Math.hypot(p.x - at.x, p.y - at.y))), 320);
        root(sim, f, 800);
        sim.raidQueue.push({ type: 'pulled', t: sim.time, x: f.x, y: f.y, toX: b.unit.x, toY: b.unit.y });
        // Kéo được người về thì nện búa ngay.
        b.ready.set('lavaHammer', sim.time);
        b.nextMove = Math.min(b.nextMove, act.end);
      },
    });
  },
  meteorRain({ sim, b, act, at }) {
    const n = TB.meteors[b.phase - 1] || 7;
    const list = aims(sim, at, 4);
    const roofs = houses(sim, at, TIDE_BOSS.castTiles, 8);
    for (let i = 0; i < n; i++) {
      const warnAt = sim.time + i * TB.meteorGap;
      const aim = list[(i >> 1) % list.length];
      const roof = roofs[(i * 3) % Math.max(1, roofs.length)];
      addZone(sim, b, {
        shape: 'circle',
        r: TB.meteorR,
        warnAt,
        hitAt: warnAt + (act.hitAt - act.start),
        act,
        // Quả chẵn rơi đúng chân một người, quả lẻ rơi xuống một mái nhà gần đó.
        place: () => {
          if (i % 2 && roof) return { x: roof.cx, y: roof.cy };
          const p = (aim.key && spotOf(sim, aim.key, at)) || aim;
          return i % 2 ? { x: p.x + Math.cos(i * 2.4) * 2.2, y: p.y + Math.sin(i * 2.4) * 2.2 } : { x: p.x, y: p.y };
        },
      });
    }
    return n * TB.meteorGap;
  },
  fireRings({ sim, b, act, at }) {
    TB.fireRings.forEach((g, i) => {
      addZone(sim, b, { shape: g.inner ? 'ring' : 'circle', ...at, r: g.r, inner: g.inner, warnAt: act.start + i * 260, hitAt: act.hitAt + i * TB.ringGap, act, wide: true });
    });
    return (TB.fireRings.length - 1) * TB.ringGap;
  },

  // ---- Nữ Hoàng Băng
  iceLance({ sim, b, act, at, aim }) {
    const mid = angleTo(at, aim);
    const n = b.phase >= 3 ? 5 : 3;
    const seen = new Set<number>();
    for (let i = 0; i < n; i++) {
      addZone(sim, b, { shape: 'line', r: TB.lanceR, len: TB.lanceLen, angle: mid + (i - (n - 1) / 2) * TB.lanceSpread, act, seen, onHit: (f) => frost(sim, f) });
    }
  },
  iceBloom({ sim, b, act, at }) {
    const seen = new Set<number>();
    const spots: Pt[] = aims(sim, at, 3);
    for (const h of houses(sim, at, TIDE_BOSS.castTiles, 2, true)) spots.push({ x: h.cx, y: h.cy });
    for (const p of spots) {
      addZone(sim, b, { shape: 'circle', x: p.x, y: p.y, r: TB.bloomR, act, seen, onHit: (f) => frost(sim, f), onHouse: stopTower(sim, TB.towerFreezeMs) });
    }
  },
  iceWall({ sim, b, act, at, aim }) {
    addZone(sim, b, {
      shape: 'circle',
      ...toward(at, aim, TB.ahead),
      r: TB.iceWallR,
      act,
      onHit: (f) => frost(sim, f),
      onHouse: stopTower(sim, TB.towerFreezeMs),
      onStrike: () => addWard(b.unit, b.unit.maxHp * TB.iceShield, sim.time + TB.iceShieldMs, sim.time),
    });
  },
  blizzardEye({ sim, b, act, at }) {
    addZone(sim, b, {
      shape: 'circle',
      ...at,
      r: TB.stormR,
      safe: [{ ...at, r: TB.eyeR, onBoss: true }],
      endAt: act.hitAt + TB.stormMs,
      every: TB.stormEvery,
      tickMult: TB.stormMult,
      act,
      wide: true,
      onHit: (f) => chill(sim, f, 900),
    });
  },

  // ---- Pharaoh Bất Tử
  scarabCall({ sim, b, act, at }) {
    addZone(sim, b, { shape: 'circle', ...at, r: TB.scarabR, act, onStrike: () => callPack(sim, b, 'scarab', TB.scarabs, TB.scarabMax) });
  },
  quicksand({ sim, b, act, aim }) {
    const z = addZone(sim, b, {
      shape: 'circle',
      x: aim.x,
      y: aim.y,
      r: TB.sandR,
      endAt: act.hitAt + TB.sandMs,
      every: TB.poolEvery,
      tickMult: TB.poolMult,
      onHit: (f) => chill(sim, f, 700),
      onStrike: () => {
        z.pull = { speed: TB.sandPull, reach: TB.sandR };
      },
    });
  },
  sunSweep({ sim, b, act, at, aim }) {
    // Các tia quét như kim đồng hồ: tia trước vừa tắt là chỗ an toàn.
    const seen = new Set<number>();
    const turn = sim.tide!.rand() < 0.5 ? 1 : -1;
    const mid = angleTo(at, aim);
    for (let i = 0; i < TB.rays; i++) {
      addZone(sim, b, {
        shape: 'line',
        r: TB.rayR,
        len: TB.rayLen,
        angle: mid + turn * (i - (TB.rays - 1) / 2) * TB.raySpread,
        warnAt: act.start + Math.max(0, i - 1) * TB.rayGap,
        hitAt: act.hitAt + i * TB.rayGap,
        act,
        seen,
      });
    }
    return TB.rays * TB.rayGap;
  },
  sunMark({ sim, b, act, at, aim }) {
    const c = sim.commander!;
    const far = !c.alive || tilesBetween(c.x, c.y, b.unit.x, b.unit.y) > TB.stepReach;
    const key = far ? (heroesUp(sim, at).map((h) => targetId(h as GuardFoe))[0] ?? aim.key) : c.id;
    if (!key) return;
    addZone(sim, b, {
      shape: 'circle',
      r: TB.markR,
      warnAt: act.hitAt,
      hitAt: act.hitAt + TB.markMs,
      chase: { key, speed: Infinity },
      place: () => spotOf(sim, key, at),
    });
  },
  raBeam({ sim, b, act, at, aim }) {
    addZone(sim, b, {
      shape: 'circle',
      ...toward(at, aim, 1.8),
      r: TB.beamR,
      endAt: act.hitAt + TB.beamMs,
      every: TB.beamEvery,
      tickMult: TB.beamMult,
      act,
      chase: { key: aim.key, speed: TB.beamSpeed },
    });
  },

  // ---- Chúa Tể Hắc Ám
  darkHammer({ sim, b, act, at, aim }) {
    const p = toward(at, aim, TB.ahead);
    addZone(sim, b, { shape: 'circle', ...p, r: TB.hammerR, act });
    for (const g of TB.rings) {
      addZone(sim, b, { shape: 'ring', ...p, r: g.r, inner: g.inner, mult: act.move.mult * 0.7, warnAt: act.start + (act.hitAt - act.start) * 0.45, hitAt: act.hitAt + g.after, act });
    }
    return TB.rings[TB.rings.length - 1].after;
  },
  shadowLegion({ sim, b, act }) {
    sim.schedule(act.hitAt - sim.time, 0, () => {
      if (b.unit.alive && b.act === act) callPack(sim, b, 'shadowSoldier', TB.legion, TB.legionMax);
    });
  },
  shadowStep({ sim, b, act, at }) {
    const u = b.unit;
    b.hiddenUntil = sim.time + TB.stepHideMs;
    u.immune = true;
    sim.raidQueue.push({ type: 'bossHide', t: sim.time, unit: u.id, x: u.x, y: u.y });
    sim.schedule(TB.stepHideMs, 0, () => {
      if (!u.alive || b.act !== act) return;
      // Hiện ra cạnh tướng yếu máu nhất trong tầm.
      const prey = heroesUp(sim, at)
        .filter((h) => tilesBetween(h.x, h.y, u.x, u.y) <= TB.stepReach)
        .sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
      if (!prey) return show(sim, b);
      const p = toTile(prey.x, prey.y);
      const a = angleTo(at, p);
      show(sim, b, sim.grid.nearestOpen(p.x + Math.cos(a) * 1.2, p.y + Math.sin(a) * 1.2));
      u.facing = prey.x >= u.x ? 1 : -1;
      addZone(sim, b, { shape: 'circle', x: p.x, y: p.y, r: TB.stepR, act });
    });
    return TB.stepHideMs;
  },
  blackHole({ sim, b, act, at }) {
    const list = aims(sim, at, 5);
    const x = list.reduce((s, p) => s + p.x, 0) / list.length;
    const y = list.reduce((s, p) => s + p.y, 0) / list.length;
    addZone(sim, b, { shape: 'circle', x, y, r: TB.holeR, act, pull: { speed: TB.holePull, reach: TB.holeReach } });
  },

  // ---- Vô Minh
  mindOrbs({ sim, b, act, at, aim }) {
    const n = TB.orbs[b.phase - 1];
    for (let i = 0; i < n; i++) {
      const warnAt = sim.time + i * TB.orbGap;
      addZone(sim, b, { shape: 'circle', r: TB.orbR, warnAt, hitAt: warnAt + (act.hitAt - act.start), act, place: () => (aim.key ? spotOf(sim, aim.key, at) : { x: aim.x, y: aim.y }) });
    }
    return n * TB.orbGap;
  },
  hushBell({ sim, b, act, at }) {
    addZone(sim, b, {
      shape: 'circle',
      ...at,
      r: TB.bellR,
      act,
      onHit: (f) => applyMark(f, 'silence', sim.time + TB.hushMs),
      onHouse: stopTower(sim, TB.towerFreezeMs),
    });
  },
  memoryTide({ sim, b, act, at }) {
    // Sóng lan từ trong ra ngoài: vòng trong nổ xong thì bước vào trong.
    for (let i = 0; i < TB.tideRings; i++) {
      const inner = i * TB.tideStep;
      addZone(sim, b, {
        shape: inner ? 'ring' : 'circle',
        ...at,
        r: inner + TB.tideStep,
        inner,
        mult: act.move.mult * TB.tideMult,
        warnAt: act.start + i * 200,
        hitAt: act.hitAt + i * TB.tideGap,
        act,
        wide: true,
      });
    }
    return TB.tideRings * TB.tideGap;
  },
};

/** Chiêu nện sát người chỉ dùng khi mục tiêu đứng gần. */
const CLOSE = new Set<BossSkillId>(['rootSlam', 'lavaHammer', 'iceWall', 'darkHammer', 'scarabCall', 'hushBell', 'fireRings']);
/** Chiêu cần có người trong tầm, đánh vào nhà trống thì phí. */
const NEEDS_FOE = new Set<BossSkillId>(['rootCage', 'fireChain', 'sunMark', 'raBeam', 'blackHole', 'mindOrbs', 'quicksand', 'blizzardEye', 'forestWrath', 'memoryTide']);

function choose(sim: AssaultSim, b: TideBoss, at: Pt): { move: BossMoveDef; aim: Aim } | null {
  const [aim] = aims(sim, at, 1);
  if (!aim) return null;
  const house = houses(sim, at, 2.6, 1)[0];
  const near = Math.hypot(aim.x - at.x, aim.y - at.y) <= 4 || !!house;
  const list = TIDE_BOSSES[b.id].moves
    .map((id) => bossMove(id)!)
    .filter((m) => {
      if (b.phase < m.phase || sim.time < b.ready.get(m.id)! || m.id === b.last) return false;
      if (CLOSE.has(m.id) && !near) return false;
      if (NEEDS_FOE.has(m.id) && !aim.key) return false;
      return m.id !== 'shadowStep' || heroesUp(sim, at).some((h) => tilesBetween(h.x, h.y, b.unit.x, b.unit.y) <= TB.stepReach);
    })
    // Chiêu lớn trước, sau đó chiêu nào chờ lâu nhất.
    .sort((p, q) => Number(!!q.big) - Number(!!p.big) || b.ready.get(p.id)! - b.ready.get(q.id)!);
  if (!list.length) return null;
  // Đang áp sát nhà mà người ở xa thì cú nện nhắm vào nhà.
  const far = Math.hypot(aim.x - at.x, aim.y - at.y) > 4;
  return { move: list[0], aim: far && house && CLOSE.has(list[0].id) ? { key: 0, x: house.cx, y: house.cy } : aim };
}

/** Bắt đầu một chiêu. */
export function startMove(sim: AssaultSim, b: TideBoss, move: BossMoveDef, aim: Aim): void {
  const u = b.unit;
  const at = toTile(u.x, u.y);
  const windup = Math.round(move.windup * TIDE_BOSS.haste[b.phase - 1]);
  const act: TideAct = { move, start: sim.time, hitAt: sim.time + windup, end: sim.time + windup + move.recover };
  b.act = act;
  b.last = move.id;
  b.ready.set(move.id, sim.time + move.cooldown);
  u.impact = 0;
  const p = toField(aim.x, aim.y);
  if (Math.abs(p.x - u.x) > 2) u.facing = p.x >= u.x ? 1 : -1;
  sim.raidQueue.push({ type: 'bossMove', t: sim.time, unit: u.id, boss: b.id, move: move.id, inMs: windup });
  const more = MOVES[move.id]!({ sim, b, act, at, aim }) ?? 0;
  act.end += more;
}

// ------------------------------------------------------------ mỗi nhịp

/** Đi về Nhà chính; gặp người ở gần thì đánh người, gặp nhà sát bên thì đánh nhà đó. */
function think(sim: AssaultSim, u: DefenseUnit, m: Mind, at: Pt): void {
  m.thinkAt = sim.time + THINK_MS;
  // Sân trống: không có nhà để phá, boss tìm người gần nhất dù ở xa.
  const sight = sim.field ? Infinity : TIDE_BOSS.foeTiles;
  if (m.foe && (!m.foe.alive || tilesBetween(u.x, u.y, m.foe.x, m.foe.y) > TIDE_BOSS.foeTiles + 1.5)) m.foe = null;
  m.foe ??= nearestDefender(sim, u, at, TIDE_BOSS.range, sight, true);
  if (m.foe) {
    const p = toTile(m.foe.x, m.foe.y);
    if (sim.grid.clear(at.x, at.y, p.x, p.y)) {
      m.way = p;
      m.wall = -1;
      return;
    }
    if (tilesBetween(u.x, u.y, m.foe.x, m.foe.y) > TIDE_BOSS.range + 0.35) m.foe = null;
  }
  const beside = nearestBuilding(sim, at.x, at.y);
  const hall = sim.buildings.findIndex((o) => o.role === 'townhall' && !o.gone);
  m.aim = beside >= 0 && rectDist(sim.buildings[beside].rect, at.x, at.y) <= TIDE_BOSS.range ? beside : hall >= 0 ? hall : beside;
  if (m.aim >= 0 && !routeToBuilding(sim, m, at, m.aim, TIDE_BOSS.range)) {
    m.way ??= { x: sim.buildings[m.aim].cx, y: sim.buildings[m.aim].cy };
    m.thinkAt = sim.time + 40;
  }
}

function bossAct(sim: AssaultSim, b: TideBoss, dt: number): void {
  const u = b.unit;
  u.moving = false;
  shrug(sim, b);
  checkPhase(sim, b);
  if (sim.time < b.braceUntil) return;
  if (b.act) {
    if (sim.time < b.act.end) return;
    b.act = null;
    if (b.hiddenUntil) show(sim, b);
    b.nextMove = sim.time + TIDE_BOSS.gap[b.phase - 1];
  }
  if (sim.time < u.stunnedUntil) {
    u.impact = 0;
    return;
  }
  const m = sim.mind(u.id);
  if (u.impact) {
    if (sim.time >= u.impact) {
      u.impact = 0;
      strike(sim, u, BOSS_TRAITS, m);
    }
    return;
  }
  if (sim.time < u.actionEnd) return;
  const at = toTile(u.x, u.y);
  if (sim.time >= b.nextMove && !isSilenced(u, sim.time)) {
    const next = choose(sim, b, at);
    if (next) return startMove(sim, b, next.move, next.aim);
    b.nextMove = sim.time + 250;
  }
  if (sim.time >= m.thinkAt) think(sim, u, m, at);
  const goal = mark(sim, u, BOSS_TRAITS, m, at);
  if (goal) return swing(sim, u, m, goal);
  if (!m.way || sim.time < (u.rootedUntil ?? 0)) return;
  const step = (TIDE_BOSSES[b.id].speed * pace(sim, u) * tidePace(sim) * dt) / 1000;
  if (walkTo(sim, u, at, m.way, step, 'foot') < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

export function tickBosses(sim: AssaultSim, dt: number): void {
  for (const b of [...sim.tide!.bosses]) if (b.unit.alive && !sim.ended) bossAct(sim, b, dt);
}

/** Thời gian ngưng (tuyệt kỹ của Kael): chiêu đang gồng cũng chờ, để vẫn khớp với vùng đang báo. */
export function shiftBosses(sim: AssaultSim, ms: number): void {
  for (const b of sim.tide!.bosses) {
    b.nextMove += ms;
    if (b.braceUntil > sim.time - ms) b.braceUntil += ms;
    if (!b.act) continue;
    b.act.start += ms;
    b.act.hitAt += ms;
    b.act.end += ms;
  }
}
