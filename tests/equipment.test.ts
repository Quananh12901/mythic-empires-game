import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { absorbWard, adaptedDamage, addWard, applyMark, COUNTERS, defFactor, exorciseDamageMult, healFactor, isSilenced, rallyAspd, rallyDamage } from '../src/config/counters';
import { ITEM_IDS, ITEM_MAX_STARS, ITEM_PITY, ITEM_PULL_COST, ITEM_RATE_TOTAL, ITEM_RATES, ITEMS, itemSide } from '../src/config/equipment';
import { heroRarity, RARITIES } from '../src/config/rarity';
import { HeroManager } from '../src/heroes/HeroManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { EquipmentManager, sanitizeEquipment } from '../src/systems/EquipmentManager';
import { ItemSquad, type ItemUnitLike, type ItemWorld } from '../src/systems/itemSquad';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';

const NOW = new Date(2026, 11, 20, 10).getTime();

function setup(rng: () => number = Math.random) {
  const data = createDefaultSave(NOW, 'longtoc');
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => NOW);
  const heroes = new HeroManager(data, resources, buildings);
  const eq = new EquipmentManager(data, resources, heroes, rng);
  return { data, resources, eq };
}

describe('Bậc độ hiếm', () => {
  it('tướng chính lên một bậc độ hiếm mỗi lần tiến hóa', () => {
    expect([1, 2, 3, 4, 5].map((t) => heroRarity(t).name)).toEqual(['Phổ thông', 'Hiếm', 'Sử thi', 'Huyền thoại', 'Thần thoại']);
    expect(Object.keys(RARITIES)).toHaveLength(5);
  });
});

describe('Dữ liệu trang bị', () => {
  it('10 món, bậc Sử thi hoặc Huyền thoại, hồi 30 đến 90 giây và hiệu ứng ngắn hơn nhiều', () => {
    expect(ITEM_IDS).toHaveLength(10);
    expect(new Set(ITEM_IDS.map((id) => ITEMS[id].effect)).size).toBe(10);
    for (const id of ITEM_IDS) {
      const d = ITEMS[id];
      expect([3, 4]).toContain(d.rarity);
      expect(d.cooldownMs).toBeGreaterThanOrEqual(30_000);
      expect(d.cooldownMs).toBeLessThanOrEqual(90_000);
      expect(d.durationMs).toBeLessThanOrEqual(d.cooldownMs / 4);
    }
  });
});

describe('Hiệu ứng', () => {
  it('Trọng thương, Trừ tà, Phá giáp, Câm lặng, Chiến ý, Khiên', () => {
    const u: ItemUnitLike = { id: 1, x: 0, y: 0, hp: 10, maxHp: 100, alive: true };
    applyMark(u, 'grievous', 1000);
    expect(healFactor(u, 500)).toBe(1 - COUNTERS.grievous.healCut);
    applyMark(u, 'exorcise', 1000);
    expect(healFactor(u, 500, true)).toBe(0);
    expect(exorciseDamageMult(u, 500, true)).toBe(2);
    expect(adaptedDamage(u, 500, 100, 20)).toBe(60);
    applyMark(u, 'sunder', 1000);
    expect(defFactor(u, 500)).toBeCloseTo(0.7);
    applyMark(u, 'silence', 1000);
    expect(isSilenced(u, 500)).toBe(true);
    expect(isSilenced(u, 1500)).toBe(false);
    applyMark(u, 'rally', 1000);
    expect(rallyDamage(u, 500)).toBeCloseTo(1.25);
    expect(rallyAspd(u, 500)).toBeCloseTo(1.2);
    addWard(u, 50, 1000, 0);
    expect(absorbWard(u, 30, 500)).toBe(0);
    expect(absorbWard(u, 30, 500)).toBe(10);
    expect(absorbWard(u, 30, 500)).toBe(30);
  });
});

type Fake = ItemUnitLike & { shiki?: boolean; boss?: boolean; stunnedUntil?: number; slowedUntil?: number };
const unit = (id: number, x: number, extra: Partial<Fake> = {}): Fake => ({ id, x, y: 0, hp: 5000, maxHp: 5000, alive: true, ...extra });

function fakeWorld(opts: { lead?: Fake; sub?: Fake; foes?: Fake[]; friends?: Fake[]; auto?: boolean; dead?: Fake[] }) {
  const world: ItemWorld<Fake> = {
    holder: (owner) => (owner === 'kael' && opts.lead ? { unit: opts.lead, atk: 100, lead: true } : owner === 'lubu' && opts.sub ? { unit: opts.sub, atk: 100, lead: false } : null),
    foes: () => opts.foes ?? [],
    friends: () => opts.friends ?? [],
    isShiki: (u) => !!u.shiki,
    isBoss: (u) => !!u.boss,
    hurt: (u, raw) => {
      const d = Math.round(raw * exorciseDamageMult(u, 0, !!u.shiki));
      u.hp -= d;
      return d;
    },
    stun: (u, until) => (u.stunnedUntil = until),
    slow: (u, until) => (u.slowedUntil = until),
    heal: (u, amount) => {
      const got = Math.min(u.maxHp - u.hp, Math.round(amount * healFactor(u, 0)));
      u.hp += got;
      return got;
    },
    revive: (pct) => {
      const d = opts.dead?.find((x) => !x.alive);
      if (!d) return null;
      d.alive = true;
      d.hp = Math.round(d.maxHp * pct);
      return { id: d.id, x: d.x, y: d.y, amount: d.hp };
    },
    auto: !!opts.auto,
  };
  return world;
}

describe('Trang bị trong trận (logic thuần)', () => {
  it('trang bị của Chủ tướng chỉ dùng khi bấm, của Phó tướng tự dùng', () => {
    const sq = new ItemSquad([
      { id: 'loichuy', stars: 1, owner: 'kael' },
      { id: 'bangphach', stars: 1, owner: 'lubu' },
    ]);
    const foes = [unit(10, 100), unit(11, 150)];
    const w = fakeWorld({ lead: unit(1, 0), sub: unit(2, 0), foes });
    const first = sq.tick(5000, w);
    expect(first.map((c) => c.item)).toEqual(['bangphach']);
    expect(foes[0].slowedUntil).toBe(5000 + ITEMS.bangphach.durationMs);
    expect(sq.trigger('kael', 5000).ok).toBe(true);
    expect(sq.tick(5100, w).map((c) => c.item)).toEqual(['loichuy']);
    expect(foes[0].stunnedUntil).toBe(5100 + ITEMS.loichuy.durationMs);
    // Đang hồi chiêu thì bấm không được.
    const again = sq.trigger('kael', 6000);
    expect(again.ok).toBe(false);
  });

  it('bật tự động thì trang bị Chủ tướng tự dùng; mỗi tướng chỉ một món', () => {
    const sq = new ItemSquad([
      { id: 'hacnhatrao', stars: 1, owner: 'kael' },
      { id: 'kimcanglinh', stars: 1, owner: 'kael' },
    ]);
    expect(sq.size).toBe(1);
    const foe = unit(10, 100);
    const casts = sq.tick(5000, fakeWorld({ lead: unit(1, 0), foes: [foe], auto: true }));
    expect(casts).toHaveLength(1);
    expect(healFactor(foe, 5000)).toBe(0.5);
  });

  it('Kim Cang Linh ưu tiên thức thần, đánh gấp đôi; Lôi Chùy không choáng boss', () => {
    const shiki = unit(11, 300, { shiki: true });
    const boss = unit(12, 50, { boss: true });
    const sq = new ItemSquad([
      { id: 'kimcanglinh', stars: 1, owner: 'lubu' },
      { id: 'loichuy', stars: 1, owner: 'kael' },
    ]);
    const casts = sq.tick(5000, fakeWorld({ lead: unit(1, 0), sub: unit(2, 0), foes: [boss, shiki], auto: true }));
    const bell = casts.find((c) => c.item === 'kimcanglinh')!;
    expect(bell.targets[0].id).toBe(11);
    expect(bell.targets[0].amount).toBe(300);
    expect(boss.stunnedUntil).toBeUndefined();
  });

  it('Bình Cam Lộ chỉ dùng khi có đồng đội dưới 70% máu', () => {
    const a = unit(1, 0, { hp: 4000 });
    const sq = new ItemSquad([{ id: 'camlo', stars: 1, owner: 'lubu' }]);
    expect(sq.tick(5000, fakeWorld({ sub: unit(2, 0), friends: [a] }))).toHaveLength(0);
    a.hp = 2000;
    const casts = sq.tick(5300, fakeWorld({ sub: unit(2, 0), friends: [a] }));
    expect(casts).toHaveLength(1);
    expect(a.hp).toBe(2000 + 1250);
  });

  it('Chiến Cổ và Kim Thuẫn chỉ dùng khi có đối thủ gần', () => {
    const f = unit(1, 0);
    const sq = new ItemSquad([
      { id: 'chienco', stars: 1, owner: 'lubu' },
      { id: 'kimthuan', stars: 1, owner: 'kael' },
    ]);
    expect(sq.tick(5000, fakeWorld({ lead: unit(3, 0), sub: unit(2, 0), friends: [f], auto: true }))).toHaveLength(0);
    const casts = sq.tick(5300, fakeWorld({ lead: unit(3, 0), sub: unit(2, 0), friends: [f], foes: [unit(9, 200)], auto: true }));
    expect(casts).toHaveLength(2);
    expect(rallyDamage(f, 5500)).toBeCloseTo(1.25);
    expect(f.wardHp).toBe(1000);
  });

  it('Phượng Hoàng Vũ hồi sinh đồng đội vừa gục với 40% máu', () => {
    const down = unit(5, 0, { alive: false, hp: 0 });
    const sq = new ItemSquad([{ id: 'phuonghoang', stars: 1, owner: 'lubu' }]);
    expect(sq.tick(5000, fakeWorld({ sub: unit(2, 0) }))).toHaveLength(0);
    const casts = sq.tick(5300, fakeWorld({ sub: unit(2, 0), dead: [down] }));
    expect(casts).toHaveLength(1);
    expect(down.alive).toBe(true);
    expect(down.hp).toBe(2000);
  });

  it('sao cao hồi chiêu nhanh hơn', () => {
    const s1 = new ItemSquad([{ id: 'loichuy', stars: 1, owner: 'kael' }]).status(0)[0];
    const s5 = new ItemSquad([{ id: 'loichuy', stars: 5, owner: 'kael' }]).status(0)[0];
    expect(s5.cooldownMs).toBeLessThan(s1.cooldownMs);
  });
});

describe('Bảo Khố', () => {
  it('tỉ lệ đủ 100%, một lượt 1.500 gỗ hoặc đá', () => {
    expect(Object.values(ITEM_RATES).reduce((a, b) => a + b, 0)).toBe(ITEM_RATE_TOTAL);
    const { resources, eq } = setup();
    resources.add({ wood: 50_000 });
    const wood = resources.get('wood');
    expect(eq.pull('wood', 1)).toHaveLength(1);
    expect(resources.get('wood')).toBeLessThanOrEqual(wood - ITEM_PULL_COST + 600);
  });

  it('thiếu tài nguyên thì không quay', () => {
    const { resources, eq } = setup();
    resources.spend({ stone: resources.get('stone') });
    expect(eq.pull('stone', 1)).toBeNull();
  });

  it('mười lượt luôn có trang bị Sử thi', () => {
    const { resources, eq } = setup(() => 0.99);
    resources.add({ wood: 50_000 });
    expect(eq.pull('wood', 10)!.some((p) => p.kind === 'item')).toBe(true);
    expect(eq.owned()).toHaveLength(1);
  });

  it(`${ITEM_PITY} lượt chưa ra Huyền thoại thì lượt đó chắc chắn ra`, () => {
    const { resources, eq } = setup(() => 0.99);
    resources.add({ stone: ITEM_PULL_COST * ITEM_PITY + 10_000 });
    let legend = 0;
    for (let i = 0; i < ITEM_PITY; i++) legend += eq.pull('stone', 1)!.filter((p) => p.rarity === 4).length;
    expect(legend).toBe(1);
  });

  it(`trùng thì lên sao, đủ ${ITEM_MAX_STARS} sao đổi ra vàng`, () => {
    const { resources, eq } = setup(() => 0);
    resources.add({ wood: 200_000 });
    for (let i = 0; i < ITEM_MAX_STARS; i++) eq.pull('wood', 1);
    const id = eq.owned()[0];
    expect(eq.stars(id)).toBe(ITEM_MAX_STARS);
    const gold = resources.get('gold');
    const p = eq.pull('wood', 1)![0];
    expect(p.kind === 'item' && p.refund).toBeTruthy();
    expect(resources.get('gold')).toBeGreaterThan(gold);
  });

  it('gắn, chuyển, tháo và bản lưu được làm sạch', () => {
    const { data, eq } = setup();
    data.equipment = sanitizeEquipment({ owned: { hacnhatrao: 2, chienco: 1, la: 3 }, gear: { kael: 'hacnhatrao', lubu: 'hacnhatrao', wukong: 'loichuy' }, sinceLegendary: 999 });
    expect(eq.itemOf('kael')).toBe('hacnhatrao');
    expect(eq.itemOf('lubu')).toBeNull();
    expect(eq.itemOf('wukong')).toBeNull();
    expect(eq.state.sinceLegendary).toBe(ITEM_PITY - 1);
    eq.equip('hacnhatrao', 'lubu');
    expect(eq.itemOf('kael')).toBeNull();
    expect(eq.holderOf('hacnhatrao')).toBe('lubu');
    eq.equip('chienco', 'lubu');
    expect(eq.itemOf('lubu')).toBe('chienco');
    expect(eq.holderOf('hacnhatrao')).toBeNull();
    expect(eq.equip('loichuy', 'kael')).toBe(false);
    expect(eq.specsFor(['kael', 'lubu'])).toEqual([{ id: 'chienco', stars: 1, owner: 'lubu' }]);
    const again = sanitizeV2(JSON.parse(JSON.stringify(data)), NOW);
    expect(again?.equipment?.gear).toEqual({ lubu: 'chienco' });
  });

  it('mọi món có phía tác dụng hợp lệ', () => {
    for (const id of ITEM_IDS) expect(['foe', 'friend', 'revive']).toContain(itemSide(ITEMS[id].effect));
  });
});

describe('Trang bị vào trận thật', () => {
  it('Đấu trường: Phó tướng tự dùng, Chủ tướng bấm V mới dùng', () => {
    const sim = new BattleSim({
      heroId: 'kael',
      level: 30,
      drop: { x: 700, y: 470 },
      allies: [{ heroId: 'lubu', level: 30 }],
      items: [
        { id: 'hacnhatrao', stars: 1, owner: 'kael' },
        { id: 'xadoctien', stars: 1, owner: 'lubu' },
      ],
    });
    const evs: BattleEvent[] = [];
    sim.on((e) => evs.push(e));
    sim.run(8000);
    const items = () => evs.filter((e) => e.type === 'item').map((e) => (e.type === 'item' ? e.item : ''));
    expect(items()).toContain('xadoctien');
    expect(items()).not.toContain('hacnhatrao');
    expect(sim.requestItem().ok).toBe(true);
    sim.run(2000);
    expect(items()).toContain('hacnhatrao');
    expect(sim.leadItem()?.readyIn).toBeGreaterThan(30_000);
  });

  it('Đối luyện không có trang bị', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 320, y: 470 }, duel: true, enemyHero: { heroId: 'kael', level: 30, x: 900, y: 470 }, items: [{ id: 'hacnhatrao', stars: 1, owner: 'kael' }] });
    expect(sim.itemStatus()).toHaveLength(0);
  });

  it('Ải Mahoraga: Kim Cang Linh gắn Trừ tà lên Mahoraga', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 90, enemyLevel: 60, drop: { x: 320, y: 470 }, taming: 'mahoraga', autoSkill: true, items: [{ id: 'kimcanglinh', stars: 1, owner: 'megumi' }] });
    sim.autoSkill = true;
    sim.run(8000);
    const boss = sim.enemies().find((u) => u.shiki === 'mahoraga');
    expect(boss?.exorciseUntil ?? 0).toBeGreaterThan(0);
  });

  it('Bảo vệ thành: tướng thống lĩnh bấm dùng, có sự kiện trang bị', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'kael', level: 60 }, items: [{ id: 'loichuy', stars: 1, owner: 'kael' }] });
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 120_000 && !s.ended; t += 100) {
      s.run(100);
      const it = s.leadItem();
      if (s.enemies().length && it?.readyIn === 0 && !it.pending) s.requestItem();
      evs.push(...s.consumeEvents());
      if (evs.some((e) => e.type === 'item')) break;
    }
    expect(evs.some((e) => e.type === 'item' && e.item === 'loichuy')).toBe(true);
  });
});
