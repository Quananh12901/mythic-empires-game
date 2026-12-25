import type Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { stepStart, WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import type { CloudPlan, WukongState } from '../heroes/wukongArt';
import type { WukongHitKind } from './BattleSim';
import type { FightFx } from './FightFx';
import { landCloud } from './heroes/wukong/vfx';
import { legacyShakePx, shakeScreen } from './screenShake';

/** Mốc nghe nhìn trong một động tác của Ngộ Không (không gây sát thương). */
export type WkCueType = 'whoosh' | 'takeoff' | 'land' | 'whirl' | 'slam' | 'summon' | 'clouds' | 'banner' | 'giantStaff';

export interface WkCue {
  at: number;
  type: WkCueType;
}

/** Danh sách mốc của từng động tác. Trình xem và đấu trường dùng chung. */
export function wukongCues(state: WukongState, plan?: CloudPlan): WkCue[] {
  const A = WUKONG_ANIMS;
  switch (state) {
    case 'staff':
      return [{ at: stepStart(A.attack, 1), type: 'whoosh' }];
    case 'cloud':
      return plan
        ? [
            { at: 0, type: 'takeoff' },
            { at: plan.takeoff + plan.ride, type: 'land' },
          ]
        : [];
    case 'spin':
      return [
        { at: 0, type: 'whoosh' },
        { at: stepStart(A.spin, 2), type: 'whirl' },
        { at: WUKONG_TUNING.bienhoa.slamAt, type: 'slam' },
      ];
    case 'clone':
      return [{ at: stepStart(A.clone, 1), type: 'summon' }];
    case 'havoc':
      return [
        { at: 0, type: 'clouds' },
        { at: 60, type: 'banner' },
        { at: stepStart(A.havoc, 1), type: 'summon' },
        { at: WUKONG_TUNING.dainao.hitAt, type: 'giantStaff' },
      ];
    default:
      return [];
  }
}

export interface WkPerformCtx {
  fx: FightFx;
  /** Chân của Ngộ Không. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** Cỡ hiển thị (so với điểm ảnh gốc). */
  scale: number;
  target: { x: number; groundY: number } | null;
  /** Khung nhìn để đặt mây và chữ tuyệt kỹ. */
  view: { left: number; right: number; centerX: number; top: number; groundY: number };
  /** Các đối thủ còn sống (cho gậy khổng lồ). */
  foes: { x: number; y: number }[];
  /** Chiều cao tướng khi hình đã do heroes/wukong/vfx.ts vẽ (Đấu trường): ở đây chỉ còn tiếng, rung và chữ. */
  artH?: number;
}

/**
 * Phần nghe nhìn của Ngộ Không: khói và vòng đất khi cất cánh, đáp xuống, lốc vàng, mây vàng,
 * chữ tuyệt kỹ. Hiệu ứng vẽ trên lớp riêng, không vẽ chồng lên tranh nhân vật.
 */
export class WukongPerformer {
  constructor(private scene: Phaser.Scene) {}

  /** Giữ chữ ký cũ; biên độ được chuẩn hoá về 2 đến 4px trong 120 đến 150ms. */
  shake(ms: number, intensity: number): void {
    shakeScreen(this.scene, legacyShakePx(intensity), ms);
  }

  /** Tỉ lệ hiệu ứng so với cỡ của Kael trong đấu trường (0,62). */
  private k(p: WkPerformCtx): number {
    return p.scale / WUKONG_TUNING.scale.arena;
  }

  cue(c: WkCue, p: WkPerformCtx): void {
    const k = this.k(p);
    switch (c.type) {
      case 'whoosh':
        sfx.whoosh();
        break;
      case 'takeoff':
        if (!p.artH) p.fx.goldSmoke(p.x, p.y, 0.7 * k);
        sfx.whoosh();
        break;
      case 'land': {
        if (p.artH) landCloud(p.fx, p.x, p.y, p.artH, p.facing);
        else {
          p.fx.groundRing(p.x, p.y, 1.2 * k);
          p.fx.dust(p.x, p.y, 6, 1.1 * k, 0);
        }
        sfx.punch('R', 'cross');
        this.shake(140, 0.004);
        break;
      }
      case 'whirl':
        if (!p.artH) p.fx.whirl(p.x, p.y, k);
        sfx.charge(480);
        break;
      case 'slam':
        if (!p.artH) {
          p.fx.groundRing(p.x, p.y, 2.2 * k);
          p.fx.dust(p.x, p.y, 10, 1.3 * k, 0);
          p.fx.rocks(p.x, p.y, 7, 0, k);
        }
        sfx.boom();
        this.shake(260, 0.01);
        break;
      case 'summon':
        sfx.shield(true);
        break;
      case 'clouds':
        if (!p.artH) p.fx.goldClouds(p.view.left, p.view.right, p.view.groundY + 20);
        sfx.roar();
        this.shake(500, 0.003);
        break;
      case 'banner':
        p.fx.banner(p.view.centerX, p.view.top, 'Đại Náo Thiên Cung', 'Tề Thiên Đại Thánh', 'wukong');
        break;
      case 'giantStaff': {
        sfx.ultimate();
        this.shake(310, 0.009);
        if (p.artH) break;
        for (const f of p.foes) p.fx.finisher(f.x, f.y - 50 * k, p.facing, f.y, null, 0.8 * k);
        if (!p.foes.length) p.fx.finisher(p.x + p.facing * 140 * k, p.y - 50 * k, p.facing, p.y, null, 0.8 * k);
        if (!p.fx.reduced) this.scene.cameras.main.flash(105, 138, 90, 30);
        break;
      }
    }
  }

  /** Tia va chạm theo loại đòn trúng. */
  hit(p: WkPerformCtx, at: { x: number; y: number; groundY: number }, kind: WukongHitKind, crit: boolean): void {
    const k = this.k(p);
    switch (kind) {
      case 'staff':
        p.fx.spark(at.x, at.y, 'R', crit ? 1.4 : 1, p.facing);
        sfx.strike('wukong');
        break;
      case 'cloud':
        p.fx.spark(at.x, at.y, 'R', 1.3, p.facing);
        sfx.strike('wukong', true);
        break;
      case 'spin':
        p.fx.spark(at.x, at.y, 'L', 0.8, p.facing);
        sfx.punch('L', 'flurry', 3);
        break;
      case 'slam':
        p.fx.spark(at.x, at.y, 'R', 1.4, p.facing);
        p.fx.groundRing(at.x, at.groundY, 0.9 * k);
        break;
      case 'havoc':
        p.fx.spark(at.x, at.y, 'R', 1.8, p.facing);
        break;
    }
  }
}
