/** Tranh hiệu ứng của Ngưu Ma Vương, vẽ bằng canvas một lần khi dùng tới: sắt, đồng và đá. Khối đặc, viền sẫm, cạnh nặng. */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type Scene = Phaser.Scene;
type Pt = [number, number];

const INK = '#1c1008';
const BRONZE = '#c8843f';
const HOT = '#ffdba6';

function poly(ctx: Ctx, pts: readonly Pt[], fill: string, line = '', width = 0): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!width) return;
  ctx.strokeStyle = line;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Vệt quét của cây côn sắt: ruột sắt mờ dần vào trong, đai đồng, mép nóng, viền mực. Bụng cung quay sang phải. */
export const texSweep = (s: Scene) => makeTex(s, 'nm-sweep', 512, 512, (ctx) => {
  const c = 256, rnd = seeded(31);
  const crescent = (r: number, thick: number, span: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = -span + (2 * span * i) / 44;
      ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    for (let i = 44; i >= 0; i--) {
      const a = -span + (2 * span * i) / 44, t = thick * Math.max(0, Math.cos((a / span) * (Math.PI / 2))) ** 0.7;
      ctx.lineTo(c + Math.cos(a) * (r - t), c + Math.sin(a) * (r - t));
    }
    ctx.closePath();
  };
  const g = ctx.createRadialGradient(c, c, 120, c, c, 244);
  g.addColorStop(0, 'rgba(38,22,10,0)');
  g.addColorStop(0.45, 'rgba(60,38,22,0.72)');
  g.addColorStop(0.68, 'rgba(96,62,36,0.95)');
  g.addColorStop(0.7, BRONZE);
  g.addColorStop(0.88, '#e8a557');
  g.addColorStop(0.9, HOT);
  g.addColorStop(1, HOT);
  crescent(244, 122, 1.36);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // thớ xước theo chiều quét
  for (let i = 0; i < 46; i++) {
    const r = 140 + rnd() * 96, a = -1.3 + rnd() * 2, l = 0.25 + rnd() * 0.7;
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(28,16,8,0.5)' : 'rgba(255,214,150,0.5)';
    ctx.lineWidth = 1 + rnd() * 3.5;
    ctx.beginPath();
    ctx.arc(c, c, r, a, a + l);
    ctx.stroke();
  }
  // khía đồng trên đai
  ctx.strokeStyle = 'rgba(60,32,12,0.75)';
  ctx.lineWidth = 5;
  for (let a = -1.1; a < 1.12; a += 0.085) {
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 206, c + Math.sin(a) * 206);
    ctx.lineTo(c + Math.cos(a + 0.045) * 226, c + Math.sin(a + 0.045) * 226);
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineCap = 'round';
  for (const [r, w, col, sp] of [[246, 8, INK, 1.3], [204, 5, INK, 1.12]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, -sp, sp);
    ctx.stroke();
  }
});

/** Tảng đá bật khỏi đất, 3 kiểu; chân ở đáy ảnh. */
export const texSlab = (s: Scene, i: number) => makeTex(s, `nm-slab${i % 3}`, 176, 236, (ctx) => {
  const rnd = seeded(41 + (i % 3) * 9), j = (n: number) => (rnd() - 0.5) * n;
  const top: Pt = [92 + j(44), 16 + rnd() * 16];
  const left: Pt[] = [[20 + j(12), 232], [16 + j(14), 146 + j(24)], [44 + j(18), 74 + j(24)]];
  const right: Pt[] = [[130 + j(16), 58 + j(26)], [160 + j(12), 132 + j(26)], [156 + j(10), 232]];
  const ridge: Pt[] = [[96 + j(20), 104 + j(20)], [84 + j(24), 170 + j(18)], [92, 232]];
  poly(ctx, [...left, top, ...ridge], '#a88f70');
  poly(ctx, [top, ...right, ...[...ridge].reverse()], '#5a4a3a');
  // mặt vát hứng sáng ở đỉnh
  poly(ctx, [left[2], top, ridge[0], [58 + j(8), 112 + j(10)]], '#cdb592');
  // mạch đồng chảy trong khe
  ctx.lineCap = 'round';
  for (const [w, col] of [[9, 'rgba(120,58,14,0.9)'], [4, '#ffb45a']] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(ridge[0][0] + 14, ridge[0][1] + 6);
    ctx.lineTo(ridge[1][0] + 26, ridge[1][1] - 14);
    ctx.lineTo(ridge[1][0] + 16, ridge[1][1] + 22);
    ctx.lineTo(118, 230);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(60,42,26,0.7)';
  ctx.lineWidth = 3;
  for (let n = 0; n < 5; n++) {
    const x = 34 + rnd() * 44, y = 110 + rnd() * 90;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8 + rnd() * 16, y + 8 + rnd() * 18);
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  [...left, top, ...right].forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  // chân đá chìm vào đất
  ctx.globalCompositeOperation = 'destination-out';
  const g = ctx.createLinearGradient(0, 196, 0, 236);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 196, 176, 40);
});

/** Dấu móng chẻ đôi in trên đất, mép còn nóng. */
export const texHoof = (s: Scene) => makeTex(s, 'nm-hoof', 192, 128, (ctx) => {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(96 + side * 34, 66);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(-22, 34);
    ctx.bezierCurveTo(-30, -6, -16, -46, 6, -52);
    ctx.bezierCurveTo(34, -34, 40, 8, 28, 40);
    ctx.bezierCurveTo(12, 54, -14, 50, -22, 34);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,170,80,0.35)';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.fillStyle = '#170c05';
    ctx.fill();
    ctx.strokeStyle = '#ffb45a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }
});

/** Vòng âm thanh như vành trống đồng: hai gờ đồng, hàng răng cưa, hàng chấm. Dùng cho tiếng gầm và cú dậm. */
export const texGong = (s: Scene) => makeTex(s, 'nm-gong', 640, 640, (ctx) => {
  const c = 320;
  const inner = ctx.createRadialGradient(c, c, 120, c, c, 262);
  inner.addColorStop(0, 'rgba(200,132,63,0)');
  inner.addColorStop(1, 'rgba(200,132,63,0.34)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(c, c, 262, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,72,30,0.92)';
  ctx.lineWidth = 46;
  ctx.beginPath();
  ctx.arc(c, c, 286, 0, 7);
  ctx.stroke();
  const teeth = 56;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, b = a + Math.PI / teeth, d = a + (Math.PI * 2) / teeth;
    poly(ctx, [[c + Math.cos(a) * 270, c + Math.sin(a) * 270], [c + Math.cos(b) * 298, c + Math.sin(b) * 298], [c + Math.cos(d) * 270, c + Math.sin(d) * 270]], BRONZE);
  }
  ctx.fillStyle = HOT;
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * 250, c + Math.sin(a) * 250, 4.2, 0, 7);
    ctx.fill();
  }
  for (const [r, w, col] of [[309, 9, INK], [303, 5, HOT], [264, 5, INK], [268, 3, HOT], [238, 3, 'rgba(255,219,166,0.7)']] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, 7);
    ctx.stroke();
  }
});

/** Đôi sừng nhỏ hiện trên đầu kẻ bị khiêu khích. */
export const texHorns = (s: Scene) => makeTex(s, 'nm-horns', 192, 144, (ctx) => {
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(96, 0);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(8, 122);
    ctx.bezierCurveTo(40, 134, 86, 112, 84, 60);
    ctx.bezierCurveTo(83, 36, 72, 20, 62, 10);
    ctx.bezierCurveTo(64, 44, 56, 74, 8, 84);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 120, 80, 10);
    g.addColorStop(0, '#8a4e1e');
    g.addColorStop(0.35, '#e8b06a');
    g.addColorStop(1, '#fff4dc');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,36,12,0.7)';
    ctx.lineWidth = 4;
    for (const [x0, y0, x1, y1] of [[30, 82, 34, 122], [50, 72, 60, 112], [62, 54, 80, 84]]) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }
  poly(ctx, [[82, 78], [110, 78], [116, 104], [96, 136], [76, 104]], '#b5482a', INK, 7);
});

/** Tấm giáp đồng có đinh tán, xoay quanh thân lúc thủ thế. */
export const texPlate = (s: Scene) => makeTex(s, 'nm-plate', 144, 188, (ctx) => {
  const edge: Pt[] = [[72, 8], [132, 34], [128, 118], [72, 180], [16, 118], [12, 34]];
  const g = ctx.createLinearGradient(12, 0, 132, 180);
  g.addColorStop(0, '#f2b974');
  g.addColorStop(0.45, BRONZE);
  g.addColorStop(1, '#6e3f1a');
  ctx.lineJoin = 'round';
  poly(ctx, edge, INK, INK, 10);
  ctx.beginPath();
  edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  const inset = edge.map(([x, y]): Pt => [72 + (x - 72) * 0.74, 92 + (y - 92) * 0.74]);
  poly(ctx, inset, 'rgba(60,30,10,0.35)', HOT, 4);
  // mặt trâu khắc giản lược
  ctx.strokeStyle = '#4a260c';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(72 + side * 10, 84);
    ctx.bezierCurveTo(72 + side * 34, 88, 72 + side * 40, 66, 72 + side * 34, 50);
    ctx.stroke();
  }
  poly(ctx, [[56, 86], [88, 86], [82, 118], [72, 130], [62, 118]], '#4a260c');
  ctx.fillStyle = HOT;
  for (const [x, y] of edge) {
    ctx.beginPath();
    ctx.arc(72 + (x - 72) * 0.86, 92 + (y - 92) * 0.86, 5, 0, 7);
    ctx.fill();
  }
});
