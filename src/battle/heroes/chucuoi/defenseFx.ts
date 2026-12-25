/** Tiếng và dòng tên chiêu của Chú Cuội ở các sân nhìn từ xa. Phần hình nằm ở vfx.ts. */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';

/** Lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 3) {
    scene.fx.banner(e.x, e.y + 70, 'Lãnh Địa Mặt Trăng');
    sfx.roar();
  } else sfx.whoosh();
}
