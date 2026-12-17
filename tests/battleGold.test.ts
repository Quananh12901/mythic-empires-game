import { describe, expect, it } from 'vitest';
import { BattleSim, type EnemySpec } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { ARENA_ECONOMY, DEFENSE_ECONOMY, WAR_ORDER_GOLD } from '../src/config/battleGold';
import { FOREST_UNITS } from '../src/config/forest';
import { laneTroopCost } from '../src/config/lane';

type DefCfg = ConstructorParameters<typeof DefenseSim>[0];

function defense(mode: 'defense' | 'endless', extra: Partial<DefCfg> = {}): DefenseSim {
  return new DefenseSim({
    mode,
    stage: 1,
    castleLevel: 10,
    troopLevels: Array(20).fill(10),
    commander: { heroId: 'kael', level: 30 },
    seed: 7,
    economy: true,
    ...extra,
  } as DefCfg);
}

const spec = (unit: keyof typeof FOREST_UNITS, x: number, y: number): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y };
};

describe('Bảo vệ thành và Tử Thủ: vàng trong trận', () => {
  it('vào trận có vàng và thợ mỏ ban đầu', () => {
    for (const mode of ['defense', 'endless'] as const) {
      const s = defense(mode);
      expect(s.hasGold).toBe(true);
      expect(s.gold).toBe(DEFENSE_ECONOMY[mode].startGold);
      expect(s.miners('ally').length).toBe(DEFENSE_ECONOMY[mode].startMiners);
      expect(s.maxMiners).toBe(DEFENSE_ECONOMY[mode].maxMiners);
    }
  });

  it('không bật mỏ thì trận cũ vẫn như trước', () => {
    const s = defense('defense', { economy: false });
    expect(s.hasGold).toBe(false);
    expect(s.miners('ally').length).toBe(0);
    expect(s.orderGoldCost(1)).toBe(0);
  });

  it('gọi lính trừ đúng giá vàng, hết vàng thì không gọi được', () => {
    const s = defense('defense');
    const kind = 0;
    const cost = laneTroopCost(kind);
    const before = s.gold;
    expect(s.summon(kind)).toBe(true);
    expect(s.gold).toBe(before - cost);
    s.gold = cost - 1;
    s.run(5000);
    s.gold = cost - 1;
    expect(s.canSummon(kind)).toBe(false);
  });

  it('thợ mỏ đào thêm vàng ngoài phần tự có mỗi giây', () => {
    const s = defense('endless');
    const start = s.gold;
    s.run(30_000);
    const passive = DEFENSE_ECONOMY.endless.passiveGoldPerSec * 30;
    expect(s.goldMined).toBeGreaterThan(0);
    expect(s.gold).toBeGreaterThan(start + passive);
  });

  it('thuê thêm thợ mỏ tốn vàng và không vượt số tối đa', () => {
    const s = defense('defense');
    s.gold = 10_000;
    let hired = 0;
    while (s.canHireMiner()) {
      s.hireMiner();
      hired++;
    }
    expect(s.miners('ally').length).toBe(DEFENSE_ECONOMY.defense.maxMiners);
    expect(s.gold).toBe(10_000 - hired * DEFENSE_ECONOMY.defense.minerCost);
  });

  it('Quân lệnh trả bằng vàng trong trận', () => {
    const s = defense('defense');
    expect(s.orderGoldCost(1)).toBe(WAR_ORDER_GOLD.fortify);
    expect(s.orderGoldCost(3)).toBe(WAR_ORDER_GOLD.drum);
    s.gold = WAR_ORDER_GOLD.fortify - 1;
    expect(s.canOrder(1)).toBe(false);
    s.gold = 1000;
    expect(s.triggerOrder(1)).toBe(true);
    expect(s.gold).toBe(1000 - WAR_ORDER_GOLD.fortify);
  });

  it('hạ quái được thưởng vàng, quái không đánh thợ mỏ', () => {
    const s = defense('endless', { commander: { heroId: 'kael', level: 90 }, autoSkill: true });
    for (let i = 0; i < 600 && !s.ended && s.goldFromKills === 0; i++) s.run(100);
    expect(s.goldFromKills).toBeGreaterThan(0);
    expect(s.miners('ally').every((m) => m.alive)).toBe(true);
  });
});

describe('Đấu trường: vàng trong trận', () => {
  const enemies = [spec('wolf', 760, 470)];

  it('có mỏ thì lính mua bằng vàng trong trận', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 300, y: 470 }, enemies, seed: 3, goldEconomy: true });
    expect(sim.crew?.gold).toBe(ARENA_ECONOMY.startGold);
    expect(sim.crew?.miners.length).toBe(ARENA_ECONOMY.startMiners);
    sim.crew!.gold = 0;
    expect(sim.canSummon(0)).toBe(false);
  });

  it('thợ mỏ đào vàng và hạ địch được thưởng', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 700, y: 470 }, enemies, seed: 3, goldEconomy: true });
    sim.run(20_000);
    expect(sim.crew!.goldMined).toBeGreaterThan(0);
    expect(sim.crew!.goldFromKills).toBeGreaterThanOrEqual(ARENA_ECONOMY.killGold);
  });

  it('không bật mỏ thì không có vàng trong trận', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 300, y: 470 }, enemies, seed: 3 });
    expect(sim.crew).toBeNull();
  });
});
