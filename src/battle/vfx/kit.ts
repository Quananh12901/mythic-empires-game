/**
 * Bộ dựng hiệu ứng chiêu tướng, dùng chung cho Đấu trường và các sân nhìn từ xa.
 *
 * Mọi hàm nhận `FightFx` làm tham số đầu và chạy theo đồng hồ hiển thị của nó, nên dừng hình, chạy chậm, x2
 * và xoá trận đều đúng. Đừng dùng `scene.time` hay tween cho hiệu ứng: hẹn giờ bằng `at`.
 * Chỉ vẽ: không đọc hay sửa số liệu trận.
 *
 * Một chiêu đáng nhớ có ba nhịp: lấy đà (hút sáng, tối nền), chạm (một khung sáng gắt, một hình khối riêng của tướng),
 * dư âm (vết trên đất, khói, tàn bay). Mỗi tướng một hình khối và một cách chuyển động, đừng chỉ đổi màu.
 */
import Phaser from 'phaser';
import type { FightFx } from '../FightFx';
import { texBrush, texCrack, texFlame, texNeedle, texRays, texSlash, texSmoke, texWave } from './textures';

export const easeOut = (u: number) => 1 - (1 - u) ** 3;
export const easeIn = (u: number) => u ** 3;
export const clamp01 = (u: number) => Math.min(1, Math.max(0, u));
/** Lên nhanh trong `a` phần đầu, tắt dần trong `b` phần cuối. */
export const envelope = (u: number, a = 0.15, b = 0.5) => clamp01(u / a) * clamp01((1 - u) / b);
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

const small = () => Math.min(window.innerWidth, window.innerHeight) < 600;

/** Số hạt thật sự vẽ: bớt trên điện thoại, khi bật Giảm hiệu ứng và khi sân đã đông. */
export function qty(fx: FightFx, n: number): number {
  const k = (fx.reduced ? 0.25 : 1) * (small() ? 0.6 : 1) * (fx.load > 420 ? 0.2 : fx.load > 240 ? 0.5 : 1);
  return Math.max(1, Math.round(n * k));
}

export interface LayerOpts {
  delay?: number;
  depth?: number;
  alpha?: number;
  /** Hoà cộng sáng (mặc định) hay vẽ đè như vật thật. */
  additive?: boolean;
}

/** Chạy `fn` với mức nhấn của màn hình cho trước (xem FightFx.soft). */
export function softly(fx: FightFx, soft: boolean, fn: () => void): void {
  const was = fx.soft;
  fx.soft = soft;
  fn();
  fx.soft = was;
}

/** Chạy `fn`, trong lúc đó mọi lớp sáng vẽ đè thay vì cộng sáng (xem FightFx.flat). */
export function flatly<R>(fx: FightFx, flat: boolean, fn: () => R): R {
  const was = fx.flat;
  fx.flat = flat;
  const out = fn();
  fx.flat = was;
  return out;
}

/** Gọi `fn` sau `ms` theo đồng hồ trận. Trận bị xoá thì không gọi. */
export function at(fx: FightFx, ms: number, fn: () => void): void {
  if (ms <= 0) return fn();
  const soft = fx.soft;
  let done = false;
  fx.add([], 5000, () => {
    if (done) return;
    done = true;
    softly(fx, soft, fn);
  }, ms);
}

/** Ảnh sống `life` ms, `step` tự đặt vị trí, cỡ, độ mờ. */
export function sprite(fx: FightFx, key: string, x: number, y: number, tint: number, life: number, step: (im: Phaser.GameObjects.Image, u: number) => void, o: LayerOpts = {}): Phaser.GameObjects.Image {
  const im = fx.img(key, x, y, tint, o.additive ?? true, o.depth ?? fx.depthTop);
  fx.add([im], life, (u) => step(im, u), o.delay ?? 0);
  return im;
}

// ------------------------------------------------------------------ màn hình

/** Loé màn hình. Tự bỏ khi bật Giảm hiệu ứng. */
export function flash(fx: FightFx, color: number, ms = 160, delay = 0): void {
  if (fx.reduced || fx.soft) return;
  at(fx, delay, () => fx.scene.cameras.main.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255));
}

/** Tối nền phía sau nhân vật để chiêu nổi bật. Nằm dưới mọi đơn vị và dưới vùng báo đòn, nên không che cảnh báo. */
export function dim(fx: FightFx, color: number, alpha: number, ms: number, delay = 0): void {
  const r = fx.scene.add.rectangle(0, 0, 10, 10, color).setDepth(0.6).setAlpha(0);
  const top = alpha * (fx.reduced ? 0.5 : 1) * (fx.soft ? 0.3 : 1);
  fx.add([r], ms, (u) => {
    const v = fx.scene.cameras.main.worldView;
    r.setPosition(v.centerX, v.centerY).setSize(v.width * 1.2, v.height * 1.2).setOrigin(0.5).setAlpha(top * envelope(u, 0.16, 0.35));
  }, delay);
}

/** Vạch tốc độ lùa ngang màn hình theo hướng `facing`. */
export function speedLines(fx: FightFx, facing: 1 | -1, tint: number, ms = 420, n = 16, delay = 0): void {
  if (fx.reduced || fx.soft) return;
  const key = texNeedle(fx.scene);
  at(fx, delay, () => {
    const v = fx.scene.cameras.main.worldView;
    for (let i = qty(fx, n); i > 0; i--) {
      const y = v.y + Math.random() * v.height, x0 = v.centerX - facing * rand(0.1, 0.8) * v.width;
      const len = rand(0.7, 1.9), life = ms * rand(0.5, 1);
      sprite(fx, key, x0, y, tint, life, (im, u) => {
        im.setX(x0 + facing * v.width * 0.9 * u).setScale(facing * len, rand(0.18, 0.3)).setAlpha(0.42 * envelope(u, 0.2, 0.5));
      }, { depth: fx.depthTop - 30, delay: Math.random() * ms * 0.4 });
    }
  });
}

// ------------------------------------------------------------------ chém, đâm, tia

export interface SlashOpts extends LayerOpts {
  /** Góc nghiêng (radian) khi quay mặt sang phải; tự lật khi quay trái. */
  angle?: number;
  /** Quét thêm bao nhiêu radian trong lúc hiện. */
  sweep?: number;
  /** Ép dẹt theo chiều dọc: 1 là tròn, 0,4 là vòng chém nằm ngang quanh thân. */
  squash?: number;
  life?: number;
  core?: number;
}

/** Vết chém lưỡi trăng ba lớp: quầng màu, lưỡi, lõi trắng. `size`: đường kính cung (px thế giới). */
export function slash(fx: FightFx, x: number, y: number, facing: 1 | -1, size: number, tint: number, o: SlashOpts = {}): void {
  const key = texSlash(fx.scene);
  const { angle = 0, sweep = 0.9, squash = 1, life = 300, core = 0xffffff } = o;
  const s = size / 512;
  const layers: [number, number, number][] = [[tint, 1.12, 0.55], [tint, 1, 1], [core, 0.94, 0.85]];
  layers.forEach(([color, k, a], i) => {
    sprite(fx, key, x, y, color, life * (1 - i * 0.12), (im, u) => {
      const e = easeOut(u);
      const grow = k * s * (0.78 + 0.26 * e);
      im.setRotation(facing * (angle - sweep / 2 + sweep * e));
      im.setScale(facing * grow, grow * squash * (1 - 0.25 * u)).setAlpha((o.alpha ?? 1) * a * (1 - u) ** 1.3);
    }, o);
  });
}

/** Nét cọ quét từ A tới B, đầu nét đi trước rồi cả nét tan dần. */
export function stroke(fx: FightFx, x0: number, y0: number, x1: number, y1: number, width: number, tint: number, life = 360, o: LayerOpts = {}): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 2) return;
  const rot = Math.atan2(y1 - y0, x1 - x0);
  const im = sprite(fx, texBrush(fx.scene), x0, y0, tint, life, (b, u) => {
    const e = easeOut(clamp01(u / 0.4));
    b.setPosition(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e).setRotation(rot);
    b.setScale((len * e) / 512, (width / 128) * (1 - 0.5 * u)).setAlpha((o.alpha ?? 1) * (1 - u * u));
  }, o);
  im.setOrigin(1, 0.5);
}

/** Tia sét gãy khúc từ A tới B, nháy lại vài lần, có nhánh. `dark`: sét đen viền trắng, vẽ đè lên nền thay vì cộng sáng. */
export function bolt(fx: FightFx, x0: number, y0: number, x1: number, y1: number, tint: number, o: LayerOpts & { width?: number; life?: number; forks?: number; core?: number; dark?: boolean } = {}): void {
  const { width = 5, life = 260, forks = 3, dark = false, core = dark ? 0x06050c : 0xffffff } = o;
  const g = fx.scene.add.graphics().setDepth(o.depth ?? fx.depthTop + 4);
  if (!dark) g.setBlendMode(fx.glow);
  const layers = dark ? [[width * 4.2, tint, 0.3], [width * 2, 0xffffff, 0.95], [width, core, 1]] : [[width * 4.5, tint, 0.16], [width * 1.9, tint, 0.6], [width * 0.7, core, 1]];
  type P = { x: number; y: number };
  const path = (a: P, b: P, rough: number): P[] => {
    let pts = [a, b];
    for (let r = rough; r > 4; r *= 0.52) {
      const next: P[] = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y) || 1, off = (Math.random() - 0.5) * r;
        next.push({ x: (p.x + q.x) / 2 - ((q.y - p.y) / d) * off, y: (p.y + q.y) / 2 + ((q.x - p.x) / d) * off }, q);
      }
      pts = next;
    }
    return pts;
  };
  const len = Math.hypot(x1 - x0, y1 - y0);
  let seed = -1;
  let lines: { pts: P[]; w: number }[] = [];
  fx.add([g], life, (u) => {
    const k = Math.floor(u * (fx.reduced ? 1 : 4));
    if (k !== seed) {
      seed = k;
      const main = path({ x: x0, y: y0 }, { x: x1, y: y1 }, len * 0.2);
      lines = [{ pts: main, w: 1 }];
      for (let i = 0; i < (fx.reduced ? 0 : forks); i++) {
        const p = pick(main), a = Math.atan2(y1 - y0, x1 - x0) + rand(-0.9, 0.9), l = len * rand(0.14, 0.34);
        lines.push({ pts: path(p, { x: p.x + Math.cos(a) * l, y: p.y + Math.sin(a) * l }, l * 0.3), w: 0.45 });
      }
    }
    const fade = (1 - u) ** 0.8 * (o.alpha ?? 1);
    g.clear();
    for (const [lw, c, a] of layers) for (const { pts, w } of lines) {
      g.lineStyle(lw * w, c, a * fade).beginPath().moveTo(pts[0].x, pts[0].y);
      for (const p of pts) g.lineTo(p.x, p.y);
      g.strokePath();
    }
  }, o.delay ?? 0);
}

/** Dải lụa sáng chạy theo đường cong `path(t)` (t 0..1), thon hai đầu. Dùng cho vệt kiếm, thân rồng, dải khói. */
export function ribbon(fx: FightFx, path: (t: number) => { x: number; y: number }, width: number, tint: number, life = 600, o: LayerOpts & { tail?: number; core?: number } = {}): void {
  const tail = o.tail ?? 0.55;
  const g = fx.scene.add.graphics().setDepth(o.depth ?? fx.depthTop);
  if (o.additive ?? true) g.setBlendMode(fx.glow);
  const N = small() ? 16 : 26;
  fx.add([g], life, (u) => {
    const head = Math.min(1, u * (1 + tail)), from = Math.max(0, u * (1 + tail) - tail);
    g.clear();
    if (head - from < 0.01) return;
    const pts = Array.from({ length: N + 1 }, (_, i) => path(from + ((head - from) * i) / N));
    for (const [k, color, a] of [[1.9, tint, 0.2], [1, tint, 0.75], [0.36, o.core ?? 0xffffff, 0.95]] as const) {
      const L: Phaser.Math.Vector2[] = [], R: Phaser.Math.Vector2[] = [];
      pts.forEach((p, i) => {
        const q = pts[Math.min(N, i + 1)], b = pts[Math.max(0, i - 1)];
        const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy) || 1, t = i / N;
        const w = width * k * 0.5 * t ** 0.7 * Math.min(1, (1 - t) * 7);
        L.push(new Phaser.Math.Vector2(p.x - (dy / d) * w, p.y + (dx / d) * w));
        R.unshift(new Phaser.Math.Vector2(p.x + (dy / d) * w, p.y - (dx / d) * w));
      });
      g.fillStyle(color, a * (o.alpha ?? 1)).fillPoints([...L, ...R], true);
    }
  }, o.delay ?? 0);
}

// ------------------------------------------------------------------ nổ, vòng, cột

/** Khung chạm: nhân sáng, chùm tia, vòng xung kích dựng đứng. */
export function impact(fx: FightFx, x: number, y: number, size: number, tint: number, o: LayerOpts & { core?: number } = {}): void {
  // Vẽ đè thì quầng và vòng sáng đục như bong bóng: để quầng thật mỏng, bỏ vòng.
  const s = size / 512, d = o.depth ?? fx.depthTop + 10, { flat } = fx, haze = flat ? 0.32 : 0.85;
  sprite(fx, 'fx-glow', x, y, tint, 320, (im, u) => im.setScale((size / 128) * (0.7 + 0.9 * easeOut(u))).setAlpha(haze * (1 - u)), { ...o, depth: d });
  const rot = Math.random() * 6;
  sprite(fx, texRays(fx.scene), x, y, o.core ?? 0xffffff, 260, (im, u) => im.setRotation(rot).setScale(s * (0.7 + 1.1 * easeOut(u))).setAlpha((1 - u) ** 1.4), { ...o, depth: d + 1 });
  if (!flat) sprite(fx, texWave(fx.scene), x, y, tint, 380, (im, u) => im.setScale(s * (0.25 + 1.15 * easeOut(u))).setAlpha((1 - u) ** 1.2), { ...o, depth: d });
}

/** Vòng xung kích nằm trên đất. `radius` px thế giới, đã ép dẹt theo góc nhìn sân. */
export function groundWave(fx: FightFx, x: number, y: number, radius: number, tint: number, life = 520, o: LayerOpts & { squash?: number } = {}): void {
  const s = (radius * 2) / 480;
  sprite(fx, texWave(fx.scene), x, y, tint, life, (im, u) => {
    const e = easeOut(u);
    im.setScale(s * (0.12 + 0.88 * e), s * (0.12 + 0.88 * e) * (o.squash ?? 0.42)).setAlpha((o.alpha ?? 0.95) * (1 - u) ** 1.1);
  }, { ...o, depth: o.depth ?? fx.depthGround + 2 });
}

/** Đất nứt phát sáng rồi nguội dần. */
export function crack(fx: FightFx, x: number, y: number, radius: number, tint: number, life = 1500, o: LayerOpts = {}): void {
  const key = texCrack(fx.scene), s = (radius * 2) / 480, rot = Math.random() * 6;
  const c = fx.scene.add.container(x, y).setDepth(o.depth ?? fx.depthGround + 1).setScale(1, 0.42);
  const dark = fx.scene.add.image(0, 0, key).setTint(0x0b0705).setRotation(rot);
  const hot = fx.scene.add.image(0, 0, key).setTint(tint).setRotation(rot).setBlendMode(fx.glow);
  c.add([dark, hot]);
  fx.add([c], life, (u) => {
    const e = easeOut(clamp01(u / 0.12));
    dark.setScale(s * 1.03 * e).setAlpha(0.7 * clamp01((1 - u) / 0.4));
    hot.setScale(s * e).setAlpha((o.alpha ?? 1) * clamp01(1 - u * 1.5));
  }, o.delay ?? 0);
}

/** Cột sáng dựng từ đất: bùng ngang rồi thu mảnh. */
export function pillar(fx: FightFx, x: number, groundY: number, width: number, height: number, tint: number, life = 620, o: LayerOpts & { core?: number } = {}): void {
  for (const [color, k, a] of [[tint, 1.7, 0.45], [tint, 1, 0.9], [o.core ?? 0xffffff, 0.42, 1]] as const) {
    sprite(fx, 'fx-beam', x, groundY, color, life, (im, u) => {
      const w = u < 0.18 ? easeOut(u / 0.18) : 1 - easeIn((u - 0.18) / 0.82);
      im.setScale((width * k * w) / 40, (height / 256) * (0.8 + 0.2 * easeOut(clamp01(u * 5)))).setAlpha((o.alpha ?? 1) * a * clamp01((1 - u) * 3));
    }, { ...o, depth: o.depth ?? groundY + 4 }).setOrigin(0.5, 0.96);
  }
}

// ------------------------------------------------------------------ hạt

/** Khói cuộn bốc lên. `tint` tối và `additive: false` cho khói thật; màu sáng cộng cho linh khí. */
export function smoke(fx: FightFx, x: number, y: number, n: number, size: number, tint: number, o: LayerOpts & { spread?: number; rise?: number; life?: number; drift?: number } = {}): void {
  const { spread = size * 0.5, rise = size * 0.7, life = 900, drift = 0 } = o;
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * spread, sy = y + rand(-0.35, 0.15) * spread, r = rand(0.6, 1.1), rot = Math.random() * 6, spin = rand(-0.8, 0.8);
    sprite(fx, texSmoke(fx.scene, i), sx, sy, tint, life * rand(0.7, 1.15), (im, u) => {
      const e = easeOut(u);
      im.setPosition(sx + (sx - x) * 0.6 * e + drift * u, sy - rise * r * e).setRotation(rot + spin * u);
      im.setScale((size / 192) * r * (0.45 + 0.9 * e)).setAlpha((o.alpha ?? 0.6) * envelope(u, 0.12, 0.7));
    }, { ...o, additive: o.additive ?? false, delay: (o.delay ?? 0) + i * 14 });
  }
}

/** Lửa liếm dọc một vệt đất hoặc quanh một điểm. */
export function flames(fx: FightFx, x: number, y: number, n: number, height: number, tint: number, o: LayerOpts & { spread?: number; life?: number; core?: number } = {}): void {
  const { spread = height * 0.6, life = 620 } = o;
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * spread, k = rand(0.55, 1.1), ph = Math.random() * 6;
    const l = life * rand(0.6, 1.1), delay = (o.delay ?? 0) + Math.random() * life * 0.25;
    for (const [color, w, a] of [[tint, 1, 0.8], [o.core ?? 0xfff0b0, 0.5, 0.8]] as const) {
      sprite(fx, texFlame(fx.scene, i), sx, y, color, l, (im, u) => {
        const up = easeOut(clamp01(u / 0.3));
        im.setScale((height / 224) * k * w * (1 - 0.45 * u), (height / 224) * k * up * (w < 1 ? 0.68 : 1) * (1 + 0.12 * Math.sin(u * 22 + ph)));
        im.setRotation(0.1 * Math.sin(u * 15 + ph)).setAlpha((o.alpha ?? 1) * a * clamp01((1 - u) * 2));
      }, { ...o, delay, depth: o.depth ?? y + 3 }).setOrigin(0.5, 0.96);
    }
  }
}

export interface SparkOpts extends LayerOpts {
  /** Hướng chính (radian) và độ toả. Mặc định toả tròn. */
  angle?: number;
  spread?: number;
  gravity?: number;
  life?: number;
  /** Ảnh hạt, mặc định là kim sáng kéo dài theo hướng bay. */
  tex?: string;
  size?: number;
  /** Xoay tự do (lá, lông, mảnh vỡ) thay vì nằm theo hướng bay. */
  tumble?: boolean;
}

/** Hạt văng theo đạn đạo: tàn lửa, mảnh vỡ, giọt nước, lá. `speed` px mỗi giây. */
export function sparks(fx: FightFx, x: number, y: number, n: number, speed: number, tints: readonly number[], o: SparkOpts = {}): void {
  const { angle = 0, spread = Math.PI, gravity = 520, life = 520, size = 1, tumble = false } = o;
  const key = o.tex ?? texNeedle(fx.scene);
  for (let i = qty(fx, n); i > 0; i--) {
    const a = angle + rand(-spread, spread), v = speed * rand(0.35, 1.1), vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    const l = life * rand(0.55, 1.15), k = size * rand(0.5, 1.1), spin = rand(-9, 9);
    sprite(fx, key, x, y, pick(tints), l, (im, u) => {
      const t = (u * l) / 1000, drag = 1 - 0.35 * u;
      im.setPosition(x + vx * t * drag, y + vy * t * drag + 0.5 * gravity * t * t);
      if (tumble) im.setRotation(a + spin * t).setScale(k * (0.4 + 0.6 * Math.abs(Math.cos(spin * t))), k);
      else im.setRotation(Math.atan2(vy + gravity * t, vx)).setScale(k * 0.3 * (1 - 0.6 * u), k * 0.42 * (1 - u));
      im.setAlpha((o.alpha ?? 1) * clamp01((1 - u) * 2.2));
    }, o);
  }
}

/** Tàn sáng bay lên lững lờ quanh một vùng. */
export function motes(fx: FightFx, x: number, y: number, n: number, radius: number, rise: number, tints: readonly number[], o: LayerOpts & { life?: number; tex?: string; size?: number } = {}): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * radius, sy = y - Math.random() * radius * 0.3, ph = Math.random() * 6, k = (o.size ?? 1) * rand(0.06, 0.16);
    sprite(fx, o.tex ?? 'fx-glow', sx, sy, pick(tints), (o.life ?? 1100) * rand(0.6, 1.1), (im, u) => {
      im.setPosition(sx + Math.sin(u * 5 + ph) * 14, sy - rise * u).setScale(k * (1 - 0.5 * u)).setAlpha((o.alpha ?? 1) * envelope(u, 0.15, 0.6));
    }, { ...o, delay: (o.delay ?? 0) + Math.random() * 240 });
  }
}

/** Hút sáng vào một điểm: nhịp lấy đà trước khi ra chiêu. */
export function implode(fx: FightFx, x: number, y: number, radius: number, ms: number, tints: readonly number[], n = 22, o: LayerOpts = {}): void {
  const key = texNeedle(fx.scene);
  for (let i = qty(fx, n); i > 0; i--) {
    const a = Math.random() * Math.PI * 2, r = radius * rand(0.6, 1.2), curl = rand(0.3, 0.9), l = ms * rand(0.45, 0.8);
    sprite(fx, key, x, y, pick(tints), l, (im, u) => {
      const q = r * (1 - easeIn(u)), b = a + curl * u;
      im.setPosition(x + Math.cos(b) * q, y + Math.sin(b) * q * 0.8).setRotation(b + Math.PI).setScale(0.32 * (0.5 + u), 0.4).setAlpha(envelope(u, 0.25, 0.12));
    }, { ...o, delay: (o.delay ?? 0) + Math.random() * (ms - l) });
  }
  sprite(fx, 'fx-glow', x, y, tints[0], ms, (im, u) => im.setScale((radius / 64) * (1.1 - 0.75 * easeIn(u))).setAlpha(0.6 * easeOut(u)), o);
}

/**
 * Tàn ảnh của chính khung hình đang vẽ (`body`: sprite của tướng), rải dọc đường lướt.
 * `solid` tô đặc một màu thành bóng.
 */
export function afterimages(fx: FightFx, body: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | undefined | null, toX: number, toY: number, n: number, tint: number, ms = 360, o: LayerOpts & { solid?: boolean; stagger?: number } = {}): void {
  if (!body?.visible) return;
  const x0 = body.x, y0 = body.y, count = Math.max(2, fx.reduced ? 2 : n);
  for (let i = 0; i < count; i++) {
    const k = i / count;
    const im = fx.scene.add.image(x0 + (toX - x0) * k, y0 + (toY - y0) * k, body.texture.key, body.frame.name)
      .setOrigin(body.originX, body.originY).setScale(body.scaleX, body.scaleY).setFlip(body.flipX, body.flipY).setDepth(o.depth ?? body.depth - 0.3 + k * 0.1);
    if (o.solid) im.setTintFill(tint);
    else im.setTint(tint);
    if (o.additive ?? !o.solid) im.setBlendMode(Phaser.BlendModes.ADD);
    fx.add([im], ms, (u) => im.setAlpha((o.alpha ?? 0.6) * (0.4 + 0.6 * k) * (1 - u)), (o.delay ?? 0) + i * (o.stagger ?? 26));
  }
}
