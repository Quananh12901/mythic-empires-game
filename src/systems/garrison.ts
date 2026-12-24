/**
 * Bố trí quân giữ làng: ai đứng ở ô nào. Dùng chung cho làng máy (xếp sẵn theo mã sinh), làng của người chơi
 * (tự xếp, lưu trong bản lưu) và máy chủ Đấu người chơi (đọc từ bản lưu của đối thủ).
 * Toạ độ là ô lưới của làng, chia tới nửa ô.
 */
import { ASSAULT, buildingRole, canGuard, raidTraits, spaceUsed, type RaidArmy } from '../config/assault';
import { ALL_TROOP_IDS, troopDef } from '../config/army';
import { BUILDINGS } from '../config/buildings';
import { MAP_TILES } from '../config/constants';
import { HEROES, type HeroId } from '../config/heroes';
import type { GuardSave } from '../core/types';
import type { PlacedBuilding } from './villageGen';

export interface GuardPost {
  kind: number;
  x: number;
  y: number;
}

export interface HeroPost {
  heroId: HeroId;
  x: number;
  y: number;
}

export interface GuardLayout {
  heroes: HeroPost[];
  troops: GuardPost[];
}

type Spot = { x: number; y: number };

const MID = MAP_TILES / 2;
/** Mỗi toán gác có tối đa chừng này lính. */
const SQUAD = 4;
const half = (v: number) => Math.round(v * 2) / 2;

/** Những ô có công trình hoặc tường. Bẫy nằm dưới đất nên lính vẫn đứng lên được. */
export function blockedTiles(buildings: readonly PlacedBuilding[]): Uint8Array {
  const out = new Uint8Array(MAP_TILES * MAP_TILES);
  for (const b of buildings) {
    if (buildingRole(b.type) === 'trap') continue;
    const { size } = BUILDINGS[b.type];
    for (let y = Math.max(0, b.y); y < Math.min(MAP_TILES, b.y + size); y++) for (let x = Math.max(0, b.x); x < Math.min(MAP_TILES, b.x + size); x++) out[y * MAP_TILES + x] = 1;
  }
  return out;
}

export function isOpen(blocked: Uint8Array, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < MAP_TILES && ty < MAP_TILES && !blocked[ty * MAP_TILES + tx];
}

/** Ô trống gần (x, y) nhất mà chưa có ai đứng trong `gap` ô. */
export function openSpot(blocked: Uint8Array, x: number, y: number, taken: readonly Spot[] = [], gap = 0.8): Spot | null {
  let best: Spot | null = null;
  let bd = Infinity;
  const fits = (px: number, py: number) => isOpen(blocked, px, py) && !taken.some((t) => Math.hypot(t.x - px, t.y - py) < gap);
  // Làm tròn trước rồi mới xét, vì chỗ trống sát tường nhà làm tròn xong có thể rơi vào trong nhà.
  const at = { x: half(x), y: half(y) };
  if (fits(at.x, at.y)) return at;
  for (let j = 0; j < MAP_TILES * 2; j++) {
    for (let i = 0; i < MAP_TILES * 2; i++) {
      const px = i / 2 + 0.5;
      const py = j / 2 + 0.5;
      const d = Math.hypot(px - x, py - y);
      if (d >= bd || !fits(px, py)) continue;
      bd = d;
      best = { x: px, y: py };
    }
  }
  return best;
}

function rng(seed: number): () => number {
  let a = (seed ^ 0x51ed270b) >>> 0;
  return () => {
    a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;
    a = Math.imul(a ^ (a >>> 12), 0x297a2d39) >>> 0;
    return ((a ^ (a >>> 15)) >>> 0) / 4294967296;
  };
}

/** Nhà chính, hoặc tâm của các công trình khi chưa có Nhà chính. */
function hallOf(buildings: readonly PlacedBuilding[]): { x: number; y: number; size: number } {
  const b = buildings.find((o) => o.type === 'townhall') ?? buildings[0];
  return b ? { x: b.x, y: b.y, size: BUILDINGS[b.type].size } : { x: MID - 3, y: MID - 3, size: 6 };
}

/** Bán kính vòng gác quanh Nhà chính: khoảng cách trung bình tới tháp và kho, để lính đứng giữa các công trình đó. */
function ringOf(buildings: readonly PlacedBuilding[], hx: number, hy: number): number {
  const d = buildings
    .filter((b) => ['defense', 'resource'].includes(buildingRole(b.type)))
    .map((b) => Math.hypot(b.x + BUILDINGS[b.type].size / 2 - hx, b.y + BUILDINGS[b.type].size / 2 - hy));
  return d.length ? Math.max(6, d.reduce((s, v) => s + v, 0) / d.length) : 7;
}

/** Chỗ đứng gợi ý cho từng tướng: vây quanh Nhà chính, người đầu đứng ngay trước cửa. */
export function heroSpots(buildings: readonly PlacedBuilding[], n: number, blocked = blockedTiles(buildings)): Spot[] {
  const h = hallOf(buildings);
  const r = h.size;
  const want: Spot[] = [
    { x: h.x + r + 1, y: h.y + r + 1 },
    { x: h.x + r + 1, y: h.y + r / 2 - 1 },
    { x: h.x + r / 2 - 1, y: h.y + r + 1 },
    { x: h.x + r + 1, y: h.y - 1 },
    { x: h.x - 1, y: h.y + r + 1 },
  ];
  const out: Spot[] = [];
  for (const w of want.slice(0, n)) out.push(openSpot(blocked, w.x, w.y, out, 1.4) ?? { x: w.x, y: w.y });
  return out;
}

/**
 * Xếp sẵn quân giữ làng: chia lính thành toán, mỗi toán cùng một kiểu đánh. Lính đỡ đòn và cận chiến đứng vòng ngoài
 * chia đều các hướng, lính đánh xa đứng trong, lính hồi máu cạnh Nhà chính.
 */
export function arrangeGuard(buildings: readonly PlacedBuilding[], army: RaidArmy, heroes: readonly HeroId[], seed = 1): GuardLayout {
  const blocked = blockedTiles(buildings);
  const spots = heroSpots(buildings, heroes.length, blocked);
  const taken: Spot[] = [...spots];
  const out: GuardLayout = { heroes: heroes.slice(0, spots.length).map((heroId, i) => ({ heroId, ...spots[i] })), troops: [] };
  const h = hallOf(buildings);
  const hx = h.x + h.size / 2;
  const hy = h.y + h.size / 2;
  const ring = ringOf(buildings, hx, hy);
  const rand = rng(seed);
  const rank = (kind: number) => {
    const d = troopDef(kind);
    return d.base.heal > 0 && d.base.atk === 0 ? 2 : d.flying || !d.melee ? 1 : 0;
  };
  // Vòng ngoài sát mép làng, vòng giữa trong tường, vòng trong cạnh Nhà chính.
  const radius = [ring + 1.5, ring * 0.72, h.size * 0.5 + 1.8];
  const rings: number[][][] = [[], [], []];
  for (const [k, n] of Object.entries(army)) {
    const kind = Number(k);
    if (!canGuard(kind)) continue;
    for (let left = n; left > 0; left -= SQUAD) rings[rank(kind)].push(Array<number>(Math.min(SQUAD, left)).fill(kind));
  }
  rings.forEach((squads, i) => {
    const turn = rand() * Math.PI * 2;
    squads.forEach((squad, j) => {
      const a = turn + (j / squads.length) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const at = openSpot(blocked, hx + Math.cos(a) * radius[i], hy + Math.sin(a) * radius[i], taken, 1.2);
      if (!at) return;
      const wide = raidTraits(squad[0]).space >= 4 ? 1.8 : 1;
      squad.forEach((kind, q) => {
        const p = openSpot(blocked, at.x + (q % 2) * wide, at.y + Math.floor(q / 2) * wide, taken, wide * 0.8);
        if (!p) return;
        taken.push(p);
        out.troops.push({ kind, ...p });
      });
    });
  });
  return out;
}

/** Quân giữ làng gợi ý cho người chơi: một phần ba đỡ đòn, một lính hồi máu, còn lại chia cho đánh gần và đánh xa. */
export function suggestGuard(allowed: readonly number[], space: number): RaidArmy {
  const kinds = allowed.filter(canGuard);
  const own = kinds.filter((k) => k < 20);
  const pick = (f: (k: number) => boolean) => own.find(f);
  const out: RaidArmy = {};
  let left = space;
  const take = (kind: number | undefined, room: number) => {
    if (kind === undefined) return;
    const n = Math.floor(Math.min(room, left) / raidTraits(kind).space);
    if (n <= 0) return;
    out[kind] = (out[kind] ?? 0) + n;
    left -= n * raidTraits(kind).space;
  };
  const tank = pick((k) => !!troopDef(k).taunt);
  const healer = pick((k) => troopDef(k).base.heal > 0 && troopDef(k).base.atk === 0);
  const ranged = pick((k) => !troopDef(k).melee && !troopDef(k).flying && troopDef(k).base.atk > 0);
  const melee = pick((k) => troopDef(k).melee && !troopDef(k).taunt);
  take(tank, space / 3);
  if (space >= 12) take(healer, 2 + Math.floor(space / 24) * 2);
  take(ranged, left * 0.6);
  take(melee, left);
  take(ranged ?? melee ?? tank ?? kinds[0], left);
  return out;
}

/** Đếm số lính mỗi loại trong một bố trí. */
export function guardArmy(l: Pick<GuardLayout, 'troops'>): RaidArmy {
  const out: RaidArmy = {};
  for (const t of l.troops) out[t.kind] = (out[t.kind] ?? 0) + 1;
  return out;
}

/**
 * Đưa một bố trí đã lưu về hợp lệ với làng hiện tại: bỏ lính không còn dùng được và phần vượt chỗ, dời người đang đứng
 * trên công trình mới xây ra ô trống gần nhất, và thêm chỗ đứng cho tướng mới vào đội.
 */
export function fitLayout(raw: GuardLayout, buildings: readonly PlacedBuilding[], allowed: readonly number[], space: number, team: readonly HeroId[]): GuardLayout {
  const blocked = blockedTiles(buildings);
  const taken: Spot[] = [];
  const spare = heroSpots(buildings, team.length, blocked);
  const heroes = team.map((heroId, i): HeroPost => {
    const had = raw.heroes.find((p) => p.heroId === heroId);
    const want = had ?? spare[i] ?? { x: MID, y: MID };
    const at = openSpot(blocked, want.x, want.y, taken, 0.6) ?? want;
    taken.push(at);
    return { heroId, x: at.x, y: at.y };
  });
  const troops: GuardPost[] = [];
  let left = space;
  for (const t of raw.troops) {
    const need = allowed.includes(t.kind) && canGuard(t.kind) ? raidTraits(t.kind).space : Infinity;
    if (need > left) continue;
    const at = openSpot(blocked, t.x, t.y, taken, 0.4);
    if (!at) continue;
    left -= need;
    taken.push(at);
    troops.push({ kind: t.kind, x: at.x, y: at.y });
  }
  return { heroes, troops };
}

export const guardUsed = (l: Pick<GuardLayout, 'troops'>): number => spaceUsed(guardArmy(l));

// ------------------------------------------------------------ bản lưu

const spot = (o: Record<string, unknown>): Spot | null => {
  const { x, y } = o;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return x < 0 || y < 0 || x > MAP_TILES || y > MAP_TILES ? null : { x: half(x), y: half(y) };
};

/** Đọc bố trí trong một bản lưu bất kỳ (kể cả bản thô trên máy chủ). Trả về undefined khi người chơi chưa tự xếp. */
export function readGuardSave(raw: unknown): GuardSave | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.heroes) || !Array.isArray(o.troops)) return undefined;
  const list = (from: unknown[], known: (id: string) => boolean, max: number) => {
    const out: GuardSave['troops'] = [];
    for (const v of from) {
      if (out.length >= max || !v || typeof v !== 'object') continue;
      const { id } = v as { id?: unknown };
      const at = spot(v as Record<string, unknown>);
      if (typeof id === 'string' && at && known(id)) out.push({ id, ...at });
    }
    return out;
  };
  const heroes = list(o.heroes, (id) => Object.hasOwn(HEROES, id), Object.keys(HEROES).length);
  return { heroes: heroes.filter((p, i) => heroes.findIndex((q) => q.id === p.id) === i), troops: list(o.troops, (id) => (ALL_TROOP_IDS as readonly string[]).includes(id), ASSAULT.maxSpace) };
}

export const layoutOf = (s: GuardSave): GuardLayout => ({
  heroes: s.heroes.map((p) => ({ heroId: p.id as HeroId, x: p.x, y: p.y })),
  troops: s.troops.map((p) => ({ kind: (ALL_TROOP_IDS as readonly string[]).indexOf(p.id), x: p.x, y: p.y })),
});

export const guardSaveOf = (l: GuardLayout): GuardSave => ({
  heroes: l.heroes.map((p) => ({ id: p.heroId, x: half(p.x), y: half(p.y) })),
  troops: l.troops.map((p) => ({ id: troopDef(p.kind).id, x: half(p.x), y: half(p.y) })),
});
