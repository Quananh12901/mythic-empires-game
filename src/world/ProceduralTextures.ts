import { tierOf } from '../config/evolution';
import Phaser from 'phaser';
import { TILE_HALF_H, TILE_HALF_W } from '../config/constants';

/**
 * Texture vẽ bằng code cho những thứ chưa có tranh: tường thành và hạt hiệu ứng.
 * Tường thành chỉ là bản tạm. Khi có tranh thật (xem README, mục tài nguyên còn thiếu),
 * đặt file vào public/assets/walls/ và đổi WALL_ART_MODE trong WallSprite.
 */

/** Số pixel texture cho mỗi đơn vị thế giới, để tường vẫn nét khi phóng to. */
const S = 4;

interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  z0: number;
  z1: number;
}

interface Palette {
  top: string;
  left: string;
  right: string;
  line: string;
  trim: string;
  trimDark: string;
}

/** Màu tường theo cấp: đá xám, đá ấm, sa thạch, đá xanh, đá trắng viền vàng. */
const WALL_PALETTES: Palette[] = [
  { top: '#b7b0a1', left: '#968f81', right: '#686259', line: '#423d36', trim: '#c79a3c', trimDark: '#6e4f14' },
  { top: '#d8c9ad', left: '#b8a687', right: '#8c7b5f', line: '#665741', trim: '#d4a645', trimDark: '#80601e' },
  { top: '#e7cf98', left: '#cfae6e', right: '#a3834b', line: '#755b30', trim: '#e2b64f', trimDark: '#8a6620' },
  { top: '#b9c6d6', left: '#91a2b8', right: '#677a92', line: '#46566b', trim: '#e9c25a', trimDark: '#8f6c22' },
  { top: '#f1ece2', left: '#d9d2c4', right: '#b0a898', line: '#857d6f', trim: '#ffd766', trimDark: '#a47a1f' },
];

const project = (u: number, v: number, z: number) => ({
  x: (u - v) * TILE_HALF_W,
  y: (u + v) * TILE_HALF_H - z,
});

function boxBounds(boxes: Box[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    for (const u of [b.u0, b.u1])
      for (const v of [b.v0, b.v1])
        for (const z of [b.z0, b.z1]) {
          const p = project(u, v, z);
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
  }
  return { minX: minX - 2, minY: minY - 2, maxX: maxX + 2, maxY: maxY + 2 };
}

function poly(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], fill: string | CanvasGradient, stroke?: string) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.45;
    ctx.stroke();
  }
}

function line(ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, color: string, w = 0.3) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

/** Vẽ một khối đá có mạch vữa. `courses` là chiều cao mỗi hàng đá. */
function drawStoneBox(ctx: CanvasRenderingContext2D, b: Box, pal: Palette, courses = 4.5, seed = 0) {
  const P = project;
  // mặt trái (v = v1), mặt phải (u = u1), mặt trên
  const left = [P(b.u0, b.v1, b.z0), P(b.u1, b.v1, b.z0), P(b.u1, b.v1, b.z1), P(b.u0, b.v1, b.z1)];
  const right = [P(b.u1, b.v1, b.z0), P(b.u1, b.v0, b.z0), P(b.u1, b.v0, b.z1), P(b.u1, b.v1, b.z1)];
  const top = [P(b.u0, b.v0, b.z1), P(b.u1, b.v0, b.z1), P(b.u1, b.v1, b.z1), P(b.u0, b.v1, b.z1)];
  poly(ctx, left, pal.left, pal.line);
  poly(ctx, right, pal.right, pal.line);
  poly(ctx, top, pal.top, pal.line);

  // Bóng nhẹ dần lên trên để khối có chiều sâu.
  const g = ctx.createLinearGradient(0, P(b.u1, b.v1, b.z0).y, 0, P(b.u1, b.v1, b.z1).y);
  g.addColorStop(0, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  poly(ctx, left, g);
  poly(ctx, right, g);

  // Mạch vữa ngang và dọc.
  const h = b.z1 - b.z0;
  const rows = Math.max(1, Math.round(h / courses));
  const du = b.u1 - b.u0;
  const dv = b.v1 - b.v0;
  for (let i = 0; i <= rows; i++) {
    const z = b.z0 + (h * i) / rows;
    if (i > 0 && i < rows) {
      line(ctx, P(b.u0, b.v1, z), P(b.u1, b.v1, z), pal.line);
      line(ctx, P(b.u1, b.v1, z), P(b.u1, b.v0, z), pal.line);
    }
    if (i === rows) continue;
    const z2 = b.z0 + (h * (i + 1)) / rows;
    const off = (i + seed) % 2 ? 0.5 : 0;
    const nu = Math.max(1, Math.round(du / 0.35));
    for (let k = 1; k < nu + 1; k++) {
      const u = b.u0 + (du * (k - off)) / nu;
      if (u <= b.u0 + 0.02 || u >= b.u1 - 0.02) continue;
      line(ctx, P(u, b.v1, z), P(u, b.v1, z2), pal.line, 0.25);
    }
    const nv = Math.max(1, Math.round(dv / 0.35));
    for (let k = 1; k < nv + 1; k++) {
      const v = b.v0 + (dv * (k - off)) / nv;
      if (v <= b.v0 + 0.02 || v >= b.v1 - 0.02) continue;
      line(ctx, P(b.u1, v, z), P(b.u1, v, z2), pal.line, 0.25);
    }
  }
  // Viền sáng trên cạnh trước của mặt trên.
  line(ctx, P(b.u0, b.v1, b.z1), P(b.u1, b.v1, b.z1), 'rgba(255,255,255,0.3)', 0.35);
  line(ctx, P(b.u1, b.v1, b.z1), P(b.u1, b.v0, b.z1), 'rgba(255,255,255,0.25)', 0.35);
}

function drawTrim(ctx: CanvasRenderingContext2D, b: Box, pal: Palette, z: number) {
  const P = project;
  const t = 0.9;
  poly(ctx, [P(b.u0, b.v1, z), P(b.u1, b.v1, z), P(b.u1, b.v1, z + t), P(b.u0, b.v1, z + t)], pal.trim, pal.trimDark);
  poly(ctx, [P(b.u1, b.v1, z), P(b.u1, b.v0, z), P(b.u1, b.v0, z + t), P(b.u1, b.v1, z + t)], pal.trimDark);
}

/** Tạo texture từ danh sách khối. Trả về điểm gốc (pixel) ứng với đỉnh trên của ô (0,0). */
function makeTexture(
  scene: Phaser.Scene,
  key: string,
  boxes: Box[],
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  const bb = boxBounds(boxes);
  const w = Math.ceil((bb.maxX - bb.minX) * S);
  const h = Math.ceil((bb.maxY - bb.minY) * S);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.save();
  ctx.scale(S, S);
  ctx.translate(-bb.minX, -bb.minY);
  ctx.lineJoin = 'round';
  draw(ctx);
  ctx.restore();
  tex.refresh();
  // Lưu điểm gốc để sprite đặt đúng chỗ.
  tex.customData = { originX: -bb.minX * S, originY: -bb.minY * S, scale: S };
}

function merlons(ctx: CanvasRenderingContext2D, pal: Palette, along: 'u' | 'v', a0: number, a1: number, c0: number, c1: number, z: number, count: number) {
  const len = (a1 - a0) / (count * 2 - 1);
  for (let i = 0; i < count; i++) {
    const s = a0 + i * 2 * len;
    const box: Box =
      along === 'u'
        ? { u0: s, u1: s + len, v0: c0, v1: c1, z0: z, z1: z + 2.6 }
        : { u0: c0, u1: c1, v0: s, v1: s + len, z0: z, z1: z + 2.6 };
    drawStoneBox(ctx, box, pal, 10);
  }
}

export const WALL_POST_H = 17;
export const WALL_LINK_H = 12.5;

function wallPaletteKey(part: 'post' | 'linkU' | 'linkV', palette: number): string {
  return `wall-${part}-${Math.min(WALL_PALETTES.length, Math.max(1, palette))}`;
}

/** Tường đổi màu đá theo bậc: cấp 1-5 bậc I, 6-10 bậc II, ... */
export function wallTextureKey(part: 'post' | 'linkU' | 'linkV', level: number): string {
  return wallPaletteKey(part, tierOf(level));
}

export function createWallTextures(scene: Phaser.Scene): void {
  WALL_PALETTES.forEach((pal, i) => {
    const level = i + 1;
    // Trụ tường ở giữa ô.
    const post: Box = { u0: 0.2, u1: 0.8, v0: 0.2, v1: 0.8, z0: 0, z1: WALL_POST_H };
    const cap: Box = { u0: 0.14, u1: 0.86, v0: 0.14, v1: 0.86, z0: WALL_POST_H, z1: WALL_POST_H + 2.2 };
    makeTexture(scene, wallPaletteKey('post', level), [post, { ...cap, z1: cap.z1 + 3.2 }], (ctx) => {
      drawStoneBox(ctx, post, pal, 4.2, 0);
      drawTrim(ctx, post, pal, WALL_POST_H - 3.2);
      drawStoneBox(ctx, cap, pal, 10);
      // bốn lỗ châu mai ở góc
      const z = cap.z1;
      for (const [u, v] of [
        [0.14, 0.14],
        [0.64, 0.14],
        [0.14, 0.64],
        [0.64, 0.64],
      ]) {
        drawStoneBox(ctx, { u0: u, u1: u + 0.22, v0: v, v1: v + 0.22, z0: z, z1: z + 3 }, pal, 10);
      }
    });

    // Đoạn nối theo trục u (xuống phải trên màn hình), từ tâm ô này tới tâm ô kế bên.
    const t = 0.17;
    const linkU: Box = { u0: 0.5, u1: 1.5, v0: 0.5 - t, v1: 0.5 + t, z0: 0, z1: WALL_LINK_H };
    makeTexture(scene, wallPaletteKey('linkU', level), [{ ...linkU, z1: WALL_LINK_H + 3 }], (ctx) => {
      drawStoneBox(ctx, linkU, pal, 4.2, 1);
      drawTrim(ctx, linkU, pal, WALL_LINK_H - 2.6);
      merlons(ctx, pal, 'u', 0.62, 1.38, 0.5 - t, 0.5 + t, WALL_LINK_H, 3);
    });
    const linkV: Box = { u0: 0.5 - t, u1: 0.5 + t, v0: 0.5, v1: 1.5, z0: 0, z1: WALL_LINK_H };
    makeTexture(scene, wallPaletteKey('linkV', level), [{ ...linkV, z1: WALL_LINK_H + 3 }], (ctx) => {
      drawStoneBox(ctx, linkV, pal, 4.2, 1);
      drawTrim(ctx, linkV, pal, WALL_LINK_H - 2.6);
      merlons(ctx, pal, 'v', 0.62, 1.38, 0.5 - t, 0.5 + t, WALL_LINK_H, 3);
    });
  });

  // Ảnh xem trước tường cho cửa hàng (DOM): một trụ và hai đoạn nối.
  const pal = WALL_PALETTES[0];
  const preview: Box[] = [
    { u0: -0.5, u1: 1.5, v0: -0.5, v1: 1.5, z0: 0, z1: WALL_POST_H + 6 },
  ];
  makeTexture(scene, 'wall-preview', preview, (ctx) => {
    const t = 0.17;
    drawStoneBox(ctx, { u0: 0.5 - t, u1: 0.5 + t, v0: -0.5, v1: 0.5, z0: 0, z1: WALL_LINK_H }, pal, 4.2, 1);
    merlons(ctx, pal, 'v', -0.38, 0.38, 0.5 - t, 0.5 + t, WALL_LINK_H, 3);
    drawStoneBox(ctx, { u0: -0.5, u1: 0.5, v0: 0.5 - t, v1: 0.5 + t, z0: 0, z1: WALL_LINK_H }, pal, 4.2, 1);
    merlons(ctx, pal, 'u', -0.38, 0.38, 0.5 - t, 0.5 + t, WALL_LINK_H, 3);
    const post: Box = { u0: 0.2, u1: 0.8, v0: 0.2, v1: 0.8, z0: 0, z1: WALL_POST_H };
    drawStoneBox(ctx, post, pal, 4.2);
    drawTrim(ctx, post, pal, WALL_POST_H - 3.2);
    const cap: Box = { u0: 0.14, u1: 0.86, v0: 0.14, v1: 0.86, z0: WALL_POST_H, z1: WALL_POST_H + 2.2 };
    drawStoneBox(ctx, cap, pal, 10);
    for (const [u, v] of [
      [0.14, 0.14],
      [0.64, 0.14],
      [0.14, 0.64],
      [0.64, 0.64],
    ]) {
      drawStoneBox(ctx, { u0: u, u1: u + 0.22, v0: v, v1: v + 0.22, z0: cap.z1, z1: cap.z1 + 3 }, pal, 10);
    }
  });
}

/** Hạt hiệu ứng: chấm sáng, ngôi sao, bụi. */
export function createFxTextures(scene: Phaser.Scene): void {
  const make = (key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    draw(tex.getContext(), size);
    tex.refresh();
  };
  const makeRect = (key: string, w: number, hgt: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, hgt);
    if (!tex) return;
    draw(tex.getContext(), w, hgt);
    tex.refresh();
  };
  make('fx-dot', 32, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  make('fx-star', 48, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? s * 0.09 : s * 0.5;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const x = c + Math.cos(a) * r;
      const y = c + Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  });
  // Cột sáng khi tiến hóa: mờ hai bên, sáng ở giữa, nhạt dần lên trên.
  makeRect('fx-pillar', 64, 256, (ctx, w, hgt) => {
    const across = ctx.createLinearGradient(0, 0, w, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'destination-in';
    const up = ctx.createLinearGradient(0, hgt, 0, 0);
    up.addColorStop(0, 'rgba(0,0,0,1)');
    up.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    up.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = up;
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'source-over';
  });
  // Vòng sáng trên mặt đất, dẹt theo góc nhìn isometric.
  makeRect('fx-ring', 256, 144, (ctx, w, hgt) => {
    ctx.save();
    ctx.translate(w / 2, hgt / 2);
    ctx.scale(1, (hgt / w) * 1.0);
    for (const [r, a, lw] of [
      [w * 0.44, 0.35, 14],
      [w * 0.44, 1, 5],
      [w * 0.36, 0.25, 3],
    ] as const) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });
  make('fx-dust', 64, (ctx, s) => {
    for (let i = 0; i < 7; i++) {
      const x = s / 2 + (Math.random() - 0.5) * s * 0.35;
      const y = s / 2 + (Math.random() - 0.5) * s * 0.35;
      const r = s * (0.18 + Math.random() * 0.14);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(235,222,196,0.55)');
      g.addColorStop(1, 'rgba(235,222,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
