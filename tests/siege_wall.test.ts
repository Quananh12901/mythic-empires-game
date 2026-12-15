import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import type { HeroId } from '../src/config/heroes';

const mkSim = (heroId: HeroId, seed: number) =>
  new DefenseSim({
    mode: 'siege',
    stage: 1,
    castleLevel: 15,
    troopLevels: Array(20).fill(25),
    troopPower: 60,
    commander: { heroId, level: 100, unlockAllSkills: true, startEnergy: 100 },
    allies: [
      { heroId: 'vanlong', level: 90 },
      { heroId: 'chucuoi', level: 90 },
    ],
    autoSkill: true,
    seed,
  });

/** Chạy từng bước nhỏ và ghi lại quân ta đi xa nhất so với bức tường hiện tại. */
function maxOvershoot(sim: DefenseSim, ms: number): number {
  let worst = -Infinity;
  for (let t = 0; t < ms && !sim.ended; t += 50) {
    sim.run(50);
    const wall = sim.siegeWallX();
    if (wall === Infinity) continue;
    const xs = [
      ...sim.units.filter((u) => u.side === 'ally' && u.alive).map((u) => u.x),
      ...sim.allyHeroes.filter((a) => a.alive).map((a) => a.x),
    ];
    for (const x of xs) worst = Math.max(worst, x - wall);
  }
  return worst;
}

describe('Công thành: quân ta không đi xuyên Trụ Hộ Thành và cổng thành địch', () => {
  for (const [heroId, seed] of [
    ['kael', 3],
    ['wukong', 7],
    ['lubu', 11],
  ] as const) {
    it(`${heroId} và phó tướng dừng trước bức tường`, () => {
      const sim = mkSim(heroId, seed);
      for (const k of [4, 5, 6]) sim.summon(k);
      expect(sim.bastion?.alive).toBe(true);
      expect(maxOvershoot(sim, 40_000)).toBeLessThanOrEqual(0.001);
    });
  }

  it('tường lùi về cổng thành địch khi Trụ Hộ Thành sập', () => {
    const sim = mkSim('kael', 5);
    const wallBefore = sim.siegeWallX();
    sim.bastion!.hp = 1;
    sim.bastion!.alive = false;
    expect(sim.siegeWallX()).toBeGreaterThan(wallBefore);
    expect(sim.siegeWallX()).toBeLessThan(sim.enemyCastle!.gateX);
    expect(maxOvershoot(sim, 30_000)).toBeLessThanOrEqual(0.001);
  });

  it('chế độ Bảo vệ thành không có tường', () => {
    const sim = new DefenseSim({ stage: 1, castleLevel: 5 });
    expect(sim.siegeWallX()).toBe(Infinity);
  });
});
