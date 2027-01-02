import type { Resources } from '../core/types';
import { ADVENTURE_MAX_STAGE, adventureStage, adventureStagesOfChapter, type AdventureChapterNo } from './campaign';

/**
 * Sao của Vượt ải. Mỗi ải có ba mốc, mỗi mốc đạt được ở lần đánh nào cũng giữ lại (không cần đạt cả ba trong một trận).
 * Bản lưu giữ một số nguyên cho mỗi ải: cộng các bit của mốc đã đạt.
 */
export const STAR_WIN = 1;
export const STAR_HEALTH = 2;
export const STAR_SPEED = 4;
export const STAR_BITS = [STAR_WIN, STAR_HEALTH, STAR_SPEED] as const;
export const STARS_PER_STAGE = STAR_BITS.length;

/** Phần máu cả đội phải còn khi thắng để đạt mốc thứ hai. */
export const STAR_HEALTH_RATE = 0.5;

/**
 * Giờ mốc từng ải (giây trong trận), đo lại ngày 02/01/2027 khi địch bắt đầu kéo ra nhiều đợt. Mỗi ải đánh thử bằng đội 1, 2,
 * 3 và 5 tướng có kèm lính, đúng cấp đề xuất, tự tung chiêu. Mốc nằm quanh giờ thắng ở giữa của các đội, nên đi mấy tướng cũng
 * với tới, và cao hơn vài cấp là chắc chắn đạt. Ải boss tính theo đội từ ba tướng trở lên. Đổi số quái ở `HORDE` thì đo lại.
 */
const PAR_SECONDS: readonly number[] = [
  34, 35, 35, 36, 68, 30, 30, 32, 35, 68, 32, 32, 35, 35, 66, 36, 38, 68, 68, 72, 36, 36, 38, 42, 84, 36, 36, 38, 38, 72,
];

export const stageParSeconds = (id: number): number => PAR_SECONDS[Math.min(PAR_SECONDS.length, Math.max(1, Math.floor(id))) - 1];

export interface StageOutcome {
  won: boolean;
  /** Thời gian trận, giây. */
  seconds: number;
  /** Tổng máu còn lại của cả đội chia cho tổng máu tối đa, 0..1. Tướng đã gục tính là 0. */
  health: number;
}

/** Các mốc đạt được trong một trận. Thua thì không có mốc nào. */
export function starsEarned(id: number, o: StageOutcome): number {
  if (!o.won) return 0;
  return STAR_WIN | (o.health >= STAR_HEALTH_RATE ? STAR_HEALTH : 0) | (o.seconds <= stageParSeconds(id) ? STAR_SPEED : 0);
}

export const countStars = (mask: number): number => STAR_BITS.filter((b) => mask & b).length;

/** Tên ba mốc của một ải, theo thứ tự `STAR_BITS`. */
export const starGoals = (id: number): string[] => [
  'Thắng trận',
  `Cả đội còn từ ${STAR_HEALTH_RATE * 100}% máu`,
  `Thắng trong ${stageParSeconds(id)} giây`,
];

/** Rương sao của mỗi chương: đủ số sao thì mở, mỗi rương một lần. */
export const CHEST_STEPS = [5, 10, 15] as const;
export type ChestStep = (typeof CHEST_STEPS)[number];

export const chestRewardId = (chapter: AdventureChapterNo, step: ChestStep): string => `campaign:stars:${chapter}:${step}`;

export function chestReward(chapter: AdventureChapterNo, step: ChestStep): { resources: Partial<Resources>; heroXp: number } {
  const k = step === 5 ? 1 : step === 10 ? 2.2 : 4.5;
  const n = (base: number) => Math.round((base * chapter * k) / 10) * 10;
  return {
    resources: { gold: n(400), wood: n(150), stone: n(150), knowledge: Math.round(4 * chapter * k) },
    heroXp: Math.round(30 * chapter * k),
  };
}

/** Tổng sao của một chương. `maskOf` trả các mốc đã đạt của từng ải. */
export const chapterStars = (chapter: AdventureChapterNo, maskOf: (id: number) => number): number =>
  adventureStagesOfChapter(chapter).reduce((sum, s) => sum + countStars(maskOf(s.id)), 0);

/** Sửa dữ liệu sao đọc từ bản lưu: chỉ giữ ải có thật và ba bit của mốc. */
export function sanitizeStars(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 1 || id > ADVENTURE_MAX_STAGE || typeof v !== 'number' || !Number.isFinite(v)) continue;
    const mask = Math.floor(v) & (STAR_WIN | STAR_HEALTH | STAR_SPEED);
    if (mask) out[String(adventureStage(id).id)] = mask;
  }
  return out;
}
