/** Hiệu ứng hình ảnh và tiếng của Tôn Ngộ Không ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'cloud') {
    sfx.whoosh();
    scene.fx.goldSmoke(e.x, e.y, 0.85);
  } else if (e.kind === 'spin') {
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.7, 0xffd76a, 0, 0.85);
  } else if (e.kind === 'clone') {
    scene.fx.banner(e.x, e.y - 155, 'Phân Thân Thuật');
    scene.fx.goldSmoke(e.x, e.y, 1.0);
    sfx.whoosh();
  } else if (e.kind === 'havoc') {
    scene.fx.banner(e.x, e.y - 165, 'Đại Náo Thiên Cung');
    scene.fx.goldSmoke(e.x, e.y, 1.35);
    sfx.roar();
  }
}
