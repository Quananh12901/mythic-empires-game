/** Kael đầy Long Huyết: nhắc một câu, toả vòng lửa dưới chân tới khi người chơi bấm, và nhận ra cú chạm vào Kael trên sân. */
import type { FightFx } from '../battle/FightFx';
import { toast } from '../ui/Toast';

interface WakeSim {
  canWake(): boolean;
}

interface Spot {
  x: number;
  y: number;
}

const BEAT_MS = 620;

/** Cú chạm (x, y) có trúng thân Kael đứng ở `k` không. Kael hình người cao chừng 118 px. */
export const onKael = (k: Spot, x: number, y: number): boolean => Math.abs(x - k.x) < 46 && y > k.y - 128 && y < k.y + 22;

export class WakeCue {
  private told = false;
  private next = 0;

  update(sim: WakeSim, k: Spot | null | undefined, fx: FightFx, now: number): void {
    if (!k || !sim.canWake()) {
      this.told = false;
      return;
    }
    if (!this.told) toast('Đủ Long Huyết! Chạm vào Kael để hóa rồng');
    this.told = true;
    if (now < this.next) return;
    this.next = now + BEAT_MS;
    fx.groundRing(k.x, k.y + 2, 1.5, 0xff5a2a, 0, 0.95);
  }
}
