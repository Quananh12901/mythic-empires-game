/** Tiếng, dòng chữ và rung của Diệp Phàm ở các sân nhìn từ xa. Phần hình ở `vfx.ts`. */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { DIEPHAM_TUNING } from '../../../config/diepham';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { at } from '../../vfx/kit';

/** Lúc tướng này tung chiêu ở các sân nhìn từ xa. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'saint2') {
    scene.fx.banner(e.x, e.y - scene.signature.height * 1.9, 'Lục Đạo Thánh Quyền Lâm');
    sfx.roar();
  } else if (e.kind === 'skill3') {
    scene.fx.banner(e.x, e.y - scene.signature.height * 2.6, 'Hoang Cổ Thánh Thể');
    sfx.roar();
    at(scene.fx, DIEPHAM_TUNING.hienhoa.burstAt, () => {
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 180);
    });
  } else if (e.kind === 'skill2') {
    const c = DIEPHAM_TUNING.lucdao;
    sfx.whoosh();
    at(scene.fx, c.punchTimes[c.punchTimes.length - 1], () => {
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.medium, 140);
    });
  } else if (e.kind === 'skill1' || e.kind === 'saint1') sfx.whoosh();
}
