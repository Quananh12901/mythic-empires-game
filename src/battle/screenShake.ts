import Phaser from 'phaser';
import { fightSettings } from './fightSettings';

/** Rung màn hình nhẹ theo px CSS: đòn thường 2px, kỹ năng 3px, tuyệt kỹ 4px. */
export const SHAKE_PX = { light: 2, medium: 3, heavy: 4 } as const;

/**
 * Rung camera một biên độ cố định tính bằng px CSS, không phụ thuộc cỡ màn hình hay mức zoom.
 * Phaser rung theo tỉ lệ intensity × bề rộng camera × zoom (px canvas), nên đổi ngược lại ở đây.
 */
export function shakeScreen(scene: Phaser.Scene, px: number, ms = 130): void {
  if (!fightSettings().shake || px <= 0) return;
  const cam = scene.cameras.main;
  const dpr = (scene.registry.get('dpr') as number | undefined) ?? 1;
  const z = cam.zoom || 1;
  const ix = (px * dpr) / (cam.width * z);
  const iy = (px * dpr) / (cam.height * z);
  cam.shake(Phaser.Math.Clamp(ms, 120, 150), new Phaser.Math.Vector2(ix, iy), true);
}

/** Đổi lệnh rung kiểu cũ (intensity Phaser) sang biên độ 2 đến 4px. */
export function legacyShakePx(intensity: number): number {
  return Phaser.Math.Clamp(Math.round(intensity * 300), SHAKE_PX.light, SHAKE_PX.heavy);
}
