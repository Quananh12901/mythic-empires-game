import { describe, expect, it } from 'vitest';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { COMMANDER, COMMANDER_KIND, DEFENSE_MAX_TROOPS, FIELD } from '../src/config/defense';
import { heroStats } from '../src/config/heroes';

/** Chạy trận; `pressCombo` thì bấm Bách Liệt Quyền của Kael (phím Q) mỗi nhịp như người chơi. */
const collect = (sim: DefenseSim, ms: number, step = 100, pressCombo = false): DefenseEvent[] => {
  const out: DefenseEvent[] = [];
  const end = sim.time + ms;
  while (sim.time < end && !sim.ended) {
    if (pressCombo) sim.requestCombo();
    sim.run(step);
    out.push(...sim.consumeEvents());
  }
  return out;
};

describe('tướng thống lĩnh trong màn bảo vệ thành', () => {
  it('không khai báo tướng thì trận chỉ có lính như trước', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1 });
    expect(s.commander).toBeNull();
    expect(s.allies()).toHaveLength(0);
  });

  it('tướng dẫn đầu ra trận từ đầu, chỉ số theo cấp tướng', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 50 } });
    const c = s.commander!;
    const st = heroStats('kael', 50);
    expect(c.hero).toBe('kael');
    expect(c.kind).toBe(COMMANDER_KIND);
    expect(c.maxHp).toBe(st.hp);
    expect(c.atk).toBe(st.atk);
    expect(c.x).toBeGreaterThan(FIELD.gateX);
    expect(s.consumeEvents().some((e) => e.type === 'commander' && e.state === 'enter')).toBe(true);
  });

  it('tướng không chiếm chỗ của lính', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'wukong', level: 10 } });
    let n = 0;
    while (n < DEFENSE_MAX_TROOPS) {
      if (s.summon(0)) n++;
      s.run(50);
    }
    expect(s.troops()).toHaveLength(DEFENSE_MAX_TROOPS);
    expect(s.allies()).toHaveLength(DEFENSE_MAX_TROOPS + 1);
  });

  it('tướng tự đánh quái và cứ vài đòn có một đòn thống lĩnh đánh lan', () => {
    // Một trận có khi quái gục hết trước cú kết, nên gộp ba trận.
    const hits = [1, 2, 3].flatMap((seed) => {
      const s = new DefenseSim({ stage: 1, castleLevel: 1, seed, commander: { heroId: 'kael', level: 60 } });
      return collect(s, 40_000, 100, true).filter((e): e is Extract<DefenseEvent, { type: 'hit' }> => e.type === 'hit' && e.attacker === s.commander!.id);
    });
    expect(hits.length).toBeGreaterThan(3 * (COMMANDER.strikeEvery + 1));
    expect(hits.some((e) => e.strike)).toBe(true);
    expect(hits.filter((e) => e.strike).length).toBeLessThan(hits.length / 2);
  });

  it('lính đứng gần tướng đánh mạnh hơn', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 1 } });
    s.summon(1);
    const troop = s.troops()[0];
    troop.x = s.commander!.x + 20;
    troop.y = s.commander!.y;
    expect(s.inAura(troop)).toBe(true);
    troop.x = s.commander!.x + COMMANDER.auraRadius + 50;
    expect(s.inAura(troop)).toBe(false);
    expect(s.inAura(s.commander!)).toBe(false);
  });

  it('tướng gục thì quay lại cổng thành với đầy máu sau thời gian hồi sinh', () => {
    const s = new DefenseSim({ stage: 6, castleLevel: 10, seed: 1, commander: { heroId: 'kael', level: 1 } });
    const c = s.commander!;
    const evs: DefenseEvent[] = [];
    while (c.alive && s.time < 200_000 && !s.ended) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    expect(c.alive).toBe(false);
    expect(evs.some((e) => e.type === 'commander' && e.state === 'down')).toBe(true);
    const downAt = c.deadAt;
    // vẫn còn trong danh sách đơn vị để hồi sinh
    s.run(2000);
    expect(s.units).toContain(c);
    while (!c.alive && !s.ended) s.run(10);
    if (!s.ended) {
      expect(s.time - downAt).toBeGreaterThanOrEqual(COMMANDER.reviveMs);
      expect(s.time - downAt).toBeLessThan(COMMANDER.reviveMs + 50);
      expect(c.x).toBeLessThan(FIELD.gateX + 40);
    }
  });

  it('có tướng mạnh thì thắng được màn mà chỉ có lính sẽ thua', () => {
    const alone = new DefenseSim({ stage: 2, castleLevel: 1, seed: 7 });
    alone.run(600_000);
    expect(alone.result?.outcome).toBe('defeat');
    const led = new DefenseSim({ stage: 2, castleLevel: 1, seed: 7, commander: { heroId: 'wukong', level: 100 } });
    led.run(600_000);
    expect(led.result?.outcome).toBe('victory');
  });

  it('tướng không đuổi quái quá xa cổng khi chưa có lính, có lính tiến xa thì theo kịp', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 3, seed: 2, commander: { heroId: 'kael', level: 100 } });
    const c = s.commander!;
    let maxX = 0;
    while (!s.ended && s.time < 200_000) {
      s.requestCombo();
      s.run(50);
      if (c.alive) maxX = Math.max(maxX, c.x);
    }
    expect(s.result?.outcome).toBe('victory');
    // Bão Quyền lướt quanh đích nên vượt mốc được tối đa 140 (`fitX`), xong chiêu thì quay về.
    expect(maxX).toBeLessThanOrEqual(FIELD.gateX + COMMANDER.leash + 140);

    const t = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 1 } });
    t.summon(1);
    t.troops()[0].x = 1200;
    expect(t.commanderLeashX()).toBe(1200 + COMMANDER.aheadOfTroops);
    // lúc rảnh tướng đứng ngay sau lính đi đầu, không chạy ngược về cổng
    expect(t.commanderIdleX()).toBe(1140);
  });

  it('người chơi kéo tướng ra xa thì tướng ở lại đó đánh, không tự chạy về cổng', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 3, seed: 2, commander: { heroId: 'kael', level: 100 } });
    const c = s.commander!;
    s.commandMoveTo(1500, c.y);
    s.run(8000);
    expect(c.x).toBeGreaterThan(1400);
    const at = c.x;
    let minX = Infinity;
    for (let i = 0; i < 200 && !s.ended && c.alive; i++) {
      s.run(50);
      minX = Math.min(minX, c.x);
    }
    expect(minX).toBeGreaterThan(at - 300);
  });

  it('tướng ở gần lính đi đầu, không bỏ lính để chạy về cổng', () => {
    const s = new DefenseSim({ stage: 2, castleLevel: 1, seed: 7, commander: { heroId: 'wukong', level: 100 } });
    const c = s.commander!;
    s.summon(0);
    s.run(1000);
    s.summon(2);
    let samples = 0;
    let near = 0;
    while (!s.ended && s.time < 60_000) {
      s.run(250);
      const fighters = s.troops().filter((t) => !t.heal);
      if (!c.alive || !fighters.length || s.time < 8000) continue;
      const front = Math.max(...fighters.map((t) => t.x));
      samples++;
      if (Math.abs(c.x - front) <= COMMANDER.auraRadius) near++;
    }
    expect(samples).toBeGreaterThan(50);
    expect(near / samples).toBeGreaterThan(0.85);
  });

  it('cùng hạt giống và cùng tướng cho cùng kết quả', () => {
    const a = new DefenseSim({ stage: 3, castleLevel: 2, seed: 9, commander: { heroId: 'kael', level: 40 } });
    const b = new DefenseSim({ stage: 3, castleLevel: 2, seed: 9, commander: { heroId: 'kael', level: 40 } });
    a.run(300_000);
    b.run(300_000);
    expect(a.result).toEqual(b.result);
  });
});
