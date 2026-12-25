/** Hình khối riêng của Vân Long: rồng uốn theo đường cong, sét gãy khúc, sóng bạc đầu, vòi nước xoáy. */
import type Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { at, clamp01, easeOut, envelope, pick, qty, rand, sparks, sprite } from '../../vfx/kit';
import { texCrest, texDrop } from './art';

export interface Pt { x: number; y: number; /** Phía trước (dương) hay sau (âm) vật đứng giữa. */ z?: number }

export const WATER = { ink: 0x07204d, deep: 0x0b4a8c, jade: 0x1fb0c4, pale: 0x8ff0ea, foam: 0xffffff } as const;
export const BOLT = { ink: 0x160a52, violet: 0x6d4bff, pale: 0xc9bcff } as const;

// ------------------------------------------------------------------ dải uốn

export interface SwimOpts {
  /** Chiều dài và bề dày thân (px thế giới). */
  len: number;
  thick: number;
  /** Bao lâu thì đầu tới cuối đường. Thân tiếp tục trôi qua điểm cuối rồi tan. */
  arrive: number;
  depth: number;
  /** Có thì phần thân z âm nằm ở độ sâu này. */
  back?: number;
  delay?: number;
  flip?: boolean;
  alpha?: number;
  /** Cộng sáng thêm một lớp mờ (điểm nhấn). */
  glow?: number;
  /** Độ sáng theo ms từ lúc hiện, để loé theo chớp. */
  light?: (ms: number) => number;
  /** Bám khung nhìn: toạ độ đường đi tính từ góc trên trái khung nhìn lúc gọi. */
  onView?: boolean;
}

/** Tranh nằm ngang uốn dọc đường cong và trôi từ đầu tới cuối đường. Trả về lúc thân đi hết (ms). */
export function swim(fx: FightFx, key: string, path: (t: number) => Pt, o: SwimOpts): number {
  const N = 90, M = 34;
  const line = Array.from({ length: N + 1 }, (_, i) => path(i / N));
  const dist = [0];
  for (let i = 1; i <= N; i++) dist.push(dist[i - 1] + Math.max(0.01, Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)));
  const total = dist[N], life = o.arrive * (1 + o.len / total);
  /** Điểm cách đầu đường `s` px; ngoài hai đầu thì kéo thẳng tiếp để thân không gập. */
  const on = (s: number): Required<Pt> => {
    let i = 1;
    while (i < N && dist[i] < s) i++;
    const a = line[i - 1], b = line[i], k = (s - dist[i - 1]) / (dist[i] - dist[i - 1]);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: (a.z ?? 1) + ((b.z ?? 1) - (a.z ?? 1)) * clamp01(k) };
  };
  const k = o.thick / 100, flip = o.flip ? -1 : 1;
  const make = (depth: number, add: boolean) => {
    const r = fx.scene.add.rope(0, 0, key, undefined, Array.from({ length: M }, (_, i) => ({ x: i, y: 0 })) as Phaser.Math.Vector2[]).setDepth(depth).setScale(k, k * flip);
    if (add) r.setBlendMode('ADD');
    return r;
  };
  const front = make(o.depth, false);
  const back = o.back === undefined ? null : make(o.back, false);
  const lit = o.glow ? make(o.depth + 0.1, true) : null;
  const ropes = [front, back, lit].filter((r) => r !== null);
  const fade = o.len * 0.1, view0 = fx.scene.cameras.main.worldView.height;
  fx.add(ropes, life, (u) => {
    const head = u * (total + o.len);
    if (o.onView) {
      const v = fx.scene.cameras.main.worldView, z = (k * v.height) / view0;
      for (const r of ropes) r.setPosition(v.x, v.y).setScale(z, z * flip);
    }
    const a: number[] = [], b: number[] = [];
    for (let i = 0; i < M; i++) {
      const s = head - o.len * (1 - i / (M - 1)), p = on(s);
      front.points[i].x = p.x / k;
      front.points[i].y = (p.y / k) * flip;
      const see = clamp01(s / fade + 0.3) * clamp01((total - s) / fade + 0.3) * (o.alpha ?? 1);
      b.push(see);
      a.push(back ? see * clamp01(p.z * 5 + 0.5) : see);
    }
    front.setAlphas(a).setDirty();
    if (back) { back.points = front.points; back.setAlphas(b).setDirty(); }
    if (lit) { lit.points = front.points; lit.setAlphas(a).setDirty().setAlpha(o.glow! * (o.light ? o.light(u * life) : 1)); }
  }, o.delay ?? 0);
  return life;
}

// ------------------------------------------------------------------ sét

/** Tô một dải gấp khúc có bề rộng đổi theo t (0..1). */
function strip(g: Phaser.GameObjects.Graphics, pts: readonly Pt[], half: (t: number) => number, color: number, alpha: number): void {
  g.fillStyle(color, alpha);
  const n = pts.length - 1;
  let lx = 0, ly = 0, rx = 0, ry = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = half(i / n);
    const x0 = p.x - (dy / d) * w, y0 = p.y + (dx / d) * w, x1 = p.x + (dy / d) * w, y1 = p.y - (dx / d) * w;
    if (i) g.fillTriangle(lx, ly, rx, ry, x0, y0).fillTriangle(rx, ry, x0, y0, x1, y1);
    lx = x0; ly = y0; rx = x1; ry = y1;
  }
}

/** Đường gãy khúc sắc: ít đoạn, góc gắt, không lượn. */
function zigzag(a: Pt, b: Pt, step: number, rough: number): Pt[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(3, Math.min(14, Math.round(len / step)));
  const nx = -(b.y - a.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
  const pts: Pt[] = [a];
  let side = pick([-1, 1]);
  for (let i = 1; i < n; i++) {
    const t = (i + rand(-0.42, 0.42)) / n;
    side = Math.random() < 0.72 ? -side : side;
    const off = side * rand(0.1, 1.15) * rough;
    pts.push({ x: a.x + (b.x - a.x) * t + nx * off, y: a.y + (b.y - a.y) * t + ny * off });
  }
  pts.push(b);
  return pts;
}

/**
 * Tia sét gãy khúc: viền chàm tối, thân tím, lõi trắng tắt sau khoảng 70 ms. Vẽ thường nên rõ cả trên nền sáng.
 * `w` là nửa bề rộng lõi thân.
 */
export function thunder(fx: FightFx, a: Pt, b: Pt, w: number, o: { life?: number; delay?: number; forks?: number; depth?: number; rough?: number } = {}): void {
  const { life = 240, forks = 2 } = o;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 4) return;
  const g = fx.scene.add.graphics().setDepth(o.depth ?? fx.depthTop + 2);
  const step = Math.max(w * 5, len / 11), rough = o.rough ?? Math.min(step * 0.75, len * 0.16);
  let stage = -1;
  let lines: { pts: Pt[]; w: number }[] = [];
  fx.add([g], life, (u) => {
    // Ba khung: gắt có lõi trắng, đổi dáng tím, tàn mảnh.
    const s = u * life < 70 ? 0 : u < 0.62 ? 1 : 2;
    if (s !== stage) {
      if (s !== 1) {
        const main = zigzag(a, b, step, rough);
        lines = [{ pts: main, w }];
        for (let i = fx.reduced || s === 2 ? 0 : forks; i > 0; i--) {
          const p = pick(main.slice(1, -1)), dir = Math.atan2(b.y - a.y, b.x - a.x) + pick([-1, 1]) * rand(0.45, 0.95), l = len * rand(0.16, 0.32);
          lines.push({ pts: zigzag(p, { x: p.x + Math.cos(dir) * l, y: p.y + Math.sin(dir) * l }, step * 0.8, rough * 0.6), w: w * 0.5 });
        }
      }
      stage = s;
      g.clear();
      const thin = s === 2 ? 0.45 : 1;
      const layers = [[2.3, BOLT.ink, 0.8], [1.45, BOLT.violet, 1], [0.7, s === 0 ? 0xffffff : BOLT.pale, 1]] as const;
      for (const [k, color, alpha] of layers) for (const l of lines) strip(g, l.pts, (t) => l.w * k * thin * (l.w === w ? 1 - 0.35 * t : 1 - 0.85 * t), color, alpha);
    }
    g.setAlpha(clamp01((1 - u) * 3));
  }, o.delay ?? 0);
}

/** Sét bò toả ra trên mặt đất quanh một điểm. */
export function groundArcs(fx: FightFx, x: number, y: number, radius: number, n: number, w: number, delay = 0, life = 300): void {
  const spin = rand(0, 6);
  for (let i = qty(fx, n); i > 0; i--) {
    const a = spin + (i / n) * Math.PI * 2 + rand(-0.25, 0.25), r = radius * rand(0.7, 1.1);
    thunder(fx, { x, y }, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.42 }, w, { delay: delay + i * 9, life, forks: 1, depth: fx.depthGround + 2 });
  }
}

/** Lưới sét ôm quanh thân mục tiêu. */
export function cage(fx: FightFx, x: number, y: number, r: number, w: number, delay = 0): void {
  for (let i = qty(fx, 3); i > 0; i--) {
    const a = rand(0, 6.28), b = a + rand(1.6, 2.6);
    thunder(fx, { x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r }, { x: x + Math.cos(b) * r * 0.7, y: y + Math.sin(b) * r }, w, { delay: delay + i * 55, life: 170, forks: 0 });
  }
}

// ------------------------------------------------------------------ nước

/** Giọt nước văng, có viền nên rõ trên nền sáng. */
export function drops(fx: FightFx, x: number, y: number, n: number, h: number, angle: number, spread: number, delay = 0, speed = 3.2): void {
  sparks(fx, x, y, n, h * speed, [0xffffff, 0xcff6ff], { tex: texDrop(fx.scene), size: h / 300, angle, spread, gravity: h * 9, life: 520, additive: false, delay });
}

/** Vòng sóng bạc đầu dựng lên từ đất rồi đổ ra ngoài. */
export function crests(fx: FightFx, x: number, groundY: number, h: number, n: number, radius: number, delay = 0, life = 620): void {
  const key = texCrest(fx.scene);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a) * 0.4, dir = cx >= 0 ? 1 : -1;
    const s = (h / 320) * rand(0.85, 1.1) * (0.85 + 0.25 * Math.sin(a)), l = life * rand(0.9, 1.1);
    sprite(fx, key, x, groundY, 0xffffff, l, (im, u) => {
      const e = easeOut(u), up = Math.sin(Math.PI * clamp01(u * 1.02) ** 0.62);
      im.setPosition(x + cx * radius * (0.35 + 0.75 * e), groundY + cy * radius * (0.35 + 0.75 * e) + h * 0.03);
      im.setScale(dir * s * (0.8 + 0.35 * e), s * up).setRotation(dir * 0.35 * u * u).setAlpha(clamp01((1 - u) * 4));
    }, { additive: false, delay: delay + rand(0, 40), depth: groundY + cy * radius + (cy >= 0 ? 3 : -3) }).setOrigin(0.5, 0.99);
  }
}

/** Gợn nước trên đất: các lưỡi bọt rời đuổi nhau loang ra, không phải vòng tròn kín. */
export function ripple(fx: FightFx, x: number, y: number, radius: number, delay = 0, life = 420): void {
  const g = fx.scene.add.graphics().setDepth(fx.depthGround + 2), spin = rand(0, 6);
  const arcs = Array.from({ length: 7 }, (_, i) => ({ a: spin + i * 0.9 + rand(-0.2, 0.2), len: rand(0.55, 1.15), r: rand(0.8, 1.04), w: rand(0.6, 1.2) }));
  fx.add([g], life, (u) => {
    const r = radius * (0.2 + 0.8 * easeOut(u)), w = radius * 0.036 * (1 - u) ** 0.7, turn = u * 0.7;
    g.clear().setAlpha(clamp01((1 - u) * 2.2));
    for (const s of arcs) {
      const pts = Array.from({ length: 11 }, (_, i) => { const a = s.a + turn + (s.len * i) / 10; return { x: x + Math.cos(a) * r * s.r, y: y + Math.sin(a) * r * s.r * 0.42 }; });
      for (const [k, color] of [[1.7, WATER.deep], [0.8, WATER.foam]] as const) strip(g, pts, (t) => w * s.w * k * Math.sin(Math.PI * t ** 1.4), color, 1);
    }
  }, delay);
}

/** Các lọn nước quay quanh trục đứng (vòi rồng), vẽ tách nửa sau và nửa trước. `radiusAt(v)`: bán kính ở độ cao v 0..1. */
export function whirl(fx: FightFx, x: number, groundY: number, height: number, radiusAt: (v: number) => number, life: number, delay: number): void {
  const back = fx.scene.add.graphics().setDepth(groundY - 3), front = fx.scene.add.graphics().setDepth(groundY + 5);
  const n = fx.reduced ? 8 : qty(fx, 26);
  const arcs = Array.from({ length: n }, (_, i) => ({ v: (i + 0.5) / n, a: i * 2.4, len: rand(2, 3.4), w: rand(0.009, 0.024) * height, sp: rand(0.012, 0.018), c: [WATER.foam, WATER.jade, WATER.foam, WATER.pale][i % 4] }));
  fx.add([back, front], life, (u) => {
    const t = u * life, grow = easeOut(clamp01(t / 240)), out = clamp01((1 - u) * 4), flare = 1 + 1.1 * (1 - out);
    back.clear(); front.clear();
    for (const s of arcs) {
      const v = (s.v + t * 0.00016) % 1, y = groundY - v * height * grow, r = radiusAt(v) * flare * (0.94 + 0.08 * Math.sin(t * 0.02 + s.a)), a0 = s.a + t * s.sp;
      const sway = Math.sin(t * 0.009 + v * 3) * height * 0.035 * v;
      for (const g of [back, front]) {
        const run: Pt[] = [];
        const flush = () => {
          if (run.length > 1) {
            const w = (q: number) => s.w * out * Math.max(0.08, Math.sin(Math.PI * q));
            strip(g, run, (q) => w(q) + height * 0.006, WATER.ink, 0.85);
            strip(g, run, w, g === back ? WATER.jade : s.c, 1);
          }
          run.length = 0;
        };
        for (let i = 0; i <= 12; i++) {
          const a = a0 + (s.len * i) / 12, inFront = Math.sin(a) >= 0;
          if (inFront === (g === front)) run.push({ x: x + sway + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.3 - (i / 12) * height * 0.05 });
          else flush();
        }
        flush();
      }
    }
  }, delay);
}

/** Bọt nước trên đất bị cuốn xoáy vào tâm. */
export function drain(fx: FightFx, x: number, y: number, radius: number, h: number, ms: number, n: number, delay = 0): void {
  const key = texDrop(fx.scene);
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rand(0, 6.28), r = radius * rand(0.8, 1.35), l = rand(260, 420), k = (h / 700) * rand(0.6, 1.3);
    sprite(fx, key, x, y, 0xffffff, l, (im, u) => {
      const q = r * (1 - u * u * 0.9), b = a + 2.4 * u, dx = -Math.cos(b) - Math.sin(b), dy = (-Math.sin(b) + Math.cos(b)) * 0.42;
      im.setPosition(x + Math.cos(b) * q, y + Math.sin(b) * q * 0.42 - h * 0.12 * u * u).setRotation(Math.atan2(dy, dx)).setScale(k * (1.4 - 0.5 * u), k).setAlpha(envelope(u, 0.2, 0.25));
    }, { additive: false, delay: delay + rand(0, Math.max(1, ms - l)), depth: fx.depthGround + 3 });
  }
}

/** Gọi `fn` mỗi khung trong `ms`, dùng cho vật bám theo khung nhìn. */
export function onView(fx: FightFx, objs: Phaser.GameObjects.GameObject[], ms: number, delay: number, step: (v: Phaser.Geom.Rectangle, u: number, t: number) => void): void {
  fx.add(objs, ms, (u) => step(fx.scene.cameras.main.worldView, u, u * ms), delay);
}

export { at };
