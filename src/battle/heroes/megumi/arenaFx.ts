/** Hiệu ứng hình ảnh và tiếng của Megumi ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { BASE } from '../../../scenes/arena/shared';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  // Kết ấn: vũng bóng tím loang dưới chân hoặc chỗ thức thần sắp hiện ra.
  sfx.whoosh();
  scene.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 2.2 : 1.2, 0x2a1d55, 0, 0.95);
  scene.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 1.6 : 0.8, 0x7a5cff, 80, 0.8);
  if (e.slot === 3) scene.fx.banner(e.x, e.y - 260 * BASE, 'Đại Triệu Hồi', 'Thập Chủng Ảnh Pháp', 'megumi');
  if (e.slot === 4) scene.fx.number(e.x, e.y - 130, 'Trấn Bóng', 'shield', '#b9a3ff');
}
