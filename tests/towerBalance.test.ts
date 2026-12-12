import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { TROOP_DEFS } from '../src/config/army';
import { HEROES, heroStats, type HeroId } from '../src/config/heroes';
import { TRAINING_ENEMIES } from '../src/battle/BattleSim';
import { towerEnemies, towerLevel, TOWER_MAX_FLOOR } from '../src/config/tower';

/** Đánh một tầng tháp bằng người chơi máy: gọi lính luân phiên, dùng mọi kỹ năng khi được. */
function fightTower(heroId: HeroId, level: number, floor: number) {
  const kinds = TROOP_DEFS.filter((d) => d.civ === HEROES[heroId].civ).map((d) => d.kind);
  const troopLevels = Array(20).fill(1);
  const tl = Math.max(1, Math.min(30, Math.round(level / 3)));
  for (const k of kinds) troopLevels[k] = tl;
  const sim = new BattleSim({
    heroId,
    level,
    drop: { x: 380, y: 470 },
    seed: 11,
    troopLevels,
    enemyLevel: towerLevel(floor),
    enemies: towerEnemies(floor).map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y })),
  });
  let i = 0;
  while (!sim.ended) {
    sim.run(100);
    sim.summon(kinds[i++ % kinds.length]);
    sim.requestSkill1();
    sim.requestSkill2();
    sim.requestSkill3();
    sim.requestUltimate();
    sim.requestTransform();
  }
  return { outcome: sim.result!.outcome, time: sim.result!.time, hpLeft: Math.max(0, sim.hero.hp) / sim.hero.maxHp };
}

describe('cấp đề xuất của Tháp thử thách', () => {
  it('tầng 1 là cấp 1, tầng 60 là cấp 100, tăng dần', () => {
    expect(towerLevel(1)).toBe(1);
    expect(towerLevel(TOWER_MAX_FLOOR)).toBe(100);
    for (let f = 2; f <= TOWER_MAX_FLOOR; f++) expect(towerLevel(f)).toBeGreaterThan(towerLevel(f - 1));
  });
});

describe('cân bằng theo cấp tướng', () => {
  it('cùng một tầng, tướng cấp cao thắng nhanh hơn và mất ít máu hơn tướng cấp thấp', () => {
    for (const [hero, floor, lo, hi] of [
      ['kael', 10, 16, 31],
      ['lubu', 10, 16, 31],
      ['chucuoi', 20, 33, 48],
    ] as const) {
      const a = fightTower(hero, lo, floor);
      const b = fightTower(hero, hi, floor);
      expect(a.outcome, `${hero} cấp ${lo} phải thắng`).toBe('victory');
      expect(b.outcome, `${hero} cấp ${hi} phải thắng`).toBe('victory');
      expect(b.time).toBeLessThan(a.time);
      expect(b.hpLeft).toBeGreaterThan(a.hpLeft);
    }
  });

  it('tướng đúng cấp đề xuất thắng được trong 90 giây', () => {
    for (const hero of ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham'] as const) {
      const r = fightTower(hero, towerLevel(20), 20);
      expect(r.outcome, hero).toBe('victory');
      expect(r.time).toBeLessThanOrEqual(90_000);
    }
  });

  it('tướng thấp hơn đề xuất 15 cấp khó rõ rệt so với đúng cấp', () => {
    const on = fightTower('wukong', towerLevel(30), 30);
    const low = fightTower('wukong', towerLevel(30) - 15, 30);
    expect(low.outcome !== 'victory' || low.hpLeft < on.hpLeft).toBe(true);
  });

  it('quái tháp cố định theo cấp đề xuất, không đổi khi tướng lên cấp', () => {
    const mk = (level: number) =>
      new BattleSim({ heroId: 'kael', level, drop: { x: 380, y: 470 }, enemyLevel: 30, enemies: TRAINING_ENEMIES }).enemies().map((e) => [e.maxHp, e.atk]);
    expect(mk(10)).toEqual(mk(90));
  });

  it('Luyện tập (không có enemyLevel) vẫn quy theo tướng', () => {
    const mk = (level: number) => new BattleSim({ heroId: 'kael', level, drop: { x: 380, y: 470 } }).enemies()[0];
    const a = mk(10);
    const b = mk(90);
    expect(b.maxHp).toBeGreaterThan(a.maxHp);
    expect(a.maxHp).toBe(Math.round(heroStats('kael', 10).atk * TRAINING_ENEMIES[0].hpMult));
    expect(b.maxHp).toBe(Math.round(heroStats('kael', 90).atk * TRAINING_ENEMIES[0].hpMult));
  });
});
