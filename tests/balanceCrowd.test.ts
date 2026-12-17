import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { ENDLESS_FIELD_CAP, ENDLESS_WAVE_UNIT_CAP, endlessWaveEnemies, ENEMY_TYPES, packEndlessWave } from '../src/config/defense';
import { ENEMY_BUFF, ENEMY_BUFF_FLOOR, enemyBuffFor } from '../src/config/enemyBuff';

describe('Tăng sức quái theo cấp trận', () => {
  it('trận cấp thấp chỉ nhận mức sàn, cấp 61 trở lên nhận đủ ENEMY_BUFF, ở giữa tăng dần', () => {
    expect(enemyBuffFor(1)).toEqual(ENEMY_BUFF_FLOOR);
    expect(enemyBuffFor(10)).toEqual(ENEMY_BUFF_FLOOR);
    expect(enemyBuffFor(61)).toEqual(ENEMY_BUFF);
    expect(enemyBuffFor(100)).toEqual(ENEMY_BUFF);
    const mid = enemyBuffFor(35);
    expect(mid.hpMult).toBeGreaterThan(ENEMY_BUFF_FLOOR.hpMult);
    expect(mid.hpMult).toBeLessThan(ENEMY_BUFF.hpMult);
    // Không rõ cấp thì lấy mức đầy đủ (chế độ cuối game).
    expect(enemyBuffFor(null)).toEqual(ENEMY_BUFF);
    // Mức sàn vẫn mạnh hơn quái trước đợt tăng sức tướng.
    expect(ENEMY_BUFF_FLOOR.hpMult).toBeGreaterThan(1);
    expect(ENEMY_BUFF_FLOOR.atkMult).toBeGreaterThan(1);
  });

  it('Thủ thành: tướng cấp thấp gặp quái nhẹ hơn tướng cấp cao ở cùng màn', () => {
    const firstGrunt = (level: number) => {
      const sim = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level }, seed: 5 });
      while (!sim.enemies().length && sim.time < 20_000) sim.run(100);
      return sim.enemies()[0];
    };
    const low = firstGrunt(3);
    const high = firstGrunt(80);
    expect(low.maxHp).toBe(Math.round(ENEMY_TYPES.grunt.hp * ENEMY_BUFF_FLOOR.hpMult));
    expect(high.maxHp).toBe(Math.round(ENEMY_TYPES.grunt.hp * ENEMY_BUFF.hpMult));
  });
});

describe('Tử Thủ không dồn quái', () => {
  it('đợt đông được gộp thành quái tinh anh, tổng sức đợt giữ nguyên', () => {
    for (const w of [1, 10, 20, 40]) {
      const raw = endlessWaveEnemies(w);
      const packed = packEndlessWave(raw);
      expect(packed.length).toBeLessThanOrEqual(Math.max(ENDLESS_WAVE_UNIT_CAP, raw.length));
      // Tổng số "suất quái" theo từng loại không đổi.
      for (const t of new Set(raw)) {
        const want = raw.filter((x) => x === t).length;
        const got = packed.filter((x) => x.type === t).reduce((s, x) => s + x.power, 0);
        expect(got).toBe(want);
      }
    }
    expect(packEndlessWave(endlessWaveEnemies(1)).every((e) => e.power === 1)).toBe(true);
    expect(packEndlessWave(endlessWaveEnemies(20)).length).toBeLessThanOrEqual(ENDLESS_WAVE_UNIT_CAP);
  });

  it('sân không bao giờ quá ENDLESS_FIELD_CAP quái sống dù không có ai đánh', () => {
    // Không có tướng, không gọi lính: quái chỉ dồn lại trước thành.
    const sim = new DefenseSim({ mode: 'endless', stage: 1, castleLevel: 200, seed: 9 });
    // Thành rất trâu để trận kéo dài qua nhiều đợt.
    sim.castle.hp = sim.castle.maxHp = 1e12;
    let most = 0;
    while (!sim.ended && sim.time < 300_000) {
      sim.run(500);
      sim.consumeEvents();
      most = Math.max(most, sim.enemies().length);
    }
    expect(most).toBeLessThanOrEqual(ENDLESS_FIELD_CAP);
    expect(most).toBeGreaterThan(10);
  });
});
