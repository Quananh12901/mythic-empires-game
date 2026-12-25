import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { ALLY_KIT, HERO_SPACING, allyKitFor, spreadHeroes, subKitFor } from '../src/config/allyKit';
import { CHUCUOI_TUNING } from '../src/config/chucuoi';
import { SKILL_TUNING } from '../src/config/heroes';
import { LUBU_TUNING } from '../src/config/lubu';
import { VANLONG_TUNING } from '../src/config/vanlong';
import { WUKONG_TUNING } from '../src/config/wukong';
import { COMBO_CONFIG } from '../src/heroes/combo';
import { FIELD } from '../src/config/defense';
import { LANE_FIELD } from '../src/config/lane';

describe('Tướng đi cùng dùng đủ bộ chiêu', () => {
  it('mỗi tướng có 3 chiêu, chiêu mở theo cấp và chiêu cuối được ưu tiên trước', () => {
    for (const kit of Object.values(ALLY_KIT)) expect(kit.map((k) => k.slot).sort()).toEqual([1, 2, 3]);
    const high = allyKitFor('lubu', 100);
    expect(high.map((k) => k.slot)).toEqual([3, 2, 1]);
    const low = allyKitFor('lubu', 20);
    expect(low.some((k) => k.slot === 3)).toBe(false);
  });

  it('trong Đấu trường, tướng cấp cao tung cả chiêu 1, chiêu 2 và chiêu cuối', () => {
    const sim = new BattleSim({
      heroId: 'kael',
      level: 90,
      allies: [
        { heroId: 'lubu', level: 90 },
        { heroId: 'vanlong', level: 90 },
      ],
      drop: { x: 320, y: 470 },
      seed: 33,
    });
    sim.advance(250);
    const slots = new Set<number>();
    for (let step = 0; step < 400 && !sim.ended && slots.size < 3; step++) {
      sim.run(100);
      for (const ev of sim.consumeAllyEvents()) if (ev.type === 'assist' && ev.skillId && ev.slot) slots.add(ev.slot);
    }
    expect([...slots].sort()).toEqual([1, 2, 3]);
  });

  it('trong màn thủ thành, phó tướng cũng tung chiêu riêng của mình', () => {
    const sim = new DefenseSim({
      stage: 3,
      castleLevel: 5,
      commander: { heroId: 'kael', level: 80 },
      allies: [
        { heroId: 'diepham', level: 80 },
        { heroId: 'chucuoi', level: 80 },
      ],
      seed: 41,
    });
    const used = new Set<string>();
    const byHero = new Set<string>();
    for (let step = 0; step < 900 && !sim.ended && used.size < 4; step++) {
      sim.run(100);
      for (const ev of sim.consumeAllyEvents()) {
        if (ev.type !== 'assist' || !ev.skillId) continue;
        used.add(ev.skillId);
        byHero.add(ev.heroId);
      }
    }
    // Lãnh Địa Mặt Trăng của Chú Cuội đi cùng quét sạch đợt quái yếu rất nhanh, nên chỉ cần mỗi phó tướng
    // đều ra chiêu riêng và có ít nhất ba chiêu khác nhau.
    expect(byHero).toEqual(new Set(['diepham', 'chucuoi']));
    expect(used.size).toBeGreaterThanOrEqual(3);
  });

  it('các tướng đứng chồng lên nhau được đẩy giãn ra, tướng chính giữ nguyên chỗ', () => {
    const lead = { x: 500, y: 500, alive: true };
    const allies = [
      { x: 500, y: 500, alive: true },
      { x: 502, y: 501, alive: true },
      { x: 498, y: 499, alive: true },
    ];
    const bounds = { minX: 0, maxX: 2000, minY: 380, maxY: 620 };
    for (let i = 0; i < 60; i++) spreadHeroes(lead, allies, bounds);
    expect(lead).toEqual({ x: 500, y: 500, alive: true });
    const all = [lead, ...allies];
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const dx = Math.abs(all[i].x - all[j].x) / HERO_SPACING.x;
        const dy = Math.abs(all[i].y - all[j].y) / HERO_SPACING.y;
        expect(Math.max(dx, dy)).toBeGreaterThan(0.9);
      }
  });
});

describe('Sân Tử Thủ Vô Tận', () => {
  it('dài như sân Công Thành, quái ra từ cuối đường xa', () => {
    const sim = new DefenseSim({ mode: 'endless', stage: 1, castleLevel: 10, commander: { heroId: 'kael', level: 50 }, seed: 5 });
    expect(sim.fieldWidth).toBe(LANE_FIELD.width);
    let farthest = 0;
    for (let step = 0; step < 120 && !sim.ended; step++) {
      sim.run(100);
      for (const e of sim.enemies()) farthest = Math.max(farthest, e.x);
    }
    expect(farthest).toBeGreaterThan(FIELD.width + 500);
    const normal = new DefenseSim({ stage: 1, castleLevel: 10, commander: { heroId: 'kael', level: 50 }, seed: 5 });
    expect(normal.fieldWidth).toBe(FIELD.width);
  });

  it('chiêu của Phó tướng gây sát thương đúng mốc hình của tướng chính, nhịp cuối nằm trong thời gian ra đòn', () => {
    const at = (id: 'kael' | 'lubu' | 'wukong' | 'vanlong' | 'chucuoi', skill: string) => ALLY_KIT[id].find((k) => k.skillId === skill)!;
    expect(at('kael', 'thienlong').impactMs).toBe(SKILL_TUNING.thienlong.hitAt);
    expect(at('lubu', 'mathan').impactMs).toBe(LUBU_TUNING.mathan.slamAt);
    expect(at('wukong', 'dainao').impactMs).toBe(WUKONG_TUNING.dainao.hitAt);
    expect(at('chucuoi', 'caydalentrang').impactMs).toBe(CHUCUOI_TUNING.caydalentrang.ascendStartAt);
    expect(at('vanlong', 'cuuthienloivu').hits).toBe(VANLONG_TUNING.cuuthienloivu.strikes);
    const combo = at('kael', 'bachliet');
    expect(combo.impactMs + (combo.hits! - 1) * combo.hitGapMs!).toBe(COMBO_CONFIG.finisher.hitAt);
    for (const k of [...Object.values(ALLY_KIT).flat(), ...subKitFor({ heroId: 'kael', level: 100, dragon: true })])
      expect(k.impactMs + ((k.hits ?? 1) - 1) * (k.hitGapMs ?? 0), k.skillId).toBeLessThan(k.castMs);
  });
});
