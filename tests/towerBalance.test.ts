import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { escapeSpot } from '../src/battle/arena/bosses/zones';
import { TROOP_DEFS } from '../src/config/army';
import { HEROES, heroStats, type HeroId } from '../src/config/heroes';
import { TRAINING_ENEMIES } from '../src/battle/BattleSim';
import { towerEnemies, towerLevel, TOWER_MAX_FLOOR } from '../src/config/tower';

/**
 * Đánh một tầng tháp bằng người chơi giả: gọi lính luân phiên, bật Tự động để dùng mọi kỹ năng, và lái tướng ra khỏi
 * vùng chiêu của boss sau 0,42 giây (tướng dẫn đầu không tự né). `mate`: Phó tướng cùng cấp đi theo.
 */
function fightTower(heroId: HeroId, level: number, floor: number, mate?: HeroId, seed = 11) {
  const kinds = TROOP_DEFS.filter((d) => d.civ === HEROES[heroId].civ).map((d) => d.kind);
  const troopLevels = Array(20).fill(1);
  const tl = Math.max(1, Math.min(30, Math.round(level / 3)));
  for (const k of kinds) troopLevels[k] = tl;
  const sim = new BattleSim({
    heroId,
    level,
    drop: { x: 380, y: 470 },
    seed,
    troopLevels,
    autoSkill: true,
    allies: mate ? [{ heroId: mate, level }] : undefined,
    enemyLevel: towerLevel(floor),
    enemies: towerEnemies(floor).map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y })),
  });
  let i = 0;
  while (!sim.ended) {
    for (let k = 0; k < 2; k++) {
      sim.run(50);
      const h = sim.player.hero;
      const spot = escapeSpot(sim, h, h.id);
      if (spot) sim.commandMoveTo(spot.x, spot.y);
      else if (!sim.bossZones.length && sim.steeredAt > 0) sim.releaseControl();
    }
    sim.summon(kinds[i++ % kinds.length]);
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
      // Đúng cấp đề xuất thì trận boss sát nút, nên đo bốn trận thay vì một.
      const four = (level: number) => {
        const r = [9, 10, 11, 12].map((seed) => fightTower(hero, level, floor, 'vanlong', seed));
        const won = r.filter((x) => x.outcome === 'victory');
        const mean = (f: (x: (typeof r)[number]) => number) => won.reduce((s, x) => s + f(x), 0) / won.length;
        return { wins: won.length, time: mean((x) => x.time), hpLeft: mean((x) => x.hpLeft) };
      };
      const a = four(lo);
      const b = four(hi);
      expect(a.wins, `${hero} cấp ${lo}`).toBeGreaterThanOrEqual(3);
      expect(b.wins, `${hero} cấp ${hi}`).toBe(4);
      expect(b.time).toBeLessThan(a.time);
      expect(b.hpLeft).toBeGreaterThan(a.hpLeft);
    }
  });

  it('đúng cấp đề xuất và có một Phó tướng thì hạ được boss tầng 20 trong 90 giây', () => {
    for (const hero of ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham'] as const) {
      const r = fightTower(hero, towerLevel(20), 20, 'vanlong');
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
