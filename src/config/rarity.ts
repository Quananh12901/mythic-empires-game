/**
 * Năm bậc độ hiếm dùng chung cho tướng, trang bị đặc biệt và phần thưởng quay.
 *
 * - Tướng chính của nền văn minh khởi đầu ở Phổ thông và lên một bậc mỗi lần tiến hóa: bậc tiến hóa I là Phổ thông,
 *   bậc V là Thần thoại.
 * - Trang bị đặc biệt (config/equipment.ts) có một bậc cố định, không tiến hóa.
 *
 * File này không import gì để dùng được ở mọi nơi (giao diện, logic thuần, máy chủ).
 */

export type RarityTier = 1 | 2 | 3 | 4 | 5;

export interface RarityDef {
  tier: RarityTier;
  /** Tên hiện trên giao diện. */
  name: string;
  /** Màu chữ, viền thẻ (CSS). */
  css: string;
  /** Màu dùng trong Phaser. */
  hex: number;
}

export const RARITIES: Record<RarityTier, RarityDef> = {
  1: { tier: 1, name: 'Phổ thông', css: '#c9d1d9', hex: 0xc9d1d9 },
  2: { tier: 2, name: 'Hiếm', css: '#5bc4ff', hex: 0x5bc4ff },
  3: { tier: 3, name: 'Sử thi', css: '#c58bff', hex: 0xc58bff },
  4: { tier: 4, name: 'Huyền thoại', css: '#ffb347', hex: 0xffb347 },
  5: { tier: 5, name: 'Thần thoại', css: '#ff5d73', hex: 0xff5d73 },
};

export const RARITY_ORDER: readonly RarityTier[] = [1, 2, 3, 4, 5];

export function rarityOf(tier: number): RarityDef {
  const t = Math.min(5, Math.max(1, Math.floor(tier))) as RarityTier;
  return RARITIES[t];
}

/** Độ hiếm của tướng chính theo bậc tiến hóa hiện tại (1..5). */
export function heroRarity(evolutionTier: number): RarityDef {
  return rarityOf(evolutionTier);
}
