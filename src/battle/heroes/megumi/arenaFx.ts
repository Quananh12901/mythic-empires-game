/** Hiệu ứng hình ảnh và tiếng của Megumi ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { BASE } from '../../../scenes/arena/shared';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  // Hình vẽ ở vfx.ts; ở đây chỉ còn tiếng và chữ.
  sfx.whoosh();
  if (e.slot === 3) scene.fx.banner(e.x, e.y - 300 * BASE, 'Đại Triệu Hồi', 'Thập Chủng Ảnh Pháp', 'megumi');
  if (e.slot === 4) scene.fx.number(e.x, e.y - 130, 'Trấn Bóng', 'shield', '#b9a3ff');
}
