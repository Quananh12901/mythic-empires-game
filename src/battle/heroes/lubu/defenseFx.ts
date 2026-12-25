/** Tiếng, chữ và rung của Lữ Bố trên các sân nhìn từ xa. Hình của chiêu nằm trong vfx.ts. */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { LUBU_TUNING } from '../../../config/lubu';

/** Lúc tướng này tung chiêu ở Bảo vệ thành, Công thành và Đánh làng. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1 || e.slot === 2) sfx.whoosh();
  else if (e.slot === 3) {
    // Tên chiêu đặt dưới chân để không che bóng Ma Thần.
    scene.fx.banner(e.x, e.y + 70, 'Ma Thần Giáng Thế');
    sfx.roar();
    scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 150);
    });
  }
}
