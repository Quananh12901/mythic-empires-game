import Phaser from 'phaser';
import { arcSteps, arcSweep } from '../systems/arcSteps';

/**
 * Giảm số điểm của cung tròn trong Graphics.
 * Phaser chia mọi cung thành 100 đoạn và chia lại ở từng khung hình, nên một khung bo góc tốn 400 điểm.
 * Hai chục thanh máu từng chiếm hai phần ba thời gian vẽ một khung hình của trận Công thành.
 * Gọi một lần trước khi tạo game. Áp dụng cho fillRoundedRect, strokeRoundedRect, fillCircle, strokeCircle và arc.
 */
export function useLightArcs(): void {
  const proto = Phaser.GameObjects.Graphics.prototype;
  const original = proto.arc;
  proto.arc = function (this: Phaser.GameObjects.Graphics, x, y, radius, startAngle, endAngle, anticlockwise = false, overshoot = 0) {
    if (overshoot) return original.call(this, x, y, radius, startAngle, endAngle, anticlockwise, overshoot);
    const sweep = arcSweep(startAngle, endAngle, anticlockwise);
    const steps = arcSteps(Math.abs(radius), sweep);
    for (let i = 0; i <= steps; i++) {
      const a = startAngle + (sweep * i) / steps;
      this.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    }
    return this;
  };
}
