/** Hiệu ứng hình ảnh và tiếng của Vân Long ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { BASE } from '../../../scenes/arena/shared';
import * as stage from '../../../scenes/arena/stage';
import { formatNumber } from '../../../utils/format';
import { type Unit } from '../../BattleSim';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  // Hình của cả ba chiêu nằm ở vfx.ts; ở đây chỉ tiếng, tên chiêu và rung.
  if (e.slot !== 3) sfx.whoosh();
  else {
    // Cửu Thiên Lôi Vũ: rồng gầm, trời tối lại, sấm trút xuống cả chiến trường
    sfx.roar();
    scene.fx.banner(e.x, e.y - 260 * BASE, 'Cửu Thiên Lôi Vũ', 'Sấm trút khắp chiến trường', 'vanlong');
    shakeScreen(scene, SHAKE_PX.medium, 300);
  }
}

/** Tiếng, giật hình và số sát thương lúc trúng đòn. Nước và sét vẽ ở vfx.ts. */
export function vanlongHitFx(scene: ArenaScene, tgt: Unit, k: string, damage: number, top: number): void {
  if (k === 'vanlongBolt') {
    stage.knock(scene, tgt.id);
    sfx.boom();
  } else if (k === 'vanlongStorm') {
    stage.knock(scene, tgt.id);
  } else if (k === 'vanlongBasic') {
    sfx.strike('vanlong');
  }
  if (k === 'vanlongStorm' || k === 'vanlongVortex') {
    scene.fx.burstTotal(k + tgt.id, tgt.x, top, damage);
    return;
  }
  const big = k === 'vanlongBolt';
  scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(damage), big ? 'big' : 'normal');
}
