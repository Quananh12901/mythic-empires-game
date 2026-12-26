/** Hiệu ứng chiêu của tướng thống lĩnh và Phó tướng ở Bảo vệ thành, Lãnh Địa Mặt Trăng và màn tối khi dừng hình. */
import type { HeroFieldScene } from '../HeroFieldScene';
import { sfx } from '../../audio/Sfx';
import { DefenseSim, type DefenseEvent } from '../../battle/DefenseSim';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { SKILL_TUNING } from '../../config/heroes';
import { frameMeta, poseFrame, texKey } from '../../heroes/kaelArt';
import { formatNumber } from '../../utils/format';
import { KAEL_BASE, CINE_SPIRIT_DEPTH } from './shared';
import { eyeOf } from '../../battle/heroes/kael/forms';
import * as kaelVfx from '../../battle/heroes/kael/vfx';
import * as kaelDefenseFx from '../../battle/heroes/kael/defenseFx';
import * as wukongDefenseFx from '../../battle/heroes/wukong/defenseFx';
import * as vanlongDefenseFx from '../../battle/heroes/vanlong/defenseFx';
import * as vanlongVfx from '../../battle/heroes/vanlong/vfx';
import * as diephamDefenseFx from '../../battle/heroes/diepham/defenseFx';
import { FAR, saintEnd, saintWave, skyFist, stompCrater } from '../../battle/heroes/diepham/vfx';
import { at } from '../../battle/vfx/kit';
import * as lubuDefenseFx from '../../battle/heroes/lubu/defenseFx';
import * as chucuoiDefenseFx from '../../battle/heroes/chucuoi/defenseFx';
import * as oneLookFx from '../../battle/heroes/oneLookFx';
import { oneLook } from '../../config/heroArt';
import type { HeroId } from '../../config/heroes';
import { moonAmbient } from '../../battle/heroes/chucuoi/domain';

export function playCommanderSkillFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  playCommanderSkillFxByHero(e.heroId)?.(scene, e);
}

export function playCommanderSubFx(scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroFx' }>): void {
  switch (e.fx) {
    case 'shield':
      if (e.on) scene.fx.shieldPop(e.x, e.y - 54, 0.92);
      sfx.shield(!!e.on);
      break;
    case 'heal':
      if (e.amount) {
        scene.fx.groundRing(e.x, e.y + 2, 1.0, 0x4fd1c5, 0, 0.8);
        scene.fx.number(e.x, e.y - 118, `+${formatNumber(e.amount)}`, 'heal');
      }
      break;
    case 'dodge':
      scene.fx.number(e.x, e.y - 115, 'Né', 'shield');
      break;
    case 'parry':
      scene.fx.parryFlash(e.x + (e.facing ?? 1) * 44, e.y - 68, e.facing ?? 1, 1.1);
      scene.fx.number(e.x, e.y - 125, 'Gạt', 'shield');
      sfx.whoosh();
      break;
    case 'transform':
      // Kael tự vẽ lúc hoá rồng (heroes/kael/vfx.ts).
      if (scene.leader?.heroId !== 'kael') scene.fx.transformBurst(e.x, e.y, 120);
      if (e.on) shakeScreen(scene, SHAKE_PX.medium, 150);
      break;
    case 'saint':
      // Lúc hiện Thánh Thể đã có hình ở chiêu 3; ở đây chỉ vẽ lúc trở về hình người.
      if (!e.on) saintEnd(scene.fx, e.x, e.y, scene.signature.height);
      break;
    case 'revive':
      scene.fx.banner(e.x, e.y - 150, 'Kim Huyết Bất Diệt');
      scene.fx.goldSmoke(e.x, e.y, 1.2);
      scene.fx.groundRing(e.x, e.y + 2, 2.4, 0xffd76a, 0, 0.95);
      sfx.roar();
      break;
    case 'bloodline':
      scene.fx.banner(e.x, e.y - 150, 'Huyết Mạch Thức Tỉnh');
      scene.fx.groundRing(e.x, e.y + 2, 2.4, 0xff3a3a, 0, 0.95);
      sfx.roar();
      break;
    case 'godStill':
      // Tĩnh: chiến trường tối lại và đứng yên, chỉ còn Kael sáng.
      scene.cineDimTarget = scene.fx.reduced ? 0.45 : 0.7;
      kaelVfx.godStill(scene.fx, e.x, e.y, e.facing ?? 1, kaelHeight(scene));
      break;
    case 'godEyes': {
      const f = e.facing ?? 1, h = kaelHeight(scene);
      kaelVfx.godEyes(scene.fx, eyeOf(scene.kaelRig?.body, e.x, e.y, f, h), f, h);
      sfx.rumble();
      shakeScreen(scene, SHAKE_PX.medium, 160);
      break;
    }
    case 'godDash': {
      // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
      kaelVfx.godDash(scene.fx, scene.kaelRig?.body, e.x, e.y, e.toX ?? e.x, e.toY ?? e.y, e.facing ?? 1, kaelHeight(scene));
      sfx.whoosh();
      break;
    }
    case 'godFreeze': {
      // Ngưng: nắm đấm chạm ngực, im lặng, tên chiêu, bóng rồng nguyên thủy khổng lồ sau lưng.
      const f = e.facing ?? 1;
      const size = KAEL_BASE * kaelDragonScale(scene);
      const frame = poseFrame('dragon', 'crossR', 0);
      if (scene.textures.exists(texKey(frame))) {
        const m = frameMeta(frame);
        const ox = (m.anchorX ?? m.w / 2) / m.w;
        const oy = (m.anchorY ?? m.h) / m.h;
        const big = size * 2.6;
        kaelVfx.godSpirit(scene.fx, texKey(frame), e.x - f * 70 * size, e.y + 8, big * f, big, ox, oy, f, CINE_SPIRIT_DEPTH);
      }
      const fist = scene.kaelRig?.fist();
      if (fist) kaelVfx.godFreeze(scene.fx, fist, f, kaelHeight(scene));
      scene.fx.banner(e.x, e.y + 70, 'Long Thần Nhất Quyền');
      break;
    }
    case 'moonDomain':
      sfx.shield(true);
      shakeScreen(scene, SHAKE_PX.light, 140);
      break;
    case 'bolt':
      vanlongVfx.chainBolt(scene.fx, e.x, e.y - scene.signature.height * 0.32, e.y);
      sfx.boom();
      break;
    case 'storm':
      vanlongVfx.stormStrike(scene.fx, e.x, e.y);
      break;
    case 'crater':
      stompCrater(scene.fx, e.x, e.y, scene.signature.height * FAR, e.facing ?? 1);
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 180);
      break;
    case 'fist':
      skyFist(scene.fx, e.x, e.y, scene.signature.height * FAR, e.facing ?? 1, e.toX ?? e.x - 180, e.toY ?? e.y, 0, Math.floor(e.t / DIEPHAM_TUNING.quyenlam.interval));
      at(scene.fx, DIEPHAM_TUNING.quyenlam.flyMs, () => sfx.boom());
      break;
    case 'wave':
      saintWave(scene.fx, e.x, e.y, e.toX ?? e.x + 260, scene.signature.height, e.facing ?? 1);
      break;
    case 'waterJet':
      vanlongVfx.fieldJet(scene.fx, e.x, e.y, e.toX ?? e.x + 200, e.toY ?? e.y, (e.toX ?? e.x) < e.x ? -1 : 1, scene.signature.height);
      break;
    case 'dragonWave':
      // Bùng: lớp tối tan, sóng quyền xuyên qua hàng quái. Thiên Long (dạng người) dùng chung sự kiện này.
      scene.cineDimTarget = 0;
      {
        const f = e.facing ?? 1, h = kaelHeight(scene), len = Math.abs((e.toX ?? e.x + 520) - e.x);
        const fist = scene.kaelRig?.fist() ?? { x: e.x + f * h * 0.5, y: e.y - h * 0.6 };
        if (scene.sim?.cmdState?.dragon) kaelVfx.godBurst(scene.fx, fist, f, len, e.y, h);
        else kaelVfx.skyDragon(scene.fx, fist, f, len, e.y, h, (scene.kaelRig?.body.depth ?? e.y) - 0.2);
      }
      sfx.ultimate();
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 220);
      break;
    case 'havocSlam':
      scene.fx.groundRing(e.x, e.y + 2, 3.4, 0xffd76a, 0, 0.95);
      if (!scene.fx.reduced) scene.cameras.main.flash(200, 255, 224, 130);
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 240);
      break;
  }
}

/**
 * Lãnh Địa Mặt Trăng trên sân nhìn từ trên: cả sân chìm vào đêm xanh, mặt trống đồng quay chậm ở chỗ mở chiêu, tia trăng và lá rơi.
 * Không dùng tranh phong cảnh có đường chân trời: công trình sẽ như trôi trên trời sao.
 */
export function updateMoonDomain(scene: HeroFieldScene, sim: DefenseSim, dt: number): void {
  const target = sim.isMoonDomainActive() || sim.isFoeMoonActive() ? 1 : 0;
  const step = dt / CHUCUOI_TUNING.caydalentrang.fadeMs;
  scene.moonAlpha = scene.moonAlpha < target ? Math.min(target, scene.moonAlpha + step) : Math.max(target, scene.moonAlpha - step);
  scene.moonOverlay.setAlpha(scene.moonAlpha * 0.7);
  moonAmbient(scene, scene.fx, scene.moonAlpha, dt, { squash: 0.42, night: 0.26, drum: 0.6, depth: -4.9 });
}

/** Tỉ lệ thân Kael hiện tại (Long Hóa to hơn). */
export function kaelDragonScale(scene: HeroFieldScene): number {
  return scene.sim?.cmdState?.dragon ? SKILL_TUNING.longhoa.scale * 0.85 : 1;
}

/** Chiều cao Kael đang vẽ (px thế giới). */
function kaelHeight(scene: HeroFieldScene): number {
  return 190 * KAEL_BASE * kaelDragonScale(scene);
}

/** Lớp tối của Long Thần Nhất Quyền: hiện khi thời gian ngưng, tan khi cú đấm bùng ra. */
export function updateCineDim(scene: HeroFieldScene, sim: DefenseSim, dt: number): void {
  const cast = sim.cmdState?.cast;
  if (sim.time >= sim.cinematicUntil && cast?.kind !== 'godfist') scene.cineDimTarget = 0;
  const cur = scene.cineDim.alpha;
  const a = cur + (scene.cineDimTarget - cur) * Math.min(1, dt / (scene.cineDimTarget > cur ? 90 : 160));
  const view = scene.cameras.main.worldView;
  scene.cineDim
    .setPosition(view.centerX, view.centerY)
    .setSize(view.width * 1.1, view.height * 1.1)
    .setOrigin(0.5)
    .setAlpha(a < 0.01 && scene.cineDimTarget === 0 ? 0 : a)
    .setVisible(a > 0.01 || scene.cineDimTarget > 0);
}

/** Hiệu ứng lúc tung chiêu riêng của từng tướng (battle/heroes/<tướng>/defenseFx.ts). */
function playCommanderSkillFxByHero(id: HeroId): ((scene: HeroFieldScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>) => void) | undefined {
  switch (id) {
    case 'kael':
      return kaelDefenseFx.playSkillFx;
    case 'wukong':
      return wukongDefenseFx.playSkillFx;
    case 'vanlong':
      return vanlongDefenseFx.playSkillFx;
    case 'diepham':
      return diephamDefenseFx.playSkillFx;
    case 'lubu':
      return lubuDefenseFx.playSkillFx;
    case 'chucuoi':
      return chucuoiDefenseFx.playSkillFx;
    default:
      return oneLook(id) ? oneLookFx.fieldSkill(id) : undefined;
  }
}
