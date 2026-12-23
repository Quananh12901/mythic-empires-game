import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { ALL_TROOP_IDS, TROOP_DEFS, TROOP_IDS, TROOP_MAX_LEVEL, troopStats, troopSummonCost, troopUpgradeCost } from '../src/config/army';
import { heroStats } from '../src/config/heroes';
import { createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { TroopManager } from '../src/systems/TroopManager';

function setup() {
  const data = createDefaultSave(0);
  const resources = new ResourceManager(data);
  const troops = new TroopManager(data, resources);
  return { data, resources, troops };
}

describe('chỉ số riêng của lính', () => {
  it('mỗi loại lính có máu, công, thủ riêng ở cấp 1 và tăng theo cấp', () => {
    for (const d of TROOP_DEFS) {
      const a = troopStats(d.kind, 1);
      const b = troopStats(d.kind, 10);
      expect(a).toMatchObject({ level: 1, hp: d.base.hp, atk: d.base.atk, def: d.base.def, heal: d.base.heal });
      expect(b.hp).toBeGreaterThan(a.hp);
      if (d.base.atk) expect(b.atk).toBeGreaterThan(a.atk);
      if (d.base.heal) expect(b.heal).toBeGreaterThan(a.heal);
    }
    // Lính hồi máu không đánh, lính đỡ đòn trâu nhất phe.
    expect(troopStats(3, 1).atk).toBe(0);
    expect(troopStats(0, 1).hp).toBeGreaterThan(troopStats(1, 1).hp);
  });

  it('cấp bị kẹp trong 1..TROOP_MAX_LEVEL', () => {
    expect(troopStats(1, 0).level).toBe(1);
    expect(troopStats(1, 999).level).toBe(TROOP_MAX_LEVEL);
  });

  it('giá triệu hồi tăng theo cấp nhưng tri thức giữ nguyên; giá nâng cấp có tri thức từ cấp 4', () => {
    expect(troopSummonCost(1, 10).gold!).toBeGreaterThan(troopSummonCost(1, 1).gold!);
    expect(troopSummonCost(3, 20).knowledge).toBe(1);
    expect(troopUpgradeCost(0, 1)!.wood).toBeGreaterThan(0);
    expect(troopUpgradeCost(4, 1)!.stone).toBeGreaterThan(0);
    expect(troopUpgradeCost(4, 1)!.knowledge).toBeUndefined();
    expect(troopUpgradeCost(4, 4)!.knowledge).toBe(1);
    expect(troopUpgradeCost(4, TROOP_MAX_LEVEL)).toBeNull();
  });

  it('chỉ số lính không đổi theo cấp tướng', () => {
    const at = (level: number) => {
      const s = new BattleSim({ heroId: 'kael', level, seed: 1, drop: { x: 380, y: 450 }, enemies: [{ name: 'Bia', look: 'shadow', hpMult: 1e5, atkMult: 0, x: 470, y: 450 }] });
      s.summon(5);
      return s.troops[0];
    };
    expect(heroStats('kael', 60).hp).toBeGreaterThan(heroStats('kael', 1).hp);
    expect(at(60).maxHp).toBe(at(1).maxHp);
    expect(at(60).atk).toBe(at(1).atk);
  });

  it('cấp lính truyền vào trận làm lính trâu hơn và đánh đau hơn', () => {
    const run = (lv: number) => {
      const levels = Array(8).fill(1);
      levels[5] = lv;
      const s = new BattleSim({
        heroId: 'kael',
        level: 1,
        seed: 3,
        drop: { x: 200, y: 450 },
        troopLevels: levels,
        enemies: [{ name: 'Bia', look: 'shadow', hpMult: 1e5, atkMult: 0, x: 900, y: 450 }],
      });
      s.summon(5);
      const hp = s.troops[0].maxHp;
      s.run(6000);
      return { hp, enemyLoss: s.enemies()[0].maxHp - s.enemies()[0].hp };
    };
    const low = run(1);
    const high = run(15);
    expect(high.hp).toBeGreaterThan(low.hp);
    expect(high.enemyLoss).toBeGreaterThan(low.enemyLoss);
  });
});

describe('TroopManager', () => {
  it('nâng cấp trừ đúng tài nguyên và tăng cấp; thiếu tài nguyên thì không đổi', () => {
    const { data, resources, troops } = setup();
    data.resources = { gold: 0, wood: 0, stone: 0, knowledge: 0 };
    expect(troops.check(1).ok).toBe(false);
    expect(troops.upgrade(1)).toBe(false);
    expect(troops.level(1)).toBe(1);
    const cost = troops.check(1).cost!;
    resources.add(cost);
    expect(troops.upgrade(1)).toBe(true);
    expect(troops.level(1)).toBe(2);
    expect(data.army.levels.chienhau).toBe(2);
    expect(resources.all).toEqual({ gold: 0, wood: 0, stone: 0, knowledge: 0 });
  });

  it('trả giá triệu hồi theo cấp hiện tại', () => {
    const { data, resources, troops } = setup();
    data.resources = { gold: 1000, wood: 1000, stone: 1000, knowledge: 5 };
    troops.devSetLevel(6, 5);
    const cost = troops.summonCost(6);
    expect(troops.paySummon(6)).toBe(true);
    expect(resources.get('gold')).toBe(1000 - cost.gold!);
    data.resources = { gold: 0, wood: 0, stone: 0, knowledge: 0 };
    expect(troops.paySummon(6)).toBe(false);
  });

  it('ghi màn bảo vệ thành đã qua, không cho nhảy màn', () => {
    const { troops } = setup();
    expect(troops.maxPlayableStage).toBe(1);
    expect(troops.recordClear(3)).toBe(false);
    expect(troops.recordClear(1)).toBe(true);
    expect(troops.recordClear(1)).toBe(false);
    expect(troops.maxPlayableStage).toBe(2);
  });
});

describe('bản lưu quân đoàn', () => {
  it('bản v2 cũ chưa có mục army được thêm mặc định cấp 1', () => {
    const old = JSON.parse(JSON.stringify(createDefaultSave(0)));
    delete old.army;
    const fixed = sanitizeV2(old, 0)!;
    expect(fixed.army.bestStage).toBe(0);
    for (const id of TROOP_IDS) expect(fixed.army.levels[id]).toBe(1);
  });

  it('giá trị hỏng bị sửa, khoá lạ bị bỏ', () => {
    const raw = JSON.parse(JSON.stringify(createDefaultSave(0)));
    raw.army = { levels: { chienhau: 7, hoalong: 999, longve: -3, linhhau: 'x', ma: 5 }, bestStage: -2 };
    const fixed = sanitizeV2(raw, 0)!;
    expect(fixed.army.levels.chienhau).toBe(7);
    expect(fixed.army.levels.hoalong).toBe(TROOP_MAX_LEVEL);
    expect(fixed.army.levels.longve).toBe(1);
    expect(fixed.army.levels.linhhau).toBe(1);
    expect(fixed.army.levels).not.toHaveProperty('ma');
    expect(fixed.army.bestStage).toBe(0);
  });

  it('bản v1 chuyển sang có quân đoàn mặc định', () => {
    const save = migrateV1({ r: [1, 2, 3, 4], b: [] }, 0)!;
    expect(save.army.bestStage).toBe(0);
    expect(Object.keys(save.army.levels).sort()).toEqual([...ALL_TROOP_IDS].sort());
  });
});
