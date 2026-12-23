/** Kiểu dữ liệu và bộ chuyển đổi quân của cảnh Đánh làng (AssaultScene và các module trong scenes/assault). */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { DefenseSim, DefenseUnit } from '../../battle/DefenseSim';
import { ArmyAdapter } from '../defense/shared';

export interface AssaultData {
  /** Số thứ tự làng (1..25). */
  village: number;
  /** Máy tự thả quân ngay khi vào trận (nút Tự đánh). */
  auto?: boolean;
}

/** Lính trên sân làng nhắm vào mép công trình trước mặt, không phải tâm nhà. */
export class RaidAdapter extends ArmyAdapter {
  protected override aimFor(sim: DefenseSim, u: DefenseUnit): { x: number; y: number } {
    const m = (sim as AssaultSim).mind(u.id);
    return { x: m.hitX, y: m.hitY };
  }
}
