/** Tranh hiệu ứng của Hằng Nga, vẽ bằng canvas một lần khi dùng tới: sen, hoa quế, vành pha trăng, khăn sa. Nét mềm, cánh tròn. */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Ctx = CanvasRenderingContext2D;

const PLUM = '#5b2450';
const ROSE = '#ff9ad5';
const MOON = '#fff6d8';

function petal(ctx: Ctx, len: number, half: number, fill: string | CanvasGradient, line = PLUM, width = 3): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(half * 1.25, -len * 0.3, half * 0.95, -len * 0.78, 0, -len);
  ctx.bezierCurveTo(-half * 0.95, -len * 0.78, -half * 1.25, -len * 0.3, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Sen nở nhìn từ trên: ba lớp cánh hồng nhạt, gương sen vàng. */
export const texLotus = (s: Scene) => makeTex(s, 'hn-lotus', 512, 512, (ctx) => {
  ctx.translate(256, 256);
  for (const [n, len, half, turn, tip, root] of [[12, 244, 52, 0, '#ffd3ee', '#e873b8'], [10, 190, 48, 0.3, '#ffe4f5', '#f18cc8'], [8, 134, 40, 0.1, '#fffafd', '#ffb3de']] as const) {
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate((i / n) * Math.PI * 2 + turn);
      const g = ctx.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, root);
      g.addColorStop(0.65, tip);
      g.addColorStop(1, '#ffffff');
      petal(ctx, len, half, g, 'rgba(142,58,112,0.75)', 3.5);
      ctx.strokeStyle = 'rgba(214,92,160,0.4)';
      ctx.lineWidth = 2;
      for (const k of [-0.35, 0, 0.35]) {
        ctx.beginPath();
        ctx.moveTo(0, -len * 0.25);
        ctx.quadraticCurveTo(half * k, -len * 0.6, half * k * 0.5, -len * 0.88);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, 7);
  ctx.fillStyle = '#ffd45e';
  ctx.fill();
  ctx.strokeStyle = '#a86a10';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#a86a10';
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 26;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 5, 0, 7);
    ctx.fill();
  }
});

/** Bông hoa quế bốn cánh vàng. */
export const texBloom = (s: Scene) => makeTex(s, 'hn-bloom', 96, 96, (ctx) => {
  ctx.translate(48, 48);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i / 4) * Math.PI * 2 + 0.4);
    const g = ctx.createLinearGradient(0, 0, 0, -44);
    g.addColorStop(0, '#ffae2e');
    g.addColorStop(1, '#fff0b4');
    petal(ctx, 44, 21, g, '#8f5608', 3);
    ctx.restore();
  }
  ctx.fillStyle = '#c96f12';
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, 7);
  ctx.fill();
});

/** Vành pha trăng: tám mặt trăng từ non tới tròn rồi khuyết, nối trên một vành sáng. */
export const texPhases = (s: Scene) => makeTex(s, 'hn-phases', 720, 720, (ctx) => {
  const c = 360;
  const base = ctx.createRadialGradient(c, c, 120, c, c, 352);
  base.addColorStop(0, 'rgba(255,190,228,0)');
  base.addColorStop(0.72, 'rgba(255,190,228,0.24)');
  base.addColorStop(1, 'rgba(255,240,214,0.5)');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(c, c, 352, 0, 7);
  ctx.fill();
  for (const [r, w, col] of [[350, 5, MOON], [340, 2, ROSE], [262, 3, MOON], [252, 2, ROSE]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, 7);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = 36;
    ctx.save();
    ctx.translate(c + Math.cos(a) * 301, c + Math.sin(a) * 301);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.fillStyle = 'rgba(91,36,80,0.85)';
    ctx.fill();
    // phần sáng: nửa hình tròn cộng hoặc trừ một nửa hình bầu dục
    const phase = i / 8, lit = Math.cos(phase * Math.PI * 2), right = phase > 0.5 ? 1 : -1;
    if (i !== 4) {
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, right < 0);
      ctx.ellipse(0, 0, Math.abs(lit) * r, r, 0, Math.PI / 2, -Math.PI / 2, (right < 0) === lit > 0);
      ctx.closePath();
      ctx.fillStyle = MOON;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.strokeStyle = MOON;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
    // hoa quế xen giữa hai mặt trăng
    const b = a + Math.PI / 8;
    ctx.fillStyle = '#ffd45e';
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.translate(c + Math.cos(b) * 301, c + Math.sin(b) * 301);
      ctx.rotate(b + (k / 4) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, -9, 6, 10, 0, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  }
});

/** Quạt sáng rọi từ mặt trăng xuống: hẹp ở trên, xoè ở dưới, có sợi dọc. Màu trắng để nhuộm, chân ở đáy ảnh. */
export const texBeam = (s: Scene) => makeTex(s, 'hn-beam', 256, 384, (ctx) => {
  const rnd = seeded(31);
  for (let i = 0; i < 64; i++) {
    const t = (i / 63) * 2 - 1, x0 = 128 + t * 44, x1 = 128 + t * 121, w = 3 + rnd() * 5;
    ctx.fillStyle = `rgba(255,255,255,${((1 - Math.abs(t) ** 2.6) * (0.14 + rnd() * 0.28)).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0 - w * 0.4, 0);
    ctx.lineTo(x0 + w * 0.4, 0);
    ctx.lineTo(x1 + w, 384);
    ctx.lineTo(x1 - w, 384);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createLinearGradient(0, 0, 0, 384);
  for (const [at, a] of [[0, 0], [0.14, 0.95], [0.7, 0.8], [0.92, 0.55], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 384);
});

/** Khăn sa hồng phủ xuống người được che: chuông vải mỏng có nếp, viền hoa quế. Chân ở đáy ảnh. */
export const texVeil = (s: Scene) => makeTex(s, 'hn-veil', 320, 384, (ctx) => {
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(18, 352);
    ctx.bezierCurveTo(24, 190, 66, 26, 160, 14);
    ctx.bezierCurveTo(254, 26, 296, 190, 302, 352);
    for (let i = 0; i < 6; i++) {
      const x1 = 302 - ((i + 1) / 6) * 284, xm = 302 - ((i + 0.5) / 6) * 284;
      ctx.quadraticCurveTo(xm, i % 2 ? 338 : 380, x1, 354);
    }
    ctx.closePath();
  };
  body();
  const g = ctx.createLinearGradient(0, 0, 0, 380);
  g.addColorStop(0, 'rgba(255,246,216,0.62)');
  g.addColorStop(0.5, 'rgba(255,170,220,0.4)');
  g.addColorStop(1, 'rgba(255,120,196,0.66)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const rnd = seeded(14);
  for (let i = 0; i < 17; i++) {
    const x = 10 + i * 19 + rnd() * 8;
    ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.55)' : 'rgba(196,66,146,0.34)';
    ctx.lineWidth = 2 + rnd() * 6;
    ctx.beginPath();
    ctx.moveTo(160 + (x - 160) * 0.18, 12);
    ctx.quadraticCurveTo(160 + (x - 160) * 0.86, 130, x, 384);
    ctx.stroke();
  }
  ctx.restore();
  body();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 4;
  ctx.stroke();
});

/** Giọt linh dược màu ngọc, có vệt sáng. */
export const texDrop = (s: Scene) => makeTex(s, 'hn-drop', 72, 112, (ctx) => {
  ctx.beginPath();
  ctx.moveTo(36, 6);
  ctx.bezierCurveTo(46, 40, 66, 56, 64, 78);
  ctx.bezierCurveTo(62, 98, 48, 106, 36, 106);
  ctx.bezierCurveTo(24, 106, 10, 98, 8, 78);
  ctx.bezierCurveTo(6, 56, 26, 40, 36, 6);
  ctx.closePath();
  const g = ctx.createRadialGradient(28, 74, 4, 36, 76, 40);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, '#bff7e4');
  g.addColorStop(1, '#3fb89a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#17604f';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(24, 70, 5, 13, 0.35, 0, 7);
  ctx.fill();
});
