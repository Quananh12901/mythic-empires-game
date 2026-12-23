import { describe, expect, it } from 'vitest';
import { buildingImageUrl, SCAFFOLD_STAGES } from '../src/config/buildings';
import { CIV_ORDER } from '../src/config/civilizations';
import { villageArtNow, villageArtSoon } from '../src/systems/villageArt';

const files = new Set(Object.keys(import.meta.glob('../public/assets/buildings/*')).map((f) => f.replace('../public/', '')));
const build = { kind: 'build' as const, start: 0, end: 1000 };

describe('tranh công trình nạp theo nhu cầu', () => {
  it('vào làng chỉ chờ tranh đang hiện, đúng bậc của từng nhà', () => {
    const keys = villageArtNow(
      [
        { type: 'townhall', level: 7 },
        { type: 'house', level: 1 },
        { type: 'house', level: 3 },
        { type: 'wall', level: 4 },
      ],
      'tamquoc',
    );
    expect(keys.sort()).toEqual(['house_t1', 'tamquoc_townhall_t2']);
  });

  it('đang xây thì có giàn giáo và tranh của nhà sắp xong', () => {
    const keys = villageArtNow([{ type: 'farm', level: 0, task: build }], null);
    expect(keys).toEqual([...SCAFFOLD_STAGES, 'farm_t1']);
  });

  it('nạp ngầm giàn giáo, bậc I của mọi loại và bậc kế tiếp, không trùng tranh đã nạp', () => {
    const sites = [
      { type: 'house' as const, level: 5 },
      { type: 'farm' as const, level: 25 },
    ];
    const now = villageArtNow(sites, null);
    const soon = villageArtSoon(sites, null);
    expect(now).toEqual(['house_t1', 'farm_t5']);
    expect(soon).toEqual(expect.arrayContaining([...SCAFFOLD_STAGES, 'house_t2', 'farm_t1', 'townhall_t1']));
    expect(soon).not.toContain('house_t1');
    expect(soon.some((k) => k.startsWith('wall') || k.endsWith('t6'))).toBe(false);
  });

  it('mọi tranh được hỏi tới đều có tệp, ở mọi nền văn minh và mọi cấp', () => {
    for (const civ of [null, ...CIV_ORDER]) {
      for (let level = 1; level <= 25; level++) {
        const sites = [{ type: 'townhall' as const, level }, { type: 'herohall' as const, level, task: build }];
        for (const key of [...villageArtNow(sites, civ), ...villageArtSoon(sites, civ)]) expect(files.has(buildingImageUrl(key)), key).toBe(true);
      }
    }
  });
});
