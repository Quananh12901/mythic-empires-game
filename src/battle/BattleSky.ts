import type Phaser from 'phaser';
import { COURTS } from '../config/courts';

type Image = Phaser.GameObjects.Image;
type Brush = (ctx: CanvasRenderingContext2D) => void;

function prepare(scene: Phaser.Scene, key: string, w: number, h: number, paint: Brush) {
  if (scene.textures.exists(key)) return;
  const canvas = scene.textures.createCanvas(key, w, h);
  if (!canvas) return;
  paint(canvas.getContext());
  canvas.refresh();
}

function skyTextures(scene: Phaser.Scene) {
  // Lớp tia nắng được vẽ một lần, không tạo lại gradient mỗi khung hình.
  prepare(scene, 'sky-shafts', 512, 400, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(255,246,213,0)');
    gradient.addColorStop(0.23, 'rgba(255,246,213,.44)');
    gradient.addColorStop(1, 'rgba(255,234,184,0)');
    ctx.fillStyle = gradient;
    for (const [x, width, a] of [[-47, 240, .25], [12, 19, .43], [75, 56, .64], [94, 12, .42], [145, 34, .3], [170, 84, .21]]) {
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(252 + x * 0.13, 0);
      ctx.lineTo(252 + (x + width) * 0.13, 0);
      ctx.lineTo(252 + x + width, 400);
      ctx.lineTo(252 + x, 400);
      ctx.fill();
    }
  });
  for (const [name, color, rim] of [
    ['petal', '#db66e0', '#fff3ff'], ['maple', '#e44516', '#ffde63'], ['leaf', '#e6a314', '#fffb9e'],
  ]) {
    prepare(scene, 'sky-' + name, 48, 30, ctx => {
      const gradient = ctx.createLinearGradient(10, 6, 32, 28);
      gradient.addColorStop(0, rim);
      gradient.addColorStop(1, color);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(2, 19);
      ctx.bezierCurveTo(11, 6, 19, -1, 45, 5);
      ctx.quadraticCurveTo(39, 28, 21, 25);
      ctx.quadraticCurveTo(9, 24, 2, 19);
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4, 19);
      ctx.quadraticCurveTo(23, 21, 41, 7);
      ctx.stroke();
    });
  }
  prepare(scene, 'sky-star', 48, 48, ctx => {
    const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, '#fffceb');
    g.addColorStop(.2, '#fff5c5bf');
    g.addColorStop(.6, '#ffdb6542');
    g.addColorStop(1, '#ffc46100');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  });
}

/** Chuyển động của cảnh chỉ theo thời gian hiển thị, không đổi trạng thái trận. */
export class BattleSky {
  private rays: Image;
  private motes: Image[];
  private lamps: Image[];
  private lastStyle = '';
  private enabled = true;
  private readonly small = Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer:coarse)').matches;

  constructor(private scene: Phaser.Scene) {
    skyTextures(scene);
    this.rays = scene.add.image(0, 0, 'sky-shafts').setDepth(-13).setBlendMode('SCREEN').setVisible(false);
    this.motes = Array.from({ length: this.small ? 13 : 29 }, (_, i) =>
      scene.add.image(0, 0, 'sky-star').setDepth(i % 3 === 1 ? -4 : -10).setVisible(false));
    this.lamps = [-1, 1].map(() => scene.add.image(0, 0, 'fx-flare')
      .setDepth(-14).setBlendMode('SCREEN').setVisible(false));
  }

  draw(ms: number, bg: Image | undefined, reduced: boolean, moon: number, defense = false) {
    if (reduced || moon >= .85) {
      if (this.enabled) {
        for (const im of this.motes) im.setVisible(false);
        for (const im of this.lamps) im.setVisible(false);
        this.rays.setVisible(false);
        this.enabled = false;
      }
      return;
    }
    const style = bg?.texture.key ?? 'valley';
    const shrine = style === COURTS.shrine.key;
    const forge = style === COURTS.inferno.key;
    const night = shrine || style === COURTS.lotus.key;
    const sunset = forge || style === COURTS.phoenix.key;
    const court = night || sunset || style === COURTS.dragon.key;
    const sky = this.scene.cameras.main.worldView;
    const wind = night ? -1 : 1;
    const floor = defense ? 380 : 312;
    const gain = 1 - moon;
    const t = ms * 0.001;
    if (this.lastStyle !== style || !this.enabled) {
      this.lastStyle = style;
      this.enabled = true;
      const leaf = night ? 'sky-petal' : sunset ? 'sky-maple' : 'sky-leaf';
      for (let i = 0; i < this.motes.length; i++) {
        const ember = i % 3 !== 1;
        this.motes[i].setTexture(ember ? 'sky-star' : leaf).setVisible(true)
          .setBlendMode(ember ? 'SCREEN' : 'NORMAL')
          .setTint(ember && night ? 0x80dcff : ember && sunset ? 0xff8035 : 0xffffff);
      }
    }
    const rays = (court && !night && !forge) || defense;
    this.rays.setVisible(rays);
    if (rays) {
      const sun = defense ? 180 : sunset ? 810 : 455;
      this.rays.setPosition(sun, floor - 155).setDisplaySize(990, 610)
        .setFlipX(sunset).setRotation(0.042 * Math.sin(t * .28))
        .setAlpha((.41 + .08 * Math.sin(t * .67)) * gain);
    }
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i].setVisible(!!bg && court);
      if (!bg || !court) continue;
      const u = shrine ? .21 : forge ? .065 : night ? .104 : sunset ? .092 : .067;
      const flare = 132 + 14 * Math.sin(t * 9 + i) + 8 * Math.sin(t * 17);
      lamp.setPosition(bg.x + (i ? .5 - u : u - .5) * bg.displayWidth,
        bg.y - bg.displayHeight * (shrine ? .122 : forge ? .17 : night ? .093 : sunset ? .161 : .061))
        .setDisplaySize(flare, flare * 1.18).setTint(shrine ? 0xa054ff : night ? 0x33bfff : 0xff993d)
        .setAlpha(.45 * gain);
    }
    const span = sky.width + 100;
    for (let i = 0; i < this.motes.length; i++) {
      const im = this.motes[i];
      const ember = i % 3 !== 1;
      const cycle = ember ? 3.9 + i % 6 : 7.8 + i % 4;
      const q = (t / cycle + 0.618034 * i) % 1;
      const offset = (0.41421 * i + q * (ember ? .07 : .25) * wind + 2) % 1;
      const x = sky.left - 50 + span * offset + 14 * Math.sin(5 * q + i);
      const y = ember ? floor + 105 - q * 436 : floor - 369 + 590 * q + 18 * Math.sin(t + i);
      const fade = Math.min(1, q * 6, (1 - q) * 5) * gain;
      const size = ember ? 5 + i % 7 : 9 + i % 9;
      const angle = i + t * (1.8 + (i % 4) * .22);
      im.setPosition(x, y).setRotation(ember ? 0 : Math.sin(angle * .65) * .91 + q)
        .setDisplaySize(size, ember ? size : size * (.12 + .59 * Math.abs(Math.cos(angle))))
        .setAlpha(fade * (ember ? .52 + .38 * Math.sin(angle) : .82));
    }
  }
}
