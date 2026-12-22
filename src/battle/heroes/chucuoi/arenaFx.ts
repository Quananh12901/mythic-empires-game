/** Hiệu ứng hình ảnh và tiếng của Chú Cuội ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    // Nguyệt Ảnh Lướt: vệt trăng ngọc lam lướt nhanh + lá đa bay theo
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
    scene.fx.trail(e.x, e.y - 64, e.toX + e.facing * 45, e.toY - 64, 'L', 1.35);
    for (let i = 0; i < (scene.fx.reduced ? 2 : 5); i++) {
      scene.fx.banyanLeaf(e.x + (e.toX - e.x) * (i / 5), e.y - 54, e.facing * 35, 36, 900);
    }
  } else if (e.slot === 2) {
    // Trảm Cành Đa: sóng ánh trăng lá đa (vfx_chucuoi_crescent_4x4) toả rộng hình quạt
    sfx.whoosh();
    scene.fx.groundRing(e.x + e.facing * 20, e.y + 2, 1.5, 0x4fd1c5, 190, 0.88);
    scene.fx.travelingSheetWave(
      HERO_VFX_KEYS.chucuoiCrescent,
      15,
      22,
      e.x + e.facing * 52,
      e.y - 72,
      e.toX,
      260,
      e.facing,
      { delay: 200, blend: Phaser.BlendModes.SCREEN },
    );
    for (let i = 0; i < (scene.fx.reduced ? 3 : 8); i++) {
      scene.fx.banyanLeaf(
        e.x + e.facing * (60 + i * 28),
        e.y - 90 + (i % 3 - 1) * 26,
        e.facing * (50 + Math.random() * 40),
        65 + Math.random() * 40,
        1300,
      );
    }
    shakeScreen(scene, SHAKE_PX.light, 120);
  } else if (e.slot === 3) {
    // Cây Đa Lên Trăng: phát vfx_chucuoi_moon_ascension_4x4 ở giữa chiến trường
    scene.fx.banner(e.x, e.y - 180, 'Cây Đa Lên Trăng', 'Mở Lãnh Địa Mặt Trăng', 'chucuoi');
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 1.9, 0xffd76a, 0, 0.9);
    scene.fx.groundRing(e.toX, e.toY + 2, 2.7, 0x4fd1c5, 160, 0.85);
    scene.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.toX, e.toY + 24, 430, {
      ground: true,
      blend: Phaser.BlendModes.SCREEN,
      alpha: scene.fx.reduced ? 0.26 : 0.39,
    });
  }
}
