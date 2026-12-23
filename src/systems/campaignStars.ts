import type { AdventureChapterNo } from '../config/campaign';
import {
  CHEST_STEPS,
  chapterStars,
  chestReward,
  chestRewardId,
  countStars,
  STAR_WIN,
  starsEarned,
  type ChestStep,
  type StageOutcome,
} from '../config/campaignStars';
import { ADVENTURE_CHAPTERS } from '../config/campaign';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { adventureBest } from './DailyQuestManager';

/** Các mốc đã đạt ở một ải. Ải qua từ trước khi có hệ thống sao được tính sẵn mốc "Thắng trận". */
export function stageMask(id: number, best = adventureBest()): number {
  return (game().data.campaignStars?.[String(id)] ?? 0) | (id <= best ? STAR_WIN : 0);
}

/** Ghi kết quả một trận Vượt ải. Trả về các mốc vừa đạt lần đầu và toàn bộ mốc đã có. */
export function recordStage(id: number, outcome: StageOutcome): { earned: number; fresh: number; mask: number } {
  const earned = starsEarned(id, outcome);
  // Mốc thắng của ải cũ không tính là mới: người chơi đã qua ải đó rồi.
  const before = stageMask(id);
  const mask = before | earned;
  const data = game().data;
  if (earned && mask !== (data.campaignStars?.[String(id)] ?? 0)) {
    data.campaignStars = { ...data.campaignStars, [String(id)]: mask };
    game().saves.schedule();
    bus.emit('quest:changed');
  }
  return { earned, fresh: earned & ~before, mask };
}

export const starsOfChapter = (chapter: AdventureChapterNo): number => {
  const best = adventureBest();
  return chapterStars(chapter, (id) => stageMask(id, best));
};

export const totalStars = (): number => ADVENTURE_CHAPTERS.reduce((sum, c) => sum + starsOfChapter(c.no), 0);

export type ChestState = 'locked' | 'ready' | 'claimed';

export function chestState(chapter: AdventureChapterNo, step: ChestStep): ChestState {
  if (game().rewards.hasClaimed(chestRewardId(chapter, step))) return 'claimed';
  return starsOfChapter(chapter) >= step ? 'ready' : 'locked';
}

/** Mở rương sao. Trả false khi chưa đủ sao hoặc đã mở. */
export function claimChest(chapter: AdventureChapterNo, step: ChestStep): boolean {
  if (chestState(chapter, step) !== 'ready') return false;
  const rw = chestReward(chapter, step);
  const res = game().rewards.grant({ id: chestRewardId(chapter, step), source: 'campaign', resources: rw.resources, heroXp: rw.heroXp });
  if (res.granted) bus.emit('quest:changed');
  return res.granted;
}

/** Số rương đang chờ mở, dùng cho chấm báo trên nút Viễn chinh. */
export const readyChests = (): number =>
  ADVENTURE_CHAPTERS.reduce((sum, c) => sum + CHEST_STEPS.filter((s) => chestState(c.no, s) === 'ready').length, 0);

export { countStars };
