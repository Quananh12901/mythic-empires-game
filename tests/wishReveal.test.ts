import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ITEM_IDS, ITEMS } from '../src/config/equipment';
import { SHARDS_TO_UNLOCK } from '../src/config/gacha';
import type { WishResult } from '../src/systems/GachaManager';
import { itemCard, wishCard } from '../src/ui/wish/cards';

const shards = (over: Partial<Extract<WishResult['reward'], { kind: 'shards' }>>): WishResult => ({
  rarity: 'epic',
  reward: { kind: 'shards', hero: 'vanlong', amount: 8, xp: 0, unlocked: false, ...over },
});

describe('thẻ của màn mở thưởng', () => {
  it('tài nguyên và XP hiện số lượng kèm tên', () => {
    expect(wishCard({ rarity: 'common', reward: { kind: 'resources', gain: { gold: 350 } } })).toMatchObject({ rarity: 1, title: '+350 vàng' });
    expect(wishCard({ rarity: 'rare', reward: { kind: 'heroXp', amount: 1200 } })).toMatchObject({ rarity: 2, title: '+1.200 XP tướng' });
  });

  it('mảnh tướng có thanh tích luỹ trước và sau lượt quay', () => {
    const card = wishCard(shards({ total: 20 }));
    expect(card.title).toBe('8 mảnh Vân Long');
    expect(card.bar).toEqual({ from: 12, to: 20, max: SHARDS_TO_UNLOCK });
    expect(card.sub).toBeUndefined();
  });

  it('tướng đã có thì báo số XP đổi được, không có thanh', () => {
    const card = wishCard(shards({ xp: 160 }));
    expect(card.sub).toContain('160 XP');
    expect(card.bar).toBeUndefined();
  });

  it('mở được tướng thì thẻ mang tên và tranh toàn thân của tướng', () => {
    const card = wishCard({ ...shards({ amount: 50, unlocked: true }), rarity: 'legendary' });
    expect(card).toMatchObject({ rarity: 4, title: 'Vân Long', tag: 'Tướng mới', full: true });
    expect(card.sub).toContain('Đủ mảnh');
    expect(existsSync(`public/${card.art}`)).toBe(true);
  });

  it('Dương Tiễn là thẻ Thần thoại, không nói tới mảnh vì tướng này chỉ ra trọn vẹn', () => {
    const card = wishCard({ ...shards({ hero: 'duongtien', amount: 120, unlocked: true }), rarity: 'mythic' });
    expect(card).toMatchObject({ rarity: 5, title: 'Dương Tiễn', tag: 'Tướng mới', full: true });
    expect(card.sub).not.toContain('mảnh');
  });

  it('trang bị: lần đầu ghi tên chiêu, trùng ghi số sao, đủ sao ghi tài nguyên đổi được', () => {
    const item = { rarity: 4 as const, kind: 'item' as const, id: 'kimcanglinh' as const };
    expect(itemCard({ ...item, isNew: true, stars: 1 })).toMatchObject({ tag: 'Mới', stars: 1, sub: ITEMS.kimcanglinh.skill });
    expect(itemCard({ ...item, isNew: false, stars: 3 })).toMatchObject({ tag: undefined, sub: 'Lên 3 sao' });
    expect(itemCard({ ...item, isNew: false, stars: 5, refund: { gold: 4000 } }).sub).toContain('4.000 vàng');
  });

  it('mọi trang bị và mọi rương đều có hình riêng', () => {
    const art = ITEM_IDS.map((id) => ITEMS[id].icon);
    expect(new Set(art).size).toBe(ITEM_IDS.length);
    for (const src of art) expect(existsSync(`public/${src}`), src).toBe(true);
    for (const chest of ['wood', 'stone', 'gold', 'vault']) {
      for (const state of ['closed', 'open']) expect(existsSync(`public/assets/wish/${chest}_${state}.webp`), `${chest} ${state}`).toBe(true);
    }
  });
});
