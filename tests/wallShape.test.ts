import { describe, expect, it } from 'vitest';
import { hasTierArt } from '../src/config/buildings';
import { MAX_TIER, tierRange } from '../src/config/evolution';
import wallFrames from '../src/config/wallFrames.json';
import { WALL_ALONE, WALL_REACH, wallShape, type HasWall, type WallShape } from '../src/systems/wallShape';
import { buildingThumb } from '../src/ui/common';

/** Bản đồ tường viết bằng chữ: '#' là tường, mỗi dòng một giá trị y. */
const map = (...rows: string[]): HasWall => (x, y) => rows[y]?.[x] === '#';

const covers = (s: WallShape, axis: 'u' | 'v', side: 'left' | 'right') => s.node === axis || s[axis] === 'full' || s[axis] === side;

describe('hình dáng tường', () => {
  it('ô đứng một mình là một trụ', () => {
    expect(wallShape(1, 0, map('.#.'))).toEqual(WALL_ALONE);
  });

  it('đoạn thẳng: hai đầu là trụ, ở giữa là tường liền', () => {
    const has = map('.###');
    expect(wallShape(1, 0, has)).toEqual({ node: 'post', u: 'right', v: null });
    expect(wallShape(2, 0, has)).toEqual({ node: 'u', u: null, v: null });
    expect(wallShape(3, 0, has)).toEqual({ node: 'post', u: 'left', v: null });
    // Theo trục y: ô phía sau (y nhỏ) nằm bên phải màn hình.
    const down = map('#', '#', '#');
    expect(wallShape(0, 0, down)).toEqual({ node: 'post', u: null, v: 'left' });
    expect(wallShape(0, 1, down).node).toBe('v');
    expect(wallShape(0, 2, down)).toEqual({ node: 'post', u: null, v: 'right' });
  });

  it('góc, ngã ba, ngã tư là tháp', () => {
    expect(wallShape(1, 1, map('...', '.##', '.#.'))).toEqual({ node: 'tower', u: 'right', v: 'left' });
    expect(wallShape(1, 1, map('.#.', '.##', '.#.'))).toEqual({ node: 'tower', u: 'right', v: 'full' });
    expect(wallShape(1, 1, map('.#.', '###', '.#.'))).toEqual({ node: 'tower', u: 'full', v: 'full' });
  });

  it('đoạn dài có trụ đều nhau, không đứng sát tháp', () => {
    const has = map('##############', '#............#', '#............#');
    const row = Array.from({ length: 14 }, (_, x) => wallShape(x, 0, has).node);
    expect(row[0]).toBe('tower');
    expect(row[13]).toBe('tower');
    expect(row.map((n, x) => (n === 'post' ? x : -1)).filter((x) => x >= 0)).toEqual([4, 8]);
    // Trụ giữa đoạn vẫn có tường chạy suốt phía sau.
    expect(wallShape(4, 0, has).u).toBe('full');
  });

  it('tường dày xen tháp với trụ', () => {
    const has = map('####', '####');
    const nodes = [0, 1, 2, 3].flatMap((x) => [0, 1].map((y) => ({ x, y, n: wallShape(x, y, has).node })));
    for (const c of nodes) expect(c.n, `${c.x},${c.y}`).toBe((c.x + c.y) % 2 ? 'post' : 'tower');
  });

  it('hai ô kề nhau luôn liền mạch, không có cánh tường chìa ra chỗ trống', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let round = 0; round < 40; round++) {
      const on = new Set<string>();
      for (let i = 0; i < 34; i++) on.add(`${Math.floor(rand() * 8)},${Math.floor(rand() * 8)}`);
      const has: HasWall = (x, y) => on.has(`${x},${y}`);
      for (const key of on) {
        const [x, y] = key.split(',').map(Number);
        const s = wallShape(x, y, has);
        expect(covers(s, 'u', 'right'), `${key} phải-u`).toBe(has(x + 1, y));
        expect(covers(s, 'u', 'left'), `${key} trái-u`).toBe(has(x - 1, y));
        expect(covers(s, 'v', 'left'), `${key} trái-v`).toBe(has(x, y + 1));
        expect(covers(s, 'v', 'right'), `${key} phải-v`).toBe(has(x, y - 1));
      }
    }
  });

  it('thêm một ô chỉ làm đổi hình các ô trong WALL_REACH', () => {
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const reach = new Set(WALL_REACH.map(([dx, dy]) => `${dx},${dy}`));
    for (let round = 0; round < 60; round++) {
      const on = new Set<string>();
      for (let i = 0; i < 40; i++) on.add(`${Math.floor(rand() * 9)},${Math.floor(rand() * 9)}`);
      on.delete('4,4');
      const before: HasWall = (x, y) => on.has(`${x},${y}`);
      const after: HasWall = (x, y) => (x === 4 && y === 4) || before(x, y);
      for (const key of on) {
        const [x, y] = key.split(',').map(Number);
        if (reach.has(`${x - 4},${y - 4}`)) continue;
        expect(wallShape(x, y, after), key).toEqual(wallShape(x, y, before));
      }
    }
  });
});

describe('tranh tường', () => {
  const frames = wallFrames.frames as Record<string, number[]>;

  it('đủ khung cho mọi bậc, nằm trong tấm 1024×512 và không đè nhau', () => {
    for (let t = 1; t <= MAX_TIER; t++) for (const part of ['tower', 'post', 'u', 'v']) expect(frames[`${part}${t}`], `${part}${t}`).toHaveLength(6);
    const boxes = Object.entries(frames);
    for (const [name, [x, y, w, h]] of boxes) {
      expect(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 512, name).toBe(true);
      for (const [other, [ox, oy, ow, oh]] of boxes) {
        if (other !== name) expect(x < ox + ow && ox < x + w && y < oy + oh && oy < y + h, `${name} đè ${other}`).toBe(false);
      }
    }
  });

  it('đoạn thẳng rộng đúng một ô cộng phần chồng mép, tâm ô ở giữa', () => {
    for (let t = 1; t <= MAX_TIER; t++) {
      for (const axis of ['u', 'v']) {
        const [, , w, , ox] = frames[`${axis}${t}`];
        expect(w).toBe(18 * wallFrames.scale);
        expect(ox).toBe(w / 2);
      }
    }
  });

  it('mỗi bậc có ảnh riêng cho cửa hàng và bảng tiến hóa', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/buildings/*')).map((f) => f.replace('../public/', '')));
    for (let t = 1; t <= MAX_TIER; t++) {
      expect(hasTierArt('wall', t)).toBe(true);
      expect(files.has(buildingThumb('wall', tierRange(t).from)), `bậc ${t}`).toBe(true);
      expect(buildingThumb('wall', tierRange(t).to)).toBe(buildingThumb('wall', tierRange(t).from));
    }
  });
});
