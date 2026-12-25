import type { BuildingTypeId, Resources } from '../core/types';

/**
 * Tiến hóa công trình: cứ LEVELS_PER_TIER cấp thì đổi ngoại hình một lần.
 * Cấp 1-5 là bậc I, 6-10 bậc II, ... Hiện mở 25 cấp (5 bậc).
 * Để mở rộng lên 50 cấp: tăng MAX_LEVEL, thêm tên bậc/màu bậc nếu cần, thêm tranh vào `tiers` của công trình.
 */
export const LEVELS_PER_TIER = 5;
export const MAX_LEVEL = 25;
/** Mức thiết kế tối đa. Các bảng màu và tên bậc đã có đủ cho mức này. */
export const DESIGN_MAX_LEVEL = 50;

export const TIER_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** Màu đặc trưng của từng bậc: đồng, bạc, vàng, lam ngọc, tím, rồi các bậc sau. */
export const TIER_COLORS = [
  { main: 0xc98a4b, css: '#d89a5a', name: 'Đồng' },
  { main: 0xc9d3de, css: '#d7e0ea', name: 'Bạc' },
  { main: 0xf2c14e, css: '#ffd45c', name: 'Vàng' },
  { main: 0x5bc4ff, css: '#6fd0ff', name: 'Lam ngọc' },
  { main: 0xc58bff, css: '#cf9bff', name: 'Tử tinh' },
  { main: 0xff7a6b, css: '#ff8d7f', name: 'Hồng ngọc' },
  { main: 0x7cf2b0, css: '#8ff5bd', name: 'Lục bảo' },
  { main: 0xffffff, css: '#ffffff', name: 'Bạch kim' },
  { main: 0xffb347, css: '#ffbf5e', name: 'Thái dương' },
  { main: 0xb0f0ff, css: '#c2f4ff', name: 'Thiên giới' },
];

export function tierOf(level: number): number {
  return Math.max(1, Math.ceil(Math.max(1, level) / LEVELS_PER_TIER));
}

export const MAX_TIER = tierOf(MAX_LEVEL);

export function tierRange(tier: number): { from: number; to: number } {
  return { from: (tier - 1) * LEVELS_PER_TIER + 1, to: tier * LEVELS_PER_TIER };
}

/** Cấp này là cấp đầu tiên của một bậc mới (6, 11, 16, ...), tức là lần nâng cấp này sẽ tiến hóa. */
export function isEvolutionLevel(level: number): boolean {
  return level > 1 && (level - 1) % LEVELS_PER_TIER === 0;
}

export function tierLabel(tier: number): string {
  return `Bậc ${TIER_NUMERALS[tier - 1] ?? tier}`;
}

export function tierColor(tier: number) {
  return TIER_COLORS[Math.min(TIER_COLORS.length, Math.max(1, tier)) - 1];
}

/** Điều kiện để tiến hóa. Thêm loại mới ở đây và trong BuildingManager.checkRequirement. */
export type Requirement =
  | { kind: 'building'; type: BuildingTypeId; level: number }
  | { kind: 'playerLevel'; level: number }
  | { kind: 'learningCorrect'; count: number };

// ---------- Đường tăng chi phí, thời gian, chỉ số ----------

export interface CurveOptions {
  /** Mỗi cấp cộng thêm bao nhiêu lần giá trị gốc trước khi luỹ thừa. */
  step: number;
  power: number;
  /** Hệ số nhân thêm mỗi khi lên một bậc mới. */
  tierJump: number;
}

export const COST_CURVE: CurveOptions = { step: 0.35, power: 1.55, tierJump: 1.35 };
export const KNOWLEDGE_CURVE: CurveOptions = { step: 0.3, power: 1.15, tierJump: 1.3 };
export const TIME_CURVE: CurveOptions = { step: 0.5, power: 1.35, tierJump: 1.5 };

export function curve(level: number, c: CurveOptions): number {
  const l = Math.max(1, level);
  return Math.pow(1 + c.step * (l - 1), c.power) * Math.pow(c.tierJump, tierOf(l) - 1);
}

const round5 = (v: number) => Math.max(0, Math.round(v / 5) * 5);

/** Chi phí đạt cấp `level`: cấp 1 bằng đúng `base`, tăng dần, nhảy bậc ở mỗi lần tiến hóa. */
export function levelCost(base: Resources, level: number): Resources {
  const f = curve(level, COST_CURVE);
  const k = curve(level, KNOWLEDGE_CURVE);
  return {
    gold: round5(base.gold * f),
    wood: round5(base.wood * f),
    stone: round5(base.stone * f),
    knowledge: Math.round(base.knowledge * k),
  };
}

/** Thời gian (giây) để đạt cấp `level`. */
export function levelSeconds(baseSeconds: number, level: number): number {
  if (baseSeconds <= 0) return 0;
  return Math.round(baseSeconds * curve(level, TIME_CURVE));
}

/** Độ bền công trình, tăng mỗi cấp. Trong trận trên sân làng, máu công trình đúng bằng số này. */
export function durability(base: number, level: number): number {
  return Math.round(base * (1 + 0.22 * (Math.max(1, level) - 1)) * Math.pow(1.15, tierOf(level) - 1));
}
