/** Hiệu ứng hình ảnh và tiếng của Vân Long ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { VANLONG_TUNING } from '../../../config/vanlong';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  const reduced = scene.fx.reduced;
  if (e.slot === 1) {
    const c = VANLONG_TUNING.thuylongquyen;
    sfx.whoosh();
    scene.fx.groundRing(e.toX, e.toY + 2, 1.4, 0x3fd0c9, 0, 0.8);
    scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongVortex, 16, (16 / c.duration) * 1000, e.toX, e.toY + 10, c.radius * 2.5, { ground: true });
  } else if (e.slot === 2) {
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.1, 0xb69cff, 0, 0.85);
  } else if (e.slot === 3) {
    sfx.roar();
    scene.fx.banner(e.x, e.y - 150, 'Cửu Thiên Lôi Vũ');
    if (!reduced) scene.cameras.main.flash(220, 120, 110, 220);
    shakeScreen(scene, SHAKE_PX.medium, 260);
  }
}
