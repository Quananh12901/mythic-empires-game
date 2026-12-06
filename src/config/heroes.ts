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

export type HeroId = 'kael' | 'wukong';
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
}

/** Cấp tối đa của tướng. Không liên quan đến cấp tối đa công trình. */
export const HERO_MAX_LEVEL = 100;
export const HERO_TIER_LEVELS = [1, 21, 41, 61, 81];
export const TIER_STAT_MULT = [1, 1.15, 1.32, 1.52, 1.75];
export const STAT_GROWTH_PER_LEVEL = 0.06;
export const TEAM_SIZE = 5;

const KAEL_DIR = 'assets/heroes/kael';
const WUKONG_DIR = 'assets/heroes/wukong';

export const HEROES: Record<HeroId, HeroDef> = {
  kael: {
    id: 'kael',
    name: 'Kael',
    title: 'Thái Cổ Long Quyền',
    civ: 'longtoc',
    tierNames: ['Bán Long', 'Long Quyền', 'Long Vương', 'Long Thần', 'Thái Cổ Long Quyền'],
    tierLevels: HERO_TIER_LEVELS,
    maxLevel: HERO_MAX_LEVEL,
    base: { hp: 1200, atk: 80, def: 30, attackInterval: 900, moveSpeed: 150, range: 74 },
    portrait: (tier) => `${KAEL_DIR}/portrait_t${Math.min(5, Math.max(1, tier))}.webp`,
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
        unlockLevel: 10,
        kind: 'auto',
        icon: `${KAEL_DIR}/skill_bachliet.webp`,
        description: 'Tự dùng khi hết hồi chiêu 5 giây: 13 đòn trong 2,5 giây, kết thúc bằng một cú Long Quyền.',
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
        description: 'Nội tại. Mỗi đòn trúng tích một tầng sức mạnh trong trận, tối đa 20 tầng.',
      },
      {
        id: 'thienlong',
        name: 'Thiên Long Phá Giới',
        unlockLevel: 61,
        kind: 'ultimate',
        icon: `${KAEL_DIR}/skill_thienlong.webp`,
        description: 'Tuyệt kỹ. Gọi rồng vàng lao qua chiến trường, gây sát thương lớn lên mọi đối thủ phía trước.',
      },
      {
        id: 'longhoa',
        name: 'Nguyên Thủy Long Hóa',
        unlockLevel: 100,
        kind: 'transform',
        icon: `${KAEL_DIR}/skill_longhoa.webp`,
        description:
          'Bấm để hóa rồng, bấm lại để trở về hình người. Khi là rồng: to gấp 1,8 lần, tăng 70% sát thương, 50% phòng thủ, 30% tốc đánh, hồi máu bằng 15% sát thương gây ra.',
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
    base: { hp: 1050, atk: 86, def: 26, attackInterval: 720, moveSpeed: 185, range: 100 },
    portrait: (tier) => `${WUKONG_DIR}/portrait_t${tier}.webp`,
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
        description: 'Tự dùng khi hết hồi chiêu: hóa lốc vàng, né mọi đòn trong lúc xoay, đánh 3 nhịp quanh mình rồi nện xuống đất.',
      },
      {
        id: 'phanthan',
        name: 'Phân Thân Thuật',
        unlockLevel: 61,
        kind: 'active',
        icon: `${WUKONG_DIR}/skill_phanthan.webp`,
        description: 'Tiêu 50 năng lượng, nhổ lông gọi một phân thân đánh cùng trong 8 giây.',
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
};

/** Thông số kỹ năng trong trận. Đơn vị thời gian là ms mô phỏng. */
export const SKILL_TUNING = {
  basic: { jabMult: 0.9, crossMult: 1.05, jabHitAt: 110, crossHitAt: 130, energy: 4 },
  bachliet: { cooldown: 5000, firstAt: 1200 },
  longlan: { cooldown: 14000, hpThreshold: 0.7, shieldPct: 0.18, duration: 6000 },
  huyetmach: { maxStacks: 20, perStack: 0.015 },
  thienlong: { cost: 50, cooldown: 12000, castTime: 1500, hitAt: 650, mult: 4.2, width: 150, length: 640 },
  // Long Hóa là công tắc: bấm để hóa rồng, bấm lại để trở về. Không tốn năng lượng, chỉ chờ một nhịp ngắn giữa hai lần bấm.
  longhoa: { toggleCooldown: 1500, castTime: 700, scale: 1.8, dmg: 0.7, def: 0.5, aspd: 0.3, lifesteal: 0.15 },
  energy: { max: 100, perHit: 4, perHurt: 2, perSecond: 2 },
};

export function heroDef(id: HeroId): HeroDef {
  return HEROES[id];
}

/** Các tướng thuộc một nền văn minh, theo thứ tự khai báo trong HEROES. */
export function heroesOfCiv(civ: CivId): HeroId[] {
  return (Object.keys(HEROES) as HeroId[]).filter((id) => HEROES[id].civ === civ);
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
