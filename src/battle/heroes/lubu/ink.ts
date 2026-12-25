/**
 * Hình mực của Lữ Bố: thân than đen, mép máu đỏ, sợi than hồng. Vẽ sẵn màu nên dùng hoà thường (additive: false)
 * và vẫn đọc được trên nền cỏ sáng lẫn sân tối. Mọi hình quay mặt sang phải.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

export const BLOOD = 0xc8102e;
export const EMBER = 0xff5a24;
export const COAL = 0x0b0607;

const RED = '#c8102e', HOT = '#ff6a2c', INK = '#0b0607';
type Ctx = CanvasRenderingContext2D;
type P = [number, number];

const poly = (c: Ctx, pts: P[]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};
/** Khối mực: quầng đỏ, mép than hồng, ruột đen. */
const inked = (c: Ctx, path: () => void, rim = 1) => {
  c.lineJoin = 'miter';
  c.miterLimit = 3;
  for (const [w, color, a] of [[20, RED, 0.22], [11, RED, 0.95], [4.5, HOT, 1]] as const) {
    path();
    c.globalAlpha = a;
    c.strokeStyle = color;
    c.lineWidth = w * rim;
    c.stroke();
  }
  c.globalAlpha = 1;
  path();
  c.fillStyle = INK;
  c.fill();
};

/** Nét cọ khổng lồ 768×192: đuôi xơ bên trái, mũi gãy góc bên phải. */
export const texCut = (s: Phaser.Scene) => makeTex(s, 'lb-cut', 768, 192, (c) => {
  const rnd = seeded(11);
  const top: P[] = [], bot: P[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, x = 18 + t * 610, w = 8 + 56 * t ** 0.62;
    top.push([x, 98 - w * 0.86 + (rnd() - 0.5) * 9]);
    bot.push([x, 98 + w * 0.72 + (rnd() - 0.5) * 11]);
  }
  const body: P[] = [...top, [662, 52], [752, 112], [640, 138], ...bot.reverse()];
  inked(c, () => poly(c, body));
  // thớ cọ khô ở đuôi, lộ dần nền phía sau
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46; i++) {
    const y = 34 + rnd() * 124, x = rnd() * 60, len = 90 + rnd() ** 2 * 420;
    const g = c.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.strokeStyle = g;
    c.lineWidth = 0.8 + rnd() * 4.4;
    c.beginPath(); c.moveTo(x, y + (98 - y) * 0.35); c.lineTo(x + len, y); c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 9; i++) {
    const y = 58 + rnd() * 78, x = 170 + rnd() * 180;
    c.strokeStyle = i % 3 ? 'rgba(200,16,46,.75)' : 'rgba(255,106,44,.8)';
    c.lineWidth = 0.8 + rnd() * 1.8;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 200 + rnd() * 190, y + (rnd() - 0.5) * 8); c.stroke();
  }
});

/** Sợi sáng dọc mép dưới nét cọ (trắng, để nhuộm). */
export const texEdge = (s: Phaser.Scene) => makeTex(s, 'lb-edge', 768, 192, (c) => {
  for (const [w, a] of [[16, 0.18], [6, 0.6], [2, 1]]) {
    const g = c.createLinearGradient(40, 0, 760, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, `rgba(255,255,255,${a})`);
    g.addColorStop(1, `rgba(255,255,255,${a})`);
    c.strokeStyle = g;
    c.lineWidth = w;
    c.beginPath(); c.moveTo(20, 104); c.lineTo(330, 141); c.lineTo(640, 140); c.lineTo(754, 112); c.stroke();
  }
});

/** Trăng khuyết mực 512×640: lưỡi quay sang phải, hai đầu nhọn, đuôi xơ, lõi đỏ. */
export const texMoon = (s: Phaser.Scene) => makeTex(s, 'lb-moon', 512, 640, (c) => {
  const rnd = seeded(31);
  const out: P[] = [], inn: P[] = [];
  for (let i = 0; i <= 14; i++) {
    const v = i / 14, y = 26 + v * 588, k = Math.sin(v * Math.PI);
    out.push([90 + 372 * k ** 0.72 + (i % 2 ? 7 : -5), y]);
    if (i && i < 14) inn.push([90 + 205 * k ** 1.15 + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 12]);
  }
  const body: P[] = [...out, ...inn.reverse()];
  inked(c, () => poly(c, body), 1.15);
  // đuôi cọ khô kéo về sau
  for (let i = 0; i < 34; i++) {
    const v = 0.1 + rnd() * 0.8, y = 26 + v * 588, k = Math.sin(v * Math.PI), x = 110 + 210 * k ** 1.15, len = (60 + rnd() * 190) * k;
    const g = c.createLinearGradient(x + 20, 0, x - len, 0);
    const col = i % 4 ? '11,6,7' : '200,16,46';
    g.addColorStop(0, `rgba(${col},.95)`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.strokeStyle = g;
    c.lineWidth = 1 + rnd() * 5;
    c.beginPath(); c.moveTo(x + 20, y); c.lineTo(x - len, y + (v - 0.5) * 34); c.stroke();
  }
  // lõi đỏ gãy khúc dọc lưng trăng
  for (const [w, col] of [[15, 'rgba(200,16,46,.55)'], [7, RED], [2.4, HOT]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    for (let i = 2; i <= 12; i++) {
      const v = i / 14, k = Math.sin(v * Math.PI), x = 100 + 300 * k ** 0.9 + (i % 2 ? 13 : -13), y = 26 + v * 588;
      if (i === 2) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
});

/** Rãnh đất cháy 768×128, thẳng và gãy góc: miệng đen, đáy đỏ. */
export const texRift = (s: Phaser.Scene) => makeTex(s, 'lb-rift', 768, 128, (c) => {
  const rnd = seeded(47);
  // đoạn thẳng dài ngắn không đều, gãy góc
  const mid: P[] = [[6, 62]];
  while (mid[mid.length - 1][0] < 740) {
    const [x, y] = mid[mid.length - 1];
    mid.push([Math.min(762, x + 34 + rnd() * 74), 64 + (y > 64 ? -1 : 1) * (2 + rnd() * 17)]);
  }
  const n = mid.length - 1;
  const w = mid.map((_, i) => (i === n ? 0 : (9 + rnd() * 15) * (1 - 0.45 * (i / n)) * Math.min(1, 0.35 + i * 0.4)));
  const band = (k: number) => [...mid.map(([x, y], i): P => [x, y - w[i] * k]), ...mid.map(([x, y], i): P => [x, y + w[i] * k * 1.15]).reverse()];
  for (let i = 1; i < n; i++) {
    if (rnd() < 0.3) continue;
    const [x, y] = mid[i], d = y > 64 ? 1 : -1, l = 20 + rnd() * 50;
    poly(c, [[x - 6, y], [x + l * 0.6, y + d * (16 + rnd() * 10)], [x + l * 1.5, y + d * (26 + rnd() * 18)], [x + l * 0.5, y + d * 10], [x + 8, y]]);
    c.fillStyle = INK;
    c.fill();
  }
  for (const [k, col] of [[1.2, INK], [0.5, RED], [0.17, HOT]] as const) { poly(c, band(k)); c.fillStyle = col; c.fill(); }
});

/** Đất vỡ quanh chỗ cắm kích 640: nứt thẳng gãy góc, kẽ đỏ. Nhìn từ trên, người gọi ép dẹt. */
export const texShatter = (s: Phaser.Scene) => makeTex(s, 'lb-shatter', 640, 640, (c) => {
  const rnd = seeded(63);
  const lines: { pts: P[]; w: number }[] = [];
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * Math.PI * 2 + (rnd() - 0.5) * 0.2, x = 320, y = 320;
    const pts: P[] = [[x, y]], far = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < far; k++) {
      const d = 46 + rnd() * 34;
      x += Math.cos(a) * d; y += Math.sin(a) * d;
      pts.push([x, y]);
      if (k && rnd() < 0.7) {
        const b = a + (rnd() < 0.5 ? -0.9 : 0.9), l = 34 + rnd() * 50;
        lines.push({ pts: [[x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]], w: 0.5 });
      }
      a += (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.4);
    }
    lines.push({ pts, w: 1 });
  }
  for (const [k, col] of [[1, INK], [0.46, RED], [0.16, HOT]] as const) {
    c.fillStyle = col;
    for (const { pts, w } of lines) {
      const L: P[] = [], R: P[] = [];
      pts.forEach(([x, y], i) => {
        const [nx, ny] = pts[Math.min(i + 1, pts.length - 1)], [px, py] = pts[Math.max(0, i - 1)];
        const d = Math.hypot(nx - px, ny - py) || 1, h = 17 * w * k * (1 - i / (pts.length - 1));
        L.push([x - ((ny - py) / d) * h, y + ((nx - px) / d) * h]);
        R.unshift([x + ((ny - py) / d) * h, y - ((nx - px) / d) * h]);
      });
      poly(c, [...L, ...R]);
      c.fill();
    }
  }
});

/** Mực loang trên đất 512 (tia bắn không đều, giọt rời). */
export const texSplat = (s: Phaser.Scene) => makeTex(s, 'lb-splat', 512, 512, (c) => {
  const rnd = seeded(83);
  c.fillStyle = INK;
  const pts: P[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, r = i % 2 ? 128 + rnd() * 22 : 146 + rnd() ** 3 * 100;
    pts.push([256 + Math.cos(a) * r, 256 + Math.sin(a) * r]);
  }
  poly(c, pts);
  c.fill();
  for (let i = 0; i < 44; i++) {
    const a = rnd() * Math.PI * 2, r = 170 + rnd() * 72;
    c.beginPath(); c.ellipse(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 3 + rnd() * 11, 1.5 + rnd() * 4, a, 0, 7); c.fill();
  }
});

/** Vết chạm: chùm gai mực gãy góc, ruột rỗng để còn thấy địch. */
export const texBurst = (s: Phaser.Scene) => makeTex(s, 'lb-burst', 512, 512, (c) => {
  const rnd = seeded(97);
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + (rnd() - 0.5) * 0.16, r0 = 62 + rnd() * 34, r1 = 130 + rnd() ** 1.6 * 112, w = 0.05 + rnd() * 0.06;
    const at = (r: number, b: number): P => [256 + Math.cos(b) * r, 256 + Math.sin(b) * r];
    inked(c, () => poly(c, [at(r0, a - w * 0.4), at(r0 + (r1 - r0) * 0.35, a - w), at(r1, a + w * 0.2), at(r0 + (r1 - r0) * 0.3, a + w)]), 0.55);
  }
});

/** Mảnh đá than cạnh đỏ, 3 biến thể. */
export const texShard = (s: Phaser.Scene, i: number) => makeTex(s, `lb-shard${i % 3}`, 72, 72, (c) => {
  const rnd = seeded(120 + (i % 3) * 7);
  const pts = Array.from({ length: 5 }, (_, k): P => { const a = (k / 5) * Math.PI * 2 + rnd() * 0.7, r = 16 + rnd() * 14; return [36 + Math.cos(a) * r, 36 + Math.sin(a) * r]; });
  inked(c, () => poly(c, pts), 0.4);
  c.fillStyle = '#2a1416';
  poly(c, [pts[0], pts[1], [36, 36]]);
  c.fill();
});

/** Vết móng ngựa cháy trên đất. */
export const texHoof = (s: Phaser.Scene) => makeTex(s, 'lb-hoof', 128, 128, (c) => {
  for (const [w, col] of [[30, INK], [13, RED], [4, HOT]] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath(); c.arc(58, 64, 34, -2.2, 2.2); c.stroke();
  }
});

/** Lưỡi lửa than 128×224: vỏ đen, ruột đỏ, tim cam. */
export const texCoal = (s: Phaser.Scene, i: number) => makeTex(s, `lb-coal${i % 3}`, 128, 224, (c) => {
  const rnd = seeded(150 + (i % 3) * 9);
  const lean = (rnd() - 0.5) * 34;
  for (const [k, col] of [[1, INK], [0.68, RED], [0.32, HOT]] as const) {
    const w = 44 * k, y = 214, t = 214 - 202 * k;
    c.fillStyle = col;
    poly(c, [[64 - w * 0.6, y], [64 - w, y - 62 * k], [64 - w * 0.42, y - 84 * k], [64 - w * 0.7 + lean * 0.3, y - 142 * k], [64 - w * 0.05, y - 122 * k], [64 + lean, t], [64 + w * 0.5, y - 104 * k], [64 + w * 0.82, y - 128 * k], [64 + w, y - 48 * k], [64 + w * 0.6, y]]);
    c.fill();
  }
});

/** Trời máu 512: đỏ dày ở giữa, đen kịt ra rìa. */
export const texSky = (s: Phaser.Scene) => makeTex(s, 'lb-sky', 512, 512, (c) => {
  const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, col] of [[0, 'rgba(176,14,26,.9)'], [0.16, 'rgba(138,9,18,.88)'], [0.34, 'rgba(58,5,10,.86)'], [0.56, 'rgba(12,3,5,.88)'], [1, 'rgba(5,2,3,.9)']] as const) g.addColorStop(at, col);
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
});

/** Xích Thố phi nước đại 768×512, `pose` 0 duỗi, 1 thu vó. Bờm và đuôi là lửa. */
export const texHorse = (s: Phaser.Scene, pose: number) => makeTex(s, `lb-horse${pose & 1}`, 768, 512, (c) => {
  const rnd = seeded(200 + pose);
  type J = [number, number, number];
  const legs: J[][] = pose & 1
    ? [
      [[474, 250, 40], [508, 316, 22], [478, 362, 12], [430, 386, 8], [414, 404, 10]],
      [[450, 256, 38], [470, 330, 20], [428, 360, 11], [384, 372, 8], [364, 386, 10]],
      [[258, 244, 54], [306, 318, 30], [274, 366, 14], [328, 404, 8], [350, 416, 10]],
      [[236, 246, 52], [262, 324, 28], [222, 366, 14], [262, 414, 8], [284, 428, 10]],
    ]
    : [
      [[470, 246, 42], [540, 288, 22], [610, 286, 12], [676, 312, 8], [700, 322, 10]],
      [[452, 256, 38], [508, 318, 20], [576, 336, 11], [632, 374, 8], [654, 386, 10]],
      [[238, 244, 54], [204, 316, 28], [132, 340, 13], [72, 388, 8], [48, 402, 10]],
      [[258, 250, 50], [250, 330, 26], [186, 372, 13], [128, 426, 8], [106, 440, 10]],
    ];
  const chains: J[][] = [
    [[236, 220, 60], [340, 226, 56], [446, 216, 64]],
    [[462, 196, 56], [526, 138, 38], [572, 94, 27]],
    [[570, 92, 30], [604, 116, 28], [646, 148, 18], [658, 158, 18]],
    ...legs,
  ];
  const spike = (x: number, y: number, a: number, len: number, w: number, grow: number) => {
    const dx = Math.cos(a), dy = Math.sin(a), g = w + grow;
    poly(c, [[x - dy * g, y + dx * g], [x + dx * len * 0.45 - dy * g * 0.75, y + dy * len * 0.45 + dx * g * 0.75 + 7], [x + dx * (len + grow * 3), y + dy * (len + grow * 3)], [x + dx * len * 0.5 + dy * g * 0.6, y + dy * len * 0.5 - dx * g * 0.6], [x + dy * g, y - dx * g]]);
    c.fill();
  };
  const flames = [
    ...Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [582 - 128 * t, 72 + 100 * t, Math.PI + 0.32 - 0.36 * t + (rnd() - 0.5) * 0.3, 92 + rnd() * 84, 15] as const; }),
    ...Array.from({ length: 9 }, (_, i) => [194 - i * 2, 190 + i * 4, Math.PI + 0.32 - i * 0.075, 120 + rnd() * 62, 13] as const),
  ];
  // vẽ từ ngoài vào: quầng đỏ, mép than hồng, ruột đen
  for (const [grow, col, a] of [[9, RED, 0.35], [6, RED, 1], [2.4, HOT, 1], [0, INK, 1]] as const) {
    c.fillStyle = col;
    c.globalAlpha = a;
    for (const f of flames) spike(f[0], f[1], f[2], f[3], f[4], grow);
    for (const ch of chains) for (let i = 1; i < ch.length; i++) {
      const [x0, y0, r0] = ch[i - 1], [x1, y1, r1] = ch[i];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3);
      c.beginPath();
      for (let k = 0; k <= n; k++) {
        const u = k / n, r = r0 + (r1 - r0) * u + grow;
        c.moveTo(x0 + (x1 - x0) * u + r, y0 + (y1 - y0) * u);
        c.arc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r, 0, 7);
      }
      c.fill();
    }
    poly(c, [[560, 80], [566 - grow, 34 - grow * 2], [584 + grow, 70]]); c.fill();
    poly(c, [[576, 78], [588 - grow, 38 - grow * 2], [600 + grow, 78]]); c.fill();
  }
  c.globalAlpha = 1;
  // ruột lửa trong bờm và đuôi, đường cơ, mắt
  c.fillStyle = RED;
  for (const f of flames) if (rnd() < 0.7) spike(f[0] + Math.cos(f[2]) * 26, f[1] + Math.sin(f[2]) * 26, f[2], f[3] * 0.6, 4, 0);
  c.strokeStyle = 'rgba(200,16,46,.85)';
  c.lineWidth = 5;
  for (const p of [[[486, 160], [452, 216], [478, 268]], [[286, 186], [242, 232], [262, 286]], [[640, 160], [612, 146], [590, 122]]] as P[][]) {
    c.beginPath(); c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...p[2]); c.stroke();
  }
  c.fillStyle = '#ffb08a';
  poly(c, [[600, 102], [622, 112], [604, 112]]);
  c.fill();
});

/** Khe mắt đỏ của Ma Thần. */
export const texEye = (s: Phaser.Scene) => makeTex(s, 'lb-eye', 128, 48, (c) => {
  for (const [k, col] of [[1, RED], [0.62, HOT], [0.3, '#fff0e4']] as const) {
    c.fillStyle = col;
    poly(c, [[64 - 58 * k, 24 - 13 * k], [64 + 54 * k, 24 + 9 * k], [64 + 6 * k, 24 + 15 * k]]);
    c.fill();
  }
});
