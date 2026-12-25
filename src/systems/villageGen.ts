/**
 * Dựng làng địch cho chế độ Đánh làng: chọn công trình theo cấp làng, vạch tường theo kiểu xếp, rồi đặt từng công
 * trình vào chỗ hợp với nó nhất. Cùng một `VillageSpec` luôn cho cùng một làng, nên người chơi học thuộc được.
 * Kết quả là danh sách công trình thường (loại, ô, cấp), giống bản lưu của người chơi.
 */
import { ASSAULT, buildingRole, type VillageLayout, type VillageSpec } from '../config/assault';
import { BUILDINGS } from '../config/buildings';
import type { CivId } from '../config/civilizations';
import { MAP_GROW, MAP_TILES } from '../config/constants';
import { isTower } from '../config/towers';
import type { BuildingTypeId } from '../core/types';

export interface PlacedBuilding {
  type: BuildingTypeId;
  x: number;
  y: number;
  level: number;
}

/** Một làng để đánh: của máy dựng, hoặc chính làng của người chơi. */
export interface VillagePlan {
  civ: CivId | null;
  name: string;
  level: number;
  buildings: PlacedBuilding[];
}

/** Làng nằm gọn trong vùng này, chừa một dải quanh rìa để thả quân. */
const BAND = 4;
/** Làng máy vẫn to như trước khi lưới rộng ra: đất thêm nằm ngoài dải này. */
const MARGIN = BAND + MAP_GROW;
const MID = MAP_TILES / 2;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ tường

type Tiles = Set<number>;
const key = (x: number, y: number) => y * MAP_TILES + x;

/** Khung tường chữ nhật, tính cả bốn góc. */
function frame(set: Tiles, x0: number, y0: number, x1: number, y1: number): void {
  for (let x = x0; x <= x1; x++) set.add(key(x, y0)).add(key(x, y1));
  for (let y = y0; y <= y1; y++) set.add(key(x0, y)).add(key(x1, y));
}

function line(set: Tiles, x0: number, y0: number, x1: number, y1: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) set.add(key(x, y));
}

/** Vạch tường của một kiểu xếp với nửa bề rộng `h` (tính từ tâm làng tới mặt trong của tường ngoài). */
const LAYOUT: Record<VillageLayout, (h: number, wings: number) => Tiles> = {
  // Một vòng vuông; làng lớn thêm vòng trong ôm Nhà chính. Khe giữa hai vòng đủ chỗ cho tháp ba ô.
  ring: (h) => {
    const s: Tiles = new Set();
    frame(s, MID - h - 1, MID - h - 1, MID + h, MID + h);
    if (h >= 10) frame(s, MID - 7, MID - 7, MID + 6, MID + 6);
    return s;
  },
  // Vòng ngoài chia bốn khoang bằng vách chữ thập, làng lớn thêm lõi quanh Nhà chính.
  cross: (h) => {
    const s: Tiles = new Set();
    frame(s, MID - h - 1, MID - h - 1, MID + h, MID + h);
    const k = h >= 8 ? 4 : 3;
    if (h >= 8) frame(s, MID - k - 1, MID - k - 1, MID + k, MID + k);
    if (h >= 7) {
      line(s, MID, MID - h - 1, MID, MID - k - 1);
      line(s, MID - 1, MID + k, MID - 1, MID + h);
      line(s, MID - h - 1, MID - 1, MID - k - 1, MID - 1);
      line(s, MID + k, MID, MID + h, MID);
    }
    return s;
  },
  // Ba dãy song song, dãy giữa rộng nhất.
  lanes: (h) => {
    const s: Tiles = new Set();
    const w = Math.max(4, Math.round(h * 0.72));
    frame(s, MID - h - 1, MID - w - 1, MID + h, MID + w);
    if (h >= 8) {
      line(s, MID - 5, MID - w - 1, MID - 5, MID + w);
      line(s, MID + 4, MID - w - 1, MID + 4, MID + w);
    }
    return s;
  },
  // Lõi vuông và tới bốn khoang nhỏ áp vào các cạnh.
  petals: (h, wings) => {
    const s: Tiles = new Set();
    const k = Math.min(5, Math.max(3, Math.floor(h * 0.45)));
    frame(s, MID - k - 1, MID - k - 1, MID + k, MID + k);
    if (h - k < 4) return s;
    const e = Math.min(k, 4);
    if (wings > 0) frame(s, MID - e - 1, MID - h - 1, MID + e, MID - k - 1);
    if (wings > 1) frame(s, MID - e - 1, MID + k, MID + e, MID + h);
    if (wings > 2) frame(s, MID - h - 1, MID - e - 1, MID - k - 1, MID + e);
    if (wings > 3) frame(s, MID + k, MID - e - 1, MID + h, MID + e);
    return s;
  },
  // Hai vòng đồng tâm, thêm vách nối ở bốn góc khi đủ tường.
  citadel: (h) => {
    const s: Tiles = new Set();
    frame(s, MID - h - 1, MID - h - 1, MID + h, MID + h);
    if (h >= 8) frame(s, MID - 5, MID - 5, MID + 4, MID + 4);
    if (h >= 11) {
      line(s, MID - h - 1, MID - 5, MID - 5, MID - 5);
      line(s, MID + 4, MID + 4, MID + h, MID + 4);
      line(s, MID + 4, MID - h - 1, MID + 4, MID - 5);
      line(s, MID - 5, MID + 4, MID - 5, MID + h);
    }
    return s;
  },
};

/** Chừa chỗ cho Nhà chính 6×6 và nằm trong dải được phép. */
const H_MIN = 3;
const H_MAX = MID - MARGIN - 4;

/** Chọn cỡ lớn nhất mà tổng số đoạn tường không quá `budget`. */
function drawWalls(layout: VillageLayout, budget: number, want: number): { walls: Tiles; half: number } {
  for (let h = Math.min(H_MAX, want); h >= H_MIN; h--) {
    // Thiếu tường cho đủ bốn khoang nhỏ thì bớt khoang trước khi thu cỡ làng.
    for (let wings = 4; wings >= (layout === 'petals' && h >= 7 ? 1 : 4); wings--) {
      const walls = LAYOUT[layout](h, wings);
      if (walls.size <= budget) return { walls, half: h };
    }
  }
  return { walls: new Set(), half: H_MIN };
}

// ------------------------------------------------------------ danh sách công trình

/** Trần số lượng từng loại, để làng cấp cao không chật kín bản đồ. */
const CAP: Partial<Record<BuildingTypeId, number>> = { house: 5, sawmill: 2, quarry: 2, farm: 2, goldvault: 3, barracks: 3, wall: 210, spiketrap: 12 };

/** Thứ tự đặt: chỗ tốt dành cho tháp quý và kho, nhà dân lấp sau cùng. */
const ORDER: readonly BuildingTypeId[] = [
  'mortar',
  'thundertower',
  'ballista',
  'frosttower',
  'goldvault',
  'cannon',
  'archertower',
  'barracks',
  'forge',
  'herohall',
  'academy',
  'quarry',
  'sawmill',
  'farm',
  'house',
];

/** Muốn đứng cách Nhà chính bao xa, theo phần của nửa bề rộng vòng tường. Dưới 1 là trong tường. */
const WANT: Partial<Record<BuildingTypeId, number>> = {
  mortar: 0.45,
  thundertower: 0.5,
  ballista: 0.6,
  frosttower: 0.55,
  goldvault: 0.6,
  cannon: 0.85,
  archertower: 0.85,
  barracks: 1.35,
  forge: 1.2,
  herohall: 1.25,
  academy: 1.25,
  quarry: 1.4,
  sawmill: 1.4,
  farm: 1.45,
  house: 1.45,
};

function countOf(type: BuildingTypeId, level: number): number {
  return Math.min(CAP[type] ?? 99, BUILDINGS[type].limit(level));
}

/** Khoảng cách kiểu bàn cờ từ tâm làng tới tâm công trình. */
const ringDist = (x: number, y: number, size: number) => Math.max(Math.abs(x + size / 2 - MID), Math.abs(y + size / 2 - MID));

export function buildVillage(spec: VillageSpec): VillagePlan {
  const rand = rng(spec.seed);
  const L = spec.level;
  const out: PlacedBuilding[] = [];
  const wanted = ORDER.map((type) => ({ type, n: countOf(type, L) })).filter((w) => w.n > 0);

  // Vòng tường đủ rộng cho Nhà chính, các tháp và kho đứng bên trong.
  const inside = wanted.filter((w) => (WANT[w.type] ?? 2) < 1).reduce((s, w) => s + w.n * (BUILDINGS[w.type].size + 1) ** 2, 49);
  const want = Math.ceil(Math.sqrt(inside * 1.25) / 2);
  const { walls, half } = drawWalls(spec.layout, countOf('wall', L), want);

  const taken = new Uint8Array(MAP_TILES * MAP_TILES);
  for (const k of walls) taken[k] = 2;
  const free = (x: number, y: number, size: number) => {
    if (x < MARGIN || y < MARGIN || x + size > MAP_TILES - MARGIN || y + size > MAP_TILES - MARGIN) return false;
    for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) if (taken[key(i, j)]) return false;
    return true;
  };
  /** Vùng ngoài tường: loang từ góc bản đồ, tường chặn lại. */
  const outside = new Uint8Array(MAP_TILES * MAP_TILES);
  const queue = [0];
  outside[0] = 1;
  while (queue.length) {
    const k = queue.pop()!;
    const x = k % MAP_TILES;
    const y = (k - x) / MAP_TILES;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_TILES || ny >= MAP_TILES) continue;
      const nk = key(nx, ny);
      if (outside[nk] || taken[nk] === 2) continue;
      outside[nk] = 1;
      queue.push(nk);
    }
  }

  const put = (type: BuildingTypeId, x: number, y: number, level: number) => {
    const size = BUILDINGS[type].size;
    for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) taken[key(i, j)] = 1;
    out.push({ type, x, y, level });
  };

  put('townhall', MID - 3, MID - 3, L);

  // Công trình phụ thấp hơn Nhà chính vài cấp cho có độ chênh như làng thật.
  const levelOf = (type: BuildingTypeId) => Math.max(1, L - (isTower(type) ? Math.floor(rand() * 2) : Math.floor(rand() * 3)));
  const centre = (b: PlacedBuilding) => ({ x: b.x + BUILDINGS[b.type].size / 2, y: b.y + BUILDINGS[b.type].size / 2 });

  /** Chỗ hợp nhất cho một công trình loại `type`: đúng vòng, đúng phía tường, xa đồng loại, không dính sát nhà khác. */
  const best = (type: BuildingTypeId): { x: number; y: number } | null => {
    const size = BUILDINGS[type].size;
    const target = (WANT[type] ?? 1.3) * (half + 1);
    const wantIn = (WANT[type] ?? 2) < 1;
    const mates = out.filter((b) => b.type === type).map(centre);
    const towers = isTower(type) ? out.filter((b) => isTower(b.type)).map(centre) : [];
    let pick: { x: number; y: number } | null = null;
    let score = Infinity;
    for (let y = MARGIN; y + size <= MAP_TILES - MARGIN; y++) {
      for (let x = MARGIN; x + size <= MAP_TILES - MARGIN; x++) {
        if (!free(x, y, size)) continue;
        const out0 = outside[key(x, y)] === 1;
        const cx = x + size / 2;
        const cy = y + size / 2;
        let s = Math.abs(ringDist(x, y, size) - target) * 1.4 + rand() * 1.1;
        if (out0 === wantIn) s += wantIn ? 14 : 5;
        for (const m of mates) s += 26 / (1 + Math.hypot(m.x - cx, m.y - cy));
        for (const t of towers) s += 7 / (1 + Math.hypot(t.x - cx, t.y - cy));
        // Chừa lối đi giữa các công trình.
        let touch = 0;
        for (let i = 0; i < size; i++) {
          for (const [tx, ty] of [[x + i, y - 1], [x + i, y + size], [x - 1, y + i], [x + size, y + i]] as const) if (taken[key(tx, ty)] === 1) touch++;
        }
        s += touch * 1.6;
        if (s < score) {
          score = s;
          pick = { x, y };
        }
      }
    }
    return pick;
  };

  for (const { type, n } of wanted) {
    const size = BUILDINGS[type].size;
    for (let i = 0; i < n; i++) {
      const p = best(type);
      if (!p) break;
      put(type, p.x, p.y, levelOf(type));
      // Đặt cặp đối xứng qua tâm làng khi còn chỗ, cho làng cân đối.
      const mx = MAP_TILES - size - p.x;
      const my = MAP_TILES - size - p.y;
      if (i + 1 < n && free(mx, my, size)) {
        put(type, mx, my, levelOf(type));
        i++;
      }
    }
  }

  // Bẫy: nằm trên lối vào, ngay ngoài tường hoặc giữa các công trình.
  const spots: { x: number; y: number; s: number }[] = [];
  for (let y = MARGIN - 1; y < MAP_TILES - MARGIN + 1; y++) {
    for (let x = MARGIN - 1; x < MAP_TILES - MARGIN + 1; x++) {
      if (taken[key(x, y)]) continue;
      const d = Math.max(Math.abs(x + 0.5 - MID), Math.abs(y + 0.5 - MID)) - (half + 1);
      spots.push({ x, y, s: Math.abs(d - 1.5) + rand() * 5 });
    }
  }
  spots.sort((a, b) => a.s - b.s);
  const traps: { x: number; y: number }[] = [];
  for (const p of spots) {
    if (traps.length >= countOf('spiketrap', L)) break;
    if (traps.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 5)) continue;
    traps.push(p);
    put('spiketrap', p.x, p.y, Math.max(1, L - 1));
  }

  for (const k of walls) out.push({ type: 'wall', x: k % MAP_TILES, y: Math.floor(k / MAP_TILES), level: Math.max(1, L - 1) });

  return { civ: spec.civ, name: spec.name, level: L, buildings: flip(out, spec.seed) };
}

/** Lật làng theo mã sinh để các làng cùng kiểu xếp không giống hệt nhau. */
function flip(list: PlacedBuilding[], seed: number): PlacedBuilding[] {
  const h = Math.imul(seed, 2654435761) >>> 28;
  return list.map((b) => {
    const size = BUILDINGS[b.type].size;
    let { x, y } = b;
    if (h & 1) x = MAP_TILES - size - x;
    if (h & 2) y = MAP_TILES - size - y;
    if (h & 4) [x, y] = [y, x];
    return { ...b, x, y };
  });
}

/** Số công trình tính vào phần trăm phá hủy (không tính tường và bẫy). */
export const countedBuildings = (plan: VillagePlan): PlacedBuilding[] => plan.buildings.filter((b) => !['wall', 'trap'].includes(buildingRole(b.type)));

/** Tóm tắt làng để người chơi trinh sát trước khi xếp quân: mỗi loại có mấy cái. */
export function villageCounts(plan: VillagePlan): Map<BuildingTypeId, number> {
  const out = new Map<BuildingTypeId, number>();
  // Bẫy là thứ giấu kín nên không kể ra.
  for (const b of plan.buildings) if (b.type !== 'spiketrap') out.set(b.type, (out.get(b.type) ?? 0) + 1);
  return out;
}

export const DEPLOY_BAND = BAND - ASSAULT.noDeploy;
