import type Phaser from 'phaser';
import { SKILL_TUNING } from '../config/heroes';
import type { Cue } from '../heroes/actions';
import type { Hand, HitKind } from '../heroes/combo';
import { texKey, type FormKey } from '../heroes/kaelArt';
import { sfx } from '../audio/Sfx';
import type { FightFx } from './FightFx';
import type { KaelRig } from './KaelRig';
import { legacyShakePx, shakeScreen } from './screenShake';

export interface PerformCtx {
  rig: KaelRig;
  fx: FightFx;
  form: FormKey;
  facing: 1 | -1;
  /** Cỡ hiển thị hiện tại (base × scale). */
  size: number;
  /** Chân của tướng. */
  x: number;
  y: number;
  /** Điểm giữa thân mục tiêu và mặt đất dưới nó, nếu có. */
  target: { x: number; y: number; groundY: number } | null;
}

/**
 * Phần nghe nhìn của mỗi mốc hành động: vệt tay, tia va chạm, tụ lực, Long Quyền, dư chấn.
 * Không tính sát thương. Đấu trường gọi `hit` theo sự kiện của mô phỏng; trình xem gọi theo mốc.
 */
export class HeroPerformer {
  constructor(private scene: Phaser.Scene) {}

  /** Giữ chữ ký cũ; biên độ được chuẩn hoá về 2 đến 4px trong 120 đến 150ms. */
  shake(ms: number, intensity: number): void {
    shakeScreen(this.scene, legacyShakePx(intensity), ms);
  }

  cue(c: Cue, p: PerformCtx): void {
    switch (c.type) {
      case 'whoosh':
        sfx.whoosh();
        break;
      case 'charge':
        sfx.charge(c.dur ?? 400);
        // Tụ lực của tuyệt kỹ (không phải combo): gọi tên chiêu.
        // Đặt dưới chân, chỗ sàn trống: trên đầu đã có bảng đếm combo và tên chiêu của boss.
        if (c.ultimate) p.fx.banner(p.x + p.facing * 120 * p.size, p.y + 70, 'Thiên Long Phá Giới', undefined, 'kael');
        break;
      case 'aftershock': {
        const gx = p.target ? p.target.x - p.facing * 30 : p.x + p.facing * 60 * p.size;
        p.fx.aftershock(gx, p.target?.groundY ?? p.y, p.size / 0.62);
        sfx.rumble();
        break;
      }
      case 'roar':
        sfx.roar();
        this.shake(500, 0.004);
        break;
      case 'transformBurst':
        p.fx.transformBurst(p.x, p.y, 190 * p.size);
        this.shake(380, 0.012);
        break;
      case 'dragonDash': {
        const f = p.rig.fist() ?? { x: p.x + p.facing * 80 * p.size, y: p.y - 90 * p.size };
        // Sát thương vẫn tính hết dải 640; phần hình rồng dừng trước mép khung nhìn để đầu rồng không bay ra ngoài.
        const view = this.scene.cameras.main.worldView;
        const room = p.facing > 0 ? view.right - 110 - f.x : f.x - (view.x + 110);
        const len = Math.max(220, Math.min(SKILL_TUNING.thienlong.length * (p.size / 0.62), room));
        p.fx.dragonDash(f.x, f.y, p.facing, len, texKey(`${p.form === 'dragon' ? 'dragon' : 't5'}_dragonfx`), p.y);
        sfx.ultimate();
        this.shake(450, 0.01);
        // Lóe vàng toàn màn hình lúc rồng xuất hiện (bỏ khi giảm hiệu ứng).
        if (!p.fx.reduced) this.scene.cameras.main.flash(240, 255, 214, 120);
        break;
      }
      case 'impact':
        this.finisher(p);
        break;
      case 'hit':
        if (c.kind && c.kind !== 'ultimate') this.hit(p, c.hand ?? 'R', c.kind, c.index ?? 0);
        break;
    }
  }

  /** Một cú trúng: vệt tay từ đúng vai, tia ở đầu nắm tay, âm theo bên tay. */
  hit(p: PerformCtx, hand: Hand, kind: HitKind, index: number): void {
    if (kind === 'finisher') {
      this.finisher(p);
      return;
    }
    const fist = p.rig.fist();
    const sh = p.rig.shoulder();
    if (fist && sh) p.fx.trail(sh.x, sh.y, fist.x, fist.y, hand, p.size / 0.62);
    const pt = fist ? { x: fist.x + p.facing * 8 * p.size, y: fist.y } : p.target ?? { x: p.x + p.facing * 70, y: p.y - 100 * p.size };
    const power = kind === 'flurry' ? 0.75 : kind === 'cross' ? 1.15 : 0.95;
    p.fx.spark(pt.x, pt.y, hand, power * (p.size / 0.62), p.facing);
    sfx.punch(hand, kind === 'flurry' ? 'flurry' : kind, index);
  }

  /** Long Quyền: đầu rồng, xung kích, bụi, âm trầm, rung nhẹ. */
  finisher(p: PerformCtx): void {
    const fist = p.rig.fist() ?? { x: p.x + p.facing * 100 * p.size, y: p.y - 90 * p.size };
    const ground = p.target?.groundY ?? p.y;
    p.fx.finisher(fist.x + p.facing * 6, fist.y, p.facing, ground, texKey(`${p.form}_dragonfx`), p.size / 0.62);
    sfx.boom();
    this.shake(160, 0.006);
  }
}
