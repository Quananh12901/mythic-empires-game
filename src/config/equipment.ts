/**
 * Trang bị đặc biệt: mỗi món mang một chiêu, gắn cho một tướng (Chủ tướng hoặc Phó tướng), mỗi tướng một món.
 * Gắn cho Chủ tướng: bấm nút trang bị (phím V) để dùng, bật Tự động thì tự dùng. Gắn cho Phó tướng: hồi xong là tự dùng.
 * Hồi chiêu dài (30 đến 90 giây), hiệu ứng ngắn hơn nhiều so với hồi chiêu.
 * Hiệu ứng nằm trong `config/counters.ts`.
 *
 * Mở bằng Bảo Khố trong Giếng Ước (quay bằng gỗ hoặc đá). Trùng thì lên sao (tối đa 5 sao), mỗi sao mạnh thêm.
 * Chỉ có số liệu ở đây; logic chọn mục tiêu ở `systems/itemSquad.ts`, quay ở `systems/EquipmentManager.ts`.
 */
import type { RarityTier } from './rarity';

export type ItemId =
  | 'hacnhatrao'
  | 'kimcanglinh'
  | 'loichuy'
  | 'camlo'
  | 'bangphach'
  | 'xadoctien'
  | 'mongbotieu'
  | 'chienco'
  | 'kimthuan'
  | 'phuonghoang';

/** Thứ tự hiện trên giao diện: Huyền thoại trước, rồi gây hại, rồi tăng sức. */
export const ITEM_IDS: readonly ItemId[] = [
  'hacnhatrao',
  'kimcanglinh',
  'mongbotieu',
  'phuonghoang',
  'loichuy',
  'bangphach',
  'xadoctien',
  'camlo',
  'chienco',
  'kimthuan',
];

export type ItemEffect = 'grievous' | 'exorcise' | 'stun' | 'slow' | 'sunder' | 'silence' | 'heal' | 'rally' | 'ward' | 'revive';

/** Chiêu đánh đối thủ, chiêu cho phe ta, hay hồi sinh. */
export function itemSide(e: ItemEffect): 'foe' | 'friend' | 'revive' {
  if (e === 'heal' || e === 'rally' || e === 'ward') return 'friend';
  if (e === 'revive') return 'revive';
  return 'foe';
}

export interface ItemDef {
  id: ItemId;
  name: string;
  /** Tên chiêu khi dùng. */
  skill: string;
  rarity: RarityTier;
  effect: ItemEffect;
  /** Hồi chiêu (ms) ở 1 sao. */
  cooldownMs: number;
  /** Hiệu ứng kéo dài (ms). */
  durationMs: number;
  /** Bán kính quanh tướng mang trang bị (chiều sâu nhân 1,3 như chiêu Phó tướng). */
  radius: number;
  maxTargets: number;
  /** Sát thương theo công của tướng mang (0 là không gây sát thương). */
  dmgMult: number;
  /** Hồi máu / khiên / máu khi hồi sinh, theo % máu tối đa. */
  pct?: number;
  /** Hồi máu chỉ dùng khi có đồng đội dưới ngưỡng máu này. */
  belowHp?: number;
  shikiFirst?: boolean;
  /** Ưu tiên đối thủ nhiều máu nhất (tướng, boss). */
  toughFirst?: boolean;
  /** Màu nhấn (CSS) và màu trong Phaser. */
  color: string;
  hex: number;
  /**
   * Hình tạm: mượn biểu tượng chiêu có sẵn, đổi màu bằng bộ lọc CSS `artFilter`.
   * Khi có hình riêng thì thay `icon` và bỏ `artFilter`.
   */
  icon: string;
  artFilter?: string;
  /** Khắc chế ai, hiện ở thẻ. */
  counters: string;
  desc: string;
}

const S = 1000;

export const ITEMS: Record<ItemId, ItemDef> = {
  hacnhatrao: {
    id: 'hacnhatrao',
    name: 'Hắc Nha Trảo',
    skill: 'Đoạn Huyết',
    rarity: 4,
    effect: 'grievous',
    cooldownMs: 40 * S,
    durationMs: 6 * S,
    radius: 380,
    maxTargets: 4,
    dmgMult: 1.5,
    toughFirst: true,
    color: '#9b6bff',
    hex: 0x9b6bff,
    icon: 'assets/heroes/kael/skill_balongtrao.webp',
    artFilter: 'hue-rotate(230deg) saturate(0.8)',
    counters: 'Kael hút máu, Diệp Phàm Khí Huyết, mọi kiểu hồi máu',
    desc: 'Cào tối đa 4 đối thủ (ưu tiên kẻ nhiều máu): 150% công và Trọng thương 6 giây, giảm 50% hồi máu kể cả hút máu. Hồi 40 giây.',
  },
  kimcanglinh: {
    id: 'kimcanglinh',
    name: 'Kim Cang Linh',
    skill: 'Phong Ấn Trừ Tà',
    rarity: 4,
    effect: 'exorcise',
    cooldownMs: 45 * S,
    durationMs: 8 * S,
    radius: 440,
    maxTargets: 5,
    dmgMult: 1.5,
    shikiFirst: true,
    color: '#ffd45c',
    hex: 0xffd45c,
    icon: 'assets/heroes/diepham/skill_thanhhu.webp',
    artFilter: 'saturate(1.4) brightness(1.1)',
    counters: 'Thức thần của Megumi, nhất là Mahoraga',
    desc: 'Rung chuông lên tối đa 5 đối thủ (ưu tiên thức thần): 150% công và Trừ tà 8 giây. Thức thần nhận gấp đôi sát thương, Thích Nghi của Mahoraga còn nửa tác dụng và không hồi máu. Hồi 45 giây.',
  },
  mongbotieu: {
    id: 'mongbotieu',
    name: 'Mộng Hồ Tiêu',
    skill: 'Khúc Nhạc Câm Lặng',
    rarity: 4,
    effect: 'silence',
    cooldownMs: 60 * S,
    durationMs: 4 * S,
    radius: 420,
    maxTargets: 3,
    dmgMult: 0.5,
    toughFirst: true,
    color: '#ff8fd0',
    hex: 0xff8fd0,
    icon: 'assets/heroes/chucuoi/skill_nguyetphu.webp',
    artFilter: 'hue-rotate(120deg) saturate(1.2)',
    counters: 'Tướng địch và boss dựa vào chiêu, Kael hóa rồng',
    desc: 'Thổi sáo lên tối đa 3 đối thủ (ưu tiên kẻ nhiều máu): 50% công và Câm lặng 4 giây, không dùng được chiêu, không biến hình. Hồi 60 giây.',
  },
  phuonghoang: {
    id: 'phuonghoang',
    name: 'Phượng Hoàng Vũ',
    skill: 'Niết Bàn',
    rarity: 4,
    effect: 'revive',
    cooldownMs: 90 * S,
    durationMs: 0,
    radius: 0,
    maxTargets: 1,
    dmgMult: 0,
    pct: 0.4,
    color: '#ff7a3d',
    hex: 0xff7a3d,
    icon: 'assets/heroes/lubu/skill_phuongthien.webp',
    artFilter: 'hue-rotate(-20deg) saturate(1.5)',
    counters: 'Trận dài, đối thủ hạ gục đồng đội',
    desc: 'Hồi sinh ngay một đồng đội vừa gục với 40% máu. Hồi 90 giây.',
  },
  loichuy: {
    id: 'loichuy',
    name: 'Lôi Chùy',
    skill: 'Chấn Lôi',
    rarity: 3,
    effect: 'stun',
    cooldownMs: 30 * S,
    durationMs: 2 * S,
    radius: 380,
    maxTargets: 3,
    dmgMult: 2,
    color: '#6fd0ff',
    hex: 0x6fd0ff,
    icon: 'assets/heroes/vanlong/skill_cuuthienloivu.webp',
    counters: 'Tướng lao vào áp sát, quái đông',
    desc: 'Giáng sét xuống 3 đối thủ gần nhất: 200% công và choáng 2 giây (boss không bị choáng). Hồi 30 giây.',
  },
  bangphach: {
    id: 'bangphach',
    name: 'Băng Phách Châu',
    skill: 'Hàn Băng',
    rarity: 3,
    effect: 'slow',
    cooldownMs: 35 * S,
    durationMs: 6 * S,
    radius: 400,
    maxTargets: 6,
    dmgMult: 0.8,
    color: '#9fe8ff',
    hex: 0x9fe8ff,
    icon: 'assets/heroes/vanlong/skill_thuytuc.webp',
    artFilter: 'hue-rotate(-20deg) brightness(1.2)',
    counters: 'Tướng chạy nhanh, quái đông',
    desc: 'Thả hơi băng lên tối đa 6 đối thủ: 80% công và làm chậm 6 giây. Hồi 35 giây.',
  },
  xadoctien: {
    id: 'xadoctien',
    name: 'Xà Độc Tiễn',
    skill: 'Phá Giáp',
    rarity: 3,
    effect: 'sunder',
    cooldownMs: 40 * S,
    durationMs: 8 * S,
    radius: 420,
    maxTargets: 4,
    dmgMult: 1,
    toughFirst: true,
    color: '#8fe08a',
    hex: 0x8fe08a,
    icon: 'assets/heroes/lubu/skill_vosong.webp',
    artFilter: 'hue-rotate(90deg)',
    counters: 'Boss và tướng giáp dày (Kael hóa rồng, Diệp Phàm Thánh Thể)',
    desc: 'Bắn tên độc vào tối đa 4 đối thủ (ưu tiên kẻ nhiều máu): 100% công và Phá giáp 8 giây, mất 30% phòng thủ. Hồi 40 giây.',
  },
  camlo: {
    id: 'camlo',
    name: 'Bình Cam Lộ',
    skill: 'Liên Hoa Cam Lộ',
    rarity: 3,
    effect: 'heal',
    cooldownMs: 50 * S,
    durationMs: 0,
    radius: 440,
    maxTargets: 6,
    dmgMult: 0,
    pct: 0.25,
    belowHp: 0.7,
    color: '#7cf2b0',
    hex: 0x7cf2b0,
    icon: 'assets/heroes/chucuoi/skill_hoithocayda.webp',
    artFilter: 'hue-rotate(40deg)',
    counters: 'Trận dài, đối thủ dồn sát thương',
    desc: 'Khi có đồng đội dưới 70% máu: hồi 25% máu tối đa cho tối đa 6 đồng đội quanh tướng mang (bị Trọng thương thì hồi ít hơn). Hồi 50 giây.',
  },
  chienco: {
    id: 'chienco',
    name: 'Chiến Cổ',
    skill: 'Trống Trận',
    rarity: 3,
    effect: 'rally',
    cooldownMs: 45 * S,
    durationMs: 8 * S,
    radius: 440,
    maxTargets: 8,
    dmgMult: 0,
    color: '#ff6b5a',
    hex: 0xff6b5a,
    icon: 'assets/heroes/lubu/skill_chienthan.webp',
    counters: 'Khi cần dồn sát thương nhanh',
    desc: 'Khi có đối thủ gần: đánh trống cho tối đa 8 đồng đội quanh tướng mang, gây thêm 25% sát thương và đánh nhanh hơn 20% trong 8 giây. Hồi 45 giây.',
  },
  kimthuan: {
    id: 'kimthuan',
    name: 'Kim Thuẫn',
    skill: 'Kim Quang Hộ Thể',
    rarity: 3,
    effect: 'ward',
    cooldownMs: 40 * S,
    durationMs: 6 * S,
    radius: 440,
    maxTargets: 6,
    dmgMult: 0,
    pct: 0.2,
    color: '#ffe39a',
    hex: 0xffe39a,
    icon: 'assets/heroes/kael/skill_longlan.webp',
    artFilter: 'hue-rotate(20deg) saturate(1.3)',
    counters: 'Boss tung chiêu lớn, đối thủ dồn sát thương',
    desc: 'Khi có đối thủ gần: phủ khiên bằng 20% máu tối đa cho tối đa 6 đồng đội quanh tướng mang, giữ 6 giây. Hồi 40 giây.',
  },
};

export const ITEM_MAX_STARS = 5;

/** Mỗi sao trên 1 sao: sát thương, hồi máu và khiên thêm 10%, hồi chiêu nhanh hơn 5%. */
export function itemPower(stars: number): { mult: number; cdMult: number } {
  const s = Math.min(ITEM_MAX_STARS, Math.max(1, Math.floor(stars))) - 1;
  return { mult: 1 + 0.1 * s, cdMult: 1 - 0.05 * s };
}

/** Lần dùng đầu tiên sau khi trận bắt đầu (ms): không cần chờ trọn một lần hồi. */
export const ITEM_FIRST_MS = 3000;

// ---------- Bảo Khố (quay) ----------

export type ItemBannerCurrency = 'wood' | 'stone';

/** Giá một lượt. Mười lượt trả đủ 10 lần. */
export const ITEM_PULL_COST = 1500;

/** Trọng số trên tổng 10.000 theo bậc độ hiếm. */
export const ITEM_RATES: Record<1 | 2 | 3 | 4, number> = {
  1: 5000,
  2: 3000,
  3: 1700,
  4: 300,
};
export const ITEM_RATE_TOTAL = 10_000;

/** Quay đủ chừng này lượt chưa ra Huyền thoại thì lượt đó chắc chắn ra. */
export const ITEM_PITY = 60;

/** Trang bị đã đủ 5 sao mà quay trùng thì đổi thành chừng này vàng. */
export const ITEM_MAXED_REFUND = { gold: 2000 } as const;
