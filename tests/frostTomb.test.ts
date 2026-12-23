import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { PHARAOH } from '../src/battle/arena/bosses/pharaoh';
import { adventureEnemies, adventureUnits } from '../src/config/campaign';
import { FOREST_UNITS, rosterUnits, type ForestUnitId } from '../src/config/forest';
import type { HeroId } from '../src/config/heroes';

const spec = (unit: ForestUnitId, x: number, y = 470): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y };
};

/** Trận với tướng rất trâu và đánh gần như không đau, để xem quái làm gì. */
function watch(enemies: EnemySpec[], seed = 3): BattleSim {
  const sim = new BattleSim({ heroId: 'kael', level: 50, drop: { x: 420, y: 470 }, enemies, seed });
  sim.hero.hp = sim.hero.maxHp = 1e9;
  sim.hero.atk = 0.001;
  return sim;
}

const only = <T extends BattleEvent['type']>(sim: BattleSim, type: T) => sim.log.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);

/** Chạy từng nhịp ngắn tới khi điều kiện đúng. */
function until(sim: BattleSim, ok: () => boolean, ms = 40000): boolean {
  for (let t = 0; t < ms && !sim.ended; t += 20) {
    if (ok()) return true;
    sim.run(20);
  }
  return ok();
}

describe('Băng Nguyên Vĩnh Cửu', () => {
  it('Sói Tuyết cắn làm chậm tướng', () => {
    const sim = watch([spec('snowWolf', 640)]);
    expect(until(sim, () => sim.hero.slowedUntil > sim.time)).toBe(true);
  });

  it('Tinh Linh Băng đứng xa bắn mảnh băng, không áp sát như quái cận chiến', () => {
    const sim = watch([spec('iceSprite', 900)]);
    // Kael đứng yên để đo khoảng cách quái tự chọn
    sim.hero.rootedUntil = 1e9;
    expect(until(sim, () => only(sim, 'enemyShot').length >= 2)).toBe(true);
    const foe = sim.enemies()[0];
    expect(Math.abs(foe.x - sim.hero.x)).toBeGreaterThan(120);
    expect(only(sim, 'hit').some((h) => h.target === sim.hero.id)).toBe(true);
  });

  it('Nữ Hoàng đóng băng tướng, dựng khiên rồi khiên tan', () => {
    const sim = watch([spec('frostQueen', 760)], 5);
    const boss = sim.enemies()[0];
    // Dính vài đòn liền thì đủ tầng lạnh để bị đóng băng.
    expect(until(sim, () => sim.hero.stunnedUntil > sim.time, 60_000)).toBe(true);
    expect(until(sim, () => boss.shield > 0)).toBe(true);
    const end = boss.shieldUntil;
    sim.run(end - sim.time + 40);
    expect(boss.shield).toBe(0);
  });

  it('chỉ gọi bão tuyết từ giai đoạn 2', () => {
    const sim = watch([spec('frostQueen', 760)], 5);
    const casts = () => only(sim, 'bossMove').filter((e) => e.move === 'blizzardEye').length;
    sim.run(20000);
    expect(casts()).toBe(0);
    const boss = sim.enemies()[0];
    boss.hp = Math.round(boss.maxHp * 0.5);
    expect(until(sim, () => casts() > 0)).toBe(true);
  });
});

describe('Lăng Mộ Sa Mạc', () => {
  it('Xác Ướp đứng dậy đúng một lần, lúc nằm không bị nhắm', () => {
    const sim = watch([spec('mummy', 520)]);
    sim.hero.atk = 1e7;
    const foe = sim.enemies()[0];
    expect(until(sim, () => only(sim, 'revive').length === 1)).toBe(true);
    expect(foe.alive).toBe(true);
    expect(foe.untargetable).toBe(true);
    const hp = foe.hp;
    sim.run(FOREST_UNITS.mummy.rise!.delayMs - 60);
    expect(foe.hp).toBe(hp);
    expect(sim.ended).toBe(false);
    expect(until(sim, () => !foe.alive)).toBe(true);
    expect(only(sim, 'revive')).toHaveLength(1);
  });

  it('Phó tướng cũng không đánh được quái đang nằm', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 420, y: 470 }, enemies: [spec('mummy', 560)], seed: 3, allies: [{ heroId: 'lubu', level: 100 }] });
    const foe = sim.enemies()[0];
    expect(until(sim, () => only(sim, 'revive').length === 1)).toBe(true);
    const hp = foe.hp;
    sim.run(FOREST_UNITS.mummy.rise!.delayMs - 60);
    expect(foe.hp).toBe(hp);
  });

  it('Bọ Cạp gây độc, tướng mất máu theo nhịp', () => {
    const sim = watch([spec('scorpion', 640)]);
    expect(until(sim, () => sim.hero.bleedUntil > sim.time)).toBe(true);
    const hp = sim.hero.hp;
    sim.enemies()[0].stunnedUntil = 1e9;
    sim.run(1200);
    expect(sim.hero.hp).toBeLessThan(hp);
  });

  it('Pharaoh gọi Bọ Hung nhưng không quá bốn con còn sống', () => {
    const sim = watch([spec('pharaoh', 760)], 5);
    let most = 0;
    for (let i = 0; i < 80 && !sim.ended; i++) {
      sim.run(1000);
      most = Math.max(most, sim.units.filter((u) => u.alive && u.calledBy !== undefined).length);
    }
    expect(most).toBeGreaterThanOrEqual(2);
    expect(most).toBeLessThanOrEqual(4);
  });

  it('Pharaoh gục một lần vẫn đứng dậy, trận chưa kết thúc', () => {
    const sim = watch([spec('pharaoh', 520)], 5);
    const boss = sim.enemies()[0];
    expect(until(sim, () => boss.action?.kind !== 'spawn')).toBe(true);
    sim.hero.atk = 1e7;
    expect(until(sim, () => only(sim, 'revive').length === 1)).toBe(true);
    expect(sim.ended).toBe(false);
    // Gục khi chưa kịp dựng bình nào: chỉ còn phần máu gốc.
    expect(boss.hp).toBe(Math.round(boss.maxHp * PHARAOH.riseBase));
  });
});

describe('ải của Chương 5 và 6', () => {
  it('trận có Pharaoh nạp cả tranh Bọ Hung được gọi', () => {
    expect(adventureUnits(30)).toContain('scarab');
    expect(rosterUnits('pharaoh')).toContain('scarab');
  });

  it('đội ba tướng cấp 100 thắng được cả mười ải trong hai phút', () => {
    const team: HeroId[] = ['kael', 'wukong', 'lubu'];
    for (let id = 21; id <= 30; id++) {
      const sim = new BattleSim({
        heroId: team[0],
        level: 100,
        drop: { x: 380, y: 480 },
        enemies: adventureEnemies(id),
        seed: 1,
        autoSkill: true,
        allies: team.slice(1).map((heroId) => ({ heroId, level: 100 })),
      });
      sim.run(120000);
      expect(sim.enemies().every((e) => !e.alive), `ải ${id}`).toBe(true);
    }
  });
});
