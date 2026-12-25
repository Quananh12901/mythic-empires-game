/**
 * Tranh hiệu ứng của Vân Long, vẽ bằng canvas một lần khi dùng tới. Lối vẽ tranh khắc gỗ sóng biển:
 * mảng màu phẳng, viền lam sẫm, sọc nước chạy dọc, bọt trắng hình móng vuốt. Vẽ sẵn màu nên dùng với tint trắng,
 * hoà thường (không cộng sáng) thì vẫn rõ trên nền cỏ sáng.
 */
import type Phaser from 'phaser';
import { makeTex, seeded } from '../../vfx/textures';

type Ctx = CanvasRenderingContext2D;
type Scene = Phaser.Scene;

export const INK = '#07204d';

interface DragonSkin { top: string; mid: string; belly: string; line: string; foam: string; vein: string; eye: string }

const SKINS = {
  /** Rồng nước. */
  water: { top: '#0b3a80', mid: '#1a8fb8', belly: '#d3f6fa', line: INK, foam: '#ffffff', vein: '#7fe3e6', eye: '#f2ffff' },
  /** Bóng rồng trong mây giông. */
  storm: { top: '#090d26', mid: '#171b45', belly: '#2a4f7c', line: '#04061a', foam: '#62b3c8', vein: '#3b7aa0', eye: '#e6dcff' },
  /** Rồng sét. */
  bolt: { top: '#3d22c4', mid: '#8468ff', belly: '#efeaff', line: '#1a0d5e', foam: '#ffffff', vein: '#d8ccff', eye: '#ffffff' },
} satisfies Record<string, DragonSkin>;

export type DragonKind = keyof typeof SKINS;

/** Một ngọn bọt cong như móng, gốc rộng `w` tại (x,y), mũi lệch (dx,dy). */
function claw(ctx: Ctx, x: number, y: number, w: number, dx: number, dy: number, fill: string, line: string, lw = 3): void {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w * 0.3 + dx * 0.15, y + dy * 0.85, x + dx, y + dy);
  ctx.quadraticCurveTo(x + w * 0.35 + dx * 0.35, y + dy * 0.45, x + w / 2, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Lọn nước uốn cong, gốc vuông góc với hướng vươn (dx,dy); `bend` là độ võng. */
function lock(ctx: Ctx, x: number, y: number, w: number, dx: number, dy: number, bend: number, fill: string, line: string, lw = 4): void {
  const d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d;
  const at = (t: number, k: number): [number, number] => [x + dx * t + nx * (w * k + bend * Math.sin(Math.PI * t)), y + dy * t + ny * (w * k + bend * Math.sin(Math.PI * t))];
  ctx.beginPath();
  ctx.moveTo(...at(0, 0.5));
  ctx.quadraticCurveTo(...at(0.5, 0.62), ...at(1, -bend / w * 0.4));
  ctx.quadraticCurveTo(...at(0.5, -0.38), ...at(0, -0.5));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Thân rồng nằm ngang, đầu bên phải, sống lưng ở trên; trục thân là giữa ảnh để uốn theo đường cong. */
export const texDragon = (s: Scene, kind: DragonKind) => makeTex(s, `vl-dragon-${kind}`, 1024, 256, (ctx) => {
  const c = SKINS[kind];
  const cy = 132, x0 = 58, x1 = 846;
  const half = (x: number) => 3 + 45 * Math.sin(Math.PI * 0.62 * Math.max(0, (x - x0) / (x1 - x0)) ** 0.8);
  ctx.lineJoin = ctx.lineCap = 'round';

  // đuôi: chùm lông nước xoè
  for (const [dx, dy, w] of [[-46, -44, 26], [-50, 40, 26], [-54, -4, 30]]) lock(ctx, x0 + 22, cy, w, dx, dy, dy < 0 ? 8 : -8, dy === -4 ? c.vein : c.foam, c.line);

  // vây lưng bọt trắng, ngả về đuôi
  for (let x = x0 + 40; x < x1 - 30; x += 33) {
    const h = half(x);
    claw(ctx, x, cy - h + 5, 34, -26 - h * 0.25, -14 - h * 0.62, c.foam, c.line);
    claw(ctx, x + 2, cy - h + 6, 18, -13 - h * 0.15, -6 - h * 0.36, c.mid, 'transparent', 0);
  }
  // vây bụng nhỏ
  for (let x = x0 + 120; x < x1 - 60; x += 118) claw(ctx, x, cy + half(x) - 4, 36, -40, 26, c.vein, c.line);

  // thân
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    for (let x = x0; x <= x1 + 20; x += 8) ctx.lineTo(x, cy - half(x));
    for (let x = x1 + 20; x >= x0; x -= 8) ctx.lineTo(x, cy + half(x));
    ctx.closePath();
  };
  ctx.save();
  body();
  const g = ctx.createLinearGradient(0, cy - 48, 0, cy + 48);
  g.addColorStop(0, c.top);
  g.addColorStop(0.4, c.top);
  g.addColorStop(0.52, c.mid);
  g.addColorStop(0.72, c.mid);
  g.addColorStop(0.76, c.belly);
  g.addColorStop(1, c.belly);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // vảy
  ctx.lineWidth = 2.6;
  for (let row = 0; row < 3; row++) for (let x = x0 + 60 + (row % 2) * 13; x < x1 + 20; x += 26) {
    const h = half(x), y = cy - h * (0.72 - row * 0.4);
    ctx.strokeStyle = row === 2 ? c.belly : c.vein;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, h * 0.3 + 3, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // ngấn bụng
  ctx.strokeStyle = c.mid;
  ctx.lineWidth = 3;
  for (let x = x0 + 50; x < x1 + 20; x += 15) {
    const h = half(x);
    ctx.beginPath();
    ctx.moveTo(x, cy + h * 0.5);
    ctx.quadraticCurveTo(x - 8, cy + h * 0.8, x - 4, cy + h);
    ctx.stroke();
  }
  // sọc nước chạy dọc thân
  for (const [k, col, lw] of [[0.44, c.foam, 5], [0.16, c.line, 2.5], [-0.9, c.vein, 4]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let x = x0; x <= x1 + 20; x += 8) ctx.lineTo(x, cy + half(x) * k + Math.sin(x * 0.045) * 2.5);
    ctx.stroke();
  }
  ctx.restore();
  body();
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 5;
  ctx.stroke();

  // bờm: lọn nước hất về sau
  const mane: [number, number, number, number, number, string][] = [
    [842, 104, 40, -108, -52, c.foam], [850, 168, 40, -104, 44, c.foam], [838, 118, 40, -124, -18, c.vein],
    [838, 150, 40, -120, 20, c.vein], [862, 96, 36, -84, -66, c.mid], [866, 178, 34, -76, 58, c.mid], [846, 134, 44, -104, 2, c.foam],
  ];
  for (const [x, y, w, dx, dy, col] of mane) lock(ctx, x, y, w, dx, dy, dy < 0 ? 14 : -14, col, c.line);

  // sừng
  for (const [ox, oy, col] of [[14, 6, c.vein], [0, 0, c.foam]] as const) {
    ctx.beginPath();
    ctx.moveTo(884 + ox, 92 + oy);
    ctx.bezierCurveTo(868 + ox, 44 + oy, 822 + ox, 46 + oy, 780 + ox, 16 + oy);
    ctx.bezierCurveTo(800 + ox, 34 + oy, 812 + ox, 42 + oy, 822 + ox, 50 + oy);
    ctx.lineTo(794 + ox, 56 + oy);
    ctx.bezierCurveTo(822 + ox, 62 + oy, 846 + ox, 70 + oy, 862 + ox, 100 + oy);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = c.line;
    ctx.stroke();
  }

  // miệng, hàm dưới, hàm trên
  const shape = (pts: number[][], fill: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) p.length === 2 ? ctx.lineTo(p[0], p[1]) : ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 5;
    ctx.stroke();
  };
  shape([[884, 126], [1000, 132], [976, 190], [884, 178]], c.line);
  // râu cằm
  for (const [x, dx, dy] of [[930, -46, 44], [905, -48, 34], [952, -36, 46]]) lock(ctx, x, 190, 24, dx, dy, -7, c.foam, c.line);
  shape([[846, 156], [872, 168, 900, 160], [930, 172, 962, 170], [986, 170, 984, 184], [976, 202, 946, 204], [890, 208, 846, 184]], c.belly);
  shape([[842, 96], [866, 76, 894, 80], [914, 82, 928, 98], [948, 108, 968, 98], [990, 88, 1006, 108], [1014, 124, 1002, 138], [980, 142, 960, 136], [930, 142, 906, 152], [876, 164, 842, 158]], c.mid);
  // mảng tối trên trán và sống mũi
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(846, 100); ctx.quadraticCurveTo(868, 80, 894, 84); ctx.quadraticCurveTo(912, 86, 926, 102);
  ctx.quadraticCurveTo(948, 112, 970, 102); ctx.quadraticCurveTo(940, 126, 906, 118); ctx.quadraticCurveTo(876, 112, 846, 124);
  ctx.closePath();
  ctx.fillStyle = c.top;
  ctx.fill();
  ctx.restore();
  // răng
  ctx.fillStyle = c.foam;
  for (const [x, y, d] of [[990, 138, 24], [966, 136, 15], [944, 139, 13], [924, 145, 11], [976, 172, -20], [952, 170, -13], [930, 170, -11]]) {
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.lineTo(x - 2, y + d); ctx.closePath(); ctx.fill();
  }
  // mắt, mũi
  ctx.beginPath(); ctx.moveTo(896, 116); ctx.quadraticCurveTo(912, 98, 930, 114); ctx.quadraticCurveTo(912, 124, 896, 116);
  ctx.fillStyle = c.eye; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = c.line; ctx.stroke();
  ctx.fillStyle = c.line;
  ctx.beginPath(); ctx.arc(915, 112, 4.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(990, 108, 6, 4, 0.4, 0, 7); ctx.fill();
  // ria dài
  for (const [col, lw] of [[c.line, 9], [c.foam, 4]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(1000, 118); ctx.bezierCurveTo(1030, 60, 980, 34, 930, 46); ctx.bezierCurveTo(906, 52, 902, 30, 884, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(996, 134); ctx.bezierCurveTo(1024, 170, 1010, 226, 960, 232); ctx.bezierCurveTo(930, 236, 916, 224, 888, 240); ctx.stroke();
  }
});

/** Tia nước nằm ngang: ba lọn nước bện vào nhau, đầu phải nở bọt. */
export const texJet = (s: Scene) => makeTex(s, 'vl-jet', 512, 128, (ctx) => {
  const y = (x: number, k: number, r: number) => 64 + Math.sin(x * 0.036 + k * 2.09) * r;
  const w = (x: number) => 0.3 + 0.7 * Math.min(1, x / 330);
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 3; k++) for (let x = 14; x < 486; x += 3) {
    const r = 21 * w(x);
    ctx.fillStyle = pass === 0 ? INK : ['#0e5fa8', '#1fb0c4', '#7be7e4'][k];
    const depth = Math.cos(x * 0.036 + k * 2.09);
    if (pass === 1 && depth < -0.55) continue;
    ctx.beginPath();
    ctx.arc(x, y(x, k, r), (pass === 0 ? 19 : 14.5) * w(x), 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffffff';
  for (let k = 0; k < 3; k++) {
    ctx.lineWidth = 5;
    ctx.beginPath();
    let on = false;
    for (let x = 20; x < 480; x += 4) {
      const vis = Math.cos(x * 0.036 + k * 2.09) > 0.1;
      const py = y(x, k, 21 * w(x)) - 5 * w(x);
      if (vis && on) ctx.lineTo(x, py); else ctx.moveTo(x, py);
      on = vis;
    }
    ctx.stroke();
  }
  // đầu tia: móng bọt
  for (const [yy, dx, dy] of [[34, -44, -26], [94, -44, 26], [48, -20, -36], [82, -20, 36]]) lock(ctx, 474, yy, 26, dx, dy, dy < 0 ? 8 : -8, '#ffffff', INK);
  ctx.beginPath(); ctx.arc(470, 64, 34, -1.5, 1.5); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(470, 64, 34, -1.4, 1.4); ctx.stroke();
});

/** Thân vòi rồng: phễu loe lên trên, sọc nước chạy chéo, chân tan vào bọt. */
export const texFunnel = (s: Scene) => makeTex(s, 'vl-funnel', 320, 512, (ctx) => {
  const half = (y: number) => 40 + 104 * (1 - y / 512) ** 1.5 + 14 * (y / 512) ** 6;
  ctx.beginPath();
  for (let y = 0; y <= 512; y += 16) ctx.lineTo(160 - half(y), y);
  for (let y = 512; y >= 0; y -= 16) ctx.lineTo(160 + half(y), y);
  ctx.closePath();
  ctx.clip();
  const g = ctx.createLinearGradient(16, 0, 304, 0);
  for (const [at, col] of [[0, '#07204d'], [0.25, '#0b4a8c'], [0.5, '#1f9dbb'], [0.75, '#0b4a8c'], [1, '#07204d']] as const) g.addColorStop(at, col);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 320, 512);
  const rnd = seeded(5);
  for (let i = 0; i < 26; i++) {
    const y = i * 22 - 20, h = half(Math.max(0, Math.min(512, y)));
    ctx.globalAlpha = 0.5 + rnd() * 0.5;
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#5fd6dc' : '#0a2f6e';
    ctx.lineWidth = 3 + rnd() * 7;
    ctx.beginPath();
    ctx.moveTo(160 - h, y + 6);
    ctx.quadraticCurveTo(160, y + 46, 160 + h, y - 14);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const f = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, a] of [[0, 0], [0.14, 0.9], [0.86, 0.9], [1, 0]]) f.addColorStop(at, `rgba(0,0,0,${a})`);
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, 320, 512);
});

/** Ngọn sóng bạc đầu cuộn sang phải, chân ở đáy ảnh. */
export const texCrest = (s: Scene) => makeTex(s, 'vl-crest', 384, 320, (ctx) => {
  ctx.lineJoin = ctx.lineCap = 'round';
  const wave = () => {
    ctx.beginPath();
    ctx.moveTo(6, 316);
    ctx.bezierCurveTo(70, 270, 74, 60, 226, 46);
    ctx.bezierCurveTo(300, 42, 340, 90, 326, 146);
    ctx.bezierCurveTo(306, 108, 262, 102, 236, 134);
    ctx.bezierCurveTo(196, 186, 230, 268, 300, 316);
    ctx.closePath();
  };
  ctx.save();
  wave();
  ctx.fillStyle = '#0c4690';
  ctx.fill();
  ctx.clip();
  // sọc nước ôm theo lưng sóng
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = ['#7fe3e6', '#0a2f6e', '#1c9dbd', '#ffffff'][i % 4];
    ctx.lineWidth = i % 4 === 3 ? 5 : 11;
    const k = i * 21;
    ctx.beginPath();
    ctx.moveTo(30 + k, 330);
    ctx.bezierCurveTo(86 + k * 0.8, 270, 84 + k * 0.72, 96 + k * 0.3, 232 + k * 0.1, 64 + k * 0.42);
    ctx.stroke();
  }
  ctx.restore();
  wave();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke();
  // móng bọt dọc mép cuộn
  for (const [x, y, w, dx, dy] of [
    [120, 116, 44, 4, -46], [160, 78, 46, 14, -46], [206, 56, 48, 30, -42], [254, 52, 48, 48, -28], [296, 70, 46, 60, -4], [322, 100, 44, 54, 30],
    [326, 134, 40, 30, 52], [304, 122, 34, -2, 50], [276, 112, 30, -18, 42], [250, 122, 26, -22, 36],
  ]) claw(ctx, x, y, w, dx, dy, '#ffffff', INK, 4);
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 3;
  for (const [x, y, r] of [[150, 90, 20], [192, 66, 22], [240, 58, 23], [284, 74, 21], [312, 106, 18]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  for (const [x, y, r] of [[352, 34, 8], [370, 74, 6], [318, 14, 6], [262, 8, 5], [372, 176, 6], [346, 206, 5]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); }
});

/** Vũng nước xoáy: đĩa lam sẫm, bọt cuốn vào tâm. */
export const texPool = (s: Scene) => makeTex(s, 'vl-pool', 512, 512, (ctx) => {
  const rnd = seeded(63);
  ctx.translate(256, 256);
  const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 246);
  for (const [at, col] of [[0, 'rgba(4,16,48,.95)'], [0.45, 'rgba(9,58,124,.9)'], [0.82, 'rgba(24,138,176,.75)'], [0.94, 'rgba(120,224,226,.6)'], [1, 'rgba(120,224,226,0)']] as const) g.addColorStop(at, col);
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) { const a = (i / 80) * 6.2832, r = 232 + 10 * Math.sin(a * 5) + 6 * Math.sin(a * 11 + 1); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.fill();
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 16; arm++) {
    const a0 = (arm / 16) * 6.2832 + rnd() * 0.3, white = arm % 2 === 0;
    const L: [number, number][] = [], R: [number, number][] = [];
    for (let k = 0; k <= 40; k++) {
      const t = k / 40, r = 222 * (1 - t) ** 0.9 + 14, a = a0 + t * 2.6, w = (white ? 5 : 8) * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 0.6;
      L.push([Math.cos(a) * (r + w), Math.sin(a) * (r + w)]);
      R.unshift([Math.cos(a) * (r - w), Math.sin(a) * (r - w)]);
    }
    ctx.fillStyle = white ? 'rgba(255,255,255,.92)' : 'rgba(95,214,220,.8)';
    ctx.beginPath();
    for (const [x, y] of [...L, ...R]) ctx.lineTo(x, y);
    ctx.fill();
  }
});

/** Dải mây giông: cuộn mây vảy cá chồng lớp, mép dưới lượn, trên đặc. `lit`: chỉ các viền loé sáng. */
export const texCloud = (s: Scene, lit: boolean) => makeTex(s, lit ? 'vl-cloud-lit' : 'vl-cloud', 1024, 320, (ctx) => {
  const rnd = seeded(12);
  const puff = (x: number, y: number, r: number, tone: string, rim: string) => {
    if (!lit) {
      const g = ctx.createLinearGradient(0, y - r, 0, y + r);
      g.addColorStop(0, '#0b0e28');
      g.addColorStop(1, tone);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.strokeStyle = rim;
    ctx.lineCap = 'round';
    for (const [k, lw] of [[0.97, 5], [0.7, 3], [0.42, 2.5]]) { ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r * k, 0.25, 2.5); ctx.stroke(); }
  };
  if (!lit) { ctx.fillStyle = '#0b0e28'; ctx.fillRect(0, 0, 1024, 96); }
  for (let row = 0; row < 4; row++) {
    const n = 13;
    for (let i = 0; i < n; i++) {
      const x = ((i + (row % 2) * 0.5 + rnd() * 0.3) / n) * 1024;
      const y = 214 - row * 50 + Math.sin(x * 0.0123 * 2) * 24 + rnd() * 14, r = 44 + rnd() * 30;
      // vẽ lặp qua mép để cuộn ngang liền mạch
      for (const ox of [-1024, 0, 1024]) puff(x + ox, y, r, ['#343a7a', '#282d66', '#1c2150', '#12163a'][row], lit ? '#c9bcff' : ['#6f78c4', '#4d559f', '#363d7e', '#232960'][row]);
    }
  }
});

/** Ô mưa xiên lặp kín bốn mép. */
export const texRain = (s: Scene) => makeTex(s, 'vl-rain', 256, 256, (ctx) => {
  const rnd = seeded(29);
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256, y = rnd() * 256, l = 34 + rnd() * 60, a = 0.35 + rnd() * 0.55;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const g = ctx.createLinearGradient(x + ox, y + oy, x + ox - l * 0.32, y + oy + l);
      g.addColorStop(0, 'rgba(190,226,255,0)');
      g.addColorStop(1, `rgba(226,244,255,${a})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2 + (i % 3) * 0.7;
      ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.lineTo(x + ox - l * 0.32, y + oy + l); ctx.stroke();
    }
  }
});

/** Long châu: ngọc lam tím, vân nước xoáy bên trong. */
export const texPearl = (s: Scene) => makeTex(s, 'vl-pearl', 256, 256, (ctx) => {
  ctx.translate(128, 128);
  const g = ctx.createRadialGradient(-30, -36, 6, 0, 0, 104);
  for (const [at, col] of [[0, '#f4ffff'], [0.22, '#8ff0ea'], [0.55, '#2a78d0'], [0.85, '#3a1f9c'], [1, '#150a4a']] as const) g.addColorStop(at, col);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 104, 0, 7); ctx.fill();
  ctx.save(); ctx.clip(); ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#ffffff', '#b9a6ff', '#7ff0ea'][i];
    ctx.lineWidth = 11 - i * 2;
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.05) { const a = i * 2.09 + t * 3.6, r = 12 + 84 * t; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#12093f'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 104, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#e9e2ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 96, 3.4, 5.2); ctx.stroke();
});

/** Giọt nước có viền, đầu nhọn quay trái. */
export const texDrop = (s: Scene) => makeTex(s, 'vl-drop', 96, 48, (ctx) => {
  const shape = (m: number) => { ctx.beginPath(); ctx.moveTo(4 + m * 2, 24); ctx.quadraticCurveTo(50, 22 - 16 + m, 70, 6 + m); ctx.arc(70, 24, 18 - m, -1.57, 1.57); ctx.quadraticCurveTo(50, 42 - m, 4 + m * 2, 24); ctx.closePath(); };
  shape(0); ctx.fillStyle = INK; ctx.fill();
  shape(4); ctx.fillStyle = '#d8fbff'; ctx.fill();
  ctx.fillStyle = '#35bccb'; ctx.beginPath(); ctx.ellipse(66, 29, 14, 7, 0, 0, 7); ctx.fill();
});

/** Mảnh ngọc vỡ. */
export const texShard = (s: Scene) => makeTex(s, 'vl-shard', 64, 40, (ctx) => {
  ctx.beginPath(); ctx.moveTo(3, 22); ctx.lineTo(36, 3); ctx.lineTo(61, 18); ctx.lineTo(28, 37); ctx.closePath();
  ctx.fillStyle = '#5a3be0'; ctx.fill(); ctx.strokeStyle = '#150a4a'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, 21); ctx.lineTo(36, 8); ctx.lineTo(44, 18); ctx.closePath(); ctx.fillStyle = '#c4f8ff'; ctx.fill();
});

export const DRAGON_KINDS = Object.keys(SKINS) as DragonKind[];
