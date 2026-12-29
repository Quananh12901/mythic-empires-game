/**
 * Bộ chiêu của La Hầu. Mỗi hàm bắt đầu một động tác: dáng theo mốc giờ, vùng báo trước, và những việc phải làm lúc tới mốc.
 * `prey` là ô của người bị nhắm. Vùng khoá chỗ từ lúc hiện ra, nên người chơi thấy vùng rồi bước ra là tránh được.
 */
import { addWard } from '../../config/counters';
import { SUN_FIGHT, type SunMoveId } from '../../config/hunt';
import type { GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { targetId } from './defenders';
import { toTile, type Pt } from './grid';
import { gapOf, type Eclipse } from './hunt';
import type { SunAct, SunBlade, SunZone } from './huntTypes';
import type { SafeTile } from './tideTypes';
import { heroesUp, turnOf } from './zones';

type Beat = readonly [number, () => void];
type Cast = (h: Eclipse, sim: AssaultSim, prey: Pt) => void;

const ahead = (p: Pt, a: number, d: number): Pt => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
/** Lên cao chừng này px là khuất khỏi màn hình. */
const SKY = 1500;
/** Độ cao lúc lơ lửng gồng Toàn Thực. */
const HOVER = 46;

/** Mọi người trên sân, tướng trước. */
function crew(sim: AssaultSim, h: Eclipse): Pt[] {
  const list: readonly { x: number; y: number }[] = heroesUp(sim, h.at);
  return (list.length ? list : sim.raiders()).map((f) => toTile(f.x, f.y));
}

/** Hai nhát chém hình quạt, nhát sau xoay theo mục tiêu một chút. Từ pha hai thêm một vòng xoay quanh mình. */
const cleave: Cast = (h, sim, prey) => {
  const c = SUN_FIGHT.cleave;
  const q = h.tempo;
  const t1 = c.warn * q;
  const t2 = t1 + c.gap * q;
  const t3 = t2 + c.spinGap * q;
  const spin = h.phase > 0;
  const a1 = h.toward(prey);
  const stepTo = (a: number) => h.leash(ahead(h.at, a, h.stride(sim, c.step)));
  const poses: SunAct['poses'] = [[0, 'cut0'], [t1 - 130, 'cut1'], [t1 - 45, 'cut2'], [t1 + 170, 'cut3'], [t2 - 260, 'rise0'], [t2 - 110, 'rise1'], [t2 - 40, 'rise2']];
  if (spin) poses.push([t2 + 210, 'rise3'], [t3 - 330, 'spin0'], [t3 - 170, 'spin1'], [t3 - 60, 'spin2'], [t3 + 130, 'spin3']);
  else poses.push([t2 + 200, 'rise3']);
  const fan = (a: number, warn: number, mult: number, side: 1 | -1) => {
    const at = stepTo(a);
    h.zone('cleave', 'slash', { shape: 'fan', ...at, r: c.r, arc: c.arc, angle: a }, warn, mult, { push: c.push, side });
    return at;
  };
  let to = h.at;
  const beats: Beat[] = [
    [t1 - 120, () => h.slideTo(to, 120)],
    [t1 + 20, () => {
      const foe = h.target(sim);
      const p = foe ? toTile(foe.x, foe.y) : prey;
      const a2 = a1 + Math.max(-c.turn, Math.min(c.turn, turnOf(h.toward(p), a1)));
      h.turnTo(ahead(h.at, a2, 3));
      to = fan(a2, t2 - t1 - 20, c.mult[1], -1);
    }],
    [t2 - 120, () => h.slideTo(to, 120)],
  ];
  if (spin) beats.push([t2 + 20, () => void h.zone('cleave', 'spin', { shape: 'circle', ...h.at, r: c.spinR }, t3 - t2 - 20, c.spinMult, { push: c.push * 1.3 })]);
  h.perform('cleave', (spin ? t3 : t2) + c.end, poses, beats);
  to = fan(a1, t1, c.mult[0], 1);
};

/** Một nhát hất nhanh vào người đứng gần. */
const quick: Cast = (h, _sim, prey) => {
  const c = SUN_FIGHT.quick;
  const t = c.warn * h.tempo;
  h.perform('quick', t + c.end, [[0, 'rise0'], [t - 120, 'rise1'], [t - 40, 'rise2'], [t + 170, 'rise3']]);
  h.zone('quick', 'slash', { shape: 'fan', ...h.at, r: c.r, arc: c.arc, angle: h.toward(prey) }, t, c.mult, { push: c.push, side: -1 });
};

/** Ném lưỡi hái bay thẳng, quay tại đầu xa rồi về tay. Pha sau thêm lưỡi lửa bay chéo hai bên. */
const wheel: Cast = (h, sim, prey) => {
  const c = SUN_FIGHT.wheel;
  const go = c.warn * h.tempo;
  const n = c.blades[h.phase];
  const back = go + c.out + c.hover[h.phase];
  const home = back + c.back;
  const mid = h.toward(prey);
  h.perform('wheel', home + c.end, [[0, 'toss0'], [go - 60, 'toss1'], [go + 240, 'toss2'], [home - 90, 'toss3']], [
    [go, () => {
      for (const b of blades) h.emit({ type: 'throw', blade: b });
      // Pha cuối: trong lúc tay không, mặt trời vẫn thả lửa.
      if (h.phase === 2) rain(h, sim, 5, 260);
    }],
  ]);
  const at = (ms: number) => h.clock + ms;
  const blades = Array.from({ length: n }, (_, i): SunBlade => {
    const a = mid + (i - (n - 1) / 2) * c.spread;
    h.zone('wheel', 'flight', { shape: 'line', ...h.at, r: c.half, len: c.len, angle: a }, go, 0, { endAt: at(home) });
    return { id: h.clock * 8 + i, real: i === (n - 1) / 2 || (n === 2 && !i), from: { ...h.at }, to: ahead(h.at, a, c.len), at: [at(go), at(go + c.out), at(back), at(home)], seen: new Set(), back: false, nextSpin: 0 };
  });
  h.blades.push(...blades);
};

/** Lao xuyên qua người xa nhất trước, rồi lần lượt tới người gần hơn. Đường lướt cháy thêm một lúc. */
const rush: Cast = (h, sim) => {
  const c = SUN_FIGHT.rush;
  const q = h.tempo;
  const poses: SunAct['poses'] = [];
  const beats: Beat[] = [];
  let t = 0;
  for (let i = 0; i < c.times[h.phase]; i++) {
    const from = t;
    const go = t + (i ? c.again : c.warn) * q;
    let to = h.at;
    beats.push([from, () => {
      const foes = crew(sim, h).sort((a, b) => gapOf(b, h.at) - gapOf(a, h.at));
      const p = foes[i % Math.max(1, foes.length)] ?? ahead(h.at, h.rand() * 6.28, 5);
      const a = h.toward(p);
      const len = Math.max(c.min, Math.min(c.max, gapOf(p, h.at) + c.past));
      to = h.leash(ahead(h.at, a, len));
      h.turnTo(to);
      h.zone('rush', 'rush', { shape: 'line', ...h.at, r: c.half, len: gapOf(to, h.at), angle: h.toward(to) }, go - from + c.dash * 0.4, c.mult, { push: c.push });
    }]);
    beats.push([go, () => {
      const start = { ...h.at };
      h.emit({ type: 'dash', from: start, to, ms: c.dash });
      h.slideTo(to, c.dash);
      h.zone('rush', 'trail', { shape: 'line', ...start, r: c.half * 0.62, len: gapOf(start, to), angle: h.toward(to) }, c.dash, 0, {
        act: null,
        struck: true,
        endAt: h.clock + c.dash + c.burn,
        every: c.burnEvery,
        tickMult: c.burnMult,
      });
    }]);
    poses.push([from, 'dash0'], [go, 'dash1'], [go + 80, 'dash2'], [go + c.dash - 10, 'dash3']);
    t = go + c.dash + c.skid * q;
  }
  h.perform('rush', t + c.end * q, poses, beats);
};

/** Nhảy khuất lên trời, cái bóng đuổi theo người bị nhắm, khoá lại rồi rơi xuống. Sau cú rơi là một vành lửa quanh chỗ đáp. */
const drop: Cast = (h, sim) => {
  const c = SUN_FIGHT.drop;
  const q = h.tempo;
  const poses: SunAct['poses'] = [];
  const beats: Beat[] = [];
  const air: (readonly [number, number])[] = [];
  const n = c.times[h.phase];
  let t = 0;
  for (let i = 0; i < n; i++) {
    const up = t + c.rise;
    const lock = up + c.chaseMs * q;
    const hit = lock + c.lock * q;
    let shade: SunZone;
    beats.push(
      [up, () => {
        const heroes = heroesUp(sim, h.at);
        const lead = sim.commander!;
        const foe: GuardFoe | undefined = i === 0 && lead.alive ? lead : (heroes[Math.floor(h.rand() * heroes.length)] ?? sim.raiders()[0]);
        h.aloft = h.unit.immune = true;
        h.emit({ type: 'leap', at: { ...h.at } });
        shade = h.zone('drop', 'crash', { shape: 'circle', ...h.at, r: c.r }, hit - up, c.mult, { chase: foe && { key: targetId(foe), speed: c.chaseSpeed }, push: c.push, stun: 450 });
      }],
      [lock, () => {
        shade.chase = undefined;
        h.moveTo(shade);
      }],
      [hit - 215, () => h.moveTo(h.landing(sim, shade))],
      [hit, () => {
        h.touchDown();
        h.emit({ type: 'land', at: { ...h.at } });
        h.zone('drop', 'ring', { shape: 'ring', ...h.at, inner: c.r, r: c.ring }, c.ringWarn * q, c.ringMult, { push: 0.8 });
      }],
    );
    poses.push([t, 'leap0'], [up - 70, 'leap1'], [hit - 210, 'leap2'], [hit, 'leap3']);
    air.push([t, 0], [up - 70, 0], [up + 230, SKY], [hit - 210, SKY], [hit, 0]);
    t = hit + c.ringWarn * q + 60;
  }
  h.perform('drop', t + c.end, poses, beats, air);
};

/** `n` đốm lửa rơi lần lượt, đốm đầu nhắm chỗ các tướng đang đứng. Lửa cứ rơi kể cả khi La Hầu đã sang chiêu khác. */
function rain(h: Eclipse, sim: AssaultSim, n: number, after = 0): void {
  const c = SUN_FIGHT.flares;
  const spots = crew(sim, h);
  if (!spots.length) return;
  for (let i = 0; i < n; i++) {
    const p = spots[i % spots.length];
    const far = i < spots.length ? h.rand() * 0.7 : 1.8 + h.rand() * 3.4;
    h.zone('flares', 'flare', { shape: 'circle', ...ahead(p, h.rand() * Math.PI * 2, far), r: c.r }, c.warn, c.mult, { act: null, warnAt: h.clock + after + i * c.gap });
  }
}

const flares: Cast = (h, sim) => {
  const c = SUN_FIGHT.flares;
  h.perform('flares', c.cast, [[0, 'call0'], [170, 'call1'], [330, 'call2'], [c.cast - 110, 'call3']], [[330, () => rain(h, sim, c.count[h.phase])]]);
};

/** Tháo mặt trời đen khỏi lưng, hút cả sân vào rồi thả cho nổ. Chỉ chỗ sát chân La Hầu là an toàn. Nổ xong thì kiệt sức. */
const blacksun: Cast = (h) => {
  const c = SUN_FIGHT.blacksun;
  const t = c.warn * Math.max(0.86, h.tempo);
  h.perform('blacksun', t + c.end, [[0, 'sun0'], [430, 'sun1'], [860, 'sun2'], [t - 70, 'sun3']], [[t + c.end - 10, () => h.weaken(c.open)]]);
  h.zone('blacksun', 'sun', { shape: 'circle', ...h.at, r: c.r, safe: [{ ...h.at, r: c.safe, onBoss: true }] }, t, c.mult, { pull: { speed: c.pull, reach: c.reach }, push: 2.4, stun: 500 });
};

export const SUN_CAST: Record<Exclude<SunMoveId, 'totality'>, Cast> = { cleave, quick, wheel, rush, drop, flares, blacksun };

/** Sang pha mới: gầm, dựng khiên, bay lên che kín mặt trời. Khiên còn tới lúc trời tối thì cả sân cháy, trừ các vòng sáng. */
export function totality(h: Eclipse, sim: AssaultSim): void {
  const c = SUN_FIGHT.totality;
  const u = h.unit;
  const hit = c.roar + c.hold;
  h.wardMax = Math.round(u.maxHp * c.ward);
  addWard(u, h.wardMax, sim.time + hit + 400, sim.time);
  const beats: Beat[] = [
    [420, () => h.repel(sim)],
    [hit - c.show, () => {
      const turn = h.rand() * Math.PI * 2;
      const safe = Array.from({ length: c.lights }, (_, i): SafeTile => ({ ...ahead(h.at, turn + (i * Math.PI * 2) / c.lights, c.ring[0] + h.rand() * (c.ring[1] - c.ring[0])), r: c.safe }));
      h.zone('totality', 'dark', { shape: 'circle', ...h.at, r: 60, safe }, c.show, c.mult, { stun: 600 });
    }],
    [hit + 10, () => {
      h.wardMax = 0;
      u.wardHp = 0;
      h.emit({ type: 'ward', up: false });
    }],
  ];
  for (let t = c.roar + 700; t < hit - c.show - 300; t += 1500) beats.push([t, () => rain(h, sim, 3 + h.phase)]);
  h.perform('totality', hit + c.end, [[0, 'roar0'], [230, 'roar1'], [430, 'roar2'], [c.roar - 280, 'roar3'], [c.roar, 'sun0'], [c.roar + 520, 'sun1'], [c.roar + 1100, 'sun2'], [hit - 60, 'sun3']], beats, [
    [0, 0],
    [c.roar, 0],
    [c.roar + 900, HOVER],
    [hit - 150, HOVER + 34],
    [hit, 0],
  ]);
  h.emit({ type: 'phase', phase: h.phase });
  h.emit({ type: 'ward', up: true });
}
