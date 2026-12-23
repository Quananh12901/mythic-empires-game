import { MAP_TILES, TILE_HALF_H } from '../config/constants';
import type { GridPoint } from '../core/types';
import type { BlockedFn } from './villagePath';

/** Vùng chiếm chỗ của một công trình: ô đầu và cạnh. */
export interface Footprint {
  x: number;
  y: number;
  size: number;
}

/** Bộ sinh số giả ngẫu nhiên (mulberry32): cùng hạt giống thì cảnh vật luôn mọc đúng chỗ cũ. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Các ô viền quanh công trình, cách tường `gap` ô, đi theo chiều kim đồng hồ từ góc trên. */
export function ringTiles(f: Footprint, gap = 0): GridPoint[] {
  const lo = -1 - gap;
  const hi = f.size + gap;
  const out: GridPoint[] = [];
  for (let i = lo; i < hi; i++) out.push({ x: f.x + i, y: f.y + lo });
  for (let i = lo; i < hi; i++) out.push({ x: f.x + hi, y: f.y + i });
  for (let i = hi; i > lo; i--) out.push({ x: f.x + i, y: f.y + hi });
  for (let i = hi; i > lo; i--) out.push({ x: f.x + lo, y: f.y + i });
  return out;
}

/** Ô trước mặt công trình (hai cạnh phía người xem) còn trống, xếp từ giữa mặt tiền ra hai bên. */
export function frontTiles(f: Footprint, blocked: BlockedFn, size = MAP_TILES): GridPoint[] {
  const mid = (f.size - 1) / 2;
  const tiles: { p: GridPoint; d: number }[] = [];
  for (let i = 0; i < f.size; i++) {
    tiles.push({ p: { x: f.x + f.size, y: f.y + i }, d: Math.abs(i - mid) });
    tiles.push({ p: { x: f.x + i, y: f.y + f.size }, d: Math.abs(i - mid) + 0.1 });
  }
  return tiles
    .sort((a, b) => a.d - b.d)
    .map((t) => t.p)
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size && !blocked(p.x, p.y));
}

/**
 * Chỗ đặt một vật trang trí cạnh công trình: ô trống đầu tiên trên vòng `gap`, bắt đầu từ vị trí `from` (0..1 quanh vòng).
 * Vật rộng `room` ô thì cả vùng quanh ô đó cũng phải trống. Hết chỗ thì trả null và vật không hiện.
 */
export function spotBeside(f: Footprint, gap: number, from: number, room: number, blocked: BlockedFn, size = MAP_TILES): GridPoint | null {
  const ring = ringTiles(f, gap);
  const start = Math.floor((((from % 1) + 1) % 1) * ring.length);
  const reach = Math.max(0, Math.floor(room / 2));
  for (let i = 0; i < ring.length; i++) {
    // Thử lần lượt hai phía quanh vị trí muốn đặt, để vật không nhảy sang phía đối diện khi chỉ vướng một ô.
    const k = i % 2 ? -Math.ceil(i / 2) : i / 2;
    const p = ring[(((start + k) % ring.length) + ring.length) % ring.length];
    let free = true;
    for (let dy = -reach; dy <= reach && free; dy++) {
      for (let dx = -reach; dx <= reach && free; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        free = x >= 0 && y >= 0 && x < size && y < size && !blocked(x, y);
      }
    }
    if (free) return p;
  }
  return null;
}

/**
 * Độ sâu vẽ của người hoặc vật cao `height` px đứng tại (gx, gy), cùng thang với công trình và tường.
 * Công trình lấy độ sâu ở đỉnh dưới, nên ai đứng sát mặt tiền phải được đẩy lên trước nó, nếu không đầu sẽ bị tường che.
 * Chỉ đẩy khi trên màn hình hai hình thật sự chạm nhau: đứng xa hơn hoặc lệch sang bên thì giữ thứ tự thường,
 * để người đứng sau một bức tường khác không bị kéo ra trước nó.
 */
export function standingDepth(gx: number, gy: number, sites: readonly Footprint[], height = 54): number {
  let depth = (gx + gy) * 10 + 2;
  const reach = height / (TILE_HALF_H * 2);
  const across = gx - gy;
  for (const s of sites) {
    const right = s.x + s.size;
    const front = s.y + s.size;
    const off = Math.max(gx - right, gy - front);
    if (off < 0 || off > reach || across < s.x - front - 1 || across > right - s.y + 1) continue;
    depth = Math.max(depth, (right + front) * 10 + 1);
  }
  return depth;
}
