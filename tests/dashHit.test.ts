import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig } from '../src/battle/BattleSim';
import { FOREST_UNITS, forestLook, type ForestUnitId } from '../src/config/forest';
import type { HeroId } from '../src/config/heroes';

/** Lướt vào một đối thủ đứng cách `gap` ở bên trái hoặc bên phải. Trả số cú chiêu 1 trúng. */
function dash(heroId: HeroId, foe: ForestUnitId, gap: number, side: 1 | -1): number {
  const d = FOREST_UNITS[foe];
  const x = 600 - side * 120;
  const cfg: BattleConfig = {
    heroId,
    level: 40,
    drop: { x, y: 470 },
    enemies: [{ name: d.name, look: forestLook(foe), forest: foe, hpMult: 400, atkMult: 0, x: x + side * gap, y: 470 }],
    enemyLevel: 40,
    seed: 3,
    unlockAllSkills: true,
  };
  const sim = new BattleSim(cfg);
  sim.hero.x = x;
  sim.enemies()[0].x = x + side * gap;
  let hits = 0;
  sim.on((e) => e.type === 'hit' && e.kind === `${heroId}Skill1` && hits++);
  sim.stepTo(16);
  expect(sim.requestSkill1()).toBe(true);
  for (let t = 32; t < 700; t += 16) sim.stepTo(t);
  return hits;
}

describe('chiêu lướt của Lữ Bố và Chú Cuội', () => {
  // Trước đây boss to bị đẩy ra trước mũi chiêu nên lướt trúng mà không gây đòn, và lướt sang trái thì tầm ngắn hơn sang phải.
  it.each(['lubu', 'chucuoi'] as const)('%s: đối thủ trong tầm thì trúng, dù là boss hay quái thường, bên trái hay bên phải', (hero) => {
    for (const foe of ['shadowSoldier', 'treantBoss', 'infernoLord', 'frostQueen', 'pharaoh'] as const)
      for (const side of [1, -1] as const)
        for (const gap of [90, 140, 190, 240]) expect(dash(hero, foe, gap, side), `${foe}, cách ${gap}, ${side > 0 ? 'phải' : 'trái'}`).toBe(1);
  });

  it('đối thủ ở quá xa thì vẫn trượt', () => {
    for (const hero of ['lubu', 'chucuoi'] as const) for (const side of [1, -1] as const) expect(dash(hero, 'shadowSoldier', 420, side)).toBe(0);
  });
});
