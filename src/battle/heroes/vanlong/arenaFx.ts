/** Hiệu ứng hình ảnh và tiếng của Vân Long ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { VANLONG_TUNING } from '../../../config/vanlong';
import { BASE } from '../../../scenes/arena/shared';
import * as stage from '../../../scenes/arena/stage';
import { formatNumber } from '../../../utils/format';
import { type Unit } from '../../BattleSim';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    // Thủy Long Quyển: vòi rồng nước dựng lên tại tâm xoáy rồi cuốn đối thủ về phía rồng
    const c = VANLONG_TUNING.thuylongquyen;
    sfx.whoosh();
    scene.fx.groundRing(e.toX, e.toY + 2, 1.4, 0x3fd0c9, 0, 0.8);
    scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongVortex, 16, (16 / c.duration) * 1000, e.toX, e.toY + 10, c.radius * 2.6, { ground: true });
  } else if (e.slot === 2) {
    // Long Châu Lôi Kích: ngọc rồng loé sáng trước khi phóng sét
    sfx.whoosh();
    scene.fx.groundRing(e.x, e.y + 2, 1.1, 0xb69cff, 0, 0.85);
  } else {
    // Cửu Thiên Lôi Vũ: rồng gầm, trời tối lại, sấm trút xuống cả chiến trường
    sfx.roar();
    scene.fx.banner(e.x, e.y - 260 * BASE, 'Cửu Thiên Lôi Vũ', 'Sấm trút khắp chiến trường', 'vanlong');
    if (!scene.fx.reduced) scene.cameras.main.flash(260, 120, 110, 220);
    shakeScreen(scene, SHAKE_PX.medium, 300);
  }
}

/** Hiệu ứng trúng đòn của Vân Long: nước bắn tung, sét giáng xuống, mưa sấm. */
export function vanlongHitFx(scene: ArenaScene, tgt: Unit, k: string, damage: number, top: number): void {
  const reduced = scene.fx.reduced;
  if (k === 'vanlongBolt') {
    // Sét Long Châu nhảy từ mục tiêu này sang mục tiêu khác
    scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, tgt.x, tgt.y + 6, 240, { ground: true });
    stage.knock(scene, tgt.id);
    sfx.boom();
  } else if (k === 'vanlongStorm') {
    scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongStorm, 16, 30, tgt.x, tgt.y + 8, 260, { ground: true });
    stage.knock(scene, tgt.id);
  } else if (k === 'vanlongBasic') {
    scene.fx.spark(tgt.x, tgt.y - 90 * BASE, 'L', 0.8, 1);
    if (!reduced) scene.fx.groundRing(tgt.x, tgt.y + 2, 0.7, 0x3fd0c9, 0, 0.6);
    sfx.strike('vanlong');
  }
  if (k === 'vanlongStorm' || k === 'vanlongVortex') {
    scene.fx.burstTotal(k + tgt.id, tgt.x, top, damage);
    return;
  }
  const big = k === 'vanlongBolt';
  scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(damage), big ? 'big' : 'normal');
}
