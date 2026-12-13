import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig, type BattleEvent } from '../src/battle/BattleSim';

type Hit = Extract<BattleEvent, { type: 'hit' }>;
type Heal = Extract<BattleEvent, { type: 'heroHeal' }>;

// Tam Quốc: Trường Thương (cận chiến), Liên Nỏ Thủ (đánh xa), Quân Sư (hồi máu).
const cfg = (seed = 4): BattleConfig => ({
  heroId: 'kael',
  level: 60,
  drop: { x: 300, y: 470 },
  enemies: [],
  enemyTroops: [
    { kind: 9, level: 10, x: 820, y: 430 },
    { kind: 10, level: 10, x: 900, y: 500 },
    { kind: 11, level: 10, x: 960, y: 460 },
  ],
  seed,
});

describe('lính địch', () => {
  it('lính địch là đối thủ, đánh tướng và hồi máu cho nhau', () => {
    const sim = new BattleSim(cfg());
    expect(sim.enemies().length).toBe(3);
    expect(sim.enemies().map((e) => e.troopKind)).toEqual([9, 10, 11]);
    const hero = sim.hero;
    hero.hp = hero.maxHp = 1e7;
    hero.atk = 30;
    sim.run(60_000);
    const hits = sim.log.filter((e): e is Hit => e.type === 'hit' && e.target === hero.id);
    const ids = sim.enemies().map((e) => e.id);
    // cả lính cận chiến lẫn đánh xa đều đánh trúng tướng
    expect(hits.some((h) => h.attacker === ids[0])).toBe(true);
    expect(hits.some((h) => h.attacker === ids[1])).toBe(true);
    // Quân Sư hồi máu cho đồng minh địch
    const heals = sim.log.filter((e): e is Heal => e.type === 'heroHeal' && ids.includes(e.unit) && e.amount > 0);
    expect(heals.length).toBeGreaterThan(0);
  });

  it('cùng seed thì cùng kết quả', () => {
    const a = new BattleSim(cfg(11));
    const b = new BattleSim(cfg(11));
    a.run(90_000);
    b.run(90_000);
    expect(a.result).toEqual(b.result);
    expect(a.log.length).toBe(b.log.length);
  });

  it('có lính địch mà không có quái thì không thêm đối thủ tập luyện', () => {
    const sim = new BattleSim({ ...cfg(), enemies: undefined });
    expect(sim.enemies().every((e) => e.troopKind !== null)).toBe(true);
  });

  it('hạ hết lính địch thì thắng', () => {
    const sim = new BattleSim(cfg());
    sim.hero.hp = sim.hero.maxHp = 1e7;
    sim.hero.atk = 1e6;
    sim.run(90_000);
    expect(sim.result?.outcome).toBe('victory');
  });
});
