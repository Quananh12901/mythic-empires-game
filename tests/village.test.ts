import { describe, expect, it } from 'vitest';
import { findPath, nearestFreeTile, randomFreeTile } from '../src/systems/villagePath';

const wallAt = (cells: [number, number][]) => {
  const set = new Set(cells.map(([x, y]) => `${x},${y}`));
  return (x: number, y: number) => set.has(`${x},${y}`);
};

describe('Đường đi của tướng trong làng', () => {
  it('đi vòng qua công trình, không đi xuyên ô bị chặn', () => {
    // Bức tường dọc x = 5 từ y = 0 đến 8, chừa lối ở y = 9.
    const blocked = wallAt(Array.from({ length: 9 }, (_, y) => [5, y] as [number, number]));
    const path = findPath({ x: 2, y: 2 }, { x: 8, y: 2 }, blocked, 12)!;
    expect(path).not.toBeNull();
    expect(path.at(-1)).toEqual({ x: 8, y: 2 });
    for (const t of path) expect(blocked(t.x, t.y)).toBe(false);
    expect(path.some((t) => t.y >= 9)).toBe(true);
  });

  it('không cắt chéo qua góc công trình', () => {
    const blocked = wallAt([[1, 0], [0, 1]]);
    expect(findPath({ x: 0, y: 0 }, { x: 1, y: 1 }, blocked, 4)).toBeNull();
  });

  it('thoát ra được khi bị xây đè lên ô đang đứng', () => {
    const blocked = wallAt([[3, 3]]);
    const path = findPath({ x: 3, y: 3 }, { x: 5, y: 3 }, blocked, 8)!;
    expect(path.length).toBeGreaterThan(0);
    expect(nearestFreeTile({ x: 3, y: 3 }, blocked, 8)).not.toEqual({ x: 3, y: 3 });
  });

  it('chọn đích ngẫu nhiên chỉ trên ô trống', () => {
    const blocked = (x: number) => x < 4;
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20; i++) {
      const t = randomFreeTile({ x: 4, y: 4 }, 3, blocked, rand, 10);
      if (t) expect(t.x).toBeGreaterThanOrEqual(4);
    }
  });
});
