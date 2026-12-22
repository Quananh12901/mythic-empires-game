/** Hiệu ứng hình ảnh và tiếng của Diệp Phàm ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { shakeScreen, SHAKE_PX } from '../../screenShake';
import { HERO_VFX_KEYS } from '../../HeroSheetRig';
import { DIEPHAM_TUNING } from '../../../config/diepham';
import * as heroDraw from '../../../scenes/arena/heroDraw';
import * as stage from '../../../scenes/arena/stage';
import { formatNumber } from '../../../utils/format';
import { BattleSim, type BattleEvent, type Unit } from '../../BattleSim';
import { BASE } from '../../../scenes/arena/shared';

/** Hiệu ứng lúc tướng này tung chiêu ở Đấu trường. */
export function playSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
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
      alpha: 0.72,
      blend: Phaser.BlendModes.SCREEN,
    });
    scene.fx.groundRing(e.x, e.y + 2, 3.2, 0xffd76a, c.burstAt, 0.95);
    scene.time.delayedCall(c.burstAt, () => {
      if (!scene.sys.isActive()) return;
      sfx.boom();
      sfx.rumble();
      if (!scene.fx.reduced) scene.cameras.main.flash(128, 168, 117, 53);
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
  if (saint && k === 'diephamBasic') scene.fx.groundRing(tgt.x, tgt.y + 2, 0.9, 0xffc23a, 0, 0.7);
  if (saint && k === 'diephamHeavy') scene.fx.groundRing(tgt.x, tgt.y + 2, 1.5, 0xffc23a, 0, 0.85);
  if (k === 'diephamFinal') shakeScreen(scene, SHAKE_PX.medium, 140);
  const suffix = k === 'diephamFinal' || k === 'diephamStomp' ? ' · Choáng' : '';
  if (k === 'diephamSkill2' || k === 'diephamFinal' || k === 'diephamFist') {
    scene.fx.burstTotal((k === 'diephamFinal' ? 'diephamSkill2' : k) + tgt.id, tgt.x, top, damage, suffix);
  } else scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(damage)}${suffix}`, heavy ? 'big' : 'normal');
  if (heavy) sfx.boom();
  else sfx.punch(hand ?? 'R', k === 'diephamBasic' ? 'jab' : 'cross');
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
