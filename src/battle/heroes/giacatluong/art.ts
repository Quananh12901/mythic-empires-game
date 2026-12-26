/** Tranh hiệu ứng của Gia Cát Lượng, vẽ bằng canvas một lần khi dùng tới: lông hạc, dải gió cuộn đầu, trận đồ bát quái, cổng thành mở. */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Ctx = CanvasRenderingContext2D;

const NAVY = '#142250';
const BLUE = '#4f7dff';
const PALE = '#cfe0ff';
const GOLD = '#ffe2a0';

/**
 * Tám quẻ theo Hậu thiên bát quái, từ hướng Nam đi theo chiều kim đồng hồ: Ly, Khôn, Đoài, Càn, Khảm, Cấn, Chấn, Tốn.
 * Mỗi quẻ ba vạch, từ trong ra ngoài; 1 là vạch liền, 0 là vạch đứt.
 */
export const TRIGRAMS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1], [0, 0, 0], [1, 1, 0], [1, 1, 1], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 1],
];

/** Vẽ một quẻ quanh gốc toạ độ, vạch trong cùng ở dưới. */
function trigram(ctx: Ctx, i: number, wide: number, gap: number, thick: number, color: string): void {
  ctx.fillStyle = color;
  TRIGRAMS[i & 7].forEach((solid, n) => {
    const y = gap - n * gap - thick / 2;
    if (solid) ctx.fillRect(-wide / 2, y, wide, thick);
    else {
      ctx.fillRect(-wide / 2, y, wide * 0.42, thick);
      ctx.fillRect(wide * 0.08, y, wide * 0.42, thick);
    }
  });
}

/** Dải gió vẽ theo lối vân cuộn: năm sợi chạy song song rồi cuộn tròn ở đầu bên phải. 2 kiểu. */
export const texGust = (s: Scene, i: number) => makeTex(s, `gc-gust${i & 1}`, 560, 220, (ctx) => {
  const rnd = seeded(23 + (i & 1) * 8), up = i & 1 ? 1 : -1, cx = 438, cy = 110 + up * 22;
  const strand = (k: number) => {
    const r = 74 - k * 13, y = cy - up * r;
    ctx.beginPath();
    ctx.moveTo(14 + k * 34 + rnd() * 20, 110 - up * (52 - k * 16) + (rnd() - 0.5) * 8);
    ctx.bezierCurveTo(150, 110 - up * (92 - k * 22), 270, y + up * 26, cx, y);
    // cuộn vào trong
    for (let a = 0; a <= 1; a += 0.04) {
      const t = -up * Math.PI / 2 + up * a * Math.PI * (1.7 - k * 0.12), q = r * (1 - a * 0.62);
      ctx.lineTo(cx + Math.cos(t) * q, cy + Math.sin(t) * q);
    }
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = 0; k < 5; k++) {
    const w = 15 - k * 2.2;
    for (const [color, lw] of [[NAVY, w + 7], [k % 2 ? BLUE : PALE, w], ['#ffffff', w * 0.4]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.globalAlpha = color === NAVY ? 0.55 : 0.95;
      strand(k);
      ctx.stroke();
    }
  }
  // đuôi mờ dần
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createLinearGradient(0, 0, 560, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 560, 220);
});

/** Dấu quạt lông in vào gió: bảy lông hạc xoè theo cung, đầu lông đen. Bụng cung quay sang phải. */
export const texFan = (s: Scene) => makeTex(s, 'gc-fan', 384, 384, (ctx) => {
  for (let i = 0; i < 7; i++) {
    const a = -0.96 + i * 0.32;
    ctx.save();
    ctx.translate(40, 192);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.bezierCurveTo(170, -34, 270, -32, 322, 0);
    ctx.bezierCurveTo(270, 32, 170, 34, 110, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(110, 0, 322, 0);
    g.addColorStop(0, 'rgba(160,190,255,0)');
    g.addColorStop(0.35, 'rgba(207,224,255,0.9)');
    g.addColorStop(0.78, '#ffffff');
    g.addColorStop(0.84, NAVY);
    g.addColorStop(1, '#0d1738');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,34,80,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(79,125,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(130, 0);
    ctx.lineTo(304, 0);
    ctx.stroke();
    ctx.restore();
  }
});

/** Lông hạc nhỏ rơi lả tả. */
export const texPlume = (s: Scene) => makeTex(s, 'gc-plume', 160, 52, (ctx) => {
  ctx.beginPath();
  ctx.moveTo(8, 28);
  ctx.bezierCurveTo(46, 2, 116, 0, 154, 20);
  ctx.bezierCurveTo(120, 48, 56, 50, 8, 28);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 160, 0);
  g.addColorStop(0, '#9fbcf5');
  g.addColorStop(0.4, '#ffffff');
  g.addColorStop(0.74, '#f1f6ff');
  g.addColorStop(0.82, '#22305f');
  g.addColorStop(1, '#0f1a3c');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(28,44,98,0.85)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, 29);
  ctx.quadraticCurveTo(80, 20, 146, 20);
  ctx.stroke();
});

/** Mặt trận đồ nhìn thẳng từ trên: thái cực ở giữa, vành tám quẻ, hai vành chữ vạch. */
export const texBagua = (s: Scene) => makeTex(s, 'gc-bagua', 720, 720, (ctx) => {
  const c = 360, ring = (r: number, w: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, 7);
    ctx.stroke();
  };
  const base = ctx.createRadialGradient(c, c, 40, c, c, 350);
  base.addColorStop(0, 'rgba(20,34,92,0.72)');
  base.addColorStop(0.8, 'rgba(24,42,112,0.5)');
  base.addColorStop(1, 'rgba(34,60,150,0.62)');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(c, c, 350, 0, 7);
  ctx.fill();
  for (const [r, w, col] of [[346, 7, BLUE], [336, 2.5, '#ffffff'], [300, 3, PALE], [196, 3, PALE], [112, 5, BLUE]] as const) ring(r, w, col);
  // khe tám cửa
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.strokeStyle = 'rgba(207,224,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 114, c + Math.sin(a) * 114);
    ctx.lineTo(c + Math.cos(a) * 336, c + Math.sin(a) * 336);
    ctx.stroke();
  }
  // sáu mươi tư vạch chia ở vành ngoài
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, r0 = i % 8 ? 312 : 303;
    ctx.strokeStyle = i % 8 ? 'rgba(207,224,255,0.7)' : GOLD;
    ctx.lineWidth = i % 8 ? 3 : 6;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * 330, c + Math.sin(a) * 330);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.translate(0, -246);
    trigram(ctx, i, 92, 26, 15, GOLD);
    ctx.restore();
  }
  // thái cực
  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath();
  ctx.arc(0, 0, 98, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#101c46';
  ctx.beginPath();
  ctx.arc(0, 0, 98, -Math.PI / 2, Math.PI / 2);
  ctx.arc(0, 49, 49, Math.PI / 2, -Math.PI / 2, true);
  ctx.arc(0, -49, 49, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
  for (const [y, col] of [[-49, '#f4f8ff'], [49, '#101c46']] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, y, 14, 0, 7);
    ctx.fill();
  }
  ctx.restore();
});

/** Trận kỳ: cờ hẹp trên cán tre, thêu một quẻ. Chân cán ở đáy ảnh. */
export const texFlag = (s: Scene, i: number) => makeTex(s, `gc-flag${i & 7}`, 128, 264, (ctx) => {
  ctx.lineJoin = 'round';
  // cán
  ctx.fillStyle = NAVY;
  ctx.fillRect(24, 14, 13, 248);
  ctx.fillStyle = '#d9c08a';
  ctx.fillRect(27, 16, 7, 244);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(41, 18);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 3;
  ctx.stroke();
  // lá cờ
  ctx.beginPath();
  ctx.moveTo(36, 28);
  ctx.bezierCurveTo(66, 18, 92, 40, 122, 28);
  ctx.bezierCurveTo(116, 74, 124, 112, 116, 152);
  ctx.lineTo(96, 134);
  ctx.lineTo(80, 160);
  ctx.lineTo(60, 138);
  ctx.lineTo(36, 158);
  ctx.closePath();
  const g = ctx.createLinearGradient(36, 0, 122, 0);
  g.addColorStop(0, '#2a48b8');
  g.addColorStop(0.45, '#5b86ff');
  g.addColorStop(0.7, '#2f51c8');
  g.addColorStop(1, '#4a74f2');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(44, 38);
  ctx.bezierCurveTo(70, 30, 92, 50, 113, 39);
  ctx.stroke();
  ctx.save();
  ctx.translate(79, 88);
  trigram(ctx, i, 54, 19, 10, GOLD);
  ctx.restore();
});

/** Cổng thành mở toang trong Không Thành Kế: nét mực và vàng trên nền lam trong. */
export const texGate = (s: Scene) => makeTex(s, 'gc-gate', 640, 460, (ctx) => {
  const box = (x: number, y: number, w: number, h: number, fill: string, lw = 4) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = lw;
    ctx.strokeRect(x, y, w, h);
  };
  const roof = (cx: number, y: number, half: number, tall: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - half - 22, y + 6);
    ctx.quadraticCurveTo(cx - half * 0.6, y - tall * 0.25, cx - half * 0.42, y - tall);
    ctx.lineTo(cx + half * 0.42, y - tall);
    ctx.quadraticCurveTo(cx + half * 0.6, y - tall * 0.25, cx + half + 22, y + 6);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y - tall, 0, y);
    g.addColorStop(0, 'rgba(120,154,255,0.92)');
    g.addColorStop(1, 'rgba(40,66,168,0.92)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - half - 18, y + 4);
    ctx.lineTo(cx + half + 18, y + 4);
    ctx.stroke();
  };
  // tường thành có lỗ châu mai
  box(20, 214, 600, 226, 'rgba(56,84,190,0.6)', 5);
  for (let i = 0; i < 13; i++) box(20 + i * 48, 192, 26, 24, 'rgba(86,118,222,0.8)', 3);
  ctx.strokeStyle = 'rgba(207,224,255,0.35)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 7; r++) for (let i = 0; i < 12; i++) {
    const x = 24 + i * 50 + (r % 2 ? 25 : 0), y = 226 + r * 30;
    ctx.strokeRect(x, y, 50, 30);
  }
  // vọng lâu
  box(204, 116, 232, 78, 'rgba(78,108,214,0.85)', 4);
  for (let i = 0; i < 6; i++) box(216 + i * 37, 130, 24, 52, 'rgba(255,226,160,0.8)', 3);
  roof(320, 118, 146, 52);
  box(258, 34, 124, 36, 'rgba(78,108,214,0.85)', 4);
  roof(320, 38, 84, 34);
  // vòm cổng mở: bên trong sáng ánh đèn
  const arch = () => {
    ctx.beginPath();
    ctx.moveTo(228, 440);
    ctx.lineTo(228, 318);
    ctx.arc(320, 318, 92, Math.PI, 0);
    ctx.lineTo(412, 440);
    ctx.closePath();
  };
  arch();
  const lit = ctx.createRadialGradient(320, 420, 10, 320, 380, 150);
  lit.addColorStop(0, '#fff6d6');
  lit.addColorStop(0.5, 'rgba(255,220,140,0.95)');
  lit.addColorStop(1, 'rgba(120,96,120,0.95)');
  ctx.fillStyle = lit;
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  // hai cánh cổng mở ra ngoài
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(320 + side * 92, 262);
    ctx.lineTo(320 + side * 164, 244);
    ctx.lineTo(320 + side * 164, 452);
    ctx.lineTo(320 + side * 92, 440);
    ctx.closePath();
    ctx.fillStyle = 'rgba(38,58,140,0.96)';
    ctx.fill();
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = GOLD;
    for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(320 + side * (106 + k * 22), 278 + r * 36, 4.5, 0, 7);
      ctx.fill();
    }
  }
});

/** Sao tám cánh vẽ mặt vát như ngọc, dùng cho sao rơi. */
export const texStar = (s: Scene) => makeTex(s, 'gc-star', 256, 256, (ctx) => {
  ctx.translate(128, 128);
  const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 124);
  halo.addColorStop(0, 'rgba(160,190,255,0.75)');
  halo.addColorStop(1, 'rgba(79,125,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0, r = long ? 112 : 58, w = long ? 17 : 13;
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * w, -w * 1.3);
      ctx.lineTo(0, -r);
      ctx.closePath();
      ctx.fillStyle = side < 0 ? '#ffffff' : long ? '#ffd98a' : '#9fbcff';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-w, -w * 1.3);
    ctx.lineTo(0, -r);
    ctx.lineTo(w, -w * 1.3);
    ctx.strokeStyle = 'rgba(20,34,80,0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, 7);
  ctx.fill();
});
