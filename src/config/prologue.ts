import type { SaveData } from '../core/types';
import type { ArenaRosterId } from './forest';

/**
 * Trận mở đầu: người mới cầm chính tướng đầu tiên của phe mình ở cấp 100, đủ chiêu, đấu một boss khoảng 20 đến 30 giây.
 * Không dùng một tướng cố định, vì có tướng độc quyền (Kael) mà người chơi khác không sở hữu.
 */
export const PROLOGUE: { heroLevel: number; enemyLevel: number; roster: ArenaRosterId } = {
  heroLevel: 100,
  // Khi chỉ dùng đúng bộ kỹ năng của từng tướng, cả 7 tướng vẫn thắng nếu không bấm chiêu.
  // Với hạt giống kiểm thử, tự tung chiêu thì trận kéo dài từ 8 đến 15 giây.
  enemyLevel: 45,
  roster: 'treantBoss',
};

/** Chỉ mời người chưa chơi gì: chưa xem, chưa có kinh nghiệm, chưa trả lời câu nào. */
export function shouldOfferPrologue(d: Pick<SaveData, 'prologueSeen' | 'player' | 'learning'>): boolean {
  return !d.prologueSeen && d.player.xp === 0 && d.learning.answered === 0;
}
