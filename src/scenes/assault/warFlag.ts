/** Cờ trận: cắm phập xuống đất lúc Xung phong, bay phấp phới, rồi mờ đi. Mặt cờ là cờ nền văn minh của tướng dẫn đầu. */
import type { FightFx } from '../../battle/FightFx';
import { clamp01, easeOut, smoke } from '../../battle/vfx/kit';
import type { CivId } from '../../config/civilizations';

const keyOf = (civ: CivId | null): string => `war-flag-${civ ?? 'wild'}`;
/** Cán cao và bề ngang mặt cờ (px sân). Tướng cao chừng 118. */
const POLE = 224;
const CLOTH = 108;
const DROP_MS = 190;
const GONE_MS = 420;

export class WarFlag {
  private readonly pole: Phaser.GameObjects.Graphics;
  private readonly cloth: Phaser.GameObjects.Image | null = null;
  private readonly size: number = 1;
  private stuck = false;

  static preload(scene: Phaser.Scene, civ: CivId): void {
    const key = keyOf(civ);
    if (!scene.textures.exists(key)) scene.load.image(key, `assets/territory/flag_${civ}.webp`);
  }

  constructor(
    scene: Phaser.Scene,
    private readonly fx: FightFx,
    civ: CivId | null,
    private readonly x: number,
    private readonly y: number,
    private readonly at: number,
    private readonly ms: number,
    private readonly dust: number,
  ) {
    this.pole = scene.add.graphics().setDepth(y - 0.4);
    this.pole.fillStyle(0x3a2413, 1).fillRect(-4, -POLE, 8, POLE);
    this.pole.fillStyle(0x8a5a2e, 1).fillRect(-2.5, -POLE, 3, POLE);
    this.pole.fillStyle(0xffd86b, 1).fillTriangle(-8, -POLE, 8, -POLE, 0, -POLE - 30).fillRect(-7, -POLE - 2, 14, 6);
    if (scene.textures.exists(keyOf(civ))) {
      this.cloth = scene.add.image(x, y, keyOf(civ)).setOrigin(0.5, 0.045).setDepth(y - 0.3);
      this.size = CLOTH / this.cloth.width;
    }
  }

  /** Trả về false khi cờ đã tan. */
  update(now: number): boolean {
    const age = now - this.at;
    const gone = clamp01((age - this.ms) / GONE_MS);
    if (gone >= 1) {
      this.destroy();
      return false;
    }
    const fall = clamp01(age / DROP_MS);
    const y = this.y - (1 - fall ** 2) * 330;
    if (!this.stuck && fall >= 1) {
      this.stuck = true;
      smoke(this.fx, this.x, this.y, 6, 92, this.dust, { spread: 34, rise: 22, life: 620 });
      this.fx.groundRing(this.x, this.y + 2, 1.2, 0xffe2a8, 0, 0.9);
    }
    // Cắm xuống còn rung cán rồi mới đứng yên.
    const shake = this.stuck && !this.fx.reduced ? 0.07 * Math.sin((age - DROP_MS) / 26) * Math.exp(-(age - DROP_MS) / 150) : 0;
    const alpha = Math.min(1, age / 60) * (1 - gone);
    this.pole.setPosition(this.x, y).setRotation(shake).setAlpha(alpha);
    const wind = this.fx.reduced ? 0 : Math.sin(age / 210);
    this.cloth
      ?.setPosition(this.x + Math.sin(shake) * POLE, y - POLE * 0.93)
      .setRotation(shake + 0.045 * wind)
      .setScale(this.size * (1 + 0.035 * Math.sin(age / 140)), this.size * (easeOut(clamp01((age - DROP_MS * 0.5) / 260)) * 0.94 + 0.06) * (1 + 0.02 * wind))
      .setAlpha(alpha);
    return true;
  }

  destroy(): void {
    this.pole.destroy();
    this.cloth?.destroy();
  }
}
