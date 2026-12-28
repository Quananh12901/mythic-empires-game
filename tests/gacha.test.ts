import { describe, expect, it } from 'vitest';
import {
  FREE_SPIN_CORRECT,
  LEGENDARY_PITY,
  MYTHIC_PITY,
  RARITY_TOTAL,
  RARITY_WEIGHTS,
  rarityWeight,
  SHARDS_TO_UNLOCK,
  shardsToUnlock,
  WISH_BOXES,
  XP_PER_SHARD,
  type WishBoxId,
  type WishRarity,
} from '../src/config/gacha';
import { HEROES } from '../src/config/heroes';
import type { SaveData } from '../src/core/types';
import { HeroManager } from '../src/heroes/HeroManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { GachaManager, dayKey, rarityPercent, rollRarity, sanitizeGacha, wishHeroPool } from '../src/systems/GachaManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { applyCiv, createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';

const NOW = new Date(2026, 11, 14, 10).getTime();

/** Bộ số giả ngẫu nhiên lặp lại được. */
function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function setup(data: SaveData = createDefaultSave(NOW, 'hoaquason'), rng: () => number = seeded()) {
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => NOW);
  const heroes = new HeroManager(data, resources, buildings);
  const gacha = new GachaManager(data, resources, heroes, rng, () => NOW);
  return { data, resources, heroes, gacha };
}

describe('Giếng Ước', () => {
  it('Huyền thoại 0,01% ở mọi rương, tổng trọng số đủ 100%', () => {
    for (const box of Object.keys(WISH_BOXES) as WishBoxId[]) {
      const all = (Object.keys(RARITY_WEIGHTS) as WishRarity[]).map((r) => rarityWeight(r, box));
      expect(all.reduce((a, b) => a + b, 0), box).toBe(RARITY_TOTAL);
      expect(rarityPercent('legendary', box), box).toBeCloseTo(0.01, 6);
      expect(rarityPercent('epic', box), box).toBeCloseTo(10, 6);
    }
    expect(rollRarity(() => 0, 'wood')).toBe('legendary');
    expect(rollRarity(() => 0.00009, 'wood')).toBe('legendary');
    expect(rollRarity(() => 0.0001, 'wood')).toBe('epic');
    expect(rollRarity(() => 0.9999, 'wood')).toBe('common');
  });

  it('Thần thoại 0,001%, chỉ có ở Rương Vàng', () => {
    expect(rarityPercent('mythic', 'gold')).toBeCloseTo(0.001, 6);
    expect([rarityPercent('mythic', 'wood'), rarityPercent('mythic', 'stone')]).toEqual([0, 0]);
    expect(rollRarity(() => 0, 'gold')).toBe('mythic');
    expect(rollRarity(() => 0.000009, 'gold')).toBe('mythic');
    expect(rollRarity(() => 0.00001, 'gold')).toBe('legendary');
    expect(rollRarity(() => 0.0001, 'gold')).toBe('legendary');
    expect(rollRarity(() => 0.00012, 'gold')).toBe('epic');
  });

  it('không bao giờ rơi mảnh tướng độc quyền', () => {
    expect(wishHeroPool()).not.toContain('kael');
    expect(wishHeroPool().length).toBeGreaterThan(3);
  });

  it('quay một lượt trừ 1.000 gỗ, mười lượt trừ 10.000 và luôn có món Hiếm', () => {
    const { resources, gacha } = setup(undefined, () => 0.99);
    resources.add({ wood: 20000 });
    expect(gacha.costOf('wood', 1)).toEqual({ wood: 1000 });
    expect(gacha.costOf('stone', 10)).toEqual({ stone: 10000 });
    const wood = resources.get('wood');
    expect(gacha.spin('wood', 1)).toHaveLength(1);
    expect(resources.get('wood')).toBeLessThanOrEqual(wood - 1000);
    const ten = gacha.spin('wood', 10)!;
    expect(ten).toHaveLength(10);
    expect(ten.some((r) => r.rarity === 'epic' || r.rarity === 'legendary')).toBe(true);
  });

  it('thiếu tài nguyên thì không quay và không trừ gì', () => {
    const { resources, gacha } = setup();
    resources.spend({ stone: resources.get('stone') });
    expect(gacha.check('stone', 1).ok).toBe(false);
    expect(gacha.spin('stone', 1)).toBeNull();
    expect(resources.get('stone')).toBe(0);
  });

  it('không giới hạn lượt quay mỗi ngày, chỉ cần đủ tài nguyên', () => {
    const { resources, gacha } = setup();
    resources.add({ wood: 1e7 });
    for (let i = 0; i < 10; i++) expect(gacha.spin('wood', 10)).not.toBeNull();
    expect(gacha.spinsTodayCount()).toBe(100);
    expect(gacha.spin('wood', 1)).not.toBeNull();
  });

  it('Huyền thoại mở tướng phe khác, bản lưu giữ tướng đó dù khác phe', () => {
    // rng = 0: luôn Huyền thoại, luôn tướng đầu của nhóm hợp rương.
    const { data, heroes, gacha } = setup(createDefaultSave(NOW, 'hoaquason'), () => 0);
    data.resources.stone = 1000;
    const [r] = gacha.spin('stone', 1)!;
    expect(r.rarity).toBe('legendary');
    expect(r.reward.kind).toBe('shards');
    if (r.reward.kind !== 'shards') return;
    expect(r.reward.amount).toBe(SHARDS_TO_UNLOCK);
    expect(r.reward.unlocked).toBe(true);
    const hero = r.reward.hero;
    expect(heroes.get(hero)).toBeDefined();
    expect(data.gacha!.unlocked).toContain(hero);

    const back = sanitizeV2(JSON.parse(JSON.stringify(data)), NOW)!;
    expect(back.heroes.roster[hero]).toBeDefined();
    expect(applyCiv(back, 'hoaquason').heroes.roster[hero]).toBeDefined();
  });

  it('tướng càng hiếm càng cần nhiều mảnh, tướng chính vẫn 50 mảnh', () => {
    expect(['thanhsuong', 'nguumavuong', 'hangnga', 'nhaiti', 'giacatluong'].map((id) => shardsToUnlock(id as never))).toEqual([30, 50, 50, 80, 80]);
    for (const id of wishHeroPool()) if (!HEROES[id].rank) expect(shardsToUnlock(id), id).toBe(SHARDS_TO_UNLOCK);
  });

  it('Huyền thoại luôn cho đủ mảnh của đúng tướng rơi ra', () => {
    const pool = wishHeroPool();
    for (const [k, hero] of pool.entries()) {
      // Lần lượt: ra Huyền thoại, không ưu tiên phe hợp rương, rồi chọn tướng thứ k trong danh sách.
      const roll = [0, 0.99, (k + 0.5) / pool.length];
      const { data, resources, heroes, gacha } = setup(createDefaultSave(NOW, HEROES[hero].civ === 'hoaquason' ? 'longtoc' : 'hoaquason'), () => roll.shift() ?? 0.5);
      resources.add({ wood: 1000 });
      const [r] = gacha.spin('wood', 1)!;
      expect(r.reward).toMatchObject({ kind: 'shards', hero, amount: shardsToUnlock(hero), unlocked: true, xp: 0 });
      expect(heroes.get(hero)?.level).toBe(1);
      expect(data.gacha!.shards[hero]).toBeUndefined();
    }
  });

  it('mảnh gom dở của tướng 80 mảnh giữ được quá 50, bản lưu hỏng thì cắt về dưới mức mở', () => {
    expect(sanitizeGacha({ shards: { nhaiti: 72, thanhsuong: 72, lubu: 72 } }).shards).toEqual({ nhaiti: 72, thanhsuong: 29, lubu: 49 });
  });

  it('mảnh của tướng đã có đổi thành XP', () => {
    const { data, heroes, gacha } = setup(createDefaultSave(NOW, 'hoaquason'), () => 0);
    data.resources.stone = 2000;
    const [first] = gacha.spin('stone', 1)!;
    if (first.reward.kind !== 'shards') throw new Error('cần mảnh tướng');
    const hero = first.reward.hero;
    const xp = heroes.get(hero)!.xp;
    const [again] = gacha.spin('stone', 1)!;
    if (again.reward.kind !== 'shards') throw new Error('cần mảnh tướng');
    expect(again.reward.hero).toBe(hero);
    expect(again.reward.xp).toBe(SHARDS_TO_UNLOCK * XP_PER_SHARD);
    expect(heroes.get(hero)!.xp).toBe(xp + SHARDS_TO_UNLOCK * XP_PER_SHARD);
  });

  it('lượt miễn phí cần đủ câu đúng trong ngày và chỉ một lần', () => {
    const { data, gacha } = setup();
    expect(gacha.freeAvailable()).toBe(false);
    data.dailyQuests = { date: dayKey(NOW), learn: FREE_SPIN_CORRECT, build: 0, win: 0 };
    expect(gacha.freeAvailable()).toBe(true);
    const wood = data.resources.wood;
    expect(gacha.spinFree('wood')).toHaveLength(1);
    expect(data.resources.wood).toBeGreaterThanOrEqual(wood);
    expect(gacha.freeAvailable()).toBe(false);
    expect(gacha.spinFree('wood')).toBeNull();
  });

  it('sanitizeGacha bỏ tướng lạ, tướng độc quyền và số âm', () => {
    const g = sanitizeGacha({ shards: { wukong: 12, kael: 30, ghost: 5, lubu: -3 }, unlocked: ['lubu', 'kael', 'x', 'lubu'], spinsToday: 999, total: -1 });
    expect(g.shards).toEqual({ wukong: 12 });
    expect(g.unlocked).toEqual(['lubu']);
    expect(g.spinsToday).toBe(999);
    expect(g.total).toBe(0);
  });

  it('bản lưu cũ không có Giếng Ước vẫn mở được', () => {
    const old = createDefaultSave(NOW) as Partial<SaveData>;
    delete old.gacha;
    expect(sanitizeV2(JSON.parse(JSON.stringify(old)), NOW)!.gacha).toEqual(sanitizeGacha(undefined));
    const v1 = migrateV1({ r: [100, 100, 100, 1], b: [] }, NOW);
    expect(v1?.gacha?.unlocked).toEqual([]);
  });
});

describe('Chợ đổi', () => {
  it('đổi 300 gỗ lấy 100 vàng, đổi nhiều lần', () => {
    const { resources, gacha } = setup();
    resources.add({ wood: 3000 });
    const gold = resources.get('gold');
    const wood = resources.get('wood');
    expect(gacha.trade('wood_gold', 10)).toBe(true);
    expect(resources.get('wood')).toBe(wood - 3000);
    expect(resources.get('gold')).toBe(gold + 1000);
  });

  it('đổi 100 vàng lấy 200 gỗ hoặc 200 đá', () => {
    const { resources, gacha } = setup();
    resources.add({ gold: 1000 });
    const gold = resources.get('gold');
    const wood = resources.get('wood');
    const stone = resources.get('stone');
    expect(gacha.trade('gold_wood', 3)).toBe(true);
    expect(gacha.trade('gold_stone', 2)).toBe(true);
    expect(resources.get('gold')).toBe(gold - 500);
    expect(resources.get('wood')).toBe(wood + 600);
    expect(resources.get('stone')).toBe(stone + 400);
  });

  it('thiếu tài nguyên thì không đổi', () => {
    const { resources, gacha } = setup();
    resources.spend({ stone: resources.get('stone') });
    resources.add({ stone: 299 });
    expect(gacha.maxTrades('stone_wood')).toBe(0);
    expect(gacha.trade('stone_wood')).toBe(false);
    expect(resources.get('stone')).toBe(299);
    expect(gacha.trade('nope')).toBe(false);
  });

  it('bảo hiểm: lượt thứ LEGENDARY_PITY chưa ra Huyền thoại thì chắc chắn ra, rồi đếm lại', () => {
    const { data, resources, gacha } = setup(undefined, () => 0.99);
    data.gacha!.sinceLegendary = LEGENDARY_PITY - 3;
    expect(gacha.pityLeft()).toBe(3);
    resources.add({ wood: 10000 });
    const ten = gacha.spin('wood', 10)!;
    expect(ten.map((r) => r.rarity).indexOf('legendary')).toBe(2);
    expect(ten.filter((r) => r.rarity === 'legendary')).toHaveLength(1);
    expect(data.gacha!.sinceLegendary).toBe(7);
    expect(gacha.pityLeft()).toBe(LEGENDARY_PITY - 7);
  });

  it('ra Huyền thoại may mắn cũng đặt lại bảo hiểm; bản lưu cũ bắt đầu từ 0', () => {
    const { data, resources, gacha } = setup(undefined, () => 0);
    data.gacha!.sinceLegendary = 120;
    resources.add({ wood: 1000 });
    expect(gacha.spin('wood', 1)![0].rarity).toBe('legendary');
    expect(data.gacha!.sinceLegendary).toBe(0);
    expect(sanitizeGacha({ total: 50 }).sinceLegendary).toBe(0);
    expect(sanitizeGacha({ sinceLegendary: 99999 }).sinceLegendary).toBe(LEGENDARY_PITY - 1);
  });

  it('Rương Vàng: quay bằng vàng, bảo hiểm riêng 300 lượt luôn ra Megumi, mở được ở mọi phe', () => {
    const { data, resources, heroes, gacha } = setup(undefined, () => 0.99);
    expect(gacha.costOf('gold', 1)).toEqual({ gold: 1000 });
    expect(wishHeroPool()).not.toContain('megumi');
    expect(heroes.get('megumi')).toBeFalsy();
    // Đếm riêng: quay rương gỗ không làm đầy bảo hiểm Rương Vàng.
    data.gacha!.sinceLegendary = 100;
    data.gacha!.goldSinceLegendary = LEGENDARY_PITY - 2;
    expect(gacha.pityLeft('gold')).toBe(2);
    resources.add({ gold: 2000 });
    const a = gacha.spin('gold', 1)!;
    expect(a[0].rarity).not.toBe('legendary');
    const b = gacha.spin('gold', 1)!;
    expect(b[0].rarity).toBe('legendary');
    expect(b[0].reward).toMatchObject({ kind: 'shards', hero: 'megumi', unlocked: true });
    expect(heroes.get('megumi')).toBeTruthy();
    expect(data.gacha!.unlocked).toContain('megumi');
    expect(data.gacha!.goldSinceLegendary).toBe(0);
    expect(data.gacha!.sinceLegendary).toBe(100);
    // Lưu rồi mở lại: Megumi vẫn còn dù phe Hoa Quả Sơn.
    const again = sanitizeV2(JSON.parse(JSON.stringify(data)), NOW)!;
    expect(again.heroes.roster.megumi).toBeTruthy();
    expect(again.gacha!.goldSinceLegendary).toBe(0);
    expect(sanitizeGacha({ goldSinceLegendary: 12 }).goldSinceLegendary).toBe(12);
  });
});

describe('Dương Tiễn ở Rương Vàng', () => {
  it('trúng Thần thoại thì có ngay trọn Dương Tiễn, bản lưu giữ được ở mọi phe', () => {
    const { data, resources, heroes, gacha } = setup(undefined, () => 0);
    expect(heroes.get('duongtien')).toBeFalsy();
    expect(wishHeroPool()).not.toContain('duongtien');
    resources.add({ gold: 1000 });
    data.gacha!.goldSinceMythic = 40;
    data.gacha!.goldSinceLegendary = 7;
    const [r] = gacha.spin('gold', 1)!;
    expect(r).toMatchObject({ rarity: 'mythic', reward: { kind: 'shards', hero: 'duongtien', amount: shardsToUnlock('duongtien'), unlocked: true, xp: 0 } });
    expect(heroes.get('duongtien')?.level).toBe(1);
    // Trúng Dương Tiễn không làm mất số lượt đã góp cho Megumi.
    expect([data.gacha!.goldSinceMythic, data.gacha!.goldSinceLegendary]).toEqual([0, 8]);
    const back = sanitizeV2(JSON.parse(JSON.stringify(data)), NOW)!;
    expect(back.heroes.roster.duongtien).toBeTruthy();
    expect(applyCiv(back, 'tamquoc').heroes.roster.duongtien).toBeTruthy();
  });

  it('bảo hiểm 5.000 lượt: đếm mọi lượt Rương Vàng, rương khác không tính', () => {
    expect(MYTHIC_PITY).toBe(5000);
    const { data, resources, heroes, gacha } = setup(undefined, () => 0.99);
    expect(gacha.mythicPityLeft()).toBe(5000);
    resources.add({ wood: 10_000, gold: 5_000_000 });
    gacha.spin('wood', 10);
    expect(gacha.mythicPityLeft()).toBe(5000);
    data.dailyQuests = { date: dayKey(NOW), learn: FREE_SPIN_CORRECT, build: 0, win: 0 };
    expect(gacha.spinFree('gold')![0].rarity).toBe('common');
    expect(gacha.mythicPityLeft()).toBe(4999);

    // Không may mắn lần nào: 5.000 lượt ra đúng một Dương Tiễn, ở lượt cuối.
    let spins = 1;
    let megumi = 0;
    while (gacha.mythicPityLeft() > 1) {
      const n = gacha.mythicPityLeft() > 10 ? 10 : 1;
      const got = gacha.spin('gold', n)!;
      spins += n;
      megumi += got.filter((r) => r.rarity === 'legendary').length;
      expect(got.some((r) => r.rarity === 'mythic')).toBe(false);
      if (n === 10) expect(got.some((r) => r.rarity === 'epic' || r.rarity === 'legendary')).toBe(true);
      resources.add({ gold: 10_000 });
    }
    expect(spins).toBe(4999);
    expect(megumi).toBe(Math.floor(4999 / LEGENDARY_PITY));
    expect(heroes.get('duongtien')).toBeFalsy();
    expect(gacha.spin('gold', 1)![0].rarity).toBe('mythic');
    expect(heroes.get('duongtien')).toBeTruthy();
    expect(gacha.mythicPityLeft()).toBe(5000);
  });

  it('hai bảo hiểm đến hạn cùng lúc: Dương Tiễn trước, Megumi ở lượt kế, mười lượt không thêm món Sử thi', () => {
    const { data, resources, gacha } = setup(undefined, () => 0.99);
    data.gacha!.goldSinceMythic = MYTHIC_PITY - 1;
    data.gacha!.goldSinceLegendary = LEGENDARY_PITY - 1;
    resources.add({ gold: 20_000 });
    const ten = gacha.spin('gold', 10)!.map((r) => r.rarity);
    expect(ten).toEqual(['mythic', 'legendary', ...Array(8).fill('common')]);
    data.gacha!.goldSinceMythic = MYTHIC_PITY - 10;
    expect(gacha.spin('gold', 10)!.map((r) => r.rarity)).toEqual([...Array(9).fill('common'), 'mythic']);
  });

  it('đã có Dương Tiễn thì lần sau đổi thành XP của tướng đó', () => {
    const { resources, heroes, gacha } = setup(undefined, () => 0);
    resources.add({ gold: 2000 });
    gacha.spin('gold', 1);
    const [r] = gacha.spin('gold', 1)!;
    expect(r.reward).toMatchObject({ hero: 'duongtien', unlocked: false, xp: shardsToUnlock('duongtien') * XP_PER_SHARD });
    expect(heroes.get('duongtien')!.xp).toBe(shardsToUnlock('duongtien') * XP_PER_SHARD);
  });

  it('bản lưu cũ bắt đầu đếm từ 0, số quá lớn bị cắt về lượt kế tiếp', () => {
    expect(sanitizeGacha({ goldSinceLegendary: 120, total: 900 }).goldSinceMythic).toBe(0);
    expect(sanitizeGacha({ goldSinceMythic: 1234 }).goldSinceMythic).toBe(1234);
    expect(sanitizeGacha({ goldSinceMythic: 1e9 }).goldSinceMythic).toBe(MYTHIC_PITY - 1);
    expect(sanitizeGacha({ goldSinceMythic: 'x' }).goldSinceMythic).toBe(0);
  });
});
