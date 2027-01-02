import Phaser from 'phaser';
import type { Pose } from '../heroes/combo';
import { frameMeta, hasFrame, hasMotion, poseFrame, selectCombatFrame, shoulderOf, texKey, type FormKey } from '../heroes/kaelArt';

export interface RigState {
  form: FormKey;
  pose: Pose;
  /** Điểm giữa hai chân trong toạ độ cảnh. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** Cỡ theo trạng thái (1 bình thường, 1.8 khi Long Hóa). */
  scale: number;
  /** Đồng hồ hiển thị (ms) cho nhịp đứng chờ và chạy. */
  time: number;
  moving: boolean;
  /** Nháy khi bị trúng đòn, 0 đến 1. */
  hurt?: number;
  alpha?: number;
  /** Khiên Long Lân, 0 tắt. */
  shield?: number;
  dragonAura?: boolean;
  /** Huyết Mạch Long Đế: tỉ lệ tầng 0 đến 1. Đủ 1 thì quầng đỏ đập mạnh (Long Huyết bùng phát). */
  blood?: number;
  /** Nhuộm màu cả người (dùng cho bóng tập luyện). */
  tint?: number;
  /** Độ sâu vẽ thay cho y, để khi ra đòn tay tướng không bị đối thủ đứng sát che. */
  depthY?: number;
  /** Đang ở trên không bao nhiêu px: cả người, quầng sáng và hào quang nhấc lên, bóng nằm lại dưới đất và nhỏ đi. */
  lift?: number;
  /** Ép dùng một khung cụ thể thay cho khung chọn theo tư thế (lách né và đấm phản của Long Bộ Tá Lực). */
  frame?: string;
}

/**
 * Dựng nhân vật trên một lớp hình đặc (không trộn mờ hai thân chồng lên nhau để tránh bóng ma
 * hai đầu / bốn chân). Ở hình thái có tấm motion đồng bộ (bậc V, Long Hóa), lúc thu tay chuyển vai
 * hoặc hồi phục sẽ bước qua khung thủ thế trung gian (`punch3`). Mọi co giãn và nghiêng đều quanh
 * điểm giữa hai chân; chỉ lật hình khi nhân vật đổi hướng nhìn.
 */
export class KaelRig {
  readonly shadow: Phaser.GameObjects.Image;
  private a: Phaser.GameObjects.Image;
  private b: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private glowCore: Phaser.GameObjects.Image;
  private aura: Phaser.GameObjects.Image;
  private bloodAura: Phaser.GameObjects.Image;
  private bloodCore: Phaser.GameObjects.Image;
  private shieldImg: Phaser.GameObjects.Image;
  private last: { key: string; px: number; py: number; S: number; sx: number; sy: number; rot: number; facing: number } | null = null;
  private lastB: typeof this.last = null;
  visible = true;

  constructor(
    private scene: Phaser.Scene,
    /** Cỡ hiển thị khi scale = 1. */
    private base: number,
  ) {
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.55);
    this.aura = scene.add.image(0, 0, 'fx-dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb83a).setVisible(false);
    this.bloodAura = scene.add.image(0, 0, 'fx-dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff2436).setVisible(false);
    this.bloodCore = scene.add.image(0, 0, 'fx-ring').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff4a3a).setVisible(false);
    this.a = scene.add.image(0, 0, '__DEFAULT');
    this.b = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.glow = scene.add.image(0, 0, 'fx-dot').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb020).setVisible(false);
    this.glowCore = scene.add.image(0, 0, 'fx-flare').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff1c0).setVisible(false);
    this.shieldImg = scene.add.image(0, 0, 'fx-shock').setBlendMode(Phaser.BlendModes.ADD).setTint(0x7fd8ff).setVisible(false);
  }

  setBase(base: number): void {
    this.base = base;
  }

  private key(frame: string, form: FormKey): string {
    const k = texKey(frame);
    if (this.scene.textures.exists(k)) return k;
    return texKey(`${form}_stand`);
  }

  update(s: RigState): void {
    const S = this.base * s.scale;
    const p = s.pose;
    const t = s.time;
    let sx = p.sx;
    let sy = p.sy;
    let lean = p.lean;
    let bob = 0;
    const idle = p.a === 'idle' && (p.b === 'idle' || p.blend < 0.05);
    if (idle && !s.moving) {
      const br = Math.sin((t / 1400) * Math.PI * 2);
      sy *= 1 + 0.012 * br;
      if (!hasMotion(s.form)) sx *= 1 - 0.006 * br;
    }
    if (idle && s.moving && !hasMotion(s.form)) {
      // chuyển động chạy tạm cho hình thái thiếu tấm chuyển động
      const ph = (t / 300) * Math.PI * 2;
      bob = -Math.abs(Math.sin(ph)) * 7;
      lean += 0.07;
      sx *= 1 + 0.025 * Math.sin(ph * 2);
      sy *= 1 - 0.02 * Math.sin(ph * 2);
    }

    // Chọn khung đơn dứt khoát theo nhịp tụ tay -> đấm thẳng từng tay -> rút về thế thủ (không trộn mờ hai thân).
    const chosenPose = p.a === p.b ? p.a : p.blend >= 0.5 ? p.b : p.a;
    const activeFrame = s.frame && hasFrame(s.frame) ? s.frame : selectCombatFrame(s.form, p, t, s.moving);

    // Bù nhẹ tầm với khi tay gần (crossRm) ngắn hơn tay xa vài pixel ở góc nhìn 3/4 để hai nắm đấm chạm cùng mặt phẳng mục tiêu.
    let reachAlign = 0;
    if (activeFrame.endsWith('_crossRm')) {
      const mj = frameMeta(poseFrame(s.form, 'jabL', 0));
      const mc = frameMeta(activeFrame);
      const rj = (mj.fistX ?? 0) - (mj.anchorX ?? mj.w / 2);
      const rc = (mc.fistX ?? 0) - (mc.anchorX ?? mc.w / 2);
      reachAlign = Math.min(10, Math.max(0, rj - rc)) * p.ext;
    }

    const trem = p.tremble ? Math.sin(t * 0.11) * p.tremble + Math.sin(t * 0.27) * p.tremble * 0.4 : 0;
    const px = s.x + s.facing * (p.lunge + reachAlign + trem) * S;
    const lift = s.lift ?? 0;
    const air = s.y - lift;
    const py = air + bob * S;
    const rot = lean * s.facing;
    const alpha = s.alpha ?? 1;
    const depth = s.depthY ?? s.y;

    this.last = this.place(this.a, activeFrame, s.form, px, py, S, sx, sy, rot, s.facing, alpha, depth);
    this.lastB = null;
    this.b.setVisible(false);

    if (s.hurt && s.hurt > 0.5) this.a.setTintFill(0xffffff);
    else if (s.hurt && s.hurt > 0) this.a.setTint(s.tint ?? 0xffb0a0);
    else if (s.tint !== undefined) this.a.setTint(s.tint);
    else this.a.clearTint();

    // bóng đổ
    const wide = chosenPose === 'finisher' ? 1.35 : chosenPose === 'idle' ? 0.8 : 1.1;
    this.shadow
      .setPosition(s.x + s.facing * (p.lunge + reachAlign) * S * 0.5, s.y + 2)
      .setScale((S * 1.25 * wide) / (1 + lift / 260), (S * 1.1) / (1 + lift / 260))
      .setDepth(lift > 1 ? s.y - 1 : depth - 1)
      .setAlpha((0.5 * alpha) / (1 + lift / 320));
    this.shadow.setVisible(this.visible);

    // ánh sáng tụ ở nắm tay
    const activeKey = this.last.key;
    const activeMeta = frameMeta(activeKey);
    if (p.glow > 0.02 && activeMeta.glowX !== undefined && activeMeta.glowY !== undefined) {
      const g = this.framePoint(activeKey, activeMeta.glowX, activeMeta.glowY);
      if (g) {
        const flick = 0.85 + 0.15 * Math.sin(t * 0.06);
        this.glow.setPosition(g.x, g.y).setScale(S * (1.2 + 2.6 * p.glow) * flick).setAlpha(0.35 + 0.55 * p.glow).setDepth(depth + 0.02).setVisible(this.visible);
        this.glowCore.setPosition(g.x, g.y).setScale(S * (0.3 + 0.9 * p.glow * p.glow) * flick).setAlpha(p.glow).setDepth(depth + 0.03).setVisible(this.visible);
      }
    } else {
      this.glow.setVisible(false);
      this.glowCore.setVisible(false);
    }

    // hào quang rồng
    if (s.dragonAura) {
      const pulse = 0.22 + 0.08 * Math.sin(t * 0.008);
      this.aura.setPosition(s.x, air - 85 * S).setScale(S * 9, S * 11).setAlpha(pulse * alpha).setDepth(depth - 0.5).setVisible(this.visible);
    } else this.aura.setVisible(false);

    // Huyết Mạch Long Đế: quầng huyết khí đậm dần theo tầng; đủ tầng thì đập nhanh, có vòng đỏ dưới chân.
    const blood = Math.max(0, Math.min(1, s.blood ?? 0));
    if (blood > 0.01) {
      const full = blood >= 1;
      const beat = full ? 0.5 + 0.5 * Math.abs(Math.sin(t * 0.006)) : 0.5 + 0.5 * Math.sin(t * 0.003);
      const a = (0.06 + 0.22 * blood + (full ? 0.12 * beat : 0.04 * beat)) * alpha;
      this.bloodAura
        .setPosition(s.x, air - 80 * S)
        .setScale(S * (6 + 2.5 * blood), S * (8.5 + 3 * blood))
        .setAlpha(a)
        .setDepth(depth - 0.6)
        .setVisible(this.visible);
      if (full) {
        this.bloodCore
          .setPosition(s.x, s.y + 2)
          .setScale(S * (2.4 + 0.3 * beat), S * (0.8 + 0.1 * beat))
          .setAlpha((0.35 + 0.3 * beat) * alpha)
          .setDepth(depth - 0.7)
          .setVisible(this.visible);
      } else this.bloodCore.setVisible(false);
    } else {
      this.bloodAura.setVisible(false);
      this.bloodCore.setVisible(false);
    }

    if (s.shield && s.shield > 0) {
      const sh = 0.3 + 0.12 * Math.sin(t * 0.012);
      this.shieldImg.setPosition(s.x, air - 80 * S).setScale(S * 1.1, S * 1.35).setAlpha(sh * Math.min(1, s.shield) * alpha).setDepth(depth + 0.04).setVisible(this.visible);
    } else this.shieldImg.setVisible(false);
  }

  private place(im: Phaser.GameObjects.Image, frame: string, form: FormKey, px: number, py: number, S: number, sx: number, sy: number, rot: number, facing: number, alpha: number, depth: number) {
    const key = this.key(frame, form);
    const real = key === texKey(frame) ? frame : `${form}_stand`;
    if (im.texture.key !== key) im.setTexture(key);
    const m = frameMeta(real);
    im.setOrigin((m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h);
    im.setPosition(px, py);
    im.setScale(S * sx * facing, S * sy);
    im.setRotation(rot);
    im.setAlpha(alpha);
    im.setDepth(depth);
    im.setVisible(this.visible && alpha > 0.01);
    return { key: real, px, py, S, sx, sy, rot, facing };
  }

  /** Toạ độ cảnh của một điểm ảnh trên khung đang hiện (lớp dưới hoặc lớp trên). */
  framePoint(frame: string, fx: number, fy: number): { x: number; y: number } | null {
    const l = this.last?.key === frame ? this.last : this.lastB?.key === frame ? this.lastB : null;
    if (!l) return null;
    const m = frameMeta(frame);
    const lx = (fx - (m.anchorX ?? m.w / 2)) * l.S * l.sx * l.facing;
    const ly = (fy - (m.anchorY ?? m.h)) * l.S * l.sy;
    const c = Math.cos(l.rot);
    const sn = Math.sin(l.rot);
    return { x: l.px + lx * c - ly * sn, y: l.py + lx * sn + ly * c };
  }

  /** Nắm tay của tư thế đấm đang hiện. */
  fist(): { x: number; y: number } | null {
    for (const l of [this.lastB, this.last]) {
      if (!l) continue;
      const m = frameMeta(l.key);
      if (m.fistX !== undefined && m.fistY !== undefined) return this.framePoint(l.key, m.fistX, m.fistY);
    }
    return null;
  }

  /** Vai của tay đang đấm, gốc của vệt tay. */
  shoulder(): { x: number; y: number } | null {
    for (const l of [this.lastB, this.last]) {
      if (!l) continue;
      const sh = shoulderOf(l.key);
      if (sh) return this.framePoint(l.key, sh.x, sh.y);
    }
    return null;
  }

  get body() { return this.a; }

  /** Chiều cao hiển thị xấp xỉ (để đặt thanh máu). */
  height(scale = 1): number {
    return 190 * this.base * scale;
  }

  setVisible(v: boolean): void {
    this.visible = v;
    if (!v) for (const o of [this.a, this.b, this.glow, this.glowCore, this.aura, this.bloodAura, this.bloodCore, this.shieldImg, this.shadow]) o.setVisible(false);
  }

  destroy(): void {
    for (const o of [this.a, this.b, this.glow, this.glowCore, this.aura, this.bloodAura, this.bloodCore, this.shieldImg, this.shadow]) o.destroy();
  }
}
