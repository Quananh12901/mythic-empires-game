/**
 * Chỗ máy quay nên nhìn khi trận ở trong làng mà người chơi không cầm máy: nơi đang đánh nhau đông nhất. Đã chọn một chỗ thì bám lấy
 * nó, chỗ khác phải đông hơn hẳn mới chuyển sang, để khung hình không nhảy qua nhảy lại. Chỉ đọc trận.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { fielded } from '../../battle/assault/field';
import type { Pt } from '../../battle/assault/grid';
import { landingPoint } from '../../battle/assault/waves';
import type { GuardFoe } from '../../battle/defense/types';
import { isBossId } from '../../config/bosses';

/** Người ở trong chừng này px sân thì thuộc cùng một chỗ. Chiều sâu sân ép dẹt nên tính nặng hơn. */
const NEAR = 780;
const DEEP = 1.6;
const EVERY_MS = 240;
const SWITCH = 1.4;

interface Body extends Pt {
  ours: boolean;
  weight: number;
}

const weigh = (sim: AssaultSim, f: GuardFoe): number => (f === sim.commander ? 5 : !('kind' in f) ? 3 : isBossId(f.beast) ? 6 : f.guard ? 4 : 1);

/** Chưa có địch trên sân: nhìn ra chỗ đợt kế tiếp sắp tràn vào, nếu trận đã báo trước. */
function coming(sim: AssaultSim): Pt | null {
  const next = sim.tide ? (sim.tide.warned ? sim.tide.next.packs[0] : undefined) : sim.waves.warned ? sim.raid.waves?.[sim.waves.landed] : undefined;
  if (!next) return null;
  const p = landingPoint(sim, next.angle);
  return { x: p.x + (sim.midX - p.x) * 0.22, y: p.y + (sim.midY - p.y) * 0.22 };
}

export class HotSpot {
  private at: Pt | null = null;
  private nextAt = 0;

  find(sim: AssaultSim): Pt | null {
    if (sim.time < this.nextAt) return this.at;
    this.nextAt = sim.time + EVERY_MS;
    const all: Body[] = [];
    for (const side of ['ally', 'enemy'] as const) for (const f of fielded(sim, side)) all.push({ x: f.x, y: f.y, ours: side === 'ally', weight: weigh(sim, f) });
    // Giữ làng thì nhìn theo kẻ địch, đi đánh thì nhìn theo quân mình.
    const seeds = all.filter((b) => b.ours !== sim.hold);
    if (!seeds.length) return (this.at = coming(sim) ?? this.middle(all, all[0]) ?? this.at);
    let best = seeds[0];
    let top = -1;
    for (const s of seeds) {
      const n = this.heat(all, s);
      if (n > top) [best, top] = [s, n];
    }
    const stay = this.at && top < this.heat(all, this.at) * SWITCH ? this.at : best;
    return (this.at = this.middle(all, stay) ?? { x: best.x, y: best.y });
  }

  private near(a: Pt, b: Pt): boolean {
    return Math.hypot(a.x - b.x, (a.y - b.y) * DEEP) < NEAR;
  }

  /** Càng đông càng nóng, hai phe giáp mặt nhau thì nóng hơn một phe đi một mình. */
  private heat(all: readonly Body[], at: Pt): number {
    let [us, them] = [0, 0];
    for (const b of all) {
      if (!this.near(b, at)) continue;
      if (b.ours) us += b.weight;
      else them += b.weight;
    }
    return us + them + 2 * Math.min(us, them);
  }

  private middle(all: readonly Body[], at: Pt | undefined): Pt | null {
    const list = at ? all.filter((b) => this.near(b, at)) : [];
    const sum = list.reduce((s, b) => s + b.weight, 0);
    return sum ? { x: list.reduce((s, b) => s + b.x * b.weight, 0) / sum, y: list.reduce((s, b) => s + b.y * b.weight, 0) / sum } : null;
  }
}
