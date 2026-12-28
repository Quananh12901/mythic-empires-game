/**
 * Tranh hiệu ứng của Dương Tiễn, vẽ bằng canvas một lần khi dùng tới: bạc trắng trên nền đen, rìa tím rất nhạt.
 * Chim ưng, búa và chó săn là tranh vẽ tay, cắt bằng tools/cut_duongtien.py.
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

// ------------------------------------------------------------------ con mắt trên trời

/** Cỡ tấm mắt (px) và nửa bề ngang, nửa bề cao của khe mắt khi mở hết. */
export const EYE = { w: 512, h: 896, rx: 176, ry: 372 } as const;

/** Khe mắt dựng đứng: hai cung gặp nhau ở hai đầu nhọn. */
function lens(ctx: Ctx, k: number, stretch = 1): void {
  const cx = EYE.w / 2, cy = EYE.h / 2, x = EYE.rx * k, y = EYE.ry * k * stretch;
  ctx.beginPath();
  ctx.moveTo(cx, cy - y);
  ctx.bezierCurveTo(cx + x * 0.36, cy - y * 0.66, cx + x, cy - y * 0.42, cx + x, cy);
  ctx.bezierCurveTo(cx + x, cy + y * 0.42, cx + x * 0.36, cy + y * 0.66, cx, cy + y);
  ctx.bezierCurveTo(cx - x * 0.36, cy + y * 0.66, cx - x, cy + y * 0.42, cx - x, cy);
  ctx.bezierCurveTo(cx - x, cy - y * 0.42, cx - x * 0.36, cy - y * 0.66, cx, cy - y);
  ctx.closePath();
}

type Pt = readonly [number, number];
/** Điểm trên đường cong bậc ba. */
const curve = (p: readonly [Pt, Pt, Pt, Pt], t: number): Pt => {
  const q = 1 - t, k = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t], sum = (n: 0 | 1) => p.reduce((s, v, i) => s + v[n] * k[i], 0);
  return [sum(0), sum(1)];
};

/** Lòng trắng của mắt trời. */
export const texEyeBall = (s: Scene) => makeTex(s, 'dt-ball', EYE.w, EYE.h, (ctx, w, h) => {
  const cx = w / 2, cy = h / 2, rnd = seeded(41);
  ctx.save();
  lens(ctx, 1);
  ctx.clip();
  const sclera = ctx.createRadialGradient(cx, cy, 120, cx, cy, 390);
  sclera.addColorStop(0, '#f4f1ff');
  sclera.addColorStop(0.35, '#b9aede');
  sclera.addColorStop(0.75, '#40366b');
  sclera.addColorStop(1, '#0d0a1c');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, w, h);
  // mạch sáng chạy từ hai khoé vào tròng
  for (let i = 0; i < 46; i++) {
    const up = i % 2 ? 1 : -1, a = up * (Math.PI / 2) + (rnd() - 0.5) * 0.7, r1 = 168 + rnd() * 24, r0 = r1 + 70 + rnd() * 150;
    ctx.strokeStyle = rnd() < 0.55 ? rim(0.5) : 'rgba(10,6,28,0.5)';
    ctx.lineWidth = 0.8 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.quadraticCurveTo(cx + Math.cos(a + 0.1) * (r0 * 0.7), cy + Math.sin(a + 0.1) * (r0 * 0.7), cx + Math.cos(a * 1.01) * r0, cy + Math.sin(a * 1.01) * r0);
    ctx.stroke();
  }
  ctx.restore();
});

/** Tròng mắt: tròng bạc, thớ toả tròn, vành đen. Tách riêng để liếc theo tia nhìn. */
export const texIris = (s: Scene) => makeTex(s, 'dt-iris', 344, 344, (ctx, w, h) => {
  const cx = w / 2, cy = h / 2, rnd = seeded(47);
  const iris = ctx.createRadialGradient(cx, cy, 14, cx, cy, 166);
  iris.addColorStop(0, '#ffffff');
  iris.addColorStop(0.24, '#ffffff');
  iris.addColorStop(0.5, '#d5c9ff');
  iris.addColorStop(0.78, '#6f5fc4');
  iris.addColorStop(0.95, '#181034');
  iris.addColorStop(1, INK);
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(cx, cy, 166, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 150; i++) {
    const a = rnd() * TAU, r0 = 40 + rnd() * 26, r1 = 96 + rnd() * 62;
    ctx.strokeStyle = rnd() < 0.5 ? white(0.2 + rnd() * 0.4) : 'rgba(24,12,66,0.42)';
    ctx.lineWidth = 0.7 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + (rnd() - 0.5) * 0.09) * r1, cy + Math.sin(a + (rnd() - 0.5) * 0.09) * r1);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, 164, 0, TAU);
  ctx.stroke();
});

/** Bóng mi đổ lên lòng mắt và một vệt phản sáng, phủ trên tròng cho mắt có độ cong. */
export const texEyeShade = (s: Scene) => makeTex(s, 'dt-shade', EYE.w, EYE.h, (ctx, w, h) => {
  const cx = w / 2, cy = h / 2;
  ctx.save();
  lens(ctx, 1.02);
  ctx.clip();
  const side = ctx.createLinearGradient(cx - EYE.rx, 0, cx + EYE.rx, 0);
  side.addColorStop(0, 'rgba(3,2,8,0.96)');
  side.addColorStop(0.2, 'rgba(3,2,8,0.34)');
  side.addColorStop(0.36, 'rgba(3,2,8,0)');
  side.addColorStop(0.7, 'rgba(3,2,8,0)');
  side.addColorStop(0.84, 'rgba(3,2,8,0.3)');
  side.addColorStop(1, 'rgba(3,2,8,0.96)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
  const tall = ctx.createLinearGradient(0, cy - EYE.ry, 0, cy + EYE.ry);
  tall.addColorStop(0, 'rgba(3,2,8,0.9)');
  tall.addColorStop(0.34, 'rgba(3,2,8,0)');
  tall.addColorStop(0.72, 'rgba(3,2,8,0)');
  tall.addColorStop(1, 'rgba(3,2,8,0.8)');
  ctx.fillStyle = tall;
  ctx.fillRect(0, 0, w, h);
  ctx.translate(cx - 66, cy - 92);
  ctx.rotate(-0.7);
  ctx.scale(1, 0.42);
  const spot = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
  spot.addColorStop(0, white(0.95));
  spot.addColorStop(0.55, white(0.6));
  spot.addColorStop(1, white(0));
  ctx.fillStyle = spot;
  ctx.fillRect(-46, -46, 92, 92);
  ctx.restore();
});

/** Vòng bát quái chạm trên tròng mắt, xoay chậm khi mắt mở. */
export const texEyeRing = (s: Scene) => makeTex(s, 'dt-ring', 320, 320, (ctx) => {
  ctx.translate(160, 160);
  ctx.lineCap = 'butt';
  for (const [r, w, a] of [[148, 2.4, 0.9], [102, 1.6, 0.75]] as const) {
    ctx.strokeStyle = white(a);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * TAU);
    for (let j = 0; j < 3; j++) {
      const y = -112 - j * 11;
      ctx.fillStyle = white(0.95);
      if (i & (1 << j)) ctx.fillRect(-20, y, 40, 5.4);
      else {
        ctx.fillRect(-20, y, 16.5, 5.4);
        ctx.fillRect(3.5, y, 16.5, 5.4);
      }
    }
    ctx.rotate(TAU / 16);
    ctx.beginPath();
    ctx.moveTo(0, -146);
    ctx.lineTo(4.5, -125);
    ctx.lineTo(0, -106);
    ctx.lineTo(-4.5, -125);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
});

/** Con ngươi. Cỡ 1 thì vừa khít khe mắt, nên phóng lên là cả mắt chìm vào màu đen. */
export const texPupil = (s: Scene) => makeTex(s, 'dt-pupil', EYE.w, EYE.h, (ctx) => {
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 26;
  ctx.fillStyle = INK;
  lens(ctx, 0.985);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = white(0.95);
  ctx.lineWidth = 6;
  lens(ctx, 0.97);
  ctx.stroke();
  // chấm sáng sâu trong ngươi
  const g = ctx.createRadialGradient(256, 448, 0, 256, 448, 60);
  g.addColorStop(0, white(0.95));
  g.addColorStop(0.18, rim(0.5));
  g.addColorStop(1, rim(0));
  ctx.fillStyle = g;
  ctx.fillRect(196, 388, 120, 120);
});

/** Mi mắt: hai lưỡi giáp đen mép bạc ôm lấy khe mắt, hai đầu kéo thành mũi giáo. */
export const texLids = (s: Scene) => makeTex(s, 'dt-lids', EYE.w, EYE.h, (ctx, w, h) => {
  const cx = w / 2, cy = h / 2;
  // Mép ngoài và mép trong của nửa mi trên bên phải, từ mũi nhọn tới chỗ rộng nhất. Ba góc còn lại lật từ đây.
  const outer = [[0, -446], [72, -262], [224, -186], [224, 0]] as const, inner = [[0, -446], [46, -286], [EYE.rx * 0.985, -164], [EYE.rx * 0.985, 0]] as const;
  const side = (f: number) => {
    const X = (x: number) => cx + f * x;
    ctx.beginPath();
    ctx.moveTo(X(0), cy - 446);
    ctx.bezierCurveTo(X(outer[1][0]), cy + outer[1][1], X(outer[2][0]), cy + outer[2][1], X(outer[3][0]), cy);
    ctx.bezierCurveTo(X(outer[2][0]), cy - outer[2][1], X(outer[1][0]), cy - outer[1][1], X(0), cy + 446);
    ctx.bezierCurveTo(X(inner[1][0]), cy - inner[1][1], X(inner[2][0]), cy - inner[2][1], X(inner[3][0]), cy);
    ctx.bezierCurveTo(X(inner[2][0]), cy + inner[2][1], X(inner[1][0]), cy + inner[1][1], X(0), cy - 446);
    ctx.closePath();
    const g = ctx.createLinearGradient(X(60), cy - 420, X(240), cy + 420);
    g.addColorStop(0, '#6a5f96');
    g.addColorStop(0.22, '#17122a');
    g.addColorStop(0.44, '#4a4170');
    g.addColorStop(0.58, '#0c0a16');
    g.addColorStop(0.8, '#332b52');
    g.addColorStop(1, INK);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const v of [-1, 1]) {
      // vảy giáp khắc dọc mi, nhỏ dần về hai đầu
      for (const t of [0.42, 0.54, 0.66, 0.78, 0.9]) {
        const [ox, oy] = curve(outer, t), [ix, iy] = curve(inner, t), [nx, ny] = curve(outer, t + 0.075);
        ctx.beginPath();
        ctx.moveTo(X(ix + 5), cy - v * iy);
        ctx.quadraticCurveTo(X((ix + ox) / 2 + 6), cy - v * ((iy + oy) / 2 + 20), X(ox - 5), cy - v * oy);
        ctx.lineTo(X(nx - 5), cy - v * ny);
        ctx.strokeStyle = rim(0.78);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      // gai nhọn hai bên khoé mắt
      for (const [t, len, rise] of [[0.8, 30, 20], [0.62, 24, 26]] as const) {
        const [x, y] = curve(outer, t);
        ctx.beginPath();
        ctx.moveTo(X(x), cy - v * (y + 13));
        ctx.lineTo(X(Math.min(254, x + len)), cy - v * (y - rise));
        ctx.lineTo(X(x - 3), cy - v * (y - 11));
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.moveTo(X(224), cy - 13);
    ctx.lineTo(X(255), cy);
    ctx.lineTo(X(224), cy + 13);
    ctx.closePath();
    ctx.fill();
  };
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 18;
  side(1);
  side(-1);
});

// ------------------------------------------------------------------ đường kẻ và vết nứt

/** Đường sáng mảnh nhọn hai đầu: khe trên trán, mắt đã khép, đường chém trước khi nứt. */
export const texLine = (s: Scene) => makeTex(s, 'dt-line', 1024, 64, (ctx, w, h) => {
  for (const [k, c] of [[30, rim(0.16)], [17, rim(0.42)], [8, rim(0.95)], [4.6, '#ffffff']] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.quadraticCurveTo(w / 2, h / 2 - k * 2, w, h / 2);
    ctx.quadraticCurveTo(w / 2, h / 2 + k * 2, 0, h / 2);
    ctx.fill();
  }
});

/** Vết chém của Thiên Nhãn đã nứt ra: ruột đen, mép trắng rách như giấy cháy. */
export const texRift = (s: Scene) => makeTex(s, 'dt-rift', 1024, 256, (ctx, w, h) => {
  const N = 64, edge = (seed: number, up: number, k: number): [number, number][] => {
    const rnd = seeded(seed);
    return Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, bulge = Math.sin(t * Math.PI) ** 0.8;
      return [t * w, h / 2 + up * bulge * (58 * k + (rnd() - 0.35) * 40 * k)];
    });
  };
  const body = (k: number, fill: string) => {
    const a = edge(11, -1, k), b = edge(23, 1, k).reverse();
    ctx.beginPath();
    [...a, ...b].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 22;
  body(1.18, rim(0.5));
  ctx.shadowBlur = 0;
  body(1, '#ffffff');
  body(0.8, INK);
  // vài tia trắng chạy trong ruột đen
  const rnd = seeded(5);
  ctx.strokeStyle = white(0.85);
  for (let i = 0; i < 7; i++) {
    let x = 130 + rnd() * 700, y = h / 2 + (rnd() - 0.5) * 36;
    ctx.lineWidth = 1 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 7; j++) {
      x += 14 + rnd() * 22;
      y += (rnd() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
});

/** Đất nứt thành một đường dài: miệng nứt đen, mép trắng nóng, nhánh nhỏ toả hai bên. Nằm ngang, gốc nứt bên trái. */
export const texGash = (s: Scene) => makeTex(s, 'dt-gash', 1024, 224, (ctx, w, h) => {
  const rnd = seeded(73), mid = h / 2, pts: [number, number, number][] = [];
  let y = mid;
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    y += (rnd() - 0.5) * 34;
    y += (mid - y) * 0.3;
    pts.push([12 + t * (w - 24), y, (3 + 25 * Math.sin(Math.min(1, t * 2.6) * Math.PI * 0.5) * (1 - t) ** 0.75) * (0.75 + rnd() * 0.5)]);
  }
  const path = (k: number, add: number) => {
    ctx.beginPath();
    pts.forEach(([px, py, r], i) => (i ? ctx.lineTo(px, py - r * k - add) : ctx.moveTo(px, py)));
    [...pts].reverse().forEach(([px, py, r]) => ctx.lineTo(px, py + r * k + add));
    ctx.closePath();
  };
  // nhánh nứt
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const [px, py, r] = pts[1 + Math.floor(rnd() * 23)], up = rnd() < 0.5 ? -1 : 1;
    let bx = px, by = py + up * r * 0.8, a = up * (0.5 + rnd() * 0.8), lw = 5.5;
    for (let j = 0; j < 4 + rnd() * 4; j++) {
      const nx = bx + Math.cos(a) * (10 + rnd() * 18), ny = by + Math.sin(a) * (7 + rnd() * 9);
      ctx.strokeStyle = rim(0.35);
      ctx.lineWidth = lw * 2.4;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(nx, ny); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(nx, ny); ctx.stroke();
      bx = nx; by = ny; a += (rnd() - 0.5) * 0.9; lw *= 0.76;
    }
  }
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 24;
  path(1, 7);
  ctx.fillStyle = rim(0.7);
  ctx.fill();
  ctx.shadowBlur = 0;
  path(1, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  path(0.72, 0);
  ctx.fillStyle = INK;
  ctx.fill();
});

// ------------------------------------------------------------------ vật bằng ánh sáng

/** Một chiếc lông đen viền trắng, ngọn sáng. Gốc bên trái, ngọn bên phải. */
function plume(ctx: Ctx, x: number, y: number, len: number, wide: number, a: number, tip = 0.25): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, '#453b72');
  g.addColorStop(0.3, '#0d0a18');
  g.addColorStop(0.7, '#1d1734');
  g.addColorStop(0.9, '#a99ad8');
  g.addColorStop(1, rim(tip));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.2, -wide * 0.75, len * 0.72, -wide * 0.62, len, 0);
  ctx.bezierCurveTo(len * 0.78, wide * 0.34, len * 0.24, wide * 0.5, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = white(0.82);
  ctx.lineWidth = Math.max(0.9, wide * 0.065);
  ctx.stroke();
  ctx.strokeStyle = rim(0.5);
  ctx.beginPath();
  ctx.moveTo(len * 0.05, 0);
  ctx.lineTo(len * 0.95, 0);
  ctx.stroke();
  ctx.restore();
}

/** Lông chim ưng rơi. */
export const texFeather = (s: Scene) => makeTex(s, 'dt-feather', 128, 48, (ctx) => {
  plume(ctx, 4, 26, 120, 30, 0, 0.9);
});

/** Ba mũi đao đâm thẳng: mũi giữa dài, hai mũi cánh cong ra. Mũi bên phải. */
export const texThrust = (s: Scene) => makeTex(s, 'dt-thrust', 640, 192, (ctx, _w, h) => {
  const m = h / 2;
  const needle = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, wide: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy - wide, x1, y1);
    ctx.quadraticCurveTo(cx, cy + wide, x0, y0);
    ctx.fill();
  };
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 16;
  for (const f of [-1, 1]) {
    needle(120, m + f * 16, 380, m + f * 92, 556, m + f * 34, 20, rim(0.85));
    needle(170, m + f * 24, 390, m + f * 84, 546, m + f * 35, 9, '#ffffff');
  }
  needle(6, m, 440, m, 636, m, 46, rim(0.8));
  ctx.shadowBlur = 0;
  needle(40, m, 450, m, 632, m, 27, '#ffffff');
  needle(70, m, 380, m, 560, m, 9, INK);
});

/** Mảnh giáp của Bát Cửu Huyền Công: tấm đen viền bạc, khắc một con mắt dựng. */
export const texPlate = (s: Scene) => makeTex(s, 'dt-plate', 128, 176, (ctx) => {
  const outline = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(64, 88 - 80 * k);
    ctx.lineTo(64 + 52 * k, 88 - 46 * k);
    ctx.lineTo(64 + 46 * k, 88 + 34 * k);
    ctx.lineTo(64, 88 + 80 * k);
    ctx.lineTo(64 - 46 * k, 88 + 34 * k);
    ctx.lineTo(64 - 52 * k, 88 - 46 * k);
    ctx.closePath();
  };
  ctx.shadowColor = RIM;
  ctx.shadowBlur = 10;
  const g = ctx.createLinearGradient(20, 10, 110, 166);
  g.addColorStop(0, '#4b4370');
  g.addColorStop(0.4, '#120f20');
  g.addColorStop(1, '#2c2547');
  outline(1);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
  outline(0.78);
  ctx.strokeStyle = rim(0.7);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(64, 46);
  ctx.quadraticCurveTo(86, 88, 64, 130);
  ctx.quadraticCurveTo(42, 88, 64, 46);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(64, 88, 4.4, 20, 0, 0, TAU);
  ctx.fill();
});
