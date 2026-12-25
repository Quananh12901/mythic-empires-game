/** Tiếng và chữ của Tôn Ngộ Không ở Bảo vệ thành và Công thành (chỉ tiếng và chữ; hình nằm ở vfx.ts). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'cloud') {
    sfx.whoosh();
  } else if (e.kind === 'spin') {
    sfx.whoosh();
  } else if (e.kind === 'clone') {
    scene.fx.banner(e.x, e.y - 155, 'Phân Thân Thuật');
    sfx.whoosh();
  } else if (e.kind === 'havoc') {
    scene.fx.banner(e.x, e.y - 165, 'Đại Náo Thiên Cung');
    sfx.roar();
  }
}
