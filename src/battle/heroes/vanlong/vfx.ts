/**
 * Hiệu ứng của Vân Long: dòng chảy liền mạch, nước rồi sấm. Nước mềm và chậm (thân rồng uốn lượn, sóng bạc đầu),
 * sét gãy khúc và gắt. Thân hình vẽ thường có viền sẫm, cộng sáng chỉ để nhấn.
 */
import { VANLONG_TUNING } from '../../../config/vanlong';
import type { FightFx } from '../../FightFx';
import { clamp01, crack, dim, easeOut, envelope, flash, motes, pick, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import type { CastFx, HeroVfx, HitFx } from '../heroVfx';
import { texCloud, texDragon, texFunnel, texJet, texPearl, texPool, texRain, texShard } from './art';
import { at, BOLT, cage, crests, drain, drops, groundArcs, onView, ripple, swim, thunder, WATER, whirl, type Pt } from './shapes';

interface State {
  /** Nét sét dày hơn ở sân nhìn từ xa, nơi tướng nhỏ. */
  bold: number;
  /** Chiêu đang ra: 0 là đòn thường. */
  slot: 0 | 1 | 2 | 3;
  h: number;
  /** Đầu tia sét nhảy: ngọc rồng, rồi từng địch đã trúng. */
  link: Pt;
  hops: number;
  /** Đợt sấm thứ mấy và số tia đã vẽ trong đợt. */
  wave: number;
  shown: number;
  /** Chỗ địch đứng ở đợt sấm gần nhất: rồng sét bổ xuống đây. */
  aim: Pt;
  nextDrop: number;
}

const states = new WeakMap<FightFx, State>();
function stateOf(fx: FightFx): State {
  let s = states.get(fx);
  if (!s) states.set(fx, (s = { bold: 1, slot: 0, h: 110, link: { x: 0, y: 0 }, hops: 0, wave: 0, shown: 0, aim: { x: 0, y: 0 }, nextDrop: 0 }));
  return s;
}

// ------------------------------------------------------------------ Thủy Tức (đòn thường)

/** Tia nước bện xoắn từ miệng rồng, chạm sau `arrive` ms rồi thân tia chảy hết vào mục tiêu. */
export function waterJet(fx: FightFx, from: Pt, to: Pt, h: number, arrive: number): void {
  const len = Math.max(h * 0.5, Math.hypot(to.x - from.x, to.y - from.y)), ph = rand(0, 6), left = to.x < from.x;
  swim(fx, texJet(fx.scene), (t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * len * 0.05 + Math.sin(t * 7 + ph) * h * 0.02 * t,
  }), { len: len * 1.15, thick: h * 0.2, arrive, depth: fx.depthTop - 2, flip: left, glow: 0.22 });
}

/** Nước vỡ khi chạm: giọt hắt ngược, gợn đất. */
export function splash(fx: FightFx, x: number, y: number, groundY: number, facing: 1 | -1, h: number, delay = 0): void {
  const back = facing > 0 ? Math.PI : 0;
  drops(fx, x, y, 9, h, back - facing * -0.7, 1.1, delay, 2.6);
  drops(fx, x, y, 4, h, facing > 0 ? -0.5 : Math.PI + 0.5, 0.6, delay + 50, 2);
  crests(fx, x, groundY, h * 0.3, 4, h * 0.3, delay, 360);
  ripple(fx, x, groundY, h * 0.42, delay);
}

/** Tia nước và nước vỡ ở các sân nhìn từ xa, nơi sự kiện tới đúng lúc trúng đòn. */
export function fieldJet(fx: FightFx, x: number, y: number, toX: number, toY: number, facing: 1 | -1, h: number): void {
  const mouth = { x: x + facing * h * 0.25, y: y - h * 0.66 }, hit = { x: toX, y: toY - h * 0.3 };
  waterJet(fx, mouth, hit, h * 1.5, 90);
  splash(fx, hit.x, hit.y, toY, facing, h * 1.3, 90);
}

// ------------------------------------------------------------------ Thủy Long Quyển

function vortex(fx: FightFx, x: number, y: number, h: number): void {
  const c = VANLONG_TUNING.thuylongquyen, life = c.duration, R = h * 0.62, H = h * 1.35;
  dim(fx, 0x04122e, 0.3, life + 200);
  // vũng nước loang, xoáy nhanh dần
  const pool = fx.scene.add.container(x, y).setDepth(fx.depthGround + 1);
  const disk = fx.scene.add.image(0, 0, texPool(fx.scene));
  pool.add(disk);
  fx.add([pool], life + 420, (u) => {
    const t = u * (life + 420), grow = easeOut(clamp01(t / 320));
    disk.setRotation(-t * 0.0045 - (t / 700) ** 2);
    const s = ((R * 2.5) / 512) * grow * (1 + 0.12 * clamp01((t - life) / 300));
    pool.setScale(s, s * 0.42).setAlpha(clamp01((1 - u) * 3.2));
  });
  drain(fx, x, y, R * 1.25, h, life, 26, 60);
  // thân vòi nước
  const born = 130, stand = life - born;
  sprite(fx, texFunnel(fx.scene), x, y, 0xffffff, stand, (im, u) => {
    const t = u * stand, up = easeOut(clamp01(t / 220)), out = clamp01((1 - u) * 5);
    im.setScale(((R * 1.7) / 320) * (0.7 + 0.3 * up + 0.5 * (1 - out)), (H / 512) * up).setAlpha(0.72 * out).setRotation(Math.sin(t * 0.011) * 0.035);
    im.setFlipX(Math.floor(t / 60) % 2 === 1);
  }, { additive: false, delay: born, depth: y - 4 }).setOrigin(0.5, 1);
  whirl(fx, x, y, H, (v) => R * (0.36 + 0.62 * v ** 1.4), stand + 40, born);
  // hai rồng nước xoắn quanh nhau đi lên
  for (let i = 0; i < 2; i++) {
    swim(fx, texDragon(fx.scene, 'water'), (t) => {
      const a = i * Math.PI + 0.4 + t * 5.4, r = R * (0.66 + 0.34 * t);
      return { x: x + Math.cos(a) * r, y: y - H * 1.25 * t + Math.sin(a) * r * 0.1 + h * 0.04, z: Math.sin(a) };
    }, { len: h * 1.7, thick: h * 0.2, arrive: 520, depth: y + 7, back: y - 2, delay: 110 + i * 60, flip: true });
  }
  // vòi nước sụp: sóng đổ ra ngoài
  crests(fx, x, y, h * 0.5, 7, R * 1.15, life - 70, 640);
  drops(fx, x, y - H * 0.6, 16, h, -Math.PI / 2, 1.5, life - 50, 3.4);
  ripple(fx, x, y, R * 1.7, life - 40, 560);
}

// ------------------------------------------------------------------ Long Châu Lôi Kích

/** Ngọc lơ lửng trước miệng; địch áp sát thì nâng lên trên đầu để không che mặt địch và tia sét vẫn có đường phóng. */
const pearlAt = (c: CastFx): Pt => !c.arena || Math.abs(c.toX - c.x) > c.h * 0.95
  ? { x: c.x + c.facing * c.h * 0.6, y: c.y - c.h * 0.72 }
  : { x: c.x + c.facing * c.h * 0.12, y: c.y - c.h * 1.22 };

function pearl(fx: FightFx, c: CastFx): void {
  const hit = VANLONG_TUNING.longchau.hitAt, h = c.h * (c.arena ? 1 : 1.5), p = pearlAt(c), s = stateOf(fx);
  s.link = p;
  s.hops = 0;
  dim(fx, 0x0a0630, 0.45, hit + 420);
  // quầng mực sau ngọc để ngọc nổi trên mọi nền
  smoke(fx, p.x, p.y, 6, h * 0.55, 0x1a1050, { spread: h * 0.2, rise: 0, life: hit + 120, alpha: 0.7, depth: fx.depthTop - 6 });
  sprite(fx, texPearl(fx.scene), p.x, p.y, 0xffffff, hit, (im, u) => {
    const t = u * hit, k = ((h * 0.46) / 256) * (easeOut(clamp01(u * 2.4)) + 0.22 * clamp01((u - 0.55) / 0.4));
    const shake = u > 0.7 ? h * 0.012 : 0;
    im.setPosition(p.x + rand(-shake, shake), p.y + rand(-shake, shake)).setScale(k).setRotation(c.facing * t * 0.012);
  }, { additive: false, depth: fx.depthTop });
  sprite(fx, 'fx-glow', p.x, p.y, BOLT.violet, hit, (im, u) => im.setScale((h * (0.35 + 0.5 * u)) / 64).setAlpha(0.55 * u), { depth: fx.depthTop - 1 });
  // sét bốn phía bị hút vào ngọc, dồn dập dần
  const times = [40, 120, 185, 235, 280, 315, 345];
  times.forEach((t, i) => {
    const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * rand(0.25, 1.75), r = h * rand(0.75, 1.1);
    thunder(fx, { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }, p, h * 0.014, { delay: t, life: 130, forks: 1 });
  });
  // vỡ ngọc
  at(fx, hit - 10, () => {
    sparks(fx, p.x, p.y, 12, h * 3.6, [0xffffff], { tex: texShard(fx.scene), size: h / 260, additive: false, tumble: true, gravity: h * 6, life: 560 });
    sprite(fx, 'fx-glow', p.x, p.y, 0xd9d0ff, 110, (im, u) => im.setScale((h * (0.5 + 0.5 * u)) / 64).setAlpha(0.9 * (1 - u)), { depth: fx.depthTop + 3 });
    ripple(fx, p.x, c.y, h * 0.6, 0, 380);
  });
}

/** Tia sét nhảy từ đầu nối trước sang địch này. Mỗi bước nhảy trễ một nhịp ngắn để mắt đuổi theo kịp. */
export function chainBolt(fx: FightFx, x: number, y: number, groundY: number): void {
  const s = stateOf(fx), h = s.h, d = s.hops * 55, w = s.bold * h * 0.042 * 0.92 ** s.hops, from = s.link, to = { x, y };
  s.link = to;
  s.hops++;
  thunder(fx, from, to, w, { delay: d, life: 330, forks: 3, rough: h * 0.12 });
  thunder(fx, from, to, w * 0.4, { delay: d + 60, life: 240, forks: 2, rough: h * 0.24 });
  crack(fx, x, groundY, h * 0.42, BOLT.violet, 1100, { delay: d });
  groundArcs(fx, x, groundY, h * 0.62, 5, h * 0.013, d + 20);
  cage(fx, x, y, h * 0.34, h * 0.012, d + 70);
  drops(fx, x, groundY - h * 0.05, 5, h, -Math.PI / 2, 0.8, d, 2.6);
  smoke(fx, x, groundY - h * 0.1, 3, h * 0.4, 0x3a3a66, { alpha: 0.45, delay: d + 90, life: 800, depth: groundY + 6 });
}

// ------------------------------------------------------------------ Cửu Thiên Lôi Vũ

const waveAt = (k: number) => VANLONG_TUNING.cuuthienloivu.firstStrikeAt + k * VANLONG_TUNING.cuuthienloivu.strikeEvery;
const LAST = VANLONG_TUNING.cuuthienloivu.strikes - 1;
/** Mây sáng lên ở mỗi đợt sấm rồi tối ngay. */
const lightning = (t: number) => {
  let a = 0;
  for (let k = 0; k <= LAST; k++) { const d = t - waveAt(k); if (d >= 0) a = Math.max(a, (k === LAST ? 1 : 0.6 + 0.12 * (k % 3)) * Math.exp(-d / 75)); }
  return a;
};

function tempest(fx: FightFx, c: CastFx): void {
  const h = c.h, s = stateOf(fx), end = waveAt(LAST), life = end + 620, f = c.facing;
  s.aim = { x: c.toX, y: c.toY };
  s.wave = 0;
  s.shown = 0;
  dim(fx, 0x050a24, 0.66, life + 60);

  // Nước trước: rồng nước vọt khỏi vũng quanh thân, bay vút vào mây
  const top = fx.scene.cameras.main.worldView.y;
  crests(fx, c.x, c.y, h * 0.42, 6, h * 0.55, 0, 520);
  ripple(fx, c.x, c.y, h * 1.1, 0, 520);
  swim(fx, texDragon(fx.scene, 'water'), (t) => {
    const a = Math.PI * 0.9 + t * Math.PI * 3.2, r = h * (0.55 - 0.15 * t);
    return { x: c.x + f * (Math.cos(a) * r + h * 0.25 * t * t), y: c.y - (c.y - top) * t ** 1.35 + Math.sin(a) * r * 0.25, z: Math.sin(a) };
  }, { len: h * 2.1, thick: h * 0.27, arrive: 390, depth: c.y + 6, back: c.y - 3, flip: f > 0 });

  storm(fx, c, life);

  for (let k = 0; k <= LAST; k++) at(fx, waveAt(k) - 12, () => {
    s.wave = k;
    s.shown = 0;
    // tia lạc ở xa cho thấy sấm trút cả chiến trường
    if (k < LAST) stray(fx, c, h, k);
  });
  flash(fx, 0x8f86ff, 130, waveAt(0));
  flash(fx, 0xcfc8ff, 170, end);
  at(fx, end - 210, () => dive(fx, s.aim, f, h * (c.arena ? 1 : 1.7)));
}

/** Mây giông mép trên khung nhìn, bóng rồng lượn trong mây, mưa xiên. */
function storm(fx: FightFx, c: CastFx, life: number): void {
  // Phó tướng ra chiêu: dải mây mỏng bằng nửa, để không che chiến trường của tướng đang cầm.
  const add = fx.scene.add, z = fx.depthTop - 70, f = c.facing, low = fx.soft ? 0.5 : 1;
  const far = add.image(0, 0, texCloud(fx.scene, false)).setOrigin(0.5, 0).setDepth(z).setTint(0x9aa0d8);
  const rim = add.image(0, 0, texCloud(fx.scene, true)).setOrigin(0.5, 0).setDepth(z + 1).setBlendMode('ADD');
  const near = add.image(0, 0, texCloud(fx.scene, false)).setOrigin(0.5, 0).setDepth(z + 8).setFlipX(true);
  const halo = add.image(0, 0, 'fx-glow').setTint(0x6f63ff).setBlendMode('ADD').setDepth(z + 2);
  const rain = [0, 1].map((i) => add.tileSprite(0, 0, 64, 64, texRain(fx.scene)).setDepth(z + 10 + i).setFlipX(f < 0));
  onView(fx, [far, near, rim, halo], life, 60, (v, u, t) => {
    const slide = easeOut(clamp01(t / 300)) - clamp01((u - 0.84) / 0.16) ** 2, light = lightning(t + 60) * (fx.reduced ? 0.4 : 1);
    const H = v.height * (v.height > v.width ? 0.48 : 0.4) * low, W = Math.max(v.width * 1.25, H * 2.6), y = v.y - H * (1 - slide), drift = f * v.width * 0.1 * (u - 0.5);
    far.setPosition(v.centerX - drift, y).setDisplaySize(W, H).setAlpha(0.96);
    rim.setPosition(far.x, y).setDisplaySize(W, H).setAlpha(0.7 * light);
    near.setPosition(v.centerX + drift, y - H * 0.42).setDisplaySize(W * 1.15, H * 1.02);
    halo.setPosition(v.centerX + f * v.width * (u - 0.45) * 0.7, v.y + H * 0.55).setDisplaySize(v.width * 0.75, H * 1.7).setAlpha(0.75 * light * slide);
  });
  onView(fx, rain, life - 220, 220, (v, u, t) => rain.forEach((r, i) => {
    const k = (v.height / 620) * (i ? 1.5 : 1);
    r.setPosition(v.centerX, v.centerY).setSize(v.width * 1.02, v.height * 1.02).setTileScale(k).setAlpha(envelope(u, 0.15, 0.25) * (i ? 0.6 : 0.4));
    r.tilePositionY = -t * (i ? 1.5 : 1.1);
    r.tilePositionX = t * (i ? 0.48 : 0.352);
  }));
  // Rồng khổng lồ lượn trong mây, cỡ theo khung nhìn lúc gọi
  const v = fx.scene.cameras.main.worldView, big = Math.max(v.width, v.height * 1.1), x0 = v.width / 2 - f * big * 0.62, y0 = v.height * (v.height > v.width ? 0.31 : 0.225) * low;
  swim(fx, texDragon(fx.scene, 'storm'), (t) => ({ x: x0 + f * big * 1.35 * t, y: y0 + Math.sin(t * 9.5 + 0.6) * v.height * 0.085 }), {
    len: big * 0.92, thick: Math.min(v.height * 0.12, v.width * 0.18) * (0.4 + 0.6 * low), arrive: 1180, delay: 170, depth: z + 4, flip: f < 0, onView: true, glow: 0.9, light: (t) => lightning(t + 170),
  });
}

/** Tia sấm lạc xuống đất xa mục tiêu. */
function stray(fx: FightFx, c: CastFx, h: number, k: number): void {
  const v = fx.scene.cameras.main.worldView;
  for (let i = qty(fx, 2); i > 0; i--) {
    const x = v.centerX + ((k + i) % 2 ? 1 : -1) * rand(0.18, 0.46) * v.width, y = c.y + rand(-0.4, 0.5) * h;
    thunder(fx, { x: x + rand(-0.1, 0.1) * v.width, y: v.y + v.height * 0.24 }, { x, y }, h * 0.012 * stateOf(fx).bold, { delay: rand(0, 60), life: 170, forks: 2, depth: y });
    ripple(fx, x, y, h * 0.24, 40, 260);
  }
}

/** Một địch trúng một đợt sấm. */
export function stormStrike(fx: FightFx, x: number, groundY: number): void {
  const s = stateOf(fx), h = s.h, v = fx.scene.cameras.main.worldView, first = s.wave === 0, last = s.wave === LAST;
  if (s.shown === 0) s.aim = { x, y: groundY };
  s.shown++;
  // Đông địch: tám tia đầu xuống từ mây, còn lại chỉ tia ngắn trên đầu.
  const long = s.shown <= 8 && fx.load < 300;
  const high = long ? Math.min(groundY - h * 1.4, v.y + v.height * 0.25) : groundY - h * 1.1;
  thunder(fx, { x: x + rand(-0.5, 0.5) * h, y: high }, { x, y: groundY }, s.bold * h * (last ? 0.04 : 0.03) * (long ? 1 : 0.6), { life: last ? 320 : 200, forks: long ? 3 : 0, depth: groundY + 8 });
  if (first || last) crack(fx, x, groundY, h * (last ? 0.6 : 0.38), BOLT.violet, 1300);
  if (long) {
    groundArcs(fx, x, groundY, h * 0.5, 3, h * 0.011);
    drops(fx, x, groundY, 3, h, -Math.PI / 2, 0.9, 0, 2.4);
  }
}

/** Đợt cuối: rồng sét bổ xuống địch, đầu chạm đất đúng nhịp sấm thứ bảy, cả thân lao vào lòng đất. */
function dive(fx: FightFx, to: Pt, f: 1 | -1, h: number): void {
  const v = fx.scene.cameras.main.worldView, y0 = v.y + v.height * 0.1, x0 = to.x - f * Math.min(v.width * 0.36, h * 2.2), R = h * 1.05;
  swim(fx, texDragon(fx.scene, 'bolt'), (t) => ({
    x: x0 + (to.x - x0) * (1 - (1 - t) ** 1.8) + Math.sin(t * Math.PI * 2) * h * 0.22 * f,
    y: y0 + (to.y - y0) * t ** 1.25,
  }), { len: h * 2.5, thick: h * 0.42, arrive: 210, depth: fx.depthTop - 6, flip: f < 0, glow: 0.3 });
  at(fx, 205, () => {
    const { x, y } = to;
    sprite(fx, 'fx-glow', x, y - h * 0.2, 0xe4dcff, 90, (im, u) => im.setScale((h * 1.5) / 64).setAlpha(0.8 * (1 - u)));
    crack(fx, x, y, R, BOLT.violet, 1700);
    groundArcs(fx, x, y, R * 1.25, 9, h * 0.024, 0, 420);
    groundArcs(fx, x, y, R * 0.9, 6, h * 0.014, 160, 320);
    crests(fx, x, y, h * 0.72, 8, R, 20, 760);
    ripple(fx, x, y, R * 1.7, 30, 620);
    drops(fx, x, y, 18, h, -Math.PI / 2, 1, 20, 4.4);
    smoke(fx, x, y, 7, h * 0.75, 0x232650, { alpha: 0.6, spread: R * 0.7, delay: 130, life: 1100, depth: y + 2 });
    motes(fx, x, y, 10, R, h * 0.7, [BOLT.pale, WATER.pale], { delay: 260, life: 1000, size: h / 110 });
  });
}

// ------------------------------------------------------------------

function onCast(fx: FightFx, c: CastFx): boolean {
  const s = stateOf(fx), slot = /1$/.test(c.action) ? 1 : /2$/.test(c.action) ? 2 : /3$/.test(c.action) ? 3 : 0;
  s.slot = slot;
  s.h = c.h;
  s.bold = c.arena ? 1 : 1.6;
  if (slot === 0) {
    const t = VANLONG_TUNING.basic, fly = 95;
    at(fx, t.hitAt - fly, () => {
      const y = c.body?.active ? c.body.y : c.y;
      waterJet(fx, { x: c.x + c.facing * c.h * 0.25, y: y - c.h * 0.66 }, { x: c.toX, y: c.toY - c.h * 0.36 }, c.h, fly);
    });
  } else if (slot === 1) {
    // Đấu trường truyền chỗ địch đứng; tâm xoáy tính lại đúng như mô phỏng.
    const k = VANLONG_TUNING.thuylongquyen, gap = Math.abs(c.toX - c.x);
    const x = c.arena ? c.x + c.facing * (gap <= k.reach + k.radius ? Math.max(k.radius, gap) : k.reach) : c.toX;
    vortex(fx, x, c.toY, c.h * (c.arena ? 1 : 1.35));
  } else if (slot === 2) pearl(fx, c);
  else tempest(fx, c);
  return true;
}

function onHit(fx: FightFx, e: HitFx): boolean {
  if (e.arena) {
    if (e.kind === 'vanlongBolt') chainBolt(fx, e.x, e.y, e.groundY);
    else if (e.kind === 'vanlongStorm') stormStrike(fx, e.x, e.groundY);
    else if (e.kind === 'vanlongVortex') drops(fx, e.x, e.y, 4, e.h, -Math.PI / 2, 1.4, 0, 2.2);
    else splash(fx, e.x, e.y, e.groundY, e.facing, e.h);
  } else if (e.kind === 'strike' && stateOf(fx).slot === 1) drops(fx, e.x, e.y, 3, e.h, -Math.PI / 2, 1.4, 0, 2.2);
  // Sân nhìn từ xa: tia nước, sét nhảy và mưa sấm vẽ theo sự kiện heroFx (scenes/defense/heroFx.ts).
  return true;
}

export const vfx: HeroVfx = {
  cast: onCast,
  hit: onHit,
  frame(fx, f) {
    // Vài giọt nước nổi lên quanh mây dưới thân.
    const s = stateOf(fx);
    s.h = f.h;
    if (fx.reduced || f.t < s.nextDrop && s.nextDrop - f.t < 900) return;
    s.nextDrop = f.t + rand(380, 700);
    motes(fx, f.body.x, f.groundY - f.h * 0.1, 1, f.h * 0.45, f.h * 0.5, [pick([WATER.pale, WATER.jade])], { size: f.h / 170, life: 1300 });
  },
};
