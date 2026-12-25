/** Hiệu ứng hình ảnh và tiếng của Diệp Phàm ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { at } from '../../vfx/kit';
import { DIEPHAM_TUNING } from '../../../config/diepham';
import * as heroDraw from '../../../scenes/arena/heroDraw';
import * as stage from '../../../scenes/arena/stage';
import { formatNumber } from '../../../utils/format';
import { BattleSim, type BattleEvent, type Unit } from '../../BattleSim';
import { BASE } from '../../../scenes/arena/shared';
import { saintWave, skyFist, stompCrater } from './vfx';

/** Tiếng và rung lúc tung chiêu ở Đấu trường. Phần hình ở `vfx.ts`. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.slot === 1) {
    sfx.whoosh();
    at(scene.fx, DIEPHAM_TUNING.hanhtubi.dashEnd, () => shakeScreen(scene, SHAKE_PX.light, 110));
  } else if (e.slot === 2) {
    const c = DIEPHAM_TUNING.lucdao;
    sfx.whoosh();
    at(scene.fx, c.punchTimes[c.punchTimes.length - 1], () => sfx.boom());
  } else if (e.slot === 3) {
    sfx.roar();
    at(scene.fx, DIEPHAM_TUNING.hienhoa.burstAt, () => {
      sfx.boom();
      sfx.rumble();
      shakeScreen(scene, SHAKE_PX.heavy, 180);
    });
  }
}

/** Tia lửa, số sát thương và tiếng đấm cho đòn của Diệp Phàm. */
export function diephamHitFx(scene: ArenaScene, sim: BattleSim, att: Unit, tgt: Unit, k: string, damage: number, top: number, hand?: 'L' | 'R'): void {
  const saint = sim.isSaint(att);
  const heavy = k === 'diephamHeavy' || k === 'diephamFinal' || k === 'diephamSkill3' || k === 'diephamStomp' || k === 'diephamFist';
  const power = k === 'diephamSplash' ? 0.6 : heavy ? 1.6 : k === 'diephamSkill2' ? 0.85 : 1.05;
  scene.fx.spark(tgt.x, tgt.y - 90 * BASE, hand ?? 'R', saint ? power * 1.25 : power, att.facing);
  if (heavy || k === 'diephamSkill1') stage.knock(scene, tgt.id);
  if (k === 'diephamFinal') shakeScreen(scene, SHAKE_PX.medium, 140);
  const suffix = k === 'diephamFinal' || k === 'diephamStomp' ? ' · Choáng' : '';
  if (k === 'diephamSkill2' || k === 'diephamFinal' || k === 'diephamFist') {
    scene.fx.burstTotal((k === 'diephamFinal' ? 'diephamSkill2' : k) + tgt.id, tgt.x, top, damage, suffix);
  } else scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(damage)}${suffix}`, heavy ? 'big' : 'normal');
  if (heavy) sfx.boom();
  else sfx.punch(hand ?? 'R', k === 'diephamBasic' ? 'jab' : 'cross');
}

/** Sự kiện bộ chiêu dạng Thánh Thể: gọi hình trong `vfx.ts` đúng chỗ, kèm tiếng và rung. */
export function playSaintFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'saintFx' }>): void {
  const fx = scene.fx;
  const hero = scene.sim?.unit(e.unit);
  const h = hero ? heroDraw.heroHeight(scene, hero) : 230;
  if (e.fx === 'wave') saintWave(fx, e.x, e.y, e.toX, h, e.facing);
  else if (e.fx === 'leap') at(fx, e.delay, () => sfx.whoosh());
  else if (e.fx === 'crater') {
    stompCrater(fx, e.x, e.y, h, e.facing);
    sfx.boom();
    sfx.rumble();
    shakeScreen(scene, SHAKE_PX.heavy, 200);
  } else if (e.fx === 'call') sfx.roar();
  else if (e.fx === 'fist') {
    const c = DIEPHAM_TUNING.quyenlam;
    const d = Math.max(0, e.delay);
    skyFist(fx, e.x, e.y, h, e.facing, hero?.x ?? e.x - e.facing * 200, hero?.y ?? e.y, d, Math.round(d / c.interval));
    at(fx, d + c.flyMs, () => {
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.medium, 110);
    });
  }
}
