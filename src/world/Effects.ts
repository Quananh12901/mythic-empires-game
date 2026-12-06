import Phaser from 'phaser';

const FX_DEPTH = 900_000;

/** Hiệu ứng dùng chung: bụi xây dựng, tia lấp lánh, nổ sao, chữ bay. */
export class Effects {
  private dust: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkle: Phaser.GameObjects.Particles.ParticleEmitter;
  private stars: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(private scene: Phaser.Scene) {
    this.dust = scene.add.particles(0, 0, 'fx-dust', {
      emitting: false,
      lifespan: { min: 600, max: 1100 },
      speedX: { min: -28, max: 28 },
      speedY: { min: -26, max: -4 },
      scale: { start: 0.25, end: 0.6 },
      alpha: { start: 0.85, end: 0 },
      rotate: { min: 0, max: 360 },
    });
    this.sparkle = scene.add.particles(0, 0, 'fx-dot', {
      emitting: false,
      lifespan: { min: 700, max: 1300 },
      speedX: { min: -10, max: 10 },
      speedY: { min: -40, max: -18 },
      scale: { start: 0.32, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xfff1b0, 0xffd45c, 0xffffff],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.stars = scene.add.particles(0, 0, 'fx-star', {
      emitting: false,
      lifespan: { min: 600, max: 1000 },
      speed: { min: 40, max: 120 },
      angle: { min: 200, max: 340 },
      gravityY: 90,
      scale: { start: 0.45, end: 0 },
      rotate: { start: 0, end: 180 },
      alpha: { start: 1, end: 0.2 },
      tint: [0xffe58a, 0xffffff, 0xffc94a],
      blendMode: Phaser.BlendModes.ADD,
    });
    for (const e of [this.dust, this.sparkle, this.stars]) e.setDepth(FX_DEPTH);
  }

  dustAt(x: number, y: number, count = 6): void {
    this.dust.explode(count, x, y);
  }

  sparkleAt(x: number, y: number, count = 4): void {
    this.sparkle.explode(count, x, y);
  }

  burstAt(x: number, y: number, count = 18): void {
    this.stars.explode(count, x, y);
    this.sparkle.explode(Math.round(count / 2), x, y);
  }

  /**
   * Hiệu ứng tiến hóa: vòng sáng lan trên mặt đất, cột sáng màu bậc mới, mưa sao.
   * `baseY` là đáy vùng chiếm chỗ, `topY` là đỉnh tranh, `width` là bề ngang vùng chiếm chỗ.
   */
  evolutionAt(x: number, baseY: number, topY: number, width: number, color: number): void {
    const scene = this.scene;
    const groundY = baseY - width * 0.28;
    const height = Math.max(60, baseY - topY) * 1.9;

    for (let i = 0; i < 3; i++) {
      const ring = scene.add
        .image(x, groundY, 'fx-ring')
        .setTint(i === 1 ? 0xffffff : color)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(FX_DEPTH - 2)
        .setAlpha(0);
      const target = (width * (1.5 + i * 0.35)) / ring.width;
      scene.tweens.add({
        targets: ring,
        scale: { from: target * 0.15, to: target },
        alpha: { from: 1, to: 0 },
        delay: i * 220,
        duration: 1100,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    }

    const pillar = scene.add
      .image(x, groundY + 4, 'fx-pillar')
      .setOrigin(0.5, 1)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.7)
      .setDepth(FX_DEPTH - 1);
    const core = scene.add
      .image(x, groundY + 4, 'fx-pillar')
      .setOrigin(0.5, 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.55)
      .setDepth(FX_DEPTH - 1);
    const sx = (width * 0.75) / pillar.width;
    const sy = height / pillar.height;
    pillar.setScale(0, sy * 0.4);
    core.setScale(0, sy * 0.4);
    scene.tweens.add({
      targets: pillar,
      scaleX: { from: 0, to: sx },
      scaleY: { from: sy * 0.4, to: sy },
      duration: 380,
      ease: 'Cubic.easeOut',
      yoyo: true,
      hold: 650,
      onComplete: () => pillar.destroy(),
    });
    scene.tweens.add({
      targets: core,
      scaleX: { from: 0, to: sx * 0.22 },
      scaleY: { from: sy * 0.4, to: sy * 1.05 },
      duration: 320,
      ease: 'Cubic.easeOut',
      yoyo: true,
      hold: 700,
      onComplete: () => core.destroy(),
    });

    const flare = scene.add
      .image(x, (groundY + topY) / 2, 'fx-dot')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(FX_DEPTH)
      .setAlpha(0);
    const flareScale = (width * 2.2) / flare.width;
    scene.tweens.add({
      targets: flare,
      scale: { from: flareScale * 0.3, to: flareScale },
      alpha: { from: 0.9, to: 0 },
      delay: 420,
      duration: 900,
      ease: 'Quad.easeOut',
      onComplete: () => flare.destroy(),
    });

    // Tia sáng bay lên dọc cột trong hơn một giây.
    scene.time.addEvent({
      delay: 70,
      repeat: 16,
      callback: () => {
        const px = x + Phaser.Math.FloatBetween(-0.3, 0.3) * width;
        const py = groundY - Phaser.Math.FloatBetween(0, 0.6) * height;
        this.sparkle.explode(2, px, py);
      },
    });
    scene.time.delayedCall(420, () => this.burstAt(x, (groundY + topY) / 2, 26 + Math.round(width / 6)));
  }

  /** Chữ bay lên rồi mờ dần. `scale` theo zoom để chữ luôn dễ đọc. */
  floatText(x: number, y: number, text: string, color = '#ffe48a', scale = 1): void {
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: '"Be Vietnam Pro", sans-serif',
        fontStyle: '800',
        fontSize: '15px',
        color,
        stroke: '#1b1206',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setResolution(3)
      .setScale(scale)
      .setDepth(FX_DEPTH + 10);
    this.scene.tweens.add({
      targets: t,
      y: y - 34 * scale,
      alpha: { from: 1, to: 0 },
      duration: 1400,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }
}
