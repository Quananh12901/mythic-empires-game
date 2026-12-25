/** Hiệu ứng hình ảnh và tiếng của Vân Long ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { SHAKE_PX, shakeScreen } from '../../screenShake';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  // Hình của cả ba chiêu nằm ở vfx.ts; ở đây chỉ tiếng, tên chiêu và rung.
  if (e.slot !== 3) {
    sfx.whoosh();
    return;
  }
  sfx.roar();
  scene.fx.banner(e.x, e.y - 150, 'Cửu Thiên Lôi Vũ');
  shakeScreen(scene, SHAKE_PX.medium, 260);
}
