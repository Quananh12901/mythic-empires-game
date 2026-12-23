/** Hiệu ứng hình ảnh và tiếng của Kael ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'ultimate') {
    scene.fx.banner(e.x, e.y - 165, 'Thiên Long Phá Giới');
    scene.fx.groundRing(e.x, e.y + 2, 2.2, 0xffc94a, 0, 0.9);
    sfx.roar();
  } else if (e.kind === 'godfist') {
    // Tên chiêu hiện ở nhịp Ngưng (godFreeze) cùng bóng rồng, như ở Đấu trường.
    sfx.rumble();
  } else if (e.kind === 'transform') {
    scene.fx.banner(e.x, e.y - 175, 'Nguyên Thủy Long Hóa');
    sfx.roar();
  } else if (e.kind === 'rampage') {
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 1.8, 0xff6a3a, 0, 0.85);
  }
}
