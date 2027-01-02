/** Hiệu ứng hình ảnh và tiếng của Kael ở các trận trên sân làng (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';

/** Hiệu ứng lúc Kael tung chiêu trên sân làng. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'ultimate') {
    scene.fx.banner(e.x, e.y - 165, 'Thiên Long Phá Giới');
    sfx.roar();
  } else if (e.kind === 'transform') {
    scene.fx.banner(e.x, e.y - 175, 'Nguyên Thủy Long Hóa');
    sfx.roar();
  } else if (e.kind === 'rampage') {
    sfx.roar();
  }
}
