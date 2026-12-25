/** Tiếng, chữ và rung của Lữ Bố ở Đấu trường. Hình của chiêu nằm trong vfx.ts. */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { LUBU_TUNING } from '../../../config/lubu';

/** Lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    sfx.whoosh();
    shakeScreen(scene, SHAKE_PX.light, 110);
  } else if (e.slot === 2) {
    sfx.whoosh();
    shakeScreen(scene, SHAKE_PX.medium, 130);
  } else if (e.slot === 3) {
    scene.fx.banner(e.x, e.y - 180, 'Ma Thần Giáng Thế', 'Giáng kích gây choáng', 'lubu');
    sfx.roar();
    scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      sfx.rumble();
      shakeScreen(scene, SHAKE_PX.heavy, 165);
    });
  }
}
