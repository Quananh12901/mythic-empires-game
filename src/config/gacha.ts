/**
 * Giếng Ước: quay thưởng bằng vàng (Rương Vàng, nơi duy nhất có Dương Tiễn và Megumi), gỗ hoặc đá, và Chợ đổi tài nguyên.
 * Chỉ có số liệu, logic nằm ở `src/systems/GachaManager.ts`.
 */
import type { Resources } from '../core/types';
import { HEROES, type HeroId } from './heroes';
import type { RarityTier } from './rarity';

export type WishBoxId = 'wood' | 'stone' | 'gold';
export type WishRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface WishBoxDef {
  id: WishBoxId;
  name: string;
  /** Giá một lượt. Mười lượt trả đủ 10 lần giá này. */
  cost: Partial<Resources>;
  /** Tài nguyên còn lại (thưởng đổi chéo ở mức Thường). */
  other: 'wood' | 'stone';
  note: string;
  /** Rương có tướng riêng: Huyền thoại luôn ra tướng này và bảo hiểm đếm riêng (Rương Vàng: Megumi). */
  featured?: 'megumi';
  /** Tướng Thần thoại của rương, có bảo hiểm riêng. Rương không có thì không bao giờ ra bậc này. */
  mythic?: 'duongtien';
}

export const WISH_BOXES: Record<WishBoxId, WishBoxDef> = {
  wood: {
    id: 'wood',
    name: 'Rương Gỗ',
    cost: { wood: 1000 },
    other: 'stone',
    note: 'Mảnh tướng hay ra tướng Hoa Quả Sơn và Nguyệt Tộc.',
  },
  stone: {
    id: 'stone',
    name: 'Rương Đá',
    cost: { stone: 1000 },
    other: 'wood',
    note: 'Mảnh tướng hay ra tướng Long Tộc, Tam Quốc và Hoang Cổ.',
  },
  gold: {
    id: 'gold',
    name: 'Rương Vàng',
    cost: { gold: 1000 },
    other: 'wood',
    note: 'Chỉ rương này có Dương Tiễn và Megumi.',
    featured: 'megumi',
    mythic: 'duongtien',
  },
};

/** Mười lượt trả đúng 10 lần giá một lượt (10.000 gỗ hoặc đá), không giảm giá. */
export const TEN_PULL_PRICE_MULT = 10;

/** Trọng số trên tổng 100.000: Huyền thoại 10/100.000 = 0,01%, Thần thoại 1/100.000 = 0,001%. */
export const RARITY_WEIGHTS: Record<WishRarity, number> = {
  common: 61989,
  rare: 28000,
  epic: 10000,
  legendary: 10,
  mythic: 1,
};
export const RARITY_TOTAL = 100_000;

/** Trọng số của một độ hiếm ở một rương. Rương không có tướng Thần thoại thì phần của bậc đó gộp vào Phổ thông. */
export function rarityWeight(r: WishRarity, box: WishBoxId): number {
  if (WISH_BOXES[box].mythic) return RARITY_WEIGHTS[r];
  if (r === 'mythic') return 0;
  return RARITY_WEIGHTS[r] + (r === 'common' ? RARITY_WEIGHTS.mythic : 0);
}

/** Bảo hiểm: lượt thứ chừng này kể từ lần Huyền thoại trước chắc chắn ra Huyền thoại (cả lượt miễn phí). */
export const LEGENDARY_PITY = 300;
/** Bảo hiểm Thần thoại của Rương Vàng: lượt thứ chừng này kể từ lần ra trước chắc chắn ra Dương Tiễn. */
export const MYTHIC_PITY = 5000;

/** Tên theo năm bậc độ hiếm chung (config/rarity.ts): Phổ thông, Hiếm, Sử thi, Huyền thoại, Thần thoại. */
export const RARITY_LABEL: Record<WishRarity, string> = {
  common: 'Phổ thông',
  rare: 'Hiếm',
  epic: 'Sử thi',
  legendary: 'Huyền thoại',
  mythic: 'Thần thoại',
};

/** Đủ chừng này mảnh thì mở tướng không có độ hiếm cố định (tướng chính lên bậc dần từ Phổ thông). */
export const SHARDS_TO_UNLOCK = 50;
/** Tướng có độ hiếm cố định: càng hiếm càng cần nhiều mảnh. */
export const SHARDS_BY_RANK: Record<RarityTier, number> = { 1: 20, 2: 30, 3: 50, 4: 80, 5: 120 };

/** Số mảnh để mở một tướng. */
export function shardsToUnlock(id: HeroId): number {
  const rank = HEROES[id].rank;
  return rank ? SHARDS_BY_RANK[rank] : SHARDS_TO_UNLOCK;
}

/** Mảnh của tướng đã có đổi ngay thành XP cho tướng đó. */
export const XP_PER_SHARD = 20;
/** Mảnh tướng rơi ra thuộc phe hợp với rương này với xác suất này, còn lại chia đều mọi tướng. */
export const BOX_CIV_BIAS = 0.7;

/** Số câu trả lời đúng trong ngày để nhận một lượt miễn phí. */
export const FREE_SPIN_CORRECT = 5;

// ---------- Chợ đổi ----------

export interface MarketOfferDef {
  id: string;
  give: Partial<Resources>;
  get: Partial<Resources>;
}

/** Một lần đổi. Gỗ, đá đổi ra vàng bất lợi để gỗ đá vẫn có giá trị khi xây; vàng đổi ra gỗ, đá 100 lấy 200. */
export const MARKET_OFFERS: MarketOfferDef[] = [
  { id: 'wood_gold', give: { wood: 300 }, get: { gold: 100 } },
  { id: 'stone_gold', give: { stone: 300 }, get: { gold: 100 } },
  { id: 'wood_stone', give: { wood: 300 }, get: { stone: 150 } },
  { id: 'stone_wood', give: { stone: 300 }, get: { wood: 150 } },
  { id: 'gold_wood', give: { gold: 100 }, get: { wood: 200 } },
  { id: 'gold_stone', give: { gold: 100 }, get: { stone: 200 } },
];

/** Các mức số lần đổi trên giao diện. */
export const MARKET_TIMES = [1, 10] as const;
