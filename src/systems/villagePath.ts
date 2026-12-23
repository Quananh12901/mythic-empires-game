import { MAP_TILES } from '../config/constants';
import type { GridPoint } from '../core/types';

/** Ô có bị chặn không (có công trình hoặc ngoài bản đồ). */
export type BlockedFn = (x: number, y: number) => boolean;

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Đường đi ngắn nhất trên lưới (BFS, 8 hướng, không cắt góc công trình). Ô xuất phát được phép bị
 * chặn để tướng thoát ra khi người chơi xây đè lên chỗ đang đứng. Trả về các ô sau ô xuất phát,
 * hoặc null nếu không tới được.
 */
export function findPath(start: GridPoint, goal: GridPoint, blocked: BlockedFn, size = MAP_TILES): GridPoint[] | null {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;
  const free = (x: number, y: number) => inside(x, y) && !blocked(x, y);
  if (!free(goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [];
  const prev = new Int32Array(size * size).fill(-1);
  const idx = (x: number, y: number) => y * size + x;
  const s = idx(start.x, start.y);
  prev[s] = s;
  const queue = [s];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % size;
    const cy = (cur - cx) / size;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!free(nx, ny)) continue;
      // Đi chéo chỉ khi cả hai ô cạnh đều trống, để không lách qua góc công trình.
      if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue;
      const n = idx(nx, ny);
      if (prev[n] !== -1) continue;
      prev[n] = cur;
      if (nx === goal.x && ny === goal.y) {
        const out: GridPoint[] = [];
        for (let p = n; p !== s; p = prev[p]) out.push({ x: p % size, y: Math.floor(p / size) });
        return out.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}

/** Đi thẳng từ `a` tới `b` (toạ độ lưới, số thực) có trống suốt đường không. */
export function clearLine(a: GridPoint, b: GridPoint, blocked: BlockedFn): boolean {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 4));
  for (let i = 0; i <= steps; i++) {
    if (blocked(Math.floor(a.x + ((b.x - a.x) * i) / steps), Math.floor(a.y + ((b.y - a.y) * i) / steps))) return false;
  }
  return true;
}

/** Ô trống ngẫu nhiên trong bán kính quanh một điểm. `rand` trả về số trong [0, 1). */
export function randomFreeTile(
  center: GridPoint,
  radius: number,
  blocked: BlockedFn,
  rand: () => number = Math.random,
  size = MAP_TILES,
): GridPoint | null {
  for (let i = 0; i < 40; i++) {
    const x = Math.round(center.x + (rand() * 2 - 1) * radius);
    const y = Math.round(center.y + (rand() * 2 - 1) * radius);
    if (x >= 0 && y >= 0 && x < size && y < size && !blocked(x, y)) return { x, y };
  }
  return null;
}

/** Ô trống gần nhất (tìm theo vòng lan dần). */
export function nearestFreeTile(center: GridPoint, blocked: BlockedFn, size = MAP_TILES): GridPoint | null {
  for (let r = 0; r < size; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = center.x + dx;
        const y = center.y + dy;
        if (x >= 0 && y >= 0 && x < size && y < size && !blocked(x, y)) return { x, y };
      }
    }
  }
  return null;
}
