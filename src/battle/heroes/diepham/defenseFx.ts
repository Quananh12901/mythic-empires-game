/** Hiệu ứng hình ảnh và tiếng của Diệp Phàm ở Bảo vệ thành và Công thành (chỉ phần vẽ, không đổi số liệu trận). */
import type { HeroFieldScene } from '../../../scenes/HeroFieldScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { type DefenseEvent } from '../../DefenseSim';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { DIEPHAM_TUNING } from '../../../config/diepham';

/** Hiệu ứng lúc tướng này tung chiêu ở Bảo vệ thành và Công thành. */
export function playSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  if (e.kind === 'saint1') {
    scene.fx.groundRing(e.x, e.y + 2, 1.3, 0xffc23a, 0, 0.85);
    sfx.whoosh();
  } else if (e.kind === 'saint2') {
    scene.fx.banner(e.x, e.y - 175, 'Lục Đạo Thánh Quyền Lâm');
    scene.fx.groundRing(e.x, e.y + 2, 1.8, 0xffd76a, 0, 0.9);
    scene.fx.goldSmoke(e.x, e.y, 1.0);
    sfx.roar();
  } else if (e.slot === 1) {
    const c = DIEPHAM_TUNING.hanhtubi;
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.1, 0xffc23a, 0, 0.85);
    const midX = (e.x + e.toX) / 2;
    const midY = (e.y + e.toY) / 2;
    scene.fx.sheetBurst(HERO_VFX_KEYS.diephamDash, 16, 26, midX, midY - 66, Math.abs(e.toX - e.x) + 140, {
      delay: c.dashStart - 40,
      flipX: e.facing < 0,
    });
  } else if (e.slot === 2) {
    const c = DIEPHAM_TUNING.lucdao;
    const last = c.punchTimes.length - 1;
    c.punchTimes.forEach((at, i) => {
      if (i === last) return;
      scene.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 30, e.x + e.facing * 46, e.y - 66 + (i % 2 ? 8 : -8), e.toX, 88, e.facing, {
        delay: at - 40,
        blend: Phaser.BlendModes.SCREEN,
      });
    });
    const fin = c.punchTimes[last];
    const cx = e.x + e.facing * c.range * 0.55;
    scene.fx.sheetBurst(HERO_VFX_KEYS.diephamWheel, 16, 22, cx, e.y - 38, 280, { delay: fin - 120, blend: Phaser.BlendModes.SCREEN });
    scene.fx.groundRing(cx, e.y + 2, 2.1, 0xffc23a, fin, 0.9);
    sfx.whoosh();
  } else if (e.kind === 'skill3') {
    const c = DIEPHAM_TUNING.hienhoa;
    scene.fx.banner(e.x, e.y - 165, 'Hoang Cổ Thánh Thể');
    sfx.roar();
    scene.fx.goldSmoke(e.x, e.y, 1.2);
    scene.fx.sheetBurst(HERO_VFX_KEYS.diephamAwaken, 16, 15, e.x - e.facing * 10, e.y + 20, 420, {
      ground: true,
      blend: Phaser.BlendModes.SCREEN,
    });
    scene.fx.groundRing(e.x, e.y + 2, 3.0, 0xffd76a, c.burstAt, 0.95);
  }
}
