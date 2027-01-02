/**
 * Khối hiệu ứng riêng của Kael (Thái Cổ Long Quyền), dùng chung cho đấu trường và sân nhìn từ xa.
 * Nét nhận ra: vòng khí nén hình nón ở đầu nắm đấm, đầu rồng ngoạm, vảy sừng văng, đất trồi phiến, lửa vẽ tay.
 * Mọi cỡ tính theo `h` (chiều cao Kael). Lớp hoà thường làm thân hình, hoà cộng chỉ nhấn trong chớp mắt.
 */
import Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { frameMeta, hasFrame, shoulderOf } from '../../../heroes/kaelArt';
import type { Hand } from '../../../heroes/combo';
import { at, clamp01, crack, easeIn, easeOut, envelope, qty, rand, smoke, sparks, sprite, type LayerOpts } from '../../vfx/kit';
import { DRAGON, FIRE_BURST, FIRE_RING, fireRing, texArmL, texArmR, texCone, texFire, texFist, texHorn, texRing, texScale, texSlab } from './art';
import type { HeroBody } from '../heroVfx';

export type Facing = 1 | -1;
export interface Pt { x: number; y: number }

export const EMBERS = [0xff8a2a, 0xe8481a, 0xffc45a, 0xb42412] as const;
const SOOT = 0x2a1512;

// ------------------------------------------------------------------ bám theo thân tướng

/** Điểm (fx, fy) của khung đang vẽ, tính ra toạ độ sân. */
function bodyPoint(body: HeroBody, frame: string, fx: number, fy: number): Pt {
  const m = frameMeta(frame);
  const lx = (fx - (m.anchorX ?? m.w / 2)) * body.scaleX, ly = (fy - (m.anchorY ?? m.h)) * body.scaleY;
  const c = Math.cos(body.rotation), s = Math.sin(body.rotation);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}
const frameOf = (body: HeroBody): string | null => {
  const f = body.texture.key.replace(/^kael-/, '');
  return hasFrame(f) ? f : null;
};
/** Nắm đấm và vai của khung đang vẽ; null khi Kael không trong tư thế đấm. */
export function armOf(body: HeroBody | undefined): { fist: Pt; shoulder: Pt } | null {
  const f = body?.active ? frameOf(body) : null;
  if (!body || !f) return null;
  const m = frameMeta(f);
  if (m.fistX === undefined || m.fistY === undefined) return null;
  const sh = shoulderOf(f);
  const fist = bodyPoint(body, f, m.fistX, m.fistY);
  return { fist, shoulder: sh ? bodyPoint(body, f, sh.x, sh.y) : { x: body.x, y: fist.y } };
}
/** Mắt rồng ở khung thu quyền; khung khác thì lấy chỗ đầu ước lượng. */
export function eyeOf(body: HeroBody | undefined, x: number, y: number, facing: Facing, h: number): Pt {
  const f = body?.active ? frameOf(body) : null;
  if (body && f === 'dragon_punch0') return bodyPoint(body, f, 121, 37);
  return { x: x + facing * h * 0.24, y: y - h * 0.72 };
}

// ------------------------------------------------------------------ nón khí nén

/** Vỏ nón khí ôm đầu nắm đấm, giật tới rồi rách. `rot` tính khi quay phải. */
export function cone(fx: FightFx, x: number, y: number, facing: Facing, size: number, o: LayerOpts & { rot?: number; life?: number; push?: number } = {}): void {
  const { rot = 0, life = 240, push = 0.35 } = o, s = size / 384;
  const dx = Math.cos(rot) * facing, dy = Math.sin(rot);
  const step = (k: number, a: number) => (im: Phaser.GameObjects.Image, u: number) => {
    const e = easeOut(u), q = (push * e - 0.02) * size;
    im.setPosition(x + dx * q, y + dy * q).setRotation(rot * facing);
    im.setScale(facing * s * k * (0.62 + 0.5 * e), s * k * (0.5 + 0.75 * e)).setAlpha(a * (1 - easeIn(u)) * (o.alpha ?? 1));
  };
  const key = texCone(fx.scene), d = o.depth ?? fx.depthTop + 2;
  sprite(fx, key, x, y, 0xffffff, life, step(1, 1), { ...o, additive: false, depth: d }).setOrigin(0.9, 0.5);
  sprite(fx, key, x, y, 0xffb060, Math.min(90, life * 0.4), step(1.03, 0.55), { ...o, additive: true, depth: d + 0.1 }).setOrigin(0.9, 0.5);
}

/** Chuỗi vòng nén bắn dọc hướng đấm, vòng sau to và chậm hơn: cái phễu của cú đấm nặng. */
export function rings(fx: FightFx, x: number, y: number, facing: Facing, size: number, n: number, reach: number, o: LayerOpts & { rot?: number; life?: number; gap?: number } = {}): void {
  const { rot = 0, life = 420, gap = 46 } = o, key = texRing(fx.scene);
  for (let i = 0; i < (fx.reduced ? 1 : n); i++) {
    const k = n > 1 ? i / (n - 1) : 0, sz = size * (0.55 + 0.75 * k), far = reach * (0.25 + 0.75 * k);
    sprite(fx, key, x, y, 0xffffff, life * (0.8 + 0.4 * k), (im, u) => {
      const e = easeOut(u);
      im.setPosition(x + Math.cos(rot) * facing * far * e, y + Math.sin(rot) * far * e).setRotation(rot * facing);
      im.setScale((facing * sz * (0.3 + 0.6 * e)) / 512, (sz * (0.25 + 0.85 * e)) / 512).setAlpha((o.alpha ?? 0.95) * (1 - u) ** 1.2);
    }, { ...o, additive: false, depth: (o.depth ?? fx.depthTop + 1) - i * 0.05, delay: (o.delay ?? 0) + i * gap });
  }
}

// ------------------------------------------------------------------ tay, móng

/** Vệt cánh tay từ vai tới nắm đấm: trái là ba vệt vuốt, phải là khối sao chổi. */
export function arm(fx: FightFx, from: Pt, to: Pt, hand: Hand, h: number, life = 150): void {
  const key = hand === 'L' ? texArmL(fx.scene) : texArmR(fx.scene);
  const d = Math.hypot(to.x - from.x, to.y - from.y), len = Math.max(d * 1.25, h * 0.5);
  const rot = Math.atan2(to.y - from.y, to.x - from.x);
  const flip = to.x < from.x ? -1 : 1, thick = (h * (hand === 'L' ? 0.36 : 0.3)) / 192;
  sprite(fx, key, to.x, to.y, 0xffffff, life, (im, u) => {
    im.setScale((len / 512) * (1 - 0.45 * easeIn(u)), flip * thick * (1 - 0.6 * u)).setAlpha(0.9 * (1 - easeIn(u)));
  }, { additive: false, depth: fx.depthTop - 10 }).setOrigin(0.97, 0.5).setRotation(rot);
}

/** Bóng nắm đấm phụ lao cạnh cú đấm thật: mưa quyền của Bách Liệt. */
export function phantomFist(fx: FightFx, x: number, y: number, facing: Facing, h: number, tilt: number, delay = 0): void {
  const s = (h * 0.27) / 160;
  sprite(fx, texFist(fx.scene), x, y, 0xffffff, 150, (im, u) => {
    const q = h * (-0.34 + 0.5 * easeOut(u));
    im.setPosition(x + facing * Math.cos(tilt) * q, y + Math.sin(tilt) * q).setScale(facing * s * (0.8 + 0.3 * u), s * (0.8 + 0.3 * u)).setAlpha(0.92 * clamp01(u * 6) * (1 - easeIn(u)));
  }, { additive: false, depth: fx.depthTop - 2, delay }).setOrigin(0.8, 0.5).setRotation(tilt * facing);
}

/** Tranh và màu của một nắm đấm bay. */
export interface FistLook {
  art: string;
  trail: number;
  glow: number;
  /** Vệt đuôi trên cỏ vẽ đặc bằng màu này. Để vệt phát sáng thì lửa đỏ cộng với cỏ xanh thành vàng đất. */
  onGrass?: number;
}
const DRAGON_FIST: FistLook = { art: 'fxart-dragon_fist', trail: 0xff6a20, glow: 0xff7a2a, onGrass: 0xff5a24 };

/**
 * Một nắm đấm quấn băng của mưa quyền dạng rồng: bật ra từ (x, y), phình to dần, khựng ở cuối tầm rồi nổ một chớp nhỏ.
 * `size`, `reach` tính theo h. Mahoraga dùng chung với tranh tay và màu riêng qua `look`.
 */
export function fistShot(fx: FightFx, x: number, y: number, facing: Facing, h: number, o: { tilt?: number; size?: number; reach?: number; delay?: number; life?: number; look?: FistLook } = {}): void {
  const { tilt = 0, size = 0.4, reach = 0.8, delay = 0, life = 190, look = DRAGON_FIST } = o, fly = 0.5;
  const art = fx.scene.textures.exists(look.art), key = art ? look.art : texFist(fx.scene), s = (h * size) / (art ? 152 : 160);
  const tip = { x: x + facing * Math.cos(tilt) * h * reach, y: y + Math.sin(tilt) * h * reach };
  const solid = fx.meadow ? look.onGrass : undefined;
  // Vệt đuôi lửa kéo sau nắm đấm, rồi tới nắm đấm đặc.
  for (const trail of [true, false]) sprite(fx, key, x, y, trail ? (solid ?? look.trail) : 0xffffff, life, (im, u) => {
    const go = easeOut(clamp01((u - (trail ? 0.1 : 0)) / fly)), k = s * (0.55 + 0.45 * go);
    im.setPosition(x + (tip.x - x) * go, y + (tip.y - y) * go).setScale(facing * k * (trail ? 1.9 : 1), k * (trail ? 0.8 : 1))
      .setAlpha((trail ? 0.5 : 1) * clamp01(u * 9) * clamp01((1 - u) * 3.2));
  }, { additive: trail && solid === undefined, depth: fx.depthTop - (trail ? 3 : 1), delay }).setOrigin(0.8, 0.5).setRotation(tilt * facing);
  pop(fx, tip.x, tip.y, h * size * 1.5, delay + life * fly * 0.8, look.glow);
}

// ------------------------------------------------------------------ mảnh văng, đất, lửa

/** Vảy rồng và sừng gãy văng theo hướng đấm. */
export function shards(fx: FightFx, x: number, y: number, facing: Facing, h: number, scalesN: number, hornsN = 0, o: { angle?: number; spread?: number; speed?: number; life?: number; delay?: number } = {}): void {
  const { angle = -0.35, spread = 0.75, speed = 3.4, life = 620 } = o, a = facing > 0 ? angle : Math.PI - angle;
  const base = { angle: a, spread, additive: false, tumble: true, life, delay: o.delay, depth: fx.depthTop + 1 };
  sparks(fx, x, y, scalesN, h * speed, [0xffffff, 0xffd0a0], { ...base, tex: texScale(fx.scene), size: (h * 0.115) / 72, gravity: h * 5 });
  if (hornsN) sparks(fx, x, y, hornsN, h * speed * 1.1, [0xffffff], { ...base, tex: texHorn(fx.scene), size: (h * 0.24) / 128, gravity: h * 6 });
}
/** Tàn than kéo vệt. */
export function cinders(fx: FightFx, x: number, y: number, facing: Facing, h: number, n: number, o: { angle?: number; spread?: number; speed?: number; delay?: number } = {}): void {
  const { angle = -0.2, spread = 0.8, speed = 4.2 } = o;
  sparks(fx, x, y, n, h * speed, EMBERS, { angle: facing > 0 ? angle : Math.PI - angle, spread, size: h / 190, gravity: h * 3.4, life: 420, additive: false, delay: o.delay });
}

/** Một phiến đá trồi nghiêng khỏi đất rồi lún xuống. */
export function slab(fx: FightFx, x: number, y: number, size: number, tilt: number, life: number, delay = 0): void {
  const i = Math.floor(Math.random() * 3), s = size / 192, flip = Math.random() < 0.5 ? -1 : 1;
  sprite(fx, texSlab(fx.scene, i), x, y, 0xffffff, life, (im, u) => {
    const up = u < 0.12 ? easeOut(u / 0.12) * 1.08 : 1.08 - 0.08 * clamp01((u - 0.12) / 0.1), sink = easeIn(clamp01((u - 0.6) / 0.4));
    im.setPosition(x, y + size * 0.24 * sink).setScale(flip * s, s * Math.max(0.02, up * (1 - 0.7 * sink))).setAlpha(clamp01((1 - u) * 4));
  }, { additive: false, depth: y + 1, delay }).setOrigin(0.5, 0.96).setRotation(tilt);
}
/** Hàng phiến đá trồi lần lượt từ x0 tới x1, ngả theo hướng quyền; nhỏ to xen kẽ hai bên đường đấm. `endY`: đường chếch thì đầu kia ở hàng này. */
export function trench(fx: FightFx, x0: number, x1: number, y: number, h: number, n: number, ms: number, o: { size?: number; life?: number; delay?: number; endY?: number } = {}): void {
  const dir = Math.sign(x1 - x0) || 1, count = qty(fx, n), slope = (o.endY ?? y) - y;
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count, back = i % 2 ? -1 : 1, sz = h * (o.size ?? 0.42) * (0.62 + 0.55 * k) * rand(0.75, 1.15);
    slab(fx, x0 + (x1 - x0) * k + rand(-0.08, 0.08) * h, y + slope * k + back * h * 0.13 + rand(0, 0.05) * h, sz, dir * rand(0.2, 0.55), (o.life ?? 900) * rand(0.85, 1.2), (o.delay ?? 0) + ms * k);
  }
}
/** Vành phiến đá trồi quanh chân, ngả ra ngoài. */
export function slabRing(fx: FightFx, x: number, y: number, radius: number, size: number, n: number, life: number, delay = 0): void {
  for (let i = 0; i < qty(fx, n); i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), cx = Math.cos(a), sy = Math.sin(a);
    slab(fx, x + cx * radius, y + sy * radius * 0.4, size * rand(0.7, 1.15) * (0.85 + 0.25 * sy), cx * 0.5, life * rand(0.85, 1.15), delay + rand(0, 60));
  }
}

/** Lửa tàn thì ngả đỏ sẫm dần. Chỉ làm mờ thì lửa vàng trên nền sân thành màu nhợt. */
const dying = (u: number): number => {
  const k = clamp01((u - 0.45) / 0.5);
  return (255 << 16) | (Math.round(255 - 165 * k) << 8) | Math.round(255 - 215 * k);
};

/** Bụi lửa phụt lên từ đất, cao `height`. Hai lớp lật ngược nhau, nhấp nhô lệch nhịp cho ngọn lửa động đậy. `single`: chỉ một lớp. */
export function blaze(fx: FightFx, x: number, y: number, height: number, life: number, o: { depth?: number; delay?: number; single?: boolean } = {}): void {
  if (!fx.scene.textures.exists(FIRE_BURST.key)) return;
  const s = height / FIRE_BURST.footY, depth = o.depth ?? y + 2, turn = Math.random() < 0.5 ? -1 : 1;
  for (const front of o.single || fx.reduced || fx.load > 240 ? [true] : [false, true]) {
    const f = front ? turn : -turn, k = front ? 1 : 1.14;
    sprite(fx, FIRE_BURST.key, x, y, front ? 0xffffff : 0xffa070, life, (im, u) => {
      const grow = easeOut(clamp01(u / 0.2)), sway = Math.sin((u * life) / 46 + (front ? 0 : 1.7));
      im.setScale(f * s * k * (0.5 + 0.5 * grow + 0.14 * u), s * k * (0.2 + 0.8 * grow) * (1 + 0.06 * sway) * (1 - 0.3 * easeIn(u)));
      im.setAlpha((front ? 1 : 0.8) * clamp01(u * 16) * clamp01((1 - u) * 2.2));
      if (front) im.setTint(dying(u));
    }, { additive: false, depth: depth + (front ? 0.02 : 0), delay: o.delay }).setOrigin(FIRE_BURST.footX / FIRE_BURST.w, FIRE_BURST.footY / FIRE_BURST.h);
  }
}

/** Vòng lửa chạy từ bán kính `from` tới `to` (lớn vào nhỏ thì khép lại, nhanh dần). Nửa xa nằm sau lưng người đứng trong vòng, nửa gần nằm trước mặt họ. */
export function fireWave(fx: FightFx, x: number, y: number, from: number, to: number, life: number, o: { delay?: number; alpha?: number } = {}): void {
  const key = fireRing(fx.scene);
  if (!key) return;
  const f = Math.random() < 0.5 ? -1 : 1;
  for (const far of [true, false]) sprite(fx, key, x, y, 0xffffff, life, (im, u) => {
    const r = from + (to - from) * (to < from ? easeIn(u) : easeOut(u)), s = r / FIRE_RING.radius;
    im.setScale(f * s, s * 1.1 * (1 + 0.04 * Math.sin((u * life) / 40))).setDepth(y + r * (far ? -0.42 : 0.42)).setTint(dying(u)).setAlpha((o.alpha ?? 1) * clamp01(u * 12) * clamp01((1 - u) * 2.4));
  }, { additive: false, delay: o.delay }).setFrame(far ? 'back' : 'front').setOrigin(FIRE_RING.midX / FIRE_RING.w, far ? 1 : 0);
}

/** Hơi thở nóng phụt theo hướng `rot`: lưỡi lửa ngắn cuốn thành khói than. */
export function breath(fx: FightFx, x: number, y: number, facing: Facing, h: number, n: number, reach: number, o: { rot?: number; life?: number; delay?: number } = {}): void {
  const { rot = 0, life = 380 } = o;
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rot + rand(-0.26, 0.26), far = reach * rand(0.5, 1.05), k = rand(0.6, 1.1);
    sprite(fx, texFire(fx.scene, i), x, y, 0xffffff, life * rand(0.7, 1.1), (im, u) => {
      const e = easeOut(u);
      im.setPosition(x + facing * Math.cos(a) * far * e, y + Math.sin(a) * far * e).setRotation(facing * (a + Math.PI / 2));
      im.setScale((h * 0.3 * k * (0.4 + 0.9 * e)) / 160, (h * 0.42 * k * (0.5 + 0.6 * e)) / 240).setAlpha(0.95 * clamp01((1 - u) * 1.8));
    }, { additive: false, depth: fx.depthTop - 3, delay: (o.delay ?? 0) + i * 16 }).setOrigin(0.5, 0.7);
  }
  smoke(fx, x + facing * reach * 0.6 * Math.cos(rot), y + reach * 0.6 * Math.sin(rot), Math.ceil(n / 3), h * 0.42, SOOT, { alpha: 0.4, drift: facing * h * 0.3, life: 700, depth: fx.depthTop - 4, delay: (o.delay ?? 0) + life * 0.4 });
}

/** Khói than thấp lan quanh chân đòn. */
export const soot = (fx: FightFx, x: number, y: number, h: number, n: number, o: LayerOpts & { spread?: number; drift?: number; life?: number } = {}) =>
  smoke(fx, x, y, n, h * 0.55, SOOT, { alpha: 0.42, rise: h * 0.28, spread: h * 0.5, life: 950, depth: y + 3, ...o });

/** Đất nứt than hồng. */
export const scorch = (fx: FightFx, x: number, y: number, radius: number, life = 1300, delay = 0) => crack(fx, x, y, radius, 0xff5a1c, life, { delay });

/** Khung chạm rất ngắn: chớp cam gắt dưới 80 ms, không để thành đốm trắng. */
export function pop(fx: FightFx, x: number, y: number, size: number, delay = 0, glow = 0xff7a2a): void {
  sprite(fx, 'fx-glow', x, y, glow, 130, (im, u) => im.setScale((size / 128) * (0.6 + 0.6 * easeOut(u))).setAlpha(0.7 * (1 - u)), { delay, depth: fx.depthTop - 5 });
  sprite(fx, 'fx-star', x, y, 0xfff0c8, 70, (im, u) => im.setDisplaySize(size * (0.5 + 0.5 * u), size * (0.4 + 0.3 * u)).setAlpha(0.9 * (1 - u)), { delay, depth: fx.depthTop + 6 });
}

// ------------------------------------------------------------------ đầu rồng, thân rồng

interface HeadRig { root: Phaser.GameObjects.Container; set(x: number, y: number, facing: Facing, size: number, rot: number, open: number, alpha: number): void }

/** Đầu rồng có hàm rời. `open`: 0 ngậm, 1 há hết. Gốc đặt ở chỗ nối cổ. */
export function headRig(fx: FightFx, depth: number): HeadRig {
  const sc = fx.scene;
  const face = (key: string) => sc.add.image(0, 0, sc.textures.exists(key) ? key : '__DEFAULT').setOrigin(DRAGON.neckX, DRAGON.neckY);
  const wide = face(DRAGON.open), shut = face(DRAGON.shut);
  const root = sc.add.container(0, 0, [wide, shut]).setDepth(depth);
  return {
    root,
    set(x, y, facing, size, rot, open, alpha) {
      const s = (size * 1.22) / DRAGON.w, roar = open > 0.42;
      root.setPosition(x, y).setScale(facing * s, s).setRotation(facing * rot).setAlpha(alpha);
      // Há to thì ngẩng lên, sập hàm thì chúi xuống.
      wide.setVisible(roar).setRotation(-0.16 * open);
      shut.setVisible(!roar).setRotation(0.1 - 0.2 * open);
    },
  };
}

/**
 * Đầu rồng ngoạm tới: há to lúc rời nắm đấm, tới đích thì sập hàm, rồi tan thành vảy.
 * `reach` là quãng lao; `size` là cỡ cả đầu lẫn bờm.
 */
export function bite(fx: FightFx, x: number, y: number, facing: Facing, size: number, reach: number, o: { rot?: number; life?: number; delay?: number; depth?: number; snap?: number } = {}): void {
  const { rot = 0, life = 520, snap = 0.34 } = o;
  const head = headRig(fx, o.depth ?? fx.depthTop - 1);
  fx.add([head.root], life, (u) => {
    const e = easeOut(clamp01(u / (snap * 1.25))), q = reach * e;
    const open = u < snap * 0.7 ? 0.55 + 0.45 * easeOut(u / (snap * 0.7)) : u < snap ? 1 - easeIn((u - snap * 0.7) / (snap * 0.3)) * 0.95 : 0.05 + 0.12 * Math.sin((u - snap) * 9);
    const grow = 0.62 + 0.38 * e + (u > snap ? 0.05 * (1 - clamp01((u - snap) / 0.1)) : 0);
    head.set(x + facing * Math.cos(rot) * q, y + Math.sin(rot) * q, facing, size * grow, rot, open, clamp01(u * 14) * clamp01((1 - u) * 2.6));
  }, o.delay ?? 0);
  const tx = x + facing * Math.cos(rot) * (reach + size * 0.3), ty = y + Math.sin(rot) * (reach + size * 0.3);
  at(fx, (o.delay ?? 0) + life * snap, () => cinders(fx, tx, ty, facing, size * 0.6, 8, { spread: 2.4 }));
}

/**
 * Thân rồng dài uốn theo đường `path(s)` (s: quãng đường px từ gốc, có thể âm; toạ độ khi quay phải, gốc ở `x`, `y`).
 * `drive(u)` trả về vị trí đầu, chiều dài thân, cỡ bề dày, độ há miệng, độ đậm.
 */
export function longBody(
  fx: FightFx, x: number, y: number, facing: Facing, life: number, depth: number,
  path: (s: number, u: number) => Pt,
  drive: (u: number) => { head: number; length: number; thick: number; open: number; alpha: number; start?: number },
  headScale = 2.75,
): void {
  const sc = fx.scene, N = fx.reduced ? 18 : 40;
  const pts = Array.from({ length: N }, () => new Phaser.Math.Vector2());
  const webgl = sc.game.renderer.type === Phaser.WEBGL;
  const rope = webgl && sc.textures.exists(DRAGON.body) ? sc.add.rope(x, y, DRAGON.body, undefined, pts, true).setDepth(depth) : null;
  const head = headRig(fx, depth + 0.02);
  fx.add(rope ? [rope, head.root] : [head.root], life, (u) => {
    const d = drive(u), s = d.thick / 256;
    if (rope) {
      for (let i = 0; i < N; i++) {
        const p = path(Math.max(d.start ?? -1e9, d.head - d.length * (1 - i / (N - 1))), u);
        // nhích từng chút để hai điểm không trùng nhau (Rope chia cho độ dài đoạn)
        pts[i].set(p.x / s + i * 0.02, p.y / s);
      }
      rope.setScale(facing * s, s).setAlpha(d.alpha);
      rope.setDirty();
    }
    const a = path(d.head, u), b = path(d.head - d.thick * 0.35, u);
    head.set(x + facing * a.x, y + a.y, facing, d.thick * headScale * 0.62, Math.atan2(a.y - b.y, a.x - b.x), d.open, d.alpha);
  });
}

/** Tốc độ sáng dần rồi tắt, dùng cho quầng hâm nóng quanh điểm tụ. */
export const heat = (fx: FightFx, x: number, y: number, size: number, ms: number, alpha = 0.5, delay = 0) =>
  sprite(fx, 'fx-glow', x, y, 0xff5a1c, ms, (im, u) => im.setScale((size / 128) * (0.7 + 0.5 * u)).setAlpha(alpha * envelope(u, 0.5, 0.2)), { delay, depth: fx.depthTop - 8 });
