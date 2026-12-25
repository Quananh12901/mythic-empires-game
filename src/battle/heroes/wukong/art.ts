/**
 * Texture nét cao riêng của Ngộ Không, tô sẵn màu: gậy Như Ý, mây tường vân có viền, xoáy cửa trời, lông khỉ, lá.
 * Vẽ đặc (không cộng sáng) và có viền sẫm để đọc rõ cả trên sân gỗ tối lẫn cỏ sáng.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#5a1d10';
const LINE = '#a83f1a';

/** Đường xoắn ốc trong búi mây, nét thon dần vào tâm. */
function spiral(ctx: Ctx, x: number, y: number, r: number, dir: 1 | -1, start: number, width: number, color: string, turns = 1.55): void {
  const n = 44;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  let px = 0, py = 0;
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = start + dir * k * turns * TAU, q = r * (1 - 0.88 * k);
    const nx = x + Math.cos(a) * q, ny = y + Math.sin(a) * q;
    if (i) {
      ctx.lineWidth = width * (1 - 0.55 * k);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
    }
    px = nx; py = ny;
  }
}

/** Búi mây: tâm, bán kính, chiều cuộn, `curl` 0 là búi trơn, 1 là búi có nét cuộn. */
type Lobe = readonly [x: number, y: number, r: number, dir: 1 | -1, curl?: 0 | 1];

/** Nét viền chạy vòng qua đỉnh búi rồi cuộn vào trong, đậm giữa thon hai đầu: nét đặc trưng của tường vân. */
function curlLine(ctx: Ctx, x: number, y: number, r: number, dir: 1 | -1, width: number, curl: boolean): void {
  const n = curl ? 64 : 26, turns = curl ? 1.75 : 0.5, start = dir > 0 ? Math.PI * 0.95 : Math.PI * 0.05;
  ctx.strokeStyle = LINE;
  ctx.lineCap = 'round';
  let px = 0, py = 0;
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = start + dir * k * turns * TAU, t = curl ? Math.max(0, (k - 0.3) / 0.7) : 0, q = r * (1 - 0.84 * t ** 0.8);
    const nx = x + Math.cos(a) * q + dir * r * 0.1 * t, ny = y + Math.sin(a) * q + r * 0.06 * t;
    if (i) {
      ctx.lineWidth = width * Math.min(1, k * 6, 0.35 + (1 - k) * 1.5);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
    }
    px = nx; py = ny;
  }
}

/** Chùm búi mây xếp lớp: viền chung sẫm, thân kem đổ bóng hồng cam, nét cuộn liền với viền. */
function lobes(ctx: Ctx, list: readonly Lobe[], line = 4): void {
  ctx.fillStyle = INK;
  for (const [x, y, r] of list) {
    ctx.beginPath();
    ctx.arc(x, y, r + line, 0, TAU);
    ctx.fill();
  }
  for (const [x, y, r, dir, curl = 0] of list) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.5, r * 0.1, x, y, r * 1.02);
    g.addColorStop(0, '#fffef8');
    g.addColorStop(0.5, '#fff1cd');
    g.addColorStop(0.82, '#fbcf8d');
    g.addColorStop(1, '#e79a62');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r + 0.5, 0, TAU);
    ctx.fill();
    if (curl) {
      // bóng trong lòng cuộn cho búi có chiều sâu
      const d = ctx.createRadialGradient(x + dir * r * 0.1, y + r * 0.1, 0, x + dir * r * 0.1, y + r * 0.1, r * 0.62);
      d.addColorStop(0, 'rgba(226,120,60,.55)');
      d.addColorStop(1, 'rgba(240,160,90,0)');
      ctx.fillStyle = d;
      ctx.fill();
    }
    curlLine(ctx, x, y, r, dir, Math.max(3, r * 0.085), !!curl);
  }
}

/** Đuôi mây dẹt vuốt nhọn về bên trái. */
function wisp(ctx: Ctx, x0: number, x1: number, y: number, thick: number, bend: number): void {
  const shape = (grow: number) => {
    ctx.beginPath();
    ctx.moveTo(x0 - grow * 2, y + bend);
    ctx.quadraticCurveTo((x0 + x1) / 2, y - thick - grow, x1, y - thick - grow);
    ctx.lineTo(x1, y + thick + grow);
    ctx.quadraticCurveTo((x0 + x1) / 2, y + thick + grow, x0 - grow * 2, y + bend);
    ctx.fill();
  };
  ctx.fillStyle = INK;
  shape(3.5);
  ctx.fillStyle = '#ffe6b4';
  shape(0);
}

/** Đám tường vân, 3 dáng: 0 rộng hai bên, 1 có đuôi dài về trái, 2 búi gọn. */
export const texCloud = (s: Phaser.Scene, i: number) => makeTex(s, `wk-cloud${i % 3}`, 512, 320, (ctx) => {
  if (i % 3 === 0) {
    wisp(ctx, 6, 300, 226, 11, 14);
    ctx.save();
    ctx.translate(512, 0);
    ctx.scale(-1, 1);
    wisp(ctx, 6, 300, 238, 10, 16);
    ctx.restore();
    lobes(ctx, [
      [150, 172, 44, -1], [366, 164, 48, 1], [206, 116, 56, -1], [310, 98, 68, 1, 1], [250, 74, 40, -1], [400, 208, 38, 1, 1],
      [110, 214, 36, -1, 1], [182, 192, 62, -1, 1], [268, 184, 50, 1], [332, 210, 54, 1, 1], [146, 244, 26, -1], [244, 236, 40, -1, 1], [292, 256, 22, 1], [384, 246, 20, 1],
    ]);
  } else if (i % 3 === 1) {
    wisp(ctx, 4, 330, 170, 11, -14);
    wisp(ctx, 74, 350, 206, 9, 4);
    wisp(ctx, 30, 350, 240, 12, 16);
    lobes(ctx, [
      [262, 150, 34, -1], [312, 108, 46, -1], [386, 104, 62, 1, 1], [348, 164, 40, -1], [452, 160, 42, 1], [228, 200, 30, -1, 1], [282, 196, 44, -1, 1],
      [462, 212, 34, 1, 1], [402, 206, 58, 1, 1], [340, 222, 46, -1, 1], [300, 246, 24, -1], [434, 252, 24, 1],
    ]);
  } else {
    lobes(ctx, [
      [176, 150, 42, -1], [330, 150, 48, 1], [232, 100, 54, -1, 1], [298, 92, 42, 1], [154, 200, 38, -1, 1], [366, 204, 38, 1, 1],
      [206, 208, 50, -1], [314, 208, 54, 1, 1], [256, 176, 52, -1, 1], [250, 244, 36, 1, 1], [196, 246, 22, -1], [338, 250, 22, 1],
    ]);
  }
});

/** Một cuộn mây đơn có đuôi vểnh: hạt của vệt mây nối đuôi. */
export const texCurl = (s: Phaser.Scene) => makeTex(s, 'wk-curl', 256, 192, (ctx) => {
  wisp(ctx, 4, 170, 146, 11, -22);
  wisp(ctx, 44, 170, 122, 6, -18);
  lobes(ctx, [[104, 122, 26, -1], [136, 86, 30, -1], [214, 120, 26, 1], [170, 104, 50, 1, 1], [128, 138, 22, -1, 1]], 4);
});

/** Vẽ gậy Như Ý dựng đứng trong khung rộng 128: thân sơn son, hai đầu bịt vàng chạm mây, chữ khắc dọc. */
function drawStaff(ctx: Ctx, h: number, capK: number): void {
  const w = 128, x0 = 22, x1 = w - 22, bw = x1 - x0, cap = 182 * capK;
  const metal = (a: number, b: number, stops: readonly (readonly [number, string])[]) => {
    const g = ctx.createLinearGradient(a, 0, b, 0);
    for (const [k, c] of stops) g.addColorStop(k, c);
    return g;
  };
  const red = metal(x0, x1, [[0, '#3f0806'], [0.16, '#8e1510'], [0.34, '#e23a22'], [0.44, '#ff7a4a'], [0.54, '#cf2a1a'], [0.82, '#7a100c'], [1, '#360605']]);
  const gold = metal(x0 - 8, x1 + 8, [[0, '#5c3206'], [0.14, '#b8740f'], [0.32, '#ffd661'], [0.42, '#fffbe0'], [0.52, '#ffcb45'], [0.8, '#a9640c'], [1, '#4d2905']]);
  const box = (x: number, y: number, bwid: number, bh: number, r: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, bwid, bh, r);
    ctx.fill();
  };
  box(x0 - 5, 20, bw + 10, h - 40, 10, '#2a0604');
  box(x0, 24, bw, h - 48, 8, red);
  // chữ khắc Như Ý Kim Cô Bổng ở giữa, vân mây chìm hai đầu thân
  const mid = h / 2, text = 175;
  for (let y = cap + 30, i = 0; y < h - cap - 24; y += 74, i++) {
    if (Math.abs(y - mid) > text + 20) spiral(ctx, w / 2 + (i % 2 ? 10 : -10), y, 22, i % 2 ? 1 : -1, 0, 4.5, 'rgba(255,196,80,.85)');
  }
  ctx.fillStyle = '#ffd76a';
  ctx.strokeStyle = '#4d0a06';
  ctx.lineWidth = 6;
  ctx.font = '700 58px "Noto Serif SC","Songti SC","SimSun","Noto Serif CJK SC",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...'如意金箍棒'].forEach((c, i) => {
    ctx.strokeText(c, w / 2, mid - 140 + i * 70);
    ctx.fillText(c, w / 2, mid - 140 + i * 70);
  });
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) { ctx.translate(0, h); ctx.scale(1, -1); }
    box(x0 - 14, 6, bw + 28, cap - 24, 14, '#3a1c03');
    box(x0 - 9, 10, bw + 18, cap - 32, 11, gold);
    for (const [y, t] of [[18, 10], [40, 5], [118, 5], [136, 14]]) box(x0 - 13, y * capK, bw + 26, t, 4, gold);
    ctx.fillStyle = 'rgba(70,34,2,.55)';
    for (const y of [32, 49, 113, 129, 151]) ctx.fillRect(x0 - 9, y * capK, bw + 18, 3);
    spiral(ctx, w / 2 - 15, 83 * capK, 21 * capK ** 0.6, -1, 0, 5, '#7a3f06');
    spiral(ctx, w / 2 + 18, 84 * capK, 19 * capK ** 0.6, 1, Math.PI, 5, '#7a3f06');
    box(x0 - 7, cap - 14, bw + 14, 13, 5, gold);
    ctx.restore();
  }
}

/** Gậy thon cho đòn thường và cú nện. Đáy ảnh là đầu gậy chạm đất. */
export const texStaff = (s: Phaser.Scene) => makeTex(s, 'wk-staff', 128, 1024, (ctx) => drawStaff(ctx, 1024, 1));

/** Gậy khổng lồ của Đại Náo: thân dày, vẽ gấp đôi độ nét. */
export const texGiantStaff = (s: Phaser.Scene) => makeTex(s, 'wk-giant', 256, 1280, (ctx) => {
  ctx.scale(2, 2);
  drawStaff(ctx, 640, 0.62);
});

/** Xoáy mây cửa trời nhìn thẳng (người gọi ép dẹt và xoay): lòng vàng rực, vành là búi mây. */
export const texPortal = (s: Phaser.Scene) => makeTex(s, 'wk-portal', 768, 768, (ctx) => {
  const c = 384;
  const g = ctx.createRadialGradient(c, c, 0, c, c, 290);
  for (const [k, col] of [[0, 'rgba(255,252,226,1)'], [0.4, 'rgba(255,214,98,1)'], [0.75, 'rgba(232,120,30,.96)'], [1, 'rgba(120,26,14,.9)']] as const) g.addColorStop(k, col);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, 296, 0, TAU);
  ctx.fill();
  // dải xoáy trong lòng
  for (let i = 0; i < 9; i++) spiral(ctx, c, c, 280, 1, (i / 9) * TAU, i % 3 ? 9 : 20, i % 3 ? 'rgba(255,240,180,.85)' : 'rgba(150,34,14,.75)', 0.5);
  const rnd = seeded(11);
  const ring: Lobe[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, r = 300 + (i % 2) * 14;
    ring.push([c + Math.cos(a) * r, c + Math.sin(a) * r, 34 + rnd() * 26, i % 2 ? 1 : -1, i % 2 ? 1 : 0]);
  }
  lobes(ctx, ring);
});

/** Sợi lông khỉ vàng: cong, thon hai đầu, viền nâu. */
export const texHair = (s: Phaser.Scene) => makeTex(s, 'wk-hair', 160, 48, (ctx) => {
  for (const [col, k] of [['#6a3208', 1], ['#ffb52e', 0.68], ['#fff0b4', 0.26]] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(4, 38);
    ctx.quadraticCurveTo(70, 24 - 20 * k, 156, 12);
    ctx.quadraticCurveTo(76, 24 + 14 * k, 4, 38);
    ctx.fill();
  }
});

/** Mảnh đá vỡ, 3 dáng: khối góc cạnh có mặt sáng mặt tối. */
export const texRock = (s: Phaser.Scene, i: number) => makeTex(s, `wk-rock${i % 3}`, 64, 64, (ctx) => {
  const rnd = seeded(60 + (i % 3) * 7);
  const pts = Array.from({ length: 7 }, (_, k) => {
    const a = (k / 7) * TAU + rnd() * 0.5, r = 18 + rnd() * 11;
    return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.85];
  });
  const poly = (list: number[][], col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (const [x, y] of list) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  };
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1e0f08';
  poly(pts, '#5b3a24');
  ctx.stroke();
  poly([pts[3], pts[4], pts[5], [32, 30]], '#a9754a');
  poly([pts[0], pts[1], pts[2], [32, 30]], '#3a2114');
});

/** Bụi đất mềm: tắt hẳn trước mép ảnh. */
export const texDust = (s: Phaser.Scene) => makeTex(s, 'wk-dust', 256, 256, (ctx) => {
  const rnd = seeded(5);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 62, r = 24 + rnd() * 34, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.26)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
});

/** Luồng sáng rọi từ cửa trời: hai mép mềm, thon dần và tắt trước khi chạm đất. */
export const texShaft = (s: Phaser.Scene) => makeTex(s, 'wk-shaft', 256, 512, (ctx, w, h) => {
  for (let y = 0; y < h; y++) {
    const k = y / h, half = 122 * (1 - 0.72 * k), a = Math.min(1, k * 8) * (1 - k) ** 0.7;
    const g = ctx.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
    g.addColorStop(0, 'rgba(255,170,50,0)');
    g.addColorStop(0.35, `rgba(255,196,84,${(0.45 * a).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(255,238,184,${(0.8 * a).toFixed(3)})`);
    g.addColorStop(0.65, `rgba(255,196,84,${(0.45 * a).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,170,50,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, w, 1);
  }
});

/** Lá cuốn theo gió. */
export const texLeaf = (s: Phaser.Scene) => makeTex(s, 'wk-leaf', 64, 40, (ctx) => {
  for (const [col, k] of [['#4d1408', 1], ['#e2572a', 0.76]] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(32 - 30 * k, 20);
    ctx.quadraticCurveTo(28, 20 - 24 * k, 32 + 30 * k, 20);
    ctx.quadraticCurveTo(28, 20 + 24 * k, 32 - 30 * k, 20);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 20);
  ctx.lineTo(56, 20);
  ctx.stroke();
});

/** Sao chạm gậy: cánh nhọn đặc, viền đỏ, lòng vàng. */
export const texStar = (s: Phaser.Scene) => makeTex(s, 'wk-star', 384, 384, (ctx) => {
  const rnd = seeded(33);
  const len = Array.from({ length: 12 }, (_, i) => (i % 3 ? 0.55 : 0.92) + rnd() * 0.12);
  for (const [col, k, inner] of [['#5a0f08', 1, 0.4], ['#e0361c', 0.9, 0.37], ['#ffc53a', 0.72, 0.31], ['#fff6cf', 0.42, 0.2]] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    len.forEach((l, i) => {
      const a = (i / 12) * TAU, b = a + TAU / 24;
      ctx.lineTo(192 + Math.cos(a) * 186 * l * k, 192 + Math.sin(a) * 186 * l * k);
      ctx.lineTo(192 + Math.cos(b) * 186 * inner, 192 + Math.sin(b) * 186 * inner);
    });
    ctx.closePath();
    ctx.fill();
  }
});
