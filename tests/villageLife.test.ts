import { describe, expect, it } from 'vitest';
import { CHAPTER_LABELS, ROAD, roadPath, stageNode, tokenSide, CAMPAIGN_MAP } from '../src/config/campaignMap';
import { ADVENTURE_MAX_STAGE } from '../src/config/campaign';
import { AGE_DECOR, DECOR_BY_BUILDING, MEADOW, PROP } from '../src/config/villageDecor';
import { VILLAGERS, villagerLine, villagerRoster, type VillageNews } from '../src/config/villagers';
import type { BuildingTypeId } from '../src/core/types';
import { frontTiles, ringTiles, seeded, spotBeside, standingDepth } from '../src/systems/villageLayout';
import { clearLine } from '../src/systems/villagePath';

const hut = { x: 10, y: 12, size: 3 };
const free = () => false;
const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;

describe('xếp cảnh vật trong làng', () => {
  it('cùng hạt giống thì ra cùng dãy số, nằm trong 0..1', () => {
    const [a, b] = [seeded(7), seeded(7)];
    const xs = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
    expect(xs.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(xs).size).toBeGreaterThan(45);
  });

  it('vòng quanh công trình cách tường đúng khoảng và không trùng ô', () => {
    for (const gap of [0, 1, 2]) {
      const ring = ringTiles(hut, gap);
      expect(new Set(ring.map(key)).size).toBe(ring.length);
      for (const p of ring) {
        const dx = Math.max(hut.x - p.x, p.x - (hut.x + hut.size - 1), 0);
        const dy = Math.max(hut.y - p.y, p.y - (hut.y + hut.size - 1), 0);
        expect(Math.max(dx, dy)).toBe(gap + 1);
      }
    }
  });

  it('ô mặt tiền bắt đầu từ giữa, bỏ ô vướng và ô ngoài bản đồ', () => {
    const tiles = frontTiles(hut, free);
    expect(tiles[0]).toEqual({ x: 13, y: 13 });
    expect(tiles).toHaveLength(6);
    expect(frontTiles(hut, (x, y) => x === 13 && y === 13).map(key)).not.toContain('13,13');
    expect(frontTiles({ x: 0, y: 0, size: 3 }, free, 3)).toEqual([]);
  });

  it('đồ trang trí nằm ở ô trống gần chỗ muốn đặt, hết chỗ thì không hiện', () => {
    const want = spotBeside(hut, 0, 0.5, 1, free)!;
    expect(want).toEqual({ x: 13, y: 15 });
    const moved = spotBeside(hut, 0, 0.5, 1, (x, y) => x === want.x && y === want.y)!;
    expect(Math.abs(moved.x - want.x) + Math.abs(moved.y - want.y)).toBe(1);
    expect(spotBeside(hut, 0, 0.5, 1, () => true)).toBeNull();
    // Vật rộng hai ô không được chạm vào chính công trình.
    const inside = (x: number, y: number) => x >= 10 && x < 13 && y >= 12 && y < 15;
    const wide = spotBeside(hut, 1, 0.8, 2, inside)!;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(inside(wide.x + dx, wide.y + dy)).toBe(false);
  });

  it('người đứng trước nhà vẽ đè lên nhà, đứng sau thì nhà che', () => {
    const house = (hut.x + hut.y + 2 * hut.size) * 10;
    expect(standingDepth(13, 13, [hut])).toBeGreaterThan(house);
    expect(standingDepth(9, 12, [hut])).toBeLessThan(house);
    expect(standingDepth(30, 30, [hut])).toBe(602);
  });

  it('người đứng giữa nhà và tường: đè lên nhà, nhưng tường phía trước vẫn che', () => {
    // Trang trại 3×3 và bức tường chạy ngang cách mặt tiền ba ô.
    const farm = { x: 12, y: 28, size: 3 };
    const wall = Array.from({ length: 16 }, (_, i) => ({ x: 4 + i, y: 34, size: 1 }));
    const wallDepth = (x: number) => (x + 34 + 2) * 10;
    for (let gx = 7; gx < 17; gx += 0.37) {
      const inside = standingDepth(gx, 33.58, [farm, ...wall], 29);
      const outside = standingDepth(gx, 35.3, [farm, ...wall], 29);
      // Ô tường nằm ngay trước mặt (cùng cột trên màn hình) phải che người đứng trong, và bị người đứng ngoài che.
      expect(inside, `trong, x=${gx}`).toBeLessThan(wallDepth(Math.floor(gx - 33.58 + 34.5)) - 5);
      expect(outside, `ngoài, x=${gx}`).toBeGreaterThan(wallDepth(Math.floor(gx - 35.3 + 34.5)));
    }
    expect(standingDepth(13.5, 31.4, [farm, ...wall], 29)).toBeGreaterThan((12 + 28 + 6) * 10);
  });

  it('đường thẳng bị tường chắn thì không đi được', () => {
    const wall = (x: number) => x === 5;
    expect(clearLine({ x: 2.5, y: 3.5 }, { x: 4.9, y: 6.2 }, wall)).toBe(true);
    expect(clearLine({ x: 2.5, y: 3.5 }, { x: 8.5, y: 3.5 }, wall)).toBe(false);
    expect(clearLine({ x: 7.2, y: 9 }, { x: 4.8, y: 1 }, wall)).toBe(false);
    expect(clearLine({ x: 3, y: 3 }, { x: 3, y: 3 }, wall)).toBe(true);
  });

  it('mọi vật trang trí dùng ô có thật trong tấm tranh', () => {
    const last = Math.max(...Object.values(PROP));
    const specs = Object.values(DECOR_BY_BUILDING).flat();
    expect(specs.length).toBeGreaterThan(15);
    expect([...specs, ...MEADOW].filter((d) => d.frame < 0 || d.frame > last)).toEqual([]);
    expect(AGE_DECOR.length).toBeGreaterThan(0);
  });
});

describe('dân làng', () => {
  const built = (o: Partial<Record<BuildingTypeId, number>>) => new Map(Object.entries(o) as [BuildingTypeId, number][]);

  it('làng đông dần theo số nhà, nghề nào cần công trình thì chờ có công trình', () => {
    const small = villagerRoster(built({ house: 1 }), 1);
    const big = villagerRoster(built({ house: 4, farm: 1, academy: 1 }), 12);
    expect(big.length).toBeGreaterThan(small.length);
    expect(small).not.toContain('farmer');
    expect(small).not.toContain('scholar');
    expect(big).toContain('farmer');
    expect(big).toContain('scholar');
    expect(villagerRoster(built({ house: 9, farm: 1 }), 25, 4)).toHaveLength(4);
  });

  it('có chuyện gấp thì dân báo trước, bình thường thì nói chuyện nghề', () => {
    const calm: VillageNews = { harvest: false, building: false, raid: false, chests: false, night: false, correct: 0 };
    expect(villagerLine('guard', { ...calm, raid: true, harvest: true }, () => 0)).toContain('Có địch');
    for (const role of Object.keys(VILLAGERS) as (keyof typeof VILLAGERS)[]) {
      for (const r of [0, 0.5, 0.99]) expect(villagerLine(role, calm, () => r).length).toBeGreaterThan(5);
    }
    expect(villagerLine('child', { ...calm, night: true }, () => 0.99)).toContain('ngủ sớm');
    expect(villagerLine('child', { ...calm, correct: 42 }, () => 0.99)).toContain('42');
  });
});

describe('bản đồ chiến dịch', () => {
  it('đủ mọi ải, đúng thứ tự trên đường và nằm trong tranh', () => {
    expect(ROAD.filter((p) => p.stage).map((p) => p.stage)).toEqual(Array.from({ length: ADVENTURE_MAX_STAGE }, (_, i) => i + 1));
    for (const p of ROAD) expect(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100).toBe(true);
    expect(stageNode(0)).toEqual(stageNode(1));
    expect(stageNode(99)).toEqual(stageNode(ADVENTURE_MAX_STAGE));
  });

  it('mỗi ải nằm trong vùng của chương mình', () => {
    for (let id = 1; id <= ADVENTURE_MAX_STAGE; id++) {
      const { from, to } = CHAPTER_LABELS[Math.ceil(id / 5) as keyof typeof CHAPTER_LABELS];
      const { x } = stageNode(id);
      expect(x >= from - 2 && x <= to + 2, `ải ${id} ở ${x}, vùng ${from}..${to}`).toBe(true);
    }
  });

  it('đường đi dài dần theo ải', () => {
    const length = (id: number) => roadPath(id).split('C').length;
    for (let id = 2; id <= ADVENTURE_MAX_STAGE; id++) expect(length(id)).toBeGreaterThan(length(id - 1));
    expect(roadPath()).toMatch(/^M[\d.]+ [\d.]+C/);
  });

  it('mặt tướng không che ô ải khác và không tràn khỏi tranh', () => {
    const step = { top: [0, -13], right: [13, 0], bottom: [0, 13], left: [-13, 0] } as const;
    for (let id = 1; id <= ADVENTURE_MAX_STAGE; id++) {
      const [dx, dy] = step[tokenSide(id)];
      const x = stageNode(id).x * CAMPAIGN_MAP.ratio + dx;
      const y = stageNode(id).y + dy;
      expect(x >= 5 && x <= 195 && y > 5 && y < 95, `ải ${id}`).toBe(true);
      for (let other = 1; other <= ADVENTURE_MAX_STAGE; other++) {
        if (other === id) continue;
        expect(Math.hypot(stageNode(other).x * CAMPAIGN_MAP.ratio - x, stageNode(other).y - y), `ải ${id} che ải ${other}`).toBeGreaterThan(8);
      }
    }
  });
});
