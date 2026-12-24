/** Toàn cảnh một ngôi làng vẽ lên canvas: mặt đất, công trình, tường, người đứng gác. Dùng ở trang Đánh làng, Giữ làng và Đấu người chơi. */
import armyFrames from '../../config/armyFrames.json';
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import type { CivId } from '../../config/civilizations';
import { GRID_ORIGIN_X, GRID_ORIGIN_Y, MAP_IMAGE_H, MAP_IMAGE_W, MAP_TILES, TILE_HALF_H, TILE_HALF_W } from '../../config/constants';
import { HEROES } from '../../config/heroes';
import SPRITE_META from '../../config/spriteMeta.json';
import wallFrames from '../../config/wallFrames.json';
import type { GuardLayout } from '../../systems/garrison';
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
  /** Chân dung tướng: cắt tròn, viền màu này. */
  ring?: string;
  /** Lính: vòng màu dưới chân để nổi lên khỏi nền làng. */
  foot?: string;
}

/** Lính trên tranh làng vẽ to hơn tỉ lệ thật một chút để còn nhận ra ở cỡ nhỏ. */
const TROOP_SCALE = 0.46;
/** Đường kính chân dung tướng trên bản đồ. */
const FACE = 58;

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

/** Người đứng gác: lính là hình thu nhỏ, tướng là chân dung trong vòng tròn. Vẽ đè lên nhà để khỏi bị che. */
function people(guard: GuardLayout, ring: string): Piece[] {
  const at = (p: { x: number; y: number }) => ({ x: GRID_ORIGIN_X + (p.x - p.y) * TILE_HALF_W, y: GRID_ORIGIN_Y + (p.x + p.y - MAP_TILES) * TILE_HALF_H, depth: (p.x + p.y) * 10 });
  const { cellW, cellH } = armyFrames;
  const troops = guard.troops.map((t): Piece => {
    const m = (armyFrames.troops as Record<string, { anchorX: number; anchorY: number }>)[t.kind];
    const p = at(t);
    return { url: `assets/army/troop_${t.kind}.webp`, cut: [0, 0, cellW, cellH], x: p.x - m.anchorX * TROOP_SCALE, y: p.y - m.anchorY * TROOP_SCALE, w: cellW * TROOP_SCALE, h: cellH * TROOP_SCALE, depth: 1e6 + p.depth, foot: ring };
  });
  const heroes = guard.heroes.map((o): Piece => {
    const p = at(o);
    return { url: HEROES[o.heroId].portrait(3), cut: null, x: p.x - FACE / 2, y: p.y - FACE, w: FACE, h: FACE, depth: 2e6 + p.depth, ring };
  });
  return [...troops, ...heroes];
}

function drawFace(g: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, size: number, ring: string): void {
  const r = size / 2;
  g.save();
  g.beginPath();
  g.arc(x + r, y + r, r, 0, Math.PI * 2);
  g.fillStyle = '#1c0d14';
  g.fill();
  g.clip();
  // Chân dung có thể không vuông: phủ kín vòng tròn, lấy phần đầu.
  const k = Math.max(size / im.naturalWidth, size / im.naturalHeight);
  g.drawImage(im, x + r - (im.naturalWidth * k) / 2, y, im.naturalWidth * k, im.naturalHeight * k);
  g.restore();
  g.beginPath();
  g.arc(x + r, y + r, r, 0, Math.PI * 2);
  g.lineWidth = Math.max(1.5, size * 0.07);
  g.strokeStyle = ring;
  g.stroke();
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
    if (p.foot) {
      const m = armyFrames.troops['1'];
      const [fx, fy] = [at[0] + m.anchorX * TROOP_SCALE * zoom, at[1] + m.anchorY * TROOP_SCALE * zoom];
      g.beginPath();
      g.ellipse(fx, fy, 15 * zoom, 8 * zoom, 0, 0, Math.PI * 2);
      g.globalAlpha = 0.34;
      g.fillStyle = p.foot;
      g.fill();
      g.globalAlpha = 0.95;
      g.lineWidth = 1.6;
      g.strokeStyle = p.foot;
      g.stroke();
      g.globalAlpha = 1;
    }
    if (p.ring) {
      // Tranh thu nhỏ tới đâu thì chân dung vẫn to đủ nhìn ra mặt.
      const size = Math.max(26, at[2]);
      drawFace(g, im, at[0] + (at[2] - size) / 2, at[1] + at[3] - size, size, p.ring);
    } else if (p.cut) g.drawImage(im, ...p.cut, ...at);
    else g.drawImage(im, ...at);
  }
}

/**
 * Khung tranh làng để đặt làm nền sân. Tự vẽ lại khi đổi cỡ và khi tranh tải xong.
 * `guard`: người đang đứng gác; `ring`: màu viền chân dung tướng (đỏ là địch, xanh là quân mình).
 */
export function villagePicture(plan: VillagePlan, guard?: GuardLayout, ring = '#ff8a6e'): HTMLElement {
  const pieces = [...layout(plan), ...(guard ? people(guard, ring) : [])].sort((a, b) => a.depth - b.depth);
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
