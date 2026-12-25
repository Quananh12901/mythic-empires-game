import { heroPortrait } from './heroArt';
/**
 * Dữ liệu tướng. Mỗi tướng là một mục trong HEROES; thêm tướng mới chỉ cần thêm mục và ảnh,
 * không phải sửa hệ thống tiến cấp hay đấu trường.
 *
 * Giả định cân bằng (chưa chốt, chỉnh tại đây):
 * - Chỉ số tăng 6% chỉ số gốc mỗi cấp, nhân thêm hệ số bậc (bảng TIER_STAT_MULT).
 * - Mỗi câu học tập đúng cho 15 XP tướng (25% thêm mỗi mức khó). Đủ để lên cấp 10 sau khoảng 40 câu.
 * - Năng lượng: +4 mỗi đòn trúng, +2 khi bị đánh, +2 mỗi giây. Long Hóa không tốn năng lượng, bấm để bật hoặc tắt.
 */

import type { CivId } from './civilizations';

export type HeroId = 'kael' | 'wukong' | 'lubu' | 'chucuoi' | 'diepham' | 'vanlong' | 'megumi';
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
  /** Bậc đã có tranh riêng; bậc khác hiện ghi chú "đang dùng tranh tạm". Không khai báo nghĩa là đủ cả 5 bậc. */
  artTiers?: number[];
  /** Tướng dùng được ở mọi nền văn minh (Megumi): tài khoản nào cũng có sẵn, không theo phe đã chọn. */
  anyCiv?: boolean;
  /** Không tặng sẵn cho phe nào: chỉ mở bằng Giếng Ước (Rương Vàng). Mở rồi thì phe nào cũng giữ được. */
  gachaOnly?: boolean;
}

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
        description: 'Bấm để dùng, hồi chiêu 5 giây: 13 đòn trong 2,5 giây, kết thúc bằng một cú Long Quyền.',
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
        id: 'longmach',
        name: 'Long Mạch Tuần Hoàn',
        unlockLevel: 81,
        kind: 'passive',
        icon: `${KAEL_DIR}/skill_huyetmach.webp`,
        description:
          'Nội tại. Mỗi đòn trúng ngoài chuỗi Bách Liệt Quyền (Cuồng Long khi là rồng) giảm 0,2 giây hồi chiêu của Bách Liệt Quyền và Thiên Long Phá Giới (Long Thần Nhất Quyền khi là rồng). Khi Huyết Mạch đủ 15 tầng, Bách Liệt Quyền hồi xong ngay.',
      },
      {
        id: 'longhoa',
        name: 'Nguyên Thủy Long Hóa',
        unlockLevel: 100,
        kind: 'transform',
        icon: `${KAEL_DIR}/skill_longhoa.webp`,
        description:
          'Bấm để hóa rồng, bấm lại để trở về hình người. Khi là rồng: to gấp 1,8 lần, tăng 70% sát thương, 50% phòng thủ, 45% tốc đánh, chạy nhanh hơn 25%, hồi máu bằng 5% sát thương gây ra (15% khi máu dưới 30%).',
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
};

/** Thông số kỹ năng trong trận. Đơn vị thời gian là ms mô phỏng. */
export const SKILL_TUNING = {
  // Đòn thường nặng hơn 15% (trước 0,9 và 1,05) bù cho công gốc hạ 80 → 72; Bách Liệt Quyền không đổi.
  basic: { jabMult: 1.05, crossMult: 1.2, jabHitAt: 110, crossHitAt: 130, energy: 4 },
  // Phải bấm mới ra chiêu (trước tự dùng). Bấm khi chưa áp sát thì giữ lệnh queueMs để kịp chạy tới đối thủ.
  bachliet: { cooldown: 5000, firstAt: 1200, queueMs: 2500 },
  longlan: { cooldown: 14000, hpThreshold: 0.7, shieldPct: 0.24, duration: 6000 },
  // Vẫn tối đa +30% như trước (20 × 1,5%) nhưng đầy nhanh hơn. Đầy tầng: Long Quyền chí mạng ×1,5.
  huyetmach: { maxStacks: 15, perStack: 0.02, finisherCrit: 1.5 },
  // Long Mạch Tuần Hoàn (cấp 81): mỗi đòn trúng ngoài chuỗi Bách Liệt / Cuồng Long giảm hồi chiêu Bách Liệt và Thiên Long.
  longmach: { cdCutMs: 200 },
  thienlong: { cost: 50, cooldown: 12000, castTime: 1500, hitAt: 650, mult: 4.2, width: 150, length: 640 },
  // Long Hóa là công tắc: bấm để hóa rồng, bấm lại để trở về. Không tốn năng lượng, chỉ chờ một nhịp ngắn giữa hai lần bấm.
  // 17/12: chạy nhanh hơn 25% (moveMult), tốc đánh +45% (trước +30%), hút máu 5% sát thương (trước 15%).
  longhoa: { toggleCooldown: 1500, castTime: 700, scale: 1.8, dmg: 0.7, def: 0.5, aspd: 0.45, moveMult: 1.25, lifesteal: 0.05 },
  // ---- Bộ chiêu dạng rồng: thay bộ chiêu hình người khi Long Hóa đang bật (xem KAEL_DRAGON_SKILLS).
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
  // Long Thần Nhất Quyền: thay Thiên Long Phá Giới. Năm nhịp (ms): Tĩnh, Mở mắt, Lướt, Ngưng, Bùng.
  // Từ đầu tới lúc Bùng, cả chiến trường đứng yên; Kael không bị đánh trúng suốt chiêu.
  longthan: {
    cost: 50,
    cooldown: 12000,
    still: 400,
    eyes: 220,
    dash: 280,
    freeze: 600,
    recover: 1000,
    mult: 6,
    critMult: 1.5,
    waveMult: 2,
    waveLength: 560,
    waveWidth: 150,
    stunMs: 2000,
    killPause: 300,
  },
  energy: { max: 100, perHit: 4, perHurt: 2, perSecond: 2 },
};

/**
 * Bộ chiêu dạng rồng của Kael (Long Hóa). Mỗi chiêu thay một chiêu hình người (`replaces`), dùng chung mốc mở khoá
 * và hồi chiêu của chiêu đó. Thanh kỹ năng và bảng Tướng đọc danh sách này.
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
    description: 'Bấm để dùng, hồi chiêu 5 giây. Đấm dồn dập chín cú vào mọi địch quanh thân, khựng lại lấy đà rồi tung cú cuối thật nặng. Càng đông địch, mỗi đòn càng nặng.',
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
    name: 'Long Thần Nhất Quyền',
    icon: `${KAEL_DIR}/skill_longthan.webp`,
    description:
      'Tuyệt kỹ dạng rồng. Cả chiến trường đứng lặng, Kael lướt tới đối thủ mạnh nhất và tung một cú đấm chí mạng. Sóng quyền xuyên ra sau, làm choáng mọi địch trên đường 2 giây.',
  },
] as const;

export type KaelDragonSkillId = (typeof KAEL_DRAGON_SKILLS)[number]['id'];

export function heroDef(id: HeroId): HeroDef {
  return HEROES[id];
}

/** Các tướng thuộc một nền văn minh, theo thứ tự khai báo trong HEROES. Không gồm tướng mọi phe (`anyCiv`). */
export function heroesOfCiv(civ: CivId): HeroId[] {
  return (Object.keys(HEROES) as HeroId[]).filter((id) => HEROES[id].civ === civ && !HEROES[id].anyCiv && !HEROES[id].gachaOnly);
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
