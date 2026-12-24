/**
 * Sửa làng: xếp lại mọi công trình trên một bản nháp. Làng thật chỉ đổi khi người chơi bấm Lưu
 * (`BuildingManager.applyLayout`). Không phụ thuộc Phaser hay giao diện.
 */
import { BUILDINGS } from '../config/buildings';
import { MAP_TILES } from '../config/constants';
import type { BuildingInstance, BuildingTypeId, GridPoint, LayoutSave } from '../core/types';
import { inBounds } from './iso';

/** Số mẫu bố cục lưu được. */
export const LAYOUT_SLOTS = 3;
/** Số bước hoàn tác giữ lại. */
const UNDO_MAX = 60;
/** Bản lưu dài hơn thế này là bản hỏng (Nhà chính cấp 25 cho chừng 370 công trình). */
const MAX_PIECES = 600;

export type Spots = ReadonlyMap<string, GridPoint | null>;

/** Một ô trong khay: các công trình cùng loại, cùng cấp. */
export interface TrayGroup {
  key: string;
  type: BuildingTypeId;
  level: number;
  ids: string[];
}

interface Piece {
  type: BuildingTypeId;
  level: number;
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export class LayoutEditor {
  private pieces = new Map<string, Piece>();
  /** Chỗ đứng của từng công trình trong bản nháp. null: đang nằm trong khay. */
  private spots = new Map<string, GridPoint | null>();
  private start = new Map<string, GridPoint>();
  private grid: (string | null)[] = new Array(MAP_TILES * MAP_TILES).fill(null);
  private past: Map<string, GridPoint | null>[] = [];

  constructor(buildings: readonly BuildingInstance[]) {
    for (const b of buildings) {
      this.pieces.set(b.id, { type: b.type, level: b.level });
      this.start.set(b.id, { x: b.x, y: b.y });
      this.spots.set(b.id, null);
      // Bản lưu rất cũ có thể có hai nhà chồng nhau: nhà sau vào khay để người chơi đặt lại.
      if (this.canPut(b.id, b.x, b.y)) this.set(b.id, { x: b.x, y: b.y });
    }
  }

  // ---------- Truy vấn ----------

  ids(): string[] {
    return [...this.pieces.keys()];
  }

  type(id: string): BuildingTypeId | undefined {
    return this.pieces.get(id)?.type;
  }

  level(id: string): number {
    return this.pieces.get(id)?.level ?? 0;
  }

  size(id: string): number {
    const t = this.type(id);
    return t ? BUILDINGS[t].size : 1;
  }

  spot(id: string): GridPoint | null {
    return this.spots.get(id) ?? null;
  }

  get positions(): Spots {
    return this.spots;
  }

  ownerAt(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= MAP_TILES || y >= MAP_TILES) return null;
    return this.grid[y * MAP_TILES + x];
  }

  isWallAt(x: number, y: number): boolean {
    const id = this.ownerAt(x, y);
    return !!id && this.type(id) === 'wall';
  }

  /** Số công trình còn trong khay. Còn thì chưa lưu và chưa đánh thử được. */
  get stored(): number {
    let n = 0;
    for (const p of this.spots.values()) if (!p) n++;
    return n;
  }

  /** Bản nháp có khác làng thật không. */
  get dirty(): boolean {
    for (const [id, a] of this.start) {
      const b = this.spots.get(id);
      if (!b || a.x !== b.x || a.y !== b.y) return true;
    }
    return false;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  /** Khay: gom theo loại và cấp, nhà to trước, tường cuối. */
  tray(): TrayGroup[] {
    const groups = new Map<string, TrayGroup>();
    for (const [id, p] of this.spots) {
      if (p) continue;
      const { type, level } = this.pieces.get(id)!;
      const key = `${type}:${level}`;
      const g = groups.get(key);
      if (g) g.ids.push(id);
      else groups.set(key, { key, type, level, ids: [id] });
    }
    return [...groups.values()].sort((a, b) => BUILDINGS[b.type].size - BUILDINGS[a.type].size || a.type.localeCompare(b.type) || b.level - a.level);
  }

  /** Đoạn tường thẳng đi qua ô này. Ô ở góc thì lấy hướng dài hơn. */
  run(id: string): string[] {
    const p = this.spot(id);
    if (!p || this.type(id) !== 'wall') return [id];
    const along = (dx: number, dy: number): string[] => {
      const out = [id];
      for (const s of [1, -1]) for (let i = 1; this.isWallAt(p.x + dx * i * s, p.y + dy * i * s); i++) out.push(this.ownerAt(p.x + dx * i * s, p.y + dy * i * s)!);
      return out;
    };
    const u = along(1, 0);
    const v = along(0, 1);
    return u.length >= v.length ? u : v;
  }

  /** Mọi ô tường nối liền với ô này. */
  wholeWall(id: string): string[] {
    if (!this.spot(id) || this.type(id) !== 'wall') return [id];
    const seen = new Set([id]);
    for (const cur of seen) {
      const p = this.spot(cur)!;
      for (const [dx, dy] of SIDES) if (this.isWallAt(p.x + dx, p.y + dy)) seen.add(this.ownerAt(p.x + dx, p.y + dy)!);
    }
    return [...seen];
  }

  // ---------- Kiểm tra ----------

  /** Đặt được ở (x, y) không. `ignore`: những công trình đang được nhấc lên cùng lúc. */
  canPut(id: string, x: number, y: number, ignore?: ReadonlySet<string>): boolean {
    const size = this.size(id);
    if (!this.pieces.has(id) || !inBounds(x, y, size)) return false;
    for (let yy = y; yy < y + size; yy++) {
      for (let xx = x; xx < x + size; xx++) {
        const owner = this.grid[yy * MAP_TILES + xx];
        if (owner && owner !== id && !ignore?.has(owner)) return false;
      }
    }
    return true;
  }

  canMove(ids: readonly string[], dx: number, dy: number): boolean {
    const set = new Set(ids);
    return ids.every((id) => {
      const p = this.spot(id);
      return !!p && this.canPut(id, p.x + dx, p.y + dy, set);
    });
  }

  /** Kẹp độ dời để cả nhóm còn nằm trong vùng xây. */
  clampMove(ids: readonly string[], dx: number, dy: number): GridPoint {
    let [x0, y0, x1, y1] = [MAP_TILES, MAP_TILES, 0, 0];
    for (const id of ids) {
      const p = this.spot(id);
      if (!p) continue;
      const s = this.size(id);
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + s);
      y1 = Math.max(y1, p.y + s);
    }
    return { x: Math.max(-x0, Math.min(MAP_TILES - x1, dx)), y: Math.max(-y0, Math.min(MAP_TILES - y1, dy)) };
  }

  // ---------- Thay đổi. Mỗi lần gọi là một bước hoàn tác ----------

  move(ids: readonly string[], dx: number, dy: number): boolean {
    if ((!dx && !dy) || !ids.length || !this.canMove(ids, dx, dy)) return false;
    this.remember();
    this.replace(ids.map((id) => [id, { x: this.spot(id)!.x + dx, y: this.spot(id)!.y + dy }]));
    return true;
  }

  /** Xoay một nhóm tường 90 độ quanh ô `pivot`. Vướng chỗ thì thử dời nhẹ rồi mới chịu thua. */
  rotate(ids: readonly string[], pivot: string): boolean {
    const c = this.spot(pivot);
    if (!c || !ids.length || ids.some((id) => this.type(id) !== 'wall' || !this.spot(id))) return false;
    const set = new Set(ids);
    const turned = ids.map((id) => {
      const p = this.spot(id)!;
      return [id, { x: c.x - (p.y - c.y), y: c.y + (p.x - c.x) }] as const;
    });
    // Dải dài xoay ở sát rìa thì kéo cả dải vào trong vùng xây trước.
    const into = (v: number[]) => Math.max(0, -Math.min(...v)) - Math.max(0, Math.max(...v) - (MAP_TILES - 1));
    const [ox, oy] = [into(turned.map(([, p]) => p.x)), into(turned.map(([, p]) => p.y))];
    const nudges = [0, 1, -1, 2, -2, 3, -3].flatMap((dx) => [0, 1, -1, 2, -2, 3, -3].map((dy) => [dx, dy] as const)).sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
    const fit = nudges.find(([dx, dy]) => turned.every(([id, p]) => this.canPut(id, p.x + ox + dx, p.y + oy + dy, set)));
    if (!fit) return false;
    this.remember();
    this.replace(turned.map(([id, p]) => [id, { x: p.x + ox + fit[0], y: p.y + oy + fit[1] }]));
    return true;
  }

  /** Lấy một hay nhiều công trình từ khay ra đặt. Bỏ qua chỗ không đặt được, trả về những cái đã đặt. */
  put(ids: readonly string[], at: readonly GridPoint[]): string[] {
    const placed: string[] = [];
    const before = new Map(this.spots);
    const left = ids.filter((id) => this.pieces.has(id) && !this.spot(id));
    for (const p of at) {
      const id = left[placed.length];
      if (!id) break;
      if (!this.canPut(id, p.x, p.y)) continue;
      this.set(id, { x: p.x, y: p.y });
      placed.push(id);
    }
    if (placed.length) this.remember(before);
    return placed;
  }

  /** Cất vào khay. */
  store(ids: readonly string[]): boolean {
    const on = ids.filter((id) => this.spot(id));
    if (!on.length) return false;
    this.remember();
    for (const id of on) this.set(id, null);
    return true;
  }

  storeAll(): boolean {
    return this.store(this.ids());
  }

  undo(): boolean {
    const last = this.past.pop();
    if (!last) return false;
    this.restore(last);
    return true;
  }

  /** Công trình vừa lên cấp trong lúc đang sửa. */
  setLevel(id: string, level: number): void {
    const p = this.pieces.get(id);
    if (p) p.level = level;
  }

  // ---------- Mẫu ----------

  toSave(now = Date.now()): LayoutSave {
    const pos: LayoutSave['pos'] = {};
    for (const [id, p] of this.spots) if (p) pos[id] = [p.x, p.y];
    return { at: now, pos };
  }

  /** Xếp theo một mẫu. Công trình xây sau khi lưu mẫu thì vào khay. Trả về số còn trong khay. */
  load(save: LayoutSave): number {
    this.remember();
    for (const id of this.ids()) this.set(id, null);
    for (const id of this.ids()) {
      const p = Object.hasOwn(save.pos, id) ? save.pos[id] : null;
      if (p && this.canPut(id, p[0], p[1])) this.set(id, { x: p[0], y: p[1] });
    }
    return this.stored;
  }

  /** Các công trình theo chỗ đứng trong bản nháp, giữ nguyên mọi thứ khác. Cái còn trong khay bị bỏ ra. */
  arrange<T extends { id: string; x: number; y: number }>(buildings: readonly T[]): T[] {
    return buildings.flatMap((b) => {
      const p = this.spot(b.id);
      return p ? [{ ...b, x: p.x, y: p.y }] : [];
    });
  }

  // ---------- Nội bộ ----------

  private remember(state: Map<string, GridPoint | null> = new Map(this.spots)): void {
    this.past.push(state);
    if (this.past.length > UNDO_MAX) this.past.shift();
  }

  private restore(state: Map<string, GridPoint | null>): void {
    for (const id of this.ids()) this.set(id, null);
    for (const [id, p] of state) if (p) this.set(id, p);
  }

  /** Nhấc cả nhóm lên rồi mới đặt xuống, để các ô trong nhóm không cản nhau. */
  private replace(next: readonly (readonly [string, GridPoint])[]): void {
    for (const [id] of next) this.set(id, null);
    for (const [id, p] of next) this.set(id, p);
  }

  private set(id: string, p: GridPoint | null): void {
    const old = this.spot(id);
    if (old) this.fill(id, old, null);
    this.spots.set(id, p);
    if (p) this.fill(id, p, id);
  }

  private fill(id: string, p: GridPoint, owner: string | null): void {
    const size = this.size(id);
    for (let yy = p.y; yy < p.y + size; yy++) for (let xx = p.x; xx < p.x + size; xx++) this.grid[yy * MAP_TILES + xx] = owner;
  }
}

/** Sửa các mẫu đọc từ bản lưu: bỏ mục sai kiểu và toạ độ ngoài bản đồ. Không có mẫu nào thì trả về undefined. */
export function sanitizeLayouts(raw: unknown): (LayoutSave | null)[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const tile = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < MAP_TILES;
  const out = Array.from({ length: LAYOUT_SLOTS }, (_, i): LayoutSave | null => {
    const s = raw[i] as Partial<LayoutSave> | null | undefined;
    if (!s || typeof s !== 'object' || !s.pos || typeof s.pos !== 'object') return null;
    const pos = Object.entries(s.pos as Record<string, unknown>)
      .slice(0, MAX_PIECES)
      .filter((e): e is [string, [number, number]] => e[0].length <= 40 && Array.isArray(e[1]) && e[1].length === 2 && e[1].every(tile));
    if (!pos.length) return null;
    return { at: typeof s.at === 'number' && Number.isFinite(s.at) ? s.at : 0, pos: Object.fromEntries(pos) };
  });
  return out.some(Boolean) ? out : undefined;
}
