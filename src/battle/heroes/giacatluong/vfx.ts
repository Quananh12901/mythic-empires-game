/**
 * Hiệu ứng của Gia Cát Lượng: gió, trận đồ và đèn sao. Nét vân cuộn như tranh lụa, lông hạc bay trong gió,
 * tám lá trận kỳ cắm thành vòng, bảy ngọn đèn nối theo hình Bắc Đẩu rồi từng ngọn tắt gọi sao rơi.
 * Chân đèn và cổng thành là tranh vẽ sẵn (`fxart-star_lamp`, `fxart-fort_gate`).
 */
import { DIPPER, GIACAT_TUNING as T } from '../../../config/giacatluong';
import type { FightFx } from '../../FightFx';
import { bigArt, feetOf, firstHit, hitSlot, live, onFloor, rim, sizeOf, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { at, clamp01, dim, easeIn, easeOut, envelope, flash, groundWave, impact, implode, motes, pillar, qty, rand, ribbon, smoke, sparks, speedLines, sprite, stroke } from '../../vfx/kit';
import type { CastFx, CueFx, FrameFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { texBagua, texFan, texFlag, texGust, texPlume, texStar } from './art';

const BLUE = 0x4f7dff;
const PALE = 0xcfe0ff;
const GOLD = 0xffe2a0;
const EMBER = 0xff9a3c;

/** Chiêu đang ra: sân nhìn từ xa chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, 0 | 1 | 2 | 3>();

// ------------------------------------------------------------------ hình khối riêng

/** Lông hạc bay lả tả theo gió. */
function plumes(fx: FightFx, x: number, y: number, n: number, h: number, f: number, power: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-0.4, 0.4) * h, sy = y + rand(-0.5, 0.4) * h, dx = f * h * rand(0.5, 1.4) * power, ph = rand(0, 6), k = (h * rand(0.16, 0.26)) / 160;
    sprite(fx, texPlume(fx.scene), sx, sy, WHITE, rand(620, 1050), (im, u) => {
      im.setPosition(sx + dx * easeOut(u), sy + Math.sin(u * 7 + ph) * h * 0.1 + h * 0.28 * u * u).setRotation(Math.sin(u * 6 + ph) * 0.9).setScale(f * k, k * (0.35 + 0.65 * Math.abs(Math.cos(u * 6 + ph)))).setAlpha(envelope(u, 0.1, 0.4));
    }, { additive: false, delay: delay + rand(0, 90) });
  }
}

/** Một dải gió cuộn đầu lao từ A tới B, càng đi càng nở. */
function gust(fx: FightFx, a: Spot, b: Spot, thick0: number, thick1: number, ms: number, delay: number, i: number, depth = fx.depthTop - 3): void {
  const rot = Math.atan2(b.y - a.y, b.x - a.x), left = b.x < a.x;
  sprite(fx, texGust(fx.scene, i), a.x, a.y, WHITE, ms, (im, u) => {
    const e = easeOut(u), k = (thick0 + (thick1 - thick0) * e) / 220;
    im.setPosition(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e).setRotation(left ? rot - Math.PI : rot);
    im.setScale((left ? -1 : 1) * k * (0.8 + 0.5 * Math.sin(u * Math.PI)), k).setAlpha(0.94 * envelope(u, 0.12, 0.42));
  }, { additive: false, delay, depth });
}

// ------------------------------------------------------------------ Vũ Phiến (đòn thường)

/** Dấu quạt lông in vào gió, bay tới đích rồi tan. */
function fanPrint(fx: FightFx, a: Spot, b: Spot, h: number, ms: number, delay = 0): void {
  const rot = Math.atan2(b.y - a.y, b.x - a.x), life = ms + 110;
  sprite(fx, texFan(fx.scene), a.x, a.y, WHITE, life, (im, u) => {
    const t = u * life, go = clamp01(t / ms), out = clamp01((t - ms) / 110), k = ((h * (0.55 + 0.45 * go)) / 384) * (1 + 0.35 * out);
    im.setPosition(a.x + (b.x - a.x) * go, a.y + (b.y - a.y) * go).setRotation(rot).setOrigin(0.62, 0.5).setScale(k, k * 0.86).setAlpha(clamp01(go * 6) * (1 - out));
  }, { additive: false, delay });
  stroke(fx, a.x, a.y, b.x, b.y, h * 0.2, PALE, ms + 140, { delay, alpha: 0.5 });
}

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f } = c, hit = T.basic.hitAt;
  const a = { x: x + f * h * 0.34, y: y - h * 0.52 }, b = { x: c.toX, y: c.toY - h * 0.44 };
  fanPrint(fx, a, b, h * 0.95, 125, hit - 125);
  plumes(fx, a.x, a.y, 2, h, f, 0.8, hit - 110);
}

// ------------------------------------------------------------------ Mượn Gió Đông

function eastWind(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), g = T.giodong, hit = g.hitAt;
  // gió tụ: ba dải cuốn quanh thân, lông hạc bị hút về phía quạt
  for (let i = 0; i < 3; i++) {
    const ph = (i / 3) * TAU;
    sprite(fx, texGust(fx.scene, i), x, y, WHITE, hit + 20, (im, u) => {
      const a = ph + u * 7 * f, r = h * (0.85 - 0.45 * easeIn(u)), z = Math.sin(a), k = (h * 0.5) / 220;
      im.setPosition(x + Math.cos(a) * r, y - h * (0.22 + 0.5 * u) + z * r * 0.32).setScale(-Math.sign(z || 1) * f * k * (0.5 + 0.5 * Math.abs(z)), k).setAlpha(0.8 * envelope(u, 0.2, 0.12)).setDepth(y + (z > 0 ? 3 : -3));
    }, { additive: false });
  }
  implode(fx, x + f * h * 0.3, y - h * 0.55, h * 0.9, hit - 20, [PALE, GOLD], 14);

  const reach = c.arena ? g.reach : g.reach * 0.95, x0 = x + f * h * 0.3, x1 = x + f * reach;
  for (let wave = 0; wave < 2; wave++) for (let k = -2; k <= 2; k++) {
    if (wave && k % 2) continue;
    const y1 = y + (k / 2) * g.farHalfY * 0.86, d = hit - 30 + wave * 110 + Math.abs(k) * 18;
    gust(fx, { x: x0, y: y + k * h * 0.1 - h * 0.42 }, { x: x1, y: y1 - h * 0.32 }, h * 0.45, h * (0.95 - 0.1 * Math.abs(k)), 430, d, k + wave + 2, y1 + 6);
  }
  at(fx, hit - 10, () => {
    speedLines(fx, f, 0xdfe9ff, 460, 18);
    plumes(fx, x0, y - h * 0.4, 12, h, f, 3.1);
    // tàn lửa Xích Bích cuốn theo gió
    sparks(fx, x0, y - h * 0.35, 18, reach * 1.9, [EMBER, 0xffd27a, 0xff6a2a], { angle: f > 0 ? 0 : Math.PI, spread: 0.32, gravity: -40, life: 640, size: h / 130 });
    for (let i = 1; i <= 5; i++) smoke(fx, x + f * reach * (i / 5.5), y, 2, h * 0.7, 0x9db1dc, { spread: g.nearHalfY + ((g.farHalfY - g.nearHalfY) * i) / 5, rise: h * 0.12, drift: f * h * 0.9, alpha: 0.32, life: 620, delay: i * 40, depth: y - 1 });
  });
}

// ------------------------------------------------------------------ Bát Trận Đồ

/** Chỗ cắm lá trận kỳ thứ `i` quanh vòng. */
const post = (p: Spot, radius: number, i: number): Spot => rim(p.x, p.y, radius, (i / 8) * TAU + Math.PI / 8);
const flagTall = (h: number) => h * 0.68;

/** Tám lá cờ rời tay quạt, bay vòng cung rồi cắm xuống đúng tám cửa. */
function throwFlags(fx: FightFx, from: Spot, p: Spot, radius: number, h: number, landAt: number): void {
  for (let i = 0; i < 8; i++) {
    const to = post(p, radius, i), start = 90 + i * 16, fly = landAt - 60 + i * 6 - start, k = flagTall(h) / 264;
    sprite(fx, texFlag(fx.scene, i), from.x, from.y, WHITE, fly + 90, (im, u) => {
      const t = clamp01((u * (fly + 90)) / fly), e = t * t * (3 - 2 * t);
      im.setOrigin(0.24, 1).setPosition(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e - Math.sin(t * Math.PI) * h * 1.1);
      im.setRotation((1 - t) * (i % 2 ? 9 : -9)).setScale(k * (0.4 + 0.6 * t)).setAlpha(clamp01(t * 6));
    }, { additive: false, delay: start, depth: to.y + 2 });
  }
}

/** Trận đồ mở: mặt bát quái xoay trên đất, tám lá cờ đứng quanh, vách sáng nối các cờ, mỗi nhịp một cửa loé lên. */
function openArray(fx: FightFx, p: Spot, radius: number, ms: number, h: number): void {
  const { scene } = fx, close = 320, tick = T.battran.tickMs;
  const disc = scene.add.container(p.x, p.y).setDepth(fx.depthGround + 0.6);
  const face = scene.add.image(0, 0, texBagua(scene)), glow = scene.add.image(0, 0, texBagua(scene)).setBlendMode('ADD').setTint(BLUE);
  disc.add([face, glow]);
  const beat = (t: number) => Math.exp(-(t % tick) / 130);
  fx.add([disc], ms, (u) => {
    const t = u * ms, open = easeOut(clamp01(t / 260)), shut = clamp01((ms - t) / close), s = ((radius * 2) / 700) * open * (0.6 + 0.4 * shut);
    disc.setScale(s, s * 0.42).setAlpha(shut);
    face.setRotation((1 - open) * -2.6 + t * 0.00022).setAlpha(0.92);
    glow.setRotation(face.rotation).setAlpha(0.18 + 0.6 * beat(t));
  });

  const tall = flagTall(h), flags = Array.from({ length: 8 }, (_, i) => post(p, radius, i));
  flags.forEach((q, i) => {
    sprite(fx, texFlag(scene, i), q.x, q.y, WHITE, ms, (im, u) => {
      const t = u * ms, shut = clamp01((ms - t) / close), k = tall / 264;
      im.setOrigin(0.24, 1).setScale(k * (1 + 0.04 * Math.sin(t * 0.012 + i)), k * easeOut(shut)).setRotation(Math.sin(t * 0.006 + i * 1.7) * 0.04 + 0.5 * Math.exp(-t / 70) * Math.sin(t * 0.06)).setAlpha(clamp01(shut * 2));
    }, { additive: false, depth: q.y + 2 });
  });

  // vách sáng: nửa sau nằm sau quân, nửa trước nằm trước nhưng mờ hơn
  const back = scene.add.graphics().setDepth(p.y - radius * 0.42 - 2).setBlendMode('ADD'), front = scene.add.graphics().setDepth(p.y + radius * 0.42 + 1).setBlendMode('ADD');
  fx.add([back, front], ms, (u) => {
    const t = u * ms, open = easeOut(clamp01((t - 60) / 240)), shut = clamp01((ms - t) / close), b = beat(t), H = tall * 0.8 * open * shut;
    back.clear();
    front.clear();
    for (let i = 0; i < 8; i++) {
      const q = flags[i], r = flags[(i + 1) % 8], rear = (q.y + r.y) / 2 < p.y, g = rear ? back : front, lit = Math.floor(t / tick) % 8 === (i * 3) % 8;
      const a = (rear ? 0.2 : 0.1) + (lit ? 0.3 : 0.08) * b;
      for (let s = 0; s < 3; s++) g.fillStyle(BLUE, a * (1 - s * 0.3)).fillPoints([{ x: q.x, y: q.y - (H * s) / 3 }, { x: r.x, y: r.y - (H * s) / 3 }, { x: r.x, y: r.y - (H * (s + 1)) / 3 }, { x: q.x, y: q.y - (H * (s + 1)) / 3 }], true);
      g.lineStyle(2.5, PALE, 0.75 * shut).lineBetween(q.x, q.y - H, r.x, r.y - H).lineStyle(4, BLUE, 0.6 * shut).lineBetween(q.x, q.y, r.x, r.y);
    }
  });
  groundWave(fx, p.x, p.y, radius * 1.2, PALE, 460);
  for (const q of flags) {
    smoke(fx, q.x, q.y, 1, h * 0.35, 0x9db1dc, { rise: h * 0.08, alpha: 0.5, life: 420, depth: q.y - 1 });
    pillar(fx, q.x, q.y, h * 0.09, h * 1.1, BLUE, 360, { core: PALE, alpha: 0.8 });
  }
  for (let t = tick; t < ms - close; t += tick) at(fx, t, () => {
    const q = flags[(Math.round(t / tick) * 3) % 8];
    groundWave(fx, p.x, p.y, radius * 0.95, BLUE, 380, { alpha: 0.5 });
    pillar(fx, q.x, q.y, h * 0.1, h * 0.95, BLUE, 260, { core: GOLD, alpha: 0.75 });
  });
}

function array(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), b = T.battran, p = onFloor(c.arena, { x: c.toX, y: c.toY });
  const radius = b.radius * (c.arena ? 1 : 0.95), hand = { x: x + f * h * 0.3, y: y - h * 0.6 };
  throwFlags(fx, hand, p, radius, h, b.openAt);
  plumes(fx, hand.x, hand.y, 4, h, f, 1.2, 60);
  // vòng ngắm mờ báo chỗ trận sắp mở
  sprite(fx, texBagua(fx.scene), p.x, p.y, 0x9fbcff, b.openAt, (im, u) => im.setScale(((radius * 2) / 700) * (1.15 - 0.3 * u), ((radius * 2) / 700) * (1.15 - 0.3 * u) * 0.42).setAlpha(0.35 * u), { depth: fx.depthGround + 0.5 });
}

// ------------------------------------------------------------------ Thất Tinh Đăng

interface Lamps {
  /** Đã thắp được bao lâu (ms), cập nhật mỗi khung. */
  age: number;
  /** Lúc mỗi đèn tắt theo `age`, -1 là còn cháy. */
  out: number[];
  x: number;
  y: number;
  h: number;
  f: number;
  body?: HeroBody;
}
/** Bộ đèn đang cháy của từng Gia Cát Lượng, theo thân của người đó: hai phe có thể cùng thắp. */
const lampSets = new WeakMap<object, Lamps>();

/** Chỗ treo ngọn đèn thứ `i`: chòm Bắc Đẩu trên đầu tướng. */
function hook(s: Pick<Lamps, 'x' | 'y' | 'h' | 'f' | 'body'>, i: number): Spot {
  const p = live(s.body) ? s.body : s, d = DIPPER[i];
  return { x: p.x + s.f * d.x * s.h * 0.92, y: p.y - s.h * 1.52 + d.y * s.h * 0.92 };
}

function lampLight(fx: FightFx, ms: number, s: Lamps): void {
  const { scene } = fx, key = 'fxart-star_lamp', has = scene.textures.exists(key);
  lampSets.set(s.body ?? fx, s);
  const links = scene.add.graphics().setBlendMode('ADD').setDepth(fx.depthTop - 24);
  const lamps = DIPPER.map(() => scene.add.image(s.x, s.y, has ? key : texStar(scene)).setDepth(fx.depthTop - 20));
  const halos = DIPPER.map(() => scene.add.image(s.x, s.y, 'fx-glow').setTint(BLUE).setBlendMode('ADD').setDepth(fx.depthTop - 22));
  const k = (s.h * 0.4) / scene.textures.getFrame(lamps[0].texture.key).height, life = ms + 500;
  fx.add([links, ...lamps, ...halos], life, (u) => {
    const t = u * life, gone = live(s.body) || !s.body ? 1 : 0;
    s.age = t;
    links.clear();
    const at0 = DIPPER.map((_, i) => hook(s, i));
    at0.forEach((p, i) => {
      const dead = s.out[i] >= 0, age = dead ? t - s.out[i] : 0, fade = dead ? clamp01(1 - age / 420) : 1, bob = Math.sin(t * 0.004 + i * 1.3) * s.h * 0.02, tail = clamp01((life - t) / 300);
      lamps[i].setPosition(p.x, p.y + bob + (dead ? s.h * 0.25 * easeIn(clamp01(age / 420)) : 0)).setScale(k * (dead ? 0.7 + 0.3 * fade : 1 + 0.2 * Math.exp(-t / 90))).setTint(dead ? 0x5a6690 : WHITE).setAlpha(fade * tail * gone);
      halos[i].setPosition(p.x, p.y + bob - s.h * 0.06).setScale((s.h * (0.26 + 0.05 * Math.sin(t * 0.02 + i * 2))) / 64).setAlpha(dead ? 0 : 0.6 * tail * gone);
    });
    // đường nối chòm sao chỉ đi qua các đèn còn cháy
    for (let i = 0; i < 6; i++) if (s.out[i] < 0 && s.out[i + 1] < 0) {
      const p = at0[i], q = at0[i + 1];
      links.lineStyle(6, BLUE, 0.22 * gone).lineBetween(p.x, p.y, q.x, q.y).lineStyle(1.8, PALE, 0.8 * gone).lineBetween(p.x, p.y, q.x, q.y);
    }
  });
  sprite(fx, texStar(scene), s.x, s.y, WHITE, 420, (im, u) => im.setPosition(hook(s, 3).x, hook(s, 3).y).setScale(((s.h * 1.6) / 256) * easeOut(u)).setRotation(u * 0.6).setAlpha(0.8 * (1 - u)));
}

/** Tắt một ngọn: lửa phụt khói, một sợi sáng bay ngược lên trời. */
function snuff(fx: FightFx, s: Lamps, left: number): void {
  const i = Math.max(0, Math.min(6, 6 - left));
  if (s.out[i] >= 0) return;
  s.out[i] = s.age;
  const p = hook(s, i), top = fx.scene.cameras.main.worldView.y - s.h;
  smoke(fx, p.x, p.y, 2, s.h * 0.3, 0x55618c, { rise: s.h * 0.35, alpha: 0.6, life: 620, depth: fx.depthTop - 19 });
  ribbon(fx, (t) => ({ x: p.x + Math.sin(t * 5) * s.h * 0.06, y: p.y + (Math.max(top, p.y - s.h * 2.4) - p.y) * t }), s.h * 0.07, PALE, 330, { tail: 0.6 });
}

/** Sao rơi xuống một điểm sau `ms`: đuôi dài lam vàng, chạm đất vỡ thành sao tám cánh. */
function fallingStar(fx: FightFx, to: Spot, h: number, f: number, ms: number, turn: number): void {
  const v = fx.scene.cameras.main.worldView, y0 = Math.max(v.y - h * 0.4, to.y - h * 5), a = { x: to.x - f * h * (1.1 + 0.25 * (turn % 3)), y: y0 }, b = { x: to.x, y: to.y - h * 0.18 };
  const rot = Math.atan2(b.y - a.y, b.x - a.x);
  ribbon(fx, (t) => ({ x: a.x + (b.x - a.x) * t ** 1.5, y: a.y + (b.y - a.y) * t ** 1.5 }), h * 0.26, BLUE, ms * 1.55, { tail: 0.55, core: GOLD });
  sprite(fx, texStar(fx.scene), a.x, a.y, WHITE, ms, (im, u) => {
    const e = u ** 1.5;
    im.setPosition(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e).setRotation(rot + u * 7).setScale((h * (0.42 + 0.2 * u)) / 256).setAlpha(clamp01(u * 6));
  }, { additive: false, depth: fx.depthTop + 3 });
  at(fx, ms, () => {
    impact(fx, b.x, b.y, h * 1.15, BLUE, { core: GOLD });
    sprite(fx, texStar(fx.scene), b.x, b.y, WHITE, 300, (im, u) => im.setRotation(u * 0.5).setScale((h * (0.7 + 0.8 * easeOut(u))) / 256).setAlpha((1 - u) ** 1.3), { additive: false });
    groundWave(fx, to.x, to.y, T.thattinh.splashRadius, PALE, 420);
    sparks(fx, b.x, b.y, 8, h * 3.4, [PALE, GOLD, WHITE], { angle: -Math.PI / 2, spread: 1.1, size: h / 130, life: 460 });
    smoke(fx, to.x, to.y, 3, h * 0.5, 0x6d80b8, { rise: h * 0.12, spread: h * 0.4, alpha: 0.42, life: 620, depth: to.y - 1 });
  });
}

function sevenStars(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f, body } = c, h = sizeOf(c), s = T.thattinh, from = { x: x + f * h * 0.3, y: y - h * 0.62 };
  dim(fx, 0x040a24, 0.68, s.duration + 420);
  implode(fx, x, y - h * 0.7, h * 1.4, s.lightAt - 40, [BLUE, GOLD, PALE], 24);
  // bảy ngọn đèn chưa thắp bay lên đúng chỗ, tướng ngồi dưới chòm sao
  DIPPER.forEach((_, i) => {
    const start = 30 + i * 46, life = s.lightAt + 30 - start;
    bigArt(fx, 'star_lamp', from.x, from.y, h * 0.4, life, (im, u, k) => {
      const e = easeOut(clamp01(u * 1.5)), p = hook({ x, y, h, f, body }, i);
      im.setPosition(from.x + (p.x - from.x) * e, from.y + (p.y - from.y) * e - Math.sin(e * Math.PI) * h * 0.25).setScale(k * (0.35 + 0.65 * e)).setAlpha(clamp01(u * 5));
    }, { delay: start, tint: 0x7f8fc4, depth: fx.depthTop - 20 });
  });
  // thái cực dưới chỗ ngồi
  sprite(fx, texBagua(fx.scene), x, y, WHITE, s.duration + 300, (im, u) => {
    const k = ((h * 1.7) / 700) * easeOut(clamp01(u * 4)), p = feetOf(c);
    im.setPosition(p.x, p.y).setScale(k, k * 0.42).setAlpha(0.85 * clamp01((1 - u) * 4));
  }, { additive: false, depth: fx.depthGround + 0.6 });
  flash(fx, 0x9fbcff, 110, s.lightAt);
  motes(fx, x, y - h * 0.4, 14, h * 1.2, h * 1.4, [PALE, GOLD], { delay: s.lightAt, life: 1200, size: h / 100 });
}

// ------------------------------------------------------------------ Không Thành Kế

/** Cổng thành mở toang hiện sau lưng, bảy dây đàn rung trước mặt, tiếng đàn lan thành vòng mảnh. */
function emptyFort(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), { x, y } = c, wide = h * 3.5, back = (live(c.body) ? c.body.depth : y) - 1.2;
  // Thành là ảo ảnh: trồi lên từ sương, hơi trong để vẫn thấy ai đứng sau, rồi tan ngang thành khói.
  bigArt(fx, 'fort_gate', x, y, wide * 0.706, c.ms, (im, u, k) => {
    const t = u * c.ms, up = easeOut(clamp01(t / 280)), out = clamp01((c.ms - t) / 460);
    im.setOrigin(0.5, 0.97).setPosition(x, y + h * 0.03).setScale(k * (1.06 - 0.06 * up + 0.05 * (1 - out)), k * (0.6 + 0.4 * up)).setAlpha(0.88 * up * out);
  }, { depth: back, tint: 0xdce6ff });
  for (const late of [0, c.ms * 0.45]) smoke(fx, x, y + h * 0.04, 8, h * 0.8, 0xb9c8ea, { spread: wide * 0.44, rise: h * 0.1, alpha: 0.4, life: 1000, depth: back + 0.1, delay: late });
  const strings = fx.scene.add.graphics().setDepth(fx.depthTop - 8).setBlendMode('ADD');
  fx.add([strings], c.ms, (u) => {
    const p = feetOf(c), t = u * c.ms, a = envelope(u, 0.1, 0.3);
    strings.clear();
    for (let i = 0; i < 7; i++) {
      const sy = p.y - h * (0.5 - i * 0.03), amp = h * 0.035 * Math.exp(-((t + i * 60) % 360) / 130), n = 14;
      strings.lineStyle(1.6, i % 2 ? GOLD : PALE, 0.85 * a).beginPath();
      for (let j = 0; j <= n; j++) {
        const q = j / n, px = p.x + (q - 0.5) * h * 1.15, py = sy + Math.sin(q * Math.PI * 3 + t * 0.08) * amp * Math.sin(q * Math.PI);
        if (j) strings.lineTo(px, py);
        else strings.moveTo(px, py);
      }
      strings.strokePath();
    }
  });
  for (let i = 0; i < 4; i++) groundWave(fx, x, y, c.n * (0.85 + 0.05 * i), i % 2 ? GOLD : PALE, 700, { delay: 80 + i * 330, alpha: 0.55 });
}

// ------------------------------------------------------------------ nhịp riêng, trúng đòn

function cue(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), { x, y } = c;
  if (c.cue === 'trap') openArray(fx, { x, y }, c.n * (c.arena ? 1 : 0.95), c.ms, h);
  else if (c.cue === 'hush') emptyFort(fx, c);
  else if (c.cue === 'star') fallingStar(fx, { x: c.toX, y: c.toY }, h, c.toX >= x ? 1 : -1, c.ms, c.n);
  else if (c.cue === 'lamps') lampLight(fx, c.ms, { age: 0, out: Array(7).fill(-1), x, y, h, f: c.facing, body: c.body });
  else if (c.cue === 'lampOut') {
    const s = lampSets.get(c.body ?? fx);
    if (s) snuff(fx, s, c.n);
    if (!c.ms) return;
    // Đèn tắt thay mạng: cột sao dựng quanh thân, báo rõ bằng chữ.
    const p = feetOf(c);
    flash(fx, 0xcfe0ff, 110);
    pillar(fx, p.x, p.y, h * 0.7, h * 2.4, BLUE, 460, { core: WHITE, alpha: 0.9 });
    groundWave(fx, p.x, p.y, h * 1.3, PALE, 480);
    fx.number(p.x, p.y - h * 1.25, c.n > 0 ? `Tắt 1 đèn, còn ${c.n}` : 'Tắt đèn cuối', 'shield', '#cfe0ff');
  }
}

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e, slot = hitSlot(kind, slots.get(fx));
  if (kind === 'giacatluongSkill1' || slot === 1) {
    gust(fx, { x: x - f * h * 0.3, y }, { x: x + f * h * 1.1, y: y - h * 0.15 }, h * 0.5, h * 0.8, 380, 0, Math.random() < 0.5 ? 0 : 1);
    plumes(fx, x, y, 2, h, f, 1.6);
    return true;
  }
  if (kind === 'giacatluongTrap' || slot === 2) {
    if (fx.load > 300) return true;
    // Cửa trận khép quanh chân kẻ mắc vào.
    sprite(fx, texBagua(fx.scene), x, e.groundY, BLUE, 340, (im, u) => im.setScale(((h * 1.05) / 700) * (1.35 - 0.35 * easeOut(u)), ((h * 1.05) / 700) * (1.35 - 0.35 * easeOut(u)) * 0.42).setRotation(0).setAlpha(0.9 * (1 - u)), { depth: fx.depthGround + 1.5 });
    sparks(fx, x, e.groundY - h * 0.1, 3, h * 2.2, [PALE, GOLD], { angle: -Math.PI / 2, spread: 0.5, size: h / 190, life: 320 });
    return true;
  }
  if (kind === 'giacatluongStar' || slot === 3) {
    sparks(fx, x, y, 4, h * 2.8, [PALE, GOLD], { size: h / 170, life: 340 });
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên lưỡi gió vẽ ở đây.
  if (!e.arena && firstHit(slots, fx)) fanPrint(fx, e.from ? { x: e.from.x + f * h * 0.34, y: e.from.y - h * 0.52 } : { x: x - f * h * 1.1, y: y - h * 0.08 }, { x, y }, h * 1.05, 95);
  sprite(fx, texFan(fx.scene), x, y, WHITE, 210, (im, u) => im.setOrigin(0.62, 0.5).setScale(f * ((h * (0.75 + 0.45 * easeOut(u))) / 384), (h * (0.75 + 0.3 * u)) / 384).setAlpha((1 - u) ** 1.2), { additive: false });
  sparks(fx, x, y, e.crit ? 7 : 4, h * 2.9, [PALE, BLUE], { angle: f > 0 ? 0 : Math.PI, spread: 0.7, size: h / 160, life: 320 });
  plumes(fx, x, y, 1, h, f, 0.7);
  return true;
}

/** Dải gió đỡ dưới chân ra lần cuối lúc nào. */
const winds = new WeakMap<HeroBody, number>();

/** Đang lướt đi: gió cuộn thành dải dưới chân, người đi tới đâu gió tan lại phía sau tới đó. */
function rideWind(fx: FightFx, f: FrameFx): void {
  const air = (f.groundY - f.body.y) / f.h, last = winds.get(f.body) ?? 0;
  if (air < 0.03 || air > 0.16 || !live(f.body) || (f.t >= last && f.t - last < 130)) return;
  winds.set(f.body, f.t);
  const side = f.body.scaleX < 0 ? -1 : 1, { x } = f.body, y = f.groundY - f.h * 0.035, k = (f.h * rand(0.72, 0.9)) / 560, up = rand(-0.02, 0.03) * f.h;
  sprite(fx, texGust(fx.scene, Math.random() < 0.5 ? 0 : 1), x, y, WHITE, 430, (im, u) => {
    im.setPosition(x - side * f.h * (0.06 + 0.2 * u), y - up * u).setScale(side * k * (0.7 + 0.5 * easeOut(u)), k * 0.62 * (1 - 0.35 * u)).setAlpha(0.72 * envelope(u, 0.18, 0.6));
  }, { additive: false, depth: f.body.depth + (up > 0 ? 0.2 : -0.2) });
}

/** Thỉnh thoảng một sợi lông hạc rời quạt. */
function frame(fx: FightFx, f: FrameFx): void {
  if (fx.reduced || fx.load > 200) return;
  rideWind(fx, f);
  if (Math.random() > f.dt / 1500) return;
  plumes(fx, f.body.x, f.groundY - f.h * 0.6, 1, f.h * 0.8, Math.random() < 0.5 ? 1 : -1, 0.5);
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    slots.set(fx, slot);
    if (slot === 1) eastWind(fx, c);
    else if (slot === 2) array(fx, c);
    else if (slot === 3) sevenStars(fx, c);
    else basic(fx, c);
    return true;
  },
  hit,
  frame,
  cue,
};
