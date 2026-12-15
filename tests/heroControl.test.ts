import { describe, expect, it } from 'vitest';
import { BattleSim, type EnemySpec } from '../src/battle/BattleSim';
import { FOREST_UNITS } from '../src/config/forest';

const spec = (unit: keyof typeof FOREST_UNITS, x: number, y: number): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y };
};

/** Trận một con sói đứng xa, tướng trâu để trận không kết thúc sớm. */
function sim(): BattleSim {
  const s = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 300, y: 470 }, enemies: [spec('wolf', 1100, 470)], seed: 4 });
  s.hero.hp = s.hero.maxHp = 1e9;
  s.hero.atk = 0.001;
  return s;
}

describe('người chơi dẫn tướng ở đấu trường (Vượt ải, Tháp)', () => {
  it('mặc định tướng tự đi đánh', () => {
    const s = sim();
    expect(s.heroAuto).toBe(true);
  });

  it('giữ phím trái thì tướng đi lùi về bên trái và quay mặt sang trái', () => {
    const s = sim();
    s.run(300);
    const x0 = s.hero.x;
    s.setHeroMove(-1, 0);
    expect(s.heroAuto).toBe(false);
    s.run(800);
    expect(s.hero.x).toBeLessThan(x0 - 40);
    expect(s.hero.facing).toBe(-1);
  });

  it('thả tay thì tướng đứng yên, không tự chạy tới kẻ địch ở xa', () => {
    const s = sim();
    s.setHeroMove(-1, 0);
    s.run(400);
    s.setHeroMove(0, 0);
    s.run(200);
    const x = s.hero.x;
    // sói vẫn còn xa lúc thả tay
    s.enemies()[0].x = 1150;
    s.enemies()[0].moveSpeed = 0;
    s.run(1500);
    expect(Math.abs(s.hero.x - x)).toBeLessThan(2);
  });

  it('đứng yên vẫn tự đánh kẻ địch đến sát', () => {
    const s = sim();
    s.setHeroMove(1, 0);
    s.run(100);
    s.setHeroMove(0, 0);
    s.run(8000);
    const hits = s.log.filter((e) => e.type === 'hit' && 'attacker' in e && e.attacker === s.hero.id);
    expect(hits.length).toBeGreaterThan(0);
  });

  it('bật lại tự đánh thì tướng tự đi tới kẻ địch', () => {
    const s = sim();
    s.setHeroMove(-1, 0);
    s.run(400);
    s.setHeroMove(0, 0);
    const wolf = s.enemies()[0];
    wolf.moveSpeed = 0;
    const x = s.hero.x;
    s.setHeroAuto(true);
    s.run(1500);
    expect(s.hero.x).toBeGreaterThan(x + 100);
  });

  it('đi lên đi xuống không ra khỏi sàn đấu', () => {
    const s = sim();
    s.setHeroMove(0, -1);
    s.run(3000);
    const top = s.hero.y;
    s.setHeroMove(0, 1);
    s.run(3000);
    expect(s.hero.y).toBeGreaterThan(top);
  });
});
