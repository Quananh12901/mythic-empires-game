import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';

/** Thoát chế độ điều khiển (ấn lại khung tướng): lệnh tay bị bỏ, tướng tự đánh. */
describe('thoát chế độ điều khiển: tướng tự đánh', () => {
  const arena = (release: boolean) => {
    const sim = new BattleSim({
      heroId: 'kael',
      level: 30,
      drop: { x: 300, y: 450 },
      enemies: [{ name: 'Hình nhân', look: 'shadow', hpMult: 1e5, atkMult: 0, x: 420, y: 450 }],
      seed: 5,
    });
    sim.run(300);
    sim.commandMoveTo(100, 450); // đang điều khiển: ra lệnh chạy về góc trái, xa địch
    sim.run(100);
    if (release) sim.releaseControl();
    sim.run(700);
    return sim;
  };

  it('đấu trường: thôi điều khiển thì tướng bỏ lệnh chạy và quay lại đánh địch', () => {
    const held = arena(false);
    const freed = arena(true);
    expect(held.hero.x).toBeLessThan(220);
    expect(freed.hero.x).toBeGreaterThan(280);
    expect(freed.manualMoveTarget()).toBeNull();
    expect(freed.focusedTargetId()).toBeNull();
  });

  const defense = (release: boolean) => {
    const sim = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 30 } });
    const c = sim.commander!;
    sim.run(500);
    const x0 = c.x;
    sim.commandMoveTo(c.x + 200, c.y);
    sim.run(50);
    if (release) sim.releaseControl();
    sim.run(1200);
    return c.x - x0;
  };

  it('thủ thành: thôi điều khiển thì tướng không chạy tới chỗ vừa chạm nữa', () => {
    expect(defense(false)).toBeGreaterThan(150);
    expect(defense(true)).toBeLessThan(100);
  });
});
