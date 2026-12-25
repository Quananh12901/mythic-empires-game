/**
 * Hình riêng của Chú Cuội, vẽ canvas có màu sẵn (vẽ đè được trên cỏ sáng lẫn nền đêm):
 * lá đa hình tim, rễ đa, tán lá, trăng tròn, trăng lưỡi liềm, dải nước ánh trăng, mặt trống đồng.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type S = Phaser.Scene;
const TAU = Math.PI * 2;

/** Viền lá đa: hai thuỳ ở cuống, đuôi nhọn dài. Tâm ở giữa lá, cuống phía trên, dài khoảng 2r. */
function leafPath(c: Ctx, r: number): void {
  c.beginPath();
  c.moveTo(0, -r * 0.62);
  c.bezierCurveTo(r * 0.3, -r * 1.02, r * 0.98, -r * 0.72, r * 0.8, -r * 0.05);
  c.bezierCurveTo(r * 0.66, r * 0.42, r * 0.16, r * 0.5, 0, r * 1.05);
  c.bezierCurveTo(-r * 0.16, r * 0.5, -r * 0.66, r * 0.42, -r * 0.8, -r * 0.05);
  c.bezierCurveTo(-r * 0.98, -r * 0.72, -r * 0.3, -r * 1.02, 0, -r * 0.62);
}

const LEAF: [string, string, string, string][] = [
  ['#ffe9a0', '#e0a52e', '#6b4310', '#fff6cf'], // vàng
  ['#8fe6cd', '#1f8f80', '#0b3d40', '#dcfff3'], // ngọc lam
  ['#f3fbff', '#9dbfd0', '#2c4a63', '#ffffff'], // bạc trăng
];

/** Lá đa có gân. 0 vàng, 1 ngọc lam, 2 bạc. */
export const texLeaf = (s: S, i: number) => makeTex(s, `cc-leaf${i % 3}`, 96, 96, (c) => {
  const [hi, lo, edge, vein] = LEAF[i % 3];
  c.translate(48, 46);
  const r = 40;
  const g = c.createLinearGradient(-r, -r, r * 0.7, r);
  g.addColorStop(0, hi);
  g.addColorStop(1, lo);
  leafPath(c, r);
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  // nửa lá khuất sáng
  c.fillStyle = 'rgba(8,24,40,0.2)';
  c.fillRect(0, -r * 1.1, r, r * 2.2);
  c.strokeStyle = vein;
  c.lineCap = 'round';
  c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(0, -r * 0.66); c.lineTo(0, r * 0.95); c.stroke();
  c.lineWidth = 1.2;
  c.globalAlpha = 0.8;
  for (let k = 0; k < 5; k++) for (const d of [-1, 1]) {
    const y = -r * 0.5 + k * r * 0.24;
    c.beginPath(); c.moveTo(0, y);
    c.quadraticCurveTo(d * r * 0.4, y - r * 0.02, d * r * 0.8, y - r * 0.3);
    c.stroke();
  }
  c.restore();
  leafPath(c, r);
  c.strokeStyle = edge;
  c.lineWidth = 2.6;
  c.stroke();
  c.beginPath(); c.moveTo(0, -r * 0.62); c.quadraticCurveTo(3, -r * 0.9, 8, -r * 1.12); c.stroke();
});

/** Rễ đa nằm ngang: gốc bên trái, ngọn nhọn bên phải. Mép trên bắt ánh trăng. */
export const texRoot = (s: S) => makeTex(s, 'cc-root', 512, 72, (c) => {
  const rnd = seeded(41);
  const half = (x: number) => 32 * (1 - x / 512) ** 0.72 * (0.9 + 0.1 * Math.sin(x / 23) * Math.sin(x / 61)) + 0.8;
  const outline = (k: number) => {
    c.beginPath();
    c.moveTo(0, 36 - half(0) * k);
    for (let x = 0; x <= 510; x += 6) c.lineTo(x, 36 - half(x) * k);
    for (let x = 510; x >= 0; x -= 6) c.lineTo(x, 36 + half(x) * k);
    c.closePath();
  };
  outline(1);
  c.fillStyle = '#071722';
  c.fill();
  outline(0.86);
  const g = c.createLinearGradient(0, 6, 0, 66);
  for (const [at, col] of [[0, '#d2e6e2'], [0.14, '#8ba79a'], [0.4, '#566a5c'], [0.72, '#2c3f3a'], [1, '#0e2028']] as const) g.addColorStop(at, col);
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  // thớ vỏ xoắn dọc thân rễ
  for (let i = 0; i < 44; i++) {
    const off = (rnd() - 0.5) * 1.7, ph = rnd() * 6, dark = off > -0.2 ? rnd() < 0.75 : rnd() < 0.35;
    c.strokeStyle = dark ? `rgba(5,20,28,${0.25 + rnd() * 0.4})` : `rgba(222,246,240,${0.2 + rnd() * 0.45})`;
    c.lineWidth = 0.8 + rnd() * 2;
    c.beginPath();
    const a = rnd() * 260, b = a + 90 + rnd() * 260;
    for (let x = a; x < b; x += 8) {
      const y = 36 + half(Math.min(511, x)) * (off + 0.16 * Math.sin(x / 38 + ph));
      if (x === a) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  // mạch ngọc lam
  c.strokeStyle = 'rgba(82,236,212,0.85)';
  c.lineWidth = 2;
  c.beginPath();
  for (let x = 0; x < 500; x += 6) c.lineTo(x, 36 + half(x) * 0.34 * Math.sin(x / 34));
  c.stroke();
  c.restore();
});

/** Vệt đất bị rễ đội lên: dải tối mép vỡ. */
export const texSoil = (s: S) => makeTex(s, 'cc-soil', 512, 72, (c) => {
  const rnd = seeded(63);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 490, w = 26 * (1 - x / 520) + 5, y = 36 + (rnd() + rnd() - 1) * w, r = 3 + rnd() * 9;
    c.fillStyle = rnd() < 0.8 ? `rgba(9,17,24,${0.1 + rnd() * 0.22})` : `rgba(70,64,58,${0.3 + rnd() * 0.3})`;
    c.beginPath();
    c.ellipse(x + 8, y, r * 1.5, r * 0.6, rnd() - 0.5, 0, TAU);
    c.fill();
  }
});

/** Vỏ thân đa: gờ xoắn sâu, mắt cây, một mép viền trăng và một mép chìm trong tối. Gốc bên trái. */
export const texBark = (s: S) => makeTex(s, 'cc-bark', 640, 160, (c) => {
  const rnd = seeded(87);
  const half = (x: number) => 72 * (1 - x / 640) ** 0.62 * (0.93 + 0.07 * Math.sin(x / 31 + Math.sin(x / 53))) + 1.5;
  const body = (k: number) => {
    c.beginPath();
    for (let x = 0; x <= 636; x += 6) c.lineTo(x, 80 - half(x) * k);
    for (let x = 636; x >= 0; x -= 6) c.lineTo(x, 80 + half(x) * k);
    c.closePath();
  };
  body(1);
  c.fillStyle = '#050f18';
  c.fill();
  body(0.94);
  c.save();
  c.clip();
  c.fillStyle = '#26332f';
  c.fillRect(0, 0, 640, 160);
  // gờ vỏ: mỗi gờ là một dải có mặt sáng và khe tối, xoắn quanh thân
  for (let i = 0; i < 15; i++) {
    const o = -1.15 + i * 0.165, tw = 0.24 * Math.sin(i * 2.3), w = 0.1 + rnd() * 0.07;
    const lit = Math.max(0, 1 - (o + 1) * 0.72);
    const ridge = (shift: number, lw: number, col: string) => {
      c.strokeStyle = col;
      for (let x = 0; x < 620; x += 10) {
        const y = (q: number) => 80 + half(q) * (o + shift + tw * (q / 640) + 0.05 * Math.sin(q / 27 + i * 1.9));
        c.lineWidth = Math.max(0.6, half(x) * lw);
        c.beginPath(); c.moveTo(x, y(x)); c.lineTo(x + 11, y(x + 11)); c.stroke();
      }
    };
    ridge(0, w * 1.25, `rgb(${Math.round(44 + 92 * lit)},${Math.round(56 + 98 * lit)},${Math.round(54 + 88 * lit)})`);
    ridge(-w * 0.45, w * 0.34, `rgba(214,236,232,${(0.12 + 0.62 * lit).toFixed(2)})`);
    ridge(w * 0.72, w * 0.5, 'rgba(4,12,18,0.85)');
  }
  // mắt cây và vết nứt ngang
  for (let i = 0; i < 6; i++) {
    const x = 60 + rnd() * 340, y = 80 + half(x) * (rnd() - 0.5) * 1.1, r = 6 + rnd() * 9;
    for (const [k, col] of [[1.5, 'rgba(4,12,18,0.7)'], [1.1, 'rgba(120,146,136,0.8)'], [0.7, 'rgba(6,16,22,0.95)']] as const) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * k * 1.5, r * k * 0.7, 0.1, 0, TAU); c.fill(); }
  }
  for (let i = 0; i < 60; i++) {
    const x = rnd() * 520, y = 80 + half(x) * (rnd() * 2 - 1);
    c.strokeStyle = 'rgba(5,14,20,0.5)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 8, y + 5 + rnd() * 9); c.stroke();
  }
  // khối tròn: phía khuất trăng chìm hẳn
  c.globalCompositeOperation = 'source-atop';
  for (let x = 0; x < 640; x += 4) {
    const h = half(x), g = c.createLinearGradient(0, 80 - h, 0, 80 + h);
    g.addColorStop(0, 'rgba(232,250,250,0.55)'); g.addColorStop(0.1, 'rgba(232,250,250,0.05)'); g.addColorStop(0.45, 'rgba(4,12,22,0)'); g.addColorStop(0.95, 'rgba(4,12,22,0.8)');
    c.fillStyle = g;
    c.fillRect(x, 0, 4, 160);
  }
  c.restore();
});

/**
 * Chùm lá của tán đa: vài khối tròn chồng nhau. Mỗi khối có lòng tối đặc, lá phía dưới chìm, lá phía trên bên trái bắt trăng.
 */
export const texCanopy = (s: S, i: number) => makeTex(s, `cc-canopy${i & 1}`, 420, 300, (c) => {
  const rnd = seeded(500 + (i & 1) * 31);
  const shades = ['#051a22', '#0a2a31', '#113f43', '#1d5f5b', '#338b7c', '#76c6b0', '#d6f6e8'];
  const lobes: [number, number, number][] = i & 1
    ? [[210, 178, 84], [96, 186, 62], [322, 184, 64], [150, 128, 70], [272, 122, 72], [206, 84, 58]]
    : [[206, 182, 80], [326, 178, 62], [92, 178, 64], [256, 130, 76], [140, 118, 66], [218, 82, 60]];
  const leaf = (x: number, y: number, r: number, rot: number, col: string, vein: boolean) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(0.8, 1);
    leafPath(c, r);
    c.fillStyle = col;
    c.fill();
    if (vein) { c.strokeStyle = 'rgba(6,40,44,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -r * 0.6); c.lineTo(0, r * 0.9); c.stroke(); }
    c.restore();
  };
  for (const [lx, ly, lr] of lobes) {
    // lòng tối đặc với viền lá lởm chởm
    c.fillStyle = shades[0];
    c.beginPath(); c.ellipse(lx, ly, lr * 0.96, lr * 0.74, 0, 0, TAU); c.fill();
    for (let n = 0; n < 26; n++) { const a = (n / 26) * TAU; leaf(lx + Math.cos(a) * lr, ly + Math.sin(a) * lr * 0.78, 12 + rnd() * 5, a - 1.57 + (rnd() - 0.5), shades[Math.sin(a) < -0.2 ? 2 : 0], false); }
    // lá xếp từ dưới lên, sáng theo hướng mặt khối
    for (let n = 0; n < 95; n++) {
      const v = 0.95 - 1.95 * (n / 95), span = Math.sqrt(Math.max(0, 1 - v * v)), u = (rnd() * 2 - 1) * span;
      const light = -0.45 * u - 0.86 * v + (rnd() - 0.5) * 0.34;
      const k = Math.max(0, Math.min(6, Math.round(2.7 + light * 4)));
      const gold = light > 0 && rnd() < 0.15;
      leaf(lx + u * lr, ly + v * lr * 0.76, 8 + rnd() * 5, u * 0.9 + (rnd() - 0.5) * 1.1, gold ? '#e9bb4e' : shades[k], k > 3 || gold);
    }
  }
  // gầm tán tối hẳn
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, 130, 0, 262);
  g.addColorStop(0, 'rgba(3,14,24,0)'); g.addColorStop(1, 'rgba(3,14,24,0.7)');
  c.fillStyle = g;
  c.fillRect(0, 0, 420, 300);
});

/** Trăng tròn: đĩa bạc, biển trăng xám lam, mép tối để nổi trên cả nền sáng. */
export const texMoon = (s: S) => makeTex(s, 'cc-moon', 512, 512, (c) => {
  const rnd = seeded(15);
  c.translate(256, 256);
  c.beginPath(); c.arc(0, 0, 246, 0, TAU);
  c.fillStyle = '#7fa5bd'; c.fill();
  c.save();
  c.beginPath(); c.arc(0, 0, 242, 0, TAU); c.clip();
  const g = c.createRadialGradient(-70, -80, 20, 0, 0, 260);
  for (const [at, col] of [[0, '#fffdf0'], [0.45, '#e6eef0'], [0.8, '#b4cdd9'], [1, '#7da3ba']] as const) g.addColorStop(at, col);
  c.fillStyle = g;
  c.fillRect(-256, -256, 512, 512);
  // biển trăng
  for (const [x, y, r] of [[-86, -60, 70], [-20, -100, 48], [60, -40, 58], [-120, 40, 46], [20, 60, 40], [96, 60, 34], [-40, 130, 50]]) {
    for (let k = 0; k < 9; k++) {
      const px = x + (rnd() - 0.5) * r, py = y + (rnd() - 0.5) * r, pr = r * (0.4 + rnd() * 0.5);
      const m = c.createRadialGradient(px, py, 0, px, py, pr);
      m.addColorStop(0, 'rgba(86,122,146,0.24)'); m.addColorStop(0.7, 'rgba(86,122,146,0.13)'); m.addColorStop(1, 'rgba(86,122,146,0)');
      c.fillStyle = m;
      c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
    }
  }
  // hố trăng
  for (let i = 0; i < 34; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 225, r = 3 + rnd() ** 3 * 22, x = Math.cos(a) * d, y = Math.sin(a) * d;
    c.fillStyle = 'rgba(96,130,152,0.22)';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x, y, r, 0.2, 2.6); c.stroke();
    c.strokeStyle = 'rgba(66,98,122,0.45)'; c.beginPath(); c.arc(x, y, r, 3.3, 5.9); c.stroke();
  }
  c.restore();
});

/** Trăng lưỡi liềm: bụng quay sang phải, mép ngoài sắc, phía trong tan dần thành những thớ sáng cong. */
export const texCrescent = (s: S) => makeTex(s, 'cc-crescent', 512, 512, (c) => {
  const rnd = seeded(8);
  const R = 238;
  // Hai đầu nhọn cố định, `w` là bề dày ở giữa bụng.
  const A = 1.98, tip = Math.cos(A);
  const moon = (R1: number, w: number) => {
    const q = R1 - w, cx = (q * q - R1 * R1) / (2 * (q - R1 * tip)), r = q - cx, b = Math.acos((R1 * tip - cx) / r);
    c.beginPath();
    c.arc(256, 256, R1, -A, A);
    c.arc(256 + cx, 256, r, b, -b, true);
    c.closePath();
  };
  // từng lớp mỏng dần ra mép: chuyển từ lam đêm sang bạc
  const steps: readonly [number, string][] = [[104, 'rgba(16,58,84,0.42)'], [84, 'rgba(24,96,112,0.5)'], [64, 'rgba(58,150,158,0.6)'], [45, 'rgba(142,206,212,0.75)'], [27, 'rgba(214,238,240,0.9)'], [11, '#ffffff']];
  for (const [d, col] of steps) { moon(R - 6, d); c.fillStyle = col; c.fill(); }
  // thớ cong ăn vào trong và hố trăng nhạt
  moon(R - 6, 104);
  c.save();
  c.clip();
  for (let i = 0; i < 46; i++) {
    const r = R - 4 - rnd() ** 1.4 * 90, m = (rnd() - 0.5) * 1.6, l = 0.25 + rnd() * 0.7;
    c.strokeStyle = rnd() < 0.6 ? `rgba(232,250,250,${0.15 + rnd() * 0.4})` : `rgba(12,54,78,${0.2 + rnd() * 0.3})`;
    c.lineWidth = 0.8 + rnd() * 2;
    c.beginPath(); c.arc(256, 256, r, m - l / 2, m + l / 2); c.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = (rnd() - 0.5) * 1.8, d = 196 + rnd() * 28;
    c.fillStyle = 'rgba(48,108,132,0.3)';
    c.beginPath(); c.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 2 + rnd() * 7, 0, TAU); c.fill();
  }
  c.restore();
});

/** Mặt nước ánh trăng: dải xanh đêm, vảy sáng bạc chạy ngang. */
export const texWater = (s: S) => makeTex(s, 'cc-water', 1024, 160, (c) => {
  const rnd = seeded(29);
  for (let i = 0; i < 70; i++) {
    const y = 80 + (rnd() + rnd() - 1) * 58, hw = 330 + rnd() * 170 * (1 - Math.abs(y - 80) / 60);
    const x = 512 + (rnd() - 0.5) * 60;
    const g = c.createLinearGradient(x - hw, 0, x + hw, 0);
    g.addColorStop(0, 'rgba(12,40,70,0)'); g.addColorStop(0.2, 'rgba(12,40,70,0.2)'); g.addColorStop(0.8, 'rgba(14,52,84,0.22)'); g.addColorStop(1, 'rgba(12,40,70,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y, hw, 9, 0, 0, TAU); c.fill();
  }
  for (let i = 0; i < 170; i++) {
    const v = (rnd() + rnd() - 1), y = 80 + v * 54, x = 60 + rnd() * 900, w = (12 + rnd() * 60) * (1 - Math.abs(v) * 0.6);
    c.strokeStyle = rnd() < 0.7 ? `rgba(226,246,250,${(0.35 + rnd() * 0.6) * (1 - Math.abs(v))})` : `rgba(95,222,208,${0.3 + rnd() * 0.5})`;
    c.lineWidth = 1 + rnd() * 2.6;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y + (rnd() - 0.5) * 7, x + w, y); c.stroke();
  }
});

/** Cột ánh trăng mảnh, mép mềm, chân sáng hơn đỉnh. */
export const texRay = (s: S) => makeTex(s, 'cc-ray', 96, 512, (c) => {
  for (let x = 0; x < 96; x++) {
    const k = Math.sin((x / 95) * Math.PI) ** 1.8 * (0.8 + 0.2 * Math.sin(x * 0.9));
    const g = c.createLinearGradient(0, 0, 0, 512);
    for (const [at, a] of [[0, 0], [0.3, 0.35], [0.85, 0.9], [0.97, 0.7], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${(a * k).toFixed(3)})`);
    c.fillStyle = g;
    c.fillRect(x, 0, 1, 512);
  }
});

/** Gợn nước: ba vòng mảnh đồng tâm. */
export const texRipple = (s: S) => makeTex(s, 'cc-ripple', 256, 256, (c) => {
  for (const [r, w, a] of [[122, 4, 0.95], [98, 2.5, 0.6], [70, 1.6, 0.35]]) {
    c.strokeStyle = `rgba(255,255,255,${a})`;
    c.lineWidth = w;
    c.beginPath(); c.arc(128, 128, r, 0, TAU); c.stroke();
  }
});

/** Một con chim Lạc bay, mỏ dài, đuôi xoè. Mũi hướng +x. */
function lacBird(c: Ctx, k: number): void {
  c.beginPath();
  c.moveTo(44 * k, -3 * k);
  c.lineTo(16 * k, -7 * k); c.quadraticCurveTo(8 * k, -13 * k, 0, -7 * k);
  c.lineTo(-12 * k, -26 * k); c.lineTo(-16 * k, -5 * k);
  c.lineTo(-42 * k, -9 * k); c.lineTo(-36 * k, 0); c.lineTo(-42 * k, 8 * k); c.lineTo(-14 * k, 5 * k);
  c.lineTo(-8 * k, 22 * k); c.lineTo(4 * k, 4 * k); c.lineTo(16 * k, 0);
  c.closePath();
  c.fill();
}

/**
 * Mặt trống đồng Đông Sơn nhìn thẳng (người gọi ép dẹt). `part` 0: lòng trống với sao 14 cánh; 1: vành ngoài với chim Lạc.
 * Hai phần quay ngược chiều nhau.
 */
export const texDrum = (s: S, part: 0 | 1) => makeTex(s, `cc-drum${part}`, 1024, 1024, (c) => {
  c.translate(512, 512);
  const line = '#d9eef0', jade = '#58d6c4', gold = '#efcf7a';
  const ring = (r: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); };
  const around = (n: number, r: number, fn: (i: number) => void) => {
    for (let i = 0; i < n; i++) { c.save(); c.rotate((i / n) * TAU); c.translate(r, 0); fn(i); c.restore(); }
  };
  const band = (r0: number, r1: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r1, 0, TAU); c.arc(0, 0, r0, 0, TAU, true); c.fill(); };
  if (part === 0) {
    band(0, 268, 'rgba(9,30,50,0.86)');
    band(150, 196, 'rgba(22,72,84,0.75)');
    c.fillStyle = gold;
    c.beginPath();
    for (let i = 0; i < 28; i++) { const r = i % 2 ? 44 : 138, a = (i / 28) * TAU; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill();
    c.fillStyle = '#fff5d4'; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill();
    // lông công xen giữa các cánh sao
    c.strokeStyle = jade; c.lineWidth = 3;
    for (let i = 0; i < 14; i++) { c.save(); c.rotate(((i + 0.5) / 14) * TAU); for (const x of [82, 100, 118]) { c.beginPath(); c.moveTo(x, -x * 0.12); c.lineTo(x + 12, 0); c.lineTo(x, x * 0.12); c.stroke(); } c.restore(); }
    for (const r of [148, 198, 206, 250, 264]) ring(r, r === 264 ? 6 : 3, line);
    around(36, 173, () => { c.strokeStyle = line; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.stroke(); c.fillStyle = jade; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); });
    around(72, 228, () => { c.fillStyle = line; c.beginPath(); c.moveTo(-16, -6); c.lineTo(16, 0); c.lineTo(-16, 6); c.fill(); });
    return;
  }
  band(268, 500, 'rgba(9,30,50,0.72)');
  band(282, 372, 'rgba(20,64,78,0.6)');
  for (const [r, w] of [[276, 3], [282, 3], [372, 3], [380, 3], [420, 3], [428, 3], [468, 3], [498, 7]]) ring(r, w, line);
  around(18, 327, () => { c.rotate(Math.PI / 2); c.fillStyle = line; lacBird(c, 1.02); });
  around(60, 400, (i) => { c.strokeStyle = i % 2 ? jade : line; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.stroke(); c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill(); });
  around(120, 448, () => { c.fillStyle = line; c.fillRect(-16, -2, 32, 4); });
  around(90, 483, () => { c.fillStyle = gold; c.beginPath(); c.moveTo(-10, -12); c.lineTo(10, 0); c.lineTo(-10, 12); c.fill(); });
});
