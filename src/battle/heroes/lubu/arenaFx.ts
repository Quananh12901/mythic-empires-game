/** Hiệu ứng hình ảnh và tiếng của Lữ Bố ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { LUBU_TUNING } from '../../../config/lubu';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    // Xích Thố Đột Kích: vệt thương đỏ rực xuyên tuyến + bụi lửa
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
    scene.fx.dust(e.x, e.y, scene.fx.reduced ? 3 : 7, 1.1, e.facing);
    scene.fx.trail(e.x, e.y - 68, e.toX + e.facing * 50, e.toY - 68, 'R', 1.5);
    shakeScreen(scene, SHAKE_PX.light, 110);
  } else if (e.slot === 2) {
    // Bá Vương Trảm: sóng trăng khuyết lửa (vfx_lubu_crescent_4x4) phóng rộng về trước
    sfx.whoosh();
    scene.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.55, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
    scene.fx.travelingSheetWave(
      HERO_VFX_KEYS.lubuCrescent,
      15,
      22,
      e.x + e.facing * 56,
      e.y - 74,
      e.toX,
      255,
      e.facing,
      { delay: 210, blend: Phaser.BlendModes.SCREEN },
    );
    shakeScreen(scene, SHAKE_PX.medium, 130);
  } else if (e.slot === 3) {
    // Ma Thần Giáng Thế: tụ hắc-huyết khí -> nhảy cao -> nện xuống kích nổ vfx_lubu_ultimate_4x4
    scene.fx.banner(e.x, e.y - 180, 'Ma Thần Giáng Thế', 'Giáng kích gây choáng', 'lubu');
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 1.8, 0xc8322b, 0, 0.95);
    scene.fx.dust(e.x, e.y, scene.fx.reduced ? 4 : 9, 1.25, 0);
    const slamDelay = LUBU_TUNING.mathan.slamAt - 60;
    scene.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 370, {
      delay: slamDelay,
      ground: true,
      blend: Phaser.BlendModes.SCREEN,
    });
    scene.fx.groundRing(e.toX, e.toY + 2, 2.5, 0xff4b2b, LUBU_TUNING.mathan.slamAt, 0.95);
    scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      sfx.rumble();
      if (!scene.fx.reduced) scene.fx.rocks(e.toX, e.toY, 9, e.facing, 1.15);
      shakeScreen(scene, SHAKE_PX.heavy, 165);
    });
  }
}
