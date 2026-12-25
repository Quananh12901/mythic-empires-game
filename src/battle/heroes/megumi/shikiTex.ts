import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

/**
 * Hình riêng của sáu thức thần, vẽ bằng canvas một lần. Khác với `vfx/textures.ts`, các hình này đã có màu và viền tối
 * sẵn để vẽ đè như vật thật: đọc được cả trên nền tối lẫn trên cỏ sáng.
 */

type Ctx = CanvasRenderingContext2D;
type P = [number, number];
const TAU = Math.PI * 2;
const polar = (c: number, r: number, a: number): P => [c + Math.cos(a) * r, c + Math.sin(a) * r];

function poly(ctx: Ctx, pts: readonly P[], close = true): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

// ------------------------------------------------------------------ Mahoraga

/** Bánh xe tám nan nhìn thẳng: vành ngà viền đồng tối, tám nan lưỡi kiếm, tám viên vàng nằm trên vành như tranh gốc. Viên đầu ở đỉnh. */
export const texWheel = (s: Phaser.Scene) => makeTex(s, 'sk-wheel', 768, 768, (ctx) => {
  const c = 384;
  const ring = (r: number, w: number, a: string, b: string) => {
    const g = ctx.createLinearGradient(0, c - r, 0, c + r);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.strokeStyle = '#1b130c';
    ctx.lineWidth = w + 8;
    ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.stroke();
  };
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i / 8) * TAU);
    // nan: lưỡi kiếm thon ra vành, một mặt sáng một mặt tối
    const half = (side: number, fill: string) => {
      poly(ctx, [[0, -70], [side * 17, -104], [side * 9, -196], [side * 15, -262], [0, -262]]);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    poly(ctx, [[0, -60], [24, -104], [15, -196], [22, -268], [-22, -268], [-15, -196], [-24, -104]]);
    ctx.fillStyle = '#1b130c';
    ctx.fill();
    half(-1, '#fff6dc');
    half(1, '#c8a35a');
    ctx.restore();
  }
  ring(274, 34, '#fff8e4', '#c79a45');
  ring(96, 20, '#fff3cc', '#b98a38');
  // gờ sáng và rãnh tối trên vành cho thấy bề dày
  for (const [r, w, col] of [[288, 3, '#fffdf2'], [262, 3, '#7c5a26'], [270, 2, 'rgba(90,60,24,.55)'], [280, 2, 'rgba(90,60,24,.55)'], [104, 2.5, '#fffdf2'], [89, 2.5, '#7c5a26']] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.stroke();
  }
  // khấc trên vành: mỗi nấc 45 độ có một khấc dài, giữa là khấc ngắn
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU, long = i % 8 === 4;
    const [x0, y0] = polar(c, long ? 257 : 271, a), [x1, y1] = polar(c, long ? 291 : 279, a);
    ctx.strokeStyle = long ? '#3a2410' : 'rgba(74,48,20,.6)';
    ctx.lineWidth = long ? 5 : 2.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  // trục: hoa tám cánh
  for (let i = 0; i < 8; i++) {
    const [x, y] = polar(c, 44, (i / 8) * TAU);
    ctx.fillStyle = '#1b130c';
    ctx.beginPath(); ctx.arc(x, y, 21, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ecd08a';
    ctx.beginPath(); ctx.arc(x, y, 15, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#1b130c';
  ctx.beginPath(); ctx.arc(c, c, 32, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff6dc';
  ctx.beginPath(); ctx.arc(c, c, 23, 0, TAU); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const [x, y] = polar(c, 298, (i / 8) * TAU - Math.PI / 2);
    ctx.fillStyle = '#1b130c';
    ctx.beginPath(); ctx.arc(x, y, 36, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(x - 10, y - 12, 2, x, y, 32);
    for (const [at, col] of [[0, '#fffbe8'], [0.35, '#f9d67a'], [0.8, '#c68a2c'], [1, '#7c4e17']] as const) g.addColorStop(at, col);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 31, 0, TAU); ctx.fill();
  }
});

/** Vân sáng chạy trên vành: một đầu gắt kéo đuôi ba phần tư vòng, cùng khổ với `texWheel`. */
export const texRunner = (s: Phaser.Scene) => makeTex(s, 'sk-runner', 768, 768, (ctx) => {
  for (let i = 0; i < 120; i++) {
    const k = i / 119, a = k * TAU * 0.72;
    ctx.strokeStyle = `rgba(255,255,255,${(k ** 2.2).toFixed(3)})`;
    ctx.lineWidth = 8 + 30 * k ** 3;
    ctx.beginPath(); ctx.arc(384, 384, 274, a, a + 0.045); ctx.stroke();
    if (i % 5 === 0) {
      ctx.lineWidth = 4;
      const [x0, y0] = polar(384, 240, a), [x1, y1] = polar(384, 308, a);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }
});

/** Không khí nứt như kính. Biến thể 0, 1 cho đòn đấm; 2 khổ lớn nhiều vòng cho Phán Xét. */
export const texGlass = (s: Phaser.Scene, i: 0 | 1 | 2) => makeTex(s, `sk-glass${i}`, i === 2 ? 1024 : 512, i === 2 ? 1024 : 512, (ctx, w) => {
  const rnd = seeded(410 + i * 31), c = w / 2, big = i === 2;
  const n = big ? 19 : 12, rings = big ? 6 : 4;
  // lưới: tia lệch dần theo từng vòng, nên mỗi mảnh là một tứ giác méo
  const rays = Array.from({ length: n }, (_, k) => {
    let a = (k / n) * TAU + (rnd() - 0.5) * 0.3;
    const reach = 0.62 + rnd() * 0.38;
    return Array.from({ length: rings + 1 }, (_, r): P => {
      a += (rnd() - 0.5) * 0.12;
      return polar(c, r === 0 ? w * 0.012 : (w * 0.49) * reach * (r / rings) ** 1.35 * (0.9 + rnd() * 0.18), a);
    });
  });
  for (let k = 0; k < n; k++) for (let r = 0; r < rings; r++) {
    const A = rays[k], B = rays[(k + 1) % n];
    if (r >= rings - 2 && rnd() < 0.45) continue;
    poly(ctx, [A[r], A[r + 1], B[r + 1], B[r]]);
    const v = rnd(), fade = 1 - r / (rings + 0.5);
    ctx.fillStyle = v < 0.4 ? `rgba(16,14,24,${(0.5 * fade).toFixed(2)})` : v < 0.72 ? `rgba(255,250,232,${(0.4 * fade).toFixed(2)})` : 'rgba(0,0,0,0)';
    ctx.fill();
  }
  const seg = (a: P, b: P, lw: number) => {
    for (const [dx, col, k] of [[big ? 3 : 2, 'rgba(14,11,20,.85)', 1.9], [0, '#fffdf2', 1]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw * k;
      ctx.beginPath(); ctx.moveTo(a[0] + dx, a[1] + dx); ctx.lineTo(b[0] + dx, b[1] + dx); ctx.stroke();
    }
  };
  for (let k = 0; k < n; k++) for (let r = 0; r < rings; r++) {
    const lw = (big ? 7 : 5.5) * (1 - r / (rings + 0.4));
    seg(rays[k][r], rays[k][r + 1], lw);
    if (r > 0 && rnd() < 0.72 - r * 0.07) seg(rays[k][r], rays[(k + 1) % n][r], lw * 0.62);
  }
});

/** Mảnh kính văng ra. */
export const texPane = (s: Phaser.Scene, i: number) => makeTex(s, `sk-pane${i % 3}`, 72, 72, (ctx) => {
  const shape: P[] = ([[[4, 20], [68, 6], [40, 34], [26, 62]], [[10, 4], [44, 14], [66, 58], [30, 46]], [[34, 2], [46, 30], [38, 70], [22, 38]]] as P[][])[i % 3];
  const g = ctx.createLinearGradient(8, 4, 60, 66);
  for (const [at, col] of [[0, 'rgba(255,253,240,.95)'], [0.45, 'rgba(226,214,184,.55)'], [0.5, 'rgba(58,50,66,.75)'], [1, 'rgba(24,20,32,.8)']] as const) g.addColorStop(at, col);
  poly(ctx, shape);
  ctx.fillStyle = g;
  ctx.fill();
  poly(ctx, shape.slice(0, 3), false);
  ctx.strokeStyle = '#fffdf2';
  ctx.lineWidth = 2.4;
  ctx.stroke();
});

/** Phiến đất dựng lên: tấm mỏng gãy nham nhở, mép sáng, một cạnh tối cho thấy bề dày. Chân ở đáy ảnh. */
export const texSlab = (s: Phaser.Scene, i: number) => makeTex(s, `sk-slab${i % 3}`, 192, 224, (ctx) => {
  const rnd = seeded(520 + (i % 3) * 29);
  const face: P[] = ([
    [[30, 222], [14, 120], [40, 66], [62, 78], [96, 10], [128, 40], [150, 118], [146, 222]],
    [[24, 222], [30, 96], [16, 52], [70, 22], [92, 48], [142, 34], [156, 132], [138, 222]],
    [[40, 222], [20, 146], [52, 92], [48, 40], [108, 8], [120, 72], [152, 96], [142, 222]],
  ] as P[][])[i % 3];
  poly(ctx, face.map(([x, y]): P => [x + 24, y + 9]));
  ctx.fillStyle = '#1d1613'; ctx.fill();
  const g = ctx.createLinearGradient(40, 10, 110, 224);
  for (const [at, col] of [[0, '#a89c86'], [0.22, '#6d6256'], [0.65, '#3a322d'], [1, '#1e1917']] as const) g.addColorStop(at, col);
  poly(ctx, face);
  ctx.fillStyle = g; ctx.fill();
  ctx.save();
  ctx.clip();
  for (let k = 0; k < 7; k++) {
    let x = 30 + rnd() * 110, y = 20 + rnd() * 60;
    ctx.strokeStyle = k % 3 ? 'rgba(24,16,14,.6)' : 'rgba(240,226,196,.35)';
    ctx.lineWidth = 1.5 + rnd() * 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let q = 0; q < 4; q++) ctx.lineTo((x += (rnd() - 0.5) * 46), (y += 18 + rnd() * 34));
    ctx.stroke();
  }
  ctx.restore();
  poly(ctx, face); ctx.strokeStyle = '#17100d'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  poly(ctx, face.slice(1, 6), false); ctx.strokeStyle = '#f6ead0'; ctx.lineWidth = 4; ctx.stroke();
  // chân tan vào đất
  ctx.globalCompositeOperation = 'destination-out';
  const f = ctx.createLinearGradient(0, 184, 0, 224);
  f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000');
  ctx.fillStyle = f; ctx.fillRect(0, 184, 192, 40);
});

/** Hòn đất vỡ nhỏ. */
export const texClod = (s: Phaser.Scene) => makeTex(s, 'sk-clod', 40, 40, (ctx) => {
  poly(ctx, [[6, 14], [20, 4], [35, 13], [31, 32], [13, 36]]);
  ctx.fillStyle = '#3a322d'; ctx.fill();
  ctx.strokeStyle = '#1c1410'; ctx.lineWidth = 3; ctx.stroke();
  poly(ctx, [[8, 14], [20, 6], [33, 13], [18, 20]]);
  ctx.fillStyle = '#a89c86'; ctx.fill();
});

/** Mặt đất lún theo hình bánh xe: tám rãnh nứt đều và hai vòng, vẽ nhìn từ trên. */
export const texImprint = (s: Phaser.Scene) => makeTex(s, 'sk-imprint', 768, 768, (ctx) => {
  const rnd = seeded(640), c = 384;
  const fill = ctx.createRadialGradient(c, c, 40, c, c, 370);
  fill.addColorStop(0, 'rgba(12,9,14,.85)'); fill.addColorStop(0.7, 'rgba(12,9,14,.45)'); fill.addColorStop(1, 'rgba(12,9,14,0)');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 768, 768);
  const rough = (pts: P[], lw: number) => {
    ctx.lineJoin = 'miter';
    for (const [d, col, k] of [[0, '#0c0810', 1], [-lw * 0.42, 'rgba(236,220,184,.9)', 0.24]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw * k;
      ctx.beginPath();
      pts.forEach(([x, y], q) => (q ? ctx.lineTo(x + d, y + d) : ctx.moveTo(x + d, y + d)));
      ctx.stroke();
    }
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    rough(Array.from({ length: 9 }, (_, q) => polar(c, 54 + q * 38, a + (rnd() - 0.5) * 0.07)), 19);
    // nhánh nứt ngoài vành
    const [x, y] = polar(c, 290, a);
    for (const side of [-1, 1]) rough([[x, y], polar(c, 322, a + side * 0.13), polar(c, 366, a + side * 0.17)], 8);
  }
  for (const [r, lw] of [[258, 22], [112, 14]]) rough(Array.from({ length: 41 }, (_, q) => polar(c, r + (rnd() - 0.5) * 13, (q / 40) * TAU)), lw);
});

// ------------------------------------------------------------------ bóng (chung cho lúc hiện và lúc thu về)

/** Vũng bóng nhìn từ trên: mực đen mép xơ, viền tím mảnh. */
export const texInk = (s: Phaser.Scene) => makeTex(s, 'sk-ink', 512, 512, (ctx) => {
  const rnd = seeded(700), c = 256;
  const edge = (grow: number): P[] => Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * TAU;
    return polar(c, (168 + 22 * Math.sin(a * 5 + 1) + 16 * Math.sin(a * 9) + (i % 4 === 0 ? 34 * (0.4 + 0.6 * Math.sin(i * 7) ** 2) : 0)) + grow, a);
  });
  poly(ctx, edge(9));
  ctx.fillStyle = 'rgba(126,92,255,.75)'; ctx.fill();
  poly(ctx, edge(0));
  const g = ctx.createRadialGradient(c, c, 20, c, c, 210);
  g.addColorStop(0, '#04030a'); g.addColorStop(0.75, '#0d0820'); g.addColorStop(1, '#1d1240');
  ctx.fillStyle = g; ctx.fill();
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU, r = 212 + rnd() * 34, [x, y] = polar(c, r, a);
    ctx.fillStyle = '#0d0820';
    ctx.beginPath(); ctx.arc(x, y, 2 + rnd() * 7, 0, TAU); ctx.fill();
  }
});

/** Sợi bóng dựng từ đất, chân ở đáy. */
export const texTendril = (s: Phaser.Scene, i: number) => makeTex(s, `sk-tendril${i % 3}`, 96, 256, (ctx) => {
  const lean = [26, -20, 10][i % 3];
  const L: P[] = [], R: P[] = [];
  for (let k = 0; k <= 20; k++) {
    const u = k / 20, x = 48 + Math.sin(u * 4.4 + i) * 15 * u + lean * u * u, w = 21 * (1 - u) ** 0.8;
    L.push([x - w, 252 - 244 * u]);
    R.unshift([x + w, 252 - 244 * u]);
  }
  poly(ctx, [...L, ...R]);
  ctx.strokeStyle = 'rgba(126,92,255,.8)'; ctx.lineWidth = 5; ctx.stroke();
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#24164e'); g.addColorStop(0.5, '#0d0820'); g.addColorStop(1, '#04030a');
  ctx.fillStyle = g; ctx.fill();
});

// ------------------------------------------------------------------ Ngọc Khuyển

/** Ba vệt cào song song cong nhẹ, thon hai đầu. Trắng thuần để nhuộm trắng ngà hoặc đen. */
export const texClaw = (s: Phaser.Scene) => makeTex(s, 'sk-claw', 512, 512, (ctx) => {
  const rnd = seeded(810);
  for (let i = 0; i < 4; i++) {
    const off = (i - 1.5) * 74, len = [0.74, 1, 0.94, 0.66][i], fat = [20, 32, 28, 17][i];
    const L: P[] = [], R: P[] = [];
    for (let k = 0; k <= 26; k++) {
      const u = k / 26, y = 256 + (u - 0.5) * 460 * len, x = 256 + off + Math.sin(u * Math.PI) * 46 - 22;
      const w = fat * Math.sin(Math.PI * u ** 1.5) ** 1.15 * (0.86 + rnd() * 0.22) * 0.5;
      L.push([x - w, y]);
      R.unshift([x + w, y]);
    }
    poly(ctx, [...L, ...R]);
    ctx.fillStyle = '#fff'; ctx.fill();
  }
});

/** Hàm trên của bầy bóng, mõm quay phải: thịt bóng tím đen, răng ngà. Lật dọc thành hàm dưới. Khớp hàm ở mép trái. */
export const texJaw = (s: Phaser.Scene) => makeTex(s, 'sk-jaw', 512, 256, (ctx) => {
  // răng vẽ trước, lợi đè lên chân răng
  const teeth: [number, number, number][] = [[128, 30, 40], [174, 32, 48], [220, 32, 44], [264, 34, 56], [312, 34, 52], [366, 48, 108], [414, 30, 54], [448, 26, 62]];
  for (const [x, w, h] of teeth) {
    poly(ctx, [[x - w / 2, 150], [x + w / 2, 148], [x + w * 0.1 - 5, 150 + h]]);
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    g.addColorStop(0, '#fffdf4'); g.addColorStop(0.6, '#efe4cc'); g.addColorStop(1, '#a693a8');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#120a20'; ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(18, 176);
  ctx.bezierCurveTo(48, 60, 120, 8, 196, 20);
  ctx.bezierCurveTo(250, 30, 262, 78, 318, 82);
  ctx.bezierCurveTo(370, 84, 420, 70, 452, 74);
  ctx.bezierCurveTo(492, 82, 490, 126, 466, 142);
  ctx.bezierCurveTo(446, 164, 428, 156, 406, 164);
  ctx.bezierCurveTo(330, 184, 200, 152, 110, 172);
  ctx.bezierCurveTo(74, 180, 40, 196, 18, 176);
  const g = ctx.createLinearGradient(0, 30, 0, 180);
  g.addColorStop(0, '#3b2370'); g.addColorStop(0.45, '#150c2c'); g.addColorStop(1, '#07040f');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#8c6bff'; ctx.lineWidth = 5; ctx.stroke();
  // bờm bóng xơ về sau
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 26, y = 118 - i * 9;
    poly(ctx, [[x, y + 26], [x - 40 - (i % 3) * 14, y - 34], [x + 28, y + 6]]);
    ctx.fillStyle = i % 2 ? '#1b1038' : '#2c1a58'; ctx.fill();
  }
});

// ------------------------------------------------------------------ Nue

/** Lông cánh chàm, mũi lông ở trên. */
export const texFeather = (s: Phaser.Scene) => makeTex(s, 'sk-feather', 64, 192, (ctx) => {
  const L: P[] = [], R: P[] = [];
  for (let k = 0; k <= 24; k++) {
    const u = k / 24, y = 8 + u * 150, w = 24 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.06)) ** 0.7;
    const nick = k % 7 === 5 ? 7 : 0;
    L.push([32 - w + nick, y]);
    R.unshift([32 + w * 0.8, y]);
  }
  poly(ctx, [...L, ...R]);
  const g = ctx.createLinearGradient(0, 0, 0, 170);
  g.addColorStop(0, '#57b8ff'); g.addColorStop(0.45, '#3f4fd0'); g.addColorStop(1, '#2a1b66');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#120c36'; ctx.lineWidth = 4; ctx.stroke();
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 14; k++) { ctx.beginPath(); ctx.moveTo(32, 34 + k * 9); ctx.lineTo(k % 2 ? 14 : 48, 20 + k * 9); ctx.stroke(); }
  ctx.strokeStyle = '#e9deff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(32, 16); ctx.lineTo(33, 188); ctx.stroke();
});

// ------------------------------------------------------------------ Cóc, Mãn Tượng: nước

const WATER = ['#0b2f63', '#1c62a8', '#3f9fdc', '#a9e4ff', '#f4fdff'] as const;

/** Vương miện nước dựng quanh một điểm, chân ở đáy ảnh. */
export const texCrown = (s: Phaser.Scene) => makeTex(s, 'sk-crown', 512, 288, (ctx) => {
  const rnd = seeded(930);
  // màn nước liền chân, mép trên xé thành tua mập uốn ra ngoài, đầu tua là giọt tròn
  const sheet = (n: number, tall: number, spread: number, foot: number, cols: readonly string[]) => {
    const tips = Array.from({ length: n }, (_, i) => {
      const u = (i / (n - 1)) * 2 - 1;
      return { x: 256 + u * spread * 1.12, y: foot - tall * (1 - 0.4 * u * u) * (0.72 + rnd() * 0.4), b: 256 + u * spread * 0.82, w: 9 + rnd() * 8, u };
    });
    const step = (spread * 1.64) / (n - 1);
    ctx.beginPath();
    ctx.moveTo(256 - spread * 0.9, foot);
    for (const t of tips) {
      const v = foot - tall * 0.3 * (1 - 0.3 * t.u * t.u);
      ctx.quadraticCurveTo(t.b - step * 0.12, v, t.x - t.w, t.y);
      ctx.arc(t.x, t.y, t.w, Math.PI, 0);
      ctx.quadraticCurveTo(t.b + step * 0.12, v, t.b + step * 0.5, v + 12);
    }
    ctx.lineTo(256 + spread * 0.9, foot);
    ctx.quadraticCurveTo(256, foot + 30, 256 - spread * 0.9, foot);
    const g = ctx.createLinearGradient(0, foot - tall, 0, foot + 20);
    cols.forEach((c, k) => g.addColorStop(k / (cols.length - 1), c));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(8,34,74,.7)'; ctx.lineWidth = 4; ctx.stroke();
    for (const t of tips) {
      ctx.strokeStyle = 'rgba(244,253,255,.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(t.x - t.w * 0.3, t.y + 4); ctx.quadraticCurveTo(t.b, foot - tall * 0.3, t.b * 0.9 + 25.6, foot - 10); ctx.stroke();
      ctx.fillStyle = WATER[4];
      for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(t.x + (rnd() - 0.4) * 26 * Math.sign(t.u || 1), t.y - 18 - rnd() * 24, 3 + rnd() * 6, 0, TAU); ctx.fill(); }
    }
  };
  sheet(8, 196, 176, 238, [WATER[3], WATER[1], WATER[0]]);
  sheet(7, 118, 200, 256, [WATER[4], WATER[2], WATER[1]]);
});

/** Con sóng cuộn ngả sang phải: lưng xanh sẫm, bụng sáng, bọt vuốt nơi đầu sóng. Chân ở đáy ảnh. */
export const texSurge = (s: Phaser.Scene) => makeTex(s, 'sk-surge', 640, 512, (ctx) => {
  const rnd = seeded(1040);
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(6, 500);
    ctx.bezierCurveTo(130, 470, 190, 250, 300, 128);
    ctx.bezierCurveTo(376, 40, 508, 30, 566, 128);
    ctx.bezierCurveTo(600, 188, 566, 240, 536, 232);
    ctx.bezierCurveTo(546, 176, 494, 142, 440, 186);
    ctx.bezierCurveTo(374, 244, 402, 400, 560, 500);
    ctx.closePath();
  };
  body();
  const g = ctx.createLinearGradient(140, 420, 520, 160);
  g.addColorStop(0, WATER[0]); g.addColorStop(0.5, WATER[1]); g.addColorStop(0.85, WATER[2]); g.addColorStop(1, WATER[3]);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#08224a'; ctx.lineWidth = 7; ctx.stroke();
  ctx.save();
  body();
  ctx.clip();
  // thớ nước chạy theo lưng sóng
  for (let i = 0; i < 30; i++) {
    const k = i / 29, d = k * 190;
    ctx.strokeStyle = [WATER[3], WATER[2], WATER[0], WATER[4]][i % 4];
    ctx.globalAlpha = 0.3 + rnd() * 0.45;
    ctx.lineWidth = 2 + rnd() * 8;
    ctx.beginPath();
    ctx.moveTo(30 + d * 1.9, 500);
    ctx.bezierCurveTo(150 + d, 440, 214 + d * 0.75, 280, 316 + d * 0.5, 150 + d * 0.42);
    ctx.bezierCurveTo(380 + d * 0.2, 70 + d * 0.5, 490, 60 + d * 0.5, 548 - d * 0.1, 140 + d * 0.3);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // bọt đầu sóng: ngón vuốt
  for (let i = 0; i < 34; i++) {
    const u = i / 33, a = -2.5 + u * 3.3, x = 444 + Math.cos(a) * (126 + rnd() * 14), y = 160 + Math.sin(a) * (106 + rnd() * 14), r = 9 + rnd() * 17;
    ctx.fillStyle = i % 3 ? WATER[4] : WATER[3];
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = WATER[4];
    ctx.beginPath(); ctx.arc(520 + rnd() * 110, 90 + rnd() * 220, 2 + rnd() * 6, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 40; i++) {
    const x = 20 + rnd() * 560;
    ctx.fillStyle = i % 3 ? 'rgba(244,253,255,.85)' : 'rgba(169,228,255,.85)';
    ctx.beginPath(); ctx.arc(x, 492 - rnd() * 22, 7 + rnd() * 15, 0, TAU); ctx.fill();
  }
});

/** Khối nước rơi: đáy phình, đuôi kéo lên trên. */
export const texMass = (s: Phaser.Scene) => makeTex(s, 'sk-mass', 320, 512, (ctx) => {
  const rnd = seeded(1150);
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(150, 6);
    ctx.bezierCurveTo(130, 150, 14, 236, 16, 372);
    ctx.bezierCurveTo(18, 466, 90, 506, 160, 506);
    ctx.bezierCurveTo(236, 506, 304, 462, 304, 372);
    ctx.bezierCurveTo(304, 250, 196, 160, 178, 26);
    ctx.closePath();
  };
  body();
  const g = ctx.createRadialGradient(128, 350, 20, 160, 380, 210);
  g.addColorStop(0, WATER[2]); g.addColorStop(0.55, WATER[1]); g.addColorStop(1, WATER[0]);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); body(); ctx.clip();
  for (let i = 0; i < 24; i++) {
    const x = 20 + rnd() * 280;
    ctx.strokeStyle = [WATER[3], WATER[4], WATER[0]][i % 3];
    ctx.globalAlpha = 0.25 + rnd() * 0.5;
    ctx.lineWidth = 2 + rnd() * 7;
    ctx.beginPath(); ctx.moveTo(160 + (x - 160) * 0.1, 10); ctx.bezierCurveTo(160 + (x - 160) * 0.5, 170, x, 260, x, 330 + rnd() * 150); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  body(); ctx.strokeStyle = '#08224a'; ctx.lineWidth = 6; ctx.stroke();
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (0.02 + 0.96 * rnd());
    ctx.fillStyle = WATER[4];
    ctx.beginPath(); ctx.arc(160 + Math.cos(a) * 134, 372 + Math.sin(a) * 124, 6 + rnd() * 13, 0, TAU); ctx.fill();
  }
});

/** Gợn nước nhìn từ trên: vành sẫm đội bọt trắng, dùng thay vòng sáng để đọc được trên cỏ. */
export const texRipple = (s: Phaser.Scene) => makeTex(s, 'sk-ripple', 512, 512, (ctx) => {
  const rnd = seeded(1260);
  for (const [r, w, k] of [[226, 26, 1], [176, 12, 0.7], [138, 7, 0.45]]) {
    for (const [col, dw, dr] of [['rgba(10,44,94,.8)', 1, -4], [WATER[2], 0.62, 0], [WATER[4], 0.24, 5]] as const) {
      ctx.globalAlpha = k;
      ctx.strokeStyle = col;
      ctx.lineWidth = w * dw;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const a = (i / 180) * TAU, [x, y] = polar(256, r + dr + Math.sin(a * 13 + r) * 1.6, a);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 70; i++) {
    const [x, y] = polar(256, 224 + rnd() * 18, rnd() * TAU);
    ctx.fillStyle = WATER[4];
    ctx.beginPath(); ctx.arc(x, y, 2 + rnd() * 6, 0, TAU); ctx.fill();
  }
});

/** Giọt nước. */
export const texDrop = (s: Phaser.Scene) => makeTex(s, 'sk-drop', 40, 40, (ctx) => {
  const g = ctx.createRadialGradient(15, 14, 1, 20, 20, 17);
  g.addColorStop(0, WATER[4]); g.addColorStop(0.45, WATER[2]); g.addColorStop(1, WATER[0]);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(20, 20, 17, 11, 0, 0, TAU); ctx.fill();
});

// ------------------------------------------------------------------ Viên Lộc

/** Vòng hoa hồi phục nhìn từ trên: vòng lá ngọc, tám đoá trắng nhuỵ vàng. Giữa để trống cho thấy chân người được hồi. */
export const texGarland = (s: Phaser.Scene) => makeTex(s, 'sk-garland', 640, 640, (ctx) => {
  const c = 320;
  ctx.strokeStyle = '#1f7a5a'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(c, c, 246, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(214,255,232,.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(c, c, 206, 0, TAU); ctx.stroke();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU, [x, y] = polar(c, 246, a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + (i % 2 ? 0.7 : 2.4));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(26, -24, 62, 0); ctx.quadraticCurveTo(26, 24, 0, 0);
    ctx.fillStyle = i % 3 ? '#57c79a' : '#93e8c0'; ctx.fill();
    ctx.strokeStyle = 'rgba(18,84,62,.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, [x, y] = polar(c, 246, a), k = i % 2 ? 0.95 : 1.25;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    for (const [n, len, wide, col, off] of [[8, 58, 21, '#e3fff0', 0], [8, 40, 15, '#ffffff', 0.39]] as const) for (let q = 0; q < n; q++) {
      ctx.save();
      ctx.rotate((q / n) * TAU + off);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5 * k, -wide * k, len * k, 0); ctx.quadraticCurveTo(len * 0.5 * k, wide * k, 0, 0);
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = 'rgba(84,170,134,.75)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#ffd773';
    ctx.beginPath(); ctx.arc(0, 0, 10 * k, 0, TAU); ctx.fill();
    ctx.restore();
  }
});

/** Cặp gạc ánh sáng, chân gạc ở đáy ảnh. */
export const texAntler = (s: Phaser.Scene) => makeTex(s, 'sk-antler', 512, 448, (ctx) => {
  ctx.lineCap = 'round';
  type Seg = { a: P; b: P; c: P; w: number };
  const segs: Seg[] = [];
  for (const d of [-1, 1]) {
    const X = (x: number) => 256 + d * x;
    segs.push({ a: [X(16), 432], b: [X(150), 360], c: [X(168), 214], w: 17 }, { a: [X(168), 214], b: [X(172), 120], c: [X(112), 34], w: 12 });
    for (const [x0, y0, bx, by, x1, y1, w] of [[96, 384, 120, 330, 84, 268, 10], [148, 320, 214, 300, 232, 226, 11], [168, 240, 118, 206, 112, 140, 9], [170, 196, 226, 170, 232, 96, 10], [158, 116, 190, 86, 184, 34, 8], [226, 252, 246, 250, 246, 214, 6]]) segs.push({ a: [X(x0), y0], b: [X(bx), by], c: [X(x1), y1], w });
  }
  for (const [k, col] of [[2.1, 'rgba(38,120,88,.5)'], [1.2, '#8fe9bd'], [0.62, '#fff8dc']] as const) for (const { a, b, c, w } of segs) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w * k;
    ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c); ctx.stroke();
  }
});

/** Cánh hoa. */
export const texPetal = (s: Phaser.Scene) => makeTex(s, 'sk-petal', 48, 32, (ctx) => {
  ctx.beginPath(); ctx.moveTo(3, 16); ctx.quadraticCurveTo(22, -4, 45, 14); ctx.quadraticCurveTo(26, 34, 3, 16);
  const g = ctx.createLinearGradient(0, 0, 48, 0);
  g.addColorStop(0, '#8fdcb4'); g.addColorStop(0.5, '#ffffff');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(60,140,108,.7)'; ctx.lineWidth = 2; ctx.stroke();
});
