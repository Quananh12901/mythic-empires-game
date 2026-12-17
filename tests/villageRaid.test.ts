import { describe, expect, it } from 'vitest';
import { VillageRaidSim, type RaidBuildingInput } from '../src/battle/VillageRaidSim';
import { enemyBuffFor } from '../src/config/enemyBuff';
import type { HeroId } from '../src/config/heroes';
import {
  heroPowerAt,
  nextRaidRewardSlot,
  RAID_DAILY_REWARDS,
  raidEnemyScale,
  raidEnemyStats,
  raidRewardId,
  raidStage,
  raidWaveEnemies,
} from '../src/config/villageRaid';
import { createDefaultSave } from '../src/systems/SaveManager';

const layout = (level = 1): RaidBuildingInput[] =>
  createDefaultSave(0).buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, level }));

describe('Tập kích làng', () => {
  it('quái nhận mức tăng sức chung theo cấp (enemyBuffFor), tướng không được tăng sức riêng', () => {
    for (const lv of [1, 30, 61, 100]) {
      const s = raidEnemyStats('grunt', lv, 1, 3);
      const raw = 380 * heroPowerAt(lv) * raidEnemyScale(3);
      expect(s.hp / raw).toBeCloseTo(enemyBuffFor(lv).hpMult, 2);
    }
  });

  it('đội ít tướng gặp ít quái hơn và bậc trận thấp hơn', () => {
    expect(raidWaveEnemies(5, 3, 1).length).toBeLessThan(raidWaveEnemies(5, 3, 5).length);
    expect(raidStage(100, 25, 1)).toBeLessThan(raidStage(100, 25, 5));
    expect(raidStage(100, 2, 5)).toBe(3);
  });

  it.each([
    [['kael'], 1, 1],
    [['kael', 'wukong'], 20, 3],
    [['kael', 'wukong', 'lubu'], 50, 8],
    [['kael', 'wukong', 'lubu', 'vanlong', 'diepham'], 100, 20],
  ] as [HeroId[], number, number][])('đội %j cấp %i, nhà chính cấp %i tự đánh giữ được làng', (team, lv, th) => {
    for (const seed of [1, 2, 3]) {
      const sim = new VillageRaidSim({
        buildings: layout(1).map((b) => ({ ...b, level: b.type === 'townhall' ? th : Math.min(th, 25) })),
        heroes: team.map((heroId) => ({ heroId, level: lv })),
        seed,
      });
      const r = sim.run();
      expect(r.victory).toBe(true);
      expect(r.wavesCleared).toBe(3);
      expect(r.kills).toBeGreaterThan(10);
    }
  });

  it('không có tướng thì làng thất thủ', () => {
    const r = new VillageRaidSim({ buildings: layout(1), heroes: [], seed: 4 }).run();
    expect(r.victory).toBe(false);
  });

  it('tường chắn đường: quái phải phá tường trước khi đánh tới Nhà chính', () => {
    const th: RaidBuildingInput = { id: 'th', type: 'townhall', x: 19, y: 19, level: 1 };
    const walls: RaidBuildingInput[] = [];
    for (let i = 17; i <= 26; i++)
      for (let j = 17; j <= 26; j++) {
        if (i === 17 || i === 26 || j === 17 || j === 26) walls.push({ id: `w${i}_${j}`, type: 'wall', x: i, y: j, level: 5 });
      }
    const firstThHit = (buildings: RaidBuildingInput[]) => {
      const sim = new VillageRaidSim({ buildings, heroes: [], seed: 7 });
      let wallHit = false;
      while (!sim.ended && sim.time < 300_000) {
        sim.advance(250);
        for (const e of sim.consumeEvents()) {
          if (e.kind === 'buildingHit' && e.id.startsWith('w')) wallHit = true;
          if (e.kind === 'buildingHit' && e.id === 'th') return { t: sim.time, wallHit };
        }
      }
      return { t: Infinity, wallHit };
    };
    const open = firstThHit([th]);
    const walled = firstThHit([th, ...walls]);
    expect(walled.wallHit).toBe(true);
    expect(walled.t).toBeGreaterThan(open.t + 3000);
  });

  it('chiêu mở theo cấp tướng; bấm chiêu chưa mở hoặc khi không có quái thì không ra', () => {
    const low = new VillageRaidSim({ buildings: layout(), heroes: [{ heroId: 'kael', level: 1 }] });
    expect(low.skillViews(0).every((s) => !s.unlocked)).toBe(true);
    expect(low.castSkill(0, 1)).toBe('locked');
    const high = new VillageRaidSim({ buildings: layout(), heroes: [{ heroId: 'kael', level: 100 }] });
    expect(high.skillViews(0).every((s) => s.unlocked)).toBe(true);
    expect(high.castSkill(0, 3)).toBe('noTarget');
  });

  it('bấm chiêu: tướng chạy tới quái gần nhất rồi ra đòn, chiêu vào thời gian hồi', () => {
    const sim = new VillageRaidSim({ buildings: layout(), heroes: [{ heroId: 'kael', level: 30 }], autoSkill: false, seed: 3 });
    while (sim.aliveEnemies() === 0) sim.advance(100);
    sim.advance(1500);
    expect(sim.castSkill(0, 1)).toBe('ok');
    let impact = false;
    for (let i = 0; i < 200 && !impact; i++) {
      sim.advance(100);
      impact = sim.consumeEvents().some((e) => e.kind === 'skillImpact' && e.slot === 1);
    }
    expect(impact).toBe(true);
    expect(sim.skillViews(0).find((s) => s.slot === 1)!.readyInMs).toBeGreaterThan(0);
    expect(sim.castSkill(0, 1)).toBe('cooldown');
  });

  it('lệnh di chuyển: tướng đi tới chỗ chỉ định và gác ở đó', () => {
    const sim = new VillageRaidSim({ buildings: layout(), heroes: [{ heroId: 'kael', level: 10 }] });
    expect(sim.moveHero(0, 8.5, 8.5)).toBe(true);
    for (let i = 0; i < 70; i++) sim.advance(250);
    const h = sim.heroViews()[0];
    expect(Math.hypot(h.x - 8.5, h.y - 8.5)).toBeLessThan(0.5);
    expect(sim.isGuarding(0)).toBe(true);
  });

  it('thưởng tối đa 3 trận mỗi ngày', () => {
    const claimed = new Set<string>();
    const day = '2026-12-17';
    for (let i = 0; i < RAID_DAILY_REWARDS; i++) {
      const n = nextRaidRewardSlot(day, (id) => claimed.has(id));
      expect(n).toBe(i + 1);
      claimed.add(raidRewardId(day, n!));
    }
    expect(nextRaidRewardSlot(day, (id) => claimed.has(id))).toBeNull();
    expect(nextRaidRewardSlot('2026-12-18', (id) => claimed.has(id))).toBe(1);
    expect(raidRewardId(day, 1).startsWith('daily:')).toBe(true);
  });
});
