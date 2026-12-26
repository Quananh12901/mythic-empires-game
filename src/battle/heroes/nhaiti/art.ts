/** Tranh hiệu ứng của Nhai Tí, vẽ bằng canvas một lần khi dùng tới: nét mảnh, sắc, đen như mực với mép lục neon. */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Ctx = CanvasRenderingContext2D;

const INK = '#0b120e';
const LIME = '#a8f03c';
const PALE = '#ecffc0';

/** Thân lưỡi nanh nằm ngang: mép trên vồng, mép dưới lõm, hai đầu nhọn như kim. */
function fangPath(ctx: Ctx, up: number, low: number): void {
  ctx.beginPath();
  ctx.moveTo(6, 150);
  ctx.bezierCurveTo(130, 150 - up, 360, 150 - up * 1.12, 506, 92);
  ctx.bezierCurveTo(370, 150 - low, 150, 150 - low * 0.72, 6, 150);
  ctx.closePath();
}

/** Lưỡi nanh: cung mảnh, ruột mực, mép ngoài sáng. Đầu bên phải là mũi dao. */
export const texFang = (s: Scene) => makeTex(s, 'nt-fang', 512, 200, (ctx) => {
  fangPath(ctx, 126, 58);
  ctx.fillStyle = 'rgba(168,240,60,0.28)';
  ctx.fill();
  ctx.save();
  fangPath(ctx, 112, 64);
  const g = ctx.createLinearGradient(0, 40, 0, 120);
  g.addColorStop(0, PALE);
  g.addColorStop(0.2, LIME);
  g.addColorStop(0.42, '#2f5a1c');
  g.addColorStop(0.62, INK);
  g.addColorStop(1, INK);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // thớ tốc độ chạy dọc lưỡi
  const rnd = seeded(12);
  for (let i = 0; i < 26; i++) {
    const y = 66 + rnd() * 46;
    ctx.strokeStyle = rnd() < 0.4 ? 'rgba(168,240,60,0.6)' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 0.8 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(30 + rnd() * 160, y + 18);
    ctx.quadraticCurveTo(260, y - 18, 330 + rnd() * 170, y + 2);
    ctx.stroke();
  }
  ctx.restore();
  // mép dao trắng gắt
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 132);
  ctx.bezierCurveTo(150, 42, 350, 26, 498, 90);
  ctx.stroke();
});

/** Vết cắt hé ra: khe đen hình thoi rất dài, mép lục, rìa trắng. */
export const texSlit = (s: Scene) => makeTex(s, 'nt-slit', 512, 72, (ctx) => {
  const lens = (k: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(256 - 252 * (0.94 + 0.06 * k), 36);
    ctx.quadraticCurveTo(220, 36 - 34 * k, 256 + 252 * (0.94 + 0.06 * k), 36);
    ctx.quadraticCurveTo(292, 36 + 34 * k, 256 - 252 * (0.94 + 0.06 * k), 36);
    ctx.fillStyle = color;
    ctx.fill();
  };
  lens(1, 'rgba(168,240,60,0.55)');
  lens(0.78, LIME);
  lens(0.62, '#ffffff');
  lens(0.42, INK);
});

/** Con mắt rồng: tròng lục, đồng tử dựng đứng, khoé mắt kéo dài như vết mực. */
export const texEye = (s: Scene) => makeTex(s, 'nt-eye', 512, 256, (ctx) => {
  const almond = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(256 - 226 * k, 142);
    ctx.bezierCurveTo(256 - 120 * k, 142 - 118 * k, 256 + 90 * k, 142 - 112 * k, 256 + 236 * k, 142 - 58 * k);
    ctx.bezierCurveTo(256 + 130 * k, 142 + 66 * k, 256 - 60 * k, 142 + 92 * k, 256 - 226 * k, 142);
    ctx.closePath();
  };
  // quầng mực quanh mắt
  ctx.fillStyle = 'rgba(5,10,7,0.85)';
  almond(1.08);
  ctx.fill();
  ctx.save();
  almond(0.9);
  const g = ctx.createRadialGradient(262, 128, 8, 262, 128, 190);
  g.addColorStop(0, '#fdffe0');
  g.addColorStop(0.22, '#d8ff6e');
  g.addColorStop(0.55, '#86cc26');
  g.addColorStop(1, '#22470e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  const rnd = seeded(5);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r0 = 26 + rnd() * 12, r1 = 60 + rnd() * 110;
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(20,50,8,0.4)' : 'rgba(250,255,190,0.4)';
    ctx.lineWidth = 1 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(262 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(262 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }
  // đồng tử
  ctx.fillStyle = '#050805';
  ctx.beginPath();
  ctx.moveTo(262, 34);
  ctx.quadraticCurveTo(290, 128, 262, 226);
  ctx.quadraticCurveTo(234, 128, 262, 34);
  ctx.fill();
  // bóng mi trên
  const lid = ctx.createLinearGradient(0, 30, 0, 130);
  lid.addColorStop(0, 'rgba(0,0,0,0.75)');
  lid.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lid;
  ctx.fillRect(0, 0, 512, 130);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(228, 100, 13, 9, -0.5, 0, 7);
  ctx.fill();
  // viền mực và mép sáng
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#050805';
  ctx.lineWidth = 12;
  almond(0.96);
  ctx.stroke();
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 3;
  almond(1.05);
  ctx.stroke();
});

/** Bóng mực xé tơi theo một phía, 3 kiểu: thân thể tan ra khi ẩn mình. */
export const texShade = (s: Scene, i: number) => makeTex(s, `nt-shade${i % 3}`, 320, 192, (ctx) => {
  const rnd = seeded(70 + (i % 3) * 11);
  for (let n = 0; n < 15; n++) {
    const y = 96 + (rnd() + rnd() - 1) * 66, x0 = 210 + rnd() * 70, len = 90 + rnd() * 170, w = 9 + rnd() * 24, bend = (rnd() - 0.5) * 60;
    ctx.beginPath();
    ctx.moveTo(x0, y - w / 2);
    ctx.quadraticCurveTo(x0 - len * 0.5, y - w * 0.4 + bend, x0 - len, y + bend * 0.7);
    ctx.quadraticCurveTo(x0 - len * 0.45, y + w * 0.7 + bend, x0, y + w / 2);
    ctx.quadraticCurveTo(x0 + w * 0.7, y, x0, y - w / 2);
    ctx.closePath();
    ctx.fillStyle = n % 4 === 3 ? 'rgba(48,86,24,0.8)' : `rgba(9,15,11,${(0.62 + rnd() * 0.36).toFixed(2)})`;
    ctx.fill();
  }
  // vài sợi lục như kẽ sáng trong khói
  for (let n = 0; n < 5; n++) {
    const y = 60 + rnd() * 72;
    ctx.strokeStyle = 'rgba(168,240,60,0.75)';
    ctx.lineWidth = 1.5 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(240 - rnd() * 40, y);
    ctx.quadraticCurveTo(150, y + (rnd() - 0.5) * 40, 50 + rnd() * 50, y + (rnd() - 0.5) * 60);
    ctx.stroke();
  }
});
