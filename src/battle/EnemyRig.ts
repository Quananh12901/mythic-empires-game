import Phaser from 'phaser';
import { FOREST_UNITS, forestIdOf } from '../config/forest';
import { frameMeta, preloadKaelFrames, shadowFrames, texKey } from '../heroes/kaelArt';
import { askArt } from './loadGuard';

/**
 * Đối thủ tập luyện. Dự án chưa có tranh quái, nên dùng bóng của Kael: chuỗi đứng chờ, chạy và
 * đấm đơn của bậc V (bóng võ sinh) hoặc Long Hóa (bóng giáo đầu), nhuộm tím sẫm. Ghi trong README.
 */
export interface EnemyState {
  look: string;
  x: number;
  y: number;
  facing: 1 | -1;
  time: number;
  moving: boolean;
  /** ms kể từ lúc bắt đầu cú đấm, hoặc -1 nếu không đấm. */
  punchT: number;
  /** 0 đến 1, nháy trắng và lùi lại khi trúng đòn. */
  hurt: number;
  /** Bị đẩy lùi thêm (px), ví dụ sau Long Quyền. */
  knock: number;
  alive: boolean;
  /** ms kể từ lúc gục. */
  deadT: number;
}

type Look = { form: 't5' | 'dragon'; tint: number; scale: number };
const LOOKS: Record<string, Look> = {
  shadow: { form: 't5', tint: 0x8a6cc4, scale: 1 },
  shadowBoss: { form: 'dragon', tint: 0xa65a7c, scale: 1.12 },
  /** Quái chạy nhanh của màn bảo vệ thành: nhỏ hơn, nhuộm xanh lục. */
  shadowRunner: { form: 't5', tint: 0x4f9a86, scale: 0.86 },
};

/** Kiểu hình của đối thủ; quái rừng chưa có tranh dùng hình tạm khai báo trong config/forest. */
function lookOf(look: string): Look {
  const fid = forestIdOf(look);
  if (fid) return FOREST_UNITS[fid].fallback;
  return LOOKS[look] ?? LOOKS.shadow;
}

export class EnemyRig {
  private im: Phaser.GameObjects.Image;
  private rim: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;

  constructor(
    private scene: Phaser.Scene,
    private base: number,
  ) {
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.5);
    this.rim = scene.add.image(0, 0, '__DEFAULT').setBlendMode(Phaser.BlendModes.ADD).setTint(0x6a3cff).setAlpha(0.18);
    this.im = scene.add.image(0, 0, '__DEFAULT');
  }

  height(look: string): number {
    return 185 * this.base * lookOf(look).scale;
  }

  update(s: EnemyState): void {
    const look = lookOf(s.look);
    const f = look.form;
    let frame: string;
    if (s.punchT >= 0) {
      const t = s.punchT;
      frame = `${f}_punch${t < 200 ? 0 : t < 420 ? 1 : t < 520 ? 2 : 3}`;
    } else if (s.moving) frame = `${f}_run${Math.floor(s.time / 110) % 4}`;
    else frame = `${f}_idle${[0, 1, 2, 3, 2, 1][Math.floor(s.time / 170) % 6]}`;
    const key = texKey(frame);
    if (!this.scene.textures.exists(key)) {
      // Quái có tranh riêng đang tải dở thì chờ tranh đó.
      if (forestIdOf(s.look) && this.scene.load.isLoading()) return;
      // Chỉ trận có bóng tập luyện mới nạp sẵn khung này. Quái thiếu tranh riêng thì xin nạp tại đây.
      askArt(this.scene, `shadow-${f}`, () => preloadKaelFrames(this.scene, shadowFrames(f)));
      return;
    }
    const m = frameMeta(frame);
    const S = this.base * look.scale;
    // Mỗi đòn trúng đẩy lùi khoảng 8px rồi trở về; đòn mạnh cộng thêm `knock`.
    const knock = -s.facing * (s.hurt * 8 + s.knock);
    let sink = 0;
    let alpha = 1;
    let rot = 0;
    if (!s.alive) {
      const u = Math.min(1, s.deadT / 700);
      alpha = 1 - u;
      sink = 10 * u;
      rot = -s.facing * 0.5 * u;
    }
    for (const im of [this.im, this.rim]) {
      if (im.texture.key !== key) im.setTexture(key);
      im.setOrigin((m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h);
      im.setPosition(s.x + knock * S * 1.6, s.y + sink);
      im.setRotation(rot);
      // Thân đã gục lùi ra sau, không đè lên tướng trong lúc mờ dần.
      im.setDepth((s.alive ? s.y : s.y - 40) + (im === this.rim ? 0.01 : 0));
    }
    const br = s.punchT < 0 && !s.moving ? 1 + 0.01 * Math.sin((s.time / 1300) * Math.PI * 2) : 1;
    this.im.setScale(S * s.facing, S * br).setAlpha(alpha);
    // Nháy trắng khi trúng đòn: khoảng 80ms đầu phủ trắng gần đặc (hurt giảm từ 1 về 0 trong 140ms,
    // 80ms ứng với hurt 0,43), sau đó còn ánh sáng nhẹ. Tướng vẽ ở lớp trên nên tay đấm vẫn rõ.
    this.im.setTint(look.tint);
    if (s.hurt > 0) {
      const flash = Math.max(0, (s.hurt - 0.43) / 0.57);
      this.rim
        .setTintFill(0xffffff)
        .setScale(S * s.facing, S * br)
        .setAlpha(Math.max(flash * 0.85, Math.min(0.3, s.hurt * 0.45)) * alpha);
    } else {
      this.rim.setTint(0x6a3cff).setScale(S * s.facing * 1.02, S * br * 1.01).setAlpha(0.18 * alpha);
    }
    this.shadow.setPosition(s.x + knock * S, s.y + 2).setScale(S * 1.1, S * 1.0).setDepth(s.y - 1).setAlpha(0.5 * alpha);
  }

  destroy(): void {
    this.im.destroy();
    this.rim.destroy();
    this.shadow.destroy();
  }
}
