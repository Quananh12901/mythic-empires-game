/**
 * Hộ tướng: tướng hỗ trợ một bậc cố định, phe nào cũng dùng được. Không ra sân như Phó tướng mà đứng sau Chủ tướng,
 * cứ hồi chiêu xong là tung một chiêu lên đối thủ quanh Chủ tướng (hoặc hồi máu phe ta).
 * Mỗi Hộ tướng mang một hiệu ứng khắc chế trong `config/counters.ts`.
 *
 * Mở bằng Đài Hộ Tướng (quay bằng gỗ hoặc đá). Trùng thì lên sao (tối đa 5 sao), mỗi sao mạnh thêm.
 * Chỉ có số liệu ở đây; logic chọn mục tiêu ở `systems/supportSquad.ts`, quay ở `systems/SupportManager.ts`.
 */
import type { RarityTier } from './rarity';

export type SupportId = 'loicong' | 'hacnha' | 'thanhlien' | 'phapminh';

export const SUPPORT_IDS: readonly SupportId[] = ['hacnha', 'phapminh', 'loicong', 'thanhlien'];

export type SupportEffect = 'stun' | 'grievous' | 'heal' | 'exorcise';

export interface SupportSkillDef {
  name: string;
  effect: SupportEffect;
  cooldownMs: number;
  /** Lần tung đầu tiên sau khi trận bắt đầu. */
  firstMs: number;
  /** Bán kính quanh Chủ tướng (đối thủ) hoặc quanh Chủ tướng (đồng đội được hồi). Chiều sâu nhân 1,3 như chiêu Phó tướng. */
  radius: number;
  maxTargets: number;
  /** Sát thương theo công của Chủ tướng (0 là không gây sát thương). */
  dmgMult: number;
  stunMs?: number;
  grievousMs?: number;
  exorciseMs?: number;
  /** Hồi theo % máu tối đa của mỗi đồng đội trong bán kính. */
  healPct?: number;
  /** Ưu tiên đánh thức thần trước. */
  shikiFirst?: boolean;
  /** Ưu tiên đối thủ nhiều máu nhất (tướng, boss) trước. */
  toughFirst?: boolean;
  desc: string;
}

export interface SupportHeroDef {
  id: SupportId;
  name: string;
  title: string;
  rarity: RarityTier;
  /** Vai trò, hiện ở thẻ. */
  role: string;
  /** Khắc chế ai, hiện ở thẻ. */
  counters: string;
  /** Màu nhấn (CSS) và màu trong Phaser. */
  color: string;
  hex: number;
  /**
   * Tranh tạm: mượn chân dung tướng có sẵn, đổi màu bằng bộ lọc CSS `artFilter`.
   * Khi có tranh riêng thì thay `portrait` và bỏ `artFilter`.
   */
  portrait: string;
  artFilter?: string;
  lore: string;
  skill: SupportSkillDef;
}

export const SUPPORT_HEROES: Record<SupportId, SupportHeroDef> = {
  hacnha: {
    id: 'hacnha',
    name: 'Hắc Nha',
    title: 'Sát Thủ Quạ Đen',
    rarity: 4,
    role: 'Giảm hồi máu',
    counters: 'Kael hút máu, Diệp Phàm Khí Huyết, mọi kiểu hồi máu',
    color: '#9b6bff',
    hex: 0x9b6bff,
    portrait: 'assets/heroes/lubu/portrait_t4.webp',
    artFilter: 'hue-rotate(230deg) saturate(0.7) brightness(0.8)',
    lore: 'Sát thủ đến từ rừng quạ. Móng vuốt tẩm độc làm vết thương không thể khép miệng.',
    skill: {
      name: 'Nha Trảo Đoạn Huyết',
      effect: 'grievous',
      cooldownMs: 7000,
      firstMs: 2000,
      radius: 360,
      maxTargets: 4,
      dmgMult: 0.8,
      grievousMs: 5000,
      toughFirst: true,
      desc: 'Mỗi 7 giây cào tối đa 4 đối thủ quanh Chủ tướng (ưu tiên kẻ nhiều máu): 80% công và Trọng thương 5 giây (giảm 50% hồi máu, kể cả hút máu).',
    },
  },
  phapminh: {
    id: 'phapminh',
    name: 'Pháp Minh',
    title: 'Thiền Sư Trừ Tà',
    rarity: 4,
    role: 'Khắc thức thần',
    counters: 'Thức thần của Megumi, nhất là Mahoraga',
    color: '#ffd45c',
    hex: 0xffd45c,
    portrait: 'assets/heroes/diepham/portrait_t3.webp',
    artFilter: 'hue-rotate(150deg) saturate(1.2)',
    lore: 'Thiền sư giữ chùa trên đỉnh mây. Một tiếng chuông của ông làm mọi tà linh hiện nguyên hình.',
    skill: {
      name: 'Kim Cang Phong Ấn',
      effect: 'exorcise',
      cooldownMs: 8000,
      firstMs: 2500,
      radius: 420,
      maxTargets: 5,
      dmgMult: 1,
      exorciseMs: 6000,
      shikiFirst: true,
      desc: 'Mỗi 8 giây đánh chuông lên tối đa 5 đối thủ (ưu tiên thức thần): 100% công và Trừ tà 6 giây. Thức thần bị Trừ tà nhận gấp đôi sát thương, Thích Nghi của Mahoraga chỉ còn nửa tác dụng và không hồi máu.',
    },
  },
  loicong: {
    id: 'loicong',
    name: 'Lôi Công',
    title: 'Búa Sấm Cửu Thiên',
    rarity: 3,
    role: 'Làm choáng',
    counters: 'Tướng lao vào áp sát, quái đông',
    color: '#6fd0ff',
    hex: 0x6fd0ff,
    portrait: 'assets/heroes/vanlong/portrait_t3.webp',
    artFilter: 'hue-rotate(40deg) saturate(1.3)',
    lore: 'Thần giữ búa sấm trên chín tầng trời. Mỗi nhát búa nện xuống làm đất trời rung chuyển.',
    skill: {
      name: 'Chấn Lôi Chùy',
      effect: 'stun',
      cooldownMs: 9000,
      firstMs: 3000,
      radius: 380,
      maxTargets: 3,
      dmgMult: 1.2,
      stunMs: 1500,
      desc: 'Mỗi 9 giây giáng sét xuống 3 đối thủ gần Chủ tướng nhất: 120% công và choáng 1,5 giây (boss không bị choáng).',
    },
  },
  thanhlien: {
    id: 'thanhlien',
    name: 'Thanh Liên',
    title: 'Tiên Nữ Sen Xanh',
    rarity: 3,
    role: 'Hồi máu',
    counters: 'Trận dài, đối thủ dồn sát thương',
    color: '#7cf2b0',
    hex: 0x7cf2b0,
    portrait: 'assets/heroes/chucuoi/portrait_t3.webp',
    artFilter: 'hue-rotate(80deg)',
    lore: 'Tiên nữ sinh ra từ đầm sen ngàn năm. Giọt cam lộ trên lá sen chữa lành mọi vết thương.',
    skill: {
      name: 'Liên Hoa Cam Lộ',
      effect: 'heal',
      cooldownMs: 10_000,
      firstMs: 4000,
      radius: 420,
      maxTargets: 6,
      dmgMult: 0,
      healPct: 0.1,
      desc: 'Mỗi 10 giây hồi 10% máu tối đa cho Chủ tướng và tối đa 5 đồng đội quanh đó (bị Trọng thương thì hồi ít hơn).',
    },
  },
};

export const SUPPORT_MAX_STARS = 5;
/** Số Hộ tướng mang theo mỗi trận. */
export const SUPPORT_SLOTS = 2;

/** Mỗi sao trên 1 sao: sát thương và hồi máu thêm 10%, hồi chiêu nhanh hơn 5%. */
export function supportPower(stars: number): { mult: number; cdMult: number } {
  const s = Math.min(SUPPORT_MAX_STARS, Math.max(1, Math.floor(stars))) - 1;
  return { mult: 1 + 0.1 * s, cdMult: 1 - 0.05 * s };
}

// ---------- Đài Hộ Tướng (quay) ----------

export type SupportBannerCurrency = 'wood' | 'stone';

/** Giá một lượt. Mười lượt trả đủ 10 lần. */
export const SUPPORT_PULL_COST = 1500;

/** Trọng số trên tổng 10.000 theo bậc độ hiếm. */
export const SUPPORT_RATES: Record<1 | 2 | 3 | 4, number> = {
  1: 5000,
  2: 3000,
  3: 1700,
  4: 300,
};
export const SUPPORT_RATE_TOTAL = 10_000;

/** Quay đủ chừng này lượt chưa ra Huyền thoại thì lượt đó chắc chắn ra. */
export const SUPPORT_PITY = 60;

/** Hộ tướng đã đủ 5 sao mà quay trùng thì đổi thành chừng này vàng. */
export const SUPPORT_MAXED_REFUND = { gold: 2000 } as const;
