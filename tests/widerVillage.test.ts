import { describe, expect, it } from 'vitest';
import { MAP_GROW, MAP_TILES } from '../src/config/constants';
import { createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';
import { pvpSource } from '../src/systems/pvpVillage';
import { widenSave } from '../src/systems/widerVillage';

/** Bản lưu như bản 0.12.0 ghi ra: lưới 44 ô, chưa có dấu `grid`. */
function oldSave() {
  const s = createDefaultSave(1000, 'longtoc') as unknown as Record<string, any>;
  delete s.grid;
  s.buildings = [
    { id: 'th', type: 'townhall', x: 19, y: 19, level: 3, lastCollect: 1000 },
    { id: 'goc', type: 'wall', x: 0, y: 0, level: 1, lastCollect: 1000 },
    { id: 'cuoi', type: 'wall', x: 43, y: 43, level: 1, lastCollect: 1000 },
  ];
  s.layouts = [{ at: 5, pos: { th: [19, 19], goc: [0, 43] } }, null];
  s.army.assault = { ...s.army.assault, guard: { heroes: [{ id: 'kael', x: 10.5, y: 12 }], troops: [] } };
  return s;
}
const at = (s: { buildings: { id?: string; type: string; x: number; y: number }[] }) => s.buildings.map((b) => [b.type, b.x, b.y]);

describe('Làng rộng thêm', () => {
  it('dời công trình, mẫu bố cục và quân giữ làng của bản lưu cũ đúng một lần', () => {
    const once = sanitizeV2(oldSave(), 2000)!;
    expect(once.grid).toBe(MAP_TILES);
    expect(at(once)).toEqual([['townhall', 27, 27], ['wall', 8, 8], ['wall', 51, 51]]);
    expect(once.layouts![0]!.pos).toEqual({ th: [27, 27], goc: [8, 51] });
    expect(once.army.assault!.guard!.heroes).toEqual([{ id: 'kael', x: 18.5, y: 20 }]);
    const twice = sanitizeV2(JSON.parse(JSON.stringify(once)), 3000)!;
    expect(at(twice)).toEqual(at(once));
    expect(twice.layouts).toEqual(once.layouts);
    expect(twice.army.assault!.guard).toEqual(once.army.assault!.guard);
  });

  it('không sửa vào bản gốc', () => {
    const raw = oldSave();
    const before = JSON.stringify(raw);
    widenSave(raw);
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('máy chủ đọc làng đối thủ từ bản cũ và bản mới ra cùng một làng', () => {
    const a = pvpSource(oldSave(), 2000)!;
    const b = pvpSource(JSON.parse(JSON.stringify(sanitizeV2(oldSave(), 2000))), 2000)!;
    expect(a.village.buildings).toEqual(b.village.buildings);
    expect(a.village.guard).toEqual(b.village.guard);
    expect(a.village.buildings[0]).toMatchObject({ x: 19 + MAP_GROW, y: 19 + MAP_GROW });
  });

  it('bản v1 và làng mới đều nằm giữa lưới mới', () => {
    const v1 = migrateV1({ r: [1, 1, 1, 1], b: [{ t: 0, x: 19, y: 19, l: 1 }] }, 1000)!;
    expect(v1.buildings[0]).toMatchObject({ x: 27, y: 27 });
    expect(sanitizeV2(v1, 2000)!.buildings[0]).toMatchObject({ x: 27, y: 27 });
    const fresh = createDefaultSave(1000).buildings.find((b) => b.type === 'townhall')!;
    expect(fresh).toMatchObject({ x: 27, y: 27 });
  });
});
