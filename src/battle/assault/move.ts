/** Đi lại trên sân đánh làng: bước theo ô, trượt dọc vật cản, và tìm đường tới công trình hay kẻ địch. */
import { MAP_TILES } from '../../config/constants';
import type { AssaultSim } from './AssaultSim';
import { EDGE, rectDist, STEP_X, toField, toTile, type Pt, type Rect } from './grid';
import type { Mind } from './types';

const LIMIT_LO = -EDGE;
const LIMIT_HI = MAP_TILES + EDGE;
export const clampTile = (v: number): number => Math.max(LIMIT_LO, Math.min(LIMIT_HI, v));

/** Kiểu vật cản: quân bay không vướng gì, quân giữ làng đi qua được tường nhà mình. */
export type Walk = 'fly' | 'guard' | 'foot';

function free(sim: AssaultSim, walk: Walk, gx: number, gy: number): boolean {
  if (walk === 'fly') return true;
  return walk === 'guard' ? !sim.grid.solidAt(gx, gy) : sim.grid.openAt(gx, gy);
}

/** Dời một điểm về phía `to` tối đa `dist` ô. Vướng thì trượt theo một trục. */
export function stepTile(sim: AssaultSim, at: Pt, to: Pt, dist: number, walk: Walk): Pt {
  const dx = to.x - at.x;
  const dy = to.y - at.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return at;
  const r = Math.min(1, dist / d);
  const nx = clampTile(at.x + dx * r);
  const ny = clampTile(at.y + dy * r);
  // Đang kẹt trong vật cản (vừa lướt vào, vừa bị đẩy) thì cho bước ra.
  if (free(sim, walk, nx, ny) || !free(sim, walk, at.x, at.y)) return { x: nx, y: ny };
  if (free(sim, walk, nx, at.y)) return { x: nx, y: at.y };
  if (free(sim, walk, at.x, ny)) return { x: at.x, y: ny };
  return at;
}

export interface Body {
  x: number;
  y: number;
  facing: 1 | -1;
  moving: boolean;
}

/** Đi `dist` ô về phía `to`, đổi hướng nhìn theo hướng đi trên màn hình. Trả về còn cách bao xa. */
export function walkTo(sim: AssaultSim, u: Body, at: Pt, to: Pt, dist: number, walk: Walk): number {
  const p = stepTile(sim, at, to, dist, walk);
  if (p !== at) {
    const f = toField(p.x, p.y);
    if (Math.abs(f.x - u.x) > 0.12) u.facing = f.x > u.x ? 1 : -1;
    u.x = f.x;
    u.y = f.y;
    u.moving = true;
  }
  return Math.hypot(to.x - p.x, to.y - p.y);
}

/** Kéo người đang đứng trong nhà hoặc tường ra chỗ trống gần nhất (sau khi lướt, bị đẩy, vừa được gọi ra). */
export function unstick(sim: AssaultSim, u: { x: number; y: number }, throughWalls = false): void {
  const at = toTile(u.x, u.y);
  const gx = clampTile(at.x);
  const gy = clampTile(at.y);
  const ok = throughWalls ? !sim.grid.solidAt(gx, gy) : sim.grid.openAt(gx, gy);
  if (ok && gx === at.x && gy === at.y) return;
  const p = ok ? { x: gx, y: gy } : sim.grid.nearestOpen(gx, gy);
  const f = toField(p.x, p.y);
  u.x = f.x;
  u.y = f.y;
}

export const newMind = (): Mind => ({ thinkAt: 0, aim: -1, way: null, wall: -1, home: null, foe: null, hitX: 0, hitY: 0 });

/** Người đi bộ tìm đường tới công trình số `index`, ghi điểm đi tới và đoạn tường chắn vào `m`. */
export function routeToBuilding(sim: AssaultSim, m: Mind, at: Pt, index: number, reach: number, urgent = false): boolean {
  const b = sim.buildings[index];
  const f = sim.path((fresh) => sim.grid.field(b.unit.id, b.rect, reach, sim.time, fresh), urgent);
  if (!f) return false;
  const p = sim.grid.follow(f, at.x, at.y);
  m.way = p.way;
  m.wall = p.wall;
  return true;
}

/** Đường tới một kẻ địch đang di chuyển hoặc một điểm vừa được chạm: thấy thẳng thì đi thẳng. */
export function routeToFoe(sim: AssaultSim, m: Mind, at: Pt, foe: { id: number; x: number; y: number }, reach: number, urgent = false): boolean {
  const p = toTile(foe.x, foe.y);
  m.wall = -1;
  if (sim.grid.clear(at.x, at.y, p.x, p.y)) {
    m.way = p;
    return true;
  }
  const f = sim.path((fresh) => sim.grid.chase(foe.id, p.x, p.y, reach, sim.time, fresh), urgent);
  if (!f) return false;
  const w = sim.grid.follow(f, at.x, at.y);
  m.way = w.way;
  m.wall = w.wall;
  return true;
}

/** Đổi tầm đánh của tướng (px, bề dọc nhân 1,4) sang số ô để tìm chỗ đứng, làm tròn nửa ô cho dễ dùng chung đường. */
export const heroReach = (rangePx: number): number => Math.max(0.5, Math.min(4, Math.round((rangePx / STEP_X / Math.SQRT2) * 0.8 * 2) / 2));

/** Đoạn thẳng a–b có cắt qua lòng công trình `r` không. */
function crosses(r: Rect, a: Pt, b: Pt): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const k of ['x', 'y'] as const) {
    const lo = r[k] + 0.5;
    const hi = r[k] + r.size - 0.5;
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-6) {
      if (a[k] <= lo || a[k] >= hi) return false;
      continue;
    }
    const p = (lo - a[k]) / d;
    const q = (hi - a[k]) / d;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
  }
  return t1 - t0 > 1e-6;
}

/** Quân giữ làng đi xuyên tường nhà mình nhưng phải vòng qua công trình: đi thẳng, vướng nhà nào thì vòng theo góc nhà đó. */
export function guardWay(sim: AssaultSim, at: Pt, goal: Pt): Pt {
  const p = sim.grid.firstSolid(at.x, at.y, goal.x, goal.y);
  if (!p) return goal;
  const r = sim.buildings.find((o) => !o.gone && rectDist(o.rect, p.x, p.y) === 0)?.rect;
  if (!r) return goal;
  const lo = 0.25;
  const hi = r.size - 0.25;
  const corners = [
    { x: r.x + lo, y: r.y + lo },
    { x: r.x + hi, y: r.y + lo },
    { x: r.x + hi, y: r.y + hi },
    { x: r.x + lo, y: r.y + hi },
  ];
  // Quãng còn lại từ mỗi góc tới đích, tính cả đoạn men theo cạnh nhà.
  const rest = corners.map((c) => (crosses(r, c, goal) ? Infinity : Math.hypot(goal.x - c.x, goal.y - c.y)));
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) rest[i] = Math.min(rest[i], (hi - lo) + Math.min(rest[(i + 1) % 4], rest[(i + 3) % 4]));
  let best = goal;
  let bd = Infinity;
  corners.forEach((c, i) => {
    const near = Math.hypot(c.x - at.x, c.y - at.y);
    if (near < 0.2 || crosses(r, at, c) || near + rest[i] >= bd) return;
    bd = near + rest[i];
    best = c;
  });
  return best;
}

/** Sau khi một người đi theo lối tính của các chế độ khác: kéo về đường đi được, trượt dọc tường thay vì xuyên qua. */
export function slide(sim: AssaultSim, u: { x: number; y: number }, from: { x: number; y: number }, walk: Walk = sim.walk): void {
  const b = toTile(u.x, u.y);
  if (free(sim, walk, b.x, b.y) && clampTile(b.x) === b.x && clampTile(b.y) === b.y) return;
  const a = toTile(from.x, from.y);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  // Lướt xa hay vừa được gọi ra thì đặt xuống chỗ trống gần nhất.
  if (d < 0.5 && free(sim, walk, a.x, a.y)) {
    const p = stepTile(sim, a, b, d, walk);
    const f = toField(p.x, p.y);
    u.x = f.x;
    u.y = f.y;
    return;
  }
  unstick(sim, u, walk === 'guard');
}
