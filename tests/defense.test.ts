import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { DEFENSE_MAX_TROOPS, DEFENSE_SUMMON_COOLDOWN_MS, DEFENSE_WAVES, FIELD, waveEnemies } from '../src/config/defense';

const maxed = Array(8).fill(30);

/** Chạy tới khi hết trận, cứ hết hồi là gọi một lính theo vòng `kinds`. */
function play(sim: DefenseSim, kinds: number[], limitMs = 600_000) {
  let i = 0;
  while (!sim.ended && sim.time < limitMs) {
    if (kinds.length && sim.canSummon(kinds[i % kinds.length])) {
      sim.summon(kinds[i % kinds.length]);
      i++;
    }
    sim.run(100);
  }
  return sim.result;
}

describe('màn bảo vệ thành', () => {
  it('số quái tăng theo màn, đợt cuối có quái khổng lồ', () => {
    const count = (s: number) => [1, 2, 3, 4, 5].reduce((n, w) => n + waveEnemies(s, w).length, 0);
    expect(count(5)).toBeGreaterThan(count(1));
    expect(waveEnemies(1, DEFENSE_WAVES)).toContain('brute');
    expect(waveEnemies(1, 1)).not.toContain('brute');
  });

  it('không gọi lính thì quái phá thành và thua', () => {
    const r = play(new DefenseSim({ stage: 3, castleLevel: 1, seed: 2 }), []);
    expect(r?.outcome).toBe('defeat');
    expect(r?.castleHp).toBe(0);
  });

  it('lính mạnh được gọi liên tục giữ được thành qua đủ 5 đợt', () => {
    const r = play(new DefenseSim({ stage: 1, castleLevel: 1, seed: 4, troopLevels: maxed }), [0, 1, 2, 3, 1, 5]);
    expect(r?.outcome).toBe('victory');
    expect(r?.wavesCleared).toBe(DEFENSE_WAVES);
    expect(r!.castleHp).toBeGreaterThan(0);
    expect(r!.defeated).toBe([1, 2, 3, 4, 5].reduce((n, w) => n + waveEnemies(1, w).length, 0));
  });

  it('cùng hạt giống và cùng cách gọi lính cho cùng kết quả', () => {
    const a = play(new DefenseSim({ stage: 2, castleLevel: 2, seed: 9 }), [1, 2]);
    const b = play(new DefenseSim({ stage: 2, castleLevel: 2, seed: 9 }), [1, 2]);
    expect(a).toEqual(b);
  });

  it('giới hạn số lính sống và hồi chung giữa hai lần gọi', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1 });
    expect(s.summon(0)).toBe(true);
    expect(s.summon(1)).toBe(false);
    for (let i = 1; i < DEFENSE_MAX_TROOPS; i++) {
      s.run(DEFENSE_SUMMON_COOLDOWN_MS);
      expect(s.summon(i % 8)).toBe(true);
    }
    s.run(DEFENSE_SUMMON_COOLDOWN_MS);
    expect(s.summon(1)).toBe(false);
    expect(s.allies().length).toBe(DEFENSE_MAX_TROOPS);
  });

  it('lính ra từ cổng thành và mang chỉ số theo cấp riêng', () => {
    const lv = Array(8).fill(1);
    lv[1] = 10;
    const s = new DefenseSim({ stage: 1, castleLevel: 1, troopLevels: lv });
    s.summon(1);
    const u = s.allies()[0];
    expect(u.x).toBeLessThan(FIELD.gateX + 40);
    expect(u.level).toBe(10);
    const weak = new DefenseSim({ stage: 1, castleLevel: 1 });
    weak.summon(1);
    expect(u.maxHp).toBeGreaterThan(weak.allies()[0].maxHp);
  });

  it('quái ưu tiên đánh lính đỡ đòn', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, troopLevels: maxed });
    s.summon(1); // Chiến Hầu
    s.run(DEFENSE_SUMMON_COOLDOWN_MS);
    s.summon(0); // Khiên Hầu
    const [fighter, guard] = s.allies();
    // dựng một con quái đứng giữa hai lính
    s.run(4200);
    const foe = s.enemies()[0];
    expect(foe).toBeDefined();
    fighter.x = guard.x = foe.x - 60;
    fighter.y = foe.y;
    guard.y = foe.y + 30;
    s.run(1500);
    const guardHurt = guard.hurtAt > 0;
    expect(guardHurt).toBe(true);
  });

  it('Linh Hầu hồi máu lính bị thương, Long Pháp Sư làm yếu quái', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 5 });
    s.summon(1);
    s.run(DEFENSE_SUMMON_COOLDOWN_MS);
    s.summon(3);
    const fighter = s.allies()[0];
    fighter.hp = Math.floor(fighter.maxHp / 3);
    const before = fighter.hp;
    s.run(3000);
    expect(fighter.hp).toBeGreaterThan(before);
    expect(s.consumeEvents().some((e) => e.type === 'heal' && e.amount > 0)).toBe(true);

    const w = new DefenseSim({ stage: 1, castleLevel: 1, seed: 5 });
    w.run(5000);
    w.summon(7);
    w.run(15000);
    expect(w.units.some((u) => u.side === 'enemy' && u.weakenUntil > 0)).toBe(true);
  });

  it('thành cấp cao trâu hơn', () => {
    expect(new DefenseSim({ stage: 1, castleLevel: 5 }).castle.maxHp).toBeGreaterThan(new DefenseSim({ stage: 1, castleLevel: 1 }).castle.maxHp);
  });
});
