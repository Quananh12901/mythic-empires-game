/**
 * Hình vẽ riêng của Kael: đầu rồng có hàm rời, thân rồng dài, nón khí nén, vệt tay, móng cào, vảy, sừng, phiến đá, lửa than.
 * Vẽ sẵn màu và viền tối để vẫn rõ trên nền cỏ sáng khi hoà thường; hoà cộng chỉ dùng làm điểm nhấn.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];

const INK = '#24060a';
const BLOOD = '#7a1410';
const EMBER = '#d23a16';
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

/** Vảy lợp ngói phủ một vùng đã cắt (clip). Vảy quay đuôi về bên trái. */
const scaleField = (c: Ctx, x0: number, y0: number, x1: number, y1: number, r: number) => {
  for (let row = 0, y = y0; y < y1; y += r * 0.82, row++) {
    for (let x = x1 + (row % 2) * r * 0.75; x > x0; x -= r * 1.5) {
      c.beginPath();
      c.arc(x, y, r, Math.PI * 0.62, Math.PI * 1.38);
      c.strokeStyle = 'rgba(30,4,6,.62)';
      c.lineWidth = r * 0.2;
      c.stroke();
      c.beginPath();
      c.arc(x + r * 0.2, y, r, Math.PI * 0.8, Math.PI * 1.36);
      c.strokeStyle = 'rgba(255,170,70,.55)';
      c.lineWidth = r * 0.11;
      c.stroke();
    }
  }
};

// ------------------------------------------------------------------ rồng

/** Chỗ nối cổ và bản lề hàm, theo tỉ lệ của ảnh đầu rồng. */
export const HEAD = { neckX: 0.3, neckY: 0.45, jawX: 186 / 256, jawY: 121 / 256 } as const;

/** Nét vẽ đầu rồng trong bộ tranh phép có sẵn (khoá 'combat-elements', ô 10). Chưa tải thì chỉ còn nền tự vẽ. */
const inkArt = (s: Phaser.Scene, c: Ctx, alpha: number) => {
  if (!s.textures.exists('combat-elements')) return;
  const f = s.textures.getFrame('combat-elements', 10);
  c.imageSmoothingQuality = 'high';
  c.globalAlpha = alpha;
  c.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, 512, 512);
  c.globalAlpha = 1;
};

const JAW_CLIP: readonly P[] = [[372, 236], [398, 240], [470, 270], [470, 380], [330, 380], [330, 306], [366, 290]];

/** Hàm dưới và khoang miệng, vẽ riêng để đầu rồng ngoạm được. */
export const texJaw = (s: Phaser.Scene) => makeTex(s, 'kl-jaw', 512, 512, (c) => {
  smooth(c, [[352, 214], [404, 226], [424, 262], [432, 296], [444, 300], [440, 330], [418, 350], [388, 348], [376, 316], [340, 296], [330, 250]]);
  inked(c, grad(c, 340, 230, 440, 340, [[0, '#4a0b0c'], [0.55, '#a8260f'], [1, '#e06a1c']]), 7);
  smooth(c, [[384, 232], [414, 244], [424, 290], [430, 310], [414, 316], [396, 280]]);
  c.fillStyle = grad(c, 390, 240, 430, 310, [[0, '#ffe08a'], [0.5, '#ff7a1c'], [1, '#8c1a0c']]);
  c.fill();
  // nanh dưới
  for (const [x, y, h] of [[438, 302, 26], [424, 308, 15], [412, 296, 12]]) {
    lick(c, x, y, x + 4, y - h * 0.5, x + 5, y - h, 5);
    inked(c, '#fff0cf', 3);
  }
  // râu cằm
  for (let i = 0; i < 5; i++) {
    lick(c, 424 - i * 11, 342 - i * 2, 404 - i * 13, 366, 380 - i * 16, 376 + (i % 2) * 14, 6);
    inked(c, i % 2 ? HOT : EMBER, 3);
  }
  c.save();
  poly(c, JAW_CLIP);
  c.clip();
  inkArt(s, c, 0.9);
  c.restore();
});

/** Đầu rồng nhìn ngang, quay phải: sừng ngà, bờm lửa, sọ phủ vảy đỏ than. */
export const texHead = (s: Phaser.Scene) => makeTex(s, 'kl-head', 512, 512, (c) => {
  const rnd = seeded(808);
  // bờm lửa phía sau
  for (let i = 0; i < 24; i++) {
    const k = (i * 0.618) % 1, x = 300 - 90 * Math.sin(k * Math.PI) + rnd() * 30, y = 136 + k * 166;
    const tx = 10 + rnd() * 120, ty = y + (k - 0.45) * 190 - 20 + rnd() * 44;
    lick(c, x, y, (x + tx) / 2 + 20, y - 40 + rnd() * 70, tx, ty, 13 + rnd() * 12);
    inked(c, grad(c, x, y, tx, ty, [[0, '#ffb13c'], [0.35, '#e8481a'], [1, '#6d0f0e']]), 5);
  }
  // sừng
  for (const [x, y, cx, cy, tx, ty, w] of [[372, 142, 300, 128, 288, 54, 11], [336, 134, 236, 112, 198, 30, 14], [300, 176, 268, 150, 256, 124, 8]]) {
    lick(c, x, y, cx, cy, tx, ty, w);
    inked(c, grad(c, x, y, tx, ty, [[0, '#4a1712'], [0.4, '#b98a55'], [1, '#fff1cf']]), 5);
  }
  // sọ và cổ
  const skull: readonly P[] = [
    [494, 188], [500, 208], [484, 226], [446, 222], [408, 230], [386, 246], [380, 282], [344, 292], [286, 296], [220, 316], [160, 318], [126, 290],
    [128, 214], [176, 160], [236, 144], [310, 132], [352, 124], [384, 134], [404, 150], [424, 178], [446, 188], [472, 182],
  ];
  smooth(c, skull);
  inked(c, grad(c, 0, 110, 0, 330, [[0, '#4c0d10'], [0.32, '#a3230f'], [0.7, '#d9541a'], [1, '#f3a63c']]), 8);
  c.save();
  smooth(c, skull);
  c.clip();
  scaleField(c, 70, 120, 372, 340, 17);
  // khối: lưng cổ và gáy tối, má bắt lửa
  c.fillStyle = grad(c, 110, 0, 260, 0, [[0, 'rgba(36,4,8,.75)'], [1, 'rgba(36,4,8,0)']]);
  c.fillRect(0, 0, 512, 512);
  const cheek = c.createRadialGradient(340, 256, 8, 340, 256, 90);
  cheek.addColorStop(0, 'rgba(255,170,60,.55)');
  cheek.addColorStop(1, 'rgba(255,120,30,0)');
  c.fillStyle = cheek;
  c.fillRect(0, 0, 512, 512);
  // mảng tối dưới gò mày, sáng sống mũi
  c.fillStyle = 'rgba(30,2,6,.5)';
  smooth(c, [[350, 172], [420, 172], [446, 196], [420, 214], [360, 212]]);
  c.fill();
  c.strokeStyle = '#ffb860';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(398, 140); c.quadraticCurveTo(424, 176, 488, 190);
  c.stroke();
  c.restore();
  // nanh trên
  for (const [x, h] of [[482, 24], [468, 34], [450, 20], [434, 24], [418, 15]]) {
    lick(c, x, 220, x - 2, 220 + h * 0.5, x - 7, 220 + h, 6);
    inked(c, '#fff3d6', 3);
  }
  inkArt(s, c, 1);
  // mắt
  const eye = c.createRadialGradient(408, 190, 2, 408, 190, 34);
  for (const [at, col] of [[0, '#ffffff'], [0.25, '#ffe58a'], [0.5, 'rgba(255,90,20,.8)'], [1, 'rgba(255,40,10,0)']] as const) eye.addColorStop(at, col);
  c.fillStyle = eye;
  c.fillRect(370, 150, 80, 80);
});

/** Thân rồng trải thẳng, đầu bên phải: đuôi thon, vảy lợp, bụng vàng, bờm lửa dọc lưng, hai cặp móng. */
export const texBody = (s: Phaser.Scene) => makeTex(s, 'kl-body', 1024, 256, (c) => {
  const rnd = seeded(4242);
  const half = (x: number) => 4 + 50 * Math.min(1, (x / 620) ** 0.75) * (x > 900 ? 1 - (x - 900) / 900 : 1);
  const mid = 138;
  // chùm lửa đuôi
  for (let i = 0; i < 7; i++) {
    lick(c, 120, mid, 60, mid - 50 + i * 16, 4 + rnd() * 26, mid - 78 + i * 26, 12);
    inked(c, grad(c, 120, 0, 0, 0, [[0, '#ffb23e'], [0.5, EMBER], [1, BLOOD]]), 5);
  }
  // bờm lưng
  for (let x = 1010; x > 90; x -= 27) {
    const h = half(x), tall = 26 + h * 0.75 + rnd() * 18;
    lick(c, x, mid - h + 6, x - 22, mid - h - tall * 0.7, x - 58 - rnd() * 20, mid - h - tall, 13);
    inked(c, grad(c, 0, mid - h, 0, mid - h - tall, [[0, '#ffc04c'], [0.45, '#ee5418'], [1, '#7a1210']]), 5);
  }
  // chân móng
  for (const x of [420, 800]) {
    for (const back of [1, 0]) {
      const px = x + back * 46, base = mid + half(px) * 0.55;
      smooth(c, [[px - 24, base - 8], [px + 20, base - 8], [px + 30, base + 30], [px + 52, base + 44], [px + 36, base + 60], [px + 2, base + 46]]);
      inked(c, back ? '#5a0f0e' : '#b8300f', 6);
      for (let i = 0; i < 3; i++) {
        lick(c, px + 34 + i * 7, base + 56 - i * 9, px + 56 + i * 6, base + 60 - i * 10, px + 66 + i * 8, base + 74 - i * 13, 6);
        inked(c, '#fff0cc', 3);
      }
    }
  }
  const outline: P[] = [];
  for (let x = 60; x <= 1024; x += 24) outline.push([x, mid - half(x)]);
  for (let x = 1024; x >= 60; x -= 24) outline.push([x, mid + half(x)]);
  poly(c, outline);
  inked(c, grad(c, 0, mid - 54, 0, mid + 54, [[0, '#430a0e'], [0.3, '#a5220f'], [0.62, '#e0591a'], [0.72, '#ffc65a'], [1, '#b56a1e']]), 9);
  c.save();
  poly(c, outline);
  c.clip();
  scaleField(c, 40, mid - 54, 1050, mid + 16, 16);
  // đốt bụng
  for (let x = 1020; x > 60; x -= 19) {
    const h = half(x);
    c.strokeStyle = 'rgba(92,30,8,.8)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, mid + h * 0.36);
    c.quadraticCurveTo(x - 15, mid + h * 0.7, x - 4, mid + h);
    c.stroke();
  }
  // khe nóng giữa lớp vảy
  c.strokeStyle = 'rgba(255,196,84,.85)';
  c.lineWidth = 3;
  for (let i = 0; i < 13; i++) {
    let x = 160 + i * 66, y = mid - 26 + rnd() * 24;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 4; j++) c.lineTo((x += 10 + rnd() * 10), (y += (rnd() - 0.5) * 24));
    c.stroke();
  }
  c.restore();
});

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

/** Ba rãnh móng cào: mép than tối, trong nóng đỏ. Quét từ trên trái xuống dưới phải. */
export const texClaw = (s: Phaser.Scene) => makeTex(s, 'kl-claw', 512, 512, (c) => {
  for (const [ox, oy, k] of [[-86, 56, 0.84], [4, 0, 1], [90, -56, 0.86]]) {
    const p0: P = [256 + ox - 170 * k, 256 + oy - 190 * k], p1: P = [256 + ox + 70 * k, 256 + oy - 60 * k], p2: P = [256 + ox + 130 * k, 256 + oy + 200 * k];
    const at = (t: number): P => [(1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]];
    brush(c, 300 + ox, at, (t) => 25 * k * Math.sin(Math.PI * t) ** 0.8 + 1);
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
