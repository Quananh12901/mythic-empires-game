import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { toField, toTile } from '../src/battle/assault/grid';
import { pvpSide } from '../src/battle/assault/setup';
import type { AssaultConfig } from '../src/battle/assault/types';
import { damageUnit } from '../src/battle/defense/combat';
import { ALL_TROOP_IDS, troopStats } from '../src/config/army';
import { spaceUsed } from '../src/config/assault';
import { BUILDINGS } from '../src/config/buildings';
import { MAP_TILES } from '../src/config/constants';
import type { HeroId } from '../src/config/heroes';
import type { ShikigamiId } from '../src/config/megumi';
import { gainFor, lootOf, lootTaken, PVP, pvpReward, ratingStakes, starShare } from '../src/config/pvp';
import { blockedTiles, guardArmy, isOpen } from '../src/systems/garrison';
import { trimRewardLog } from '../src/systems/learning/RewardService';
import { guardOf, guardSpace, hallLevel } from '../src/systems/ownVillage';
import { pvpSource } from '../src/systems/pvpVillage';
import type { PlacedBuilding } from '../src/systems/villageGen';

const NOW = 1_800_000_000_000;
const HALL: PlacedBuilding = { type: 'townhall', x: 19, y: 19, level: 9 };
const save = {
  civ: 'tamquoc',
  heroes: { roster: { lubu: { level: 40, xp: 0 }, chucuoi: { level: 999 }, la: { level: 5 } }, team: ['chucuoi', 'la', 'lubu', 'lubu'] },
  army: { levels: { [ALL_TROOP_IDS[0]]: 7, [ALL_TROOP_IDS[1]]: 99 } },
  buildings: [
    HALL,
    { type: 'herohall', x: 26, y: 19, level: 11 },
    { type: 'barracks', x: 12, y: 19, level: 6 },
    { type: 'forge', x: 19, y: 12, level: 6 },
    { type: 'wall', x: 16, y: 16, level: 3 },
    { type: 'cannon', x: 15, y: 26, level: 3, task: { kind: 'upgrade', start: 0, end: NOW - 1 } },
    { type: 'archertower', x: 26, y: 26, level: 0, task: { kind: 'build', start: 0, end: NOW + 5000 } },
    { type: 'nhala', x: 1, y: 1, level: 3 },
    { type: 'house', x: 999, y: -4, level: 500 },
  ],
  resources: { gold: 11_000, wood: 900, stone: 1_000_000, knowledge: 9999 },
};

describe('Luật đấu người chơi', () => {
  it('cướp 10% phần vượt mức an toàn, có trần, không lấy Tri thức', () => {
    expect(lootOf(save.resources)).toEqual({ gold: 1000, stone: PVP.lootCap });
  });

  it('phần cướp được không vượt số có thể mất, số báo sai thì bỏ qua', () => {
    expect(lootTaken({ gold: 1000, stone: 300 }, { gold: 400.9, stone: 9999, wood: 50 })).toEqual({ gold: 400, stone: 300 });
    expect(lootTaken({ gold: 1000 }, { gold: -5 })).toEqual({});
    expect(lootTaken({ gold: 1000 }, { gold: 'x' as unknown as number })).toEqual({});
  });

  it('thắng người mạnh hơn được nhiều điểm hơn, không trừ quá số điểm đang có', () => {
    expect(ratingStakes(1000, 1300).gain).toBeGreaterThan(ratingStakes(1000, 1000).gain);
    expect(ratingStakes(1000, 1000, true).gain).toBe(ratingStakes(1000, 1000).gain / 2);
    expect(ratingStakes(2, 1000).loss).toBeLessThanOrEqual(2);
  });

  it('càng nhiều sao càng được nhiều điểm và thưởng, ba sao được trọn phần', () => {
    expect([1, 2, 3].map((s) => gainFor(20, s))).toEqual([12, 16, 20]);
    expect(starShare(0)).toBe(0);
    const gold = [1, 2, 3].map((s) => pvpReward(40, s).resources.gold!);
    expect(gold).toEqual([...gold].sort((a, b) => a - b));
    expect(gold[2]).toBeGreaterThan(gold[0]);
  });

  it('nhật ký thưởng chỉ giữ 60 bản ghi đấu người chơi và không đẩy mất loại khác', () => {
    const rec = (id: string) => ({ id, source: 'x', at: 0, resources: {} });
    const out = trimRewardLog([rec('daily:1'), ...Array.from({ length: 90 }, (_, i) => rec(`pvp:${i}`)), rec('tower:floor:1')]);
    expect(out.filter((r) => r.id.startsWith('pvp:'))).toHaveLength(60);
    expect(out.some((r) => r.id === 'daily:1') && out.some((r) => r.id === 'pvp:89')).toBe(true);
  });
});

describe('Đọc làng của người khác từ bản lưu', () => {
  const { village, ...src } = pvpSource(save, NOW)!;

  it('kẹp cấp quá lớn, bỏ tướng và công trình lạ', () => {
    expect(village.team).toEqual(['chucuoi', 'lubu']);
    expect(village.levels).toEqual({ chucuoi: 100, lubu: 40 });
    expect(src).toMatchObject({ hall: 9, heroLevel: 100, resources: { gold: 11_000 } });
    expect(village.troopLevels.slice(0, 3)).toEqual([7, 30, 1]);
    expect(village.troopPower).toBe(23);
    const house = village.buildings.find((b) => b.type === 'house')!;
    expect(house).toEqual({ type: 'house', x: MAP_TILES - BUILDINGS.house.size, y: 4, level: BUILDINGS.house.maxLevel });
    expect(village.buildings.some((b) => (b.type as string) === 'nhala')).toBe(false);
  });

  it('công trình hết giờ xây thì tính là xong, đang xây dở thì chưa có mặt', () => {
    expect(village.buildings.find((b) => b.type === 'cannon')!.level).toBe(4);
    expect(village.buildings.some((b) => b.type === 'archertower')).toBe(false);
  });

  it('chưa có Nhà chính hoặc chưa có tướng thì chưa có làng để đánh', () => {
    expect(pvpSource(null, NOW)).toBeNull();
    expect(pvpSource({ ...save, buildings: [] }, NOW)).toBeNull();
    expect(pvpSource({ ...save, heroes: { roster: {} } }, NOW)).toBeNull();
  });

  it('ít ô đội hình thì chỉ những tướng đầu giữ làng', () => {
    const one = pvpSource({ ...save, buildings: [HALL] }, NOW)!;
    expect(one.village.team).toEqual(['chucuoi']);
  });

  it('mang theo thức thần đã thu phục, chỉ khi có Megumi trong đội', () => {
    const of = (team: string[]) => pvpSource({ ...save, heroes: { roster: { megumi: { level: 50 }, lubu: { level: 9 } }, team, shikigami: { nue: true, la: true } } }, NOW)!.village.shikigami;
    expect(of(['megumi'])).toEqual(['divineDogs', 'nue']);
    expect(of(['lubu'])).toBeUndefined();
  });

  it('giữ cách xếp quân chủ làng đã lưu, dời ai đứng nhầm vào nhà ra chỗ trống', () => {
    const id = ALL_TROOP_IDS[8];
    const guard = { heroes: [{ id: 'lubu', x: 30, y: 21 }], troops: [{ id, x: 20, y: 20 }, { id, x: 30.5, y: 24 }, { id: 'la', x: 1, y: 1 }] };
    const v = pvpSource({ ...save, army: { ...save.army, assault: { guard } } }, NOW)!.village;
    const layout = guardOf(v);
    expect(layout.troops.map((p) => p.kind)).toEqual([8, 8]);
    const open = blockedTiles(v.buildings);
    for (const p of [...layout.heroes, ...layout.troops]) expect(isOpen(open, p.x, p.y)).toBe(true);
    expect(layout.heroes.map((p) => p.heroId).sort()).toEqual(['chucuoi', 'lubu']);
    expect(layout.heroes.find((p) => p.heroId === 'lubu')).toMatchObject({ x: 38, y: 29 });
  });
});

describe('Dựng làng đối thủ thành trận', () => {
  const { village } = pvpSource(save, NOW)!;

  it('quân và tướng giữ làng đúng cấp của chủ làng, đứng đúng chỗ đã xếp', () => {
    const side = pvpSide({ foe: village, name: 'Bình' });
    const layout = guardOf(village);
    expect(spaceUsed(guardArmy(layout))).toBeLessThanOrEqual(guardSpace(village.buildings));
    const sim = battle(side);
    const troops = sim.defenders().filter((u) => u.kind >= 0);
    expect(troops).toHaveLength(layout.troops.length);
    for (const u of troops) expect(u.maxHp).toBe(Math.round(troopStats(u.kind, village.troopLevels[u.kind], village.troopPower).hp));
    expect(sim.guardHeroes().map((g) => [g.heroId, g.level])).toEqual(layout.heroes.map((p) => [p.heroId, village.levels[p.heroId]]));
    const at = toTile(sim.guardHeroes()[0].x, sim.guardHeroes()[0].y);
    expect(Math.hypot(at.x - layout.heroes[0].x, at.y - layout.heroes[0].y)).toBeLessThan(1);
  });

  it('làng của máy giống nhau theo mã, ở cấp nào cũng có Nhà chính, đủ quân và không chồng lên nhau', () => {
    expect(pvpSide({ foe: { level: 50, seed: 7 }, name: 'x' })).toEqual(pvpSide({ foe: { level: 50, seed: 7 }, name: 'y' }));
    for (const level of [1, 14, 39, 77, 100]) {
      for (let seed = 0; seed < 25; seed++) {
        const { plan, garrison, keepers } = pvpSide({ foe: { level, seed: seed * 7 }, name: 'x' });
        const tag = `cấp ${level} mã ${seed * 7}`;
        expect(hallLevel(plan.buildings), tag).toBeGreaterThan(0);
        expect(garrison.posts.length, tag).toBeGreaterThan(0);
        expect(keepers.map((k) => k.level), tag).toEqual([level]);
        expect(keepers[0].heroId, tag).not.toBe('kael');
        const tiles = plan.buildings.flatMap((b) => {
          const { size } = BUILDINGS[b.type];
          return Array.from({ length: size * size }, (_, i) => (b.y + Math.floor(i / size)) * 100 + b.x + (i % size));
        });
        expect(new Set(tiles).size, tag).toBe(tiles.length);
      }
    }
  });
});

/** Trận đánh vào một bên giữ làng cho trước. */
function battle(side: Pick<AssaultConfig, 'plan' | 'garrison'> & Partial<AssaultConfig>, more: Partial<AssaultConfig> = {}): AssaultSim {
  return new AssaultSim({ army: { 1: 200 }, troopLevels: Array(30).fill(20), squad: [{ heroId: 'lubu', level: 100 }], loot: { gold: 0, wood: 0, stone: 0 }, seed: 9, ...side, ...more });
}

describe('Tướng giữ làng của người chơi dùng bộ chiêu thật', () => {
  const HOME = { x: 30, y: 21 };
  const solo = (heroId: HeroId, full = true, more: Partial<AssaultConfig> = {}) =>
    battle(
      {
        plan: { civ: null, name: 'Làng thử', level: 25, buildings: [{ ...HALL, level: 25 }, { type: 'house', x: 6, y: 6, level: 25 }] },
        garrison: { level: 1, posts: [] },
        keepers: [{ heroId, level: 100, ...HOME }],
        keeperFullKit: full,
      },
      more,
    );
  /** Cho lính ta bền bỉ vây quanh tướng giữ làng rồi chạy trận, gọi `look` sau mỗi bước. */
  const run = (sim: AssaultSim, look: () => void, ms = 25_000) => {
    const g = sim.units.find((u) => u.guard)!;
    const far = toField(4, 42);
    for (let t = 0; t < ms && !sim.ended; t += 50) {
      if (t % 5000 === 0) {
        for (let i = 0; i < 4; i++) sim.deploy(1, far.x, far.y);
        const p = toField(HOME.x + 1.5, HOME.y + 1.5);
        for (const u of sim.troops()) Object.assign(u, { x: p.x, y: p.y, hp: 1e6, maxHp: 1e6, atk: 5 });
      }
      sim.run(50);
      look();
    }
    return g;
  };

  it('Kael đánh đủ Long Huyết thì hóa rồng và là rồng tới khi gục', () => {
    const sim = solo('kael');
    const seen: string[] = [];
    const g = run(sim, () => sim.consumeGuardEvents().forEach((e) => e.type === 'assist' && seen.push(e.skillId!)), 45_000);
    for (const k of ['baoquyen', 'longhoa', 'cuonglong']) expect(seen).toContain(k);
    const on = seen.indexOf('longhoa');
    // Sau tiếng gầm chỉ còn chiêu của rồng.
    for (const k of ['cuonglong', 'longthan']) if (seen.includes(k)) expect(seen.indexOf(k)).toBeGreaterThan(on);
    expect(seen.slice(on + 1).every((k) => k === 'cuonglong' || k === 'longthan')).toBe(true);
    expect(sim.guardHeroes()[0].dragon).toBe(true);
    // Giữa lúc hóa rồng và lúc truy kích thì không ai chạm được Kael, nên đợi hết đoạn đó.
    g.guard!.solo!.safeUntil = 0;
    damageUnit(sim, g, 1e9);
    expect(g.alive).toBe(false);
    expect(g.guard!.dragon).toBe(false);
  });

  it('làng của máy thì tướng giữ bộ chiêu gọn: Kael không hóa rồng, trăng không mở', () => {
    const kael = solo('kael', false);
    run(kael, () => {}, 12_000);
    expect(kael.guardHeroes()[0].dragon).toBe(false);
    const moon = solo('chucuoi', false);
    let lit = false;
    run(moon, () => (lit ||= moon.isFoeMoonActive()));
    expect(lit).toBe(false);
  });

  it('Megumi gọi đúng thức thần đã thu phục, thức thần đánh quân công, Megumi gục thì về bóng', () => {
    const sim = solo('megumi', true, { keeperShiki: ['divineDogs', 'nue'] });
    const ids = new Set<string>();
    let hits = 0;
    const g = run(sim, () => {
      for (const u of sim.shikiUnits('enemy')) ids.add(u.shiki!.id);
      for (const e of sim.consumeEvents()) {
        if (e.type !== 'hit' || !sim.unit(e.attacker)?.shiki) continue;
        hits++;
        expect(sim.unit(e.target)?.side ?? 'ally').toBe('ally');
      }
    });
    expect([...ids].sort()).toEqual(['divineDogs', 'nue']);
    expect(hits).toBeGreaterThan(0);
    expect(sim.shikiUnits()).toHaveLength(0);
    damageUnit(sim, g, 1e9);
    expect(sim.shikiUnits('enemy')).toHaveLength(0);
  });

  it('thức thần giữ làng không đuổi theo quân ở tận mép sân, và không đứng trong nhà', () => {
    const sim = solo('megumi', true, { keeperShiki: ['divineDogs', 'maxElephant'] });
    run(sim, () => {}, 8000);
    expect(sim.shikiUnits('enemy').length).toBeGreaterThan(0);
    const far = toField(2, 40);
    for (const u of sim.troops()) Object.assign(u, { x: far.x, y: far.y, atk: 0, speed: 0 });
    for (let t = 0; t < 15_000; t += 250) {
      sim.run(250);
      for (const u of sim.troops()) Object.assign(u, { x: far.x, y: far.y });
      for (const u of sim.shikiUnits('enemy')) {
        const p = toTile(u.x, u.y);
        expect(sim.grid.solidAt(p.x, p.y), `${u.name} ở ${p.x.toFixed(1)},${p.y.toFixed(1)}`).toBe(false);
        if (t > 8000) expect(Math.hypot(p.x - HOME.x, p.y - HOME.y), u.name).toBeLessThan(14);
      }
    }
  });

  it('cả sáu thức thần và Mahoraga chạy được khi hai bên cùng có Megumi', () => {
    const all: ShikigamiId[] = ['divineDogs', 'toad', 'nue', 'maxElephant', 'roundDeer', 'mahoraga'];
    const sim = solo('megumi', true, { keeperShiki: all, squad: [{ heroId: 'megumi', level: 100 }], shikigami: Object.fromEntries(all.map((id) => [id, true])), autoSkill: true });
    const drop = toField(4, 40);
    expect(sim.deployHero('megumi', drop.x, drop.y)).toBe(true);
    const near = toField(HOME.x + 2, HOME.y + 3);
    Object.assign(sim.commander!, { x: near.x, y: near.y, hp: 1e7, maxHp: 1e7 });
    const foe = new Set<string>();
    const mine = new Set<string>();
    run(
      sim,
      () => {
        for (const u of sim.shikiUnits('enemy')) foe.add(u.shiki!.id);
        for (const u of sim.shikiUnits()) mine.add(u.shiki!.id);
      },
      70_000,
    );
    expect(foe).toContain('mahoraga');
    expect(mine.size).toBeGreaterThan(0);
    for (const u of sim.units) expect(Number.isFinite(u.hp) && Number.isFinite(u.x) && Number.isFinite(u.y)).toBe(true);
  });

  it('Chú Cuội mở Lãnh Địa Mặt Trăng: bên thủ hồi máu, bên công chậm lại', () => {
    const sim = solo('chucuoi');
    let moon = false;
    let fx = false;
    run(sim, () => {
      moon ||= sim.isFoeMoonActive();
      for (const e of sim.consumeEvents()) if (e.type === 'heroFx' && e.fx === 'moonDomain') fx = true;
    });
    expect(moon && fx).toBe(true);
    expect(sim.isMoonDomainActive()).toBe(false);
  });
});
