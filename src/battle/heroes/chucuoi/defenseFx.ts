/** Hiệu ứng hình ảnh và tiếng của Chú Cuội ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
    scene.fx.trail(e.x, e.y - 62, e.toX + e.facing * 44, e.toY - 62, 'L', 1.35);
  } else if (e.slot === 2) {
    sfx.whoosh();
    scene.fx.travelingSheetWave(HERO_VFX_KEYS.chucuoiCrescent, 15, 22, e.x + e.facing * 50, e.y - 68, e.toX, 245, e.facing, {
      delay: 190,
      blend: Phaser.BlendModes.SCREEN,
    });
  } else if (e.slot === 3) {
    scene.fx.banner(e.x, e.y - 165, 'Lãnh Địa Mặt Trăng');
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 2.5, 0x4fd1c5, 120, 0.9);
    scene.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.x, e.y + 22, 400, {
      ground: true,
      blend: Phaser.BlendModes.SCREEN,
    });
  }
}
