import { describe, expect, it } from 'vitest';
import { civTroops, troopDef } from '../src/config/army';
import { ASSAULT, canGuard, spaceUsed, VILLAGE_COUNT, villageSpec } from '../src/config/assault';
import { CIV_ORDER } from '../src/config/civilizations';
import type { HeroId } from '../src/config/heroes';
import { SIEGE_TROOP_DEFS } from '../src/config/siegeTroops';
import { arrangeGuard, blockedTiles, fitLayout, guardArmy, guardSaveOf, guardUsed, isOpen, layoutOf, readGuardSave, suggestGuard, type GuardLayout } from '../src/systems/garrison';
import { buildVillage, type PlacedBuilding } from '../src/systems/villageGen';

const HALL: PlacedBuilding = { type: 'townhall', x: 19, y: 19, level: 5 };
const TEAM: HeroId[] = ['lubu', 'chucuoi', 'wukong'];
const [tank, ranged] = civTroops('tamquoc').map((d) => d.kind);

/** Ai cũng đứng trên ô trống, và không hai người nào đứng trùng chỗ. */
function standing(l: GuardLayout, buildings: readonly PlacedBuilding[], gap: number): string[] {
  const blocked = blockedTiles(buildings);
  const all = [...l.heroes, ...l.troops];
  const bad: string[] = [];
  all.forEach((p, i) => {
    if (!isOpen(blocked, p.x, p.y)) bad.push(`người ${i} đứng trong nhà ở ${p.x},${p.y}`);
    for (let j = 0; j < i; j++) if (Math.hypot(all[j].x - p.x, all[j].y - p.y) < gap) bad.push(`người ${i} trùng chỗ người ${j}`);
  });
  return bad;
}

describe('xếp sẵn quân giữ làng', () => {
  it('đủ người trong 25 làng địch, không ai đứng trong nhà hay chồng lên nhau', () => {
    for (let no = 1; no <= VILLAGE_COUNT; no++) {
      const spec = villageSpec(no, null);
      const { buildings } = buildVillage(spec);
      const l = arrangeGuard(buildings, spec.guard, [spec.hero.heroId], spec.seed);
      expect(guardArmy(l), `làng ${no}`).toEqual(spec.guard);
      expect(standing(l, buildings, 0.7), `làng ${no}`).toEqual([]);
    }
  });

  it('làng mới tinh chỉ có Nhà chính vẫn xếp được cả năm tướng', () => {
    const five: HeroId[] = [...TEAM, 'diepham', 'vanlong'];
    const l = arrangeGuard([HALL], suggestGuard(civTroops('longtoc').map((d) => d.kind), 9), five);
    expect(l.heroes.map((p) => p.heroId)).toEqual(five);
    expect(standing(l, [HALL], 0.7)).toEqual([]);
  });

  it('đội gợi ý dùng hết chỗ và chỉ gồm lính đứng gác được, với mọi phe', () => {
    for (const civ of CIV_ORDER) {
      const kinds = [...SIEGE_TROOP_DEFS, ...civTroops(civ)].map((d) => d.kind);
      for (const space of [9, 16, 28, 40]) {
        const army = suggestGuard(kinds, space);
        expect(Object.keys(army).every((k) => canGuard(Number(k))), civ).toBe(true);
        expect(spaceUsed(army), `${civ} ${space}`).toBeLessThanOrEqual(space);
        expect(spaceUsed(army), `${civ} ${space}`).toBeGreaterThanOrEqual(space - 1);
      }
    }
  });
});

describe('bố trí người chơi tự xếp', () => {
  const mine: GuardLayout = {
    heroes: [{ heroId: 'lubu', x: 28, y: 28 }, { heroId: 'kael', x: 10, y: 10 }],
    troops: [{ kind: tank, x: 12, y: 30 }, { kind: tank, x: 13, y: 30 }, { kind: ranged, x: 30, y: 12 }],
  };

  it('còn hợp lệ thì giữ nguyên chỗ đã đặt', () => {
    const l = fitLayout(mine, [HALL], [tank, ranged], 40, ['lubu']);
    expect(l.troops).toEqual(mine.troops);
    expect(l.heroes).toEqual([mine.heroes[0]]);
  });

  it('bỏ lính không còn dùng được và phần vượt chỗ, tướng mới vào đội có sẵn chỗ đứng', () => {
    expect(fitLayout(mine, [HALL], [ranged], 40, TEAM).troops).toEqual([mine.troops[2]]);
    const l = fitLayout(mine, [HALL], [tank, ranged], spaceUsed({ [tank]: 1 }), TEAM);
    expect(l.troops).toHaveLength(1);
    expect(l.heroes.map((p) => p.heroId)).toEqual(TEAM);
    expect(l.heroes[0]).toEqual(mine.heroes[0]);
    expect(standing(l, [HALL], 0.4)).toEqual([]);
  });

  it('xây nhà mới đè lên chỗ gác thì người gác dời ra ô trống cạnh đó', () => {
    const more: PlacedBuilding[] = [HALL, { type: 'house', x: 11, y: 29, level: 1 }];
    const l = fitLayout(mine, more, [tank, ranged], 40, ['lubu']);
    expect(l.troops).toHaveLength(3);
    expect(standing(l, more, 0.4)).toEqual([]);
    for (const [i, p] of l.troops.entries()) expect(Math.hypot(p.x - mine.troops[i].x, p.y - mine.troops[i].y)).toBeLessThan(5);
  });
});

describe('bản lưu bố trí', () => {
  it('ghi rồi đọc lại không mất ai', () => {
    const l = arrangeGuard([HALL], { [tank]: 5, [ranged]: 6 }, TEAM);
    const s = guardSaveOf(l);
    expect(readGuardSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(layoutOf(s)).toEqual(l);
  });

  it('bỏ mục hỏng: mã lạ, toạ độ ngoài bản đồ, tướng trùng, quá nhiều lính', () => {
    const { id } = troopDef(tank);
    const s = readGuardSave({
      heroes: [{ id: 'lubu', x: 5.2, y: 6 }, { id: 'lubu', x: 9, y: 9 }, { id: 'constructor', x: 1, y: 1 }, null, 7],
      troops: [{ id, x: 3, y: 4 }, { id, x: -1, y: 4 }, { id, x: 3, y: 99 }, { id, x: 'a', y: 1 }, { id: 'robot', x: 1, y: 1 }, { id, x: Number.NaN, y: 1 }],
    })!;
    expect(s.heroes).toEqual([{ id: 'lubu', x: 5, y: 6 }]);
    expect(s.troops).toEqual([{ id, x: 3, y: 4 }]);
    const many = readGuardSave({ heroes: [], troops: Array.from({ length: 5000 }, () => ({ id, x: 1, y: 1 })) })!;
    expect(many.troops).toHaveLength(ASSAULT.maxSpace);
    for (const bad of [null, undefined, 3, 'x', [], {}, { heroes: [] }, { heroes: 1, troops: 2 }]) expect(readGuardSave(bad)).toBeUndefined();
  });

  it('đếm đúng chỗ quân đang dùng', () => {
    const l = arrangeGuard([HALL], { [tank]: 2, [ranged]: 3 }, []);
    expect(guardUsed(l)).toBe(spaceUsed({ [tank]: 2, [ranged]: 3 }));
  });
});
