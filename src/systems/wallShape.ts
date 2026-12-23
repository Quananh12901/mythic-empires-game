/**
 * Hình dáng của một ô tường, suy ra từ các ô tường kề bên: đoạn thẳng, trụ, tháp góc và cánh tường nối ra mép ô.
 * Trục u chạy theo x của lưới (từ trên trái xuống dưới phải màn hình), trục v chạy theo y (từ trên phải xuống dưới trái).
 */
export type WallNode = 'tower' | 'post' | 'u' | 'v';

/** Cánh tường phủ cả ô, hoặc chỉ nửa ô bên trái hay bên phải màn hình. */
export type WallArm = 'full' | 'left' | 'right';

export interface WallShape {
  /** Hình chính đặt giữa ô. */
  node: WallNode;
  /** Cánh tường vẽ phía sau hình chính. */
  u: WallArm | null;
  v: WallArm | null;
}

export type HasWall = (x: number, y: number) => boolean;

/** Ô tường đứng một mình. */
export const WALL_ALONE: WallShape = { node: 'post', u: null, v: null };

/** Trên đoạn thẳng dài, cứ bấy nhiêu ô có một trụ. */
const POST_EVERY = 4;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Các ô có thể đổi hình khi ô (0, 0) thêm, bớt tường: cách tối đa hai bước. */
export const WALL_REACH: readonly (readonly [number, number])[] = [-2, -1, 0, 1, 2].flatMap((dx) =>
  [-2, -1, 0, 1, 2].filter((dy) => Math.abs(dx) + Math.abs(dy) <= 2).map((dy) => [dx, dy] as const),
);

const arm = (left: boolean, right: boolean): WallArm | null => (left && right ? 'full' : left ? 'left' : right ? 'right' : null);

/** Hai trục tường đi qua một ô. */
const armsAt = (x: number, y: number, has: HasWall) => ({
  u: arm(has(x - 1, y), has(x + 1, y)),
  v: arm(has(x, y + 1), has(x, y - 1)),
});

export function wallShape(x: number, y: number, has: HasWall): WallShape {
  const { u, v } = armsAt(x, y, has);
  if (u && v) {
    // Góc, ngã ba, ngã tư. Nhiều góc sát nhau (tường dày, tường bậc thang) thì xen tháp với trụ cho đỡ chen chúc.
    const crowded = SIDES.some(([dx, dy]) => {
      if (!has(x + dx, y + dy)) return false;
      const near = armsAt(x + dx, y + dy, has);
      return !!near.u && !!near.v;
    });
    return { node: crowded && (x + y) % 2 !== 0 ? 'post' : 'tower', u, v };
  }
  if (u === 'full' || v === 'full') {
    const [dx, dy] = u ? [1, 0] : [0, 1];
    const straight = (s: number) => {
      const near = armsAt(x + dx * s, y + dy * s, has);
      return u ? near.u === 'full' && !near.v : near.v === 'full' && !near.u;
    };
    if ((u ? x : y) % POST_EVERY === 0 && straight(-1) && straight(1)) return { node: 'post', u, v };
    return { node: u ? 'u' : 'v', u: null, v: null };
  }
  return { node: 'post', u, v };
}
