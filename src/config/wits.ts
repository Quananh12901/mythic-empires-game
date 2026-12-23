/** Trí Chiến: đánh boss bằng câu trả lời đúng. Danh sách trận, đặc tính của boss và số liệu của luật. */
import type { Resources } from '../core/types';
import type { Court } from './courts';
import type { ForestUnitId } from './forest';

export type WitsTraitId = 'regen' | 'quick' | 'armor' | 'frost' | 'rise' | 'void';

export interface WitsTrait {
  name: string;
  /** Một câu nói rõ người chơi phải đối phó thế nào. */
  text: string;
}

export const WITS_TRAITS: Record<WitsTraitId, WitsTrait> = {
  regen: { name: 'Nhựa sống', text: 'Bạn trả lời sai thì boss hồi 6% máu.' },
  quick: { name: 'Áp sát', text: 'Thanh tốc độ cạn nhanh gấp đôi.' },
  armor: { name: 'Giáp dung nham', text: 'Giáp chặn 35% sát thương. Đúng hai câu liền thì giáp vỡ.' },
  frost: { name: 'Băng phủ', text: 'Băng che các đáp án trong 3 giây đầu. Đọc kỹ câu hỏi trước.' },
  rise: { name: 'Bất tử', text: 'Gục lần đầu, boss đứng dậy với 30% máu.' },
  void: { name: 'Màn mê', text: 'Sương che đáp án 3 giây đầu. Bạn trả lời sai thì boss hồi 8% máu.' },
};

export interface WitsStage {
  no: number;
  /** Tên trận, hiện trên thẻ và màn chờ. */
  title: string;
  boss: ForestUnitId;
  court: Court;
  /** Cấp tướng đề xuất. Tướng thấp hơn vẫn thắng được nếu trả lời đúng nhiều. */
  level: number;
  trait: WitsTraitId;
  /** Phần máu tướng mất khi trả lời sai, ở cấp đề xuất. */
  bite: number;
  /** Lời boss nói lúc vào trận. */
  taunt: string;
  reward: { resources: Partial<Resources>; xp: number; heroXp: number };
}

export const WITS_STAGES: readonly WitsStage[] = [
  {
    no: 1,
    title: 'Rễ cây biết hỏi',
    boss: 'treantBoss',
    court: 'forest',
    level: 1,
    trait: 'regen',
    bite: 0.17,
    taunt: 'Muốn qua rừng thì trả lời ta đã.',
    reward: { resources: { gold: 600, wood: 400, stone: 200, knowledge: 12 }, xp: 60, heroXp: 160 },
  },
  {
    no: 2,
    title: 'Kẻ gác hầm mỏ',
    boss: 'shadowBrute',
    court: 'mine',
    level: 12,
    trait: 'quick',
    bite: 0.19,
    taunt: 'Nghĩ chậm là ăn đòn.',
    reward: { resources: { gold: 1200, wood: 700, stone: 700, knowledge: 20 }, xp: 110, heroXp: 320 },
  },
  {
    no: 3,
    title: 'Lò lửa thử tài',
    boss: 'infernoLord',
    court: 'inferno',
    level: 25,
    trait: 'armor',
    bite: 0.2,
    taunt: 'Một câu đúng chưa làm xước được giáp của ta.',
    reward: { resources: { gold: 2200, wood: 1100, stone: 1300, knowledge: 32 }, xp: 180, heroXp: 560 },
  },
  {
    no: 4,
    title: 'Ngai băng im lặng',
    boss: 'frostQueen',
    court: 'frost',
    level: 40,
    trait: 'frost',
    bite: 0.21,
    taunt: 'Đọc cho kỹ. Băng của ta tan chậm lắm.',
    reward: { resources: { gold: 3600, wood: 1900, stone: 1900, knowledge: 48 }, xp: 260, heroXp: 900 },
  },
  {
    no: 5,
    title: 'Câu đố dưới lăng mộ',
    boss: 'pharaoh',
    court: 'desert',
    level: 60,
    trait: 'rise',
    bite: 0.22,
    taunt: 'Ngươi thắng được ta một lần. Còn lần thứ hai?',
    reward: { resources: { gold: 5400, wood: 2800, stone: 3000, knowledge: 70 }, xp: 380, heroXp: 1400 },
  },
  {
    no: 6,
    title: 'Vô Minh',
    boss: 'voMinh',
    court: 'sky',
    level: 80,
    trait: 'void',
    bite: 0.23,
    taunt: 'Ta đã nuốt hết ký ức của vương quốc này. Ngươi còn nhớ được gì?',
    reward: { resources: { gold: 9000, wood: 4500, stone: 4500, knowledge: 120 }, xp: 600, heroXp: 2400 },
  },
];

export const witsStage = (no: number): WitsStage => WITS_STAGES[Math.min(WITS_STAGES.length, Math.max(1, Math.round(no))) - 1];
/** Mã thưởng lần đầu của một trận. Nhật ký thưởng giữ mã này mãi, nên nó cũng là dấu đã thắng. */
export const witsRewardId = (no: number): string => `wits:${no}`;

/** Số liệu của luật. Mọi phần máu tính theo máu tối đa của bên bị đánh. */
export const WITS = {
  /** Một câu đúng ở cấp đề xuất, chưa có chuỗi, thanh tốc độ đã cạn. */
  hit: 0.09,
  /** Mỗi câu đúng liên tiếp sau câu đầu cộng thêm chừng này, tối đa `streakCap` bậc. */
  streakStep: 0.15,
  streakCap: 5,
  /** Thanh tốc độ còn đầy thì cộng thêm chừng này. */
  speedBonus: 0.25,
  /** Cứ chừng này câu đúng liên tiếp thì có Khiên Tri Thức (giữ tối đa một khiên). */
  shieldEvery: 4,
  /** Tướng hơn hoặc kém cấp đề xuất: mỗi cấp đổi chừng này, trong khoảng cho phép. */
  level: { hit: 0.02, min: 0.7, max: 1.6, hurt: 0.012, hurtMin: 0.65, hurtMax: 1.35 },
  /** Giáp dung nham còn nguyên khi chuỗi đúng dưới mức này. */
  armor: { cut: 0.35, breakAt: 2 },
  regen: 0.06,
  voidRegen: 0.08,
  /** Đáp án bị che lúc đầu (ms). */
  veilMs: 3000,
  /** Thanh tốc độ (ms): đủ để đọc hết câu hỏi và đáp án rồi nghĩ. */
  bar: { base: 7000, perChar: 55, min: 9000, max: 42000 },
} as const;
