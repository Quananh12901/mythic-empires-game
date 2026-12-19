import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { adaptedDamage, applyMark, COUNTERS, exorciseDamageMult, healFactor } from '../src/config/counters';
import { heroRarity, RARITIES } from '../src/config/rarity';
import { SUPPORT_HEROES, SUPPORT_IDS, SUPPORT_MAX_STARS, SUPPORT_PITY, SUPPORT_PULL_COST, SUPPORT_RATE_TOTAL, SUPPORT_RATES } from '../src/config/supportHeroes';
import { HeroManager } from '../src/heroes/HeroManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';
import { sanitizeSupport, SupportManager } from '../src/systems/SupportManager';
import { SupportSquad, type SupportUnitLike, type SupportWorld } from '../src/systems/supportSquad';

const NOW = new Date(2026, 11, 19, 10).getTime();

function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function setup(rng: () => number = seeded()) {
  const data = createDefaultSave(NOW, 'longtoc');
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => NOW);
  const heroes = new HeroManager(data, resources, buildings);
  const sm = new SupportManager(data, resources, heroes, rng);
  return { data, resources, sm };
}

describe('Bậc độ hiếm', () => {
  it('tướng chính lên một bậc độ hiếm mỗi lần tiến hóa', () => {
    expect(heroRarity(1).name).toBe('Phổ thông');
    expect(heroRarity(2).name).toBe('Hiếm');
    expect(heroRarity(3).name).toBe('Sử thi');
    expect(heroRarity(4).name).toBe('Huyền thoại');
    expect(heroRarity(5).name).toBe('Thần thoại');
    expect(Object.keys(RARITIES)).toHaveLength(5);
  });

  it('bốn Hộ tướng đều ở bậc Sử thi hoặc Huyền thoại', () => {
    expect(SUPPORT_IDS).toHaveLength(4);
    for (const id of SUPPORT_IDS) expect([3, 4]).toContain(SUPPORT_HEROES[id].rarity);
    const effects = SUPPORT_IDS.map((id) => SUPPORT_HEROES[id].skill.effect).sort();
    expect(effects).toEqual(['exorcise', 'grievous', 'heal', 'stun']);
  });
});

describe('Hiệu ứng khắc chế', () => {
  it('Trọng thương cắt một nửa hồi máu, Trừ tà chặn hồi máu thức thần', () => {
    const u: SupportUnitLike = { id: 1, x: 0, y: 0, hp: 10, maxHp: 100, alive: true };
    expect(healFactor(u, 0)).toBe(1);
    applyMark(u, 'grievous', 1000);
    expect(healFactor(u, 500)).toBe(1 - COUNTERS.grievous.healCut);
    expect(healFactor(u, 1500)).toBe(1);
    applyMark(u, 'exorcise', 1000);
    expect(healFactor(u, 500, true)).toBe(0);
    expect(exorciseDamageMult(u, 500, true)).toBe(2);
    expect(exorciseDamageMult(u, 500, false)).toBe(1);
    // Thích Nghi giảm 80 thì khi bị Trừ tà chỉ còn giảm 40.
    expect(adaptedDamage(u, 500, 100, 20)).toBe(60);
    expect(adaptedDamage(u, 1500, 100, 20)).toBe(20);
  });
});

/** Một sân giả cho SupportSquad. */
function fakeWorld(foes: (SupportUnitLike & { shiki?: boolean; boss?: boolean; stunnedUntil?: number })[], friends: SupportUnitLike[]) {
  const world: SupportWorld<SupportUnitLike> = {
    anchor: () => ({ x: 0, y: 0, atk: 100 }),
    foes: () => foes,
    friends: () => friends,
    isShiki: (u) => !!(u as { shiki?: boolean }).shiki,
    isBoss: (u) => !!(u as { boss?: boolean }).boss,
    hurt: (u, raw) => {
      const d = Math.round(raw * exorciseDamageMult(u, 0, !!(u as { shiki?: boolean }).shiki));
      u.hp -= d;
      return d;
    },
    stun: (u, until) => ((u as { stunnedUntil?: number }).stunnedUntil = until),
    heal: (u, amount) => {
      const got = Math.min(u.maxHp - u.hp, Math.round(amount * healFactor(u, 0)));
      u.hp += got;
      return got;
    },
  };
  return world;
}

const foe = (id: number, x: number, extra: object = {}): SupportUnitLike & { shiki?: boolean; boss?: boolean; stunnedUntil?: number } => ({ id, x, y: 0, hp: 5000, maxHp: 5000, alive: true, ...extra });

describe('Hộ tướng trong trận (logic thuần)', () => {
  it('chưa tới lượt đầu thì chờ, không có ai trong tầm thì giữ chiêu', () => {
    const sq = new SupportSquad([{ id: 'loicong', stars: 1 }]);
    const far = fakeWorld([foe(1, 5000)], []);
    expect(sq.tick(0, far)).toHaveLength(0);
    expect(sq.tick(SUPPORT_HEROES.loicong.skill.firstMs, far)).toHaveLength(0);
    const near = fakeWorld([foe(1, 100)], []);
    expect(sq.tick(SUPPORT_HEROES.loicong.skill.firstMs + 300, near)).toHaveLength(1);
  });

  it('Lôi Công choáng 3 đối thủ gần nhất, không choáng boss', () => {
    const foes = [foe(1, 100), foe(2, 150, { boss: true }), foe(3, 200), foe(4, 300)];
    const sq = new SupportSquad([{ id: 'loicong', stars: 1 }]);
    const casts = sq.tick(5000, fakeWorld(foes, []));
    expect(casts[0].targets.map((t) => t.id)).toEqual([1, 2, 3]);
    expect((foes[0] as { stunnedUntil?: number }).stunnedUntil).toBe(5000 + SUPPORT_HEROES.loicong.skill.stunMs!);
    expect((foes[1] as { stunnedUntil?: number }).stunnedUntil).toBeUndefined();
    expect(foes[0].hp).toBe(5000 - 120);
  });

  it('Hắc Nha gây Trọng thương, Pháp Minh ưu tiên thức thần và đánh gấp đôi', () => {
    const foes = [foe(1, 50), foe(2, 300, { shiki: true })];
    const sq = new SupportSquad([
      { id: 'hacnha', stars: 1 },
      { id: 'phapminh', stars: 1 },
    ]);
    const casts = sq.tick(5000, fakeWorld(foes, []));
    expect(casts.map((c) => c.support)).toEqual(['hacnha', 'phapminh']);
    expect(healFactor(foes[0], 5000)).toBe(0.5);
    const pm = casts[1];
    expect(pm.targets[0].id).toBe(2);
    expect(pm.targets[0].amount).toBe(200);
    expect(healFactor(foes[1], 5000, true)).toBe(0);
  });

  it('Thanh Liên hồi máu người yếu nhất trước, bị Trọng thương thì hồi ít hơn', () => {
    const a: SupportUnitLike = { id: 1, x: 0, y: 0, hp: 500, maxHp: 1000, alive: true };
    const b: SupportUnitLike = { id: 2, x: 50, y: 0, hp: 200, maxHp: 1000, alive: true };
    applyMark(b, 'grievous', 99_999);
    const casts = new SupportSquad([{ id: 'thanhlien', stars: 1 }]).tick(5000, fakeWorld([], [a, b]));
    expect(casts[0].targets.map((t) => t.id)).toEqual([2, 1]);
    expect(a.hp).toBe(600);
    expect(b.hp).toBe(250);
  });

  it('sao cao mạnh hơn và hồi chiêu nhanh hơn', () => {
    const s1 = new SupportSquad([{ id: 'loicong', stars: 1 }]).status(0)[0];
    const s5 = new SupportSquad([{ id: 'loicong', stars: 5 }]).status(0)[0];
    expect(s5.cooldownMs).toBeLessThan(s1.cooldownMs);
  });
});

describe('Đài Hộ Tướng', () => {
  it('tỉ lệ đủ 100%, một lượt 1.500 gỗ hoặc đá', () => {
    expect(Object.values(SUPPORT_RATES).reduce((a, b) => a + b, 0)).toBe(SUPPORT_RATE_TOTAL);
    const { resources, sm } = setup();
    resources.add({ wood: 50_000, stone: 50_000 });
    const wood = resources.get('wood');
    expect(sm.pull('wood', 1)).toHaveLength(1);
    expect(resources.get('wood')).toBeLessThanOrEqual(wood - SUPPORT_PULL_COST + 600);
    const stone = resources.get('stone');
    sm.pull('stone', 10);
    expect(resources.get('stone')).toBeLessThanOrEqual(stone - SUPPORT_PULL_COST * 10 + 6000);
  });

  it('thiếu tài nguyên thì không quay', () => {
    const { resources, sm } = setup();
    resources.spend({ wood: resources.get('wood') });
    expect(sm.pull('wood', 1)).toBeNull();
  });

  it('mười lượt luôn có Hộ tướng Sử thi, tự mang vào ô trống', () => {
    const { resources, sm } = setup(() => 0.99);
    resources.add({ wood: 50_000 });
    const res = sm.pull('wood', 10)!;
    expect(res.some((p) => p.kind === 'support')).toBe(true);
    expect(sm.owned().length).toBe(1);
    expect(sm.equippedSpecs()).toHaveLength(1);
  });

  it(`chưa ra Huyền thoại sau ${SUPPORT_PITY} lượt thì lượt đó chắc chắn ra`, () => {
    const { resources, sm } = setup(() => 0.99);
    resources.add({ stone: SUPPORT_PULL_COST * SUPPORT_PITY + 10_000 });
    let legend = 0;
    for (let i = 0; i < SUPPORT_PITY; i++) legend += sm.pull('stone', 1)!.filter((p) => p.rarity === 4).length;
    expect(legend).toBe(1);
  });

  it(`trùng thì lên sao, đủ ${SUPPORT_MAX_STARS} sao thì đổi ra vàng`, () => {
    const { data, resources, sm } = setup(() => 0);
    resources.add({ wood: 200_000 });
    for (let i = 0; i < SUPPORT_MAX_STARS; i++) sm.pull('wood', 1);
    const id = sm.owned()[0];
    expect(sm.stars(id)).toBe(SUPPORT_MAX_STARS);
    const gold = resources.get('gold');
    const p = sm.pull('wood', 1)![0];
    expect(p.kind === 'support' && p.refund).toBeTruthy();
    expect(resources.get('gold')).toBeGreaterThan(gold);
    expect(data.support?.owned[id]).toBe(SUPPORT_MAX_STARS);
  });

  it('mang, gỡ, đổi chỗ và bản lưu được làm sạch', () => {
    const { data, sm } = setup();
    data.support = sanitizeSupport({ owned: { hacnha: 2, phapminh: 1, la: 3 }, slots: ['hacnha', 'hacnha'], sinceLegendary: 999 });
    expect(sm.slots()).toEqual(['hacnha', null]);
    expect(sm.state.sinceLegendary).toBe(SUPPORT_PITY - 1);
    expect(sm.toggle('phapminh')).toBe(true);
    expect(sm.slots()).toEqual(['hacnha', 'phapminh']);
    sm.equip('phapminh', 0);
    expect(sm.slots()).toEqual(['phapminh', 'hacnha']);
    expect(sm.toggle('hacnha')).toBe(false);
    expect(sm.equippedSpecs()).toEqual([{ id: 'phapminh', stars: 1 }]);
    expect(sm.equip('loicong', 1)).toBe(false);
    const again = sanitizeV2(JSON.parse(JSON.stringify(data)), NOW);
    expect(again?.support?.owned).toEqual({ hacnha: 2, phapminh: 1 });
  });
});

describe('Hộ tướng vào trận thật', () => {
  it('Đấu trường: Hắc Nha và Pháp Minh đánh quái, gắn Trọng thương', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 700, y: 470 }, supports: [{ id: 'hacnha', stars: 1 }, { id: 'phapminh', stars: 1 }], autoSkill: true });
    const evs: BattleEvent[] = [];
    sim.on((e) => evs.push(e));
    sim.run(12_000);
    const casts = evs.filter((e) => e.type === 'support');
    expect(casts.length).toBeGreaterThan(0);
    expect(casts.some((e) => e.type === 'support' && e.support === 'hacnha')).toBe(true);
    expect(sim.supportStatus()).toHaveLength(2);
  });

  it('Đối luyện không có Hộ tướng', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 320, y: 470 }, duel: true, enemyHero: { heroId: 'kael', level: 30, x: 900, y: 470 }, supports: [{ id: 'hacnha', stars: 1 }] });
    expect(sim.supportStatus()).toHaveLength(0);
  });

  it('Ải Mahoraga: Pháp Minh Trừ tà làm Mahoraga không hồi máu', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 90, enemyLevel: 60, drop: { x: 320, y: 470 }, taming: 'mahoraga', autoSkill: true, supports: [{ id: 'phapminh', stars: 1 }] });
    sim.run(15_000);
    const boss = sim.enemies().find((u) => u.shiki === 'mahoraga');
    expect(boss).toBeDefined();
    expect(boss!.exorciseUntil ?? 0).toBeGreaterThan(0);
  });

  it('Bảo vệ thành: Hộ tướng tung chiêu quanh tướng thống lĩnh', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'kael', level: 60 }, supports: [{ id: 'loicong', stars: 1 }, { id: 'thanhlien', stars: 1 }] });
    s.setAutoSkill(true);
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 90_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    expect(evs.some((e) => e.type === 'support' && e.support === 'loicong')).toBe(true);
    expect(s.supportStatus()).toHaveLength(2);
  });
});
