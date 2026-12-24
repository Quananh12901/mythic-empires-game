/** Kiểu dữ liệu, bộ chuyển đổi quân và vài phép hỏi chỗ đứng dùng chung của cảnh Đánh làng (AssaultScene và các module trong scenes/assault). */
import type Phaser from 'phaser';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { DefenseSim, DefenseUnit } from '../../battle/DefenseSim';
import type { RaidGoal } from '../../config/assault';
import { ArmyAdapter } from '../defense/shared';

/** `auto`: máy tự lo từ đầu (nút Tự đánh): tự thả quân khi đi đánh, tự bắt đầu khi giữ làng. */
export type AssaultData = RaidGoal & { auto?: boolean };

/** Lính trên sân làng nhắm vào mép công trình trước mặt, không phải tâm nhà. */
export class RaidAdapter extends ArmyAdapter {
  protected override aimFor(sim: DefenseSim, u: DefenseUnit): { x: number; y: number } {
    const m = (sim as AssaultSim).mind(u.id);
    return { x: m.hitX, y: m.hitY };
  }
}

/** Chỗ này đang ở trong khung nhìn, chừa thêm `pad` px quanh mép. Ngoài khung thì khỏi phát tiếng, khỏi rung. */
export function seen(scene: Phaser.Scene, x: number, y: number, pad = 120): boolean {
  const v = scene.cameras.main.worldView;
  return x > v.x - pad && x < v.right + pad && y > v.y - pad && y < v.bottom + pad + 80;
}

/** Hướng của một điểm so với giữa làng, nói theo màn hình người chơi đang nhìn. */
export function sideOf(sim: AssaultSim, x: number, y: number): string {
  const { midX, midY } = sim;
  const dx = x - midX;
  const dy = (y - midY) * 1.7;
  const flat = Math.abs(dy) < Math.abs(dx) * 0.42;
  const tall = Math.abs(dx) < Math.abs(dy) * 0.42;
  const v = dy < 0 ? 'trên' : 'dưới';
  const h = dx < 0 ? 'trái' : 'phải';
  return flat ? `bên ${h}` : tall ? `phía ${v}` : `góc ${v} bên ${h}`;
}
