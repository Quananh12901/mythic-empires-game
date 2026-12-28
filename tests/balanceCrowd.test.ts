import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { DEFENSE_WAVES, ENEMY_TYPES, packWave, waveEnemies, type EnemyType } from '../src/config/defense';
import { ENEMY_BUFF, ENEMY_BUFF_FLOOR, enemyBuffFor } from '../src/config/enemyBuff';
import { FORT_WAVE_CAP } from '../src/config/fort';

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

describe('Thủ thành không dồn quái', () => {
  it('đợt đông được gộp thành quái tinh anh, tổng sức đợt giữ nguyên', () => {
    const crowd: EnemyType[] = [...Array(20).fill('grunt'), ...Array(10).fill('runner'), ...Array(6).fill('golem'), 'treantBoss'];
    for (const raw of [waveEnemies(1, 1, DEFENSE_WAVES), waveEnemies(30, DEFENSE_WAVES, DEFENSE_WAVES), crowd]) {
      const packed = packWave(raw, FORT_WAVE_CAP);
      expect(packed.length).toBeLessThanOrEqual(Math.max(FORT_WAVE_CAP, raw.length));
      // Tổng số "suất quái" theo từng loại không đổi.
      for (const t of new Set(raw)) {
        const want = raw.filter((x) => x === t).length;
        const got = packed.filter((x) => x.type === t).reduce((s, x) => s + x.power, 0);
        expect(got).toBe(want);
      }
    }
    expect(packWave(waveEnemies(1, 1, DEFENSE_WAVES), FORT_WAVE_CAP).every((e) => e.power === 1)).toBe(true);
    expect(packWave(crowd, FORT_WAVE_CAP).length).toBeLessThanOrEqual(FORT_WAVE_CAP);
  });
});
