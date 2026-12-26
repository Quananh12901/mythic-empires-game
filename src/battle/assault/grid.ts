/**
 * Lưới đường đi của trận Đánh làng: mỗi ô làng chia thành 2×2 ô con, kèm một dải quanh rìa để thả quân.
 * Công trình chặn đường (chừa nửa ô mỗi cạnh nên luôn có lối giữa hai nhà), tường chặn đường tới khi bị phá.
 * Đường tới một công trình tính một lần cho mọi lính cùng tầm đánh, tính lại khi có tường hay nhà sập.
 */
import { GRID_ORIGIN_X, GRID_ORIGIN_Y, MAP_TILES, TILE_HALF_H, TILE_HALF_W } from '../../config/constants';

/** Sân trận to gấp chừng này ảnh bản đồ làng, để tướng và hiệu ứng giữ nguyên cỡ như các chế độ khác. */
export const RAID_SCALE = 3;
/** Một ô làng tính theo trục nghiêng trên sân trận. */
export const STEP_X = TILE_HALF_W * RAID_SCALE;
export const STEP_Y = TILE_HALF_H * RAID_SCALE;

export interface Pt {
  x: number;
  y: number;
}

/** Đổi toạ độ ô làng (số thực) sang toạ độ sân trận. */
export function toField(gx: number, gy: number): Pt {
  return { x: GRID_ORIGIN_X * RAID_SCALE + (gx - gy) * STEP_X, y: GRID_ORIGIN_Y * RAID_SCALE + (gx + gy - MAP_TILES) * STEP_Y };
}

export function toTile(x: number, y: number): Pt {
  const a = (x - GRID_ORIGIN_X * RAID_SCALE) / STEP_X;
  const b = (y - GRID_ORIGIN_Y * RAID_SCALE) / STEP_Y + MAP_TILES;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Khoảng cách theo ô giữa hai điểm trên sân trận. */
export function tilesBetween(ax: number, ay: number, bx: number, by: number): number {
  const u = (bx - ax) / STEP_X;
  const v = (by - ay) / STEP_Y;
  return Math.sqrt((u * u + v * v) / 2);
}

/** Vùng chiếm chỗ của một công trình, tính bằng ô. */
export interface Rect {
  x: number;
  y: number;
  size: number;
}

/** Khoảng cách (ô) từ điểm (gx, gy) tới mép vùng chiếm chỗ, 0 nếu đứng trong. */
export function rectDist(r: Rect, gx: number, gy: number): number {
  const dx = Math.max(r.x - gx, 0, gx - r.x - r.size);
  const dy = Math.max(r.y - gy, 0, gy - r.y - r.size);
  return Math.hypot(dx, dy);
}

/** Dải đất quanh bản đồ làng, nơi thả quân. */
export const PAD = 3;
/** Quân không ra quá chừng này ô ngoài mép bản đồ. */
export const EDGE = 2;
const SUB = 2;
export const SIDE = (MAP_TILES + PAD * 2) * SUB;
const CELLS = SIDE * SIDE;
/** Phá một đoạn tường tính bằng đi vòng chừng này ô; đường vòng ngắn hơn thì quân đi vòng. Tường dày hai ô con nên mỗi ô con cộng đúng số này. */
const WALL_DETOUR = 9;
const DIAG = Math.SQRT2;

const NEIGHBOURS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, DIAG],
  [1, -1, DIAG],
  [-1, 1, DIAG],
  [-1, -1, DIAG],
] as const;
/** Mỗi hướng cộng thêm bao nhiêu vào số thứ tự ô, và dài bao nhiêu ô con. */
const HOP = NEIGHBOURS.map(([dx, dy]) => dy * SIDE + dx);
const LENGTH = NEIGHBOURS.map((n) => n[2]);

/** Bước kế tiếp từ mỗi ô con về phía mục tiêu; -1 là đã tới nơi hoặc không có đường. */
export interface FlowField {
  next: Int16Array;
  version: number;
  /** Mốc thời gian trận lúc tính. */
  at: number;
}

/** Đường cũ vẫn dùng được, nên sau khi có thứ sập thì chờ chừng này mới tính lại cùng một đường. */
const REFRESH_MS = 450;
/** Nhìn trước chừng này ô con để đi thẳng một mạch thay vì bám từng ô. */
const AHEAD = 16;

// Hàng đợi của `solve`, dùng lại qua mọi lần tính. Ô có quãng đường từ b tới b+1 nằm trong ngăn b.
// Bước ngắn nhất dài 1 nên ô vừa lấy ra không bao giờ đẩy ô mới vào ngăn đang mở: khỏi phải sắp thứ tự từng ô.
// Bước dài nhất là phá tường (10), nên 16 ngăn quay vòng là đủ.
const RING = 15;
const cost = new Float32Array(CELLS);
const settled = new Uint8Array(CELLS);
const head = new Int32Array(RING + 1);
const cellOf = new Int32Array(CELLS * 9);
const after = new Int32Array(CELLS * 9);

export class RaidGrid {
  private readonly solid = new Uint8Array(CELLS);
  private readonly walls = new Int16Array(CELLS).fill(-1);
  /** Từ mỗi ô con bước được sang những ô nào: bit thứ d là hướng thứ d. Có sẵn thì `solve` khỏi xét lại vật cản. */
  private readonly moves = new Uint8Array(CELLS);
  private readonly fields = new Map<string, FlowField>();
  private readonly chased = new Map<number, number>();
  /** Tăng mỗi khi có thứ sập, đường cũ vẫn đi được nhưng có thể chưa phải đường ngắn nhất. */
  version = 0;
  /** Số lần tính đường, để kiểm thử không tính thừa. */
  solved = 0;

  constructor() {
    this.rewire(0, 0, SIDE - 1, SIDE - 1);
  }

  static cell(gx: number, gy: number): number {
    const cx = Math.floor((gx + PAD) * SUB);
    const cy = Math.floor((gy + PAD) * SUB);
    return cx < 0 || cy < 0 || cx >= SIDE || cy >= SIDE ? -1 : cy * SIDE + cx;
  }

  static centre(cell: number): Pt {
    const cx = cell % SIDE;
    return { x: (cx + 0.5) / SUB - PAD, y: ((cell - cx) / SIDE + 0.5) / SUB - PAD };
  }

  /** Dựng hoặc dỡ phần chặn đường của một công trình. */
  setBuilding(r: Rect, on: boolean): void {
    const x0 = (r.x + PAD) * SUB + 1;
    const y0 = (r.y + PAD) * SUB + 1;
    const n = r.size * SUB - 2;
    for (let j = 0; j < n; j++) this.solid.fill(on ? 1 : 0, (y0 + j) * SIDE + x0, (y0 + j) * SIDE + x0 + n);
    this.rewire(x0 - 1, y0 - 1, x0 + n, y0 + n);
    this.version++;
  }

  /** Đặt đoạn tường số `index` ở ô (x, y); -1 là dỡ tường. */
  setWall(x: number, y: number, index: number): void {
    const x0 = (x + PAD) * SUB;
    const y0 = (y + PAD) * SUB;
    for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) this.walls[(y0 + j) * SIDE + x0 + i] = index;
    this.rewire(x0 - 1, y0 - 1, x0 + SUB, y0 + SUB);
    this.version++;
  }

  /** Tính lại các hướng đi của mọi ô con trong khung vừa đổi, gồm cả viền một ô quanh nó. */
  private rewire(x0: number, y0: number, x1: number, y1: number): void {
    for (let cy = Math.max(0, y0); cy <= Math.min(SIDE - 1, y1); cy++) {
      for (let cx = Math.max(0, x0); cx <= Math.min(SIDE - 1, x1); cx++) {
        const isWall = this.walls[cy * SIDE + cx] >= 0;
        let mask = 0;
        NEIGHBOURS.forEach(([dx, dy], d) => {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= SIDE || ny >= SIDE) return;
          const n = ny * SIDE + nx;
          if (this.solid[n]) return;
          // Không lách chéo qua góc nhà, và chỉ phá tường theo hướng vuông góc.
          if (dx && dy && (isWall || this.walls[n] >= 0 || !this.open(cy * SIDE + nx) || !this.open(ny * SIDE + cx))) return;
          mask |= 1 << d;
        });
        this.moves[cy * SIDE + cx] = mask;
      }
    }
  }

  wallAt(cell: number): number {
    return cell < 0 ? -1 : this.walls[cell];
  }

  open(cell: number): boolean {
    return cell >= 0 && !this.solid[cell] && this.walls[cell] < 0;
  }

  openAt(gx: number, gy: number): boolean {
    return this.open(RaidGrid.cell(gx, gy));
  }

  /** Trong lòng công trình (không kể tường), nơi quân giữ làng cũng không đi xuyên qua. */
  solidAt(gx: number, gy: number): boolean {
    const c = RaidGrid.cell(gx, gy);
    return c < 0 || !!this.solid[c];
  }

  /** Đi thẳng từ a tới b có vướng gì không. */
  clear(ax: number, ay: number, bx: number, by: number): boolean {
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(d / 0.22));
    for (let i = 1; i <= n; i++) if (!this.openAt(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
    return true;
  }

  /** Điểm đầu tiên nằm trong lòng một công trình trên đường thẳng từ a tới b (không kể tường), null nếu thông. */
  firstSolid(ax: number, ay: number, bx: number, by: number): Pt | null {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.22));
    for (let i = 1; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n;
      const y = ay + ((by - ay) * i) / n;
      const c = RaidGrid.cell(x, y);
      if (c >= 0 && this.solid[c]) return { x, y };
    }
    return null;
  }

  /** Chỗ trống gần (gx, gy) nhất, tìm lan dần ra. */
  nearestOpen(gx: number, gy: number): Pt {
    if (this.openAt(gx, gy)) return { x: gx, y: gy };
    let best: Pt | null = null;
    let bd = Infinity;
    for (let r = 1; r <= 14 && !best; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const c = RaidGrid.cell(gx + i / SUB, gy + j / SUB);
          if (!this.open(c)) continue;
          const p = RaidGrid.centre(c);
          const d = Math.hypot(p.x - gx, p.y - gy);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
      }
    }
    return best ?? { x: gx, y: gy };
  }

  /**
   * Đường tới công trình `id` cho quân đánh ở tầm `reach` ô. `fresh` cho phép tính ngay lúc này;
   * không thì trả đường cũ (hoặc null khi chưa từng tính) để mỗi nhịp chỉ tính một đường.
   */
  field(id: number, r: Rect, reach: number, now: number, fresh: boolean): FlowField | null {
    const key = `${id}:${reach}`;
    const old = this.fields.get(key);
    if (old && (old.version === this.version || !fresh || now - old.at < REFRESH_MS)) return old;
    if (!fresh) return null;
    const f = { next: this.solve(r, reach, old?.next), version: this.version, at: now };
    this.fields.set(key, f);
    return f;
  }

  /** Đường tới kẻ địch đang di chuyển: tính lại khi nó đã sang ô khác. */
  chase(id: number, gx: number, gy: number, reach: number, now: number, fresh: boolean): FlowField | null {
    const r = { x: Math.floor(gx), y: Math.floor(gy), size: 1 };
    const spot = r.y * 1000 + r.x;
    if (fresh && this.chased.get(id) !== spot) {
      this.forget(id);
      this.chased.set(id, spot);
    }
    return this.field(id, r, reach, now, fresh);
  }

  /** Điểm xa nhất trên đường mà từ (gx, gy) đi thẳng tới được, kèm đoạn tường chắn ngay sau đó (-1: không có). */
  follow(f: FlowField, gx: number, gy: number): { way: Pt | null; wall: number } {
    let cell = RaidGrid.cell(gx, gy);
    // Vừa lướt vào trong nhà hay tường: bước ra chỗ trống gần nhất đã.
    if (!this.open(cell)) return { way: this.nearestOpen(gx, gy), wall: -1 };
    let way: Pt | null = null;
    for (let i = 0; i < AHEAD; i++) {
      const n = f.next[cell];
      if (n < 0) break;
      if (this.walls[n] >= 0) return { way, wall: this.walls[n] };
      const p = RaidGrid.centre(n);
      if (way && !this.clear(gx, gy, p.x, p.y)) break;
      way = p;
      cell = n;
    }
    return { way, wall: -1 };
  }

  /** Đoạn tường đầu tiên trên đường từ (gx, gy) tới mục tiêu, -1 nếu đi vòng được. */
  firstWall(f: FlowField, gx: number, gy: number): number {
    let cell = RaidGrid.cell(gx, gy);
    for (let i = 0; cell >= 0 && i < 400; i++) {
      if (this.walls[cell] >= 0) return this.walls[cell];
      cell = f.next[cell];
    }
    return -1;
  }

  forget(id: number): void {
    for (const k of this.fields.keys()) if (k.startsWith(`${id}:`)) this.fields.delete(k);
  }

  /**
   * Loang từ các ô đứng đánh được mục tiêu ra khắp sân (17.424 ô con) theo quãng đường tăng dần.
   * Đây là phần nặng nhất của trận trên sân làng và chạy lại mỗi khi có tường hay nhà sập, nên vòng lặp viết liền một mạch.
   */
  private solve(r: Rect, reach: number, reuse?: Int16Array): Int16Array {
    this.solved++;
    const { walls, moves } = this;
    const next = reuse ?? new Int16Array(CELLS);
    next.fill(-1);
    cost.fill(Infinity);
    settled.fill(0);
    head.fill(-1);
    let used = 0;
    const seed = (limit: number): boolean => {
      const lo = (v: number) => Math.max(0, Math.floor((v - limit + PAD) * SUB));
      const hi = (v: number) => Math.min(SIDE - 1, Math.floor((v + r.size + limit + PAD) * SUB));
      for (let cy = lo(r.y); cy <= hi(r.y); cy++) {
        for (let cx = lo(r.x); cx <= hi(r.x); cx++) {
          const c = cy * SIDE + cx;
          if (this.solid[c] || walls[c] >= 0) continue;
          const p = RaidGrid.centre(c);
          if (rectDist(r, p.x, p.y) > limit) continue;
          cost[c] = 0;
          cellOf[used] = c;
          after[used] = head[0];
          head[0] = used++;
        }
      }
      return used > 0;
    };
    // Đứng sát hơn tầm đánh một chút để tới nơi là đánh được ngay.
    if (!seed(Math.max(0.3, reach - 0.25))) seed(reach + 1.5);
    for (let bucket = 0, left = used; left > 0; bucket++) {
      let e = head[bucket & RING];
      head[bucket & RING] = -1;
      for (; e >= 0; e = after[e]) {
        left--;
        const c = cellOf[e];
        if (settled[c]) continue;
        settled[c] = 1;
        const from = cost[c] + (walls[c] >= 0 ? WALL_DETOUR : 0);
        for (let ways = moves[c], d = 0; ways; ways >>= 1, d++) {
          if (!(ways & 1)) continue;
          const n = c + HOP[d];
          const k = from + LENGTH[d];
          if (k >= cost[n]) continue;
          cost[n] = k;
          next[n] = c;
          const b = k & RING;
          cellOf[used] = n;
          after[used] = head[b];
          head[b] = used++;
          left++;
        }
      }
    }
    return next;
  }
}
