import { GRID_ORIGIN_X, GRID_ORIGIN_Y, MAP_TILES, TILE_HALF_H, TILE_HALF_W } from '../config/constants';
import type { GridPoint } from '../core/types';

/** Toạ độ thế giới của đỉnh lưới (gx, gy). Ô (gx, gy) có đỉnh trên tại điểm này. */
export function gridToWorld(gx: number, gy: number): { x: number; y: number } {
  return {
    x: GRID_ORIGIN_X + (gx - gy) * TILE_HALF_W,
    y: GRID_ORIGIN_Y + (gx + gy - MAP_TILES) * TILE_HALF_H,
  };
}

/** Toạ độ lưới (số thực) tại một điểm thế giới. */
export function worldToGrid(wx: number, wy: number): { x: number; y: number } {
  const a = (wx - GRID_ORIGIN_X) / TILE_HALF_W;
  const b = (wy - GRID_ORIGIN_Y) / TILE_HALF_H + MAP_TILES;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Ô chứa điểm thế giới (làm tròn xuống). */
export function worldToTile(wx: number, wy: number): GridPoint {
  const g = worldToGrid(wx, wy);
  return { x: Math.floor(g.x), y: Math.floor(g.y) };
}

/** Bốn đỉnh của vùng chiếm chỗ size×size bắt đầu từ ô (x, y): trên, phải, dưới, trái. */
export function footprintCorners(x: number, y: number, size: number) {
  return [gridToWorld(x, y), gridToWorld(x + size, y), gridToWorld(x + size, y + size), gridToWorld(x, y + size)];
}

/** Điểm đáy (đỉnh dưới) của vùng chiếm chỗ, nơi neo sprite. */
export function footprintBottom(x: number, y: number, size: number) {
  return gridToWorld(x + size, y + size);
}

export function footprintCenter(x: number, y: number, size: number) {
  return gridToWorld(x + size / 2, y + size / 2);
}

/** Độ sâu vẽ: vật ở gần người xem (đáy thấp hơn) vẽ sau. */
export function depthFor(x: number, y: number, size: number): number {
  return (x + y + 2 * size) * 10;
}

export function inBounds(x: number, y: number, size: number): boolean {
  return x >= 0 && y >= 0 && x + size <= MAP_TILES && y + size <= MAP_TILES;
}

export function clampToGrid(x: number, y: number, size: number): GridPoint {
  return {
    x: Math.min(MAP_TILES - size, Math.max(0, x)),
    y: Math.min(MAP_TILES - size, Math.max(0, y)),
  };
}

/** Các ô trên đoạn thẳng theo trục chính từ a đến b (dùng cho tường kéo liên tiếp). */
export function axisLine(a: GridPoint, b: GridPoint): GridPoint[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const out: GridPoint[] = [];
  if (Math.abs(dx) >= Math.abs(dy)) {
    const step = Math.sign(dx) || 1;
    for (let i = 0; i <= Math.abs(dx); i++) out.push({ x: a.x + i * step, y: a.y });
  } else {
    const step = Math.sign(dy) || 1;
    for (let i = 0; i <= Math.abs(dy); i++) out.push({ x: a.x, y: a.y + i * step });
  }
  return out;
}
