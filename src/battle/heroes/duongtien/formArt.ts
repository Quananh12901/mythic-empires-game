/**
 * Tranh hiệu ứng của Pháp Tướng, vẽ bằng canvas một lần khi dùng tới. Cùng bảng màu với `art.ts`: bạc trắng trên nền đen, rìa tím rất nhạt.
 * Thiên Cẩu, ngọn núi, dây xích và mũi giáo là tranh vẽ tay, cắt bằng tools/cut_duongtien.py.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Ctx = CanvasRenderingContext2D;

const INK = '#06050c';
const RIM = '#c9b8ff';
const TAU = Math.PI * 2;
const white = (a: number) => `rgba(255,255,255,${a.toFixed(3)})`;
const rim = (a: number) => `rgba(201,184,255,${a.toFixed(3)})`;

/** Bán kính đĩa mặt trời và đĩa nhật thực trong tấm 512 px. */
export const DISC = 150;

/** Tia toả quanh đĩa: dài ngắn không đều, mảnh dần ra ngoài. */
function corona(ctx: Ctx, seed: number, n: number, from: number, reach: number, wide: number, color: (a: number) => string): void {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd() * 0.8) / n) * TAU, len = reach * (0.35 + 0.65 * rnd() ** 1.6), w = wide * (0.5 + rnd());
    const x0 = Math.cos(a) * from, y0 = Math.sin(a) * from, x1 = Math.cos(a) * (from + len), y1 = Math.sin(a) * (from + len);
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, color(0.75));
    g.addColorStop(1, color(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 - Math.sin(a) * w, y0 + Math.cos(a) * w);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x0 + Math.sin(a) * w, y0 - Math.cos(a) * w);
    ctx.fill();
  }
}

/** Mặt trời trắng: đĩa sáng, vân ngọc mờ, tia ngắn quanh vành. */
export const texSun = (s: Scene) => makeTex(s, 'dt-sun', 512, 512, (ctx) => {
  ctx.translate(256, 256);
  const halo = ctx.createRadialGradient(0, 0, DISC * 0.9, 0, 0, 254);
  halo.addColorStop(0, rim(0.85));
  halo.addColorStop(0.35, rim(0.3));
  halo.addColorStop(1, rim(0));
  ctx.fillStyle = halo;
  ctx.fillRect(-256, -256, 512, 512);
  corona(ctx, 19, 64, DISC - 4, 88, 5, white);
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, DISC, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  const shade = ctx.createRadialGradient(-40, -46, 20, 0, 0, DISC);
  shade.addColorStop(0, 'rgba(255,255,255,0)');
  shade.addColorStop(0.72, 'rgba(214,204,246,0.22)');
  shade.addColorStop(1, 'rgba(160,140,222,0.5)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, DISC, 0, TAU);
  ctx.fill();
});

/** Nhật thực: đĩa đen, vành sáng mảnh, một chỗ loé như mặt nhẫn, quầng tơ toả ra. */
export const texEclipse = (s: Scene) => makeTex(s, 'dt-eclipse', 512, 512, (ctx) => {
  ctx.translate(256, 256);
  const halo = ctx.createRadialGradient(0, 0, DISC * 0.94, 0, 0, 250);
  halo.addColorStop(0, white(0.85));
  halo.addColorStop(0.12, rim(0.55));
  halo.addColorStop(0.45, rim(0.16));
  halo.addColorStop(1, rim(0));
  ctx.fillStyle = halo;
  ctx.fillRect(-256, -256, 512, 512);
  corona(ctx, 31, 90, DISC - 2, 98, 2.6, white);
  corona(ctx, 37, 26, DISC - 2, 104, 6, rim);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, DISC, 0, TAU);
  ctx.fill();
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, DISC, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, DISC - 1, -1.35, -0.2);
  ctx.stroke();
  const x = Math.cos(-0.78) * DISC, y = Math.sin(-0.78) * DISC, spot = ctx.createRadialGradient(x, y, 0, x, y, 60);
  spot.addColorStop(0, white(1));
  spot.addColorStop(0.3, white(0.7));
  spot.addColorStop(1, rim(0));
  ctx.shadowBlur = 0;
  ctx.fillStyle = spot;
  ctx.fillRect(x - 60, y - 60, 120, 120);
});

/** Nhát quét của trường đao: vành trăng ruột đen, mép ngoài trắng gắt, đuôi tơi ra như cọ khô. Đầu lưỡi ở bên phải, đuôi vòng theo chiều kim đồng hồ. */
export const texSweep = (s: Scene) => makeTex(s, 'dt-sweep', 512, 512, (ctx) => {
  const N = 72, span = 2.75, R = 236, rnd = seeded(61);
  ctx.translate(256, 256);
  const wide = (t: number) => 92 * Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * (1 - t) ** 0.72;
  const band = (from: number, to: number) => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * span, r = R - wide(t) * from; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    for (let i = N; i >= 0; i--) { const t = i / N, a = t * span, r = R - wide(t) * to; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
  };
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 20;
  band(0, 1);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.shadowBlur = 0;
  // thớ bạc chạy theo lưỡi
  for (let i = 0; i < 26; i++) {
    const k = 0.2 + rnd() * 0.75, a0 = rnd() * 0.5, a1 = a0 + 0.5 + rnd() * 1.5;
    ctx.strokeStyle = rnd() < 0.5 ? rim(0.2 + rnd() * 0.4) : white(0.12 + rnd() * 0.3);
    ctx.lineWidth = 0.8 + rnd() * 2;
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) { const a = a0 + ((a1 - a0) * j) / 20, r = R - wide(Math.min(1, a / span)) * k; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    ctx.stroke();
  }
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 14;
  band(0, 0.17);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.shadowBlur = 0;
  band(0.93, 1);
  ctx.fillStyle = rim(0.85);
  ctx.fill();
  // cọ khô: bứt sợi ở nửa đuôi
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46; i++) {
    const r = R - 92 * rnd(), a0 = 1 + rnd() * 1.1;
    ctx.strokeStyle = `rgba(0,0,0,${(0.35 + rnd() * 0.6).toFixed(2)})`;
    ctx.lineWidth = 1 + rnd() * 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a0 + 0.6 + rnd() * 1.4);
    ctx.stroke();
  }
});

/** Hàm răng trên của Thiên Cẩu, chĩa xuống. Hàm dưới là tấm này lật ngược. */
export const texFangs = (s: Scene) => makeTex(s, 'dt-fangs', 1024, 384, (ctx, w) => {
  const rnd = seeded(83), n = 13, step = w / n, gum = 96;
  const flesh = ctx.createLinearGradient(0, 0, 0, gum + 60);
  flesh.addColorStop(0, 'rgba(4,3,9,0)');
  flesh.addColorStop(0.35, 'rgba(4,3,9,0.96)');
  flesh.addColorStop(1, '#0d0a18');
  ctx.fillStyle = flesh;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, gum + 26);
  for (let i = n; i > 0; i--) ctx.quadraticCurveTo((i - 0.5) * step, gum + 74, (i - 1) * step, gum + 26);
  ctx.closePath();
  ctx.fill();
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const big = i % 4 === 2, len = (big ? 264 : 132 + rnd() * 54), half = step * (big ? 0.5 : 0.42), x = (i + 0.5) * step, lean = (rnd() - 0.5) * 18, top = gum + (big ? 0 : 14);
    const tooth = () => {
      ctx.beginPath();
      ctx.moveTo(x - half, top + 14);
      ctx.quadraticCurveTo(x, top - 16, x + half, top + 14);
      ctx.bezierCurveTo(x + half * 0.92, top + len * 0.45, x + lean + half * 0.3, top + len * 0.82, x + lean, top + len);
      ctx.bezierCurveTo(x + lean - half * 0.42, top + len * 0.78, x - half * 0.95, top + len * 0.42, x - half, top + 14);
      ctx.closePath();
    };
    ctx.shadowColor = RIM;
    ctx.shadowBlur = 20;
    const g = ctx.createLinearGradient(0, top, 0, top + len);
    g.addColorStop(0, '#5d5384');
    g.addColorStop(0.28, '#cfc6ea');
    g.addColorStop(0.7, '#ffffff');
    g.addColorStop(1, '#ffffff');
    tooth();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    // gờ tối một bên cho răng có khối
    ctx.save();
    tooth();
    ctx.clip();
    ctx.fillStyle = 'rgba(70,58,120,0.42)';
    ctx.beginPath();
    ctx.moveTo(x + half, top);
    ctx.quadraticCurveTo(x + half * 0.2, top + len * 0.5, x + lean, top + len);
    ctx.lineTo(x + half * 1.6, top + len);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
});

/** Một cặp mắt thú trong bóng tối: hai khe xếch, lõi trắng, quầng tím. */
export const texStare = (s: Scene) => makeTex(s, 'dt-stare', 256, 112, (ctx, w, h) => {
  for (const f of [-1, 1]) {
    ctx.save();
    ctx.translate(w / 2 + f * 60, h / 2);
    ctx.scale(f, 1);
    ctx.rotate(-0.3);
    const slit = (k: number) => {
      ctx.beginPath();
      ctx.moveTo(-40 * k, 4 * k);
      ctx.quadraticCurveTo(-4 * k, -20 * k, 42 * k, -4 * k);
      ctx.quadraticCurveTo(2 * k, 17 * k, -40 * k, 4 * k);
      ctx.closePath();
    };
    ctx.shadowColor = '#8d6cff';
    ctx.shadowBlur = 24;
    slit(1);
    ctx.fillStyle = rim(0.95);
    ctx.fill();
    ctx.shadowBlur = 8;
    slit(0.76);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(3, -1, 3.2, 10, 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
});

/** Phong Thần Bảng mở ra: giấy bạc, ba hàng chữ triện, hai trục đen. */
export const texScroll = (s: Scene) => makeTex(s, 'dt-scroll', 176, 256, (ctx, w, h) => {
  const rnd = seeded(97), g = ctx.createLinearGradient(20, 0, w - 20, 0);
  g.addColorStop(0, '#a99ec9');
  g.addColorStop(0.18, '#f4f1ff');
  g.addColorStop(0.8, '#ffffff');
  g.addColorStop(1, '#b9aed6');
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 14;
  ctx.fillStyle = g;
  ctx.fillRect(24, 22, w - 48, h - 44);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(62,48,110,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(33, 34, w - 66, h - 68);
  ctx.strokeStyle = '#1a1430';
  ctx.lineCap = 'square';
  for (let col = 0; col < 3; col++) for (let row = 0; row < 6; row++) {
    const x = 50 + col * 28, y = 48 + row * 27;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const flat = rnd() < 0.55, p = rnd() * 16, q = rnd() * 16;
      if (flat) { ctx.moveTo(x, y + p); ctx.lineTo(x + 17, y + p); }
      else { ctx.moveTo(x + q, y); ctx.lineTo(x + q, y + 17); }
    }
    ctx.stroke();
  }
  for (const y of [14, h - 14]) {
    const bar = ctx.createLinearGradient(0, y - 12, 0, y + 12);
    bar.addColorStop(0, '#6a6088');
    bar.addColorStop(0.4, '#1b1628');
    bar.addColorStop(1, INK);
    ctx.fillStyle = bar;
    ctx.fillRect(12, y - 11, w - 24, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, y - 8, 11, 16);
    ctx.fillRect(w - 13, y - 8, 11, 16);
    ctx.strokeStyle = white(0.7);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(12, y - 11, w - 24, 22);
  }
});

/** Một hàm răng thú nhỏ, ngoạm lên từng kẻ. Lợi thon về hai mép nên không lộ cạnh. Răng cửa chạm nhau ở `MAW.seam`, răng nanh dài quá đó. */
export const MAW = { w: 288, h: 200, seam: 122 };
export const texMaw = (s: Scene) => makeTex(s, 'dt-maw', MAW.w, MAW.h, (ctx, w) => {
  const base = (n: number) => 26 + 40 * n * n, x = (n: number) => w / 2 + n * 126;
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 16;
  ctx.fillStyle = INK;
  ctx.beginPath();
  for (let i = 0; i <= 30; i++) { const n = i / 15 - 1; ctx[i ? 'lineTo' : 'moveTo'](x(n), base(n) - 18 * (1 - n * n)); }
  for (let i = 30; i >= 0; i--) { const n = i / 15 - 1; ctx.lineTo(x(n), base(n) + 20 * (1 - n * n)); }
  ctx.closePath();
  ctx.fill();
  for (const [n, half, tip] of [[-0.86, 13, 112], [0.86, 13, 112], [-0.12, 12, 118], [0.12, 12, 118], [-0.33, 12, 114], [0.33, 12, 114], [-0.6, 21, 178], [0.6, 21, 178]] as const) {
    const cx = x(n), y = base(n) - 2, tx = cx - n * 16;
    const g = ctx.createLinearGradient(0, y, 0, tip);
    g.addColorStop(0, '#6a5f92');
    g.addColorStop(0.35, '#d5cdee');
    g.addColorStop(0.75, '#ffffff');
    ctx.beginPath();
    ctx.moveTo(cx - half, y + 6);
    ctx.quadraticCurveTo(cx, y - 8, cx + half, y + 6);
    ctx.quadraticCurveTo(cx + half * 0.8, y + (tip - y) * 0.6, tx, tip);
    ctx.quadraticCurveTo(cx - half * 0.8, y + (tip - y) * 0.6, cx - half, y + 6);
    ctx.closePath();
    ctx.shadowBlur = 12;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
});

/** Khối đá bật lên quanh chân núi, cùng nét với tranh núi: một mặt sáng, một mặt tối, viền đen. Chân đá ở cạnh dưới tấm. */
export const texBoulder = (s: Scene) => makeTex(s, 'dt-boulder', 96, 112, (ctx) => {
  const face = (points: [number, number][], top: string, foot: string) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 6, 0, 108);
    g.addColorStop(0, top);
    g.addColorStop(1, foot);
    ctx.fillStyle = g;
    ctx.fill();
  };
  face([[7, 110], [18, 54], [42, 7], [48, 62], [36, 110]], '#e9e7f2', '#4d4a59');
  face([[42, 7], [66, 31], [61, 76], [48, 62]], '#8d8a9c', '#4a4757');
  face([[48, 62], [61, 76], [66, 31], [84, 68], [91, 110], [36, 110]], '#4c4959', '#16141d');
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  [[7, 110], [18, 54], [42, 7], [66, 31], [84, 68], [91, 110]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  [[42, 7], [48, 62], [36, 110]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
});

/** Mảnh trời đen vỡ ra: cạnh trắng, ruột đen. */
export const texShard = (s: Scene) => makeTex(s, 'dt-shard', 96, 96, (ctx) => {
  ctx.beginPath();
  [[6, 66], [48, 6], [90, 30], [62, 54], [30, 90]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  const g = ctx.createLinearGradient(14, 10, 84, 86);
  g.addColorStop(0, '#3a3160');
  g.addColorStop(0.4, INK);
  g.addColorStop(1, '#16112a');
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 8;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
});
