/**
 * Bộ vẽ bóng tối lỏng của Megumi: vũng mực, xúc tu, bóng thú trồi lên từ đất, mắt mở trong bóng.
 * Mảng đen đặc vẽ thường (không cộng sáng), chỉ có viền tím xanh mảnh. Chỉ phần vẽ, không sửa số liệu trận.
 */
import type Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { makeTex, seeded } from '../../vfx/textures';
import { clamp01, easeIn, easeOut, envelope, qty, rand, smoke, sprite } from '../../vfx/kit';

export const INK = 0x07050d;
export const RIM = 0x7257d6;
const INK_CSS = '#07050d';
const RIM_CSS = '#7d61e6';

type P = { x: number; y: number };
/** [x, y] là điểm uốn mềm, [x, y, 1] là góc nhọn. */
type Pt = readonly [number, number, 1?];
export type Beast = 'hound' | 'houndOpen' | 'toad' | 'owl' | 'elephant' | 'deer';

// ------------------------------------------------------------------ texture

function trace(ctx: CanvasRenderingContext2D, pts: readonly Pt[]): void {
  const mid = (a: Pt, b: Pt): P => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 });
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], next = pts[i + 1];
    if (p[2] || !next) ctx.lineTo(p[0], p[1]);
    else {
      const m = next[2] ? { x: next[0], y: next[1] } : mid(p, next);
      ctx.quadraticCurveTo(p[0], p[1], m.x, m.y);
    }
  }
  ctx.closePath();
}

/** Tô mực: viền tím mảnh ở ngoài, ruột đen đặc. */
function inkFill(ctx: CanvasRenderingContext2D, rim = 9): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = RIM_CSS;
  ctx.lineWidth = rim;
  ctx.stroke();
  ctx.fillStyle = INK_CSS;
  ctx.fill();
}

/**
 * Tô mực có viền sống: mép hứng sáng ở phía trên bên trái dày, phía kia mảnh gần như mất, tắt dần xuống `fade`.
 * `path` dựng lại đường bao mỗi lần gọi.
 */
function inkBody(ctx: CanvasRenderingContext2D, path: () => void, dx: number, dy: number, fade: [number, number], body: string | CanvasGradient): void {
  const rim = ctx.createLinearGradient(0, fade[0], 0, fade[1]);
  rim.addColorStop(0, RIM_CSS);
  rim.addColorStop(0.55, '#4a3a92');
  rim.addColorStop(1, INK_CSS);
  ctx.save();
  path();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.clip();
  // Hai lượt ruột lệch nhau, mép nhoè: viền chuyển mềm từ sáng vào đen chứ không thành nét kẻ.
  for (const [k, blur, a] of [[0.55, 7, 0.75], [1, 4, 1]] as const) {
    ctx.save();
    ctx.translate(dx * k, dy * k);
    path();
    ctx.globalAlpha = a;
    ctx.shadowColor = INK_CSS;
    ctx.shadowBlur = blur;
    ctx.fillStyle = body;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

const mirror = (half: readonly Pt[]): Pt[] => [...half, ...half.slice().reverse().map(([x, y, s]): Pt => [512 - x, y, s])];

const NECK: Pt[] = [[40, 520, 1], [84, 400], [70, 372, 1], [120, 330], [112, 296, 1], [160, 240], [196, 178], [178, 44, 1], [244, 138], [276, 40, 1], [306, 152], [350, 186], [440, 212], [494, 232, 1], [486, 262, 1]];
const SHAPES: Record<Beast, Pt[]> = {
  hound: [...NECK, [440, 288], [370, 300], [330, 330], [322, 420], [352, 520, 1]],
  houndOpen: [...NECK, [452, 268, 1], [440, 306, 1], [422, 268, 1], [396, 270, 1], [384, 298, 1], [370, 272, 1], [306, 306, 1], [352, 356, 1], [364, 330, 1], [380, 366, 1], [402, 372, 1], [416, 344, 1], [430, 384, 1], [408, 414], [336, 418], [318, 462], [352, 520, 1]],
  toad: [[24, 520, 1], [36, 400], [96, 300], [140, 262], [150, 188], [214, 172], [262, 208], [276, 250], [350, 258], [488, 322, 1], [420, 344], [330, 346, 1], [430, 362], [476, 420], [440, 520, 1]],
  owl: mirror([[196, 520, 1], [190, 420], [130, 372], [70, 352, 1], [84, 312, 1], [28, 288, 1], [52, 246, 1], [4, 206, 1], [38, 172, 1], [10, 60, 1], [104, 118], [176, 214], [200, 160], [196, 56, 1], [234, 98]]),
  elephant: [[20, 520, 1], [24, 380], [70, 270], [150, 214], [196, 130], [270, 104], [336, 140], [356, 206], [372, 290], [410, 318], [440, 286], [436, 210], [414, 150], [446, 92, 1], [470, 118, 1], [502, 104, 1], [500, 230], [496, 350], [420, 400], [372, 384, 1], [462, 446, 1], [336, 408, 1], [330, 450], [352, 520, 1]],
  deer: [[110, 520, 1], [150, 390], [196, 300], [206, 246], [128, 214, 1], [222, 196], [290, 196], [372, 262], [392, 296], [350, 318], [286, 318], [280, 400], [326, 520, 1]],
};
/** Tâm mắt trên tranh 512; hai mắt cho con nhìn thẳng. */
const EYES: Record<Beast, readonly (readonly [number, number])[]> = {
  hound: [[326, 216]], houndOpen: [[326, 216]], toad: [[206, 214]], owl: [[230, 158], [282, 158]], elephant: [[306, 226]], deer: [[284, 238]],
};

const texBeast = (s: Phaser.Scene, b: Beast) => makeTex(s, `mg-${b}`, 512, 512, (ctx) => {
  if (b === 'deer') {
    // Gạc: nhánh vẽ hai lượt, viền trước ruột sau.
    for (const [color, extra] of [[RIM_CSS, 9], [INK_CSS, 0]] as const) {
      ctx.strokeStyle = color;
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const [w, line] of [
        [20, [236, 206, 206, 140, 214, 70, 250, 16]], [20, [262, 204, 300, 150, 356, 110, 372, 30]],
        [12, [207, 134, 150, 104, 138, 48]], [11, [214, 74, 178, 44, 176, 12]], [12, [306, 144, 372, 150, 424, 104]], [11, [356, 108, 318, 70, 318, 28]],
      ] as const) {
        ctx.lineWidth = w + extra;
        ctx.beginPath();
        ctx.moveTo(line[0], line[1]);
        for (let i = 2; i < line.length; i += 2) ctx.lineTo(line[i], line[i + 1]);
        ctx.stroke();
      }
    }
  }
  // Đầu thú ngả tím than, chân chìm vào đen: các con đứng chồng nhau vẫn tách lớp.
  const lift = ctx.createLinearGradient(0, 40, 0, 440);
  lift.addColorStop(0, '#2b2150');
  lift.addColorStop(0.45, '#17112c');
  lift.addColorStop(1, INK_CSS);
  inkBody(ctx, () => trace(ctx, SHAPES[b]), 6, 9, [120, 420], lift);
  trace(ctx, SHAPES[b]);
  // Vài thớ tím chìm trong ruột cho có khối, không thành mảng phẳng.
  ctx.save();
  ctx.clip();
  const rnd = seeded(b.length * 31 + 5);
  ctx.strokeStyle = 'rgba(114,87,214,0.26)';
  for (let i = 0; i < 9; i++) {
    const x = 90 + rnd() * 270, y = 330 + rnd() * 120;
    ctx.lineWidth = 1.5 + rnd() * 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 30 + rnd() * 20, y + 60, x - 10 + rnd() * 40, 512);
    ctx.stroke();
  }
  if (b === 'elephant') {
    ctx.strokeStyle = 'rgba(125,97,230,0.75)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(236, 176);
    ctx.bezierCurveTo(90, 150, 60, 330, 150, 420);
    ctx.bezierCurveTo(210, 400, 262, 330, 250, 230);
    ctx.stroke();
  }
  ctx.restore();
  // Chân tan vào mực.
  ctx.globalCompositeOperation = 'destination-out';
  const melt = ctx.createLinearGradient(0, 430, 0, 512);
  melt.addColorStop(0, 'rgba(0,0,0,0)');
  melt.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = melt;
  ctx.fillRect(0, 430, 512, 82);
});

/** Vệt mực loang nhìn từ trên: mép lượn sóng, giọt văng quanh. Hai biến thể xoay ngược nhau cho mép động như nước. */
const texBlot = (s: Phaser.Scene, i: number) => makeTex(s, `mg-blot${i & 1}`, 512, 512, (ctx) => {
  const rnd = seeded(41 + (i & 1) * 9), ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  const drops = Array.from({ length: 13 }, () => ({ a: rnd() * 6.283, d: 214 + rnd() * 26, r: 3 + rnd() * 9 }));
  inkBody(ctx, () => {
    ctx.beginPath();
    for (let k = 0; k <= 180; k++) {
      const a = (k / 180) * Math.PI * 2;
      const r = 188 + 13 * Math.sin(a * 3 + ph[0]) + 10 * Math.sin(a * 7 + ph[1]) + 6 * Math.sin(a * 12 + ph[2]);
      ctx.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
    }
    ctx.closePath();
    for (const d of drops) {
      const x = 256 + Math.cos(d.a) * d.d, y = 256 + Math.sin(d.a) * d.d;
      ctx.moveTo(x + d.r, y);
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
    }
  }, 4, 7, [60, 470], INK_CSS);
  // Ánh nước chìm: các cung đứt.
  ctx.strokeStyle = 'rgba(114,87,214,0.3)';
  for (let k = 0; k < 9; k++) {
    const a = rnd() * 6.283;
    ctx.lineWidth = 1.5 + rnd() * 2.5;
    ctx.beginPath();
    ctx.arc(256, 256, 40 + k * 15, a, a + 0.5 + rnd() * 1.1);
    ctx.stroke();
  }
});

/** Vòng gợn mảnh. */
const texRipple = (s: Phaser.Scene) => makeTex(s, 'mg-ripple', 512, 512, (ctx) => {
  for (const [lw, c] of [[15, INK_CSS], [5, RIM_CSS]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(256, 256, 240, 0, Math.PI * 2);
    ctx.stroke();
  }
});

/** Một con mắt xếch, tròng khe dọc. */
const texEye = (s: Phaser.Scene) => makeTex(s, 'mg-eye', 128, 64, (ctx) => {
  ctx.beginPath();
  ctx.moveTo(6, 16);
  ctx.quadraticCurveTo(78, 2, 122, 42);
  ctx.quadraticCurveTo(52, 66, 6, 16);
  ctx.strokeStyle = RIM_CSS;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#efe9ff';
  ctx.fill();
  ctx.fillStyle = INK_CSS;
  ctx.beginPath();
  ctx.ellipse(70, 31, 6, 19, 0, 0, Math.PI * 2);
  ctx.fill();
});

/** Ấn Mười Bóng: vành mực với mười vuốt cong chĩa vào trong. */
const texSeal = (s: Phaser.Scene) => makeTex(s, 'mg-seal', 512, 512, (ctx) => {
  ctx.translate(256, 256);
  for (const [lw, c] of [[34, RIM_CSS], [25, INK_CSS]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, 216, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    ctx.save();
    ctx.rotate((i / 10) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(-34, -212);
    ctx.quadraticCurveTo(-26, -140, 26, -98);
    ctx.quadraticCurveTo(12, -150, 30, -212);
    ctx.closePath();
    inkFill(ctx, 8);
    ctx.restore();
  }
});

const texDrop = (s: Phaser.Scene) => makeTex(s, 'mg-drop', 32, 32, (ctx) => {
  ctx.beginPath();
  ctx.arc(16, 16, 11, 0, Math.PI * 2);
  inkFill(ctx, 5);
});

// ------------------------------------------------------------------ hình

/** Dải mực thon một đầu: viền tím rồi ruột đen. */
export function taper(g: Phaser.GameObjects.Graphics, pts: readonly P[], width: (t: number) => number, rim: number, alpha = 1): void {
  const n = pts.length - 1;
  if (n < 1) return;
  for (const [color, more] of [[RIM, rim], [INK, 0]] as const) {
    const L: P[] = [], R: P[] = [];
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = width(i / n) / 2 + more;
      L.push({ x: pts[i].x - (dy / d) * w, y: pts[i].y + (dx / d) * w });
      R.push({ x: pts[i].x + (dy / d) * w, y: pts[i].y - (dx / d) * w });
    }
    g.fillStyle(color, alpha).fillPoints([...L, ...R.reverse()] as Phaser.Math.Vector2[], true);
  }
}

export interface PoolOpts { delay?: number; grow?: number; shrink?: number; alpha?: number; depth?: number }

/** Hai lớp vệt mực xoay ngược nhau trong một khung ép dẹt. */
export function poolBody(fx: FightFx, x: number, y: number, depth = fx.depthGround + 1): { c: Phaser.GameObjects.Container; pose(radius: number, t: number, alpha: number): void } {
  const c = fx.scene.add.container(x, y).setDepth(depth);
  const a = fx.scene.add.image(0, 0, texBlot(fx.scene, 0)), b = fx.scene.add.image(0, 0, texBlot(fx.scene, 1));
  c.add([a, b]);
  return {
    c,
    pose(radius, t, alpha) {
      const s = radius / 200;
      c.setScale(s, s * 0.4).setAlpha(alpha);
      a.setRotation(t * 0.0006).setScale(1 + 0.04 * Math.sin(t * 0.006));
      b.setRotation(-t * 0.0008).setScale(0.98 + 0.05 * Math.sin(t * 0.005 + 2));
    },
  };
}

/** Vũng bóng loang ra rồi rút lại. */
export function pool(fx: FightFx, x: number, y: number, radius: number, life: number, o: PoolOpts = {}): void {
  const { grow = 220, shrink = 320 } = o;
  const p = poolBody(fx, x, y, o.depth);
  fx.add([p.c], life, (u) => {
    const ms = u * life;
    p.pose(Math.max(1, radius * easeOut(clamp01(ms / grow)) * (1 - easeIn(clamp01((ms - life + shrink) / shrink)))), ms, o.alpha ?? 0.94);
  }, o.delay ?? 0);
}

/** Vòng gợn lan trên đất. */
export function ripple(fx: FightFx, x: number, y: number, radius: number, life: number, delay = 0, alpha = 0.9): void {
  sprite(fx, texRipple(fx.scene), x, y, 0xffffff, life, (im, u) => {
    const s = (radius / 240) * (0.15 + 0.85 * easeOut(u));
    im.setScale(s, s * 0.4).setAlpha(alpha * (1 - u) ** 1.2);
  }, { delay, additive: false, depth: fx.depthGround + 2 });
}

/** Cụm xúc tu bật lên từ đất, uốn rồi chìm xuống. Cả cụm chỉ tốn một hình. */
export function tendrils(fx: FightFx, x: number, y: number, n: number, spread: number, height: number, life: number, o: { delay?: number; depth?: number; curl?: number } = {}): void {
  const g = fx.scene.add.graphics().setDepth(o.depth ?? y + 3);
  const count = Math.max(2, qty(fx, n));
  const list = Array.from({ length: count }, (_, i) => {
    const k = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
    return { x: x + k * spread + rand(-0.1, 0.1) * spread, y: y + (1 - k * k) * spread * 0.16 * (i % 2 ? 1 : -1), h: height * rand(0.55, 1.05) * (1 - 0.25 * k * k), lean: k * 0.5 + rand(-0.2, 0.2), ph: rand(0, 6), late: rand(0, 0.12) };
  });
  fx.add([g], life, (u) => {
    g.clear();
    for (const r of list) {
      const v = clamp01((u - r.late) / (1 - r.late));
      const up = v < 0.25 ? easeOut(v / 0.25) : 1 - easeIn(clamp01((v - 0.5) / 0.5));
      const len = r.h * up;
      if (len < 3) continue;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const t = i / 10;
        return { x: r.x + (r.lean * t + (o.curl ?? 0.34) * t * t * Math.sin(r.ph + v * 7 + t * 3.2)) * len, y: r.y - len * t * (1 - 0.12 * t) };
      });
      taper(g, pts, (t) => height * 0.13 * (1 - t) ** 0.8 * (0.5 + 0.5 * up), Math.max(0.8, height * 0.009));
    }
  }, o.delay ?? 0);
}

/** Dải bóng chảy sát đất từ A tới B, đầu đi trước, đuôi rút theo. */
export function stream(fx: FightFx, x0: number, y0: number, x1: number, y1: number, width: number, life: number, delay = 0): void {
  const g = fx.scene.add.graphics().setDepth(fx.depthGround + 1.5);
  const bend = Math.min(width * 0.35, Math.hypot(x1 - x0, y1 - y0) * 0.1);
  fx.add([g], life, (u) => {
    g.clear();
    const head = easeOut(clamp01(u / 0.5)), tail = easeIn(clamp01((u - 0.45) / 0.55));
    if (head - tail < 0.02) return;
    const pts = Array.from({ length: 17 }, (_, i) => {
      const t = tail + ((head - tail) * i) / 16;
      return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + Math.sin(t * 7 - u * 9) * bend * Math.sin(t * Math.PI) };
    });
    taper(g, pts, (t) => width * Math.max(0.02, Math.sin(t ** 1.3 * Math.PI)) ** 0.8 * (1 - 0.5 * u), Math.max(1, width * 0.06), 0.95);
  }, delay);
}

/** Một cặp mắt hé mở trong bóng rồi khép lại. `size`: bề ngang một mắt. */
export function eyes(fx: FightFx, x: number, y: number, size: number, life: number, delay = 0, depth = fx.depthGround + 3): void {
  const key = texEye(fx.scene), s = size / 128;
  const L = fx.img(key, x - size * 0.72, y, 0xffffff, false, depth), R = fx.img(key, x + size * 0.72, y, 0xffffff, false, depth).setFlipX(true);
  const blink = rand(0.45, 0.65);
  fx.add([L, R], life, (u) => {
    const open = clamp01(u / 0.12) * clamp01((1 - u) / 0.12) * clamp01(Math.abs(u - blink) / 0.035);
    for (const e of [L, R]) e.setScale(s, s * open);
  }, delay);
}

export interface BeastOpts { delay?: number; rise?: number; hold?: number; sink?: number; depth?: number; alpha?: number; toX?: number; bite?: number }

/** Khói bóng mềm quanh chân thú: một lớp tím than phía sau cho có chiều sâu, một lớp đen phía trước che đường đất. */
export function shade(fx: FightFx, x: number, y: number, size: number, life: number, depth: number, delay = 0): void {
  smoke(fx, x, y - size * 0.1, 3, size * 0.75, 0x3b2d6b, { delay, spread: size * 0.4, rise: size * 0.28, life, alpha: 0.5, depth: depth - 0.05 });
  smoke(fx, x, y, 4, size * 0.55, 0x0c0817, { delay, spread: size * 0.42, rise: size * 0.14, life, alpha: 0.8, depth: depth + 0.2 });
}

/** Bóng thú trồi lên khỏi mặt đất (cắt đúng đường đất), mở mắt, rồi chìm xuống. `size`: chiều cao tranh. */
export function beast(fx: FightFx, kind: Beast, x: number, y: number, size: number, facing: 1 | -1, o: BeastOpts = {}): void {
  const { rise = 200, hold = 300, sink = 260, toX = x } = o, life = rise + hold + sink, s = size / 512, depth = o.depth ?? y - 1;
  const im = fx.img(texBeast(fx.scene, kind), x, y, 0xffffff, false, depth).setOrigin(0.5, 1).setFlipX(facing < 0);
  const lit = EYES[kind].map(([ex, ey], i) => ({ ex, ey, im: fx.img(texEye(fx.scene), x, y, 0xffffff, false, depth + 0.1).setFlipX(facing < 0 !== (i === 1)) }));
  const bite = o.bite;
  let open = false;
  // Vũng bóng đi theo chân thú, che đường cắt.
  const foot = poolBody(fx, x, y);
  const shut = bite === undefined ? '' : texBeast(fx.scene, 'houndOpen');
  fx.add([foot.c, im, ...lit.map((e) => e.im)], life, (u) => {
    const ms = u * life;
    const up = ms < rise ? easeOut(ms / rise) : 1 - easeIn(clamp01((ms - rise - hold) / sink));
    if (bite !== undefined && !open && ms >= bite) {
      open = true;
      im.setTexture(shut);
    }
    const px = x + (toX - x) * u * u * (3 - 2 * u), wob = 1 + 0.018 * Math.sin(ms * 0.02);
    im.setPosition(px, y + size * (1 - up)).setScale(s * wob, s).setAlpha(o.alpha ?? 1).setCrop(0, 0, 512, Math.max(1, 512 * up));
    foot.c.setPosition(px - facing * size * 0.06, y);
    foot.pose(Math.max(1, size * 0.52 * Math.min(1, up * 1.6)), ms, 1);
    const wide = clamp01((ms - rise * 0.55) / 70) * clamp01((life - ms) / 80);
    for (const e of lit) {
      const ey = y + size * (1 - up) - (512 - e.ey) * s;
      e.im.setPosition(px + facing * (e.ex - 256) * s * wob, ey).setScale(s * 0.42, s * 0.5 * wide).setVisible(ey < y - 4);
    }
  }, o.delay ?? 0);
}

/** Giọt mực văng rồi rơi. */
export function drops(fx: FightFx, x: number, y: number, n: number, speed: number, size: number, delay = 0, up = 0.9): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const a = -Math.PI / 2 + rand(-up, up), v = speed * rand(0.4, 1.1), vx = Math.cos(a) * v, vy = Math.sin(a) * v, k = (size / 22) * rand(0.4, 1.1), life = rand(320, 560);
    sprite(fx, texDrop(fx.scene), x, y, 0xffffff, life, (im, u) => {
      const t = (u * life) / 1000;
      im.setPosition(x + vx * t, y + vy * t + speed * 2.1 * t * t).setRotation(Math.atan2(vy + speed * 4.2 * t, vx)).setScale(k * (1.35 - 0.4 * u), k * (1 - 0.6 * u)).setAlpha(clamp01((1 - u) * 4));
    }, { additive: false, delay });
  }
}

/** Ấn Mười Bóng dựng sau lưng: hiện mờ, tới `turnAt` thì xoay đúng một nấc rồi tan. */
export function seal(fx: FightFx, x: number, y: number, size: number, life: number, turnAt: number, delay: number, depth: number): void {
  const s = size / 512, notch = (Math.PI * 2) / 10;
  const ring = fx.img(texSeal(fx.scene), x, y, 0xffffff, false, depth), eye = fx.img(texEye(fx.scene), x, y, 0xffffff, false, depth);
  fx.add([ring, eye], life, (u) => {
    const ms = u * life, k = clamp01((ms - turnAt) / 130), snap = k >= 1 ? 1 : easeOut(k) * (1 + 0.35 * Math.sin(k * Math.PI));
    const a = envelope(u, 0.2, 0.25);
    ring.setRotation(notch * snap).setScale(s * (0.9 + 0.1 * easeOut(clamp01(u * 3)))).setAlpha(0.9 * a);
    eye.setScale(s * 1.35, s * 1.5 * clamp01((ms - turnAt + 40) / 90)).setAlpha(a);
  }, delay);
}

/** Cầu Bóng đang bay: khối mực đặc biến dạng, đuôi nhỏ giọt. `h`: chiều cao tướng. */
export function shadowOrb(fx: FightFx, x: number, y: number, toX: number, toY: number, travel: number, h: number): void {
  const g = fx.scene.add.graphics().setDepth(4700), life = Math.max(60, travel), r = h * 0.12;
  const dx = toX - x, dy = toY - y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  fx.add([g], life, (u) => {
    g.clear();
    const tail = Math.min(h * 0.75, len * u);
    const pts = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10, d = len * u - tail * (1 - t), w = Math.sin(t * 6 + u * 16) * r * 0.55 * (1 - t);
      return { x: x + (dx / len) * d + nx * w, y: y + (dy / len) * d + ny * w };
    });
    taper(g, pts, (t) => r * 1.7 * t ** 1.3, 1.6);
    const p = pts[10], rot = Math.atan2(dy, dx);
    for (const [c, k] of [[RIM, 2], [INK, 0]] as const) {
      const blob = Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2, q = r * (1 + 0.13 * Math.sin(a * 3 + u * 20) + 0.08 * Math.sin(a * 5 - u * 27)) + k;
        return { x: p.x + Math.cos(a + rot) * q, y: p.y + Math.sin(a + rot) * q };
      });
      g.fillStyle(c, 1).fillPoints(blob as Phaser.Math.Vector2[], true);
    }
    // Khe mắt trong khối bóng.
    g.fillStyle(0xefe9ff, 1).fillEllipse(p.x + (dx / len) * r * 0.35, p.y - r * 0.12, r * 0.75, r * 0.26);
  });
}

/** Mọi tranh mực, để vẽ sẵn trước trận (heroes/warmArt.ts). */
export const warmInk = (): ((s: Phaser.Scene) => unknown)[] => [
  ...(['hound', 'houndOpen', 'toad', 'owl', 'elephant', 'deer'] as const).map((b) => (s: Phaser.Scene) => texBeast(s, b)),
  (s) => texBlot(s, 0), (s) => texBlot(s, 1), texRipple, texEye, texSeal, texDrop,
];
