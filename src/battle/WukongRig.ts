import { stride } from './heroMotion';
import { fightSettings } from './fightSettings';
import Phaser from 'phaser';
import { hasWukongFrame, wukongPose } from '../heroes/wukongArt';

export interface WukongRigState {
  frame: string;
  pose?: string;
  elapsed?: number;
  duration?: number;
  /** Bậc của tướng (chọn bộ tranh). Mặc định bậc III. */
  tier?: number;
  /** Điểm giữa hai chân trong toạ độ cảnh. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** Cỡ hiển thị so với điểm ảnh gốc. */
  scale: number;
  /** Độ cao so với mặt đất (Cân Đẩu Vân). */
  lift?: number;
  alpha?: number;
  /** Nháy khi bị trúng đòn, 0 đến 1. */
  hurt?: number;
  /** Nhuộm cả người (phân thân). */
  tint?: number;
  /** Hào quang vàng phía sau, 0 tắt. */
  aura?: number;
  /** Đồng hồ hiển thị để hào quang nhấp nháy. */
  time?: number;
  /** Độ sâu vẽ thay cho y. */
  depthY?: number;
}

/**
 * Dựng Ngộ Không bằng đúng một lớp hình đặc mỗi lúc: đổi khung là thay ảnh, không trộn mờ hai khung
 * (tránh bóng ma). Không co giãn hay nghiêng thân: mọi chuyển động nằm trong tranh, điểm neo cố định.
 */
export class WukongRig {
  readonly shadow: Phaser.GameObjects.Image;
  private im: Phaser.GameObjects.Image;
  private aura: Phaser.GameObjects.Image;
  visible = true;

  constructor(private scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.5);
    this.aura = scene.add.image(0, 0, 'fx-dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc94a).setVisible(false);
    this.im = scene.add.image(0, 0, '__DEFAULT');
  }

  get body() { return this.im; }

  update(s: WukongRigState): void {
    const tier = s.tier ?? 3;
    const frame = hasWukongFrame(s.frame, tier) ? s.frame : 'idle0';
    const { key, index, ox, oy } = wukongPose(frame, tier, s.elapsed);
    if (!this.scene.textures.exists(key)) {
      this.im.setVisible(false);
      return;
    }
    if (this.im.texture.key !== key) this.im.setTexture(key, index);
    else if (index !== undefined && String(index) !== this.im.frame.name) this.im.setFrame(index);
    const motion = !s.pose || fightSettings().reducedFx ? null : stride('wukong', s.pose, s.elapsed ?? 0, s.duration ?? 460, s.hurt);
    const px = s.x + (motion?.advance ?? 0) * this.height(s.scale) * s.facing;
    const lift = (s.lift ?? 0) + (motion?.rise ?? 0) * this.height(s.scale);
    const clone = s.tint !== undefined;
    const alpha = (s.alpha ?? 1) * (clone ? 0.55 : 1);
    const depth = s.depthY ?? s.y;
    this.im.setOrigin(ox, oy);
    this.im.setPosition(px, s.y - lift);
    this.im.setScale(s.scale * s.facing, s.scale);
    this.im.setAlpha(alpha);
    this.im.setDepth(depth - (clone ? 1 : 0));
    this.im.setVisible(this.visible && alpha > 0.01);
    // hurt giảm từ 1 về 0 trong 120ms: 80ms đầu nháy trắng, sau đó ửng đỏ.
    if (s.hurt && s.hurt > 0.33) this.im.setTintFill(0xffffff);
    else if (s.hurt && s.hurt > 0) this.im.setTint(0xffc0b0);
    else if (s.tint !== undefined) this.im.setTint(s.tint);
    else this.im.clearTint();

    // bóng đổ: nhỏ và nhạt dần khi bay cao
    const air = Math.min(1, lift / 40);
    this.shadow
      .setPosition(s.x, s.y + 2)
      .setScale(s.scale * 1.5 * (1 - 0.3 * air), s.scale * 1.2 * (1 - 0.3 * air))
      .setDepth(depth - 1)
      .setAlpha(0.5 * alpha * (1 - 0.5 * air))
      .setVisible(this.visible);

    if (s.aura && s.aura > 0 && !clone && !fightSettings().reducedFx) {
      const pulse = 0.85 + 0.15 * Math.sin((s.time ?? 0) * 0.008);
      this.aura
        .setPosition(px, s.y - lift - 95 * s.scale)
        .setScale(s.scale * 9 * pulse, s.scale * 10 * pulse)
        .setAlpha(0.15 * s.aura * alpha)
        .setDepth(depth - 0.5)
        .setVisible(this.visible);
    } else this.aura.setVisible(false);
  }

  /** Chiều cao hiển thị xấp xỉ (để đặt thanh máu, số sát thương). */
  height(scale: number): number {
    return 205 * scale;
  }

  setVisible(v: boolean): void {
    this.visible = v;
    if (!v) for (const o of [this.im, this.aura, this.shadow]) o.setVisible(false);
  }

  destroy(): void {
    for (const o of [this.im, this.aura, this.shadow]) o.destroy();
  }
}
