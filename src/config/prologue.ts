import type { SaveData } from '../core/types';
import type { ArenaRosterId } from './forest';

/**
 * Trận mở đầu: người mới cầm chính tướng đầu tiên của phe mình ở cấp 100, đủ chiêu, đấu một boss khoảng 20 đến 30 giây.
 * Boss ở đây chỉ mang sức của cấp 13, đủ để xem các giai đoạn, Tâm Rễ và vùng cảnh báo mà không sợ thua.
 * Không dùng một tướng cố định, vì có tướng độc quyền (Kael) mà người chơi khác không sở hữu.
 */
export const PROLOGUE: { heroLevel: number; enemyLevel: number; roster: ArenaRosterId } = {
  heroLevel: 100,
  // Cả 7 tướng vẫn thắng nếu không bấm chiêu nào (21 đến 69 giây). Tự tung chiêu thì trận kéo dài từ 10 đến 23 giây.
  enemyLevel: 13,
  roster: 'treantBoss',
};

/**
 * Trang Thử chiêu (`?dev&heroes`): một tướng đủ chiêu, không lính. Đối thủ mang 60% cấp của tướng, nên boss đi hết
 * ba giai đoạn trong khoảng 35 đến 60 giây mà tướng một mình thường hạ được.
 */
export const showcaseEnemyLevel = (heroLevel: number): number => Math.max(1, Math.round(heroLevel * 0.6));

/** Chỉ mời người chưa chơi gì: chưa xem, chưa có kinh nghiệm, chưa trả lời câu nào. */
export function shouldOfferPrologue(d: Pick<SaveData, 'prologueSeen' | 'player' | 'learning'>): boolean {
  return !d.prologueSeen && d.player.xp === 0 && d.learning.answered === 0;
}
