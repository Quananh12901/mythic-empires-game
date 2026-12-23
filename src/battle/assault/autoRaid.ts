/**
 * Máy tự đánh làng: chọn hướng ít tháp nhất, thả lính đỡ đòn trước, mở tường, rồi tới lính đánh, tướng và lính hồi máu.
 * Dùng cho nút Tự đánh, cho đội quân tấn công ở màn Giữ làng, và để cân bằng độ khó trong kiểm thử.
 */
import { troopDef } from '../../config/army';
import { raidTraits } from '../../config/assault';
import { MAP_TILES } from '../../config/constants';
import type { HeroId } from '../../config/heroes';
import type { AssaultSim } from './AssaultSim';
import { toField, type Pt } from './grid';
import { threatAt } from './towers';
import { canDrop } from './village';

interface Drop {
  /** Tính từ lúc bắt đầu thả (ms mô phỏng). */
  at: number;
  kind?: number;
  hero?: HeroId;
  /** Lệch sang hai bên so với hướng tấn công (ô). */
  side: number;
  /** Đạo Tặc thả riêng ở phía có nhiều kho và mỏ. */
  loot?: boolean;
}

const DIRECTIONS = 28;
/** Bề ngang của hàng quân lúc thả (ô, mỗi bên). */
const SPREAD = 5;

/** Chỗ thả được gần làng nhất khi đi từ ngoài vào theo góc `a`. */
function edgeAt(sim: AssaultSim, a: number): Pt | null {
  const c = MAP_TILES / 2;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let last: Pt | null = null;
  for (let r = MAP_TILES * 0.75; r > 3; r -= 0.5) {
    const p = { x: c + dx * r, y: c + dy * r };
    if (canDrop(sim, p)) last = p;
    else if (last) return last;
  }
  return last;
}

export class AutoRaid {
  private readonly queue: Drop[] = [];
  private angle = 0;
  private lootAngle = 0;
  private from = -1;

  constructor(private readonly sim: AssaultSim) {
    this.aim();
    this.line();
  }

  /** Chọn hướng vào: ít sát thương tháp nhất trên đường tới Nhà chính, bớt điểm khi phải đi xa. */
  private aim(): void {
    const { sim } = this;
    const hall = sim.buildings.find((b) => b.role === 'townhall' && !b.gone) ?? sim.buildings.find((b) => !b.gone);
    if (!hall) return;
    let best = Infinity;
    let rich = -Infinity;
    for (let i = 0; i < DIRECTIONS; i++) {
      const a = (i / DIRECTIONS) * Math.PI * 2;
      const p = edgeAt(sim, a);
      if (!p) continue;
      const d = Math.hypot(hall.cx - p.x, hall.cy - p.y);
      let threat = 0;
      for (let s = 0; s < d; s += 1.5) threat += threatAt(sim, p.x + ((hall.cx - p.x) * s) / d, p.y + ((hall.cy - p.y) * s) / d);
      const score = threat * (1 + d * 0.03);
      if (score < best) {
        best = score;
        this.angle = a;
      }
      const near = sim.buildings.reduce((n, b) => n + (b.role === 'resource' && !b.gone && Math.hypot(b.cx - p.x, b.cy - p.y) < 13 ? 1 : 0), 0) - threatAt(sim, p.x, p.y) * 0.002;
      if (near > rich) {
        rich = near;
        this.lootAngle = a;
      }
    }
  }

  /** Xếp thứ tự thả cho mọi quân còn trong tay. */
  private line(): void {
    const { sim } = this;
    const groups: { at: number; gap: number; kinds: number[]; loot?: boolean; tight?: boolean }[] = [
      { at: 0, gap: 130, kinds: [] },
      { at: 1500, gap: 900, kinds: [], tight: true },
      { at: 2300, gap: 90, kinds: [] },
      { at: 3000, gap: 90, kinds: [] },
      { at: 3600, gap: 300, kinds: [] },
      { at: 5200, gap: 250, kinds: [] },
      { at: 9000, gap: 220, kinds: [], loot: true },
    ];
    for (const [k, n] of Object.entries(sim.left)) {
      const kind = Number(k);
      const d = troopDef(kind);
      const t = raidTraits(kind);
      const g = t.blast ? 1 : t.prefer === 'resource' ? 6 : d.flying ? 5 : d.base.heal > 0 && d.base.atk === 0 ? 4 : d.taunt || t.prefer === 'defense' ? 0 : d.melee ? 2 : 3;
      for (let i = 0; i < n; i++) groups[g].kinds.push(kind);
    }
    for (const g of groups) {
      g.kinds.forEach((kind, i) => {
        const n = g.kinds.length;
        const side = n > 1 ? ((i / (n - 1)) * 2 - 1) * (g.tight ? 0.8 : SPREAD) : 0;
        this.queue.push({ at: g.at + i * g.gap, kind, side, loot: g.loot });
      });
    }
    [...sim.waiting].forEach((hero, i) => this.queue.push({ at: 2700 + i * 260, hero, side: ((i % 5) - 2) * 1.3 }));
    this.queue.sort((a, b) => a.at - b.at);
  }

  get done(): boolean {
    return !this.queue.length;
  }

  /** Gọi mỗi khung hình (hoặc mỗi nhịp khi chạy không hình): thả những quân đã tới lượt. */
  tick(): void {
    if (this.sim.ended) return;
    if (this.from < 0) this.from = this.sim.time;
    while (this.queue.length && this.sim.time - this.from >= this.queue[0].at) this.drop(this.queue.shift()!);
  }

  private drop(d: Drop): void {
    const a = d.loot ? this.lootAngle : this.angle;
    const edge = edgeAt(this.sim, a);
    if (!edge) return;
    // Hàng ngang vuông góc với hướng đánh; chỗ nào vướng thì lùi dần ra ngoài.
    for (let back = 0; back <= 8; back += 0.5) {
      const p = { x: edge.x + Math.cos(a) * back - Math.sin(a) * d.side, y: edge.y + Math.sin(a) * back + Math.cos(a) * d.side };
      if (!canDrop(this.sim, p)) continue;
      const f = toField(p.x, p.y);
      if (d.hero ? this.sim.deployHero(d.hero, f.x, f.y) : this.sim.deploy(d.kind!, f.x, f.y)) return;
    }
    const f = toField(edge.x, edge.y);
    if (d.hero) this.sim.deployHero(d.hero, f.x, f.y);
    else this.sim.deploy(d.kind!, f.x, f.y);
  }
}

/** Chạy trọn một trận bằng máy tự đánh, không vẽ gì (kiểm thử và cân bằng). */
export function playOut(sim: AssaultSim): AssaultSim {
  const ai = new AutoRaid(sim);
  ai.tick();
  for (let guard = 0; !sim.ended && guard < 40_000; guard++) {
    sim.tick(10);
    if (!ai.done) ai.tick();
  }
  return sim;
}
