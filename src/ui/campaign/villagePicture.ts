/** Toàn cảnh một ngôi làng vẽ lên canvas: mặt đất, công trình, tường. Dùng ở trang Đánh làng để người chơi trinh sát. */
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import type { CivId } from '../../config/civilizations';
import { MAP_IMAGE_H, MAP_IMAGE_W, MAP_TILES } from '../../config/constants';
import SPRITE_META from '../../config/spriteMeta.json';
import wallFrames from '../../config/wallFrames.json';
import { depthFor, footprintBottom, footprintCenter } from '../../systems/iso';
import type { VillagePlan } from '../../systems/villageGen';
import { wallShape } from '../../systems/wallShape';
import { spriteScale, villageMapUrl } from '../../world/BuildingArt';
import { WALL_SHEET, wallArmFrames, wallNodeFrame } from '../../world/WallArt';
import { h } from '../dom';

/** Một mảnh tranh: phần cắt trong ảnh nguồn (nếu là tấm ghép) và chỗ đặt trên bản đồ. */
interface Piece {
  url: string;
  cut: [number, number, number, number] | null;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

/** Làng nhỏ cũng không phóng quá mức này, kẻo tranh mờ. */
const MAX_ZOOM = 1.15;

const WALLS = wallFrames.frames as Record<string, number[]>;
const META = SPRITE_META as Record<string, { width: number; height: number; anchorX: number; anchorY: number }>;

const images = new Map<string, HTMLImageElement>();
function image(url: string): HTMLImageElement {
  let im = images.get(url);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    im.src = url;
    images.set(url, im);
  }
  return im;
}

/** Một khung tường. Cánh tường nửa ô lấy đúng nửa bên trái hay bên phải của khung đoạn thẳng, như `addWallFrames`. */
function wallPiece(frame: string, cx: number, cy: number, depth: number): Piece {
  const half = /^(.*?)(left|right)$/.exec(frame);
  const [x, y, w, hh, ox, oy] = WALLS[half ? half[1] : frame];
  const mid = Math.round(ox);
  const from = half?.[2] === 'right' ? mid : 0;
  const width = half ? (half[2] === 'left' ? mid : w - mid) : w;
  const k = 1 / wallFrames.scale;
  return { url: WALL_SHEET.url, cut: [x + from, y, width, hh], x: cx - (ox - from) * k, y: cy - oy * k, w: width * k, h: hh * k, depth };
}

/** Xếp tranh của cả làng theo thứ tự xa trước, gần sau. Bẫy là thứ giấu kín nên bỏ qua. */
function layout(plan: VillagePlan): Piece[] {
  const walls = new Set(plan.buildings.filter((b) => b.type === 'wall').map((b) => b.y * MAP_TILES + b.x));
  const has = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_TILES && walls.has(y * MAP_TILES + x);
  const out: Piece[] = [];
  for (const b of plan.buildings) {
    if (b.type === 'spiketrap') continue;
    if (b.type === 'wall') {
      const c = footprintCenter(b.x, b.y, 1);
      const shape = wallShape(b.x, b.y, has);
      const depth = depthFor(b.x, b.y, 1);
      for (const arm of wallArmFrames(shape, b.level)) out.push(wallPiece(arm, c.x, c.y, depth - 5));
      out.push(wallPiece(wallNodeFrame(shape, b.level), c.x, c.y, depth));
      continue;
    }
    const size = BUILDINGS[b.type].size;
    const key = textureFor(b.type, b.level, plan.civ);
    const m = META[key];
    if (!m) continue;
    const k = spriteScale(b.type, key);
    const p = footprintBottom(b.x, b.y, size);
    out.push({ url: buildingImageUrl(key), cut: null, x: p.x - m.anchorX * k, y: p.y + size * 0.35 - m.anchorY * k, w: m.width * k, h: m.height * k, depth: depthFor(b.x, b.y, size) });
  }
  return out.sort((a, b) => a.depth - b.depth);
}

/**
 * Vẽ làng vào phần `focus` của khung, mặt đất phủ kín cả khung. `focus` là phần tử rỗng đặt chỗ bằng CSS,
 * để thẻ thông tin không che mất làng.
 */
function paint(canvas: HTMLCanvasElement, focus: HTMLElement, civ: CivId | null, pieces: readonly Piece[]): void {
  const W = canvas.offsetWidth;
  const H = canvas.offsetHeight;
  if (!W || !H || !pieces.length) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d');
  if (!g) return;

  const x0 = Math.min(...pieces.map((p) => p.x));
  const x1 = Math.max(...pieces.map((p) => p.x + p.w));
  const y0 = Math.min(...pieces.map((p) => p.y));
  const y1 = Math.max(...pieces.map((p) => p.y + p.h));
  const zoom = Math.min(MAX_ZOOM, focus.offsetWidth / (x1 - x0), focus.offsetHeight / (y1 - y0));
  const left = focus.offsetLeft + focus.offsetWidth / 2 - ((x0 + x1) / 2) * zoom;
  const top = focus.offsetTop + focus.offsetHeight / 2 - ((y0 + y1) / 2) * zoom;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingQuality = 'high';

  const ground = image(villageMapUrl(civ));
  if (ground.complete && ground.naturalWidth) {
    // Bản đồ không phủ hết khung thì lật gương nối tiếp, chỗ nối liền nhau.
    const mw = MAP_IMAGE_W * zoom;
    const mh = MAP_IMAGE_H * zoom;
    for (let i = Math.floor(-left / mw); i * mw + left < W; i++) {
      for (let j = Math.floor(-top / mh); j * mh + top < H; j++) {
        g.save();
        g.translate(left + (i + 0.5) * mw, top + (j + 0.5) * mh);
        g.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
        g.drawImage(ground, -mw / 2 - 0.5, -mh / 2 - 0.5, mw + 1, mh + 1);
        g.restore();
      }
    }
  }
  for (const p of pieces) {
    const im = image(p.url);
    if (!im.complete || !im.naturalWidth) continue;
    const at = [left + p.x * zoom, top + p.y * zoom, p.w * zoom, p.h * zoom] as const;
    if (p.cut) g.drawImage(im, ...p.cut, ...at);
    else g.drawImage(im, ...at);
  }
}

/** Khung tranh làng để đặt làm nền sân. Tự vẽ lại khi đổi cỡ và khi tranh tải xong. */
export function villagePicture(plan: VillagePlan): HTMLElement {
  const pieces = layout(plan);
  const canvas = h('canvas');
  const focus = h('i');
  const draw = () => paint(canvas, focus, plan.civ, pieces);
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      draw();
    });
  };
  for (const url of new Set([villageMapUrl(plan.civ), ...pieces.map((p) => p.url)])) {
    const im = image(url);
    if (!im.complete) im.addEventListener('load', later, { once: true });
  }
  new ResizeObserver(draw).observe(canvas);
  return h('div.vl-pic', { 'aria-hidden': 'true' }, canvas, focus);
}
