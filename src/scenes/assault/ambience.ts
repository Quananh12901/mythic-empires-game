/**
 * Không khí của từng mặt đất: tàn lửa bay lên ở núi lửa, tuyết rơi, cánh hoa bay, đom đóm trong rừng, bụi cát, ánh tinh thể.
 * Mỗi hạt có đường bay tính thẳng từ đồng hồ nên không giữ trạng thái, và luôn nằm trong khung nhìn dù máy quay đi đâu. Bốn góc
 * màn hơi sẫm lại để mắt dồn vào giữa sân. Bật Giảm hiệu ứng thì không có hạt.
 */
import Phaser from 'phaser';
import type { FightFx } from '../../battle/FightFx';
import { texDusk } from '../../battle/heroes/nhatthuc/art';
import { makeTex, texSmoke } from '../../battle/vfx/textures';
import type { GroundId } from '../../config/battlefields';

type Shape = 'petal' | 'leaf' | 'flake' | 'glow' | 'streak' | 'mist';

/** Một lớp hạt. Cỡ và tốc độ tính bằng px màn hình nên phóng gần hay xa trông vẫn như nhau. */
interface Layer {
  shape: Shape;
  n: number;
  tints: readonly number[];
  size: readonly [number, number];
  /** Trôi ngang và rơi xuống (âm là bay lên), px mỗi giây. */
  vx: number;
  vy: number;
  /** Đưa qua đưa lại chừng này px. */
  sway?: number;
  /** Số vòng xoay mỗi giây. */
  spin?: number;
  alpha: number;
  /** Chu kỳ nhấp nháy (ms): đom đóm và ánh tinh thể tắt hẳn rồi sáng lại. */
  blink?: number;
  add?: boolean;
  /** Khi máy quay lia, hạt trôi theo mặt đất nhân số này; lớn hơn 1 là hạt ở gần mắt. */
  near?: number;
}

interface Air {
  layers: readonly Layer[];
  /** Màu và độ đậm của bốn góc màn. */
  dusk: readonly [number, number];
}

const embers: Layer = { shape: 'glow', n: 24, tints: [0xff7a2c, 0xffb347, 0xff5a1e], size: [5, 15], vx: 9, vy: -62, sway: 16, alpha: 0.85, add: true };
const fireflies: Layer = { shape: 'glow', n: 15, tints: [0xc8ff7a, 0xffe98a], size: [8, 17], vx: 5, vy: -5, sway: 34, alpha: 0.9, blink: 3600, add: true };
const petals: Layer = { shape: 'petal', n: 17, tints: [0xffc4d8, 0xffdbe7, 0xff9fbf], size: [9, 16], vx: 34, vy: 30, sway: 26, spin: 0.22, alpha: 0.95, near: 1.15 };
const dust: Layer = { shape: 'flake', n: 15, tints: [0xffe9c4], size: [3, 7], vx: 24, vy: 5, sway: 9, alpha: 0.5 };

const AIR: Record<GroundId, Air> = {
  inferno: { layers: [embers, { shape: 'flake', n: 11, tints: [0x3a3030, 0x574848], size: [3, 7], vx: 16, vy: 24, sway: 15, alpha: 0.7 }], dusk: [0x1a0603, 0.5] },
  frost: {
    layers: [
      { shape: 'flake', n: 46, tints: [0xffffff], size: [3, 8], vx: -26, vy: 52, sway: 13, alpha: 0.9 },
      { shape: 'flake', n: 7, tints: [0xffffff], size: [13, 21], vx: -44, vy: 92, sway: 20, alpha: 0.42, near: 1.3 },
    ],
    dusk: [0x0c2344, 0.42],
  },
  forest: { layers: [fireflies, { shape: 'leaf', n: 9, tints: [0xb5c94a, 0xe0a13c, 0x7fae3f], size: [10, 17], vx: 21, vy: 27, sway: 30, spin: 0.18, alpha: 0.95, near: 1.12 }], dusk: [0x06150b, 0.5] },
  sky: { layers: [petals, { shape: 'mist', n: 4, tints: [0xffffff], size: [300, 470], vx: 23, vy: -2, alpha: 0.2, near: 1.25 }], dusk: [0x2a2346, 0.3] },
  desert: { layers: [dust, { shape: 'streak', n: 11, tints: [0xffe3b0], size: [70, 150], vx: 290, vy: 15, sway: 5, alpha: 0.24 }], dusk: [0x3a1a05, 0.42] },
  mine: { layers: [{ shape: 'glow', n: 20, tints: [0x6fd8ff, 0x9fb8ff], size: [6, 14], vx: 3, vy: -12, sway: 10, alpha: 0.85, blink: 2600, add: true }, dust], dusk: [0x04081a, 0.55] },
  shadow: {
    layers: [
      { shape: 'glow', n: 19, tints: [0xb98cff, 0x7fa8ff], size: [6, 15], vx: 5, vy: -26, sway: 20, alpha: 0.75, blink: 4200, add: true },
      { shape: 'mist', n: 4, tints: [0x8a6cc8], size: [280, 450], vx: -15, vy: 1, alpha: 0.17, near: 1.2 },
    ],
    dusk: [0x0a0418, 0.58],
  },
  hoaquason: { layers: [petals, { ...fireflies, n: 7 }], dusk: [0x0b1a08, 0.4] },
  longtoc: { layers: [{ ...embers, n: 9 }, { shape: 'flake', n: 15, tints: [0xbfeaff], size: [3, 7], vx: 12, vy: -15, sway: 12, alpha: 0.6 }], dusk: [0x06131f, 0.42] },
  nguyettoc: { layers: [{ shape: 'glow', n: 17, tints: [0xa8d8ff, 0xd8e6ff], size: [6, 15], vx: 5, vy: -17, sway: 22, alpha: 0.75, blink: 3800, add: true }, { ...petals, n: 7, tints: [0xc9d4ff, 0xe3dcff] }], dusk: [0x050c26, 0.48] },
  hoangco: { layers: [dust, { ...embers, n: 8 }], dusk: [0x1c1004, 0.42] },
  tamquoc: { layers: [{ shape: 'leaf', n: 14, tints: [0xe8542e, 0xf0913a, 0xc73a26], size: [10, 17], vx: 29, vy: 31, sway: 30, spin: 0.2, alpha: 0.95, near: 1.12 }, dust], dusk: [0x1a0d06, 0.42] },
};

/** Cánh hoa và lá vẽ trắng để nhuộm màu lúc dùng. */
const texPetal = (s: Phaser.Scene) => makeTex(s, 'am-petal', 40, 28, (c) => {
  const g = c.createLinearGradient(2, 14, 38, 14);
  g.addColorStop(0, 'rgba(215,180,195,1)');
  g.addColorStop(0.5, '#ffffff');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(2, 14);
  c.bezierCurveTo(10, 0, 28, 0, 38, 9);
  c.lineTo(34, 14);
  c.lineTo(38, 19);
  c.bezierCurveTo(28, 28, 10, 28, 2, 14);
  c.fill();
});
const texLeaf = (s: Phaser.Scene) => makeTex(s, 'am-leaf', 48, 26, (c) => {
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(1, 13);
  c.quadraticCurveTo(18, -6, 47, 13);
  c.quadraticCurveTo(18, 32, 1, 13);
  c.fill();
  c.strokeStyle = 'rgba(70,40,20,0.55)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(4, 13);
  c.lineTo(44, 13);
  c.stroke();
});
const texFlake = (s: Phaser.Scene) => makeTex(s, 'am-flake', 32, 32, (c) => {
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 15);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 32, 32);
});
const TEX: Record<Shape, (s: Phaser.Scene, i: number) => string> = {
  petal: texPetal,
  leaf: texLeaf,
  flake: texFlake,
  glow: () => 'fx-glow',
  streak: () => 'fx-streak',
  mist: texSmoke,
};

/** Trên nhân vật, dưới thanh máu. */
const DEPTH = 4640;
const wrap = (v: number, n: number) => ((v % n) + n) % n;
/** Số đều rải trong 0..1 cho hạt thứ `i`. */
const spread = (i: number, k: number) => wrap(0.5 + i * k, 1);

export class Ambience {
  private readonly motes: { im: Phaser.GameObjects.Image; d: Layer; i: number }[] = [];
  private readonly edge: Phaser.GameObjects.Image;
  private t = 0;
  private dark = 0;

  /** `mid`: giữa sân, mốc để hạt trôi theo mặt đất khi máy quay lia. */
  constructor(
    scene: Phaser.Scene,
    private fx: FightFx,
    ground: GroundId,
    private mid: { x: number; y: number },
  ) {
    const air = AIR[ground];
    this.edge = scene.add.image(0, 0, texDusk(scene)).setTint(air.dusk[0]).setDepth(DEPTH + 1).setAlpha(0);
    this.edge.setData('max', air.dusk[1]);
    const share = Math.min(window.innerWidth, window.innerHeight) < 600 ? 0.5 : 1;
    for (const d of air.layers) {
      for (let i = 0; i < Math.max(2, Math.round(d.n * share)); i++) {
        const im = scene.add.image(0, 0, TEX[d.shape](scene, i)).setTint(d.tints[i % d.tints.length]).setDepth(DEPTH);
        if (d.add) im.setBlendMode(Phaser.BlendModes.ADD);
        this.motes.push({ im, d, i: i + this.motes.length * 7 });
      }
    }
  }

  /** `corner`: điểm thế giới ở góc trên trái màn. `zoom`: theo px CSS. `w`, `h`: cỡ màn CSS. */
  update(dt: number, corner: { x: number; y: number }, zoom: number, w: number, h: number, fighting: boolean): void {
    this.t += dt;
    const { t } = this;
    const off = this.fx.reduced;
    this.dark += ((fighting ? 1 : 0.55) * this.edge.getData('max') - this.dark) * (1 - Math.exp(-dt / 500));
    this.edge
      .setPosition(corner.x + w / 2 / zoom, corner.y + h / 2 / zoom)
      .setDisplaySize((w * 1.14) / zoom, (h * 1.14) / zoom)
      .setAlpha(this.dark);
    const shiftX = (corner.x + w / 2 / zoom - this.mid.x) * zoom;
    const shiftY = (corner.y + h / 2 / zoom - this.mid.y) * zoom;
    for (const { im, d, i } of this.motes) {
      im.setVisible(!off);
      if (off) continue;
      const a = spread(i, 0.618034);
      const b = spread(i, 0.754877);
      const c = spread(i, 0.569840);
      const size = d.size[0] + (d.size[1] - d.size[0]) * c;
      // Hạt to ở gần mắt nên bay nhanh hơn hạt nhỏ.
      const pace = (0.72 + 0.56 * c) * (t / 1000);
      const m = size + 20;
      const near = d.near ?? 1;
      const sway = (d.sway ?? 0) * Math.sin(t / (620 + 700 * b) + a * 40);
      const x = wrap(a * (w + 2 * m) + d.vx * pace + sway - shiftX * near, w + 2 * m) - m;
      const y = wrap(b * (h + 2 * m) + d.vy * pace + sway * 0.35 - shiftY * near, h + 2 * m) - m;
      const glow = d.blink ? Math.max(0, Math.sin((t / d.blink) * Math.PI * 2 + a * 60)) ** 1.4 : 1;
      im.setPosition(corner.x + x / zoom, corner.y + y / zoom).setAlpha(d.alpha * glow);
      if (d.shape === 'streak') im.setDisplaySize(size / zoom, 5 / zoom).setRotation(Math.atan2(d.vy, d.vx));
      else {
        const k = size / zoom / Math.max(im.width, 1);
        // Lá và cánh hoa lật qua lật lại khi rơi.
        im.setScale(k, d.spin ? k * (0.35 + 0.65 * Math.abs(Math.sin(t / 430 + c * 30))) : k);
        if (d.spin) im.setRotation(t * 0.001 * d.spin * Math.PI * 2 * (i % 2 ? 1 : -1) + a * 6);
      }
    }
  }

  destroy(): void {
    this.edge.destroy();
    for (const { im } of this.motes) im.destroy();
  }
}
