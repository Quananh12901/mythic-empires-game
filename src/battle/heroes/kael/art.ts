/**
 * Hình riêng của Kael. Tranh Gemini: đầu và thân rồng lửa, nắm đấm lửa, pháp tướng lửa, lửa bùng, vòng lửa.
 * Vẽ bằng code: nón khí nén, vòng nén, vệt tay, bóng nắm đấm, vảy, sừng, phiến đá, lưỡi lửa.
 * Vẽ sẵn màu và viền tối để vẫn rõ trên nền cỏ sáng khi hoà thường; hoà cộng chỉ dùng làm điểm nhấn.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];

const INK = '#24060a';
const HOT = '#ff8a24';
const GOLD = '#ffd873';

const grad = (c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, string])[]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [at, col] of stops) g.addColorStop(at, col);
  return g;
};

const poly = (c: Ctx, pts: readonly P[]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

/** Đường khép kín mềm đi qua giữa các cạnh. */
const smooth = (c: Ctx, pts: readonly P[]) => {
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = pts.length, s = mid(pts[n - 1], pts[0]);
  c.beginPath();
  c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  c.closePath();
};

/** Lưỡi nhọn cong từ gốc (x, y) tới ngọn: lọn bờm, sừng, móng, vệt cào. */
const lick = (c: Ctx, x: number, y: number, cx: number, cy: number, tx: number, ty: number, w: number) => {
  const a = Math.atan2(cy - y, cx - x) + Math.PI / 2, dx = Math.cos(a) * w, dy = Math.sin(a) * w;
  c.beginPath();
  c.moveTo(x + dx, y + dy);
  c.quadraticCurveTo(cx + dx * 0.8, cy + dy * 0.8, tx, ty);
  c.quadraticCurveTo(cx - dx * 0.5, cy - dy * 0.5, x - dx, y - dy);
  c.closePath();
};

const inked = (c: Ctx, fill: string | CanvasGradient, line = 5) => {
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(40,7,11,.85)';
  c.lineWidth = line * 0.62;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
};

// ------------------------------------------------------------------ rồng

/**
 * Rồng lửa (tools/cut_skill_art.py): đầu há miệng, đầu nghiến răng cắt cùng khung, và dải thân quay đầu sang phải.
 * `neckX`, `neckY`: chỗ cổ nối vào thân, theo tỉ lệ khung đầu. `w`: bề ngang khung đầu, px.
 */
export const DRAGON = { open: 'fxart-dragon_open', shut: 'fxart-dragon_shut', body: 'fxart-dragon_body', w: 615, neckX: 0.3, neckY: 0.66 } as const;

/** Nắm đấm lửa của pháp tướng (tools/cut_skill_art.py). `tipX`: chỗ đầu nắm đấm theo bề ngang. */
export const FIRE_FIST = { key: 'fxart-fire_fist', h: 150, tipX: 0.9 } as const;

/**
 * Pháp tướng lửa: bốn dáng xếp 2×2 trong một tấm, chồng khít ở thắt lưng. 0 thủ thế gầm, 1 đấm tay xa, 2 đấm tay gần, 3 kéo tay gần ra sau lấy đà.
 * `fists`, `shoulders` (vai của tay đang vung), `mouth`: lệch so với thắt lưng, px của tấm tranh, khi quay phải.
 */
export const GIANT = {
  w: 680, h: 515, waistX: 330, waistY: 317,
  fists: [[145, -112], [244, -46], [300, 29], [-128, -13]],
  shoulders: [[0, -140], [100, -127], [50, -142], [-70, -150]],
  mouth: [92, -186],
} as const;

/** Khoá tranh pháp tướng, đã chia sẵn bốn khung `g0`…`g3`. Chưa tải được tranh thì trả null. */
export function fireGiant(s: Phaser.Scene): string | null {
  const key = 'fxart-fire_giant';
  if (!s.textures.exists(key)) return null;
  const t = s.textures.get(key);
  if (!t.has('g0')) for (let i = 0; i < 4; i++) t.add(`g${i}`, 0, (i % 2) * GIANT.w, Math.floor(i / 2) * GIANT.h, GIANT.w, GIANT.h);
  return key;
}

/** Bụi lửa phụt lên từ đất. `footX`, `footY`: chân lửa, px của tranh. */
export const FIRE_BURST = { key: 'fxart-fire_burst', w: 596, h: 445, footX: 298, footY: 436 } as const;

/** Vòng lửa nằm trên đất nhìn nghiêng. `midX`, `midY`: tâm vòng, `radius`: bán kính ngang, px của tranh. */
export const FIRE_RING = { w: 768, h: 450, midX: 378, midY: 273, radius: 303 } as const;

/** Khoá tranh vòng lửa, đã chia sẵn nửa xa `back` và nửa gần `front` để tướng đứng lọt giữa vòng. Chưa tải được tranh thì trả null. */
export function fireRing(s: Phaser.Scene): string | null {
  const key = 'fxart-fire_ring';
  if (!s.textures.exists(key)) return null;
  const t = s.textures.get(key);
  if (!t.has('back')) {
    t.add('back', 0, 0, 0, FIRE_RING.w, FIRE_RING.midY);
    t.add('front', 0, 0, FIRE_RING.midY, FIRE_RING.w, FIRE_RING.h - FIRE_RING.midY);
  }
  return key;
}

// ------------------------------------------------------------------ nắm đấm

/** Lớp màu của một nét chổi: màu, bề rộng so với cả nét, số sợi, cỡ sợi, độ đậm. */
type Coat = readonly [color: string, spread: number, strands: number, size: number, alpha: number];
const EMBER_COATS: readonly Coat[] = [
  ['#24060a', 1.12, 34, 9, 0.5], ['#6d100d', 1, 46, 7, 0.6], ['#c42a10', 0.82, 54, 5.5, 0.62], ['#ff6a1c', 0.54, 44, 4.4, 0.6], ['#ffb84a', 0.26, 20, 3.2, 0.7], ['#fff0c2', 0.08, 7, 2.2, 0.8],
];

/**
 * Nét chổi nhiều sợi chạy theo `path(t)`. `width(t)` là nửa bề rộng; `lean` đẩy các lớp nóng về một mép (−1..1),
 * nên mép đó sáng gắt còn mép kia xơ và tối dần.
 */
const brush = (c: Ctx, seed: number, path: (t: number) => P, width: (t: number) => number, coats: readonly Coat[] = EMBER_COATS, lean = 0) => {
  const rnd = seeded(seed), N = 22;
  c.lineCap = 'butt';
  for (const [color, spread, strands, size, alpha] of coats) {
    c.strokeStyle = color;
    for (let i = 0; i < strands; i++) {
      const off = (rnd() + rnd() - 1) * spread + lean * (1 - spread), t0 = rnd() ** 2 * 0.45, t1 = 1 - rnd() ** 2 * 0.3 * spread, wob = rnd() * 6;
      let prev: P | null = null;
      for (let j = 0; j <= N; j++) {
        const t = t0 + ((t1 - t0) * j) / N, p = path(t), q = path(Math.min(1, t + 0.01)), r = path(Math.max(0, t - 0.01));
        const dx = q[0] - r[0], dy = q[1] - r[1], d = Math.hypot(dx, dy) || 1, w = width(t) * (off + 0.05 * Math.sin(t * 9 + wob));
        const now: P = [p[0] - (dy / d) * w, p[1] + (dx / d) * w];
        if (prev) {
          c.globalAlpha = alpha * Math.min(1, j / 5);
          c.lineWidth = 0.6 + size * Math.sin((Math.PI * j) / N) ** 0.6;
          c.beginPath();
          c.moveTo(prev[0], prev[1]);
          c.lineTo(now[0], now[1]);
          c.stroke();
        }
        prev = now;
      }
    }
  }
  c.globalAlpha = 1;
};

/** Nón khí nén, mũi bên phải: ba lớp vỏ cong ôm đầu nắm đấm, đuôi xé sợi. */
export const texCone = (s: Phaser.Scene) => makeTex(s, 'kl-cone', 512, 384, (c) => {
  const shell = (tip: number, open: number, reach: number, w: number, seed: number, coats: readonly Coat[]) => {
    for (const side of [-1, 1]) {
      brush(c, seed + side, (t) => {
        const v = 1 - t; // t = 1 ở mũi
        return [tip - reach * v ** 1.9, 192 + side * open * v ** 0.82];
      }, (t) => w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12))), coats, side * -0.75);
    }
  };
  shell(336, 170, 300, 20, 11, EMBER_COATS.slice(0, 4));
  shell(424, 128, 320, 24, 21, EMBER_COATS.slice(0, 5));
  shell(494, 82, 330, 24, 31, EMBER_COATS);
});

/** Vòng khí nén nhìn nghiêng: mép ngoài sáng gắt, trong xơ ra thành sợi khói đỏ. */
export const texRing = (s: Phaser.Scene) => makeTex(s, 'kl-ring', 224, 512, (c) => {
  for (let k = 0; k < 4; k++) {
    const from = (k * Math.PI) / 2 - 0.35;
    brush(c, 40 + k, (t) => {
      const a = from + t * 2.3;
      return [112 + Math.cos(a) * 84, 256 + Math.sin(a) * 226];
    }, (t) => 15 * (0.15 + 0.85 * Math.sin(Math.PI * t)) * (1 + 0.5 * Math.abs(Math.sin(from + t * 2.3))), EMBER_COATS.map(([col, sp, n, z, a], i) => [col, i < 3 ? sp * 1.5 : sp, Math.round(n * 0.6), z * 0.7, a] as const), -0.85);
  }
});

/** Tay trái: ba vệt vuốt mảnh chụm về nắm đấm (bên phải). Tay phải: một khối sao chổi đặc, xoắn. */
export const texArmL = (s: Phaser.Scene) => makeTex(s, 'kl-armL', 512, 192, (c) => {
  for (const [y0, y1, w] of [[22, 80, 13], [98, 98, 17], [172, 118, 13]]) {
    brush(c, y0, (t) => [14 + 480 * t, y0 + (y1 - y0) * t ** 1.6], (t) => w * (0.15 + 0.85 * t) * Math.min(1, (1 - t) * 12 + 0.2));
  }
});
export const texArmR = (s: Phaser.Scene) => makeTex(s, 'kl-armR', 512, 192, (c) => {
  brush(c, 8, (t) => [10 + 480 * t, 96 + 7 * Math.sin(t * 9)], (t) => 62 * (0.08 + 0.92 * t ** 1.2) * Math.min(1, (1 - t) * 9 + 0.35),
    EMBER_COATS.map(([col, sp, n, z, a]) => [col, sp, Math.round(n * 1.9), z * 1.25, a] as const));
  // dải xoắn quanh cánh tay
  for (let i = 0; i < 4; i++) {
    const x = 456 - i * 84, r = 60 - i * 13;
    brush(c, 90 + i, (t) => [x - 40 * Math.sin(t * Math.PI) - 24 * t, 96 - r + 2 * r * t], (t) => 9 * Math.sin(Math.PI * t), i % 2 ? EMBER_COATS.slice(0, 3) : EMBER_COATS.slice(3));
  }
});

/** Bóng nắm đấm của Bách Liệt Quyền: bốn đốt ngón, viền than, đuôi lửa. */
export const texFist = (s: Phaser.Scene) => makeTex(s, 'kl-fist', 256, 160, (c) => {
  for (const [y, tx, ty] of [[52, 10, 30], [80, 0, 84], [110, 16, 136]] as const) {
    lick(c, 160, y, 90, y, tx, ty, 26);
    c.fillStyle = grad(c, 0, 0, 170, 0, [[0, 'rgba(150,24,12,0)'], [0.6, 'rgba(222,62,20,.85)'], [1, HOT]]);
    c.fill();
  }
  smooth(c, [[130, 36], [190, 24], [232, 34], [246, 60], [246, 104], [228, 134], [178, 142], [128, 126]]);
  inked(c, grad(c, 120, 30, 240, 140, [[0, '#ffb347'], [0.5, '#c93613'], [1, '#5c0f0d']]), 8);
  c.strokeStyle = INK;
  c.lineWidth = 5;
  for (const y of [58, 84, 109]) {
    c.beginPath();
    c.moveTo(246, y); c.quadraticCurveTo(212, y - 5, 186, y + 1);
    c.stroke();
  }
  c.strokeStyle = GOLD;
  c.lineWidth = 6;
  for (const y of [44, 71, 97, 121]) {
    c.beginPath();
    c.arc(230, y, 10, -1.3, 1.1);
    c.stroke();
  }
});

// ------------------------------------------------------------------ mảnh văng, đất, lửa

export const texScale = (s: Phaser.Scene) => makeTex(s, 'kl-scale', 64, 72, (c) => {
  smooth(c, [[32, 2], [58, 14], [58, 40], [32, 74], [6, 40], [6, 14]]);
  inked(c, grad(c, 10, 6, 54, 66, [[0, '#ffcf6a'], [0.35, '#d9481a'], [1, '#5a0f10']]), 5);
  c.strokeStyle = 'rgba(255,226,150,.8)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(18, 16); c.quadraticCurveTo(28, 34, 31, 56);
  c.stroke();
});

export const texHorn = (s: Phaser.Scene) => makeTex(s, 'kl-horn', 128, 56, (c) => {
  lick(c, 14, 36, 70, 44, 124, 6, 14);
  inked(c, grad(c, 0, 0, 128, 0, [[0, '#4a1712'], [0.5, '#c79a62'], [1, '#fff3d4']]), 5);
});

/** Phiến đá trồi nghiêng, chân đỏ than. Neo ở đáy ảnh. */
export const texSlab = (s: Phaser.Scene, i: number) => makeTex(s, `kl-slab${i % 3}`, 144, 192, (c) => {
  const rnd = seeded(700 + (i % 3) * 31);
  const tip = 40 + rnd() * 64;
  const L: P = [18 + rnd() * 10, 188], R: P = [118 + rnd() * 10, 188], A: P = [tip, 8 + rnd() * 20], B: P = [tip + 26, 26 + rnd() * 26], C: P = [122, 96 + rnd() * 26], D: P = [22, 104 + rnd() * 24];
  poly(c, [L, D, A, B, C, R]);
  inked(c, grad(c, 0, 10, 0, 190, [[0, '#8b6a55'], [0.45, '#4d3029'], [0.8, '#7a1f10'], [1, '#ff8a2a']]), 7);
  poly(c, [B, C, R, [74, 188], [tip + 8, 90]]);
  c.fillStyle = 'rgba(20,6,8,.45)';
  c.fill();
  c.strokeStyle = 'rgba(255,214,160,.7)';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(D[0] + 5, D[1]); c.lineTo(A[0] + 2, A[1] + 5); c.lineTo(B[0], B[1] + 3);
  c.stroke();
  c.strokeStyle = '#ff7a20';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(60, 188); c.lineTo(52 + rnd() * 20, 150); c.lineTo(70, 126); c.lineTo(62 + rnd() * 14, 96);
  c.stroke();
});

/** Lưỡi lửa than nhiều lọn, viền đỏ sẫm; chân ở đáy ảnh. */
export const texFire = (s: Phaser.Scene, i: number) => makeTex(s, `kl-fire${i % 3}`, 160, 240, (c) => {
  const seed = 900 + (i % 3) * 7, rnd = seeded(seed);
  for (let k = 0; k < 5; k++) {
    const side = (k - 2) * 15, tall = 214 - Math.abs(k - 2) * 46 - rnd() * 24, sway = 16 + rnd() * 16, ph = rnd() * 6;
    brush(c, seed + k, (t) => [80 + side * (1 - t * 0.4) + sway * Math.sin(t * 4.2 + ph) * t, 226 - tall * t], (t) => 25 * (1 - t) ** 0.75 * (0.6 + 1.5 * t * (1 - t)) + 1);
  }
});
