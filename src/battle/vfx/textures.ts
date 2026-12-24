import type Phaser from 'phaser';

/**
 * Texture nét cao cho chiêu tướng, vẽ bằng canvas đúng một lần khi dùng tới.
 * Tất cả màu trắng để `setTint` nhuộm theo từng tướng. Hình riêng của một tướng thì gọi `makeTex` trong thư mục tướng đó.
 */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export function makeTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (tex) {
    draw(tex.getContext(), w, h);
    tex.refresh();
  }
  return key;
}

/** Số ngẫu nhiên có hạt giống: mỗi lần tải trang texture giống hệt nhau. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const white = (a: number) => `rgba(255,255,255,${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/** Lưỡi trăng: cung chém dày ở giữa, nhọn hai đầu, có thớ xước. Bụng cung quay sang phải (+x). */
export const texSlash = (s: Phaser.Scene) => makeTex(s, 'vx-slash', 512, 512, (ctx) => {
  const rnd = seeded(7);
  const c = 256;
  for (let i = 0; i < 90; i++) {
    const k = i / 89;
    const r = 232 - k * 92 * (0.75 + 0.25 * rnd());
    const span = (1.32 - k * 0.72) * (0.86 + rnd() * 0.18);
    const lean = (rnd() - 0.5) * 0.18;
    ctx.strokeStyle = white((1 - k) ** 1.7 * (0.35 + rnd() * 0.5));
    ctx.lineWidth = 1 + (1 - k) * 4.5 * rnd();
    ctx.beginPath();
    ctx.arc(c - k * 16, c, r, -span + lean, span + lean);
    ctx.stroke();
  }
  // mép lưỡi sáng gắt
  for (const [lw, a] of [[13, 0.22], [6, 0.6], [2.5, 1]]) {
    ctx.strokeStyle = white(a);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(c, c, 234, -1.2, 1.2);
    ctx.stroke();
  }
  // thon hai đầu
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, a] of [[0, 0], [0.12, 0.06], [0.32, 0.85], [0.5, 1], [0.68, 0.85], [0.88, 0.06], [1, 0]]) g.addColorStop(at, white(a));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
});

/** Nét cọ khô nằm ngang: mũi bên phải, đuôi xơ bên trái. */
export const texBrush = (s: Phaser.Scene) => makeTex(s, 'vx-brush', 512, 128, (ctx) => {
  const rnd = seeded(21);
  for (let i = 0; i < 130; i++) {
    const off = (rnd() + rnd() - 1) * 52;
    const x0 = 10 + rnd() * 210 * (0.4 + Math.abs(off) / 52);
    const x1 = 506 - Math.abs(off) * 2.6 - rnd() * 20;
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    const a = 0.12 + rnd() * 0.42;
    g.addColorStop(0, white(0));
    g.addColorStop(0.35, white(a * 0.6));
    g.addColorStop(0.92, white(a));
    g.addColorStop(1, white(0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.8 + rnd() * 4;
    ctx.beginPath();
    ctx.moveTo(x0, 64 + off * 0.7);
    ctx.quadraticCurveTo((x0 + x1) / 2, 64 + off, x1, 64 + off * 0.35);
    ctx.stroke();
  }
});

/** Khói cuộn, 4 biến thể. */
export const texSmoke = (s: Phaser.Scene, i: number) => makeTex(s, `vx-smoke${i & 3}`, 192, 192, (ctx) => {
  const rnd = seeded(100 + (i & 3) * 17);
  for (let n = 0; n < 34; n++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 52;
    const r = 16 + rnd() * 30;
    const x = 96 + Math.cos(a) * d, y = 96 + Math.sin(a) * d;
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r);
    g.addColorStop(0, white(0.3));
    g.addColorStop(0.6, white(0.14));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
});

/** Lưỡi lửa, 3 biến thể; chân ở đáy ảnh. */
export const texFlame = (s: Phaser.Scene, i: number) => makeTex(s, `vx-flame${i % 3}`, 128, 224, (ctx) => {
  const rnd = seeded(300 + (i % 3) * 13);
  for (let l = 0; l < 7; l++) {
    const w = 50 - l * 6, top = 8 + l * 22, sway = (rnd() - 0.5) * 46;
    const g = ctx.createLinearGradient(0, top, 0, 220);
    g.addColorStop(0, white(0));
    g.addColorStop(0.4, white(0.16 + l * 0.05));
    g.addColorStop(0.85, white(0.3 + l * 0.07));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(64 - w * 0.5, 214);
    ctx.bezierCurveTo(64 - w * 1.3, 150, 64 - w * 0.2 + sway, 110, 64 + sway, top);
    ctx.bezierCurveTo(64 + w * 0.35 + sway * 0.4, 118, 64 + w * 1.25, 150, 64 + w * 0.5, 214);
    ctx.fill();
  }
});

/** Vết nứt toả tròn trên mặt đất (nhìn thẳng từ trên, người gọi tự ép dẹt). */
export const texCrack = (s: Phaser.Scene) => makeTex(s, 'vx-crack', 512, 512, (ctx) => {
  const rnd = seeded(55);
  ctx.lineCap = 'round';
  const grow = (x: number, y: number, a: number, len: number, w: number) => {
    while (len > 0 && w > 0.5) {
      const step = 14 + rnd() * 18;
      a += (rnd() - 0.5) * 0.75;
      const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
      ctx.strokeStyle = white(0.16);
      ctx.lineWidth = w * 3.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.strokeStyle = white(1);
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      if (rnd() < 0.24) grow(nx, ny, a + (rnd() < 0.5 ? -0.8 : 0.8), len * 0.45, w * 0.6);
      x = nx; y = ny; len -= step; w *= 0.93;
    }
  };
  for (let i = 0; i < 11; i++) grow(256, 256, (i / 11) * Math.PI * 2 + rnd() * 0.3, 150 + rnd() * 90, 6.5);
});

/** Vòng xung kích mềm mép, thớ nhỏ toả ra ngoài. */
export const texWave = (s: Phaser.Scene) => makeTex(s, 'vx-wave', 512, 512, (ctx) => {
  const rnd = seeded(77);
  const g = ctx.createRadialGradient(256, 256, 130, 256, 256, 252);
  for (const [at, a] of [[0, 0], [0.55, 0.1], [0.84, 0.75], [0.9, 1], [0.94, 0.5], [1, 0]]) g.addColorStop(at, white(a));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 130; i++) {
    const a = rnd() * Math.PI * 2, r0 = 170 + rnd() * 40, r1 = 232 + rnd() * 18;
    ctx.strokeStyle = white(0.1 + rnd() * 0.3);
    ctx.lineWidth = 0.6 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
    ctx.lineTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
    ctx.stroke();
  }
});

/** Chùm tia toả tròn, độ dài không đều. */
export const texRays = (s: Phaser.Scene) => makeTex(s, 'vx-rays', 512, 512, (ctx) => {
  const rnd = seeded(91);
  ctx.translate(256, 256);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + (rnd() - 0.5) * 0.12, len = 110 + rnd() ** 2 * 144, w = 0.012 + rnd() * 0.034;
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, len);
    g.addColorStop(0, white(0));
    g.addColorStop(0.2, white(0.55));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, a - w, a + w);
    ctx.fill();
  }
});

/** Vệt nhọn hai đầu, dùng cho tia tốc độ, tàn lửa kéo dài, kim sáng. */
export const texNeedle = (s: Phaser.Scene) => makeTex(s, 'vx-needle', 256, 24, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, a] of [[0, 0], [0.55, 0.7], [0.86, 1], [1, 0]]) g.addColorStop(at, white(a));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.quadraticCurveTo(w * 0.72, 0, w, h / 2);
  ctx.quadraticCurveTo(w * 0.72, h, 0, h / 2);
  ctx.fill();
});
