/**
 * Kho ảnh vẽ lại mỗi khung cho các vùng chiêu của boss: vũng, hố đen, cột sáng, con số. Mỗi ảnh có một khoá;
 * khung nào không gọi tới khoá đó nữa thì ảnh được gỡ. Dùng ở Đấu trường và sân làng.
 */
import Phaser from 'phaser';
import { BOSS_FX, hasFx, placeFx, type BossFxId } from './bossArt';

export class FxPool {
  private images = new Map<string, Phaser.GameObjects.Image>();
  private texts = new Map<string, Phaser.GameObjects.Text>();
  private used = new Set<string>();

  constructor(private scene: Phaser.Scene) {}

  /** Đầu khung hình. */
  begin(): void {
    this.used.clear();
  }

  /** Cuối khung hình: gỡ những thứ khung này không vẽ. */
  sweep(): void {
    for (const list of [this.images, this.texts] as Map<string, Phaser.GameObjects.GameObject>[]) {
      for (const [key, o] of list) {
        if (this.used.has(key)) continue;
        o.destroy();
        list.delete(key);
      }
    }
  }

  clear(): void {
    this.begin();
    this.sweep();
  }

  private image(key: string, make: () => Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    let im = this.images.get(key);
    if (!im) this.images.set(key, (im = make()));
    this.used.add(key);
    return im;
  }

  /** Một khung của tấm hiệu ứng, phủ vừa bán kính `r` quanh (x, y) trên sàn. */
  loop(key: string, fx: BossFxId, frame: number, x: number, y: number, r: number, depth: number, alpha: number): Phaser.GameObjects.Image | null {
    if (!hasFx(this.scene, fx)) return null;
    const im = this.image(key, () => {
      const tex = BOSS_FX[fx].key;
      this.scene.textures.get(tex).setFilter(Phaser.Textures.FilterMode.LINEAR);
      return this.scene.add.image(x, y, tex, frame).setBlendMode(Phaser.BlendModes.SCREEN);
    });
    placeFx(im, fx, frame, x, y, r);
    return im.setDepth(depth).setAlpha(alpha);
  }

  glow(key: string, x: number, y: number, w: number, h: number, tint: number, alpha: number, depth: number): void {
    this.image(key, () => this.scene.add.image(x, y, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD))
      .setPosition(x, y)
      .setDisplaySize(w, h)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(depth);
  }

  /** Ánh sáng từ trời rọi xuống chân (x, y), hai mép mềm. */
  beam(key: string, x: number, y: number, w: number, tint: number, alpha: number, depth: number): void {
    // Nửa trên của tranh mờ dần, nên kéo cao gấp đôi cho phần mờ nằm ngoài khung hình.
    const tall = 2 * Math.max(80, y - this.scene.cameras.main.worldView.top);
    this.image(key, () => this.scene.add.image(x, y, 'fx-beam').setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD))
      .setPosition(x, y)
      .setDisplaySize(w, tall)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(depth);
  }

  /** Ảnh vẽ bình thường, không cộng sáng: vũng dung nham, mũi băng. */
  decal(key: string, tex: string, frame: number, x: number, y: number, w: number, h: number, alpha: number, depth: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(tex)) return null;
    const im = this.image(key, () => {
      this.scene.textures.get(tex).setFilter(Phaser.Textures.FilterMode.LINEAR);
      return this.scene.add.image(x, y, tex, frame);
    });
    return im.setPosition(x, y).setDisplaySize(w, h).setAlpha(alpha).setDepth(depth);
  }

  tag(key: string, text: string, x: number, y: number, size: number, color: string, depth: number): void {
    let t = this.texts.get(key);
    if (!t) {
      t = this.scene.add
        .text(x, y, text, { fontFamily: '"Be Vietnam Pro", sans-serif', fontStyle: '900', fontSize: `${size}px`, color, stroke: '#150a2a', strokeThickness: Math.max(5, size * 0.2) })
        .setOrigin(0.5);
      this.texts.set(key, t);
    }
    this.used.add(key);
    if (t.text !== text) t.setText(text);
    t.setPosition(x, y).setDepth(depth);
  }
}
