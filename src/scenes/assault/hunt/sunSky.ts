/**
 * Bầu trời và mặt sân của trận Săn boss: đất tối dần theo từng pha nhật thực, bốn góc màn sẫm lại, tàn lửa bay ngược lên trời,
 * và vành ấn nhật thực cháy sém giữa đồng cỏ, các nét của nó hồng lên khi La Hầu gồng chiêu lớn.
 */
import Phaser from 'phaser';
import type { FightFx } from '../../../battle/FightFx';
import { HUE, sealImage, texDusk, texScorch } from '../../../battle/heroes/nhatthuc/art';
import { FLAT } from '../bossZones';

type Img = Phaser.GameObjects.Image;
const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
/** Độ tối của mặt đất và của bốn góc màn ở từng pha. */
const GROUND_DARK = [0.48, 0.59, 0.69] as const;
const EDGE_DARK = [0.42, 0.56, 0.68] as const;
const EMBERS = 34;
/** Bán kính vành ấn giữa sân (px, chưa ép dẹt). */
const ARENA = 470;

export class SunSky {
  private readonly ground: Phaser.GameObjects.Rectangle;
  private readonly edge: Img;
  private readonly embers: { im: Img; seed: number }[] = [];
  private readonly mark: Phaser.GameObjects.Container;
  private readonly lines: Img;
  private dark = 0;
  private rim = 0;
  private heat = 0;

  constructor(
    scene: Phaser.Scene,
    private fx: FightFx,
    middle: { x: number; y: number },
  ) {
    this.lines = sealImage(scene, ARENA).setBlendMode(Phaser.BlendModes.ADD);
    this.mark = scene.add
      .container(middle.x, middle.y, [scene.add.image(0, 0, texScorch(scene)).setTint(0x0a0407).setScale((ARENA * 1.3) / 150).setAlpha(0.62), sealImage(scene, ARENA).setTint(0xb0a090).setAlpha(0.86), this.lines])
      .setScale(1, FLAT)
      .setDepth(1.24)
      .setAlpha(0);
    this.ground = scene.add.rectangle(0, 0, 10, 10, 0x14040f).setDepth(1.22).setAlpha(0);
    this.edge = scene.add.image(0, 0, texDusk(scene)).setTint(0x12030c).setDepth(4786).setAlpha(0);
    const n = fx.reduced ? 0 : Math.min(window.innerWidth, window.innerHeight) < 600 ? 14 : EMBERS;
    for (let i = 0; i < n; i++) {
      this.embers.push({ im: scene.add.image(0, 0, 'fx-glow').setTint(i % 3 ? HUE.fire : HUE.gold).setBlendMode(Phaser.BlendModes.ADD).setDepth(4788), seed: (i * 0.618034) % 1 });
    }
  }

  /** `night` 0..1 đẩy tối thêm: 1 là tối hẳn (Toàn Thực, Hắc Nhật sắp nổ). `on`: trận đang diễn ra. */
  update(view: Phaser.Geom.Rectangle, dt: number, t: number, phase: number, night: number, on: boolean): void {
    const k = ease(dt, 260);
    const soft = this.fx.reduced ? 0.6 : 1;
    this.dark += ((on ? GROUND_DARK[phase] + (0.86 - GROUND_DARK[phase]) * night : 0.1) * soft - this.dark) * k;
    this.rim += ((on ? EDGE_DARK[phase] + (0.92 - EDGE_DARK[phase]) * night : 0.16) * soft - this.rim) * k;
    this.ground.setPosition(view.centerX, view.centerY).setSize(view.width * 1.2, view.height * 1.2).setOrigin(0.5).setAlpha(this.dark);
    this.edge.setPosition(view.centerX, view.centerY).setDisplaySize(view.width * 1.12, view.height * 1.12).setAlpha(this.rim);
    this.heat += ((on ? 0.22 + 0.2 * phase + 0.6 * night : 0) - this.heat) * k;
    this.mark.setAlpha(Math.min(1, this.dark / GROUND_DARK[0]));
    this.lines.setAlpha(this.heat * (0.8 + 0.2 * Math.sin(t / 640)));
    const live = on ? 0.35 + 0.3 * phase + 0.35 * night : 0.2;
    for (const [i, { im, seed }] of this.embers.entries()) {
      const show = i / this.embers.length < live;
      im.setVisible(show);
      if (!show) continue;
      const speed = 0.055 + 0.06 * ((seed * 7.3) % 1);
      const u = (seed * 3.7 + (t / 1000) * speed * 2.2) % 1;
      const x = ((seed * 11.3 + (t / 1000) * 0.012) % 1) * 1.1 - 0.05 + 0.018 * Math.sin(t / 700 + seed * 40);
      const size = (9 + 15 * ((seed * 5.1) % 1)) * (1 - 0.5 * u) * Math.max(0.7, view.width / 1500);
      im.setPosition(view.x + x * view.width, view.bottom - u * view.height * 1.05)
        .setDisplaySize(size, size)
        .setAlpha(0.9 * Math.min(1, u * 6, (1 - u) * 2.4) * (0.7 + 0.3 * Math.sin(t / 90 + seed * 50)));
    }
  }

  destroy(): void {
    this.ground.destroy();
    this.mark.destroy();
    this.edge.destroy();
    for (const { im } of this.embers) im.destroy();
  }
}
