/** Tiếng, dòng tên chiêu và rung màn hình của Chú Cuội ở Đấu trường. Phần hình nằm ở vfx.ts. */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';

/** Lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 3) {
    // Đặt dưới chân để không che cây và trăng.
    scene.fx.banner(e.x, e.y + 74, 'Cây Đa Lên Trăng', 'Mở Lãnh Địa Mặt Trăng', 'chucuoi');
    sfx.roar();
    return;
  }
  sfx.whoosh();
  if (e.slot === 2) shakeScreen(scene, SHAKE_PX.light, 120);
}
