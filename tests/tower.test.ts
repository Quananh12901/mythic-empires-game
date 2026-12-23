import { describe, expect, it } from 'vitest';
import { troopStats } from '../src/config/army';
import { BOSS_IDS } from '../src/config/bosses';
import { BUILDINGS, forgePower } from '../src/config/buildings';
import { ALL_SKILLS, ARENA_ROSTERS, FOREST_UNITS, rosterUnits, skillDef, withSummons } from '../src/config/forest';
import {
  highestTowerFloor,
  isBossFloor,
  TOWER_MAX_FLOOR,
  towerBoss,
  towerEnemies,
  towerReward,
  towerRewardId,
  towerUnits,
} from '../src/config/tower';
import { BattleSim } from '../src/battle/BattleSim';

describe('Tháp thử thách', () => {
  it('tầng chia hết cho 5 là tầng boss, đủ mặt sáu boss, đỉnh tháp là Vô Minh', () => {
    expect(isBossFloor(5)).toBe(true);
    expect(isBossFloor(7)).toBe(false);
    expect(towerBoss(5)).toBe('treantBoss');
    expect(towerBoss(10)).toBe('shadowLord');
    expect(towerBoss(20)).toBe('infernoLord');
    expect(towerBoss(30)).toBe('pharaoh');
    expect(towerBoss(40)).toBe('frostQueen');
    expect(towerBoss(60)).toBe('voMinh');
    expect(towerEnemies(10)[0].unit).toBe('shadowLord');
    const floors = Array.from({ length: TOWER_MAX_FLOOR / 5 }, (_, i) => towerBoss((i + 1) * 5));
    expect(new Set(floors)).toEqual(new Set(BOSS_IDS));
    // Hai tầng boss liền nhau không trùng boss.
    for (let i = 1; i < floors.length; i++) expect(floors[i]).not.toBe(floors[i - 1]);
  });

  it('mỗi tầng luôn sinh cùng một đội hình', () => {
    for (const f of [1, 4, 12, 33]) expect(towerEnemies(f)).toEqual(towerEnemies(f));
  });

  it('tầng thường có 2 đến 5 quái, đứng trong sân', () => {
    for (let f = 1; f <= TOWER_MAX_FLOOR; f++) {
      if (isBossFloor(f)) continue;
      const e = towerEnemies(f);
      expect(e.length).toBeGreaterThanOrEqual(2);
      expect(e.length).toBeLessThanOrEqual(5);
      for (const u of e) {
        expect(u.x).toBeGreaterThan(700);
        expect(u.y).toBeGreaterThan(380);
        expect(u.y).toBeLessThan(580);
      }
    }
  });

  it('tổng máu quái tăng dần theo tầng thường', () => {
    const total = (f: number) => towerEnemies(f).reduce((s, e) => s + e.hpMult, 0);
    expect(total(9)).toBeGreaterThan(total(1));
    expect(total(29)).toBeGreaterThan(total(9));
    expect(total(20)).toBeGreaterThan(total(10));
  });

  it('tầng boss thưởng nhiều hơn tầng thường liền trước', () => {
    expect(towerReward(5).resources.gold!).toBeGreaterThan(towerReward(4).resources.gold!);
    expect(towerReward(5).resources.knowledge!).toBeGreaterThan(towerReward(4).resources.knowledge!);
  });

  it('tầng cao nhất suy từ các phần thưởng đã nhận, dừng ở chỗ hổng đầu tiên', () => {
    const got = new Set([towerRewardId(1), towerRewardId(2), towerRewardId(4)]);
    expect(highestTowerFloor((id) => got.has(id))).toBe(2);
    expect(highestTowerFloor(() => false)).toBe(0);
    expect(highestTowerFloor(() => true)).toBe(TOWER_MAX_FLOOR);
  });

  it('chỉ tải tranh của các quái có trong tầng, kể cả quái boss gọi ra', () => {
    expect(towerUnits(5)).toEqual(['treantBoss']);
    expect(withSummons(towerUnits(10))).toEqual(['shadowLord', 'shadowSoldier']);
    for (const u of towerUnits(17)) expect(u in FOREST_UNITS).toBe(true);
  });

  it('trận tháp chạy được tới khi kết thúc', () => {
    const enemies = towerEnemies(6).map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y }));
    const sim = new BattleSim({ heroId: 'kael', level: 40, drop: { x: 400, y: 470 }, enemies, seed: 3 });
    for (let i = 0; i < 2000 && !sim.ended; i++) sim.advance(100);
    expect(sim.ended).toBe(true);
  });
});

describe('Chương 2 · Hang Nham Thạch', () => {
  it('có ba đội hình mới và boss có ba kỹ năng tra được theo mã', () => {
    expect(rosterUnits('salamanders')).toEqual(['salamander']);
    expect(rosterUnits('lavaGolem').sort()).toEqual(['lavaGolem', 'salamander']);
    expect(ARENA_ROSTERS.infernoLord.units[0].unit).toBe('infernoLord');
    expect(FOREST_UNITS.infernoLord.boss).toBe(true);
    expect(FOREST_UNITS.infernoLord.skills.map((s) => s.id)).toEqual(['magma_slam', 'flame_chains', 'meteor_rain']);
    expect(skillDef('meteor_rain')?.belowHp).toBe(0.6);
    expect(skillDef('root_prison')?.name).toBe('Địa Căn Trói Buộc');
    expect(new Set(ALL_SKILLS.map((s) => s.id)).size).toBe(ALL_SKILLS.length);
  });

  it('boss Viêm Ma Vương ra đủ búa, xích và Phun Trào', () => {
    const d = FOREST_UNITS.infernoLord;
    const sim = new BattleSim({
      heroId: 'kael',
      level: 45,
      drop: { x: 500, y: 470 },
      enemies: [{ name: d.name, look: 'infernoLord', forest: 'infernoLord', hpMult: d.hpMult, atkMult: d.atkMult, x: 760, y: 470 }],
      seed: 11,
    });
    const skills = new Set<string>();
    sim.on((e) => {
      if (e.type === 'bossMove') skills.add(e.move);
    });
    sim.hero.hp = sim.hero.maxHp = 1e9;
    for (let i = 0; i < 300 && !sim.ended; i++) sim.advance(100);
    for (const id of ['lavaHammer', 'fireChain', 'eruption']) expect(skills.has(id), id).toBe(true);
  });
});

describe('Lò rèn', () => {
  it('mở khi Nhà chính cấp 3, tối đa một cái', () => {
    expect(BUILDINGS.forge.limit(2)).toBe(0);
    expect(BUILDINGS.forge.limit(3)).toBe(1);
    expect(BUILDINGS.forge.limit(20)).toBe(1);
  });

  it('cộng phần trăm máu, đánh và hồi máu của lính nhưng không đổi phòng thủ', () => {
    expect(forgePower(0)).toBe(0);
    expect(forgePower(1)).toBe(3);
    const base = troopStats(0, 5);
    const boosted = troopStats(0, 5, forgePower(10));
    expect(boosted.hp).toBeGreaterThan(base.hp);
    expect(boosted.atk).toBeGreaterThanOrEqual(base.atk);
    expect(boosted.def).toBe(base.def);
  });
});
