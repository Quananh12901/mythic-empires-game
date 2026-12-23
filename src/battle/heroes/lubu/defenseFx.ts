/** Hiệu ứng hình ảnh và tiếng của Lữ Bố ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { LUBU_TUNING } from '../../../config/lubu';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
    scene.fx.trail(e.x, e.y - 64, e.toX + e.facing * 48, e.toY - 64, 'R', 1.45);
  } else if (e.slot === 2) {
    sfx.whoosh();
    scene.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.5, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
    scene.fx.travelingSheetWave(HERO_VFX_KEYS.lubuCrescent, 15, 22, e.x + e.facing * 54, e.y - 70, e.toX, 240, e.facing, {
      delay: 200,
      blend: Phaser.BlendModes.SCREEN,
    });
  } else if (e.slot === 3) {
    scene.fx.banner(e.x, e.y - 165, 'Ma Thần Giáng Thế');
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 1.7, 0xc8322b, 0, 0.95);
    scene.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 350, {
      delay: LUBU_TUNING.mathan.slamAt - 60,
      ground: true,
      blend: Phaser.BlendModes.SCREEN,
    });
    scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 150);
    });
  }
}
