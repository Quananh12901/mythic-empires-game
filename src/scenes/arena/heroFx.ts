/** Hiệu ứng chiêu của tướng ở Đấu trường: rồng của Kael, Thánh Thể của Diệp Phàm, Lãnh Địa Mặt Trăng và hiệu ứng lúc tung chiêu. */
import type { ArenaScene } from '../ArenaScene';
import * as heroDraw from './heroDraw';
import * as stage from './stage';
import { formatNumber } from '../../utils/format';
import Phaser from 'phaser';
import { sfx } from '../../audio/Sfx';
import { ARENA, BattleSim, type BattleEvent, type Unit } from '../../battle/BattleSim';
import { shakeScreen, SHAKE_PX } from '../../battle/screenShake';
import { HERO_VFX_KEYS } from '../../battle/HeroSheetRig';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { VANLONG_TUNING } from '../../config/vanlong';
import { SKILL_TUNING } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { frameMeta, poseFrame, texKey } from '../../heroes/kaelArt';
import { BASE, CINE_SPIRIT_DEPTH } from './shared';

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
      scene.fx.banner(u.x, u.y + 70, 'Long Thần Nhất Quyền');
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

/** Tia lửa, số sát thương và tiếng đấm cho đòn của Diệp Phàm. */
export function diephamHitFx(scene: ArenaScene, sim: BattleSim, att: Unit, tgt: Unit, k: string, damage: number, top: number, hand?: 'L' | 'R'): void {
  const saint = sim.isSaint(att);
  const heavy = k === 'diephamHeavy' || k === 'diephamFinal' || k === 'diephamSkill3' || k === 'diephamStomp' || k === 'diephamFist';
  const power = k === 'diephamSplash' ? 0.6 : heavy ? 1.6 : k === 'diephamSkill2' ? 0.85 : 1.05;
  scene.fx.spark(tgt.x, tgt.y - 90 * BASE, hand ?? 'R', saint ? power * 1.25 : power, att.facing);
  if (heavy || k === 'diephamSkill1') stage.knock(scene, tgt.id);
  if (saint && k === 'diephamBasic') scene.fx.groundRing(tgt.x, tgt.y + 2, 0.9, 0xffc23a, 0, 0.7);
  if (saint && k === 'diephamHeavy') scene.fx.groundRing(tgt.x, tgt.y + 2, 1.5, 0xffc23a, 0, 0.85);
  if (k === 'diephamFinal') shakeScreen(scene, SHAKE_PX.medium, 140);
  const suffix = k === 'diephamFinal' || k === 'diephamStomp' ? ' · Choáng' : '';
  scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(damage)}${suffix}`, heavy ? 'big' : 'normal');
  if (heavy) sfx.boom();
  else sfx.punch(hand ?? 'R', k === 'diephamBasic' ? 'jab' : 'cross');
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
  const big = k === 'vanlongBolt' || k === 'vanlongStorm';
  scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(damage), big ? 'big' : 'normal');
}

/** Hiệu ứng bộ chiêu dạng Thánh Thể của Diệp Phàm. */
export function playSaintFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'saintFx' }>): void {
  const reduced = scene.fx.reduced;
  if (e.fx === 'wave') {
    // Thánh Quyền Băng Thiên: sóng vàng bay về trước theo cú đấm.
    const w = DIEPHAM_TUNING.bangthien;
    scene.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, (8 / w.waveMs) * 1000, e.x, e.y - 78, e.toX, 120, e.facing, {
      blend: Phaser.BlendModes.SCREEN,
    });
  } else if (e.fx === 'leap') {
    // Thánh Hư Đạp Bộ: khuỵu gối tụ lực rồi bật lên, đất dưới chân vỡ bụi.
    scene.fx.groundRing(e.x, e.y + 2, 1.2, 0xffc23a, 0, 0.8);
    scene.time.delayedCall(e.delay, () => {
      if (!scene.sys.isActive()) return;
      sfx.whoosh();
      scene.fx.dust(e.x, e.y, reduced ? 3 : 8, 1.2, e.facing);
    });
  } else if (e.fx === 'crater') {
    // Đáp xuống: hố vàng, đá văng, rung màn hình.
    const c = DIEPHAM_TUNING.thanhhu;
    // Vành hố chiếm ~70% bề ngang ô, tâm hố ở ~74% chiều cao ô: đặt tâm ô cao hơn chân 24% cỡ ô.
    const size = (c.radius * 2) / 0.7;
    scene.fx.sheetBurst(HERO_VFX_KEYS.diephamCrater, 16, 20, e.x, e.y - size * 0.24, size, { blend: Phaser.BlendModes.SCREEN, depth: 5 });
    scene.fx.groundRing(e.x, e.y + 2, 2.6, 0xffc23a, 0, 0.95);
    sfx.boom();
    sfx.rumble();
    if (!reduced) scene.fx.rocks(e.x, e.y, 9, e.facing, 1.1);
    shakeScreen(scene, SHAKE_PX.heavy, 200);
  } else if (e.fx === 'call') {
    // Lục Đạo Thánh Quyền Lâm: tụ khí vàng quanh người trước khi tung chuỗi đấm.
    sfx.roar();
    scene.fx.groundRing(e.x, e.y + 2, 1.8, 0xffd76a, 0, 0.9);
    scene.fx.goldSmoke(e.x, e.y, 1.0);
  } else if (e.fx === 'fist') {
    // Nắm đấm vàng khổng lồ hiện trên cao sau đầu Diệp Phàm, bay chéo xuống chỗ địch, chạm đất nổ sóng vàng.
    const c = DIEPHAM_TUNING.quyenlam;
    const d = Math.max(0, e.delay);
    const hero = scene.sim?.unit(e.unit);
    const hx = hero?.x ?? e.x - e.facing * 200;
    const hy = hero?.y ?? e.y;
    const hh = hero ? heroDraw.heroHeight(scene, hero) : 230;
    // Mỗi nắm hiện ở chỗ hơi khác nhau phía trên vai sau để chuỗi đấm không chồng khít lên nhau.
    const jitter = ((Math.round(d / c.interval) % 3) - 1) * 34;
    const fromX = hx - e.facing * (50 + jitter * 0.5);
    const fromY = hy - hh * 1.25 + jitter;
    scene.fx.flyingSheetBurst(HERO_VFX_KEYS.diephamFist, 16, 6, 24, fromX, fromY, e.x, e.y + 14, c.radius * 2.1, c.flyMs, { delay: d });
    scene.fx.groundRing(e.x, e.y + 2, 2.0, 0xffc23a, d + c.flyMs, 0.9);
    scene.time.delayedCall(d + c.flyMs, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      if (!reduced) scene.fx.rocks(e.x, e.y, 4, e.facing, 0.8);
      shakeScreen(scene, SHAKE_PX.medium, 110);
    });
  }
}

export function playHeroSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  if (e.heroId === 'megumi') {
    // Kết ấn: vũng bóng tím loang dưới chân hoặc chỗ thức thần sắp hiện ra.
    sfx.whoosh();
    scene.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 2.2 : 1.2, 0x2a1d55, 0, 0.95);
    scene.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 1.6 : 0.8, 0x7a5cff, 80, 0.8);
    if (e.slot === 3) scene.fx.banner(e.x, e.y - 260 * BASE, 'Đại Triệu Hồi', 'Thập Chủng Ảnh Pháp');
    if (e.slot === 4) scene.fx.number(e.x, e.y - 130, 'Trấn Bóng', 'shield', '#b9a3ff');
    return;
  }
  if (e.heroId === 'vanlong') {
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
      scene.fx.banner(e.x, e.y - 260 * BASE, 'Cửu Thiên Lôi Vũ', 'Sấm trút khắp chiến trường');
      scene.cameras.main.flash(260, 120, 110, 220);
      shakeScreen(scene, SHAKE_PX.medium, 300);
    }
    return;
  }
  if (e.heroId === 'diepham') {
    if (e.slot === 1) {
      // Hành Tự Bí: chớp người lướt xuyên hàng địch, để lại vệt sáng vàng
      const c = DIEPHAM_TUNING.hanhtubi;
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.1, 0xffc23a, 0, 0.85);
      scene.fx.dust(e.x, e.y, scene.fx.reduced ? 3 : 7, 1, e.facing);
      const midX = (e.x + e.toX) / 2;
      const midY = (e.y + e.toY) / 2;
      scene.fx.sheetBurst(HERO_VFX_KEYS.diephamDash, 16, 26, midX, midY - 70, Math.abs(e.toX - e.x) + 140, {
        delay: c.dashStart - 40,
        flipX: e.facing < 0,
      });
      scene.fx.groundRing(e.toX, e.toY + 2, 1.0, 0xffc23a, c.dashEnd, 0.8);
      shakeScreen(scene, SHAKE_PX.light, 110);
    } else if (e.slot === 2) {
      // Lục Đạo Luân Hồi Quyền: 5 vòng xoáy nhỏ bay về trước, cú cuối luân bàn lớn nổ tung
      const c = DIEPHAM_TUNING.lucdao;
      const last = c.punchTimes.length - 1;
      c.punchTimes.forEach((at, i) => {
        if (i === last) return;
        const off = i % 2 === 0 ? -8 : 8;
        scene.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 30, e.x + e.facing * 48, e.y - 70 + off, e.toX, 90, e.facing, {
          delay: at - 40,
          blend: Phaser.BlendModes.SCREEN,
        });
      });
      const fin = c.punchTimes[last];
      const cx = e.x + e.facing * c.range * 0.55;
      scene.fx.sheetBurst(HERO_VFX_KEYS.diephamWheel, 16, 22, cx, e.y - 40, 300, { delay: fin - 120, blend: Phaser.BlendModes.SCREEN });
      scene.fx.groundRing(cx, e.y + 2, 2.2, 0xffc23a, fin, 0.9);
      sfx.whoosh();
      scene.time.delayedCall(fin, () => {
        if (!scene.sys.isActive()) return;
        sfx.boom();
        if (!scene.fx.reduced) scene.fx.rocks(cx, e.y, 6, e.facing, 0.9);
      });
    } else if (e.slot === 3) {
      // Hiển Hóa: khựng tụ khí, vân vàng, bóng thánh nhân khổng lồ sau lưng, lóe vàng và rung màn hình
      const c = DIEPHAM_TUNING.hienhoa;
      sfx.roar();
      scene.fx.groundRing(e.x, e.y + 2, 1.6, 0xffc23a, 0, 0.95);
      scene.fx.goldSmoke(e.x, e.y, 1.2);
      scene.fx.sheetBurst(HERO_VFX_KEYS.diephamAwaken, 16, 15, e.x - e.facing * 10, e.y + 20, 460, {
        ground: true,
        blend: Phaser.BlendModes.SCREEN,
      });
      scene.fx.groundRing(e.x, e.y + 2, 3.2, 0xffd76a, c.burstAt, 0.95);
      scene.time.delayedCall(c.burstAt, () => {
        if (!scene.sys.isActive()) return;
        sfx.boom();
        sfx.rumble();
        if (!scene.fx.reduced) scene.cameras.main.flash(260, 255, 214, 120);
        shakeScreen(scene, SHAKE_PX.heavy, 180);
      });
    }
    return;
  }

  if (e.heroId === 'lubu') {
    if (e.slot === 1) {
      // Xích Thố Đột Kích: vệt thương đỏ rực xuyên tuyến + bụi lửa
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
      scene.fx.dust(e.x, e.y, scene.fx.reduced ? 3 : 7, 1.1, e.facing);
      scene.fx.trail(e.x, e.y - 68, e.toX + e.facing * 50, e.toY - 68, 'R', 1.5);
      shakeScreen(scene, SHAKE_PX.light, 110);
    } else if (e.slot === 2) {
      // Bá Vương Trảm: sóng trăng khuyết lửa (vfx_lubu_crescent_4x4) phóng rộng về trước
      sfx.whoosh();
      scene.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.55, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
      scene.fx.travelingSheetWave(
        HERO_VFX_KEYS.lubuCrescent,
        15,
        22,
        e.x + e.facing * 56,
        e.y - 74,
        e.toX,
        255,
        e.facing,
        { delay: 210, blend: Phaser.BlendModes.SCREEN },
      );
      shakeScreen(scene, SHAKE_PX.medium, 130);
    } else if (e.slot === 3) {
      // Ma Thần Giáng Thế: tụ hắc-huyết khí -> nhảy cao -> nện xuống kích nổ vfx_lubu_ultimate_4x4
      sfx.roar();
      scene.fx.groundRing(e.x, e.y + 2, 1.8, 0xc8322b, 0, 0.95);
      scene.fx.dust(e.x, e.y, scene.fx.reduced ? 4 : 9, 1.25, 0);
      const slamDelay = LUBU_TUNING.mathan.slamAt - 60;
      scene.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 370, {
        delay: slamDelay,
        ground: true,
        blend: Phaser.BlendModes.SCREEN,
      });
      scene.fx.groundRing(e.toX, e.toY + 2, 2.5, 0xff4b2b, LUBU_TUNING.mathan.slamAt, 0.95);
      scene.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
        if (!scene.sys.isActive()) return;
        sfx.boom();
        sfx.rumble();
        if (!scene.fx.reduced) scene.fx.rocks(e.toX, e.toY, 9, e.facing, 1.15);
        shakeScreen(scene, SHAKE_PX.heavy, 165);
      });
    }
    return;
  }

  if (e.heroId === 'chucuoi') {
    if (e.slot === 1) {
      // Nguyệt Ảnh Lướt: vệt trăng ngọc lam lướt nhanh + lá đa bay theo
      sfx.whoosh();
      scene.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
      scene.fx.trail(e.x, e.y - 64, e.toX + e.facing * 45, e.toY - 64, 'L', 1.35);
      for (let i = 0; i < (scene.fx.reduced ? 2 : 5); i++) {
        scene.fx.banyanLeaf(e.x + (e.toX - e.x) * (i / 5), e.y - 54, e.facing * 35, 36, 900);
      }
    } else if (e.slot === 2) {
      // Trảm Cành Đa: sóng ánh trăng lá đa (vfx_chucuoi_crescent_4x4) toả rộng hình quạt
      sfx.whoosh();
      scene.fx.groundRing(e.x + e.facing * 20, e.y + 2, 1.5, 0x4fd1c5, 190, 0.88);
      scene.fx.travelingSheetWave(
        HERO_VFX_KEYS.chucuoiCrescent,
        15,
        22,
        e.x + e.facing * 52,
        e.y - 72,
        e.toX,
        260,
        e.facing,
        { delay: 200, blend: Phaser.BlendModes.SCREEN },
      );
      for (let i = 0; i < (scene.fx.reduced ? 3 : 8); i++) {
        scene.fx.banyanLeaf(
          e.x + e.facing * (60 + i * 28),
          e.y - 90 + (i % 3 - 1) * 26,
          e.facing * (50 + Math.random() * 40),
          65 + Math.random() * 40,
          1300,
        );
      }
      shakeScreen(scene, SHAKE_PX.light, 120);
    } else if (e.slot === 3) {
      // Cây Đa Lên Trăng: phát vfx_chucuoi_moon_ascension_4x4 ở giữa chiến trường
      sfx.roar();
      scene.fx.groundRing(e.x, e.y + 2, 1.9, 0xffd76a, 0, 0.9);
      scene.fx.groundRing(e.toX, e.toY + 2, 2.7, 0x4fd1c5, 160, 0.85);
      scene.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.toX, e.toY + 24, 430, {
        ground: true,
        blend: Phaser.BlendModes.SCREEN,
      });
    }
  }
}

export function resetMoonDomainImmediate(scene: ArenaScene): void {
  scene.moonAlpha = 0;
  scene.leafTimer = 0;
  if (scene.moonBg) scene.moonBg.setAlpha(0).setVisible(false);
  if (scene.moonFloorOverlay) scene.moonFloorOverlay.setAlpha(0).setVisible(false);
  if (scene.arenaFloorImg) scene.arenaFloorImg.clearTint();
  for (const t of scene.torchObjs) t.setVisible(true);
}

/** Cross-fade mượt nền đấu trường sang Lãnh Địa Mặt Trăng trong suốt thời gian lãnh địa kèm lá đa vàng rơi nhẹ. */
export function updateMoonDomain(scene: ArenaScene, sim: BattleSim, realDt: number, dtVis: number): void {
  const active = scene.phase === 'fight' && (sim.isMoonDomainActive() || (!!sim.foe && sim.ctxRun('foe', () => sim.isMoonDomainActive())));
  const target = active ? 1 : 0;
  if (scene.moonAlpha === target && target === 0) return;
  const step = realDt / CHUCUOI_TUNING.caydalentrang.fadeMs;
  if (scene.moonAlpha < target) scene.moonAlpha = Math.min(target, scene.moonAlpha + step);
  else if (scene.moonAlpha > target) scene.moonAlpha = Math.max(target, scene.moonAlpha - step);

  if (scene.moonAlpha <= 0.005) {
    resetMoonDomainImmediate(scene);
    return;
  }

  if (scene.textures.exists(HERO_VFX_KEYS.moonDomainBg) && scene.moonBg.texture.key !== HERO_VFX_KEYS.moonDomainBg) {
    scene.moonBg.setTexture(HERO_VFX_KEYS.moonDomainBg);
    scene.textures.get(HERO_VFX_KEYS.moonDomainBg).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  const view = scene.cameras.main.worldView;
  const w = Math.max(ARENA.width + 260, view.width * 1.06);
  const h = Math.max(760, view.height * 1.06);
  const scale = Math.max(w / Math.max(1, scene.moonBg.width), h / Math.max(1, scene.moonBg.height));
  scene.moonBg
    .setPosition(view.centerX, view.centerY - 10)
    .setScale(scale)
    .setAlpha(scene.moonAlpha)
    .setVisible(true);

  scene.moonFloorOverlay.setAlpha(scene.moonAlpha * 0.72).setVisible(true);
  for (const t of scene.torchObjs) t.setVisible(scene.moonAlpha < 0.55);

  // Chuyển nhẹ sắc thái sàn đá sang đá bạc ánh trăng
  const k = scene.moonAlpha;
  const cr = Math.round(255 - 115 * k);
  const cg = Math.round(255 - 55 * k);
  const cb = 255;
  scene.arenaFloorImg.setTint((cr << 16) | (cg << 8) | cb);

  // Lá đa vàng rơi nhẹ trong Lãnh Địa Mặt Trăng
  if (scene.moonAlpha > 0.25 && !scene.fx.reduced) {
    scene.leafTimer += dtVis;
    while (scene.leafTimer >= 135) {
      scene.leafTimer -= 135;
      const lx = view.x + Math.random() * view.width;
      const ly = view.y + 30 + Math.random() * 90;
      scene.fx.banyanLeaf(lx, ly, -45 + Math.random() * 90, 210 + Math.random() * 120, 2100);
    }
  }
}
