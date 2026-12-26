/** Tranh hiệu ứng của Thanh Sương, vẽ bằng canvas một lần khi dùng tới: băng, sương và những đường thẳng. */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Ctx = CanvasRenderingContext2D;

const NAVY = '#1c2f6b';
const ICE = '#bfd4ff';

/** Tranh gốc của kiếm (khai báo ở SKILL_ART trong SpellArt.ts). */
const BLADE = 'fxart-frost_sword';

/**
 * Thanh phi kiếm nằm ngang, mũi bên phải. Thu nhỏ sẵn từ tranh vẽ để không răng cưa khi bay cả đàn.
 * Tranh chưa tải kịp thì dùng bản vẽ nét (khoá riêng, để lần sau vẫn lấy được tranh đẹp).
 */
export function texSword(s: Scene): string {
  if (s.textures.exists(BLADE)) {
    return makeTex(s, 'ts-sword', 256, 62, (ctx, w, h) => {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(s.textures.get(BLADE).getSourceImage() as HTMLImageElement, 0, 0, w, h);
    });
  }
  return makeTex(s, 'ts-sword-line', 256, 62, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(252, 31);
    ctx.lineTo(222, 21);
    ctx.lineTo(76, 22);
    ctx.lineTo(76, 40);
    ctx.lineTo(222, 41);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 21, 0, 41);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, ICE);
    g.addColorStop(0.52, '#7fa2f0');
    g.addColorStop(1, '#4f74d4');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = NAVY;
    ctx.fillRect(66, 12, 11, 38);
    ctx.fillRect(12, 26, 54, 10);
  });
}

/** Hoa sương sáu nhánh toàn nét thẳng, nhìn từ trên. */
export const texFrost = (s: Scene) => makeTex(s, 'ts-frost', 640, 640, (ctx) => {
  const c = 320, rnd = seeded(61);
  const halo = ctx.createRadialGradient(c, c, 20, c, c, 312);
  halo.addColorStop(0, 'rgba(226,238,255,0.62)');
  halo.addColorStop(0.6, 'rgba(160,190,255,0.26)');
  halo.addColorStop(1, 'rgba(120,156,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 640, 640);
  ctx.translate(c, c);
  ctx.lineCap = 'butt';
  const line = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    for (const [col, lw] of [['rgba(28,47,107,0.72)', w + 5], ['#ffffff', w]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  };
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    line(0, 0, 0, -300, 8);
    for (const [d, l] of [[92, 74], [156, 92], [218, 64], [264, 34]] as const) for (const side of [-1, 1]) line(0, -d, side * l * 0.82, -d - l * 0.58, 5);
    ctx.restore();
    // vết rạn thẳng giữa hai nhánh
    ctx.save();
    ctx.rotate(((i + 0.5) / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.2);
    line(0, -60, 0, -190 - rnd() * 70, 3.5);
    ctx.restore();
  }
  // lục giác lõi
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) ctx.lineTo(Math.sin((i / 6) * Math.PI * 2) * 60, -Math.cos((i / 6) * Math.PI * 2) * 60);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 5;
  ctx.stroke();
});

function facet(ctx: Ctx, pts: readonly (readonly [number, number])[], fill: string): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Mảnh băng vỡ mặt vát, 3 kiểu. */
export const texIce = (s: Scene, i: number) => makeTex(s, `ts-ice${i % 3}`, 72, 128, (ctx) => {
  const rnd = seeded(83 + (i % 3) * 7), j = (n: number) => (rnd() - 0.5) * n;
  const top: [number, number] = [36 + j(18), 5], bottom: [number, number] = [36 + j(18), 123], left: [number, number] = [8 + rnd() * 8, 52 + j(34)], right: [number, number] = [64 - rnd() * 8, 60 + j(34)], mid: [number, number] = [34 + j(14), 62 + j(24)];
  facet(ctx, [top, left, mid], '#ffffff');
  facet(ctx, [top, right, mid], '#cfe0ff');
  facet(ctx, [bottom, left, mid], '#9dbaf7');
  facet(ctx, [bottom, right, mid], '#5f86e8');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  for (const [n, p] of [top, right, bottom, left].entries()) n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
  ctx.closePath();
  ctx.stroke();
});

/** Vết chém sương: đường thẳng rất dài, lõi trắng, hai mép xanh, có gai băng mọc hai bên. */
export const texRime = (s: Scene) => makeTex(s, 'ts-rime', 640, 96, (ctx) => {
  const rnd = seeded(97);
  for (let i = 0; i < 46; i++) {
    const x = 26 + rnd() * 588, side = i % 2 ? 1 : -1, len = (8 + rnd() * 34) * (1 - Math.abs(x - 320) / 380), w = 3 + rnd() * 5;
    facet(ctx, [[x - w, 48], [x + w, 48], [x + 10 + rnd() * 10, 48 + side * len]], i % 3 ? 'rgba(191,212,255,0.92)' : 'rgba(95,134,232,0.85)');
  }
  for (const [half, col] of [[9, '#5f86e8'], [6, ICE], [3, '#ffffff']] as const) facet(ctx, [[4, 48], [320, 48 - half], [636, 48], [320, 48 + half]], col);
});
