/** Hiệu ứng hình ảnh và tiếng của Kael ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { BattleSim, type BattleEvent } from '../../BattleSim';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { SKILL_TUNING } from '../../../config/heroes';
import { frameMeta, poseFrame, texKey } from '../../../heroes/kaelArt';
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
      scene.fx.groundRing(u.x, u.y + 2, 2.2 * u.scale * 0.6, 0xffc94a, 0, 0.6);
      break;
    }
    case 'godEyes': {
      // Mở mắt: hai đốm đỏ, tiếng tim đập, đất rung nhẹ.
      const head = { x: u.x + u.facing * 34 * size, y: u.y - height * 0.9 };
      scene.fx.dragonEyes(head.x, head.y, 16 * size, size / 0.62);
      sfx.rumble();
      shake(SHAKE_PX.medium, 160);
      break;
    }
    case 'godDash': {
      // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
      scene.fx.groundCrack(e.x, e.toX, e.y, e.toY, u.scale * 0.6);
      const frame = 'dragon_punch3';
      const m = frameMeta(frame);
      const ox = (m.anchorX ?? m.w / 2) / m.w;
      const oy = (m.anchorY ?? m.h) / m.h;
      const n = scene.fx.reduced ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        scene.fx.ghost(texKey(frame), e.x + (e.toX - e.x) * k, e.y + (e.toY - e.y) * k, size * u.facing, size, ox, oy, 0xffc94a, 0.5 - 0.08 * i, 420, CINE_SPIRIT_DEPTH, 40 * i);
      }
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
      scene.fx.dragonSpirit(texKey(frame), u.x - u.facing * 70 * size, u.y + 8, big * u.facing, big, ox, oy, u.facing, SKILL_TUNING.longthan.freeze, CINE_SPIRIT_DEPTH);
      const fist = scene.heroRig.fist();
      if (fist) scene.fx.spark(fist.x, fist.y, 'R', 1.2, u.facing);
      scene.fx.banner(u.x, u.y + 70, 'Long Thần Nhất Quyền', undefined, 'kael');
      break;
    }
    case 'godBurst': {
      // Bùng: sóng quyền xuyên qua đích, màn hình loé trắng, rung mạnh, lớp tối tan.
      scene.cineDimTarget = 0;
      const fist = scene.heroRig.fist() ?? { x: e.x - u.facing * 20, y: u.y - 100 * size };
      const view = scene.cameras.main.worldView;
      const room = u.facing > 0 ? view.right - fist.x : fist.x - view.x;
      scene.fx.fistWave(fist.x, fist.y, u.facing, Math.max(260, Math.min(SKILL_TUNING.longthan.waveLength, room + 80)), e.y, size / 0.62);
      sfx.ultimate();
      sfx.boom();
      shake(SHAKE_PX.heavy, 320);
      if (!scene.fx.reduced) scene.cameras.main.flash(200, 255, 250, 235);
      break;
    }
    case 'godKill': {
      // Đòn kết liễu: dừng thêm một nhịp, Kael gầm.
      sfx.roar();
      scene.fx.groundRing(u.x, u.y + 2, 2.8 * u.scale * 0.6, 0xff4a3a, 0, 0.9);
      if (!scene.fx.reduced) scene.cameras.main.flash(160, 255, 90, 60);
      break;
    }
    case 'frenzyOn': {
      scene.fx.groundRing(u.x, u.y + 2, 2.6 * u.scale * 0.6, 0xff3a3a, 0, 0.95);
      scene.fx.banner(u.x, u.y + 70, 'Cuồng Bạo', 'Không bị khống chế');
      sfx.roar();
      if (!scene.fx.reduced) scene.cameras.main.flash(180, 255, 60, 50);
      break;
    }
    case 'frenzyOff':
      break;
  }
}
