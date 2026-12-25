import type Phaser from 'phaser';
import { SKILL_TUNING } from '../config/heroes';
import type { Cue } from '../heroes/actions';
import type { Hand, HitKind } from '../heroes/combo';
import type { FormKey } from '../heroes/kaelArt';
import { sfx } from '../audio/Sfx';
import type { FightFx } from './FightFx';
import { soot } from './heroes/kael/forms';
import { dragonBurst, finisher, skyDragon, strike } from './heroes/kael/vfx';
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

/** Chiều cao Kael trên màn (px thế giới), đơn vị cỡ của mọi hiệu ứng. */
const bodyH = (p: PerformCtx) => 190 * p.size;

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
        soot(p.fx, gx, p.target?.groundY ?? p.y, bodyH(p), 3);
        sfx.rumble();
        break;
      }
      case 'roar':
        sfx.roar();
        this.shake(500, 0.004);
        break;
      case 'transformBurst':
        dragonBurst(p.fx, p.x, p.y, p.facing, bodyH(p), p.rig.body.depth);
        this.shake(380, 0.012);
        break;
      case 'dragonDash': {
        const f = p.rig.fist() ?? { x: p.x + p.facing * 80 * p.size, y: p.y - 90 * p.size };
        // Sát thương vẫn tính hết dải 640; phần hình rồng dừng trước mép khung nhìn để đầu rồng không bay ra ngoài.
        const view = this.scene.cameras.main.worldView;
        const room = p.facing > 0 ? view.right - 110 - f.x : f.x - (view.x + 110);
        const len = Math.max(220, Math.min(SKILL_TUNING.thienlong.length * (p.size / 0.62), room));
        skyDragon(p.fx, f, p.facing, len, p.y, bodyH(p), p.rig.body.depth - 0.2);
        sfx.ultimate();
        this.shake(450, 0.01);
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
    const h = bodyH(p), dragon = p.form === 'dragon';
    const fist = p.rig.fist() ?? p.target ?? { x: p.x + p.facing * 0.5 * h, y: p.y - 0.55 * h };
    const sh = p.rig.shoulder() ?? { x: p.x, y: fist.y };
    strike(p.fx, sh, fist, p.facing, dragon ? h * 0.8 : h, hand, kind, index, dragon);
    sfx.punch(hand, kind === 'flurry' ? 'flurry' : kind, index);
  }

  /** Long Quyền: đầu rồng, xung kích, bụi, âm trầm, rung nhẹ. */
  finisher(p: PerformCtx): void {
    const fist = p.rig.fist() ?? { x: p.x + p.facing * 100 * p.size, y: p.y - 90 * p.size };
    const ground = p.target?.groundY ?? p.y;
    finisher(p.fx, fist, p.facing, ground, bodyH(p));
    sfx.boom();
    this.shake(160, 0.006);
  }
}
