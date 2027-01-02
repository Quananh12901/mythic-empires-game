import { COUNTERS } from './counters';
import { DUONGTIEN_TUNING } from './duongtien';
import { GIACAT_TUNING } from './giacatluong';
import { HANGNGA_TUNING } from './hangnga';
import { heroPortrait } from './heroArt';
import { KAEL } from './kael';
import { NGUU_TUNING } from './nguumavuong';
import { NHAITI_TUNING } from './nhaiti';
import { SUN } from './nhatthuc';
import { heroRarity, rarityOf, type RarityDef, type RarityTier } from './rarity';
import { THANHSUONG_TUNING } from './thanhsuong';
/**
 * Dữ liệu tướng. Mỗi tướng là một mục trong HEROES; thêm tướng mới chỉ cần thêm mục và ảnh,
 * không phải sửa hệ thống tiến cấp hay đấu trường.
 *
 * Giả định cân bằng (chưa chốt, chỉnh tại đây):
 * - Chỉ số tăng 6% chỉ số gốc mỗi cấp, nhân thêm hệ số bậc (bảng TIER_STAT_MULT).
 * - Mỗi câu học tập đúng cho 15 XP tướng (25% thêm mỗi mức khó). Đủ để lên cấp 10 sau khoảng 40 câu.
 * - Năng lượng: +4 mỗi đòn trúng, +2 khi bị đánh, +2 mỗi giây. Long Hóa không tốn năng lượng: Kael đánh để tích Long Huyết, đầy thì bấm vào Kael để hóa rồng (config/kael.ts).
 */

import type { CivId } from './civilizations';

export type HeroId =
  | 'kael'
  | 'wukong'
  | 'lubu'
  | 'chucuoi'
  | 'diepham'
  | 'vanlong'
  | 'megumi'
  | 'nguumavuong'
  | 'nhaiti'
  | 'giacatluong'
  | 'hangnga'
  | 'thanhsuong'
  | 'nhatthuc'
  | 'duongtien';
export type SkillKind = 'basic' | 'auto' | 'mobility' | 'shield' | 'passive' | 'active' | 'ultimate' | 'transform';

export interface SkillDef {
  id: string;
  name: string;
  unlockLevel: number;
  kind: SkillKind;
  /** Ảnh biểu tượng trong public/. */
  icon: string;
  description: string;
}

export interface HeroBaseStats {
  hp: number;
  atk: number;
  def: number;
  /** Khoảng cách giữa hai đòn đánh thường (ms) khi tốc đánh 100%. */
  attackInterval: number;
  /** Tốc độ chạy trong đấu trường (đơn vị đấu trường mỗi giây). */
  moveSpeed: number;
  /** Tầm đánh tay không. */
  range: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  /** Tên 5 bậc, bậc I đến V. */
  tierNames: string[];
  /** Cấp bắt đầu mỗi bậc. */
  tierLevels: number[];
  maxLevel: number;
  base: HeroBaseStats;
  skills: SkillDef[];
  portrait: (tier: number) => string;
  lore: string;
  /** Nền văn minh của tướng (config/civilizations.ts). Lính cùng nền văn minh đi theo tướng này. */
  civ: CivId;
  /** Danh hiệu, phẩm chất, vai trò, tính cách (hiện ở Đại sảnh). */
  epithet?: string;
  rarity?: string;
  role?: string;
  personality?: string;
  /**
   * Độ hiếm cố định theo sức mạnh của tướng (config/rarity.ts), không đổi khi tiến hóa. Tướng loại này chỉ có một bộ tranh
   * cho mọi bậc (`oneLook` trong config/heroArt.ts). Bỏ trống: độ hiếm lên theo bậc tiến hóa.
   */
  rank?: RarityTier;
  /** Bậc đã có tranh riêng; bậc khác hiện ghi chú "đang dùng tranh tạm". Không khai báo nghĩa là đủ cả 5 bậc. */
  artTiers?: number[];
  /** Tướng dùng được ở mọi nền văn minh (Megumi): tài khoản nào cũng có sẵn, không theo phe đã chọn. */
  anyCiv?: boolean;
  /**
   * Không tặng sẵn cho phe nào và không có mảnh trong rương thường: chỉ mở nguyên tướng bằng Rương Vàng ở Giếng Ước
   * (Megumi, Dương Tiễn). Mở rồi thì phe nào cũng giữ được.
   */
  gachaOnly?: boolean;
  /** Không tặng sẵn khi chọn nền văn minh, phải gom mảnh hoặc quay trúng ở Giếng Ước. Rương nào cũng có mảnh của tướng này. */
  wishOnly?: boolean;
  /** Chỉ chiêu mộ bằng chiến thắng trên sân làng. */
  bossOnly?: boolean;
  /** Cấp lúc mới về đội. Bỏ trống là cấp 1. */
  startLevel?: number;
}

/** Tướng phải quay ở Giếng Ước mới có, không tặng sẵn khi chọn nền văn minh. */
export const mustWish = (id: HeroId): boolean => !!(HEROES[id].gachaOnly || HEROES[id].wishOnly);

/** Cấp tối đa của tướng. Không liên quan đến cấp tối đa công trình. */
export const HERO_MAX_LEVEL = 100;
export const HERO_TIER_LEVELS = [1, 21, 41, 61, 81];
export const TIER_STAT_MULT = [1, 1.15, 1.32, 1.52, 1.75];
export const STAT_GROWTH_PER_LEVEL = 0.06;
export const TEAM_SIZE = 5;

const KAEL_DIR = 'assets/heroes/kael';
const WUKONG_DIR = 'assets/heroes/wukong';
const LUBU_DIR = 'assets/heroes/lubu';
const CHUCUOI_DIR = 'assets/heroes/chucuoi';
const DIEPHAM_DIR = 'assets/heroes/diepham';
const VANLONG_DIR = 'assets/heroes/vanlong';
const MEGUMI_DIR = 'assets/heroes/megumi';
const NGUU_DIR = 'assets/heroes/nguumavuong';
const NHAITI_DIR = 'assets/heroes/nhaiti';
const GIACAT_DIR = 'assets/heroes/giacatluong';
const HANGNGA_DIR = 'assets/heroes/hangnga';
const THANHSUONG_DIR = 'assets/heroes/thanhsuong';
const NHATTHUC_DIR = 'assets/heroes/nhatthuc';
const DUONGTIEN_DIR = 'assets/heroes/duongtien';

/** Số trong mô tả chiêu của các tướng một bộ tranh lấy thẳng từ tệp số liệu, để chỉnh cân bằng không phải sửa chữ. */
const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const sec = (ms: number) => num(ms / 1000);
const pct = (frac: number) => `${num(frac * 100)}%`;

export const HEROES: Record<HeroId, HeroDef> = {
  kael: {
    id: 'kael',
    name: 'Kael',
    title: 'Thái Cổ Long Quyền',
    civ: 'longtoc',
    tierNames: ['Bán Long', 'Long Quyền', 'Long Vương', 'Long Thần', 'Thái Cổ Long Quyền'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Nhịp 0,72 giây như Ngộ Không và Diệp Phàm (trước 0,9 giây, chậm nhất). Công hạ 80 → 72 để tổng sát thương
    // không vượt các tướng khác, vì Kael đã mạnh nhờ Bách Liệt Quyền. 22/12: máu 1200 → 1320, công 72 → 76, thủ 30 → 32
    // vì đấu tay đôi trước cấp 100 (chưa có Long Hóa) Kael đứng cuối bảng.
    base: { hp: 1320, atk: 76, def: 32, attackInterval: 720, moveSpeed: 175, range: 84 },
    portrait: (tier) => heroPortrait('kael', false, tier),
    lore: 'Võ sĩ mang huyết mạch rồng cổ. Mỗi lần thức tỉnh, vảy rồng lan rộng và nắm đấm nặng thêm.',
    skills: [
      {
        id: 'longquyen',
        name: 'Long Quyền',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${KAEL_DIR}/skill_longquyen.webp`,
        description: 'Đánh thường xen kẽ cú thọc tay trái và cú đấm thẳng tay phải.',
      },
      {
        id: 'bachliet',
        name: 'Bách Liệt Quyền',
        unlockLevel: 1,
        kind: 'active',
        icon: `${KAEL_DIR}/skill_bachliet.webp`,
        description: 'Bấm để dùng, hồi chiêu 5 giây. Địch còn cách một quãng thì Kael trượt tới ngay. Đánh 13 đòn trong 2,5 giây, đòn cuối là một cú Long Quyền.',
      },
      {
        id: 'longlan',
        name: 'Long Lân Hộ Thể',
        unlockLevel: 21,
        kind: 'shield',
        icon: `${KAEL_DIR}/skill_longlan.webp`,
        description: 'Khi máu dưới 70%, phủ vảy rồng tạo khiên chặn sát thương trong 6 giây.',
      },
      {
        id: 'huyetmach',
        name: 'Huyết Mạch Long Đế',
        unlockLevel: 41,
        kind: 'passive',
        icon: `${KAEL_DIR}/skill_huyetmach.webp`,
        description: 'Nội tại. Mỗi đòn trúng thêm 2% sát thương, tối đa 15 tầng. Đủ 15 tầng thì Long Huyết bùng phát: cú Long Quyền kết combo luôn chí mạng.',
      },
      {
        id: 'thienlong',
        name: 'Thiên Long Phá Giới',
        unlockLevel: 31,
        kind: 'ultimate',
        icon: `${KAEL_DIR}/skill_thienlong.webp`,
        description: 'Tuyệt kỹ. Gọi rồng vàng lao qua chiến trường, gây sát thương lớn lên mọi đối thủ phía trước.',
      },
      {
        id: 'baoquyen',
        name: 'Bão Quyền',
        unlockLevel: 61,
        kind: 'active',
        icon: `${KAEL_DIR}/skill_baoquyen.webp`,
        description: `Bấm để dùng, hồi chiêu ${sec(KAEL.storm.cooldown)} giây. Kael lao tới một kẻ địch, lướt quanh nó và đấm ${KAEL.storm.hits} cú từ ${KAEL.storm.hits} phía, lùi lại lấy đà rồi tung một cú đấm nổ làm choáng ${sec(KAEL.storm.stun)} giây mọi kẻ đứng gần. Trong lúc lướt, Kael không trúng đòn. Từ cấp 100, một lần Bão Quyền trúng đủ tích được ${KAEL.storm.hits * KAEL.blood.feed.storm + KAEL.blood.feed.blast}% Long Huyết.`,
      },
      {
        id: 'longmach',
        name: 'Long Mạch Tuần Hoàn',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${KAEL_DIR}/skill_huyetmach.webp`,
        description:
          'Nội tại. Mỗi đòn trúng giảm 0,2 giây hồi chiêu của Bách Liệt Quyền và Thiên Long Phá Giới (khi là rồng thì của Cuồng Long Loạn Vũ và Long Thần Truy Kích). Đòn của Bách Liệt Quyền, Bão Quyền, Cuồng Long Loạn Vũ, Long Thần Truy Kích và Pháp Tướng Quyền không tính. Khi Huyết Mạch đủ 15 tầng, Bách Liệt Quyền hồi xong ngay.',
      },
      {
        id: 'longhoa',
        name: 'Nguyên Thủy Long Hóa',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${KAEL_DIR}/skill_longhoa.webp`,
        description: `Nội tại. Đánh trúng, bị đánh và hạ địch đều tích Long Huyết. Đủ 100% thì bấm vào Kael (phím T) để hóa rồng: to gấp 1,8 lần, thêm 70% sát thương, 50% phòng thủ, 45% tốc đánh, chạy nhanh hơn 25%, hồi máu bằng 5% sát thương gây ra, và cả bộ chiêu đổi sang bộ của rồng. Dạng rồng không có giới hạn thời gian. Kael chỉ trở về hình người khi bạn bấm Pháp Tướng Quyền, khi gục hoặc khi hết trận.`,
      },
    ],
  },
  wukong: {
    id: 'wukong',
    name: 'Tôn Ngộ Không',
    title: 'Tề Thiên Đại Thánh',
    epithet: 'Tề Thiên Đại Thánh',
    rarity: 'Thần Thoại',
    role: 'Đấu sĩ cơ động',
    civ: 'hoaquason',
    personality: 'Ngông cuồng, tinh nghịch, nhanh nhẹn',
    tierNames: ['Thạch Hầu', 'Mỹ Hầu Vương', 'Tề Thiên Đại Thánh', 'Đại Thánh Náo Thiên Cung', 'Đấu Chiến Thắng Phật'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1130, atk: 88, def: 27, attackInterval: 720, moveSpeed: 185, range: 100 },
    portrait: (tier) => heroPortrait('wukong', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Khỉ đá nứt ra từ núi Hoa Quả, học phép bảy mươi hai biến, cầm gậy Như Ý quậy tung cả Thiên Cung. Đánh nhanh, lướt mây áp sát và gọi phân thân vây đối thủ.',
    skills: [
      {
        id: 'thanhau',
        name: 'Thần Hầu',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${WUKONG_DIR}/skill_thanhau.webp`,
        description: 'Đánh thường bằng gậy Như Ý: lấy đà, vụt mạnh rồi thu gậy.',
      },
      {
        id: 'candau',
        name: 'Cân Đẩu Vân',
        unlockLevel: 10,
        kind: 'mobility',
        icon: `${WUKONG_DIR}/skill_candau.webp`,
        description: 'Khi đối thủ ở xa, cưỡi mây lao tới rồi đáp xuống đánh một gậy mạnh. Hồi chiêu 6 giây.',
      },
      {
        id: 'hoanhan',
        name: 'Hỏa Nhãn Kim Tinh',
        unlockLevel: 21,
        kind: 'passive',
        icon: `${WUKONG_DIR}/skill_hoanhan.webp`,
        description: 'Nội tại. Nhìn thấu ảo ảnh: gây thêm 20% sát thương lên đối thủ bóng, 15% đòn đánh chí mạng gấp 1,8.',
      },
      {
        id: 'bienhoa',
        name: 'Thất Thập Nhị Biến',
        unlockLevel: 41,
        kind: 'auto',
        icon: `${WUKONG_DIR}/skill_bienhoa.webp`,
        description: 'Tự dùng khi hết hồi chiêu: hóa lốc vàng, né mọi đòn trong lúc xoay, đánh 4 nhịp quanh mình rồi nện xuống đất.',
      },
      {
        id: 'phanthan',
        name: 'Phân Thân Thuật',
        unlockLevel: 1,
        kind: 'active',
        icon: `${WUKONG_DIR}/skill_phanthan.webp`,
        description: 'Tiêu 50 năng lượng, nhổ lông gọi 5 phân thân đánh cùng trong 8 giây.',
      },
      {
        id: 'dainao',
        name: 'Đại Náo Thiên Cung',
        unlockLevel: 100,
        kind: 'ultimate',
        icon: `${WUKONG_DIR}/skill_dainao.webp`,
        description: 'Tuyệt kỹ. Đủ 100 năng lượng thì bấm để gọi mây vàng và 3 phân thân trong 12 giây, rồi giáng gậy khổng lồ lên mọi đối thủ.',
      },
    ],
  },
  lubu: {
    id: 'lubu',
    name: 'Lữ Bố',
    title: 'Chiến Thần Vô Song',
    epithet: 'Phi Tướng Chiến Thần',
    rarity: 'Thần Thoại',
    role: 'Chiến thần đột kích',
    civ: 'tamquoc',
    personality: 'Kiêu hùng, dũng mãnh, áp đảo vạn quân',
    tierNames: ['Võ Sinh Tịnh Châu', 'Phi Tướng Quân', 'Ôn Hầu Vô Song', 'Chiến Thần Xích Thố', 'Ma Thần Lữ Bố'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1280, atk: 92, def: 32, attackInterval: 820, moveSpeed: 165, range: 96 },
    portrait: (tier) => heroPortrait('lubu', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Chiến tướng mạnh nhất thời Tam Quốc, tay cầm Phương Thiên Họa Kích tung hoành giữa vạn quân. Đột kích xuyên tuyến, chém sóng trăng khuyết lửa thiêu đốt và giáng đòn Ma Thần làm choáng toàn bộ quân thù.',
    skills: [
      {
        id: 'phuongthien',
        name: 'Phương Thiên Họa Kích',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${LUBU_DIR}/skill_phuongthien.webp`,
        description: 'Đánh thường quét Phương Thiên Họa Kích uy lực về phía trước.',
      },
      {
        id: 'xichtho',
        name: 'Xích Thố Đột Kích',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${LUBU_DIR}/skill_xichtho.webp`,
        description: 'Chiêu 1 chủ động. Lao nhanh về phía trước đâm xuyên Phương Thiên Họa Kích, gây sát thương lớn và đẩy lùi nhẹ kẻ địch. Hồi chiêu 4 giây.',
      },
      {
        id: 'bavuong',
        name: 'Bá Vương Trảm',
        unlockLevel: 21,
        kind: 'active',
        icon: `${LUBU_DIR}/skill_bavuong.webp`,
        description: 'Chiêu 2 chủ động. Đứng trụ vung kích chém rộng phía trước, phóng sóng trăng khuyết lửa gây sát thương diện rộng và thiêu đốt kẻ địch trong 6 giây.',
      },
      {
        id: 'chienthan',
        name: 'Chiến Thần Giáp',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${LUBU_DIR}/skill_chienthan.webp`,
        description: 'Khi máu dưới 65%, bùng phát hộ giáp hắc hỏa chặn sát thương bằng 20% máu tối đa trong 5,5 giây.',
      },
      {
        id: 'mathan',
        name: 'Ma Thần Giáng Thế',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${LUBU_DIR}/skill_mathan.webp`,
        description: 'Chiêu 3 tuyệt kỹ (50 năng lượng). Tụ hắc-huyết khí, nhảy cao lên không trung rồi nện thẳng xuống mục tiêu, kích nổ cột huyết hỏa diện rộng và làm choáng địch 2,2 giây.',
      },
      {
        id: 'satthan',
        name: 'Sát Thần Chiến Ý',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${LUBU_DIR}/skill_vosong.webp`,
        description: 'Nội tại. Mỗi lần hạ một kẻ địch, Lữ Bố hồi 10 năng lượng và tăng 5% công, cộng dồn tối đa 5 lần trong trận.',
      },
      {
        id: 'vosong',
        name: 'Vô Song Bá Khí',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${LUBU_DIR}/skill_vosong.webp`,
        description: 'Nội tại thức tỉnh. Đòn đánh và kỹ năng của Lữ Bố xuyên 22% phòng thủ đối phương, đồng thời gây thêm 20% sát thương lên mục tiêu đang bị thiêu đốt hoặc choáng.',
      },
    ],
  },
  chucuoi: {
    id: 'chucuoi',
    name: 'Chú Cuội',
    title: 'Quảng Hàn Nguyệt Đế',
    epithet: 'Chủ Nhân Gốc Đa Thần',
    rarity: 'Thần Thoại',
    role: 'Đấu sĩ ánh trăng & Lãnh địa',
    civ: 'nguyettoc',
    personality: 'Điềm tĩnh, nhân hậu, uy nghiêm dưới trăng',
    tierNames: ['Tiều Phu Gốc Đa', 'Người Giữ Cây Thần', 'Nguyệt Ảnh Chiến Sĩ', 'Quảng Hàn Hộ Pháp', 'Nguyệt Đế Chú Cuội'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1160, atk: 84, def: 29, attackInterval: 760, moveSpeed: 175, range: 92 },
    portrait: (tier) => heroPortrait('chucuoi', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Người giữ rìu thần và gốc đa linh thiêng từ trần gian bay lên Quảng Hàn Cung. Lướt bóng trăng thanh thoát, phóng sóng lá đa khống chế và mở ra Lãnh Địa Mặt Trăng bao trùm cả chiến trường.',
    skills: [
      {
        id: 'nguyetphu',
        name: 'Nguyệt Phủ',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${CHUCUOI_DIR}/skill_nguyetphu.webp`,
        description: 'Đánh thường vung Nguyệt Phủ chém dứt khoát vào mục tiêu phía trước.',
      },
      {
        id: 'nguyetanh',
        name: 'Nguyệt Ảnh Lướt',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${CHUCUOI_DIR}/skill_nguyetanh.webp`,
        description: 'Chiêu 1 chủ động. Lướt nhanh về phía trước chém Nguyệt Phủ gây sát thương xuyên tuyến và tăng 40% tốc độ di chuyển trong 3,5 giây. Đòn đánh thường kế tiếp gây thêm 50% sát thương. Hồi chiêu 4 giây.',
      },
      {
        id: 'tramcanhda',
        name: 'Trảm Cành Đa',
        unlockLevel: 21,
        kind: 'active',
        icon: `${CHUCUOI_DIR}/skill_tramcanhda.webp`,
        description: 'Chiêu 2 chủ động. Vung rìu phóng sóng ánh trăng kèm lá đa vàng theo hình quạt, gây sát thương diện rộng và làm chậm 40% tốc độ của địch trong 3,5 giây.',
      },
      {
        id: 'hoithocayda',
        name: 'Hơi Thở Cây Đa',
        unlockLevel: 41,
        kind: 'passive',
        icon: `${CHUCUOI_DIR}/skill_hoithocayda.webp`,
        description: 'Nội tại. Linh khí cây đa thần giảm 12% sát thương nhận vào và mỗi đòn đánh thường thứ 3 hồi nhẹ 3,5% máu tối đa.',
      },
      {
        id: 'caydalentrang',
        name: 'Cây Đa Lên Trăng',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${CHUCUOI_DIR}/skill_caydalentrang.webp`,
        description: 'Chiêu 3 tuyệt kỹ (50 năng lượng). Bay lơ lửng mở Lãnh Địa Mặt Trăng trong 15 giây: kẻ địch giảm trọng lực (chậm 35% tốc chạy & tốc đánh, chịu sát thương ánh trăng mỗi giây), đồng minh hồi máu mỗi giây và tăng 25% tốc đánh.',
      },
      {
        id: 'quanghan',
        name: 'Quảng Hàn Thần Uy',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${CHUCUOI_DIR}/skill_quanghan.webp`,
        description: 'Nội tại thức tỉnh. Gây thêm 22% sát thương lên mục tiêu đang bị làm chậm hoặc nằm trong Lãnh Địa Mặt Trăng.',
      },
    ],
  },
  diepham: {
    id: 'diepham',
    name: 'Diệp Phàm',
    title: 'Hoang Cổ Thánh Thể',
    epithet: 'Thánh Thể Nghịch Thiên',
    rarity: 'Thần Thoại',
    role: 'Thánh Thể cận chiến',
    civ: 'hoangco',
    personality: 'Kiên định, trầm tĩnh, càng đánh càng mạnh',
    tierNames: ['Phàm Thể', 'Khổ Hải', 'Thánh Thể Tiểu Thành', 'Thánh Thể Đại Thành', 'Hoang Cổ Thánh Thể'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1220, atk: 85, def: 31, attackInterval: 720, moveSpeed: 172, range: 88 },
    portrait: (tier) => heroPortrait('diepham', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Tu sĩ mang thể chất cổ xưa bị trời đất phong ấn. Không thần binh, chỉ dựa vào đôi quyền và thân thể luyện đến cứng như thần kim. Khi máu vàng sôi trào, bóng thánh nhân hiện sau lưng và thân thể hoá Hoang Cổ Thánh Thể.',
    skills: [
      {
        id: 'thanhthequyen',
        name: 'Thánh Thể Quyền',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${DIEPHAM_DIR}/skill_thanhthequyen.webp`,
        description: 'Đánh thường là chuỗi 3 đấm luân phiên hai tay. Cú thứ 3 nặng tay và đẩy lùi kẻ địch.',
      },
      {
        id: 'hanhtubi',
        name: 'Hành Tự Bí',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${DIEPHAM_DIR}/skill_hanhtubi.webp`,
        description: 'Chiêu 1 chủ động. Lướt chớp nhoáng xuyên qua hàng địch, gây sát thương cho mọi kẻ trên đường. Bấm lại trong 2 giây sau khi lướt để lướt thêm lần nữa. Hồi chiêu 5 giây.',
      },
      {
        id: 'khihuyet',
        name: 'Khí Huyết Như Long',
        unlockLevel: 21,
        kind: 'passive',
        icon: `${DIEPHAM_DIR}/skill_khihuyet.webp`,
        description: 'Nội tại. Khi máu dưới 50%, mỗi đòn đánh hồi máu bằng 15% sát thương gây ra.',
      },
      {
        id: 'lucdao',
        name: 'Lục Đạo Luân Hồi Quyền',
        unlockLevel: 31,
        kind: 'active',
        icon: `${DIEPHAM_DIR}/skill_lucdao.webp`,
        description: 'Chiêu 2 chủ động. Đứng tại chỗ tung 6 cú đấm liên tiếp, mỗi cú bắn vòng xoáy năng lượng về phía trước. Cú cuối gộp thành luân bàn lớn nổ tung, hất tung và làm choáng 1,5 giây. Hồi chiêu 6,5 giây.',
      },
      {
        id: 'kimhuyet',
        name: 'Kim Huyết Bất Diệt',
        unlockLevel: 61,
        kind: 'shield',
        icon: `${DIEPHAM_DIR}/skill_kimhuyet.webp`,
        description: 'Nội tại. Mỗi trận một lần, khi gục thì máu vàng sôi trào, đứng dậy với 30% máu.',
      },
      {
        id: 'hienhoa',
        name: 'Hoang Cổ Thánh Thể Hiển Hóa',
        unlockLevel: 81,
        kind: 'transform',
        icon: `${DIEPHAM_DIR}/skill_hienhoa.webp`,
        description: 'Bấm để biến hình, bấm lại để trở về. Da hiện vân vàng, bóng thánh nhân khổng lồ hiện sau lưng. Khi biến hình: to gấp 1,4 lần, thêm 60% sát thương, thêm 40% phòng thủ, tốn 2 năng lượng mỗi 3 giây (không hồi năng lượng trong lúc này, hết năng lượng thì tự trở về), và đổi sang bộ chiêu Thánh Thể: mỗi cú đấm phóng sóng vàng, chiêu 1 Thánh Hư Đạp Bộ, chiêu 2 Lục Đạo Thánh Quyền Lâm.',
      },
    ],
  },
  vanlong: {
    id: 'vanlong',
    name: 'Vân Long',
    title: 'Cửu Thiên Thần Long',
    epithet: 'Rồng Mây Gọi Sấm',
    rarity: 'Thần Thoại',
    role: 'Pháp sư tầm xa',
    civ: 'longtoc',
    personality: 'Hiền hoà như nước, nổi giận như sấm',
    tierNames: ['Ấu Long', 'Tiểu Long', 'Thủy Long', 'Lôi Long', 'Thần Long'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Tầm xa nên máu và phòng thủ thấp hơn các tướng cận chiến, nhịp đánh chậm hơn một chút.
    base: { hp: 1180, atk: 84, def: 28, attackInterval: 800, moveSpeed: 160, range: 300 },
    portrait: (tier) => heroPortrait('vanlong', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Rồng phương Đông nở ra từ một viên ngọc trong mây. Lúc nhỏ chỉ phun được tia nước, lớn lên thân dài cuộn quanh mây sấm và gọi được mưa giông từ chín tầng trời.',
    skills: [
      {
        id: 'thuytuc',
        name: 'Thủy Tức',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${VANLONG_DIR}/skill_thuytuc.webp`,
        description: 'Đánh thường. Phun tia nước về đối thủ ở xa.',
      },
      {
        id: 'thuylongquyen',
        name: 'Thủy Long Quyển',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${VANLONG_DIR}/skill_thuylongquyen.webp`,
        description: 'Chiêu 1 chủ động. Gọi vòi nước xoáy trước mặt, gây sát thương 6 lần và kéo đối thủ lại gần. Hồi chiêu 6 giây.',
      },
      {
        id: 'longchau',
        name: 'Long Châu Lôi Kích',
        unlockLevel: 21,
        kind: 'active',
        icon: `${VANLONG_DIR}/skill_longchau.webp`,
        description: 'Chiêu 2 chủ động. Mỗi đòn trúng nạp một tầng sấm vào ngọc rồng, tối đa 10 tầng. Bấm để ngọc phóng sét nhảy qua tối đa 6 đối thủ; ngọc càng đầy sét càng mạnh. Hồi chiêu 7 giây.',
      },
      {
        id: 'vanlonghothe',
        name: 'Vân Long Hộ Thể',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${VANLONG_DIR}/skill_vanlonghothe.webp`,
        description: 'Khi máu dưới 60%, rồng cuộn mây che thân, chặn sát thương bằng 20% máu tối đa trong 6 giây.',
      },
      {
        id: 'cuuthienloivu',
        name: 'Cửu Thiên Lôi Vũ',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${VANLONG_DIR}/skill_cuuthienloivu.webp`,
        description: 'Chiêu 3 tuyệt kỹ (50 năng lượng). Gọi mây giông, mưa sấm trút 7 đợt xuống mọi đối thủ trên chiến trường, đợt cuối làm choáng 1 giây.',
      },
      {
        id: 'thanlongchiuy',
        name: 'Thần Long Chi Uy',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${VANLONG_DIR}/skill_thanlongchiuy.webp`,
        description: 'Nội tại. Đòn nước làm đối thủ ướt 4 giây. Sét đánh trúng đối thủ đang ướt gây thêm 30% sát thương.',
      },
    ],
  },
  megumi: {
    id: 'megumi',
    name: 'Megumi',
    title: 'Thập Chủng Ảnh Pháp',
    epithet: 'Người Gọi Bóng',
    rarity: 'Thần Thoại',
    role: 'Triệu hồi thuần',
    // Không thuộc phe nào và không tặng sẵn: chỉ mở bằng Rương Vàng ở Giếng Ước (`gachaOnly`).
    // Phe nào cũng dùng được khi đã mở. `civ` chỉ để xếp nhóm ở Đại sảnh.
    civ: 'nguyettoc',
    gachaOnly: true,
    personality: 'Ít nói, lạnh lùng, luôn tính trước một nước',
    tierNames: ['Học Sinh Chú Thuật', 'Người Gọi Bóng', 'Thuật Sư Cấp Hai', 'Chủ Nhân Thập Chủng', 'Ảnh Vương'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Bản thân yếu: máu và công thấp, đánh xa. Sức mạnh nằm ở thức thần (máu và công tính theo chỉ số này).
    base: { hp: 980, atk: 70, def: 22, attackInterval: 1100, moveSpeed: 170, range: 330 },
    portrait: (tier) => heroPortrait('megumi', false, tier),
    artTiers: [1, 2, 3, 4, 5],
    lore: 'Thừa kế Thập Chủng Ảnh Pháp: gọi thức thần từ chính cái bóng của mình. Mỗi thức thần phải được thu phục bằng một nghi lễ, và thức thần đã ngã xuống để lại sức mạnh cho những con còn lại.',
    skills: [
      {
        id: 'canhbong',
        name: 'Cầu Bóng',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${MEGUMI_DIR}/icon_basic.webp`,
        description: 'Đánh thường. Bắn một cầu bóng từ xa, sát thương thấp. Sức mạnh thật của Megumi nằm ở thức thần.',
      },
      {
        id: 'trieuhoi',
        name: 'Triệu Hồi',
        unlockLevel: 1,
        kind: 'active',
        icon: `${MEGUMI_DIR}/icon_summon.webp`,
        description:
          'Kết ấn gọi thức thần sẵn sàng kế tiếp ra sân. Có thể bấm từng thức thần ở thanh bóng để gọi đúng con mình muốn, bấm lại để thu về.',
      },
      {
        id: 'hieulenh',
        name: 'Hiệu Lệnh Bóng',
        unlockLevel: 21,
        kind: 'active',
        icon: `${MEGUMI_DIR}/icon_command.webp`,
        description: 'Mọi thức thần trên sân tung ngay chiêu riêng và đánh nhanh hơn 40% trong 5 giây.',
      },
      {
        id: 'daitrieuhoi',
        name: 'Đại Triệu Hồi',
        unlockLevel: 41,
        kind: 'ultimate',
        icon: `${MEGUMI_DIR}/icon_grand.webp`,
        description:
          'Tốn 60 năng lượng. Gọi Mahoraga nếu đã thu phục và đang sẵn sàng, rồi lấp đầy mọi ô còn trống. Mọi thức thần trên sân hồi 30% máu.',
      },
      {
        id: 'tranbong',
        name: 'Trấn Bóng',
        unlockLevel: 31,
        kind: 'active',
        icon: `${MEGUMI_DIR}/icon_channel.webp`,
        description:
          'Megumi đứng yên kết ấn, không giới hạn thời gian. Trong lúc đó mọi thức thần trên sân gây thêm 40% sát thương, đánh và chạy nhanh hơn 30%, hồi 2% máu mỗi giây. Di chuyển hoặc bấm lại để ngừng.',
      },
      {
        id: 'ketthua',
        name: 'Kế Thừa',
        unlockLevel: 1,
        kind: 'passive',
        icon: `${MEGUMI_DIR}/icon_totality.webp`,
        description:
          'Nội tại. Thức thần ở trên sân tới khi hết máu, hồi chiêu chỉ tính từ lúc nó ngã xuống. Mỗi thức thần ngã xuống cộng một tầng +15% công và +15% máu tối đa cho mọi thức thần (tối đa 5 tầng). Bấm lại nút thức thần đang trên sân để thu nó về bóng hồi máu.',
      },
      {
        id: 'ochuthuc',
        name: 'Ô Thức Thần',
        unlockLevel: 61,
        kind: 'passive',
        icon: `${MEGUMI_DIR}/icon_totality.webp`,
        description: 'Từ bậc IV, Megumi giữ được 3 thức thần cùng lúc trên sân (trước đó là 2). Gọi thêm khi đã đầy thì con ra sân sớm nhất bị thu về.',
      },
    ],
  },
  nguumavuong: {
    id: 'nguumavuong',
    name: 'Ngưu Ma Vương',
    title: 'Bình Thiên Đại Thánh',
    epithet: 'Chủ Động Ma Vân',
    rank: 3,
    wishOnly: true,
    role: 'Đỡ đòn',
    civ: 'hoaquason',
    personality: 'Cộc cằn nhưng trọng nghĩa, đã kết nghĩa là không bỏ nhau',
    tierNames: ['Ngưu Yêu', 'Ngưu Tướng', 'Ngưu Vương', 'Đại Lực Ma Vương', 'Bình Thiên Đại Thánh'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Máu và phòng thủ cao nhất trong các tướng, bù lại đánh chậm và chạy chậm.
    base: { hp: 1440, atk: 74, def: 37, attackInterval: 860, moveSpeed: 160, range: 92 },
    portrait: (tier) => heroPortrait('nguumavuong', false, tier),
    lore: 'Anh cả của bảy yêu vương kết nghĩa, Ngộ Không là em út. Da dày như sắt nguội, cây côn sắt nặng cả nghìn cân. Ra trận lúc nào cũng đứng trước anh em.',
    skills: [
      {
        id: 'honthietcon',
        name: 'Hỗn Thiết Côn',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${NGUU_DIR}/skill_honthietcon.webp`,
        description: `Đánh thường. Quét côn sắt thành vòng rộng. Kẻ đứng sát mục tiêu chịu ${pct(NGUU_TUNING.basic.cleaveMult)} sát thương.`,
      },
      {
        id: 'manngu',
        name: 'Man Ngưu Xung Trận',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${NGUU_DIR}/skill_manngu.webp`,
        description: `Chiêu 1 chủ động. Cúi đầu húc thẳng tới trước, đẩy mọi kẻ trên đường đi theo rồi làm choáng ${sec(NGUU_TUNING.manngu.stunMs)} giây. Không đẩy được boss. Hồi chiêu ${sec(NGUU_TUNING.manngu.cooldown)} giây.`,
      },
      {
        id: 'binhthienhong',
        name: 'Bình Thiên Hống',
        unlockLevel: 21,
        kind: 'active',
        icon: `${NGUU_DIR}/skill_binhthienhong.webp`,
        description: `Chiêu 2 chủ động. Gầm lên, ép kẻ địch xung quanh quay sang đánh mình ${sec(NGUU_TUNING.binhthienhong.tauntMs)} giây. Trong ${sec(NGUU_TUNING.binhthienhong.guardMs)} giây, Ngưu Ma Vương giảm ${pct(NGUU_TUNING.binhthienhong.guardCut)} sát thương nhận vào và dội đòn lại kẻ đánh mình. Hồi chiêu ${sec(NGUU_TUNING.binhthienhong.cooldown)} giây.`,
      },
      {
        id: 'thietnguugiap',
        name: 'Thiết Ngưu Giáp',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${NGUU_DIR}/skill_thietnguugiap.webp`,
        description: `Khi máu dưới ${pct(NGUU_TUNING.thietnguugiap.hpThreshold)}, giáp sắt phủ kín thân, chặn sát thương bằng ${pct(NGUU_TUNING.thietnguugiap.shieldPct)} máu tối đa trong ${sec(NGUU_TUNING.thietnguugiap.duration)} giây.`,
      },
      {
        id: 'bachnguu',
        name: 'Bạch Ngưu Pháp Tướng',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${NGUU_DIR}/skill_bachnguu.webp`,
        description: `Chiêu 3 tuyệt kỹ (${NGUU_TUNING.bachnguu.cost} năng lượng). Trâu trắng khổng lồ hiện ra dậm đất ba lần, vòng sau rộng và nặng hơn vòng trước. Cú cuối làm choáng ${sec(NGUU_TUNING.bachnguu.stunMs)} giây. Dậm xong, Ngưu Ma Vương nhận khiên bằng ${pct(NGUU_TUNING.bachnguu.shieldPct)} máu tối đa.`,
      },
      {
        id: 'minhdong',
        name: 'Mình Đồng Da Trâu',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${NGUU_DIR}/skill_minhdong.webp`,
        description: `Nội tại. Mỗi kẻ địch đứng gần giảm ${pct(NGUU_TUNING.minhdong.cutPerFoe)} sát thương nhận vào, tối đa ${pct(NGUU_TUNING.minhdong.cutPerFoe * NGUU_TUNING.minhdong.maxFoes)}. Khi máu dưới ${pct(NGUU_TUNING.minhdong.lowHp)}, giảm thêm ${pct(NGUU_TUNING.minhdong.lowHpCut)}.`,
      },
      {
        id: 'binhthien',
        name: 'Bình Thiên Đại Thánh',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${NGUU_DIR}/skill_binhthien.webp`,
        description: `Nội tại. Trúng đủ ${NGUU_TUNING.binhthien.hits} đòn thì cú côn kế tiếp dậm nứt đất: gây sát thương quanh mình, làm choáng ${sec(NGUU_TUNING.binhthien.stunMs)} giây và hồi ${pct(NGUU_TUNING.binhthien.healPct)} máu.`,
      },
    ],
  },
  nhaiti: {
    id: 'nhaiti',
    name: 'Nhai Tí',
    title: 'Báo Thù Long Tử',
    epithet: 'Nanh Rồng Ngậm Đao',
    rank: 4,
    wishOnly: true,
    role: 'Sát thủ',
    civ: 'longtoc',
    personality: 'Thù nhớ lâu, ơn cũng nhớ lâu',
    tierNames: ['Long Tử', 'Ảnh Nha', 'Dạ Thích Khách', 'Huyết Nha', 'Báo Thù Long Tử'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Đánh nhanh và đau nhất, máu mỏng.
    base: { hp: 1130, atk: 90, def: 27, attackInterval: 560, moveSpeed: 198, range: 84 },
    portrait: (tier) => heroPortrait('nhaiti', false, tier),
    lore: 'Một trong chín đứa con của rồng, mặt sói mình rồng. Thợ rèn hay chạm hình Nhai Tí lên chuôi đao để lưỡi đao thêm dữ. Ai lườm nó một cái nó cũng nhớ, ai đánh nó một đòn nó trả đủ mười.',
    skills: [
      {
        id: 'songnhan',
        name: 'Song Nhận',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${NHAITI_DIR}/skill_songnhan.webp`,
        description: `Đánh thường. Chém liền hai lưỡi dao cong. Có ${pct(NHAITI_TUNING.basic.critChance)} cơ hội chí mạng, gây ${pct(NHAITI_TUNING.basic.critMult)} sát thương.`,
      },
      {
        id: 'anhtap',
        name: 'Ảnh Tập',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${NHAITI_DIR}/skill_anhtap.webp`,
        description: `Chiêu 1 chủ động. Tan thành khói rồi hiện ra sau lưng mục tiêu, nhát chém luôn chí mạng. Hạ gục được mục tiêu thì hồi ${pct(NHAITI_TUNING.anhtap.killHealPct)} máu và dùng lại được ngay. Hồi chiêu ${sec(NHAITI_TUNING.anhtap.cooldown)} giây.`,
      },
      {
        id: 'lienanh',
        name: 'Liên Ảnh Trảm',
        unlockLevel: 21,
        kind: 'active',
        icon: `${NHAITI_DIR}/skill_lienanh.webp`,
        description: `Chiêu 2 chủ động. Lướt ${NHAITI_TUNING.lienanh.hops} lần giữa các kẻ địch đứng gần nhau, mỗi lần chém một nhát. Đang lướt thì không trúng đòn. Chỉ có một kẻ địch thì cả ${NHAITI_TUNING.lienanh.hops} nhát vào nó. Hồi chiêu ${sec(NHAITI_TUNING.lienanh.cooldown)} giây.`,
      },
      {
        id: 'annanh',
        name: 'Ẩn Nanh',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${NHAITI_DIR}/skill_annanh.webp`,
        description: `Khi máu dưới ${pct(NHAITI_TUNING.annanh.hpThreshold)}, ẩn mình ${sec(NHAITI_TUNING.annanh.stealthMs)} giây để né mọi đòn, đánh và chạy nhanh hơn, nhận khiên bằng ${pct(NHAITI_TUNING.annanh.shieldPct)} máu tối đa trong ${sec(NHAITI_TUNING.annanh.duration)} giây.`,
      },
      {
        id: 'tatbao',
        name: 'Nhai Tí Tất Báo',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${NHAITI_DIR}/skill_tatbao.webp`,
        description: `Chiêu 3 tuyệt kỹ (${NHAITI_TUNING.tatbao.cost} năng lượng). Hàm rồng cắn một mục tiêu. Mục tiêu mất càng nhiều máu, cú cắn càng nặng, tối đa gấp ${num(1 + NHAITI_TUNING.tatbao.missingBonus)}. Hạ gục được thì lấy lại ${NHAITI_TUNING.tatbao.refund} năng lượng và hồi ${pct(NHAITI_TUNING.tatbao.healPct)} máu.`,
      },
      {
        id: 'thuan',
        name: 'Thù Ấn',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${NHAITI_DIR}/skill_thuan.webp`,
        description: `Nội tại. Kẻ đánh trúng Nhai Tí bị ghi thù ${sec(NHAITI_TUNING.thuan.markMs)} giây. Nhai Tí gây thêm ${pct(NHAITI_TUNING.thuan.bonus)} sát thương lên kẻ bị ghi thù.`,
      },
      {
        id: 'khatmau',
        name: 'Khát Máu',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${NHAITI_DIR}/skill_khatmau.webp`,
        description: `Nội tại. Thêm ${pct(NHAITI_TUNING.khatmau.critChance)} cơ hội chí mạng. Đòn chí mạng hồi máu bằng ${pct(NHAITI_TUNING.khatmau.heal)} sát thương gây ra.`,
      },
    ],
  },
  giacatluong: {
    id: 'giacatluong',
    name: 'Gia Cát Lượng',
    title: 'Ngọa Long Tiên Sinh',
    epithet: 'Quân Sư Quạt Lông',
    rank: 4,
    wishOnly: true,
    role: 'Quân sư khống chế',
    civ: 'tamquoc',
    personality: 'Điềm tĩnh, tính trước mười bước',
    tierNames: ['Ẩn Sĩ Long Trung', 'Quân Sư', 'Quân Sư Tướng Quân', 'Thừa Tướng Thục Hán', 'Vũ Hầu'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1260, atk: 90, def: 29, attackInterval: 880, moveSpeed: 160, range: 300 },
    portrait: (tier) => heroPortrait('giacatluong', false, tier),
    lore: 'Cày ruộng ở Long Trung mà đã vẽ sẵn thế chân vạc. Từng mượn gió đông đốt sạch chiến thuyền, xếp đá thành trận giữ chân cả đạo quân. Ra trận chỉ cầm một chiếc quạt lông.',
    skills: [
      {
        id: 'vuphien',
        name: 'Vũ Phiến',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${GIACAT_DIR}/skill_vuphien.webp`,
        description: 'Đánh thường. Phất quạt lông, bắn lưỡi gió về mục tiêu ở xa.',
      },
      {
        id: 'giodong',
        name: 'Mượn Gió Đông',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${GIACAT_DIR}/skill_giodong.webp`,
        description: `Chiêu 1 chủ động. Phất một luồng gió lớn, thổi lùi mọi kẻ phía trước và làm chậm ${sec(GIACAT_TUNING.giodong.slowMs)} giây. Không thổi lùi được boss. Hồi chiêu ${sec(GIACAT_TUNING.giodong.cooldown)} giây.`,
      },
      {
        id: 'battran',
        name: 'Bát Trận Đồ',
        unlockLevel: 21,
        kind: 'active',
        icon: `${GIACAT_DIR}/skill_battran.webp`,
        description: `Chiêu 2 chủ động. Mở trận đồ bát quái dưới chân kẻ địch trong ${sec(GIACAT_TUNING.battran.lastMs)} giây. Kẻ trong trận bị trói chân ${sec(GIACAT_TUNING.battran.rootMs)} giây rồi chạy chậm, cứ ${sec(GIACAT_TUNING.battran.tickMs)} giây chịu sát thương một lần. Hồi chiêu ${sec(GIACAT_TUNING.battran.cooldown)} giây.`,
      },
      {
        id: 'khongthanh',
        name: 'Không Thành Kế',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${GIACAT_DIR}/skill_khongthanh.webp`,
        description: `Khi máu dưới ${pct(GIACAT_TUNING.khongthanh.hpThreshold)}, nhận khiên bằng ${pct(GIACAT_TUNING.khongthanh.shieldPct)} máu tối đa trong ${sec(GIACAT_TUNING.khongthanh.duration)} giây. Kẻ địch đứng gần ngần ngừ, không ra đòn trong ${sec(GIACAT_TUNING.khongthanh.hushMs)} giây.`,
      },
      {
        id: 'thattinh',
        name: 'Thất Tinh Đăng',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${GIACAT_DIR}/skill_thattinh.webp`,
        description: `Chiêu 3 tuyệt kỹ (${GIACAT_TUNING.thattinh.cost} năng lượng). Thắp ${GIACAT_TUNING.thattinh.lamps} ngọn đèn quanh mình. Đèn tắt dần, mỗi ngọn tắt gọi một ngôi sao rơi xuống kẻ địch. Khi còn đèn, đòn chí tử chỉ làm tắt một ngọn chứ không hạ được Gia Cát Lượng.`,
      },
      {
        id: 'lienhoan',
        name: 'Liên Hoàn Kế',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${GIACAT_DIR}/skill_lienhoan.webp`,
        description: `Nội tại. Gây thêm ${pct(GIACAT_TUNING.lienhoan.bonus)} sát thương lên kẻ đang choáng, bị trói chân hoặc bị làm chậm.`,
      },
      {
        id: 'camnang',
        name: 'Cẩm Nang Diệu Kế',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${GIACAT_DIR}/skill_camnang.webp`,
        description: `Nội tại. Mỗi lần dùng chiêu, các chiêu khác hồi nhanh hơn ${sec(GIACAT_TUNING.camnang.cdCutMs)} giây và nhận ${GIACAT_TUNING.camnang.energy} năng lượng.`,
      },
    ],
  },
  hangnga: {
    id: 'hangnga',
    name: 'Hằng Nga',
    title: 'Tiên Nữ Cung Trăng',
    epithet: 'Chủ Nhân Cung Quảng',
    rank: 3,
    wishOnly: true,
    role: 'Hồi máu, hỗ trợ',
    civ: 'nguyettoc',
    personality: 'Dịu dàng, ít nói, hay nhìn xuống trần gian',
    tierNames: ['Nàng Hằng', 'Nguyệt Nữ', 'Tiên Nữ Cung Quảng', 'Nguyệt Thần', 'Thái Âm Tinh Quân'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Tự đánh yếu, sức nằm ở chỗ cả đội lâu gục.
    base: { hp: 1140, atk: 72, def: 28, attackInterval: 820, moveSpeed: 165, range: 280 },
    portrait: (tier) => heroPortrait('hangnga', false, tier),
    lore: 'Uống linh dược trường sinh rồi bay lên cung trăng, từ đó sống cùng thỏ ngọc và cây quế. Nhớ người dưới trần nên rằm nào cũng rọi trăng xuống. Thỏ giã thuốc, nàng rắc thuốc, cả đội khoẻ lại.',
    skills: [
      {
        id: 'luatrang',
        name: 'Lụa Trăng',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${HANGNGA_DIR}/skill_luatrang.webp`,
        description: `Đánh thường. Quất dải lụa vào mục tiêu ở xa. Mỗi đòn trúng hồi ${pct(HANGNGA_TUNING.basic.healPct)} máu cho đồng đội yếu nhất.`,
      },
      {
        id: 'trangram',
        name: 'Ánh Trăng Rằm',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${HANGNGA_DIR}/skill_trangram.webp`,
        description: `Chiêu 1 chủ động. Cột trăng rọi xuống kẻ địch, gây sát thương cả một vùng. Cả đội hồi ${pct(HANGNGA_TUNING.trangram.healPct)} máu tối đa. Hồi chiêu ${sec(HANGNGA_TUNING.trangram.cooldown)} giây.`,
      },
      {
        id: 'thongoc',
        name: 'Thỏ Ngọc Giã Thuốc',
        unlockLevel: 21,
        kind: 'active',
        icon: `${HANGNGA_DIR}/skill_thongoc.webp`,
        description: `Chiêu 2 chủ động. Thỏ ngọc giã thuốc ba nhịp. Mỗi nhịp cả đội hồi ${pct(HANGNGA_TUNING.thongoc.healPct)} máu và bụi thuốc gây sát thương lên địch đứng gần. Nhịp cuối phủ khiên bằng ${pct(HANGNGA_TUNING.thongoc.wardPct)} máu tối đa trong ${sec(HANGNGA_TUNING.thongoc.wardMs)} giây và tăng 25% sát thương cho cả đội trong ${sec(HANGNGA_TUNING.thongoc.rallyMs)} giây. Hồi chiêu ${sec(HANGNGA_TUNING.thongoc.cooldown)} giây.`,
      },
      {
        id: 'vuy',
        name: 'Nghê Thường Vũ Y',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${HANGNGA_DIR}/skill_vuy.webp`,
        description: `Khi máu dưới ${pct(HANGNGA_TUNING.vuy.hpThreshold)}, áo lông vũ che thân, chặn sát thương bằng ${pct(HANGNGA_TUNING.vuy.shieldPct)} máu tối đa trong ${sec(HANGNGA_TUNING.vuy.duration)} giây.`,
      },
      {
        id: 'linhduoc',
        name: 'Linh Dược Trường Sinh',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${HANGNGA_DIR}/skill_linhduoc.webp`,
        description: `Chiêu 3 tuyệt kỹ (${HANGNGA_TUNING.linhduoc.cost} năng lượng). Bay lên trước vầng trăng, hồi ${pct(HANGNGA_TUNING.linhduoc.healPct)} máu cho cả đội và gọi một Phó tướng đã gục đứng dậy với ${pct(HANGNGA_TUNING.linhduoc.reviveHpPct)} máu. Sóng trăng toả ra gây sát thương, làm choáng ${sec(HANGNGA_TUNING.linhduoc.stunMs)} giây rồi làm chậm kẻ địch.`,
      },
      {
        id: 'quehoa',
        name: 'Hương Quế Cung Hằng',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${HANGNGA_DIR}/skill_quehoa.webp`,
        description: `Nội tại. Đồng đội dưới ${pct(HANGNGA_TUNING.quehoa.lowHp)} máu được Hằng Nga hồi thêm ${pct(HANGNGA_TUNING.quehoa.bonus)}.`,
      },
      {
        id: 'trangtron',
        name: 'Trăng Tròn Viên Mãn',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${HANGNGA_DIR}/skill_trangtron.webp`,
        description: `Nội tại. Phần máu hồi thừa thành khiên giữ ${sec(HANGNGA_TUNING.trangtron.wardMs)} giây, nhiều nhất bằng ${pct(HANGNGA_TUNING.trangtron.wardCapPct)} máu tối đa.`,
      },
    ],
  },
  thanhsuong: {
    id: 'thanhsuong',
    name: 'Thanh Sương',
    title: 'Hàn Sương Kiếm Tiên',
    epithet: 'Nữ Kiếm Tiên Đỉnh Tuyết',
    rank: 2,
    wishOnly: true,
    role: 'Xạ thủ ngự kiếm',
    civ: 'hoangco',
    personality: 'Kiệm lời, kiên nhẫn, đã hứa là làm',
    tierNames: ['Kiếm Đồng', 'Kiếm Khách', 'Kiếm Sư', 'Kiếm Tiên', 'Hàn Sương Kiếm Tiên'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Tầm đánh ngang Megumi, xa nhất trong các tướng. Máu và phòng thủ thấp.
    base: { hp: 1150, atk: 80, def: 27, attackInterval: 760, moveSpeed: 176, range: 330 },
    portrait: (tier) => heroPortrait('thanhsuong', false, tier),
    lore: 'Mồ côi từ nhỏ, được Thánh Địa Hoang Cổ nhận về quét tuyết trước Kiếm Các. Quét mười năm, kiếm trong gác tự bay theo nàng. Nàng đánh từ xa, ít khi để ai lại gần.',
    skills: [
      {
        id: 'phikiem',
        name: 'Phi Kiếm',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${THANHSUONG_DIR}/skill_phikiem.webp`,
        description: `Đánh thường. Phóng kiếm từ xa. Mỗi đòn trúng thêm một tầng Kiếm Ý, tối đa ${THANHSUONG_TUNING.kiemy.max} tầng, mỗi tầng tăng ${pct(THANHSUONG_TUNING.kiemy.aspdPerStack)} tốc đánh.`,
      },
      {
        id: 'hoiphong',
        name: 'Ngự Kiếm Hồi Phong',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${THANHSUONG_DIR}/skill_hoiphong.webp`,
        description: `Chiêu 1 chủ động. Nhảy lùi, phóng ${THANHSUONG_TUNING.hoiphong.swords} thanh kiếm xoè quạt về phía trước và làm chậm kẻ trúng ${sec(THANHSUONG_TUNING.hoiphong.slowMs)} giây. Hồi chiêu ${sec(THANHSUONG_TUNING.hoiphong.cooldown)} giây.`,
      },
      {
        id: 'kiemtrieu',
        name: 'Kiếm Triều',
        unlockLevel: 21,
        kind: 'active',
        icon: `${THANHSUONG_DIR}/skill_kiemtrieu.webp`,
        description: `Chiêu 2 chủ động. Thả một dòng kiếm xuyên qua hàng địch rồi gọi về, trúng hai lần. Tiêu hết Kiếm Ý, mỗi tầng thêm một thanh kiếm vào dòng. Hồi chiêu ${sec(THANHSUONG_TUNING.kiemtrieu.cooldown)} giây.`,
      },
      {
        id: 'kiemcuong',
        name: 'Kiếm Cương Hộ Thể',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${THANHSUONG_DIR}/skill_kiemcuong.webp`,
        description: `Khi máu dưới ${pct(THANHSUONG_TUNING.kiemcuong.hpThreshold)}, kiếm xoay quanh thân, chặn sát thương bằng ${pct(THANHSUONG_TUNING.kiemcuong.shieldPct)} máu tối đa trong ${sec(THANHSUONG_TUNING.kiemcuong.duration)} giây.`,
      },
      {
        id: 'vankiem',
        name: 'Vạn Kiếm Quy Tông',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${THANHSUONG_DIR}/skill_vankiem.webp`,
        description: `Chiêu 3 tuyệt kỹ (${THANHSUONG_TUNING.vankiem.cost} năng lượng). Mưa kiếm trút ${THANHSUONG_TUNING.vankiem.hits} đợt xuống một vùng, rồi một thanh cự kiếm cắm xuống làm choáng ${sec(THANHSUONG_TUNING.vankiem.stunMs)} giây.`,
      },
      {
        id: 'songkiem',
        name: 'Song Kiếm Hợp Bích',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${THANHSUONG_DIR}/skill_songkiem.webp`,
        description: `Nội tại. Cứ ${THANHSUONG_TUNING.songkiem.every} đòn đánh thường lại có thêm một thanh kiếm bay theo, gây ${pct(THANHSUONG_TUNING.songkiem.mult)} sát thương.`,
      },
      {
        id: 'kiemtam',
        name: 'Kiếm Tâm Thông Minh',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${THANHSUONG_DIR}/skill_kiemtam.webp`,
        description: `Nội tại. Khi Kiếm Ý đầy, phi kiếm xuyên qua mọi kẻ đứng sau mục tiêu, gây ${pct(THANHSUONG_TUNING.kiemtam.mult)} sát thương.`,
      },
    ],
  },
  nhatthuc: {
    id: 'nhatthuc',
    name: 'La Hầu',
    title: 'Thần Nhật Thực',
    epithet: 'Kẻ Nuốt Mặt Trời',
    rank: 5,
    role: 'Đấu sĩ lưỡi hái',
    civ: 'hoangco',
    bossOnly: true,
    // Trận Săn boss cần đội quanh cấp 100 mới thắng, nên La Hầu theo về ở cấp 61 với đủ ba chiêu, không phải nuôi lại từ cấp 1.
    startLevel: 61,
    personality: 'Kiêu hãnh, chỉ cúi đầu trước người đánh bại mình',
    tierNames: ['Tàn Dương', 'Xích Diệm', 'Hắc Liêm', 'Hắc Nhật', 'Thiên Thực'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Chỉ số gốc không hơn Dương Tiễn. Phần trội nằm ở nhật thực tích dần và dạng Toàn Thực.
    base: { hp: 1260, atk: 90, def: 34, attackInterval: 700, moveSpeed: 185, range: 118 },
    portrait: (tier) => heroPortrait('nhatthuc', false, tier),
    lore: 'Mưa lửa sắp đổ xuống một ngôi làng thì La Hầu vung lưỡi hái chém đôi mặt trời, rồi nhốt nửa còn cháy vào ngực mình. Khi dân làng trở về, bãi đất trống chỉ còn một người đứng canh. Ai đánh thắng thì La Hầu theo người đó.',
    skills: [
      {
        id: 'nhatquyen',
        name: 'Tàn Nhật Trảm',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${NHATTHUC_DIR}/skill_nhatquyen.webp`,
        description: `Đánh thường. Lưỡi hái quét trúng mọi kẻ địch đứng trước mặt. Mỗi lần ra đòn trúng, La Hầu ăn bớt mặt trời sau lưng. Ăn ${SUN.stages[0]}% thì mỗi nhát ném thêm một lưỡi lửa bay xuyên qua cả hàng. Ăn ${SUN.stages[1]}% thì có vòng lửa đốt quanh người. Ăn hết thì nuốt chửng mặt trời, lửa nổ quanh mình và hồi ${pct(SUN.swallow.heal)} máu.`,
      },
      {
        id: 'xungnhat',
        name: 'Xung Nhật',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${NHATTHUC_DIR}/skill_xungnhat.webp`,
        description: `Chiêu 1 chủ động. Lướt tới chém một nhát làm choáng ${sec(SUN.skills[0].stun)} giây, đang lướt thì không trúng đòn. Mặt trời đứng lại ở chỗ cũ, một nhịp sau bay về sau lưng La Hầu và đốt mọi kẻ địch nằm giữa đường. Hồi chiêu ${sec(SUN.skills[0].cooldown)} giây.`,
      },
      {
        id: 'tuphach',
        name: 'Nhật Luân',
        unlockLevel: 21,
        kind: 'active',
        icon: `${NHATTHUC_DIR}/skill_tuphach.webp`,
        description: `Chiêu 2 chủ động. Xoay lưỡi hái chém ${SUN.skills[1].hits} nhịp quanh mình. Trong lúc xoay vẫn đi được, nên kéo La Hầu qua giữa đám địch. Hồi chiêu ${sec(SUN.skills[1].cooldown)} giây.`,
      },
      {
        id: 'nhatgiap',
        name: 'Nhật Giáp',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${NHATTHUC_DIR}/skill_nhatgiap.webp`,
        description: `Khi máu dưới ${pct(SUN.guard.hpThreshold)}, nhận khiên bằng ${pct(SUN.guard.shieldPct)} máu tối đa trong ${sec(SUN.guard.duration)} giây. Khiên vỡ hoặc hết giờ thì nổ quanh mình, gây đúng lượng sát thương đã chặn. Hồi chiêu ${sec(SUN.guard.cooldown)} giây.`,
      },
      {
        id: 'hacnhat',
        name: 'Hắc Nhật',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${NHATTHUC_DIR}/skill_hacnhat.webp`,
        description: `Chiêu 3 tuyệt kỹ (${SUN.cost} năng lượng). Thả mặt trời đen hút cả đám địch vào giữa rồi nổ ${SUN.skills[2].hits} đợt, đợt cuối làm choáng ${sec(SUN.skills[2].stun)} giây. Boss vẫn trúng đòn nhưng không bị hút. Hồi chiêu ${sec(SUN.skills[2].cooldown)} giây.`,
      },
      {
        id: 'phequang',
        name: 'Phệ Quang',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${NHATTHUC_DIR}/skill_phequang.webp`,
        description: `Nội tại. Kẻ trúng đòn bị mờ mắt ${sec(COUNTERS.dim.ms)} giây. Lúc đó nó không gạt được đòn, đánh trượt ${pct(COUNTERS.dim.miss)} số đòn, và ${pct(COUNTERS.dim.steal)} lượng máu nó hồi được chảy sang La Hầu. Boss không bị mờ mắt.`,
      },
      {
        id: 'toanthuc',
        name: 'Toàn Thực',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${NHATTHUC_DIR}/skill_toanthuc.webp`,
        description: `Nội tại. Nuốt chửng mặt trời xong, La Hầu hóa khổng lồ ${sec(SUN.form.ms)} giây, bỏ lưỡi hái và đánh bằng hai nắm đấm lửa với bộ chiêu riêng. Dạng này gây thêm ${pct(SUN.form.dmg)} sát thương, không bị khống chế và không thể gục. Hết giờ thì đập nát mặt trời, nổ cả vùng quanh mình.`,
      },
    ],
  },
  duongtien: {
    id: 'duongtien',
    name: 'Dương Tiễn',
    title: 'Nhị Lang Thần',
    epithet: 'Chiến Thần Ba Mắt',
    rank: 5,
    role: 'Chiến thần toàn diện',
    // Như Megumi: không thuộc phe nào, `civ` chỉ để xếp nhóm ở Đại sảnh.
    civ: 'hoangco',
    gachaOnly: true,
    personality: 'Lạnh lùng, kiêu hãnh, nghe việc chứ không nghe lệnh',
    tierNames: ['Thiếu Niên Quán Giang', 'Môn Đồ Ngọc Tuyền', 'Nhị Lang Chân Quân', 'Tư Pháp Thiên Thần', 'Hiển Thánh Chân Quân'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    // Chỉ số gốc ngang các tướng cận chiến, phần trội nằm ở Thiên Nhãn và dạng khổng lồ.
    base: { hp: 1260, atk: 92, def: 34, attackInterval: 700, moveSpeed: 186, range: 112 },
    portrait: (tier) => heroPortrait('duongtien', false, tier),
    lore: 'Cháu gọi Ngọc Đế bằng cậu, thuở thiếu niên vác búa bổ núi cứu mẹ. Con mắt thứ ba giữa trán nhìn thấu mọi phép biến hóa. Ra trận luôn có Hao Thiên Khuyển chạy theo. Từng đấu với Ngộ Không hơn 300 hiệp mà chưa phân thắng bại.',
    skills: [
      {
        id: 'tamtiem',
        name: 'Tam Tiêm Đao',
        unlockLevel: 1,
        kind: 'basic',
        icon: `${DUONGTIEN_DIR}/skill_tamtiem.webp`,
        description: `Đánh thường. Đâm đao ba mũi xuyên qua mục tiêu. Kẻ đứng phía sau chịu ${pct(DUONGTIEN_TUNING.basic.pierceMult)} sát thương.`,
      },
      {
        id: 'hoaung',
        name: 'Hóa Ưng',
        unlockLevel: 1,
        kind: 'mobility',
        icon: `${DUONGTIEN_DIR}/skill_hoaung.webp`,
        description: `Chiêu 1 chủ động. Hóa chim ưng bay vọt lên rồi bổ nhào xuống mục tiêu, gây sát thương cả một vùng và làm choáng ${sec(DUONGTIEN_TUNING.hoaung.stunMs)} giây. Đang bay thì không trúng đòn. Hồi chiêu ${sec(DUONGTIEN_TUNING.hoaung.cooldown)} giây.`,
      },
      {
        id: 'phachson',
        name: 'Phách Sơn',
        unlockLevel: 21,
        kind: 'active',
        icon: `${DUONGTIEN_DIR}/skill_phachson.webp`,
        description: `Chiêu 2 chủ động. Gọi cây búa bổ núi, bổ nứt mặt đất thành một đường dài. Đường nứt bùng lên lần nữa, làm choáng ${sec(DUONGTIEN_TUNING.phachson.stunMs)} giây và làm chậm ${sec(DUONGTIEN_TUNING.phachson.slowMs)} giây. Hồi chiêu ${sec(DUONGTIEN_TUNING.phachson.cooldown)} giây.`,
      },
      {
        id: 'huyencong',
        name: 'Bát Cửu Huyền Công',
        unlockLevel: 41,
        kind: 'shield',
        icon: `${DUONGTIEN_DIR}/skill_huyencong.webp`,
        description: `Khi máu dưới ${pct(DUONGTIEN_TUNING.huyencong.hpThreshold)}, gỡ mọi khống chế đang dính, hồi ${pct(DUONGTIEN_TUNING.huyencong.healPct)} máu và nhận khiên bằng ${pct(DUONGTIEN_TUNING.huyencong.shieldPct)} máu tối đa trong ${sec(DUONGTIEN_TUNING.huyencong.duration)} giây.`,
      },
      {
        id: 'thiennhan',
        name: 'Khai Thiên Nhãn',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${DUONGTIEN_DIR}/skill_thiennhan.webp`,
        description: `Chiêu 3 tuyệt kỹ (${DUONGTIEN_TUNING.thiennhan.cost} năng lượng). Cả chiến trường dừng hình. Con mắt thứ ba mở ra trên trời, quét một tia sáng qua mọi kẻ địch rồi khép lại thành một nhát chém ngang sân, làm choáng ${sec(DUONGTIEN_TUNING.thiennhan.stunMs)} giây. Không ai né hay gạt được.`,
      },
      {
        id: 'thauthi',
        name: 'Thần Nhãn Thấu Thị',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${DUONGTIEN_DIR}/skill_thauthi.webp`,
        description: `Nội tại. Cứ ${DUONGTIEN_TUNING.thauthi.every} đòn trúng, mắt thứ ba phóng một tia sáng xuyên ${pct(DUONGTIEN_TUNING.thauthi.pierce)} phòng thủ, không né và không gạt được. Địch cũng không gạt được Hóa Ưng và Phách Sơn nữa.`,
      },
      {
        id: 'phaptuong',
        name: 'Pháp Thiên Tượng Địa',
        unlockLevel: 100,
        kind: 'passive',
        icon: `${DUONGTIEN_DIR}/skill_phaptuong.webp`,
        description: `Nội tại. Dùng xong Khai Thiên Nhãn thì hóa Pháp Tướng trong ${sec(DUONGTIEN_TUNING.phaptuong.ms)} giây: to gấp ${num(DUONGTIEN_TUNING.phaptuong.size)}, đánh xa hơn, nhanh hơn ${pct(DUONGTIEN_TUNING.phaptuong.aspd)} và thêm ${pct(DUONGTIEN_TUNING.phaptuong.dmg)} sát thương. Cả bộ chiêu và nội tại đổi sang bộ riêng của Pháp Tướng.`,
      },
    ],
  },
};

/** Thông số kỹ năng trong trận. Đơn vị thời gian là ms mô phỏng. */
export const SKILL_TUNING = {
  // Đòn thường nặng hơn 15% (trước 0,9 và 1,05) bù cho công gốc hạ 80 → 72; Bách Liệt Quyền không đổi.
  basic: { jabMult: 1.05, crossMult: 1.2, jabHitAt: 110, crossHitAt: 130, energy: 4 },
  // Phải bấm mới ra chiêu (trước tự dùng). Địch ở ngoài tầm gọi (`KAEL.flurry` trong config/kael.ts) thì giữ lệnh queueMs để kịp chạy tới.
  bachliet: { cooldown: 5000, firstAt: 1200, queueMs: 2500 },
  longlan: { cooldown: 14000, hpThreshold: 0.7, shieldPct: 0.24, duration: 6000 },
  // Vẫn tối đa +30% như trước (20 × 1,5%) nhưng đầy nhanh hơn. Đầy tầng: Long Quyền chí mạng ×1,5.
  huyetmach: { maxStacks: 15, perStack: 0.02, finisherCrit: 1.5 },
  // Long Mạch Tuần Hoàn (cấp 81): mỗi đòn trúng ngoài chuỗi Bách Liệt / Cuồng Long giảm hồi chiêu Bách Liệt và Thiên Long.
  longmach: { cdCutMs: 200 },
  thienlong: { cost: 50, cooldown: 12000, castTime: 1500, hitAt: 650, mult: 4.2, width: 150, length: 640 },
  // Long Hóa: đủ Long Huyết thì bấm vào Kael để hóa rồng (02/01/2027). Cách tích và hai chiêu mới của nút thứ ba ở config/kael.ts.
  // 17/12: chạy nhanh hơn 25% (moveMult), tốc đánh +45% (trước +30%), hút máu 5% sát thương (trước 15%).
  longhoa: { castTime: 700, scale: 1.8, dmg: 0.7, def: 0.5, aspd: 0.45, moveMult: 1.25, lifesteal: 0.05 },
  // ---- Bộ chiêu dạng rồng: thay bộ chiêu hình người khi Kael đang là rồng (xem KAEL_DRAGON_SKILLS).
  // Bá Long Trảo Quyền: cứ 4 cú đánh thường thì cú thứ 4 là đấm thẳng thật nặng, địch thường choáng `airMs`.
  balongtrao: { every: 4, mult: 1.6, hitAt: 180, duration: 460, airMs: 550 },
  // Cuồng Long Loạn Vũ: thay Bách Liệt Quyền, cùng hồi chiêu. Mỗi nhịp đánh mọi địch quanh thân;
  // mỗi địch đứng quanh thêm 15% sát thương (tính tối đa 5 địch).
  // Chín cú dồn dập, khựng lại tụ lực, rồi cú cuối ở `finalAt` nặng `finalMult`. Mốc từng cú lấy từ `rampageBeats`.
  cuonglong: { cooldown: 5000, duration: 2550, hits: 10, firstAt: 160, gap: 190, mult: 0.4, finalAt: 2150, finalMult: 1.4, crowdBonus: 0.15, crowdMax: 5, radius: 1.35 },
  // Long Bộ Tá Lực: thay Long Lân Hộ Thể, luôn bật suốt dạng rồng. Né theo xác suất, mỗi lần né phản một cú.
  taluc: { chance: 0.6, counterMult: 0.9, counterDelay: 120 },
  // Dã Long Huyết: theo phần máu đã mất, tối đa +40% tốc đánh. Dưới 30% máu: Cuồng Bạo, không bị khống chế,
  // và hút máu tăng lên 15% sát thương (bình thường 5%, theo Long Hóa). 17/12: thay cho cách cộng dần theo máu mất.
  dalong: { aspdMax: 0.4, lowHpLifesteal: 0.15, frenzyHp: 0.3 },
  // Long Thần Truy Kích: thay Thiên Long Phá Giới. Nhịp đấm và sát thương ở KAEL.chase (config/kael.ts).
  longthan: { cost: 50, cooldown: 8000 },
  energy: { max: 100, perHit: 4, perHurt: 2, perSecond: 2 },
};

/**
 * Bộ chiêu dạng rồng của Kael (Long Hóa). Mỗi chiêu thay một chiêu hình người (`replaces`), dùng chung mốc mở khoá
 * và nút bấm của chiêu đó. Thanh kỹ năng và bảng Tướng đọc danh sách này.
 */
export const KAEL_DRAGON_SKILLS = [
  {
    id: 'balongtrao',
    replaces: 'longquyen',
    name: 'Bá Long Trảo Quyền',
    icon: `${KAEL_DIR}/skill_balongtrao.webp`,
    description: 'Đánh thường dạng rồng. Hai tay đấm xen kẽ, cú thứ 4 là cú đấm thẳng thật nặng, làm địch choáng.',
  },
  {
    id: 'cuonglong',
    replaces: 'bachliet',
    name: 'Cuồng Long Loạn Vũ',
    icon: `${KAEL_DIR}/skill_cuonglong.webp`,
    description: 'Bấm là dùng ngay, không cần đứng sát địch. Hồi chiêu 5 giây. Kael đấm chín cú, nắm đấm bay tới kẻ bị nhắm và trúng mọi địch quanh thân. Cú thứ mười nặng gấp 3,5 lần. Kẻ chỉ đứng trên đường bay chịu một nửa sát thương. Càng đông địch quanh thân, mỗi đòn càng nặng.',
  },
  {
    id: 'taluc',
    replaces: 'longlan',
    name: 'Long Bộ Tá Lực',
    icon: `${KAEL_DIR}/skill_taluc.webp`,
    description: 'Luôn bật khi ở dạng rồng: mỗi đòn đánh tới có 60% cơ hội bị gạt đi, mỗi lần gạt phản ngay một cú đấm.',
  },
  {
    id: 'dalong',
    replaces: 'huyetmach',
    name: 'Dã Long Huyết',
    icon: `${KAEL_DIR}/skill_dalong.webp`,
    description: 'Nội tại dạng rồng. Máu càng thấp đánh càng nhanh. Dưới 30% máu thì Cuồng Bạo: không bị khống chế và hút máu tăng lên 15% sát thương.',
  },
  {
    id: 'longthan',
    replaces: 'thienlong',
    name: 'Long Thần Truy Kích',
    icon: `${KAEL_DIR}/skill_longthan.webp`,
    description: `Tuyệt kỹ dạng rồng. Kael bứt tốc tới đấm một cú rồi đổi chỗ, tới chỗ mới lại đấm, tất cả ${KAEL.chase.hops} cú. Đông địch thì mỗi người một cú rồi quay vòng. Một địch thì ăn trọn từ hai phía. Mỗi cú gài một vết ám kình. Cuối cùng Kael lao xuyên qua kẻ dính nhiều vết nhất và mọi vết nổ cùng lúc, luôn chí mạng, làm choáng ${sec(KAEL.chase.stun)} giây. Trong lúc lao, Kael không trúng đòn.`,
  },
  {
    id: 'phaptuongquyen',
    replaces: 'baoquyen',
    name: 'Pháp Tướng Quyền',
    icon: `${KAEL_DIR}/skill_phaptuongquyen.webp`,
    description: `Chiêu kết thúc dạng rồng. Kael nhảy lên, sau lưng hiện ra một Kael khổng lồ bằng lửa, đấm luân phiên hai tay từ ${KAEL.avatar.base} tới ${KAEL.avatar.max} cú xuống khắp sân. Lúc là rồng đánh trúng càng nhiều thì càng nhiều cú. Sau đó cả hai nhập làm một, lao xuống nổ một vòng lửa làm choáng ${sec(KAEL.avatar.stun)} giây, rồi Kael trở về hình người. Bạn không bấm thì Kael vẫn là rồng, kể cả khi đang bật tự chiêu. Khi làm Phó tướng, Kael chỉ tung chiêu này để hạ kẻ địch cuối cùng của trận.`,
  },
] as const;

export type KaelDragonSkillId = (typeof KAEL_DRAGON_SKILLS)[number]['id'];

const FORM = DUONGTIEN_TUNING;
/** Bộ chiêu và nội tại của Dương Tiễn khi hóa Pháp Tướng. `replaces`: chiêu của hình người bị thay. */
export const DUONGTIEN_FORM_SKILLS = [
  {
    id: 'hoanhtao',
    replaces: 'tamtiem',
    name: 'Hoành Tảo Thiên Quân',
    icon: `${DUONGTIEN_DIR}/skill_hoanhtao.webp`,
    description: 'Đánh thường của Pháp Tướng. Quét đao trúng mọi kẻ địch đứng trước mặt. Cú thứ ba bổ từ trên xuống, nện sóng ra quanh mục tiêu.',
  },
  {
    id: 'thienla',
    replaces: 'hoaung',
    name: 'Thiên La Địa Võng',
    icon: `${DUONGTIEN_DIR}/skill_thienla.webp`,
    description: `Chiêu 1. Phóng xích đen và xích trắng khóa mọi kẻ địch phía trước, giật cả đám về trước mặt rồi làm choáng ${sec(FORM.thienla.stunMs)} giây. Boss vẫn trúng đòn nhưng không bị kéo. Hồi chiêu ${sec(FORM.thienla.cooldown)} giây.`,
  },
  {
    id: 'dison',
    replaces: 'phachson',
    name: 'Di Sơn Trấn Yêu',
    icon: `${DUONGTIEN_DIR}/skill_dison.webp`,
    description: `Chiêu 2. Nhổ một ngọn núi khỏi mặt đất rồi úp lên đám địch, làm choáng ${sec(FORM.dison.stunMs)} giây và làm chậm ${sec(FORM.dison.slowMs)} giây. Dùng ngay sau Thiên La Địa Võng thì trúng cả đám. Hồi chiêu ${sec(FORM.dison.cooldown)} giây.`,
  },
  {
    id: 'vanphap',
    replaces: 'huyencong',
    name: 'Vạn Pháp Bất Xâm',
    icon: `${DUONGTIEN_DIR}/skill_vanphap.webp`,
    description: `Nội tại. Không bị choáng, trói chân hay làm chậm. Chịu ít hơn ${pct(FORM.vanphap.cut)} sát thương, và một đòn không lấy quá ${pct(FORM.vanphap.hitCap)} máu tối đa.`,
  },
  {
    id: 'thucnhat',
    replaces: 'thiennhan',
    name: 'Thiên Cẩu Thực Nhật',
    icon: `${DUONGTIEN_DIR}/skill_thucnhat.webp`,
    description: `Chiêu 3 tuyệt kỹ (${FORM.thucnhat.cost} năng lượng). Cả chiến trường dừng hình. Hao Thiên Khuyển hóa khổng lồ nuốt mặt trời, trời tối đen, rồi hai hàm răng khép lại ngang sân và làm choáng ${sec(FORM.thucnhat.stunMs)} giây. Không ai né hay gạt được. Quái còn dưới ${pct(FORM.thucnhat.devour)} máu thì bị nuốt luôn.`,
  },
  {
    id: 'amduong',
    replaces: 'thauthi',
    name: 'Âm Dương Luân Chuyển',
    icon: `${DUONGTIEN_DIR}/skill_amduong.webp`,
    description: `Nội tại. Cứ ${sec(FORM.amduong.every)} giây đổi giữa Dương và Âm. Lúc Dương gây thêm ${pct(FORM.amduong.dmg)} sát thương. Lúc Âm hồi máu bằng ${pct(FORM.amduong.heal)} sát thương gây ra.`,
  },
  {
    id: 'phongthan',
    replaces: 'phaptuong',
    name: 'Phong Thần Bảng',
    icon: `${DUONGTIEN_DIR}/skill_phongthan.webp`,
    description: `Nội tại. Hạ một kẻ địch thì Pháp Tướng kéo dài thêm ${sec(FORM.phongthan.ms)} giây và hồi ${FORM.phongthan.energy} năng lượng. Thời gian còn lại không vượt quá ${sec(FORM.phaptuong.ms)} giây.`,
  },
] as const;

/** Bộ chiêu của La Hầu khi hóa Toàn Thực: bỏ lưỡi hái, đánh bằng hai nắm đấm lửa. `replaces`: chiêu của hình người bị thay. Phệ Quang vẫn còn tác dụng. */
export const NHATTHUC_FORM_SKILLS = [
  {
    id: 'songhoa',
    replaces: 'nhatquyen',
    name: 'Song Hỏa Quyền',
    icon: `${NHATTHUC_DIR}/skill_songhoa.webp`,
    description: 'Đánh thường của dạng Toàn Thực. Mỗi lần đánh đấm đủ hai tay, tay vàng rồi tới tay đen. Mỗi cú phóng ra một nắm đấm lửa bay xuyên cả hàng địch trước mặt.',
  },
  {
    id: 'hopnhat',
    replaces: 'xungnhat',
    name: 'Hợp Nhật Quyền',
    icon: `${NHATTHUC_DIR}/skill_hopnhat.webp`,
    description: `Chiêu 1. Hai nắm đấm lửa khổng lồ từ hai phía ép cả đám địch vào giữa rồi đập vào nhau, làm choáng ${sec(SUN.hopnhat.stun)} giây. Boss vẫn trúng đòn nhưng không bị ép. Hồi chiêu ${sec(SUN.hopnhat.cooldown)} giây.`,
  },
  {
    id: 'cuunhat',
    replaces: 'tuphach',
    name: 'Cửu Nhật Quyền',
    icon: `${NHATTHUC_DIR}/skill_cuunhat.webp`,
    description: `Chiêu 2. Tám mặt trời đen vây kín đám địch, không ai chạy ra được. Nắm đấm vàng và đen lần lượt lao ra từ từng mặt trời. Mặt trời thứ chín giáng cú cuối, làm choáng ${sec(SUN.cuunhat.stun)} giây. Hồi chiêu ${sec(SUN.cuunhat.cooldown)} giây.`,
  },
  {
    id: 'camlo',
    replaces: 'nhatgiap',
    name: 'Cam Lộ',
    icon: `${NHATTHUC_DIR}/skill_camlo.webp`,
    description: `Nội tại. La Hầu từng uống trộm nước bất tử nên ở dạng này không thể gục. Đòn chí tử chỉ rút ngắn thời gian giữ dạng, mỗi 1% máu vượt quá mất ${sec(SUN.form.msPerPct)} giây.`,
  },
  {
    id: 'toainhat',
    replaces: 'hacnhat',
    name: 'Toái Nhật Quyền',
    icon: `${NHATTHUC_DIR}/skill_toainhat.webp`,
    description: `Chiêu 3 tuyệt kỹ, không tốn năng lượng. Moi mặt trời trong ngực ra rồi đập nát bằng hai tay. Vụ nổ trúng mọi kẻ quanh mình, làm choáng ${sec(SUN.toainhat.stun)} giây và hồi ${pct(SUN.toainhat.heal)} máu, rồi La Hầu về hình người. Đập càng sớm nổ càng mạnh. Hết giờ thì tự đập.`,
  },
  {
    id: 'giaothuc',
    replaces: 'toanthuc',
    name: 'Giao Thực',
    icon: `${NHATTHUC_DIR}/skill_giaothuc.webp`,
    description: `Nội tại. Tay vàng để lại lửa mặt trời, tay đen để lại lửa nhật thực. Kẻ nào dính đủ cả hai thì nổ, chịu thêm ${pct(SUN.giaothuc.mult)} sát thương và lan ${pct(SUN.giaothuc.splash)} sang những người đứng cạnh.`,
  },
] as const;

export interface FormSkill {
  id: string;
  replaces: string;
  name: string;
  icon: string;
  description: string;
}

/** Bộ chiêu của dạng khổng lồ ở cấp 100 (config/giant.ts). */
export const GIANT_SKILLS: Partial<Record<HeroId, readonly FormSkill[]>> = { duongtien: DUONGTIEN_FORM_SKILLS, nhatthuc: NHATTHUC_FORM_SKILLS };

/** Dạng khổng lồ: nội tại mở dạng đó và tên gọi của nó. */
export const GIANT_NAMES: Partial<Record<HeroId, { skillId: string; name: string }>> = {
  duongtien: { skillId: 'phaptuong', name: 'Pháp Tướng' },
  nhatthuc: { skillId: 'toanthuc', name: 'Toàn Thực' },
};

export function heroDef(id: HeroId): HeroDef {
  return HEROES[id];
}

/** Độ hiếm đang hiện của tướng: bậc cố định (`rank`) nếu có, còn lại theo bậc tiến hóa `tier` (1..5). */
export function rarityOfHero(id: HeroId, tier: number): RarityDef {
  const fixed = HEROES[id].rank;
  return fixed ? rarityOf(fixed) : heroRarity(tier);
}

/** Các tướng thuộc một nền văn minh, theo thứ tự khai báo trong HEROES. Không gồm tướng mọi phe (`anyCiv`). */
export function heroesOfCiv(civ: CivId): HeroId[] {
  return (Object.keys(HEROES) as HeroId[]).filter((id) => HEROES[id].civ === civ && !HEROES[id].anyCiv && !HEROES[id].gachaOnly && !HEROES[id].bossOnly);
}

/** Tướng dùng được ở mọi nền văn minh (Megumi). */
export function anyCivHeroes(): HeroId[] {
  return (Object.keys(HEROES) as HeroId[]).filter((id) => HEROES[id].anyCiv);
}

/** Bậc (1 đến 5) theo cấp tướng: đổi bậc ở 21, 41, 61, 81. */
export function heroTierOf(level: number, def: Pick<HeroDef, 'tierLevels'> = HEROES.kael): number {
  let tier = 1;
  for (let i = 0; i < def.tierLevels.length; i++) if (level >= def.tierLevels[i]) tier = i + 1;
  return tier;
}

/** Cấp cuối của bậc. */
export function heroTierEnd(tier: number, def: HeroDef = HEROES.kael): number {
  return tier >= def.tierLevels.length ? def.maxLevel : def.tierLevels[tier] - 1;
}

/** Lên cấp này nghĩa là thức tỉnh sang bậc mới. */
export function isAwakeningLevel(level: number, def: HeroDef = HEROES.kael): boolean {
  return level > 1 && def.tierLevels.includes(level);
}

/** XP cần để lên từ `level` lên `level + 1`. */
export function heroXpToNext(level: number): number {
  return Math.round(30 + level * 10 + Math.pow(level, 1.5));
}

/** Chi phí nâng cấp (ngoài XP) để lên `level + 1`. Thức tỉnh tốn thêm tri thức. */
export function heroLevelCost(level: number, def: HeroDef = HEROES.kael): { gold: number; knowledge: number } {
  const next = level + 1;
  const gold = Math.round(60 * next + 2 * next * next);
  const knowledge = isAwakeningLevel(next, def) ? 40 * heroTierOf(next, def) : 0;
  return { gold, knowledge };
}

/** Bậc Đại sảnh anh hùng cần để thức tỉnh tướng lên bậc `tier`. */
export function hallTierForHeroTier(tier: number): number {
  return Math.max(1, tier - 1);
}

export interface HeroStats {
  hp: number;
  atk: number;
  def: number;
  attackInterval: number;
  moveSpeed: number;
  range: number;
}

export function heroStats(id: HeroId, level: number): HeroStats {
  const def = HEROES[id];
  const lv = Math.min(def.maxLevel, Math.max(1, Math.floor(level)));
  const mult = (1 + STAT_GROWTH_PER_LEVEL * (lv - 1)) * TIER_STAT_MULT[heroTierOf(lv, def) - 1];
  return {
    hp: Math.round(def.base.hp * mult),
    atk: Math.round(def.base.atk * mult),
    def: Math.round(def.base.def * mult),
    attackInterval: def.base.attackInterval,
    moveSpeed: def.base.moveSpeed,
    range: def.base.range,
  };
}

export function unlockedSkills(id: HeroId, level: number): SkillDef[] {
  return HEROES[id].skills.filter((s) => level >= s.unlockLevel);
}

export function hasSkill(id: HeroId, level: number, skill: string): boolean {
  return HEROES[id].skills.some((s) => s.id === skill && level >= s.unlockLevel);
}

/** Khoá hình thái sprite theo bậc. */
export function formKey(tier: number): 't1' | 't2' | 't3' | 't4' | 't5' {
  return `t${Math.min(5, Math.max(1, tier))}` as 't1' | 't2' | 't3' | 't4' | 't5';
}
