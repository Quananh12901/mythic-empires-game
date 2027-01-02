import { describe, expect, it } from 'vitest';
import { troopDef } from '../src/config/army';
import { ASSAULT, lootLeft, raidTraits, spaceUsed, starReward, VILLAGE_COUNT, villageLoot } from '../src/config/assault';
import { defenseReward } from '../src/config/defense';
import { SIEGE_TROOP_DEFS } from '../src/config/siegeTroops';
import { tideLoot, tideReward } from '../src/config/tide';
import type { BuildingInstance } from '../src/core/types';
import { HeroManager } from '../src/heroes/HeroManager';
import { AssaultManager } from '../src/systems/AssaultManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { RewardService } from '../src/systems/learning/RewardService';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { applyCiv, createDefaultSave, defaultArmy, sanitizeArmy, sanitizeAssault, sanitizeV2 } from '../src/systems/SaveManager';
import { TroopManager } from '../src/systems/TroopManager';

const barracks = (level: number, id = 'dt1', x = 2): BuildingInstance => ({ id, type: 'barracks', x, y: 2, level }) as BuildingInstance;

function setup(camps: number[] = []) {
  const data = applyCiv(createDefaultSave(0), 'longtoc');
  camps.forEach((lv, i) => data.buildings.push(barracks(lv, `dt${i}`, 2 + i * 5)));
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => 0);
  const troops = new TroopManager(data, resources, buildings);
  const heroes = new HeroManager(data, resources, buildings);
  const rewards = new RewardService(data, resources, new PlayerManager(data), heroes);
  return { data, resources, troops, heroes, assault: new AssaultManager(data, resources, buildings, heroes, rewards) };
}

describe('bản lưu Đánh làng', () => {
  it('bản lưu cũ chưa có mục này vẫn mở được', () => {
    const old = JSON.parse(JSON.stringify(createDefaultSave(0)));
    delete old.army.assault;
    delete old.army.levels.khonglo;
    const s = sanitizeV2(old)!;
    expect(s.army.assault).toEqual({ stars: {}, taken: {}, army: {} });
    expect(s.army.levels.khonglo).toBe(1);
  });

  it('bỏ làng không có, kẹp số sao và phần của cải, bỏ loại lính lạ', () => {
    expect(
      sanitizeAssault({
        stars: { 1: 9, 2: 2.7, 3: -4, 4: 'x', 26: 3, constructor: 2 },
        taken: { 1: 4, 2: 0.35, 3: -1, 4: Number.NaN },
        army: { khonglo: 3.9, daotac: 9999, phathanh: -2, robot: 5 },
      }),
    ).toEqual({ stars: { 1: 3, 2: 2 }, taken: { 1: 1, 2: 0.35 }, army: { khonglo: 3, daotac: ASSAULT.maxSpace } });
    for (const bad of [null, 7, 'x', [], { stars: 3, taken: null, army: 'x' }]) expect(sanitizeAssault(bad)).toEqual({ stars: {}, taken: {}, army: {} });
  });

  it('đi qua sanitizeArmy không mất gì', () => {
    const army = defaultArmy();
    army.assault = { stars: { 1: 3, 2: 1 }, taken: { 1: 0.8 }, army: { khonglo: 2 } };
    expect(sanitizeArmy(JSON.parse(JSON.stringify(army))).assault).toEqual(army.assault);
  });
});

describe('tiến độ Giữ làng', () => {
  it('đi riêng với Thủ thành: người đã qua nhiều màn ở lối chơi cũ vẫn bắt đầu từ màn 1', () => {
    const { data, assault, troops } = setup();
    data.army.bestStage = 14;
    expect([assault.bestHold, assault.maxHold]).toEqual([0, 1]);
    assault.held(1);
    expect([assault.bestHold, assault.maxHold, troops.bestStage]).toEqual([1, 2, 14]);
  });

  it('thưởng màn chỉ nhận một lần, giữ lại thì có kinh nghiệm tướng', () => {
    const { assault, resources, heroes } = setup();
    const gold = () => resources.all.gold;
    const xp = () => heroes.owned().reduce((s, id) => s + heroes.get(id)!.xp, 0);
    const [g0, x0] = [gold(), xp()];
    const pay = assault.held(1);
    expect(pay).toMatchObject({ first: true, ...defenseReward(1) });
    expect(gold() - g0).toBe(defenseReward(1).resources.gold);
    expect(xp()).toBeGreaterThan(x0);
    const [g1, x1] = [gold(), xp()];
    const again = assault.held(1);
    expect(again).toMatchObject({ first: false, resources: {}, xp: 0 });
    expect(gold()).toBe(g1);
    expect(xp()).toBeGreaterThan(x1);
  });

  it('không nhảy cóc qua màn chưa mở', () => {
    const { assault } = setup();
    expect(assault.held(9).first).toBe(false);
    expect(assault.bestHold).toBe(0);
  });

  it('bản lưu: giữ số màn, bỏ số hỏng', () => {
    expect(sanitizeAssault({ hold: 7.9 }).hold).toBe(7);
    for (const hold of [0, -3, '5', Number.NaN, Infinity, null, {}]) expect(sanitizeAssault({ hold })).toEqual({ stars: {}, taken: {}, army: {} });
  });

  it('bố trí tự xếp đi qua bản lưu còn nguyên, gỡ đi thì về cách xếp sẵn', () => {
    const { assault, data } = setup([6]);
    expect(assault.customGuard).toBe(false);
    const preset = assault.guard();
    const moved = { heroes: preset.heroes.map((p) => ({ ...p, x: 8, y: 30 })), troops: preset.troops.slice(0, 2) };
    assault.setGuard(moved);
    expect(assault.customGuard).toBe(true);
    const saved = sanitizeArmy(JSON.parse(JSON.stringify(data.army))).assault!;
    expect(saved.guard).toEqual(data.army.assault!.guard);
    expect(assault.guard()).toEqual(moved);
    assault.setGuard(null);
    expect([assault.customGuard, assault.guard()]).toEqual([false, preset]);
  });
});

describe('kỷ lục và thưởng Thú triều', () => {
  const totals = (from: number, to: number) => {
    const sum = { gold: 0, wood: 0, stone: 0, knowledge: 0, xp: 0, heroXp: 0 };
    for (let n = from; n <= to; n++) {
      const w = tideReward(n);
      for (const t of ['gold', 'wood', 'stone', 'knowledge'] as const) sum[t] += w.resources[t] ?? 0;
      sum.xp += w.xp;
      sum.heroXp += w.heroXp;
    }
    return sum;
  };

  it('kỷ lục Tử thủ cũ vẫn nằm trong bản lưu nhưng không tính sang Thú triều', () => {
    const { data, assault } = setup();
    data.army.bestEndlessWave = 17;
    expect(assault.bestTide).toBe(0);
    assault.endTide(3);
    expect([assault.bestTide, data.army.bestEndlessWave]).toEqual([3, 17]);
  });

  it('lần đầu quét sạch đợt nào thì nhận thưởng đợt đó, của nhặt được thì trận nào cũng có', () => {
    const { assault, resources, data } = setup();
    resources.add({ gold: -resources.all.gold, wood: -resources.all.wood, stone: -resources.all.stone, knowledge: -resources.all.knowledge });
    const first = assault.endTide(6);
    const loot = tideLoot(6);
    const bonus = totals(1, 6);
    expect(first).toEqual({
      fresh: 6,
      resources: { gold: loot.gold + bonus.gold, wood: loot.wood + bonus.wood, stone: loot.stone + bonus.stone, knowledge: bonus.knowledge },
      xp: bonus.xp,
      heroXp: loot.heroXp + bonus.heroXp,
    });
    expect({ ...resources.all }).toMatchObject(first.resources);
    // Trận sau kém hơn: chỉ có của nhặt được, kỷ lục giữ nguyên.
    const { heroXp, ...plain } = tideLoot(4);
    expect(assault.endTide(4)).toEqual({ fresh: 0, resources: plain, xp: 0, heroXp });
    expect(assault.bestTide).toBe(6);
    // Phá kỷ lục thì chỉ cộng thêm các đợt mới, kể cả khi nhật ký thưởng đã bị đẩy hết mã cũ ra.
    data.rewardLog.length = 0;
    const next = assault.endTide(8);
    expect(next.fresh).toBe(2);
    expect(next.resources.gold).toBe(tideLoot(8).gold + totals(7, 8).gold);
    expect(assault.bestTide).toBe(8);
  });

  it('bắt đầu từ chặng sau thì của nhặt được chỉ tính các đợt đã đánh', () => {
    const { assault } = setup();
    assault.endTide(22);
    const { heroXp, ...plain } = tideLoot(4);
    expect(assault.endTide(19, 16)).toEqual({ fresh: 0, resources: plain, xp: 0, heroXp });
    // Thua ngay ở đợt mở đầu thì không có gì, kể cả khi các đợt trước coi như đã sạch.
    expect(assault.endTide(15, 16)).toMatchObject({ fresh: 0, xp: 0, heroXp: 0, resources: { gold: 0 } });
    const next = assault.endTide(23, 16);
    expect([next.fresh, next.resources.gold]).toEqual([1, tideLoot(8).gold + totals(23, 23).gold]);
    expect(assault.bestTide).toBe(23);
  });

  it('chưa quét sạch đợt nào thì không có gì', () => {
    const { assault, resources, heroes } = setup();
    const before = [JSON.stringify(resources.all), heroes.owned().map((id) => heroes.get(id)!.xp)];
    expect(assault.endTide(0)).toMatchObject({ fresh: 0, xp: 0, heroXp: 0 });
    expect([JSON.stringify(resources.all), heroes.owned().map((id) => heroes.get(id)!.xp)]).toEqual(before);
    expect(assault.bestTide).toBe(0);
  });

  it('bản lưu: giữ số đợt, bỏ số hỏng', () => {
    const { data, assault } = setup();
    assault.endTide(11);
    expect(sanitizeArmy(JSON.parse(JSON.stringify(data.army))).assault!.tide).toBe(11);
    expect(sanitizeAssault({ tide: 7.9 }).tide).toBe(7);
    for (const tide of [0, -3, '5', Number.NaN, Infinity, null, {}]) expect(sanitizeAssault({ tide })).toEqual({ stars: {}, taken: {}, army: {} });
  });
});

describe('quân công thành', () => {
  it('mở theo cấp Doanh trại cao nhất, chưa mở thì không nâng cấp được', () => {
    const none = setup();
    expect(SIEGE_TROOP_DEFS.some((d) => none.troops.unlocked(d.kind))).toBe(false);
    expect(none.troops.check(21)).toMatchObject({ ok: false, locked: true });
    expect(none.troops.unlocked(4)).toBe(true);
    const { troops, resources } = setup([1, 6]);
    expect(SIEGE_TROOP_DEFS.filter((d) => troops.unlocked(d.kind)).map((d) => d.id)).toEqual(['phathanh', 'khonglo', 'daotac', 'khicau']);
    resources.add({ gold: 1e6, wood: 1e6, stone: 1e6, knowledge: 1e4 });
    expect(troops.check(21).ok).toBe(true);
    expect(troops.check(25)).toMatchObject({ ok: false, locked: true });
  });
});

describe('AssaultManager', () => {
  it('làng sau mở khi làng trước có ít nhất một sao', () => {
    const { data, assault } = setup();
    expect(assault.maxPlayable).toBe(1);
    data.army.assault!.stars = { 1: 1, 2: 3, 4: 3 };
    expect(assault.maxPlayable).toBe(3);
    data.army.assault!.stars = Object.fromEntries(Array.from({ length: VILLAGE_COUNT }, (_, i) => [i + 1, 1]));
    expect(assault.maxPlayable).toBe(VILLAGE_COUNT);
    expect(assault.totalStars).toBe(VILLAGE_COUNT);
  });

  it('thêm Doanh trại thì thêm chỗ quân, đội xếp sẵn dùng hết chỗ và chỉ gồm lính gọi được', () => {
    const a = setup();
    const b = setup([5, 5]);
    expect(b.assault.space).toBeGreaterThan(a.assault.space);
    for (const { assault } of [a, b]) {
      const army = assault.army();
      const used = spaceUsed(army);
      expect(used).toBeLessThanOrEqual(assault.space);
      expect(used).toBeGreaterThanOrEqual(assault.space - 1);
      for (const k of Object.keys(army)) expect(assault.roster).toContain(Number(k));
    }
  });

  it('lính của tướng trong đội hình cũng mang theo được', () => {
    const { heroes, assault } = setup();
    const before = assault.roster.length;
    heroes.devGrant('lubu');
    heroes.setTeamSlot(0, 'lubu');
    expect(assault.roster.length).toBe(before + 4);
  });

  it('nhớ đội quân tự xếp, bỏ phần vượt chỗ và loại đã khoá', () => {
    const { data, assault } = setup([3]);
    assault.setArmy({ 21: 1, 22: 3 });
    expect(assault.custom).toBe(true);
    expect(assault.army()).toEqual({ 21: 1, 22: 3 });
    assault.setArmy({ 22: 500 });
    expect(spaceUsed(assault.army())).toBe(assault.space);
    assault.setArmy({ 25: 1, 22: 2 });
    expect(assault.army()).toEqual({ 22: 2 });
    assault.setArmy(null);
    expect(assault.custom).toBe(false);
    expect(data.army.assault!.army).toEqual({});
  });

  it('thưởng mỗi sao đúng một lần, đánh lại chỉ được thưởng sao mới', () => {
    const { assault, resources, data } = setup();
    const gold0 = resources.all.gold;
    const loot = { gold: 100, wood: 50, stone: 40 };
    const first = assault.finish(1, { stars: 1, loot, lootShare: 0.5 });
    expect(first.newStars).toEqual([1]);
    expect(resources.all.gold - gold0).toBe(100 + (starReward(1, 1).resources.gold ?? 0));
    const again = assault.finish(1, { stars: 3, loot, lootShare: 0 });
    expect(again.newStars).toEqual([2, 3]);
    const third = assault.finish(1, { stars: 3, loot, lootShare: 0 });
    expect(third.newStars).toEqual([]);
    expect(third.xp).toBe(0);
    // Đánh kém hơn lần trước không làm mất sao.
    assault.finish(1, { stars: 0, loot, lootShare: 0 });
    expect(data.army.assault!.stars[1]).toBe(3);
  });

  it('trận thua vẫn mang của cải về, làng bị cướp vơi dần nhưng luôn còn một phần', () => {
    const { assault, resources } = setup();
    const full = villageLoot(1);
    expect(assault.loot(1)).toEqual(full);
    const wood0 = resources.all.wood;
    const r = assault.finish(1, { stars: 0, loot: { gold: 10, wood: 20, stone: 5 }, lootShare: 0.4 });
    expect(r.newStars).toEqual([]);
    expect(resources.all.wood - wood0).toBe(20);
    expect(assault.left(1)).toBeCloseTo(0.6);
    for (let i = 0; i < 12; i++) assault.finish(1, { stars: 0, loot: { gold: 0, wood: 0, stone: 0 }, lootShare: 1 });
    expect(assault.left(1)).toBe(lootLeft(1));
    expect(assault.loot(1).gold).toBe(Math.round(full.gold * ASSAULT.lootFloor));
  });

  it('mỗi loại quân công thành có chỗ quân riêng và tên riêng', () => {
    expect(new Set(SIEGE_TROOP_DEFS.map((d) => troopDef(d.kind).name)).size).toBe(6);
    expect(raidTraits(25).space).toBeGreaterThan(raidTraits(20).space);
  });
});
