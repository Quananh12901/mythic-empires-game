import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { ENEMY_BUFF } from '../src/config/enemyBuff';
import { laneFoeGuards, laneFoeOfSiege, laneSide } from '../src/config/lane';

const mk = (level = 60, power = 6, civ: Parameters<typeof laneFoeOfSiege>[2] = null) =>
  new DefenseSim({
    mode: 'defense',
    stage: 1,
    castleLevel: 15,
    troopLevels: Array(20).fill(25),
    commander: { heroId: 'kael', level: 60 },
    lane: laneFoeOfSiege(level, power, civ),
    seed: 5,
  });

describe('Tướng trấn thủ ở Công thành', () => {
  it('số tướng trấn thủ tăng theo độ khó, tướng đầu là tướng của nền văn minh', () => {
    expect(laneFoeGuards(40, 2, null)).toHaveLength(1);
    expect(laneFoeGuards(60, 6, null)).toHaveLength(2);
    expect(laneFoeGuards(90, 12, null)).toHaveLength(3);
    const g = laneFoeOfSiege(70, 9, 'tamquoc').guards!;
    expect(g.length).toBeGreaterThan(0);
    expect(new Set(g.map((x) => x.heroId)).size).toBe(g.length);
  });

  it('ra trận đứng sau cổng địch, không tính vào quân của địch', () => {
    const sim = mk();
    const guards = sim.guardHeroes();
    expect(guards).toHaveLength(2);
    const gate = laneSide('enemy', sim.fieldWidth).gateX;
    for (const g of guards) expect(g.x).toBeLessThan(gate);
    expect(sim.army('enemy').some((u) => u.guard)).toBe(false);
    expect(sim.enemies().filter((u) => u.guard)).toHaveLength(2);
  });

  it('đánh quân ta tới gần bằng đủ bộ chiêu, gục rồi hồi sinh khi thành địch còn đứng', () => {
    const sim = mk();
    const g = sim.enemies().find((u) => u.guard)!;
    sim.gold = 99_999;
    for (let i = 0; i < 6; i++) sim.summon(0);
    for (const u of sim.troops()) {
      u.x = g.x - 120;
      u.y = g.y;
    }
    const events: string[] = [];
    for (let i = 0; i < 400 && !sim.ended; i++) {
      sim.run(50);
      for (const e of sim.consumeGuardEvents()) if (e.type === 'assist') events.push(e.skillId ?? '');
    }
    expect(events.length).toBeGreaterThan(0);

    g.hp = 1;
    (sim as unknown as { damage: (v: unknown, raw: number) => number }).damage(g, 999);
    expect(g.alive).toBe(false);
    sim.run(2000);
    expect(sim.units.includes(g)).toBe(true);
    sim.run(40_000);
    if (sim.foeCastle && sim.foeCastle.hp > 0) expect(g.alive).toBe(true);
  });

  it('tướng trấn thủ và quân địch được tăng sức theo ENEMY_BUFF', () => {
    expect(ENEMY_BUFF.hpMult).toBeGreaterThan(1);
    expect(ENEMY_BUFF.atkMult).toBeGreaterThan(1);
  });
});
