/** Hiệu ứng hình ảnh và tiếng của Kael ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { BattleSim, type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { SKILL_TUNING } from '../../../config/heroes';
import { frameMeta, poseFrame, texKey } from '../../../heroes/kaelArt';
import { eyeOf } from './forms';
import * as v from './vfx';
import { BASE, CINE_SPIRIT_DEPTH } from '../../../scenes/arena/shared';

/** Các nhịp hiển thị chiêu dạng rồng: năm nhịp Long Thần Nhất Quyền, Cuồng Bạo. */
export function playDragonFx(scene: ArenaScene, sim: BattleSim, e: Extract<BattleEvent, { type: 'dragonFx' }>): void {
  const u = sim.unit(e.unit);
  if (!u) return;
  const size = BASE * u.scale;
  const height = scene.heroRig.height(u.scale);
  const shake = (px: number, ms: number) => shakeScreen(scene, px, ms);
  switch (e.fx) {
    case 'godStill': {
      // Tĩnh: chiến trường tối lại, chỉ còn Kael sáng.
      scene.cineDimTarget = scene.fx.reduced ? 0.45 : 0.7;
      v.godStill(scene.fx, u.x, u.y, u.facing, height);
      break;
    }
    case 'godEyes': {
      // Mở mắt: khe mắt đỏ, tiếng tim đập, đất rung nhẹ.
      v.godEyes(scene.fx, eyeOf(scene.heroRig.body, u.x, u.y, u.facing, height), u.facing, height);
      sfx.rumble();
      shake(SHAKE_PX.medium, 160);
      break;
    }
    case 'godDash': {
      // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
      v.godDash(scene.fx, scene.heroRig.body, e.x, e.y, e.toX, e.toY, u.facing, height);
      sfx.whoosh();
      break;
    }
    case 'godFreeze': {
      // Ngưng: nắm đấm chạm ngực, im lặng, tên chiêu, bóng rồng nguyên thủy khổng lồ cùng tư thế sau lưng.
      const frame = poseFrame('dragon', 'crossR', 0);
      const m = frameMeta(frame);
      const ox = (m.anchorX ?? m.w / 2) / m.w;
      const oy = (m.anchorY ?? m.h) / m.h;
      const big = size * 2.6;
      v.godSpirit(scene.fx, texKey(frame), u.x - u.facing * 70 * size, u.y + 8, big * u.facing, big, ox, oy, u.facing, CINE_SPIRIT_DEPTH);
      const fist = scene.heroRig.fist();
      if (fist) v.godFreeze(scene.fx, fist, u.facing, height);
      scene.fx.banner(u.x, u.y + 70, 'Long Thần Nhất Quyền', undefined, 'kael');
      break;
    }
    case 'godBurst': {
      // Bùng: sóng quyền xuyên qua đích, nền loé đỏ, rung mạnh, lớp tối tan.
      scene.cineDimTarget = 0;
      const fist = scene.heroRig.fist() ?? { x: e.x - u.facing * 20, y: u.y - 100 * size };
      const view = scene.cameras.main.worldView;
      const room = u.facing > 0 ? view.right - fist.x : fist.x - view.x;
      v.godBurst(scene.fx, fist, u.facing, Math.max(260, Math.min(SKILL_TUNING.longthan.waveLength, room + 80)), e.y, height);
      sfx.ultimate();
      sfx.boom();
      shake(SHAKE_PX.heavy, 320);
      break;
    }
    case 'godKill': {
      // Đòn kết liễu: dừng thêm một nhịp, Kael gầm.
      sfx.roar();
      v.roarBlast(scene.fx, scene.heroRig.body, u.x, u.y, u.facing, height);
      if (!scene.fx.reduced) scene.cameras.main.flash(160, 255, 90, 60);
      break;
    }
    case 'frenzyOn': {
      v.roarBlast(scene.fx, scene.heroRig.body, u.x, u.y, u.facing, height);
      scene.fx.banner(u.x, u.y + 70, 'Cuồng Bạo', 'Không bị khống chế');
      sfx.roar();
      if (!scene.fx.reduced) scene.cameras.main.flash(180, 255, 60, 50);
      break;
    }
    case 'frenzyOff':
      break;
  }
}
