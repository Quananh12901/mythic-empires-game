/** Không khí của Lãnh Địa Mặt Trăng trong 15 giây: vài tia trăng, mặt trống đồng quay chậm, lá đa rơi. Dùng lại hình, không tạo mới mỗi khung. */
import type Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { rand } from '../../vfx/kit';
import { texRay } from './art';
import { drumDisc, leaves } from './grow';

interface Ambient { night: Phaser.GameObjects.Rectangle; rays: Phaser.GameObjects.Image[]; drum: ReturnType<typeof drumDisc>; at: { x: number; y: number }; t: number; leaf: number }
const live = new WeakMap<Phaser.Scene, Ambient>();
const centers = new WeakMap<Phaser.Scene, { x: number; y: number; r: number }>();

/** Ghi chỗ vừa mở lãnh địa để đặt mặt trống. */
export const markDomain = (scene: Phaser.Scene, x: number, y: number, r: number): void => void centers.set(scene, { x, y, r });

export interface AmbientOpts { /** Chỗ đặt mặt trống khi không theo tướng. */ center?: { x: number; y: number; r: number }; squash: number; /** Lớp đêm phủ sân. */ night: number; drum: number; depth: number }

export function moonAmbient(scene: Phaser.Scene, fx: FightFx, alpha: number, dt: number, o: AmbientOpts): void {
  let a = live.get(scene);
  // Cảnh khởi động lại thì hình cũ đã bị huỷ, phải dựng lại.
  if (a && !a.night.scene) a = undefined;
  if (alpha <= 0.005) {
    if (a?.night.visible) for (const g of [a.night, a.drum.root, ...a.rays]) g.setVisible(false);
    return;
  }
  if (!a) {
    const rays = [0, 1, 2].map(() => scene.add.image(0, 0, texRay(scene)).setOrigin(0.5, 0).setTint(0xcfeef5).setDepth(fx.depthTop - 320));
    a = { night: scene.add.rectangle(0, 0, 10, 10, 0x1f4f96), rays, drum: drumDisc(scene, o.squash), at: { x: 0, y: 0 }, t: 0, leaf: 0 };
    live.set(scene, a);
  }
  a.t += dt;
  const v = scene.cameras.main.worldView, c = o.center ?? centers.get(scene) ?? { x: v.centerX, y: v.centerY, r: 260 };
  a.night.setVisible(o.night > 0).setPosition(v.centerX, v.centerY).setSize(v.width * 1.1, v.height * 1.1).setOrigin(0.5).setDepth(o.depth).setAlpha(o.night * alpha);
  a.drum.root.setVisible(true).setPosition(c.x, c.y).setDepth(o.depth + 0.05);
  a.drum.set(c.r, 1, 1, a.t * 0.00012, o.drum * alpha * (0.88 + 0.12 * Math.sin(a.t / 900)));
  a.rays.forEach((r, i) => {
    r.setVisible(!fx.reduced).setPosition(v.x + v.width * (0.2 + i * 0.31), v.y - v.height * 0.12).setRotation(0.2 + i * 0.03);
    r.setScale((v.width * (0.13 + i * 0.03)) / 96, (v.height * 1.1) / 512).setAlpha(alpha * (0.1 + 0.05 * Math.sin(a.t / (1300 + i * 330) + i * 2)));
  });
  if (fx.reduced || alpha < 0.25) return;
  a.leaf += dt;
  if (a.leaf >= 230) {
    a.leaf = 0;
    leaves(fx, v.x + Math.random() * v.width, v.y + v.height * rand(-0.02, 0.35), 1, {
      wind: v.width * rand(-0.12, -0.03), fall: v.height * rand(0.4, 0.62), life: 3600, size: v.height * 0.036, spread: 0, tall: 0, alpha: 0.95, depth: fx.depthTop - 300,
    });
  }
}
