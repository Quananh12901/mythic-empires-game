/**
 * Hiệu ứng của sáu thức thần (chỉ phần vẽ). `ShikigamiRenderer` gọi vào đây ở năm lúc: hiện ra, bắt đầu động tác,
 * sự kiện `shikiFx`, thích nghi, và rời sân.
 *
 * Mỗi con một hình khối: Khuyển là cặp vệt cào trắng đen và hàm bóng, Cóc là lưỡi và vòng nước, Nue là sét tím và lông rơi,
 * Mãn Tượng là khối nước, Viên Lộc là vòng hoa và gạc sáng, Mahoraga là bánh xe tám nan, kính nứt và phiến đất.
 * Thân hình luôn vẽ đè (không cộng sáng) để đọc được trên cỏ sáng. Cộng sáng chỉ làm điểm nhấn.
 */
import type Phaser from 'phaser';
import type { ShikigamiId } from '../../../config/megumi';
import { MEGUMI_TUNING, MAHORAGA_SKILLS } from '../../../config/megumi';
import { sfx } from '../../../audio/Sfx';
import type { ShikiFxKind } from '../../BattleSim';
import type { FightFx } from '../../FightFx';
import { MAHORAGA_FLURRY } from '../../mahoragaFlurry';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { at, clamp01, dim, easeIn, easeOut, envelope, groundWave, motes, pick, qty, rand, smoke, sparks, sprite, stroke, type LayerOpts, type SparkOpts } from '../../vfx/kit';
import { texRays, texWave } from '../../vfx/textures';
import { fistShot, type FistLook } from '../kael/forms';
import * as T from './shikiTex';

type Body = Phaser.GameObjects.Sprite;
type P = { x: number; y: number };

/** Một thức thần nhìn từ bộ hiệu ứng. */
export interface ShikiBody {
  id: ShikigamiId;
  x: number;
  y: number;
  facing: 1 | -1;
  /** Chiều cao thân đang vẽ, không tính độ cao bay. */
  h: number;
  /** Tỉ lệ từ px trên tranh sang px thế giới. */
  scale: number;
  body: Body;
}

export interface ShikiAct extends ShikiBody {
  kind: string;
  /** Thứ tự động tác, để đổi kiểu đòn thường. */
  n: number;
  /** Chân mục tiêu lúc gọi. */
  aim: () => P;
  /** Động tác này còn chạy (chưa bị choáng, chưa gục). */
  still: () => boolean;
}

const IVORY = 0xfff6dc;
const GOLD = 0xf3cf7c;
const NIGHT = 0x07060d;
const VIOLET = 0x9a6bff;
const SQUASH = 0.42;
const NOTCH = Math.PI / 4;

/** Vẽ đè màu gốc của texture. */
const solid = (fx: FightFx, key: string, x: number, y: number, life: number, step: (im: Phaser.GameObjects.Image, u: number) => void, o: LayerOpts = {}) =>
  sprite(fx, key, x, y, 0xffffff, life, step, { ...o, additive: false });

/** Tối nền. Sân nhìn từ xa có nhà cửa không tối theo, nên chỉ phủ nhẹ. */
const veil = (fx: FightFx, color: number, alpha: number, ms: number) => dim(fx, color, alpha * (fx.scene.scene.key === 'Arena' ? 1 : 0.62), ms);

const quake = (fx: FightFx, px: number, ms = 130) => { if (!fx.reduced) shakeScreen(fx.scene, px, ms); };

/** Dựng sẵn texture của một con lúc nó hiện ra, để đòn đầu tiên không giật hình. */
function warm(scene: Phaser.Scene, id: ShikigamiId): void {
  const own: Record<ShikigamiId, ((s: Phaser.Scene) => string)[]> = {
    divineDogs: [T.texClaw, T.texJaw],
    toad: [T.texCrown, T.texRipple, T.texDrop],
    nue: [T.texFeather],
    maxElephant: [T.texCrown, T.texRipple, T.texDrop, T.texSurge, T.texMass],
    roundDeer: [T.texGarland, T.texAntler, T.texPetal],
    mahoraga: [T.texWheel, T.texRunner, T.texImprint, T.texClod, (s) => T.texGlass(s, 0), (s) => T.texGlass(s, 1), (s) => T.texGlass(s, 2)],
  };
  T.texInk(scene);
  for (const make of own[id]) make(scene);
}

// ------------------------------------------------------------------ khối dùng chung

/** Hình nằm trên đất: nở ra, giữ, rồi mờ. `r` là bán kính px thế giới, `half` là bán kính của hình trong texture. */
function decal(fx: FightFx, key: string, x: number, y: number, r: number, half: number, life: number, o: LayerOpts & { grow?: number; fade?: number; spin?: number; from?: number } = {}): void {
  const { grow = 0.15, fade = 0.4, spin = 0, from = 0.2 } = o;
  // Ép dẹt theo góc nhìn: xoay trong khung rồi mới ép, nên phải bọc container.
  const im = fx.scene.add.image(0, 0, key).setScale(r / half);
  const c = fx.scene.add.container(x, y, [im]).setDepth(o.depth ?? fx.depthGround + 1);
  fx.add([c], life, (u) => {
    const s = from + (1 - from) * easeOut(clamp01(u / grow));
    c.setScale(s, s * SQUASH).setAlpha((o.alpha ?? 1) * clamp01((1 - u) / fade) * clamp01(u * 30));
    im.setRotation(spin * u);
  }, o.delay ?? 0);
}

type DebrisOpts = Pick<SparkOpts, 'angle' | 'spread' | 'gravity' | 'life' | 'size' | 'delay' | 'depth' | 'tumble'>;

/** Vật rắn văng theo đạn đạo, vẽ đè màu gốc. */
const debris = (fx: FightFx, tex: string, x: number, y: number, n: number, speed: number, o: DebrisOpts = {}) =>
  sparks(fx, x, y, n, speed, [0xffffff], { tumble: true, gravity: 700, ...o, tex, additive: false });

/** Bóng đen phủ lên chính thân thức thần rồi rút đi, hoặc nuốt dần khi `swallow`. */
function shroud(fx: FightFx, body: Body, ms: number, swallow: boolean): void {
  const im = fx.scene.add.image(body.x, body.y, body.texture.key, body.frame.name).setTintFill(0x0a0618);
  fx.add([im], ms, (u) => {
    if (!body.active) return void im.setAlpha(0);
    im.setTexture(body.texture.key, body.frame.name).setOrigin(body.originX, body.originY).setPosition(body.x, body.y)
      .setScale(body.scaleX, body.scaleY).setFlipX(body.flipX).setRotation(body.rotation).setDepth(body.depth + 0.05);
    im.setAlpha(swallow ? clamp01(u * 2.6) * clamp01((1 - u) * 2.6) : 1 - easeIn(u));
  });
}

/** Vũng bóng và sợi bóng quanh chân. `sink`: sợi kéo tụt xuống thay vì mọc lên. */
function pool(fx: FightFx, x: number, y: number, w: number, h: number, ms: number, sink: boolean): void {
  decal(fx, T.texInk(fx.scene), x, y + 2, w, 205, ms, { grow: 0.22, fade: 0.35, spin: 0.5 });
  const n = qty(fx, 6);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, bx = x + Math.cos(a) * w * 0.72, by = y + Math.sin(a) * w * 0.72 * SQUASH, k = rand(0.7, 1.1), side = Math.cos(a) < 0 ? 1 : -1;
    solid(fx, T.texTendril(fx.scene, i), bx, by, ms * 0.72, (im, u) => {
      const up = sink ? 1 - easeIn(u) : Math.sin(Math.PI * Math.min(1, easeOut(u) * 1.02));
      im.setScale((side * h * k) / 460, Math.max(0.01, (h * 0.62 * k * up) / 256)).setRotation(side * 0.22 * (1 - u)).setAlpha(clamp01((1 - u) * 4));
    }, { depth: by + (Math.sin(a) > 0 ? 0.6 : -0.6), delay: i * 14 }).setOrigin(0.5, 0.98);
  }
}

// ------------------------------------------------------------------ nước

function drops(fx: FightFx, x: number, y: number, n: number, speed: number, o: DebrisOpts = {}): void {
  debris(fx, T.texDrop(fx.scene), x, y, n, speed, { angle: -Math.PI / 2, spread: 1.1, size: 0.5, life: 620, gravity: 900, tumble: false, ...o });
}

/** Vương miện nước bật lên quanh (x, y). */
function crown(fx: FightFx, x: number, y: number, w: number, h: number, life: number, o: LayerOpts = {}): void {
  solid(fx, T.texCrown(fx.scene), x, y, life, (im, u) => {
    const up = u < 0.28 ? easeOut(u / 0.28) : 1 - 0.75 * easeIn((u - 0.28) / 0.72);
    im.setScale((w / 420) * (0.62 + 0.5 * easeOut(u)), (h / 230) * up).setAlpha((o.alpha ?? 1) * clamp01((1 - u) * 2.6));
  }, { ...o, depth: o.depth ?? y + 3 }).setOrigin(0.5, 0.9);
}

function ripple(fx: FightFx, x: number, y: number, r: number, life: number, o: LayerOpts = {}): void {
  solid(fx, T.texRipple(fx.scene), x, y, life, (im, u) => {
    const s = (r / 240) * (0.15 + 0.85 * easeOut(u));
    im.setScale(s, s * SQUASH).setAlpha((o.alpha ?? 1) * (1 - u ** 2.2));
  }, { ...o, depth: fx.depthGround + 1.5 });
}

// ------------------------------------------------------------------ Mahoraga: bánh xe, kính, phiến đất

interface WheelOpts {
  /** Lúc bánh xe khựng sang nấc kế (ms). */
  ticks: readonly number[];
  life: number;
  size: number;
  /** Trồi từ dưới đất lên. */
  rise?: number;
  out?: number;
}

/** Bánh xe lớn đứng sau lưng, bám theo thân. Mỗi nấc: lùi nhẹ lấy đà, giật đúng 45 độ, khựng cứng. */
function wheelBehind(fx: FightFx, b: ShikiBody, w: WheelOpts): void {
  const wheel = fx.scene.add.image(0, 0, T.texWheel(fx.scene));
  const shade = fx.scene.add.image(5, 7, T.texWheel(fx.scene)).setTintFill(NIGHT);
  const run = fx.scene.add.image(0, 0, T.texRunner(fx.scene)).setTint(0xffe9a8).setBlendMode('ADD');
  const c = fx.scene.add.container(b.x, b.y, [shade, wheel, run]);
  let clicked = 0;
  const { life, ticks, size, rise = 0, out = 0.2 } = w;
  fx.add([c], life, (u) => {
    if (!b.body.active) return void c.setAlpha(0);
    const t = u * life, show = clamp01(t / 150), end = clamp01((1 - u) / out);
    let angle = 0, last = -1e9;
    for (const tick of ticks) {
      const d = t - tick;
      if (d >= 0) { last = tick; angle += NOTCH * (d < 55 ? (d / 55) * 1.1 : 1 + 0.1 * Math.exp(-(d - 55) / 40) * Math.cos((d - 55) / 13)); }
      else if (d > -90) angle -= 0.09 * (1 + d / 90);
    }
    const since = t - last, jolt = since < 130 ? 1 - since / 130 : 0;
    const n = ticks.filter((k) => t >= k + 45).length;
    if (n > clicked) { clicked = n; notchHit(fx, c.x, c.y, size, n / ticks.length); }
    c.setPosition(b.body.x, b.body.y - b.h * 0.66 + rise * (1 - easeOut(clamp01(t / 380)))).setDepth(b.body.depth - 0.4);
    c.setScale((size / 640) * (1.18 - 0.18 * easeOut(show) + 0.07 * jolt + 0.12 * (1 - end))).setAlpha(show * end);
    wheel.setRotation(angle);
    shade.setRotation(angle).setAlpha(0.55);
    // Vân sáng chạy trọn một vòng vành sau mỗi nấc.
    run.setRotation(-2.8 + (since / 420) * Math.PI * 2).setAlpha(since < 520 ? 0.95 * (1 - since / 520) : 0);
  });
}

/** Tiếng khựng của một nấc: hai nhát kim loại, tia bắn ở đỉnh vành, vành ngà loang ngắn. */
function notchHit(fx: FightFx, x: number, y: number, size: number, power: number): void {
  sfx.build();
  quake(fx, SHAKE_PX.light, 120);
  const r = size * 0.43;
  for (let i = 0; i < 8; i += 2) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    sparks(fx, x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 190 + 120 * power, [IVORY, GOLD], { angle: a, spread: 0.7, life: 330, size: 0.7 });
  }
  sprite(fx, texWave(fx.scene), x, y, GOLD, 300, (im, u) => im.setScale((size / 512) * (0.86 + 0.42 * easeOut(u))).setAlpha(0.6 * (1 - u)), { depth: y });
}

/** Kính nứt đứng trong không khí: nứt tức thì, giữ `hold`, rồi vỡ rơi thành mảnh. */
function glass(fx: FightFx, x: number, y: number, size: number, kind: 0 | 1 | 2, hold: number, panes: number, o: LayerOpts = {}): void {
  const key = T.texGlass(fx.scene, kind), full = kind === 2 ? 1024 : 512, rot = kind === 2 ? 0 : rand(-0.5, 0.5), life = hold + 150;
  solid(fx, key, x, y, life, (im, u) => {
    const t = u * life, k = 0.72 + 0.28 * easeOut(clamp01(t / 55));
    im.setRotation(rot).setScale((size / full) * (k + 0.05 * clamp01((t - hold) / 150))).setAlpha((o.alpha ?? 1) * clamp01((life - t) / 150));
  }, { ...o, depth: o.depth ?? fx.depthTop + 2 });
  at(fx, (o.delay ?? 0) + hold, () => {
    for (let i = qty(fx, panes); i > 0; i--) {
      const a = Math.random() * Math.PI * 2, d = size * rand(0.08, 0.4);
      debris(fx, T.texPane(fx.scene, i), x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 230 + size * 0.3, { angle: a, spread: 0.4, gravity: 900, life: 620, size: Math.min(1, 0.32 + size / 900), depth: fx.depthTop + 3 });
    }
  });
}

/** Phiến đất trồi quanh tâm, ngả ra ngoài, rồi chìm xuống. */
function slabs(fx: FightFx, x: number, y: number, n: number, r: number, h: number, o: { delay?: number; life?: number; phase?: number; step?: number } = {}): void {
  const count = Math.max(3, qty(fx, n));
  for (let i = 0; i < count; i++) {
    const a = ((i + (o.phase ?? 0)) / count) * Math.PI * 2 + rand(-0.12, 0.12), cos = Math.cos(a), sin = Math.sin(a);
    const bx = x + cos * r, by = y + sin * r * SQUASH, k = rand(0.68, 1.12) * (sin > 0.3 ? 0.52 : 1), flip = cos < 0 ? -1 : 1;
    slab(fx, bx, by, h * k, cos * 0.62, flip, (o.delay ?? 0) + i * (o.step ?? 0), o.life ?? 1100, i);
  }
}

function slab(fx: FightFx, x: number, y: number, h: number, lean: number, flip: number, delay: number, life: number, i: number): void {
  solid(fx, T.texSlab(fx.scene, i), x, y, life, (im, u) => {
    const up = u < 0.1 ? easeOut(u / 0.1) * 1.08 : u < 0.62 ? 1.08 - 0.08 * clamp01((u - 0.1) / 0.06) : 1 - 0.85 * easeIn((u - 0.62) / 0.38);
    im.setScale((flip * h) / 200, Math.max(0.01, (h * up) / 214)).setRotation(lean * (0.4 + 0.6 * clamp01(u * 8))).setAlpha(clamp01((1 - u) * 5));
  }, { depth: y + 0.3, delay }).setOrigin(0.5, 0.97);
}

const clods = (fx: FightFx, x: number, y: number, n: number, speed: number, size = 0.7, delay = 0) =>
  debris(fx, T.texClod(fx.scene), x, y, n, speed, { angle: -Math.PI / 2, spread: 1.15, gravity: 1100, life: 800, size, delay });

/** Nắm đấm của Mahoraga trên tranh ở khung chạm. */
const fist = (b: ShikiBody): P => ({ x: b.body.x + b.facing * 112 * b.scale, y: b.body.y - 147 * b.scale });

function mahoragaPunch(fx: FightFx, a: ShikiAct): void {
  at(fx, 300, () => {
    if (!a.still()) return;
    const f = fist(a);
    stroke(fx, f.x - a.facing * a.h * 0.75, f.y + 4, f.x + a.facing * 10, f.y, a.h * 0.2, NIGHT, 260, { additive: false, alpha: 0.6, depth: a.body.depth - 0.1 });
    stroke(fx, f.x - a.facing * a.h * 0.6, f.y, f.x + a.facing * 14, f.y, a.h * 0.09, IVORY, 220, { additive: false });
    glass(fx, f.x + a.facing * a.h * 0.1, f.y, a.h * 0.62, a.n % 2 ? 1 : 0, 110, 6);
    clods(fx, a.aim().x, a.y, 4, 260, 0.45);
    quake(fx, SHAKE_PX.light);
  });
}

const PALE_FIST: FistLook = { art: 'fxart-mahoraga_fist', trail: 0xd9c08a, glow: GOLD };

/**
 * Đấm liên hoàn: mưa nắm đấm như Kael dạng rồng, bằng tay trắng quấn băng của Mahoraga. Mỗi nhịp một quyền lớn đúng lúc trúng,
 * ba quyền nhỏ nối đuôi lấp khoảng giữa hai nhịp. Cứ hai cú để lại một vết nứt treo giữa không trung, cú cuối làm cả mảng vỡ tung.
 */
function mahoragaFlurry(fx: FightFx, a: ShikiAct): void {
  const last = MAHORAGA_FLURRY[MAHORAGA_FLURRY.length - 1].at;
  MAHORAGA_FLURRY.forEach((hit, i) => at(fx, hit.at, () => {
    if (!a.still()) return;
    const f = fist(a), end = i === MAHORAGA_FLURRY.length - 1;
    const x = f.x + a.facing * a.h * (0.1 + 0.07 * (i % 3)), y = f.y + a.h * [0.02, 0.2, -0.13, 0.31, 0.09, -0.02, 0.24, 0.08][i % 8];
    const from = a.body.x + a.facing * a.h * 0.16, mid = a.body.y - a.h * 0.55;
    // Quyền lớn bật ra ngay trước nắm đấm thật.
    fistShot(fx, f.x - a.facing * a.h * 0.12, f.y, a.facing, a.h, { size: end ? 0.62 : 0.34 + 0.03 * (i % 3), reach: end ? 0.8 : 0.62, life: end ? 300 : 210, tilt: hit.hand === 'L' ? -0.08 : 0.1, look: PALE_FIST });
    if (!end) {
      const gap = MAHORAGA_FLURRY[i + 1].at - hit.at, small = fx.reduced ? 1 : 3;
      for (let j = 0; j < small; j++) {
        const lane = (((i * small + j) * 0.618) % 1) - 0.5;
        fistShot(fx, from, mid + lane * a.h * 0.62, a.facing, a.h, { size: rand(0.2, 0.28), reach: rand(0.78, 1.05), tilt: lane * 0.5, delay: ((j + 1) * gap) / (small + 1), life: 170, look: PALE_FIST });
      }
      sparks(fx, f.x, f.y, 3, a.h * 3.4, [IVORY, GOLD], { angle: a.facing > 0 ? -0.2 : Math.PI + 0.2, spread: 0.8, size: a.h / 210, gravity: a.h * 3, life: 360, additive: false });
      if (i % 2 === 0) glass(fx, x, y, a.h * 0.36, i % 4 ? 1 : 0, last - hit.at + 50, 2, { alpha: 0.8, depth: fx.depthTop - 6 });
      return;
    }
    glass(fx, f.x + a.facing * a.h * 0.12, f.y + a.h * 0.1, a.h * 0.98, 0, 90, 14);
    slabs(fx, a.aim().x, a.y, 5, a.h * 0.3, a.h * 0.24, { life: 800 });
    clods(fx, a.aim().x, a.y, 7, 380, 0.55);
    quake(fx, SHAKE_PX.medium);
  }));
}

function rushWindup(fx: FightFx, a: ShikiAct): void {
  veil(fx, NIGHT, 0.34, 640);
  decal(fx, T.texImprint(fx.scene), a.x, a.y + 2, a.h * 0.42, 300, 760, { grow: 0.3, alpha: 0.85 });
  smoke(fx, a.x - a.facing * a.h * 0.3, a.y, 5, a.h * 0.34, 0x57493c, { drift: -a.facing * a.h * 0.5, life: 640, depth: a.y - 0.6 });
  at(fx, 460, () => {
    if (!a.still()) return;
    const x = a.body.x + a.facing * a.h * 0.42, y = a.y - a.h * 0.46;
    glass(fx, x, y, a.h * 1.22, 1, 130, 13);
    slabs(fx, a.body.x + a.facing * a.h * 0.34, a.y, 7, a.h * 0.36, a.h * 0.4, { life: 950 });
    clods(fx, x, a.y, 9, 430, 0.7);
    quake(fx, SHAKE_PX.medium, 150);
  });
}

/** Lao Húc: thân xé ngang sân, đất bật thành hai hàng phiến theo sau gót. */
function rushTrail(fx: FightFx, b: ShikiBody, p: readonly P[]): void {
  const [from, to] = [p[0], p[1] ?? p[0]], len = Math.abs(to.x - from.x), dir = Math.sign(to.x - from.x) || b.facing;
  // Tàn ảnh dùng khung chạy của tấm gốc: khung húc có sẵn bụi vẽ sát mép ô, nhân lên sẽ lộ cạnh vuông.
  for (let i = 0, n = Math.max(2, qty(fx, 6)); i < n; i++) {
    const u = i / n;
    const im = fx.scene.add.image(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, 'shiki-mahoraga', 6)
      .setOrigin(b.body.originX, b.body.originY).setScale(b.scale).setFlipX(dir < 0).setTintFill(i % 2 ? 0x2b2636 : IVORY).setDepth(b.body.depth - 0.5 + u * 0.1);
    fx.add([im], 300, (k) => im.setAlpha(0.62 * (0.35 + 0.65 * u) * (1 - k)), i * 24);
  }
  for (const [dy, w, color, al] of [[0.5, 0.5, NIGHT, 0.75], [0.5, 0.4, NIGHT, 0.75], [0.62, 0.2, IVORY, 1], [0.62, 0.1, IVORY, 1], [0.36, 0.13, GOLD, 1]] as const) {
    stroke(fx, from.x - dir * b.h * 0.2, from.y - b.h * dy, to.x + dir * b.h * 0.1, to.y - b.h * dy, b.h * w, color, 380, { additive: false, alpha: al, depth: Math.max(from.y, to.y) - 0.8 });
  }
  const n = Math.max(2, qty(fx, Math.round(len / 46)));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.4) / n, x = from.x + (to.x - from.x) * u, y = from.y + (to.y - from.y) * u;
    for (const s of [-1, 1]) slab(fx, x + rand(-8, 8), y + s * b.h * 0.1, b.h * rand(0.16, 0.26) * (s > 0 ? 0.7 : 1), -dir * rand(0.3, 0.6), dir, u * 150, 780, i + (s > 0 ? 1 : 0));
  }
  clods(fx, from.x, from.y, 6, 330, 0.55);
}

function slamWindup(fx: FightFx, a: ShikiAct): void {
  const x = a.x + a.facing * 50;
  veil(fx, NIGHT, 0.5, 1050);
  at(fx, 230, () => {
    if (!a.still()) return;
    clods(fx, a.x, a.y, 6, 300, 0.5);
    // Bóng của cú rơi loang dần dưới đất.
    solid(fx, 'fx-shadow', x, a.y + 4, 340, (im, u) => im.setDisplaySize(a.h * (0.5 + 1.3 * u), a.h * (0.5 + 1.3 * u) * SQUASH).setAlpha(0.85 * u), { depth: fx.depthGround + 1 });
  });
}

/** Dậm Đất: mặt sân lún thành hình bánh xe, phiến đất dựng lên ba lớp từ trong ra ngoài. */
function slamHit(fx: FightFx, b: ShikiBody, x: number, y: number): void {
  const r = MAHORAGA_SKILLS.slam.radius;
  decal(fx, T.texImprint(fx.scene), x, y + 2, r * 1.12, 370, 1900, { grow: 0.06, fade: 0.3, from: 0.5 });
  groundWave(fx, x, y, r * 1.35, IVORY, 420, { depth: fx.depthGround + 2 });
  slabs(fx, x, y, 6, r * 0.42, b.h * 0.3, { life: 850 });
  slabs(fx, x, y, 9, r * 0.74, b.h * 0.48, { delay: 60, life: 1150, phase: 0.5 });
  slabs(fx, x, y, 11, r * 1.04, b.h * 0.3, { delay: 125, life: 1000 });
  clods(fx, x, y - 6, 18, 560, 0.55);
  smoke(fx, x, y - 6, 9, b.h * 0.5, 0x6a5a4a, { spread: r * 0.85, rise: b.h * 0.25, life: 1100, alpha: 0.5, delay: 60 });
  sprite(fx, texRays(fx.scene), x, y - b.h * 0.1, IVORY, 110, (im, u) => im.setScale((b.h / 512) * (1.1 + u), (b.h / 512) * 0.6 * (1.1 + u)).setAlpha(1 - u));
  sfx.crumble(true);
  quake(fx, SHAKE_PX.heavy, 150);
}

/** Phán Xét, nhịp gồng: sân tối sầm, bánh xe lớn hiện sau lưng, quay ba nấc nặng nề, đất vụn lơ lửng. */
function judgeWindup(fx: FightFx, b: ShikiBody): void {
  veil(fx, 0x040308, 0.8, 1500);
  wheelBehind(fx, b, { ticks: [170, 350, 530], life: 960, size: b.h * 1.72, out: 0.22 });
  decal(fx, T.texImprint(fx.scene), b.x, b.y + 2, b.h * 0.8, 370, 1500, { grow: 0.4, alpha: 0.9, spin: 0 });
  const key = T.texClod(fx.scene);
  for (let i = qty(fx, 14); i > 0; i--) {
    const x = b.x + rand(-1, 1) * b.h * 0.95, y = b.y + rand(-0.12, 0.16) * b.h, k = rand(0.25, 0.62), rise = b.h * rand(0.25, 0.75), spin = rand(-2, 2), delay = rand(0, 260), life = 730 - delay;
    solid(fx, key, x, y, life, (im, u) => im.setPosition(x, y - rise * easeOut(u)).setRotation(spin * u).setScale(k).setAlpha(clamp01(u * 6)), { depth: y, delay });
  }
}

/** Phán Xét, nhịp giáng: một khung đen kịt, cả khoảng không quanh mục tiêu nứt như kính rồi sập xuống. */
function judgeHit(fx: FightFx, b: ShikiBody, x: number, y: number): void {
  const cy = y - b.h * 0.42, dir = b.facing;
  veil(fx, 0x000000, 0.92, 210);
  glass(fx, x, cy, b.h * 2.7, 2, 300, 34);
  glass(fx, x, cy, b.h * 1.1, 0, 230, 8, { alpha: 0.9 });
  sprite(fx, texRays(fx.scene), x, cy, IVORY, 95, (im, u) => im.setScale((b.h / 512) * (1.9 + 0.9 * u)).setAlpha(1 - u), { depth: fx.depthTop + 4 });
  // Bánh xe nghiêng cạnh xuyên qua mục tiêu.
  const from = b.body.x + dir * b.h * 0.4;
  solid(fx, T.texWheel(fx.scene), from, cy, 420, (im, u) => {
    const e = easeOut(u), s = (b.h / 640) * (0.7 + 1.0 * e);
    im.setPosition(from + (x + dir * b.h * 0.85 - from) * e, cy).setScale(s * 0.34, s).setAlpha(clamp01((1 - u) * 1.8));
  }, { depth: y + 2 });
  decal(fx, T.texImprint(fx.scene), x, y + 2, b.h * 1.02, 370, 2000, { grow: 0.05, fade: 0.3, from: 0.5 });
  groundWave(fx, x, y, b.h * 1.5, IVORY, 460);
  slabs(fx, x, y, 6, b.h * 0.48, b.h * 0.34, { life: 1100 });
  slabs(fx, x, y, 11, b.h * 0.88, b.h * 0.52, { delay: 70, life: 1300, phase: 0.5 });
  clods(fx, x, y - 10, 20, 640, 0.6);
  smoke(fx, x, y, 9, b.h * 0.55, 0x453a34, { spread: b.h * 0.9, rise: b.h * 0.3, life: 1300, alpha: 0.55, delay: 120 });
  sfx.boom();
  sfx.crumble(true);
  quake(fx, SHAKE_PX.heavy, 150);
  at(fx, 300, () => { sfx.crumble(false); quake(fx, SHAKE_PX.medium, 150); });
}

/** Thích Nghi: bánh xe hiện sau lưng, lấy đà rồi khựng đúng một nấc, vân sáng chạy hết vành. */
export function adapt(fx: FightFx, b: ShikiBody): void {
  wheelBehind(fx, b, { ticks: [240], life: 1080, size: b.h * 1.42 });
  decal(fx, T.texImprint(fx.scene), b.x, b.y + 2, b.h * 0.55, 370, 1000, { delay: 270, grow: 0.06, alpha: 0.7 });
}

// ------------------------------------------------------------------ Ngọc Khuyển

/** Một bộ vuốt: nền tương phản phía dưới, vuốt đặc phía trên, cào xuống rồi tan. */
function claw(fx: FightFx, x: number, y: number, size: number, rot: number, white: boolean, delay = 0): void {
  const key = T.texClaw(fx.scene), s = size / 470;
  for (const [tint, k, a] of white ? ([[0x160d2a, 1.13, 0.85], [0xfffaf0, 1, 1]] as const) : ([[0xa584ff, 1.12, 0.95], [0x08050f, 1, 1]] as const)) {
    sprite(fx, key, x, y, tint, 300, (im, u) => {
      const e = easeOut(clamp01(u / 0.3));
      im.setRotation(rot).setPosition(x - Math.sin(rot) * size * 0.3 * (e - 1), y + Math.cos(rot) * size * 0.3 * (e - 1));
      im.setScale(s * k * (white ? 1 : -1), s * k * (0.25 + 0.75 * e)).setAlpha(a * clamp01((1 - u) * 1.9));
    }, { additive: false, depth: fx.depthTop + (white ? 2 : 1), delay }).setTintFill(tint);
  }
}

const clawPair = (fx: FightFx, x: number, y: number, size: number, f: number) => {
  claw(fx, x, y, size, 0.62 * f, false);
  claw(fx, x, y, size, -0.62 * f, true, 55);
};

/** Hàm bóng khép lại quanh mục tiêu đúng lúc cắn. `lead`: thời gian há hàm trước khi khép. */
function jaws(fx: FightFx, x: number, y: number, size: number, f: number, lead: number): void {
  const s = size / 512, life = lead + 260;
  for (const up of [1, -1]) {
    solid(fx, T.texJaw(fx.scene), x, y, life, (im, u) => {
      const t = u * life, open = t < lead ? (t < lead - 60 ? easeOut(clamp01(t / (lead - 60))) : 1 - easeIn((t - lead + 60) / 60)) : 0;
      const bite = t > lead ? 0.06 * Math.exp(-(t - lead) / 50) * Math.sin((t - lead) / 9) : 0;
      im.setRotation(-f * up * (0.62 * open + bite)).setScale(f * s * 0.68, s * up * (up > 0 ? 1.06 : 0.8)).setAlpha(clamp01(t / 50) * clamp01((life - t) / 170));
      im.setPosition(x - f * size * 0.33, y + up * size * (0.025 - 0.12 * open) - size * 0.02);
    }, { depth: fx.depthTop + (up > 0 ? 2 : 1) }).setOrigin(0.05, 0.64);
  }
}

function dogsAct(fx: FightFx, a: ShikiAct): void {
  if (a.kind === 'shikiSpecial') return pool(fx, a.x, a.y, a.h * 0.8, a.h * 0.7, 760, false);
  const size = a.h * 1.3;
  if (a.n % 2) {
    const p = a.aim();
    at(fx, 110, () => { if (a.still()) jaws(fx, p.x, p.y - a.h * 0.72, size * 1.12, a.facing, 150); });
  }
  at(fx, 260, () => {
    if (!a.still()) return;
    const p = a.aim(), y = p.y - a.h * 0.72;
    if (a.n % 2 === 0) clawPair(fx, p.x, y, size, a.facing);
    smoke(fx, p.x, p.y - a.h * 0.5, 2, a.h * 0.5, 0x120a24, { life: 420 });
  });
}

/** Tru gọi bóng: bóng sói khổng lồ dựng sau lưng, tiếng tru là các vành đen trắng nối nhau. */
function howl(fx: FightFx, b: ShikiBody, x: number, y: number): void {
  const g = fx.scene.add.image(x, y, b.body.texture.key, 6).setOrigin(b.body.originX, b.body.originY).setFlipX(b.body.flipX).setTintFill(0x0a0618).setDepth(b.body.depth - 0.5);
  const rim = fx.scene.add.image(x, y, b.body.texture.key, 6).setOrigin(b.body.originX, b.body.originY).setFlipX(b.body.flipX).setTintFill(0x7f5cf0).setDepth(b.body.depth - 0.6);
  fx.add([rim, g], 900, (u) => {
    const s = b.scale * (1.5 + 0.75 * easeOut(clamp01(u * 2.4))), a = envelope(u, 0.12, 0.45);
    g.setScale(s, s * clamp01(0.3 + u * 6)).setAlpha(0.86 * a);
    rim.setScale(s * 1.035, s * 1.03 * clamp01(0.3 + u * 6)).setAlpha(0.75 * a);
  });
  const mx = x + b.facing * b.h * 0.28, my = y - b.h * 1.05;
  for (let i = 0; i < 4; i++) sprite(fx, texWave(fx.scene), mx, my, i % 2 ? 0x0b0716 : 0xfffaf0, 520, (im, u) => {
    im.setScale((b.h / 512) * (0.3 + 2.3 * easeOut(u))).setAlpha(0.95 * (1 - u) ** 1.2);
  }, { additive: false, delay: i * 85, depth: fx.depthTop + (i % 2) });
  smoke(fx, x, y, 5, b.h * 0.7, 0x1a1036, { spread: b.h, rise: b.h * 0.5, life: 900 });
}

// ------------------------------------------------------------------ Cóc

/** Lưỡi dài thật: thịt hồng viền sẫm, phóng thẳng, dính, giật căng rồi cuộn về miệng. */
function tongue(fx: FightFx, b: ShikiBody, to: P, out: number, stick: number, back: number, pull = 0): void {
  const g = fx.scene.add.graphics().setDepth(fx.depthTop - 2), life = out + stick + back, f = b.facing, N = 22;
  fx.add([g], life, (u) => {
    const t = u * life, ext = t < out ? easeOut(t / out) : t < out + stick ? 1 : 1 - easeIn((t - out - stick) / back);
    const m = { x: b.body.x + f * 50 * b.scale, y: b.body.y - 98 * b.scale };
    // Dính rồi thì đầu lưỡi giật theo mục tiêu đang bị kéo về.
    const tug = pull * easeOut(clamp01((t - out) / 80));
    const dx = (to.x - Math.sign(to.x - m.x) * tug - m.x) * ext, dy = (to.y - m.y) * ext;
    const slack = t < out ? 0.05 : t < out + stick ? 0.07 * Math.exp(-(t - out) / 45) * Math.cos((t - out) / 12) : 0.16 * (1 - ext);
    const len = Math.hypot(dx, dy), pts: P[] = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      pts.push({ x: m.x + dx * k, y: m.y + dy * k + Math.sin(k * Math.PI * (t < out ? 3 : 2)) * len * slack });
    }
    g.clear();
    const fat = b.h * 0.13;
    for (const [grow, color, oy] of [[fat * 0.6, 0x3d0a1c, 0], [0, 0xd9486e, 0], [-fat * 0.52, 0xffa9b9, -fat * 0.16]] as const) {
      g.fillStyle(color, 1);
      // chuỗi đốt tròn sát nhau: thon ở giữa, phình ở đầu lưỡi
      const step = Math.max(1, Math.ceil(len / 3 / N));
      for (let i = 0; i < N; i++) for (let q = 0; q < step; q++) {
        const k = (i + q / step) / N, a = pts[i], c = pts[i + 1], v = q / step;
        const w = fat * (0.95 - 0.5 * Math.sin(k * Math.PI)) + (k > 0.9 ? fat * 0.55 * Math.sin(((k - 0.9) / 0.1) * Math.PI * 0.6) : 0) + grow;
        if (w > 0.4) g.fillCircle(a.x + (c.x - a.x) * v, a.y + (c.y - a.y) * v + oy, w / 2 + 0.6);
      }
    }
  });
  const hx = to.x - Math.sign(to.x - b.x) * pull;
  at(fx, out + (pull ? 50 : 0), () => {
    drops(fx, hx, to.y, 7, 260, { spread: 2.4, size: 0.42, life: 420 });
    sprite(fx, texWave(fx.scene), hx, to.y, 0xd9486e, 220, (im, u) => im.setScale((b.h / 512) * (0.4 + 0.8 * easeOut(u)), (b.h / 512) * (0.5 + 1.1 * easeOut(u))).setAlpha(1 - u), { additive: false });
  });
}

/** Sóng bóng của Cóc: vòng nước trên đất và hai lớp vương miện trước sau. */
function toadWave(fx: FightFx, b: ShikiBody, x: number, y: number): void {
  const r = MEGUMI_TUNING.toadPull.waveRadius;
  for (let i = 0; i < 3; i++) ripple(fx, x, y + 2, r * (1.1 - i * 0.2), 620, { delay: i * 95 });
  crown(fx, x, y - 6, r * 1.75, b.h * 1.25, 560, { depth: b.body.depth - 0.3 });
  crown(fx, x, y + r * 0.2, r * 1.45, b.h * 0.5, 500, { depth: y + r * 0.2, alpha: 0.92 });
  drops(fx, x, y - 10, 18, 430, { spread: 1.3 });
  quake(fx, SHAKE_PX.light);
}

// ------------------------------------------------------------------ Nue

/** Sét tím vẽ đè ba lớp: quầng chàm sẫm, thân tím, ruột trắng. Đổi đường vài lần rồi tắt. */
function volt(fx: FightFx, a: P, b: P, width: number, life: number, o: { delay?: number; forks?: number } = {}): void {
  const g = fx.scene.add.graphics().setDepth(fx.depthTop + 3), len = Math.hypot(b.x - a.x, b.y - a.y);
  const jag = (p: P, q: P, amp: number): P[] => {
    let pts = [p, q];
    for (let r = amp; r > 5; r *= 0.5) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const s = pts[i - 1], e = pts[i], d = Math.hypot(e.x - s.x, e.y - s.y) || 1, off = (Math.random() - 0.5) * 2 * r;
        next.push({ x: (s.x + e.x) / 2 - ((e.y - s.y) / d) * off, y: (s.y + e.y) / 2 + ((e.x - s.x) / d) * off }, e);
      }
      pts = next;
    }
    return pts;
  };
  let seed = -1, lines: { pts: P[]; w: number }[] = [];
  fx.add([g], life, (u) => {
    const k = Math.floor(u * (fx.reduced ? 1 : 4));
    if (k !== seed) {
      seed = k;
      const main = jag(a, b, len * 0.1 + 6);
      lines = [{ pts: main, w: 1 }];
      for (let i = 0; i < (fx.reduced ? 0 : (o.forks ?? 2)); i++) {
        const p = pick(main), ang = Math.atan2(b.y - a.y, b.x - a.x) + rand(-1, 1), l = len * rand(0.12, 0.3);
        lines.push({ pts: jag(p, { x: p.x + Math.cos(ang) * l, y: p.y + Math.sin(ang) * l }, l * 0.18), w: 0.45 });
      }
    }
    g.clear();
    for (const [lw, color, al] of [[3.6, 0x2a1270, 0.55], [1.9, 0x8a4dff, 1], [0.7, 0xf6eeff, 1]] as const) for (const { pts, w } of lines) {
      g.lineStyle(width * lw * w * (1 - 0.6 * u), color, al * clamp01((1 - u) * 2.4)).beginPath().moveTo(pts[0].x, pts[0].y);
      for (const p of pts) g.lineTo(p.x, p.y);
      g.strokePath();
    }
  }, o.delay ?? 0);
}

/** Lông rơi chao qua chao lại rồi chạm đất. */
function feathers(fx: FightFx, x: number, y: number, n: number, spread: number, ground: number, size: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * spread, sy = y + rand(-0.3, 0.3) * spread, ph = rand(0, 6), amp = rand(14, 30), k = size * rand(0.7, 1.15);
    solid(fx, T.texFeather(fx.scene), sx, sy, rand(1000, 1500), (im, u) => {
      const sway = Math.sin(ph + u * 9);
      im.setPosition(sx + sway * amp, sy + (ground - sy) * Math.min(1, u * 1.15)).setRotation(1.2 + sway * 0.75).setScale((k / 192) * (0.55 + 0.45 * Math.abs(Math.cos(ph + u * 6))), k / 192).setAlpha(clamp01(u * 12) * clamp01((1 - u) * 3.5));
    }, { delay: delay + rand(0, 160), depth: ground + 2 });
  }
}

const wings = (b: ShikiBody): [P, P] => [
  { x: b.body.x - b.facing * 92 * b.scale, y: b.body.y - 205 * b.scale },
  { x: b.body.x + b.facing * 60 * b.scale, y: b.body.y - 215 * b.scale },
];

function nueAct(fx: FightFx, a: ShikiAct): void {
  const big = a.kind === 'shikiSpecial', ms = big ? 380 : 330;
  for (let t = ms - (big ? 260 : 130); t < ms; t += 65) at(fx, t, () => {
    if (!a.still()) return;
    for (const w of wings(a)) volt(fx, w, { x: w.x + rand(-1, 1) * a.h * 0.42, y: w.y + rand(-0.1, 0.6) * a.h * 0.5 }, a.h * 0.022, 90, { forks: 0 });
  });
  feathers(fx, a.body.x, a.body.y - a.h * 0.5, big ? 5 : 2, a.h * 0.5, a.y, a.h * 0.34, 120);
  if (big) veil(fx, 0x0c0630, 0.5, 760);
}

/** Sét lan: hai nhánh từ hai đầu cánh chụm vào mục tiêu đầu, rồi nhảy tiếp. Lao sét thêm một cột từ trời cho mỗi mục tiêu. */
function chain(fx: FightFx, b: ShikiBody, p: readonly P[], big: boolean): void {
  const w = b.h * (big ? 0.056 : 0.034);
  if (!p[1]) return;
  for (const tip of wings(b)) volt(fx, tip, p[1], w, big ? 300 : 220);
  for (let i = 1; i < p.length; i++) {
    const q = p[i], delay = (i - 1) * 35, gy = q.y + 60;
    if (i > 1) volt(fx, p[i - 1], q, w * 0.8, 220, { delay });
    if (big) {
      volt(fx, { x: q.x + rand(-40, 40), y: q.y - b.h * 3.6 }, { x: q.x, y: gy }, w * 1.5, 330, { delay, forks: 4 });
      feathers(fx, q.x, q.y - b.h * 1.1, 4, b.h * 0.7, gy, b.h * 0.42, delay);
    }
    const r = b.h * (big ? 0.62 : 0.36);
    at(fx, delay, () => {
      sprite(fx, texRays(fx.scene), q.x, q.y, 0x6a35e0, 190, (im, u) => im.setRotation(i).setScale((r / 230) * (0.8 + 0.7 * easeOut(u))).setAlpha(1 - u), { additive: false });
      sprite(fx, texRays(fx.scene), q.x, q.y, 0xf6eeff, 90, (im, u) => im.setRotation(i + 0.4).setScale((r / 256) * (0.7 + 0.5 * u)).setAlpha(1 - u), { depth: fx.depthTop + 4 });
      sprite(fx, texWave(fx.scene), q.x, gy, 0x4b22b8, 340, (im, u) => im.setScale((r / 240) * (0.4 + easeOut(u)), (r / 240) * SQUASH * (0.4 + easeOut(u))).setAlpha(1 - u), { additive: false, depth: fx.depthGround + 2 });
      sparks(fx, q.x, q.y, big ? 8 : 4, 300, [VIOLET, 0xd9c6ff], { life: 320, size: 0.7 });
    });
  }
  if (big) quake(fx, SHAKE_PX.medium);
}

// ------------------------------------------------------------------ Mãn Tượng

/** Đánh thường: khối nước tụ trên đầu mục tiêu rồi đổ ầm xuống đúng nhịp trúng. */
function waterDrop(fx: FightFx, a: ShikiAct): void {
  const p = a.aim(), tall = a.h * 0.92;
  at(fx, 190, () => {
    if (!a.still()) return;
    solid(fx, T.texMass(fx.scene), p.x, p.y, 290, (im, u) => {
      const form = easeOut(clamp01(u / 0.4)), fall = easeIn(clamp01((u - 0.3) / 0.7));
      im.setPosition(p.x, p.y - a.h * 0.8 * (1 - fall)).setScale((tall / 512) * form * (1.12 - 0.18 * fall), (tall / 512) * form * (0.78 + 0.34 * fall)).setAlpha(form);
    }, { depth: p.y + 2 }).setOrigin(0.5, 0.96);
  });
}

function stomp(fx: FightFx, b: ShikiBody, x: number, y: number): void {
  const r = MEGUMI_TUNING.elephant.slamRadius;
  sunk(fx, x, y, r * 0.8, 1300);
  for (let i = 0; i < 3; i++) ripple(fx, x, y + 2, r * (1.12 - i * 0.24), 640, { delay: i * 80 });
  crown(fx, x, y - 8, r * 1.7, b.h * 0.95, 620, { depth: y - 0.5 });
  crown(fx, x, y + r * 0.22, r * 1.35, b.h * 0.34, 520, { depth: y + r * 0.22, alpha: 0.94 });
  drops(fx, x, y - 12, 20, 520, { size: 0.62, life: 720 });
  quake(fx, SHAKE_PX.medium);
}

/** Đất lún: hố sẫm và vết nứt đen quanh mép. */
function sunk(fx: FightFx, x: number, y: number, r: number, life: number): void {
  solid(fx, 'fx-shadow', x, y + 3, life, (im, u) => im.setDisplaySize(r * 2.2, r * 2.2 * SQUASH).setAlpha(0.8 * clamp01(u * 20) * clamp01((1 - u) * 2.5)), { depth: fx.depthGround + 1 });
  slabs(fx, x, y, 7, r, r * 0.3, { life: life * 0.8 });
}

/** Phun nước: con sóng cao bằng thân voi cuộn dọc đường phun, đổ sập ở cuối tầm. */
function flood(fx: FightFx, b: ShikiBody, p: readonly P[]): void {
  const y = b.y, x0 = b.x + b.facing * b.h * 0.42, x1 = p[1]?.x ?? x0, f = b.facing, ms = 430, tall = b.h * 1.08, key = T.texSurge(fx.scene);
  const run = (k: number, delay: number, back: number, dy: number) => solid(fx, key, x0, y, ms + 170, (im, u) => {
    const t = u * (ms + 170), e = clamp01(t / ms), crash = clamp01((t - ms) / 170);
    const grow = 0.45 + 0.55 * easeOut(clamp01(e * 2.4));
    im.setPosition(x0 + (x1 - x0 - f * back) * (0.25 * e + 0.75 * e ** 1.3), y + dy).setRotation(f * 0.2 * crash);
    im.setScale(f * (tall / 512) * k * (0.8 + 0.35 * e), (tall / 512) * k * grow * (1 - 0.65 * easeIn(crash))).setAlpha(clamp01(u * 14) * (1 - crash ** 2));
  }, { delay, depth: y + dy + 1 }).setOrigin(0.62, 0.96);
  run(0.8, 60, b.h * 0.55, -14);
  run(1, 0, 0, 8);
  const n = qty(fx, 7);
  for (let i = 0; i < n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u;
    ripple(fx, x, y + 6, b.h * 0.42, 620, { delay: u * ms, alpha: 0.85 });
    at(fx, u * ms, () => drops(fx, x, y - b.h * 0.3, 3, 330, { angle: -Math.PI / 2 + f * 0.6, spread: 0.7, size: 0.5 }));
  }
  at(fx, ms, () => {
    crown(fx, x1, y + 6, b.h * 1.35, b.h * 0.8, 560);
    ripple(fx, x1, y + 6, b.h * 0.85, 640);
    drops(fx, x1, y - 10, 14, 480, { size: 0.6, life: 700 });
    quake(fx, SHAKE_PX.medium);
  });
}

// ------------------------------------------------------------------ Viên Lộc

function petals(fx: FightFx, x: number, y: number, n: number, radius: number, rise: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rand(0, 6.28), r = radius * rand(0.55, 1), ph = rand(0, 6), k = rand(0.35, 0.7), turn = rand(0.8, 1.6);
    solid(fx, T.texPetal(fx.scene), x, y, rand(1100, 1600), (im, u) => {
      const b = a + turn * u;
      im.setPosition(x + Math.cos(b) * r * (1 - 0.35 * u), y + Math.sin(b) * r * SQUASH - rise * easeOut(u) * 0.9).setRotation(ph + u * 4).setScale(k, k * (0.35 + 0.65 * Math.abs(Math.sin(ph + u * 7)))).setAlpha(envelope(u, 0.15, 0.4));
    }, { delay: delay + rand(0, 260), depth: y + (Math.sin(a) > 0 ? 2 : -2) });
  }
}

/** Hồi phục: vòng hoa nở chậm dưới chân, cặp gạc sáng dịu mọc sau lưng, cánh hoa xoay lên. Không chớp, không rung. */
function heal(fx: FightFx, b: ShikiBody, x: number, y: number, wide: boolean): void {
  const r = b.h * (wide ? 1.35 : 0.62), h = b.h * (wide ? 1.25 : 0.82);
  decal(fx, T.texGarland(fx.scene), x, y + 2, r, 300, wide ? 1700 : 1350, { grow: 0.42, fade: 0.4, spin: 0.7, from: 0.35 });
  if (wide) decal(fx, T.texGarland(fx.scene), x, y + 2, r * 0.56, 300, 1500, { delay: 130, grow: 0.42, fade: 0.4, spin: -0.9, from: 0.35 });
  const base = y - b.h * (wide ? 0.72 : 0.5);
  for (const add of [false, true]) sprite(fx, T.texAntler(fx.scene), x, base, 0xffffff, wide ? 1400 : 1150, (im, u) => {
    const e = easeOut(clamp01(u / 0.4));
    im.setScale((h / 448) * (0.55 + 0.45 * e) * (add ? 1.03 : 1), (h / 448) * (0.4 + 0.6 * e)).setAlpha(envelope(u, 0.25, 0.5) * (add ? 0.35 : 0.9));
  }, { additive: add, depth: Math.min(y, b.body.depth) - 0.6 }).setOrigin(0.5, 0.96);
  petals(fx, x, y, wide ? 20 : 9, r * 0.95, b.h * (wide ? 1.2 : 0.95), 80);
  motes(fx, x, y, wide ? 10 : 5, r * 0.8, b.h, [0xbfffdc, 0xffeeb0], { life: 1300 });
}

// ------------------------------------------------------------------ các lúc bộ vẽ gọi vào

/** Thức thần hiện ra: đứng lên từ vũng bóng của Megumi, rồi nét riêng của nó bung ra. */
export function appear(fx: FightFx, b: ShikiBody): void {
  const { x, y, h } = b, wide = Math.min(h, 170);
  warm(fx.scene, b.id);
  shroud(fx, b.body, 420, false);
  pool(fx, x, y, wide * 0.75, h * 0.9, 860, false);
  switch (b.id) {
    case 'divineDogs':
      at(fx, 200, () => clawPair(fx, x + b.facing * h * 0.5, y - h * 0.5, h * 1.15, b.facing));
      break;
    case 'toad':
      at(fx, 150, () => { ripple(fx, x, y + 2, h * 1.2, 640); crown(fx, x, y + h * 0.2, h * 1.5, h * 0.5, 480); drops(fx, x, y - 6, 9, 330); });
      break;
    case 'nue':
      volt(fx, { x: x - 30, y: y - h * 4.5 }, { x, y }, h * 0.05, 300, { delay: 60, forks: 4 });
      feathers(fx, x, y - h * 1.3, 8, h * 0.8, y, h * 0.4, 80);
      break;
    case 'maxElephant':
      at(fx, 130, () => { sunk(fx, x, y, h * 0.62, 1100); crown(fx, x, y - 6, h * 1.9, h * 1.05, 640, { depth: b.body.depth - 0.3 }); ripple(fx, x, y + 2, h * 0.95, 700); drops(fx, x, y - 8, 16, 470, { size: 0.6 }); quake(fx, SHAKE_PX.medium); });
      break;
    case 'roundDeer':
      at(fx, 90, () => heal(fx, b, x, y, false));
      break;
    case 'mahoraga':
      veil(fx, NIGHT, 0.62, 1250);
      wheelBehind(fx, b, { ticks: [430], life: 1250, size: h * 1.6, rise: h * 0.75 });
      decal(fx, T.texImprint(fx.scene), x, y + 2, h * 0.95, 370, 1700, { delay: 90, grow: 0.08, from: 0.5 });
      slabs(fx, x, y, 11, h * 0.72, h * 0.46, { delay: 90, life: 1250 });
      clods(fx, x, y, 12, 460, 0.8, 90);
      at(fx, 90, () => { sfx.crumble(true); quake(fx, SHAKE_PX.heavy, 150); });
      break;
  }
}

/** Thu về bóng: vũng bóng nuốt trọn thân, êm và gọn. */
export function recall(fx: FightFx, b: ShikiBody): void {
  shroud(fx, b.body, 320, true);
  pool(fx, b.x, b.y, Math.min(b.h, 170) * 0.8, b.h, 560, true);
}

/** Gục: tan thành vũng bóng (`ms`) và để lại một dấu riêng. */
export function fall(fx: FightFx, b: ShikiBody, ms: number): void {
  const { x, y, h } = b;
  shroud(fx, b.body, ms, true);
  pool(fx, x, y, Math.min(h, 170) * 0.95, h * 0.8, ms + 520, true);
  smoke(fx, x, y - h * 0.3, 5, h * 0.6, 0x120a24, { rise: h * 0.7, life: 900, delay: 160 });
  if (b.id === 'nue') feathers(fx, b.body.x, b.body.y - h * 0.4, 10, h * 0.6, y, h * 0.4);
  else if (b.id === 'roundDeer') petals(fx, x, y, 14, h * 0.7, h * 1.1);
  else if (b.id === 'toad' || b.id === 'maxElephant') { ripple(fx, x, y + 2, h * 0.9, 700, { delay: 180 }); drops(fx, x, y - h * 0.3, 10, 260, { delay: 120 }); }
  else if (b.id === 'mahoraga') brokenWheel(fx, b);
}

/** Mahoraga gục: bánh xe rời khỏi lưng, đổ xuống đất và vỡ. */
function brokenWheel(fx: FightFx, b: ShikiBody): void {
  const size = b.h * 1.15, cy = b.y - b.h * 0.72, drop = 460, floor = b.y - size * 0.2;
  veil(fx, NIGHT, 0.5, 1200);
  solid(fx, T.texWheel(fx.scene), b.x, cy, drop, (im, u) => {
    const e = easeIn(clamp01((u - 0.3) / 0.7));
    im.setPosition(b.x + b.facing * b.h * 0.25 * e, cy + (floor - cy) * e).setRotation(b.facing * 0.9 * e).setScale((size / 640) * (1 - 0.1 * e), (size / 640) * (1 - 0.5 * e)).setAlpha(clamp01(u * 7));
  }, { depth: b.body.depth - 0.4 });
  at(fx, drop, () => {
    const x = b.x + b.facing * b.h * 0.25;
    sfx.crumble(true);
    quake(fx, SHAKE_PX.medium);
    glass(fx, x, floor, size * 0.95, 0, 60, 16);
    clods(fx, x, b.y, 8, 340, 0.6);
    sparks(fx, x, floor, 12, 380, [GOLD, IVORY], { angle: -Math.PI / 2, spread: 1.4 });
  });
}

/** Thức thần bắt đầu một động tác: nhịp lấy đà, và cú chạm của các đòn không có sự kiện riêng. */
export function act(fx: FightFx, a: ShikiAct): void {
  switch (a.kind) {
    case 'shikiPunch': return mahoragaPunch(fx, a);
    case 'shikiFlurry': return mahoragaFlurry(fx, a);
    case 'mahoRush': return rushWindup(fx, a);
    case 'mahoSlam': return slamWindup(fx, a);
    case 'shikiAttack':
    case 'shikiSpecial':
      if (a.id === 'divineDogs') return dogsAct(fx, a);
      if (a.id === 'nue') return nueAct(fx, a);
      if (a.kind === 'shikiAttack' && a.id === 'maxElephant') return waterDrop(fx, a);
      if (a.kind === 'shikiAttack' && a.id === 'toad') at(fx, 300, () => {
        if (!a.still()) return;
        const p = a.aim();
        tongue(fx, a, { x: p.x, y: p.y - a.h * 0.7 }, 60, 60, 170);
      });
  }
}

/** Sự kiện `shikiFx` của mô phỏng: đúng khoảnh khắc trúng. `special`: thức thần đang ở chiêu riêng. */
export function strike(fx: FightFx, b: ShikiBody, kind: ShikiFxKind, p: readonly P[], special: boolean): void {
  if (!p.length) return;
  const { x, y } = p[0];
  switch (kind) {
    case 'howl': return howl(fx, b, x, y);
    case 'tongue': {
      const gap = p[1] ? Math.abs(p[1].x - b.x) : 0;
      return p[1] && tongue(fx, b, p[1], 35, 120, 220, gap - Math.min(gap, Math.max(70, gap - MEGUMI_TUNING.toadPull.distance)));
    }
    case 'wave': return toadWave(fx, b, x, y);
    case 'chain': return chain(fx, b, p, special);
    case 'stomp': return stomp(fx, b, x, y);
    case 'water': return flood(fx, b, p);
    case 'heal': return heal(fx, b, x, y, special);
    case 'rush': return rushTrail(fx, b, p);
    case 'slam': return slamHit(fx, b, x, y);
    case 'charge': return judgeWindup(fx, b);
    case 'judgement': return judgeHit(fx, b, x, y);
  }
}
