/** Tiến trình Trí Chiến. Không có trường lưu riêng: trận nào đã nhận thưởng lần đầu là trận đã thắng. */
import { WITS_STAGES, witsRewardId, witsStage, type WitsStage } from '../config/wits';
import { game } from '../core/GameContext';
import { LEARNED_TOPIC } from './learning/QuestionBankProvider';
import type { LearningTopic } from './learning/types';

/** Một trận hỏi khoảng 6 đến 12 câu. Phạm vi ít câu hơn mức này sẽ lặp câu ngay trong trận. */
const ENOUGH_QUESTIONS = 12;

/** Phạm vi câu hỏi khi người chơi chưa tự chọn: bài đã học nếu đủ câu cho một trận, không thì cả môn (null). */
export function witsTopic(topics: LearningTopic[]): string | null {
  return topics.some((t) => t.id === LEARNED_TOPIC && t.count >= ENOUGH_QUESTIONS) ? LEARNED_TOPIC : null;
}

/** Trận cao nhất đã thắng (0: chưa thắng trận nào). */
export function witsBest(): number {
  const { rewards } = game();
  let n = 0;
  while (n < WITS_STAGES.length && rewards.hasClaimed(witsRewardId(n + 1))) n++;
  return n;
}

/** Trận mở khi đã thắng trận ngay trước nó. */
export const witsOpen = (no: number): boolean => no >= 1 && no <= Math.min(WITS_STAGES.length, witsBest() + 1);

/** Nhận thưởng thắng lần đầu. Đã nhận rồi, hoặc trận chưa mở, thì trả null. */
export function claimWits(no: number): WitsStage['reward'] | null {
  if (!witsOpen(no)) return null;
  const { reward } = witsStage(no);
  const id = witsRewardId(no);
  return game().rewards.grant({ id, source: 'wits', ...reward }).granted ? reward : null;
}
