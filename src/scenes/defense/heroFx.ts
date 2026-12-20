/** Hiệu ứng chiêu của tướng thống lĩnh và Phó tướng ở Bảo vệ thành, Lãnh Địa Mặt Trăng và màn tối khi dừng hình. */
import type { DefenseScene } from '../DefenseScene';
import Phaser from 'phaser';
import { sfx } from '../../audio/Sfx';
import { DefenseSim, type DefenseEvent } from '../../battle/DefenseSim';
import { HERO_VFX_KEYS } from '../../battle/HeroSheetRig';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { SKILL_TUNING } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { VANLONG_TUNING } from '../../config/vanlong';
import { frameMeta, poseFrame, texKey } from '../../heroes/kaelArt';
import { formatNumber } from '../../utils/format';
import { KAEL_BASE, CINE_SPIRIT_DEPTH } from './shared';

export function playCommanderSkillFx(scene: DefenseScene, e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
  const reduced = scene.fx.reduced;
  if (e.heroId === 'kael') {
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
    return;
  }

  if (e.heroId === 'wukong') {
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
    return;
  }

  if (e.heroId === 'vanlong') {
    if (e.slot === 1) {
      const c = VANLONG_TUNING.thuylongquyen;
      sfx.whoosh();
      scene.fx.groundRing(e.toX, e.toY + 2, 1.4, 0x3fd0c9, 0, 0.8);
      scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongVortex, 16, (16 / c.duration) * 1000, e.toX, e.toY + 10, c.radius * 2.5, { ground: true });
    } else if (e.slot === 2) {
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.1, 0xb69cff, 0, 0.85);
    } else if (e.slot === 3) {
      sfx.roar();
      scene.fx.banner(e.x, e.y - 150, 'Cửu Thiên Lôi Vũ');
      if (!reduced) scene.cameras.main.flash(220, 120, 110, 220);
      shakeScreen(scene, SHAKE_PX.medium, 260);
    }
    return;
  }

  if (e.heroId === 'diepham') {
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
    return;
  }

  if (e.heroId === 'lubu') {
    if (e.slot === 1) {
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
      scene.fx.trail(e.x, e.y - 64, e.toX + e.facing * 48, e.toY - 64, 'R', 1.45);
    } else if (e.slot === 2) {
      sfx.whoosh();
      scene.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.5, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
      scene.fx.travelingSheetWave(HERO_VFX_KEYS.lubuCrescent, 15, 22, e.x + e.facing * 54, e.y - 70, e.toX, 240, e.facing, {
        delay: 200,
        blend: Phaser.BlendModes.SCREEN,
      });
    } else if (e.slot === 3) {
      scene.fx.banner(e.x, e.y - 165, 'Ma Thần Giáng Thế');
      sfx.roar();
      scene.fx.groundRing(e.x, e.y + 2, 1.7, 0xc8322b, 0, 0.95);
      scene.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 350, {
        delay: LUBU_TUNING.mathan.slamAt - 60,
        ground: true,
        blend: Phaser.BlendModes.SCREEN,
      });
      scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
        if (!scene.sys.isActive()) return;
        sfx.boom();
        shakeScreen(scene, SHAKE_PX.heavy, 150);
      });
    }
    return;
  }

  if (e.heroId === 'chucuoi') {
    if (e.slot === 1) {
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
      scene.fx.trail(e.x, e.y - 62, e.toX + e.facing * 44, e.toY - 62, 'L', 1.35);
    } else if (e.slot === 2) {
      sfx.whoosh();
      scene.fx.travelingSheetWave(HERO_VFX_KEYS.chucuoiCrescent, 15, 22, e.x + e.facing * 50, e.y - 68, e.toX, 245, e.facing, {
        delay: 190,
        blend: Phaser.BlendModes.SCREEN,
      });
    } else if (e.slot === 3) {
      scene.fx.banner(e.x, e.y - 165, 'Lãnh Địa Mặt Trăng');
      sfx.roar();
      scene.fx.groundRing(e.x, e.y + 2, 2.5, 0x4fd1c5, 120, 0.9);
      scene.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.x, e.y + 22, 400, {
        ground: true,
        blend: Phaser.BlendModes.SCREEN,
      });
    }
  }
}

export function playCommanderSubFx(scene: DefenseScene, e: Extract<DefenseEvent, { type: 'heroFx' }>): void {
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
      scene.fx.transformBurst(e.x, e.y, 120);
      if (e.on) shakeScreen(scene, SHAKE_PX.medium, 150);
      break;
    case 'saint':
      if (e.on && !scene.fx.reduced) scene.cameras.main.flash(200, 255, 214, 120);
      scene.fx.groundRing(e.x, e.y + 2, 2.2, 0xffc23a, 0, 0.9);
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
      scene.fx.groundRing(e.x, e.y + 2, 1.3, 0xffc94a, 0, 0.6);
      break;
    case 'godEyes': {
      const size = KAEL_BASE * kaelDragonScale(scene);
      const height = scene.kaelRig?.height(kaelDragonScale(scene)) ?? 180;
      scene.fx.dragonEyes(e.x + (e.facing ?? 1) * 34 * size, e.y - height * 0.9, 16 * size, size / 0.62);
      sfx.rumble();
      shakeScreen(scene, SHAKE_PX.medium, 160);
      break;
    }
    case 'godDash': {
      // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
      const f = e.facing ?? 1;
      const size = KAEL_BASE * kaelDragonScale(scene);
      const toX = e.toX ?? e.x;
      const toY = e.toY ?? e.y;
      scene.fx.groundCrack(e.x, toX, e.y, toY, kaelDragonScale(scene) * 0.6);
      const frame = 'dragon_punch3';
      if (scene.textures.exists(texKey(frame))) {
        const m = frameMeta(frame);
        const ox = (m.anchorX ?? m.w / 2) / m.w;
        const oy = (m.anchorY ?? m.h) / m.h;
        const n = scene.fx.reduced ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const k = i / n;
          scene.fx.ghost(texKey(frame), e.x + (toX - e.x) * k, e.y + (toY - e.y) * k, size * f, size, ox, oy, 0xffc94a, 0.5 - 0.08 * i, 420, CINE_SPIRIT_DEPTH, 40 * i);
        }
      }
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
        scene.fx.dragonSpirit(texKey(frame), e.x - f * 70 * size, e.y + 8, big * f, big, ox, oy, f, SKILL_TUNING.longthan.freeze, CINE_SPIRIT_DEPTH);
      }
      const fist = scene.kaelRig?.fist();
      if (fist) scene.fx.spark(fist.x, fist.y, 'R', 1.2, f);
      scene.fx.banner(e.x, e.y + 70, 'Long Thần Nhất Quyền');
      break;
    }
    case 'moonDomain':
      sfx.shield(true);
      shakeScreen(scene, SHAKE_PX.light, 140);
      break;
    case 'bolt':
      scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, e.x, e.y + 6, 230, { ground: true });
      sfx.boom();
      break;
    case 'storm':
      scene.fx.sheetBurst(HERO_VFX_KEYS.vanlongStorm, 16, 30, e.x, e.y + 8, 240, { ground: true });
      break;
    case 'crater': {
      const size = (DIEPHAM_TUNING.thanhhu.radius * 2) / 0.7;
      scene.fx.sheetBurst(HERO_VFX_KEYS.diephamCrater, 16, 20, e.x, e.y - size * 0.24, size, { blend: Phaser.BlendModes.SCREEN, depth: 5 });
      scene.fx.groundRing(e.x, e.y + 2, 2.4, 0xffc23a, 0, 0.95);
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.heavy, 180);
      break;
    }
    case 'fist': {
      const c = DIEPHAM_TUNING.quyenlam;
      const fromX = (e.toX ?? e.x - 180) - (e.facing ?? 1) * 50;
      const fromY = (e.toY ?? e.y) - 220;
      scene.fx.flyingSheetBurst(HERO_VFX_KEYS.diephamFist, 16, 6, 24, fromX, fromY, e.x, e.y + 14, c.radius * 2.0, c.flyMs);
      scene.fx.groundRing(e.x, e.y + 2, 1.9, 0xffc23a, c.flyMs, 0.9);
      scene.time.delayedCall(c.flyMs, () => {
        if (scene.sys.isActive()) sfx.boom();
      });
      break;
    }
    case 'wave':
      scene.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 25, e.x, e.y - 72, e.toX ?? e.x + 260, 115, e.facing ?? 1, {
        blend: Phaser.BlendModes.SCREEN,
      });
      break;
    case 'waterJet':
      scene.waterBolts.push({ t: e.t, fromX: e.x + (e.facing ?? 1) * 34, fromY: e.y - 54, x: e.toX ?? e.x + 200, y: (e.toY ?? e.y) - 44 });
      break;
    case 'dragonWave':
      // Bùng: lớp tối tan, sóng quyền xuyên qua hàng quái.
      if (scene.cineDimTarget > 0 && !scene.fx.reduced) scene.cameras.main.flash(200, 255, 250, 235);
      scene.cineDimTarget = 0;
      scene.fx.fistWave(e.x, e.y - 68, e.facing ?? 1, Math.abs((e.toX ?? e.x + 520) - e.x), e.y, 1.15);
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

/** Cross-fade nền sân sang Lãnh Địa Mặt Trăng trong suốt thời gian lãnh địa, kèm lá đa vàng rơi. */
export function updateMoonDomain(scene: DefenseScene, sim: DefenseSim, dt: number): void {
  const target = sim.isMoonDomainActive() || sim.isFoeMoonActive() ? 1 : 0;
  if (target === 0 && scene.moonAlpha === 0) {
    scene.moonOverlay.setAlpha(0);
    return;
  }
  const step = dt / CHUCUOI_TUNING.caydalentrang.fadeMs;
  if (scene.moonAlpha < target) scene.moonAlpha = Math.min(target, scene.moonAlpha + step);
  else if (scene.moonAlpha > target) scene.moonAlpha = Math.max(target, scene.moonAlpha - step);
  if (scene.moonAlpha <= 0.005) scene.moonAlpha = 0;
  scene.moonOverlay.setAlpha(scene.moonAlpha * (scene.moonBg ? 0.35 : 1));
  if (!scene.moonBg && scene.textures.exists(HERO_VFX_KEYS.moonDomainBg)) {
    scene.moonBg = scene.add.image(0, 0, HERO_VFX_KEYS.moonDomainBg).setDepth(-9).setAlpha(0);
  }
  const bg = scene.moonBg;
  if (!bg) return;
  if (scene.moonAlpha === 0) {
    bg.setAlpha(0).setVisible(false);
    return;
  }
  const view = scene.cameras.main.worldView;
  const scale = Math.max((view.width * 1.08) / Math.max(1, bg.width), (view.height * 1.08) / Math.max(1, bg.height));
  bg.setPosition(view.centerX, view.centerY - 10).setScale(scale).setAlpha(scene.moonAlpha).setVisible(true);
  if (scene.moonAlpha > 0.25 && !scene.fx.reduced) {
    scene.leafTimer += dt;
    while (scene.leafTimer >= 135) {
      scene.leafTimer -= 135;
      const lx = view.x + Math.random() * view.width;
      const ly = view.y + 30 + Math.random() * 90;
      scene.fx.banyanLeaf(lx, ly, -45 + Math.random() * 90, 210 + Math.random() * 120, 2100);
    }
  }
}

/** Tỉ lệ thân Kael hiện tại (Long Hóa to hơn). */
export function kaelDragonScale(scene: DefenseScene): number {
  return scene.sim?.cmdState?.dragon ? SKILL_TUNING.longhoa.scale * 0.85 : 1;
}

/** Lớp tối của Long Thần Nhất Quyền: hiện khi thời gian ngưng, tan khi cú đấm bùng ra. */
export function updateCineDim(scene: DefenseScene, sim: DefenseSim, dt: number): void {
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
