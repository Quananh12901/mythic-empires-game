import { describe, expect, it } from 'vitest';
import {
  armySpace,
  ASSAULT,
  buildingRole,
  canGuard,
  chapterCivs,
  fitArmy,
  lootLeft,
  raidTraits,
  spaceUsed,
  starReward,
  starsFor,
  suggestArmy,
  VILLAGE_COUNT,
  villageGuardSpace,
  villageHeroLevel,
  villageLoot,
  villageSpec,
} from '../src/config/assault';
import { ALL_TROOP_DEFS, civTroops } from '../src/config/army';
import { BUILDINGS } from '../src/config/buildings';
import { CIV_ORDER } from '../src/config/civilizations';
import { MAP_TILES } from '../src/config/constants';
import { HEROES } from '../src/config/heroes';
import { SIEGE_TROOP_DEFS } from '../src/config/siegeTroops';
import { buildVillage, countedBuildings, DEPLOY_BAND } from '../src/systems/villageGen';

const all = Array.from({ length: VILLAGE_COUNT }, (_, i) => i + 1);

describe('25 làng địch', () => {
  it('mỗi làng nằm gọn trong bản đồ, không công trình nào chồng nhau, chừa dải thả quân', () => {
    for (const no of all) {
      const taken = new Set<number>();
      for (const b of buildVillage(villageSpec(no, 'longtoc')).buildings) {
        const { size } = BUILDINGS[b.type];
        for (let y = b.y; y < b.y + size; y++) {
          for (let x = b.x; x < b.x + size; x++) {
            expect(Math.min(x, y, MAP_TILES - 1 - x, MAP_TILES - 1 - y), `làng ${no} ${b.type}`).toBeGreaterThanOrEqual(DEPLOY_BAND);
            const k = y * MAP_TILES + x;
            expect(taken.has(k), `làng ${no} chồng ở ${x},${y}`).toBe(false);
            taken.add(k);
          }
        }
      }
    }
  });

  it('cùng một làng luôn dựng ra giống nhau và có đúng một Nhà chính', () => {
    for (const no of all) {
      const spec = villageSpec(no, 'tamquoc');
      const a = buildVillage(spec);
      expect(a).toEqual(buildVillage(spec));
      expect(a.buildings.filter((b) => b.type === 'townhall')).toHaveLength(1);
    }
  });

  it('làng về sau nhiều tháp canh hơn và không gặp phe của chính mình', () => {
    const towers = all.map((no) => buildVillage(villageSpec(no, 'longtoc')).buildings.filter((b) => buildingRole(b.type) === 'defense').length);
    expect(towers[24]).toBeGreaterThan(towers[12]);
    expect(towers[12]).toBeGreaterThan(towers[0]);
    expect(towers[0]).toBeGreaterThanOrEqual(1);
    for (const own of [null, ...CIV_ORDER]) {
      const civs = chapterCivs(own);
      expect(civs).toHaveLength(ASSAULT.chapters);
      expect(new Set(civs).size).toBe(ASSAULT.chapters);
      if (own) expect(civs).not.toContain(own);
    }
  });

  it('làng nào cũng có tướng lĩnh và quân riêng, làng sau đông quân hơn làng trước', () => {
    for (const own of [null, ...CIV_ORDER]) {
      const specs = all.map((no) => villageSpec(no, own));
      for (const s of specs) {
        expect(HEROES[s.hero.heroId], s.name).toBeDefined();
        expect(s.hero.level).toBe(villageHeroLevel(s.no));
        expect(spaceUsed(s.guard), s.name).toBeGreaterThan(villageGuardSpace(s.no) - 5);
        expect(spaceUsed(s.guard), s.name).toBeLessThanOrEqual(villageGuardSpace(s.no));
        for (const k of Object.keys(s.guard)) expect(canGuard(Number(k)), s.name).toBe(true);
      }
      // Năm làng của một chương: năm tướng khác nhau, không hai làng nào dàn quân giống nhau.
      for (let c = 0; c < ASSAULT.chapters; c++) {
        const five = specs.slice(c * 5, c * 5 + 5);
        expect(new Set(five.map((s) => s.hero.heroId)).size).toBe(5);
        expect(new Set(five.map((s) => JSON.stringify(s.mix))).size).toBe(5);
      }
      expect(spaceUsed(specs[24].guard)).toBeGreaterThan(spaceUsed(specs[12].guard));
    }
  });

  it('tường và bẫy không tính vào phần trăm phá hủy', () => {
    const plan = buildVillage(villageSpec(25, 'longtoc'));
    expect(countedBuildings(plan).some((b) => b.type === 'wall' || b.type === 'spiketrap')).toBe(false);
    expect(plan.buildings.some((b) => b.type === 'wall')).toBe(true);
  });
});

describe('luật tính sao và thưởng', () => {
  it('sao: nửa làng, Nhà chính, phá sạch', () => {
    expect(starsFor(49, false)).toBe(0);
    expect(starsFor(50, false)).toBe(1);
    expect(starsFor(20, true)).toBe(1);
    expect(starsFor(60, true)).toBe(2);
    expect(starsFor(100, true)).toBe(3);
  });

  it('làng sau cho nhiều hơn làng trước, sao cao thưởng nhiều hơn', () => {
    for (const no of all.slice(1)) {
      expect(villageLoot(no).gold).toBeGreaterThan(villageLoot(no - 1).gold);
      expect(starReward(no, 1).resources.gold!).toBeGreaterThan(starReward(no - 1, 1).resources.gold!);
      expect(starReward(no, 3).xp).toBeGreaterThan(starReward(no, 1).xp);
    }
  });

  it('làng đã cướp sạch vẫn còn lại một phần của cải', () => {
    expect(lootLeft(0)).toBe(1);
    expect(lootLeft(0.5)).toBe(0.5);
    expect(lootLeft(1)).toBe(ASSAULT.lootFloor);
    expect(lootLeft(9)).toBe(ASSAULT.lootFloor);
  });
});

describe('chỗ quân', () => {
  it('có sẵn một ít chỗ, thêm Doanh trại thì rộng hơn, có mức trần', () => {
    expect(armySpace([])).toBeGreaterThan(0);
    expect(armySpace([1])).toBeGreaterThan(armySpace([]));
    expect(armySpace([10, 10])).toBeGreaterThan(armySpace([10]));
    expect(armySpace([25, 25, 25, 25, 25])).toBe(ASSAULT.maxSpace);
  });

  it('mọi loại lính đều có cách đánh làng hợp lệ', () => {
    for (const d of ALL_TROOP_DEFS) {
      const t = raidTraits(d.kind);
      expect(t.space).toBeGreaterThan(0);
      expect(t.speed).toBeGreaterThan(0);
      expect(t.range).toBeGreaterThan(0);
    }
  });

  it('đội quân xếp sẵn vừa chỗ và chỉ gồm lính gọi được, với mọi phe', () => {
    for (const civ of CIV_ORDER) {
      for (const camp of [0, 1, 3, 6, 10, 15, 25]) {
        const allowed = [...SIEGE_TROOP_DEFS.filter((d) => d.unlock <= camp), ...civTroops(civ)].map((d) => d.kind);
        const space = armySpace(camp ? [camp, camp] : []);
        const army = suggestArmy(allowed, space);
        expect(spaceUsed(army)).toBeLessThanOrEqual(space);
        expect(spaceUsed(army)).toBeGreaterThanOrEqual(space - 2);
        expect(Object.keys(army).every((k) => allowed.includes(Number(k)))).toBe(true);
      }
    }
  });

  it('bỏ lính chưa mở, số âm và phần vượt chỗ', () => {
    const army = fitArmy({ 1: 3, 21: 2, 22: -4, 25: 9 }, [1, 21, 22], 12);
    expect(army[25]).toBeUndefined();
    expect(army[22]).toBeUndefined();
    expect(spaceUsed(army)).toBeLessThanOrEqual(12);
    expect(fitArmy({ 22: 100 }, [22], 20)).toEqual({ 22: 20 });
  });
});
