/**
 * Hình khối riêng của Diệp Phàm: đồng cổ khắc kim văn. Vẽ sẵn màu và viền tối (dùng tint trắng, không cộng sáng)
 * để còn nguyên dáng cả trên sân tối lẫn trên cỏ sáng.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type S = Phaser.Scene;
type Pt = readonly [number, number];

const INK = '#170c05', DEEP = '#3a220c', BRONZE = '#7c5018', GOLD = '#c8902a', LIGHT = '#f1cd74', PALE = '#fff1c4';
const TAU = Math.PI * 2;

/** Tám cổ tự kiểu triện, đối xứng, toạ độ -1..1. */
const GLYPHS: readonly (readonly (readonly Pt[])[])[] = [
  [[[-0.8, -0.3], [-0.8, 0.8], [0.8, 0.8], [0.8, -0.3]], [[0, -0.95], [0, 0.8]], [[-0.4, 0.1], [-0.4, 0.45], [0.4, 0.45], [0.4, 0.1]]],
  [[[-0.85, -0.7], [0.85, -0.7]], [[0, -0.95], [0, 0.15]], [[-0.7, -0.25], [0.7, -0.25]], [[0, 0.15], [-0.75, 0.9]], [[0, 0.15], [0.75, 0.9]], [[-0.3, 0.9], [0.3, 0.9]]],
  [[[-0.75, -0.8], [-0.75, 0.8], [0.75, 0.8], [0.75, -0.8], [-0.75, -0.8]], [[-0.35, -0.4], [0.35, -0.4], [0.35, 0.4], [-0.35, 0.4], [-0.35, -0.4]], [[0, -0.95], [0, -0.4]], [[0, 0.4], [0, 0.95]]],
  [[[0, -0.95], [-0.8, -0.2], [0, 0.1], [0.8, -0.2], [0, -0.95]], [[-0.8, 0.35], [0, 0.65], [0.8, 0.35]], [[0, 0.1], [0, 0.95]]],
  [[[-0.55, -0.95], [-0.55, -0.1], [-0.9, 0.9]], [[0.55, -0.95], [0.55, -0.1], [0.9, 0.9]], [[-0.9, -0.45], [0.9, -0.45]], [[-0.55, -0.05], [0.55, -0.05]], [[0, -0.05], [0, 0.9]]],
  [[[-0.85, -0.85], [0.85, -0.85]], [[-0.6, -0.4], [0.6, -0.4]], [[-0.85, 0.05], [0.85, 0.05]], [[0, -0.85], [0, 0.05]], [[-0.6, 0.4], [-0.6, 0.9], [0.6, 0.9], [0.6, 0.4], [-0.6, 0.4]]],
  [[[-0.2, -0.95], [-0.8, -0.35]], [[-0.25, -0.35], [-0.8, 0.25]], [[-0.55, 0.05], [-0.55, 0.95]], [[0.05, -0.7], [0.85, -0.7]], [[0, -0.15], [0.9, -0.15]], [[0.5, -0.15], [0.5, 0.85], [0.2, 0.7]]],
  [[[0, -0.95], [0, 0.95]], [[-0.85, -0.55], [-0.45, -0.1], [-0.85, 0.35]], [[0.85, -0.55], [0.45, -0.1], [0.85, 0.35]], [[-0.45, -0.1], [0.45, -0.1]], [[-0.5, 0.75], [0.5, 0.75]]],
];
export const GLYPH_COUNT = GLYPHS.length;

const tracePts = (ctx: Ctx, pts: readonly Pt[], close = false) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
};

function glyph(ctx: Ctx, i: number, x: number, y: number, r: number, color: string, lw: number, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  for (const s of GLYPHS[i % GLYPHS.length]) {
    tracePts(ctx, s.map(([a, b]) => [a * r, b * r] as const));
    ctx.stroke();
  }
  ctx.restore();
}

/** Chữ khắc lõm: rãnh tối, mép dưới bắt sáng. */
function carved(ctx: Ctx, i: number, x: number, y: number, r: number, lw: number, rot = 0, hot = LIGHT): void {
  glyph(ctx, i, x + 1.5, y + 2, r, INK, lw * 2, rot);
  glyph(ctx, i, x, y, r, hot, lw, rot);
}

const vgrad = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: readonly string[]) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
};

/** Tô khối đồng: viền tối dày bên ngoài, thân chuyển sắc, viền sáng mảnh bên trong. */
function cast(ctx: Ctx, path: () => void, fill: string | CanvasGradient, rim = 9, light = 2.5): void {
  ctx.lineJoin = 'round';
  path();
  ctx.strokeStyle = INK;
  ctx.lineWidth = rim;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  if (light) {
    ctx.save();
    path();
    ctx.clip();
    path();
    ctx.strokeStyle = LIGHT;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = light * 2;
    ctx.stroke();
    ctx.restore();
  }
}

/** Vết rỗ và xước của đồng cổ, chỉ in lên phần đã vẽ. */
function patina(ctx: Ctx, w: number, h: number, seed: number, n: number): void {
  const rnd = seeded(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // loang màu rộng cho mặt đồng có chiều sâu, không phẳng như tranh cắt dán
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w, y = rnd() * h, r = (0.05 + rnd() * 0.13) * Math.max(w, h), dark = rnd() < 0.58;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, dark ? 'rgba(40,16,4,.3)' : 'rgba(255,226,150,.24)');
    g.addColorStop(1, dark ? 'rgba(40,16,4,0)' : 'rgba(255,226,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.fillStyle = vgrad(ctx, 0, 0, w * 0.3, h, ['rgba(255,240,190,.16)', 'rgba(0,0,0,0)', 'rgba(30,8,2,.42)']);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, l = 3 + rnd() * 22, a = rnd() * TAU;
    ctx.strokeStyle = rnd() < 0.6 ? `rgba(23,12,5,${0.1 + rnd() * 0.25})` : `rgba(255,232,170,${0.08 + rnd() * 0.2})`;
    ctx.lineWidth = 0.8 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function fade(ctx: Ctx, w: number, h: number, x0: number, y0: number, x1: number, y1: number): void {
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vgrad(ctx, x0, y0, x1, y1, ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']);
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
}

const rr = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => () => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/** Cổ tự rời: chữ vàng viền tối. */
export const texGlyph = (s: S, i: number) => makeTex(s, `dp-glyph${i % GLYPHS.length}`, 128, 128, (ctx) => {
  glyph(ctx, i, 64, 64, 46, INK, 19);
  glyph(ctx, i, 64, 64, 46, GOLD, 10);
  glyph(ctx, i, 63, 62, 46, PALE, 4);
});

/** Nắm đấm đồng khổng lồ hướng sang phải, ngón cái ở trên, cẳng tay tan dần về sau. Tâm nắm ở (0.68, 0.5). */
export const texFist = (s: S) => makeTex(s, 'dp-fist', 640, 400, (ctx) => {
  // cẳng tay và hộ uyển
  cast(ctx, () => { tracePts(ctx, [[0, 118], [262, 104], [262, 312], [0, 292]], true); }, vgrad(ctx, 0, 100, 0, 312, [LIGHT, GOLD, BRONZE, DEEP]));
  for (const x of [34, 196]) {
    cast(ctx, rr(ctx, x, 92, 46, 226, 10), vgrad(ctx, 0, 92, 0, 318, [PALE, GOLD, BRONZE, DEEP]), 8);
    for (let k = 0; k < 4; k++) { ctx.fillStyle = INK; ctx.fillRect(x + 14, 116 + k * 50, 18, 26); }
  }
  carved(ctx, 5, 138, 206, 44, 7);
  // mu và gan bàn tay
  cast(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(250, 96);
    ctx.bezierCurveTo(300, 52, 380, 40, 440, 56);
    ctx.lineTo(470, 340);
    ctx.bezierCurveTo(390, 368, 300, 356, 250, 318);
    ctx.closePath();
  }, vgrad(ctx, 0, 40, 0, 360, [LIGHT, GOLD, BRONZE, DEEP]));
  // bốn ngón gập, khớp nhô ra trước
  const fx = [574, 598, 588, 556];
  for (let i = 3; i >= 0; i--) {
    const y = 66 + i * 71, x0 = 352 + (i === 3 ? 12 : 0);
    cast(ctx, rr(ctx, x0, y, fx[i] - x0, 76, 34), vgrad(ctx, 0, y, 0, y + 76, [PALE, LIGHT, GOLD, BRONZE, DEEP]), 11, 3);
    // khớp ngón: mặt vát và rãnh khắc
    ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(fx[i] - 92, y + 38, 40, -0.9, 0.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,241,196,.75)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx[i] - 62, y + 14); ctx.quadraticCurveTo(fx[i] - 20, y + 16, fx[i] - 14, y + 34); ctx.stroke();
  }
  // ngón cái vắt ngang
  cast(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(286, 74);
    ctx.bezierCurveTo(350, 78, 420, 96, 474, 122);
    ctx.bezierCurveTo(516, 144, 500, 194, 452, 186);
    ctx.bezierCurveTo(396, 178, 340, 172, 292, 184);
  }, vgrad(ctx, 0, 74, 0, 190, [LIGHT, LIGHT, GOLD, BRONZE]), 11, 0);
  ctx.fillStyle = vgrad(ctx, 262, 0, 330, 0, [GOLD, 'rgba(200,144,42,0)']);
  ctx.fillRect(268, 82, 60, 92);
  ctx.strokeStyle = 'rgba(255,241,196,.8)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(330, 90); ctx.bezierCurveTo(380, 98, 430, 114, 470, 134); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(446, 118); ctx.quadraticCurveTo(424, 146, 436, 180); ctx.stroke();
  carved(ctx, 2, 306, 262, 34, 6);
  patina(ctx, 640, 400, 11, 420);
  fade(ctx, 640, 400, 0, 0, 210, 0);
});

const PETAL = 60 * (Math.PI / 180);

const petalPath = (ctx: Ctx) => () => {
  // cánh hướng lên, tâm bánh ở (256,256)
  ctx.beginPath();
  ctx.moveTo(256 - 26, 256 - 58);
  ctx.bezierCurveTo(256 - 60, 170, 256 - 104, 110, 256 - 84, 62);
  ctx.quadraticCurveTo(256 - 40, 62, 256, 36);
  ctx.quadraticCurveTo(256 + 40, 62, 256 + 84, 62);
  ctx.bezierCurveTo(256 + 104, 110, 256 + 60, 170, 256 + 26, 256 - 58);
  ctx.closePath();
};

/** Một cánh luân bàn, `lit` là đã thắp. Quay quanh tâm ảnh để vào đúng chỗ. */
export const texPetal = (s: S, i: number, lit: boolean) => makeTex(s, `dp-petal${i}${lit ? 'l' : ''}`, 512, 512, (ctx) => {
  cast(ctx, petalPath(ctx), lit ? vgrad(ctx, 0, 36, 0, 200, [LIGHT, GOLD, GOLD, BRONZE]) : vgrad(ctx, 0, 36, 0, 200, [BRONZE, DEEP, '#24150a']), 9, lit ? 4 : 2);
  patina(ctx, 512, 512, 130 + i, 260);
  if (lit) {
    glyph(ctx, i, 256, 110, 33, '#5a1208', 11);
    glyph(ctx, i, 257, 112, 33, INK, 5);
  } else carved(ctx, i, 256, 110, 33, 5, 0, '#a9762a');
});

/** Vành và trục của Lục Đạo luân bàn. */
export const texRim = (s: S) => makeTex(s, 'dp-rim', 512, 512, (ctx) => {
  ctx.translate(256, 256);
  const ring = (r: number, w: number, c: string) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); };
  ctx.fillStyle = 'rgba(23,12,5,.62)';
  ctx.beginPath(); ctx.arc(0, 0, 226, 0, TAU); ctx.fill();
  // răng ngoài
  for (let i = 0; i < 12; i++) {
    ctx.save(); ctx.rotate((i / 12) * TAU);
    cast(ctx, () => tracePts(ctx, [[-17, -226], [-9, -254], [9, -254], [17, -226]], true), GOLD, 5, 1.5);
    ctx.restore();
  }
  ring(228, 34, INK); ring(228, 26, BRONZE); ring(238, 4, LIGHT); ring(217, 3, GOLD);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; carved(ctx, i * 3 + (i >> 2), Math.cos(a) * 228, Math.sin(a) * 228, 7.5, 2.2, a + Math.PI / 2); }
  // nan giữa các cánh
  for (let i = 0; i < 6; i++) {
    ctx.save(); ctx.rotate(PETAL * (i + 0.5));
    ctx.fillStyle = INK; ctx.fillRect(-9, -216, 18, 170);
    ctx.fillStyle = GOLD; ctx.fillRect(-4, -214, 8, 168);
    ctx.fillStyle = PALE; ctx.fillRect(-4, -214, 2.5, 168);
    ctx.restore();
  }
  // trục
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 58, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(-16, -18, 4, 0, 0, 52);
  g.addColorStop(0, PALE); g.addColorStop(0.45, GOLD); g.addColorStop(1, DEEP);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.fill();
  ring(36, 5, INK); carved(ctx, 7, 0, 0, 20, 5);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  patina(ctx, 512, 512, 23, 380);
});

/** Trận đồ trên đất: hai hình vuông lồng nhau, vòng và tám quẻ. `core` là cổ tự ở giữa. */
export const texSeal = (s: S, core = 6) => makeTex(s, `dp-seal${core}`, 512, 512, (ctx) => {
  const draw = (c: string, extra: number) => {
    ctx.strokeStyle = c; ctx.lineJoin = 'miter';
    ctx.lineWidth = 7 + extra;
    ctx.beginPath(); ctx.arc(0, 0, 240, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3.5 + extra;
    ctx.beginPath(); ctx.arc(0, 0, 186, 0, TAU); ctx.stroke();
    for (const r of [0, Math.PI / 4]) { ctx.save(); ctx.rotate(r); ctx.lineWidth = 5 + extra; ctx.strokeRect(-131, -131, 262, 262); ctx.restore(); }
    for (let i = 0; i < 8; i++) {
      ctx.save(); ctx.rotate((i / 8) * TAU);
      ctx.lineWidth = 8 + extra;
      for (let k = 0; k < 3; k++) {
        const y = -198 - k * 13.5, broken = (i >> k) & 1;
        ctx.beginPath();
        ctx.moveTo(-34, y); ctx.lineTo(broken ? -7 : 34, y);
        if (broken) { ctx.moveTo(7, y); ctx.lineTo(34, y); }
        ctx.stroke();
      }
      ctx.restore();
    }
  };
  ctx.translate(256, 256);
  ctx.fillStyle = 'rgba(23,12,5,.42)';
  ctx.beginPath(); ctx.arc(0, 0, 240, 0, TAU); ctx.fill();
  draw(INK, 9);
  draw(GOLD, 0);
  glyph(ctx, core, 0, 0, 74, INK, 32);
  glyph(ctx, core, 0, 0, 74, LIGHT, 15);
});

/** Vòng nén khí nhìn nghiêng: mép không khí bị ép tối, trong bắt sáng. */
export const texPress = (s: S) => makeTex(s, 'dp-press', 192, 512, (ctx) => {
  ctx.translate(96, 256);
  ctx.scale(0.33, 1);
  const g = ctx.createRadialGradient(0, 0, 120, 0, 0, 240);
  g.addColorStop(0, 'rgba(58,34,12,0)'); g.addColorStop(0.75, 'rgba(58,34,12,.35)'); g.addColorStop(1, 'rgba(23,12,5,.5)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 238, 0, TAU); ctx.fill();
  for (const [r, w, c] of [[232, 20, INK], [230, 11, GOLD], [226, 5, PALE], [196, 5, 'rgba(23,12,5,.6)'], [193, 3, 'rgba(255,241,196,.8)']] as const) {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  }
});

/** Mảnh đồng vỡ, 3 kiểu. */
export const texShard = (s: S, i: number) => makeTex(s, `dp-shard${i % 3}`, 72, 72, (ctx) => {
  const shape: Pt[][] = [[[8, 30], [34, 6], [64, 24], [50, 62], [20, 56]], [[14, 10], [56, 16], [62, 46], [28, 64]], [[6, 44], [30, 8], [66, 36], [40, 64]]];
  cast(ctx, () => tracePts(ctx, shape[i % 3], true), vgrad(ctx, 10, 6, 56, 64, [PALE, GOLD, BRONZE, DEEP]), 7, 2);
  ctx.strokeStyle = 'rgba(23,12,5,.6)'; ctx.lineWidth = 3;
  tracePts(ctx, [[24, 24], [40, 36], [32, 54]]); ctx.stroke();
});

/** Giọt máu vàng viền đỏ sẫm, đuôi quay xuống. */
export const texBlood = (s: S) => makeTex(s, 'dp-blood', 48, 160, (ctx) => {
  const drop = (w: number, top: number, c: string | CanvasGradient) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(24, 158);
    ctx.bezierCurveTo(24 - w * 0.4, 90, 24 - w, 60, 24 - w, 28);
    ctx.arc(24, 28, w, Math.PI, 0);
    ctx.bezierCurveTo(24 + w, 60, 24 + w * 0.4, 90, 24, 158); ctx.fill(); void top;
  };
  drop(20, 0, '#5a0d08');
  drop(14, 0, vgrad(ctx, 0, 10, 0, 158, [PALE, LIGHT, GOLD, '#8c2410']));
});

/** Bia đá khắc cổ tự, chân ở đáy ảnh. */
export const texStele = (s: S, i: number) => makeTex(s, `dp-stele${i % 3}`, 160, 320, (ctx) => {
  cast(ctx, () => tracePts(ctx, [[26, 318], [20, 62], [44, 22], [80, 8], [116, 22], [140, 62], [134, 318]], true), vgrad(ctx, 20, 0, 140, 0, [LIGHT, BRONZE, DEEP, '#24150a']), 10, 3);
  ctx.strokeStyle = 'rgba(241,205,116,.55)'; ctx.lineWidth = 3;
  tracePts(ctx, [[40, 300], [36, 72], [54, 40], [80, 30], [106, 40], [124, 72], [120, 300]]); ctx.stroke();
  for (let k = 0; k < 3; k++) carved(ctx, i * 3 + k, 80, 92 + k * 74, 26, 6);
  patina(ctx, 160, 320, 40 + i, 160);
});

/** Đỉnh đồng ba chân. Gốc toạ độ ở tâm bụng đỉnh, bề ngang khoảng 2r. */
function ding(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 100, r / 100);
  const body = [LIGHT, GOLD, BRONZE, DEEP];
  for (const sx of [-1, 1]) cast(ctx, () => tracePts(ctx, [[sx * 74, 30], [sx * 92, 128], [sx * 70, 128], [sx * 40, 50]], true), vgrad(ctx, 0, 30, 0, 128, body), 9, 2);
  cast(ctx, () => tracePts(ctx, [[-13, 50], [-11, 138], [11, 138], [13, 50]], true), vgrad(ctx, 0, 30, 0, 138, body), 9, 2);
  for (const sx of [-1, 1]) {
    cast(ctx, () => { tracePts(ctx, [[sx * 88, -58], [sx * 88, -118], [sx * 48, -118], [sx * 48, -58], [sx * 60, -58], [sx * 60, -104], [sx * 76, -104], [sx * 76, -58]], true); }, GOLD, 8, 1.5);
  }
  cast(ctx, () => { ctx.beginPath(); ctx.moveTo(-96, -52); ctx.bezierCurveTo(-112, 40, -58, 78, 0, 78); ctx.bezierCurveTo(58, 78, 112, 40, 96, -52); ctx.closePath(); }, vgrad(ctx, -100, -40, 100, 70, [PALE, GOLD, BRONZE, DEEP]), 10, 3);
  cast(ctx, rr(ctx, -110, -66, 220, 24, 8), vgrad(ctx, 0, -66, 0, -42, [PALE, GOLD, BRONZE]), 8, 2);
  // hoa văn thao thiết: hồi văn vuông đối xứng quanh sống giữa
  for (const [c, lw, d] of [[INK, 11, 1.5], [LIGHT, 4.5, 0]] as const) {
    ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineJoin = 'miter';
    for (const sx of [-1, 1]) {
      tracePts(ctx, [[sx * 10, -28 + d], [sx * 78, -28 + d], [sx * 72, 14 + d], [sx * 26, 14 + d], [sx * 26, -10 + d], [sx * 54, -10 + d], [sx * 52, 2 + d]]); ctx.stroke();
      tracePts(ctx, [[sx * 12, 34 + d], [sx * 40, 30 + d], [sx * 34, 50 + d]]); ctx.stroke();
    }
    tracePts(ctx, [[0, -34 + d], [0, 62 + d]]); ctx.stroke();
  }
  ctx.restore();
}
export const texDing = (s: S) => makeTex(s, 'dp-ding', 320, 360, (ctx) => { ding(ctx, 160, 172, 124); patina(ctx, 320, 360, 61, 160); });

/** Bóng thánh nhân ngồi kiết già nâng đỉnh, quầng luân sau đầu. Chân đế ở đáy ảnh. */
export const texSaint = (s: S) => makeTex(s, 'dp-saint', 640, 768, (ctx) => {
  const C = 320;
  // quầng sau đầu
  ctx.save(); ctx.translate(C, 232);
  ctx.fillStyle = 'rgba(23,12,5,.55)'; ctx.beginPath(); ctx.arc(0, 0, 206, 0, TAU); ctx.fill();
  for (const [r, w, c] of [[206, 26, INK], [206, 17, BRONZE], [214, 4, LIGHT], [150, 8, INK], [150, 4, GOLD]] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 24; i++) {
    ctx.save(); ctx.rotate((i / 24) * TAU);
    if (i % 2) { ctx.fillStyle = INK; ctx.fillRect(-5, -192, 10, 36); ctx.fillStyle = GOLD; ctx.fillRect(-2.5, -190, 5, 32); }
    else carved(ctx, i / 2, 0, -175, 13, 3.6);
    if (i % 3 === 0) cast(ctx, () => tracePts(ctx, [[-12, -216], [0, -230], [12, -216]], true), LIGHT, 4, 0);
    ctx.restore();
  }
  ctx.restore();
  const both = (f: (m: number) => void) => { f(-1); f(1); };
  const X = (m: number, x: number) => C + m * x;
  // đài sen
  for (const [row, y, n, w, h] of [[0, 716, 7, 92, 62], [1, 742, 8, 88, 54]] as const) {
    for (let i = 0; i < n; i++) {
      const x = C + (i - (n - 1) / 2) * (w * 0.86);
      cast(ctx, () => { ctx.beginPath(); ctx.moveTo(x - w / 2, y - h * 0.3); ctx.quadraticCurveTo(x - w * 0.3, y + h * 0.45, x, y + h * 0.42); ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.45, x + w / 2, y - h * 0.3); ctx.quadraticCurveTo(x, y - h * 0.62, x - w / 2, y - h * 0.3); }, vgrad(ctx, 0, y - h * 0.5, 0, y + h * 0.5, row ? [GOLD, BRONZE, DEEP] : [BRONZE, DEEP, INK]), 8, 2);
    }
  }
  // hai gối
  cast(ctx, () => {
    ctx.beginPath(); ctx.moveTo(C, 566);
    ctx.bezierCurveTo(C + 150, 548, C + 262, 590, C + 272, 660);
    ctx.bezierCurveTo(C + 250, 726, C + 90, 722, C, 700);
    ctx.bezierCurveTo(C - 90, 722, C - 250, 726, C - 272, 660);
    ctx.bezierCurveTo(C - 262, 590, C - 150, 548, C, 566); ctx.closePath();
  }, vgrad(ctx, 0, 556, 0, 720, [LIGHT, GOLD, BRONZE, DEEP]), 11, 3);
  // thân áo
  cast(ctx, () => {
    ctx.beginPath(); ctx.moveTo(C - 52, 304);
    ctx.bezierCurveTo(C - 130, 322, C - 168, 352, C - 176, 420); ctx.lineTo(C - 128, 610);
    ctx.lineTo(C + 128, 610); ctx.lineTo(C + 176, 420);
    ctx.bezierCurveTo(C + 168, 352, C + 130, 322, C + 52, 304); ctx.closePath();
  }, vgrad(ctx, 0, 300, 0, 620, [LIGHT, GOLD, BRONZE, DEEP]), 11, 3);
  // tay áo rộng rủ xuống gối
  both((m) => {
    cast(ctx, () => {
      ctx.beginPath(); ctx.moveTo(X(m, 112), 330);
      ctx.bezierCurveTo(X(m, 196), 350, X(m, 214), 450, X(m, 226), 540);
      ctx.bezierCurveTo(X(m, 232), 604, X(m, 170), 640, X(m, 120), 624);
      ctx.bezierCurveTo(X(m, 84), 608, X(m, 40), 588, X(m, 34), 566);
      ctx.bezierCurveTo(X(m, 96), 556, X(m, 122), 470, X(m, 112), 330); ctx.closePath();
    }, vgrad(ctx, X(m, 40), 330, X(m, 230), 560, [LIGHT, GOLD, BRONZE, DEEP]), 11, 3);
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = k % 2 ? 'rgba(241,205,116,.7)' : 'rgba(23,12,5,.75)'; ctx.lineWidth = k % 2 ? 3 : 6;
      ctx.beginPath(); ctx.moveTo(X(m, 138 + k * 12), 372 + k * 20); ctx.bezierCurveTo(X(m, 172 + k * 6), 440, X(m, 176 + k * 8), 520, X(m, 128 + k * 18), 600); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(m, 60 + k * 34), 664 + (k % 2) * 8); ctx.quadraticCurveTo(X(m, 130 + k * 30), 640, X(m, 236), 652 + k * 6); ctx.stroke();
    }
  });
  // vạt áo chéo
  ctx.strokeStyle = INK; ctx.lineWidth = 15; tracePts(ctx, [[C - 54, 308], [C + 26, 430], [C + 34, 540]]); ctx.stroke();
  tracePts(ctx, [[C + 54, 308], [C - 4, 392]]); ctx.stroke();
  ctx.strokeStyle = LIGHT; ctx.lineWidth = 7; tracePts(ctx, [[C - 54, 308], [C + 26, 430], [C + 34, 540]]); ctx.stroke();
  tracePts(ctx, [[C + 54, 308], [C - 4, 392]]); ctx.stroke();
  // cổ, đầu
  cast(ctx, rr(ctx, C - 32, 276, 64, 44, 12), vgrad(ctx, 0, 276, 0, 320, [BRONZE, GOLD]), 8, 0);
  both((m) => cast(ctx, () => { ctx.beginPath(); ctx.ellipse(X(m, 76), 218, 13, 38, m * -0.1, 0, TAU); }, GOLD, 8, 2));
  cast(ctx, () => { ctx.beginPath(); ctx.moveTo(C - 72, 176); ctx.bezierCurveTo(C - 82, 250, C - 48, 304, C, 306); ctx.bezierCurveTo(C + 48, 304, C + 82, 250, C + 72, 176); ctx.closePath(); }, vgrad(ctx, C - 70, 160, C + 60, 306, [PALE, LIGHT, GOLD, BRONZE]), 10, 2);
  // tóc, búi, mão
  cast(ctx, () => { ctx.beginPath(); ctx.moveTo(C - 80, 196); ctx.bezierCurveTo(C - 92, 96, C + 92, 96, C + 80, 196); ctx.bezierCurveTo(C + 54, 152, C + 24, 160, C, 146); ctx.bezierCurveTo(C - 24, 160, C - 54, 152, C - 80, 196); ctx.closePath(); }, vgrad(ctx, 0, 110, 0, 196, [BRONZE, DEEP, INK]), 9, 2);
  cast(ctx, () => { ctx.beginPath(); ctx.ellipse(C, 86, 34, 30, 0, 0, TAU); }, vgrad(ctx, 0, 56, 0, 116, [BRONZE, DEEP]), 9, 2);
  cast(ctx, () => tracePts(ctx, [[C - 42, 122], [C - 50, 88], [C - 22, 100], [C, 58], [C + 22, 100], [C + 50, 88], [C + 42, 122]], true), vgrad(ctx, 0, 58, 0, 122, [PALE, GOLD, BRONZE]), 8, 2);
  // mặt: mày, mắt khép, mũi, râu dài
  both((m) => {
    ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(X(m, 12), 200); ctx.quadraticCurveTo(X(m, 36), 184, X(m, 62), 194); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(X(m, 14), 218); ctx.quadraticCurveTo(X(m, 34), 228, X(m, 54), 214); ctx.stroke();
  });
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(C + 5, 206); ctx.lineTo(C + 11, 244); ctx.lineTo(C - 6, 248); ctx.stroke();
  cast(ctx, () => { ctx.beginPath(); ctx.moveTo(C - 44, 262); ctx.quadraticCurveTo(C, 250, C + 44, 262); ctx.bezierCurveTo(C + 40, 330, C + 16, 380, C, 416); ctx.bezierCurveTo(C - 16, 380, C - 40, 330, C - 44, 262); }, vgrad(ctx, 0, 256, 0, 416, [LIGHT, BRONZE, DEEP]), 8, 2);
  ctx.strokeStyle = 'rgba(23,12,5,.7)'; ctx.lineWidth = 4;
  for (const d of [-22, -8, 8, 22]) { ctx.beginPath(); ctx.moveTo(C + d, 276); ctx.quadraticCurveTo(C + d * 0.8, 330, C + d * 0.3, 384); ctx.stroke(); }
  // đỉnh trong lòng tay
  ding(ctx, C, 512, 64);
  cast(ctx, () => { ctx.beginPath(); ctx.moveTo(C - 74, 590); ctx.quadraticCurveTo(C, 628, C + 74, 590); ctx.quadraticCurveTo(C + 52, 636, C, 640); ctx.quadraticCurveTo(C - 52, 636, C - 74, 590); }, vgrad(ctx, 0, 590, 0, 640, [PALE, GOLD, BRONZE]), 9, 2);
  patina(ctx, 640, 768, 71, 700);
});

/** Bàn chân đồng khổng lồ nhìn nghiêng, mũi hướng phải, cẳng chân tan dần lên trên. Gót chạm đáy ảnh. */
export const texFoot = (s: S) => makeTex(s, 'dp-foot', 512, 640, (ctx) => {
  cast(ctx, () => {
    ctx.beginPath(); ctx.moveTo(92, 0); ctx.bezierCurveTo(70, 160, 108, 320, 112, 430);
    ctx.bezierCurveTo(92, 500, 78, 560, 100, 606); ctx.quadraticCurveTo(112, 630, 160, 630);
    ctx.quadraticCurveTo(240, 612, 330, 628); ctx.lineTo(454, 630);
    ctx.bezierCurveTo(500, 626, 504, 572, 462, 558); ctx.bezierCurveTo(390, 536, 318, 492, 288, 424);
    ctx.bezierCurveTo(292, 300, 326, 140, 306, 0); ctx.closePath();
  }, vgrad(ctx, 80, 0, 420, 420, [PALE, LIGHT, GOLD, GOLD, BRONZE, BRONZE]), 13, 4);
  // ngón cái, móng, các ngón
  ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(406, 554); ctx.quadraticCurveTo(388, 590, 404, 624); ctx.stroke();
  cast(ctx, () => { ctx.beginPath(); ctx.ellipse(464, 580, 22, 13, 0.3, 0, TAU); }, PALE, 6, 0);
  ctx.beginPath(); ctx.arc(188, 560, 34, 0.3, 2.4); ctx.stroke();
  // vòng cổ chân và giáp ống khắc chữ
  cast(ctx, () => tracePts(ctx, [[96, 404], [304, 398], [306, 446], [104, 456]], true), vgrad(ctx, 96, 0, 306, 0, [PALE, GOLD, BRONZE, DEEP]), 10, 3);
  for (let k = 0; k < 4; k++) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(132 + k * 48, 427, 9, 0, TAU); ctx.fill(); }
  carved(ctx, 3, 200, 316, 44, 8); carved(ctx, 0, 196, 200, 44, 8);
  patina(ctx, 512, 640, 83, 460);
  fade(ctx, 512, 640, 0, 20, 0, 260);
});

/** Dấu chân lún trong đất nhìn từ trên, mũi hướng phải: lòng tối, mép vỡ bắt sáng. */
export const texPrint = (s: S) => makeTex(s, 'dp-print', 640, 384, (ctx) => {
  const rnd = seeded(97);
  const sole = () => {
    ctx.beginPath(); ctx.moveTo(74, 206); ctx.bezierCurveTo(70, 120, 150, 104, 218, 130);
    ctx.bezierCurveTo(300, 156, 340, 84, 430, 78); ctx.bezierCurveTo(500, 78, 520, 170, 500, 240);
    ctx.bezierCurveTo(480, 306, 400, 306, 320, 282); ctx.bezierCurveTo(240, 262, 210, 300, 150, 296);
    ctx.bezierCurveTo(100, 292, 78, 250, 74, 206); ctx.closePath();
  };
  const toes: [number, number, number, number][] = [[544, 104, 46, 38], [568, 172, 32, 24], [562, 222, 28, 21], [544, 266, 25, 19], [516, 304, 22, 17]];
  const all = (f: () => void) => { sole(); f(); for (const [x, y, a, b] of toes) { ctx.beginPath(); ctx.ellipse(x, y, a, b, 0.15, 0, TAU); f(); } };
  // đất bị ép trồi quanh mép
  all(() => { ctx.strokeStyle = '#2a190a'; ctx.lineWidth = 40; ctx.lineJoin = 'round'; ctx.stroke(); });
  all(() => { ctx.strokeStyle = BRONZE; ctx.lineWidth = 27; ctx.stroke(); });
  all(() => { ctx.strokeStyle = LIGHT; ctx.lineWidth = 9; ctx.stroke(); });
  all(() => { ctx.fillStyle = '#1b0f06'; ctx.fill(); });
  for (let i = 0; i < 60; i++) {
    const a = rnd() * TAU, x = 300 + Math.cos(a) * 262, y = 192 + Math.sin(a) * 150, r = 5 + rnd() * 12;
    cast(ctx, () => tracePts(ctx, [[x - r, y], [x - r * 0.2, y - r], [x + r, y - r * 0.3], [x + r * 0.4, y + r]], true), rnd() < 0.5 ? BRONZE : DEEP, 4, 0);
  }
  carved(ctx, 0, 420, 186, 44, 9, Math.PI / 2, GOLD);
  carved(ctx, 2, 146, 204, 34, 7, Math.PI / 2, GOLD);
});
