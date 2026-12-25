/** Các khối dựng của Chú Cuội: rễ mọc theo đường cong, lá rơi, trăng khuyết, mặt trống đồng, cây đa ánh trăng. */
import Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { clamp01, easeIn, easeOut, envelope, pick, qty, rand, sprite, type LayerOpts } from '../../vfx/kit';
import { texBark, texCanopy, texCrescent, texDrum, texLeaf, texRipple, texRoot } from './art';

export interface P { x: number; y: number }
export type Path = (t: number) => P;
export const NIGHT = 0x0b2038, SILVER = 0xe4f3f6, JADE = 0x5fe0cd;

export const easeBack = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;
export const bezier = (a: P, b: P, c: P, d: P): Path => (t) => {
  const s = 1 - t, k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
  return { x: a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, y: a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3 };
};

export interface VineOpts { delay?: number; depth?: number; grow?: number; alpha?: number; tex?: string; tint?: number; /** Màu nhân ở gốc và ngọn. */ shade?: [number, number]; /** Phần cuối đời dùng để rút về gốc. */ out?: number }

/** Rễ hoặc cành mọc dài dần dọc `path`, giữ nguyên rồi rút về gốc. Ảnh thon sẵn nên ngọn lúc nào cũng nhọn. */
export function vine(fx: FightFx, path: Path, width: number, life: number, o: VineOpts = {}): void {
  if (fx.scene.game.renderer.type !== Phaser.WEBGL) return;
  const key = o.tex ?? texRoot(fx.scene);
  const N = 18, s = width / fx.scene.textures.getFrame(key).height, grow = o.grow ?? 320, out = o.out ?? 0.28;
  const at = (g: number) => Array.from({ length: N + 1 }, (_, i) => { const p = path((g * i) / N); return new Phaser.Math.Vector2(p.x / s, p.y / s); });
  const rope = fx.scene.add.rope(0, 0, key, undefined, at(0.03), true).setScale(s).setDepth(o.depth ?? 2);
  if (o.shade) {
    const [a, b] = o.shade.map((v) => Phaser.Display.Color.IntegerToColor(v));
    rope.setColors(Array.from({ length: N + 1 }, (_, i) => { const m = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, N, i); return Phaser.Display.Color.GetColor(m.r, m.g, m.b); }));
  } else if (o.tint !== undefined) rope.setColors(o.tint);
  let last = 0.03;
  fx.add([rope], life, (u) => {
    const back = clamp01((u - 1 + out) / out);
    const g = Math.max(0.03, easeOut(clamp01((u * life) / grow)) * (1 - 0.75 * easeIn(back)));
    if (Math.abs(g - last) > 0.002) rope.setPoints(at(last = g));
    rope.setAlpha((o.alpha ?? 1) * (1 - back ** 2));
  }, o.delay ?? 0);
}

export interface LeafOpts extends LayerOpts { spread?: number; tall?: number; wind?: number; fall?: number; life?: number; size?: number; kinds?: readonly number[] }

/** Lá đa chao nghiêng trong gió. `size`: chiều dài lá (px thế giới). */
export function leaves(fx: FightFx, x: number, y: number, n: number, o: LeafOpts = {}): void {
  const { spread = 30, tall = 30, wind = 0, fall = 60, life = 1200, size = 18, kinds = [0, 0, 1] } = o;
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * spread, sy = y + rand(-1, 1) * tall, ph = rand(0, 6), spin = rand(-2.5, 2.5), w = wind * rand(0.5, 1.2), d = fall * rand(0.6, 1.2), k = (size / 80) * rand(0.7, 1.15);
    sprite(fx, texLeaf(fx.scene, pick(kinds)), sx, sy, 0xffffff, life * rand(0.75, 1.15), (im, u) => {
      im.setPosition(sx + w * easeOut(u) + Math.sin(u * 7 + ph) * size * 0.8, sy + d * u * (0.5 + 0.5 * u) - Math.abs(Math.sin(u * 7 + ph)) * size * 0.35);
      im.setRotation(ph + spin * u + 0.5 * Math.sin(u * 7 + ph)).setScale(k * (0.35 + 0.65 * Math.abs(Math.cos(u * 6 + ph))), k).setAlpha((o.alpha ?? 1) * envelope(u, 0.1, 0.3));
    }, { depth: fx.depthTop - 5, additive: false, ...o, delay: (o.delay ?? 0) + Math.random() * 120 });
  }
}

/** Vết rìu hình trăng lưỡi liềm: bóng xanh đêm đi trễ, thân bạc, quầng ngọc lam mảnh. */
export function crescent(fx: FightFx, x: number, y: number, facing: 1 | -1, size: number, o: LayerOpts & { angle?: number; sweep?: number; squash?: number; life?: number; drift?: number } = {}): void {
  const { angle = 0, sweep = 1, squash = 1, life = 340, drift = 0 } = o, key = texCrescent(fx.scene), s = size / 512, d = o.depth ?? fx.depthTop - 2;
  const layer = (tint: number, k: number, a: number, lag: number, additive: boolean, dd: number) => sprite(fx, key, x, y, tint, life, (im, u) => {
    const e = easeOut(clamp01(u - lag)), g = s * k * (0.72 + 0.3 * e);
    im.setPosition(x + facing * drift * e, y).setRotation(facing * (angle - sweep / 2 + sweep * e));
    im.setScale(facing * g, g * squash).setAlpha((o.alpha ?? 1) * a * clamp01(u * 9) * clamp01((1 - u) / 0.45));
  }, { ...o, additive, depth: d + dd });
  layer(NIGHT, 1.1, 0.6, 0.1, false, 0);
  layer(0xffffff, 1, 1, 0, false, 0.1);
  layer(JADE, 1.05, 0.28, 0, true, 0.2);
}

/** Gợn trăng loang trên mặt đất. */
export function ripple(fx: FightFx, x: number, y: number, radius: number, life = 700, o: LayerOpts & { tint?: number; squash?: number } = {}): void {
  sprite(fx, texRipple(fx.scene), x, y, o.tint ?? SILVER, life, (im, u) => {
    const s = (radius / 122) * (0.15 + 0.85 * easeOut(u));
    im.setScale(s, s * (o.squash ?? 0.38)).setAlpha((o.alpha ?? 0.9) * (1 - u) ** 1.2);
  }, { ...o, additive: o.additive ?? false, depth: o.depth ?? fx.depthGround + 1.6 });
}

/** Mặt trống đồng nằm trên đất, hai vành quay ngược chiều. Người gọi tự đặt cỡ và độ mờ. */
export function drumDisc(scene: Phaser.Scene, squash = 0.42): { root: Phaser.GameObjects.Container; set: (radius: number, inner: number, outer: number, turn: number, alpha: number) => void } {
  const outer = scene.add.image(0, 0, texDrum(scene, 1)), inner = scene.add.image(0, 0, texDrum(scene, 0));
  const root = scene.add.container(0, 0, [outer, inner]).setScale(1, squash);
  return {
    root,
    set(radius, a, b, turn, alpha) {
      const s = radius / 500;
      inner.setScale(s * a).setRotation(turn);
      outer.setScale(s * b).setRotation(-turn * 0.6).setAlpha(clamp01(b * 1.4 - 0.3));
      root.setAlpha(alpha);
    },
  };
}

export function drum(fx: FightFx, x: number, y: number, radius: number, life: number, delay = 0): void {
  const d = drumDisc(fx.scene);
  d.root.setPosition(x, y).setDepth(fx.depthGround + 1);
  fx.add([d.root], life, (u) => {
    const ms = u * life;
    d.set(radius, easeBack(clamp01(ms / 320)), easeBack(clamp01((ms - 150) / 380)), 0.7 * easeOut(clamp01(ms / 900)) + ms * 0.00012, clamp01(ms / 90) * clamp01((1 - u) / 0.25));
  }, delay);
}

/** Năm thân xoắn vào nhau rồi toả thành cành: x gốc, ngọn (theo chiều cao cây). */
const LIMBS: [number, number, number][] = [[-0.13, -0.47, -0.66], [0.13, 0.48, -0.68], [-0.06, -0.25, -0.86], [0.07, 0.27, -0.85], [0, 0.01, -0.95]];
/** Chùm lá: x, y, bề rộng, lớp (0 sau, 1 trước). */
const CROWN: [number, number, number, 0 | 1][] = [
  [-0.3, -0.72, 0.42, 0], [0.32, -0.73, 0.42, 0], [0, -0.8, 0.48, 0], [-0.14, -0.92, 0.38, 0], [0.18, -0.92, 0.38, 0],
  [-0.5, -0.63, 0.34, 1], [0.51, -0.64, 0.34, 1], [-0.27, -0.83, 0.36, 1], [0.29, -0.82, 0.36, 1], [0.01, -0.97, 0.36, 1], [-0.1, -0.7, 0.3, 1], [0.15, -0.71, 0.28, 1],
];

/**
 * Cây đa ánh trăng: rễ bò ra trước, năm thân xoắn vươn lên, tán bật từng chùm, rễ phụ thả xuống, cuối cùng tan thành lá.
 * `H`: chiều cao cây. Mốc `bloom` là lúc tán bung.
 */
export function banyan(fx: FightFx, x: number, y: number, H: number, life: number, bloom: number, depth: number): void {
  // Rễ bạnh: tách từ thân, đổ xuống rồi trườn ra. Che chân thân cây cho liền với đất.
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (-0.04 + (i / 10) * 1.08) + rand(-0.05, 0.05), ca = Math.cos(a), sa = Math.sin(a), len = H * rand(0.36, 0.6), ph = rand(0, 6);
    const spine = bezier(
      { x: x + ca * H * 0.05, y: y - H * (0.16 + 0.05 * Math.abs(ca)) }, { x: x + ca * H * 0.13, y: y - H * 0.02 },
      { x: x + ca * len * 0.6, y: y + sa * len * 0.12 - H * 0.03 }, { x: x + ca * len, y: y + sa * len * 0.42 },
    );
    vine(fx, (t) => { const p = spine(t); return { x: p.x + Math.sin(t * 8 + ph) * H * 0.02 * t, y: p.y + Math.cos(t * 9 + ph) * H * 0.012 * t }; },
      H * rand(0.095, 0.13), life - i * 12, { delay: i * 16, grow: bloom * 1.1, depth: depth + 0.08 + sa * 0.05 });
  }
  LIMBS.forEach(([bx, tx, ty], i) => {
    const top = { x: x + tx * H, y: y + ty * H };
    // Trăng rọi từ bên trái: thân bên phải và gốc chìm hơn, nên các múi thân tách khối rõ.
    const dark = [0xffffff, 0x8696a4, 0xe6eef0, 0xa3b2bc, 0xc9d6da][i];
    vine(fx, bezier({ x: x + bx * H, y }, { x: x + bx * H * 0.1 + (i % 2 ? -0.05 : 0.05) * H, y: y - 0.4 * H }, { x: x + tx * H * 0.3, y: y - 0.52 * H }, top),
      H * (0.2 - i * 0.01), life - 90, { tex: texBark(fx.scene), shade: [dark, 0xffffff], delay: 30 + i * 14, grow: bloom, depth: depth + (i > 2 ? 0.05 : 0), out: 0.2 });
  });
  CROWN.forEach(([cx, cy, w, front], i) => {
    const k = (w * H) / 420, ph = i * 1.7, l = life - 160 - i * 14;
    const px = x + cx * H, py = y + cy * H, born = bloom - 40 + i * 24;
    sprite(fx, texCanopy(fx.scene, i), px, py, front ? 0xffffff : 0x6c8ea4, l - born, (im, u) => {
      const ms = u * (l - born), g = ms < 300 ? easeBack(clamp01(ms / 300)) : 1, off = clamp01((u - 0.74) / 0.26);
      im.setPosition(px + Math.sin(ms / 700 + ph) * H * 0.008, py + H * 0.05 * off).setRotation(0.025 * Math.sin(ms / 620 + ph));
      im.setScale(k * g * (1 - 0.15 * off) * (i % 2 ? -1 : 1), k * g).setAlpha(clamp01(ms / 60) * (1 - off));
    }, { additive: false, depth: depth + (front ? 0.2 : -0.1), delay: born });
  });
  for (let i = 0; i < 10; i++) {
    const hx = x + H * (-0.5 + (i / 9)) * 0.98, top = y - H * rand(0.58, 0.66), low = Math.abs(i - 4.5) < 1 ? 0.12 : rand(0.2, i % 3 ? 0.36 : 0.58);
    vine(fx, (t) => ({ x: hx + Math.sin(t * 4 + i) * H * 0.012, y: top + H * low * t }), H * 0.034, life - 300, { delay: bloom + 160 + i * 30, grow: 480, depth: depth + (i % 2 ? 0.1 : -0.05), out: 0.2 });
  }
  leaves(fx, x, y - H * 0.75, 16, { delay: life * 0.68, spread: H * 0.5, tall: H * 0.16, fall: H * 0.6, life: 1500, size: H * 0.05, depth: depth + 1 });
}
