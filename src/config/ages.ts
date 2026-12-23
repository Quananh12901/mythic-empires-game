import type { Resources } from '../core/types';
import { LEVELS_PER_TIER, tierOf } from './evolution';

/**
 * Kỷ nguyên của vương quốc. Mỗi lần Nhà chính tiến hóa là sang một kỷ nguyên mới: làng đổi đồ trưng (config/villageDecor.ts),
 * đông dân hơn (config/villagers.ts) và nhận một phần thưởng duy nhất.
 */
export interface AgeDef {
  no: number;
  name: string;
  /** Một câu kể về thời đại này. */
  text: string;
  /** Thay đổi nhìn thấy được trong làng. */
  sight: string;
  color: string;
  reward: { resources: Partial<Resources>; heroXp: number };
}

export const AGES: readonly AgeDef[] = [
  {
    no: 1,
    name: 'Kỷ Sơ Khai',
    text: 'Vài mái nhà quây quanh đống lửa. Vương quốc nào cũng bắt đầu như thế.',
    sight: 'Lửa trại và giàn phơi trước Nhà chính',
    color: '#e6a15c',
    reward: { resources: { gold: 300, wood: 150, stone: 150, knowledge: 5 }, heroXp: 40 },
  },
  {
    no: 2,
    name: 'Kỷ Bộ Lạc',
    text: 'Cột tổ linh dựng giữa làng, tiếng trống gọi mọi người về họp.',
    sight: 'Cột tổ linh và trống lớn',
    color: '#f0c06a',
    reward: { resources: { gold: 3000, wood: 1500, stone: 1200, knowledge: 30 }, heroXp: 300 },
  },
  {
    no: 3,
    name: 'Kỷ Vương Quốc',
    text: 'Tường đá, cờ xanh và đài phun nước. Láng giềng bắt đầu nể tên bạn.',
    sight: 'Đài phun nước và cờ hiệu',
    color: '#7cc4ff',
    reward: { resources: { gold: 8000, wood: 4000, stone: 3200, knowledge: 70 }, heroXp: 900 },
  },
  {
    no: 4,
    name: 'Kỷ Đế Chế',
    text: 'Sư tử vàng canh cửa, đuốc cháy suốt đêm. Sứ giả từ xa tìm đến học.',
    sight: 'Sư tử vàng và lư lửa',
    color: '#ffd45c',
    reward: { resources: { gold: 18000, wood: 9000, stone: 7500, knowledge: 130 }, heroXp: 2200 },
  },
  {
    no: 5,
    name: 'Kỷ Thần Thoại',
    text: 'Tinh thể tri thức sáng giữa trời. Người đời sau sẽ kể về nơi này.',
    sight: 'Tinh thể bay và cổng vòm trắng',
    color: '#9be8ff',
    reward: { resources: { gold: 35000, wood: 18000, stone: 15000, knowledge: 220 }, heroXp: 5000 },
  },
];

export const ageOf = (townhallLevel: number): AgeDef => AGES[Math.min(AGES.length, tierOf(Math.max(1, townhallLevel))) - 1];

/** Cấp Nhà chính mở kỷ nguyên. */
export const ageLevel = (no: number): number => (no - 1) * LEVELS_PER_TIER + 1;

export const ageEmblem = (no: number): string => `assets/result/age_${no}.webp`;

export const ageRewardId = (no: number): string => `age:${no}`;
