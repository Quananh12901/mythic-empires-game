import { civTroops, TROOP_DEFS, TROOP_MAX_LEVEL } from './army';
import type { BossId } from './bosses';
import { CIVS, CIV_ORDER, type CivId } from './civilizations';
import { HEROES, heroesOfCiv, type HeroId } from './heroes';
import { FOREST_UNITS, type ForestUnitId } from './forest';
import { isBossFloor, TOWER_MAX_FLOOR, towerEnemies, type TowerEnemy } from './tower';
import type { ResourceType, Resources } from '../core/types';

/**
 * Viễn chinh lãnh thổ: bản đồ thế giới gồm vùng nhà ở giữa, sáu vùng bao quanh (bốn nền văn minh khác, hai vùng hoang).
 * Mỗi vùng 9 ô, trong đó có 1 thủ phủ. Bản đồ sinh bằng code từ nền văn minh của người chơi, nên mã ô ổn định
 * (`<mã vùng>:<số>`) và không cần lưu cấu trúc bản đồ vào bản lưu.
 */

export type TileKind = 'normal' | 'elite' | 'capital';
/** Loại ô quyết định tài nguyên sản xuất. */
export type TileTerrain = 'forest' | 'mine' | 'village' | 'temple';
/** Phe giữ ô: một nền văn minh hoặc quái vùng hoang. */
export type FactionId = CivId | 'wild';
export type RegionId = CivId | 'rung' | 'hang';

export const TERRAIN_RESOURCE: Record<TileTerrain, ResourceType> = { forest: 'wood', mine: 'stone', village: 'gold', temple: 'knowledge' };
export const TERRAIN_LABEL: Record<TileTerrain, string> = { forest: 'Rừng', mine: 'Mỏ đá', village: 'Làng', temple: 'Đền' };
export const KIND_LABEL: Record<TileKind, string> = { normal: 'Ô thường', elite: 'Ô tinh anh', capital: 'Thủ phủ' };

export interface TileDef {
  id: string;
  region: RegionId;
  name: string;
  kind: TileKind;
  terrain: TileTerrain;
  /** Cấp đề xuất: quái cố định theo cấp này (BattleConfig.enemyLevel). */
  level: number;
  /** Phe giữ ô. Ô của nền văn minh do tướng và lính phe đó giữ (`tileArmy`), vùng hoang do quái giữ. */
  faction: FactionId;
  /** Ô sát thành, đánh được ngay không cần ô kề. */
  entry: boolean;
  /** Ô kề (hai chiều). */
  neighbors: string[];
  /** Vị trí trên bản đồ (đơn vị bản đồ, gốc ở thành người chơi). */
  x: number;
  y: number;
}

export interface RegionDef {
  id: RegionId;
  name: string;
  faction: FactionId;
  home: boolean;
  /** Màu nhấn. */
  color: string;
  /** Tâm vùng trên bản đồ. */
  cx: number;
  cy: number;
  capital: string;
  tiles: string[];
}

export interface TerritoryMap {
  home: CivId;
  regions: RegionDef[];
  tiles: Record<string, TileDef>;
  /** Kích thước khung vẽ (đơn vị bản đồ), gốc ở giữa. */
  extent: { x: number; y: number };
}

/* ---------- Hằng số cân bằng ---------- */

/** Số ô tối thiểu đang giữ để địch bắt đầu phản công. */
export const RAID_MIN_HELD = 3;
/** Hạn giữ ô khi bị tấn công. */
export const RAID_WINDOW_MS = 12 * 3_600_000;
/** Sau khi mất ô, ít nhất ngần này mới có phản công mới. */
export const RAID_COOLDOWN_AFTER_LOSS_MS = 24 * 3_600_000;
/** Khoảng nghỉ sau khi giữ được ô: 8 đến 16 giờ. */
export const RAID_GAP_MIN_MS = 8 * 3_600_000;
export const RAID_GAP_SPAN_MS = 8 * 3_600_000;
/** Chờ từ lúc đủ điều kiện phản công đến lần đầu. */
export const RAID_FIRST_DELAY_MS = 6 * 3_600_000;
/** Số đợt quái của trận giữ ô (DefenseSim rút gọn). */
export const RAID_WAVES = 3;
/** Sức chứa tối đa của một ô, tính theo giờ sản xuất. */
export const TILE_CAPACITY_HOURS = 4;
/** Thủ phủ giữ được thì mọi ô còn lại của vùng sản xuất thêm tỉ lệ này. */
export const CAPITAL_REGION_BONUS = 0.5;
/** Thủ phủ tự sản xuất gấp đôi ô thường. */
export const CAPITAL_SELF_MULT = 2;

/** Sản lượng gốc mỗi giờ ở cấp 1, cùng bậc với công trình sản xuất cấp thấp (xem BUILDINGS). */
const BASE_PER_HOUR: Record<TileTerrain, number> = { village: 45, forest: 60, mine: 45, temple: 2 };

/** Sản lượng mỗi giờ của ô (chưa tính thưởng thủ phủ). Tăng nhẹ theo cấp: cấp 100 gấp khoảng 3 lần. */
export function tileBaseRate(t: Pick<TileDef, 'terrain' | 'level' | 'kind'>): number {
  const raw = BASE_PER_HOUR[t.terrain] * (1 + t.level / 50) * (t.kind === 'capital' ? CAPITAL_SELF_MULT : 1);
  return t.terrain === 'temple' ? Math.round(raw * 10) / 10 : Math.round(raw);
}

/** Thưởng lần đầu chiếm ô (đi qua RewardService, mã `territory:tile:<mã ô>`). */
export function tileReward(t: Pick<TileDef, 'level' | 'kind'>): { resources: Partial<Resources>; xp: number; heroXp: number } {
  const k = t.kind === 'capital' ? 3 : t.kind === 'elite' ? 1.5 : 1;
  const r10 = (n: number) => Math.round(n / 10) * 10;
  return {
    resources: {
      gold: r10((150 + 45 * t.level) * k),
      wood: r10((60 + 20 * t.level) * k),
      stone: r10((60 + 20 * t.level) * k),
      knowledge: Math.round((1 + t.level / 4) * k),
    },
    xp: Math.round((8 + 2 * t.level) * k),
    heroXp: Math.round((12 + 4 * t.level) * k),
  };
}

export const tileRewardId = (tileId: string): string => `territory:tile:${tileId}`;

/** Màn bảo vệ thành tương ứng cấp ô khi giữ ô (1 đến 20). */
export function raidStage(level: number): number {
  return Math.max(1, Math.min(20, 1 + Math.floor((Math.max(1, level) - 1) / 5)));
}

/* ---------- Khuôn vùng ---------- */

interface NodeTpl {
  /** Chỉ số 0 đến 8, 8 là thủ phủ. */
  a: number;
  b: number;
  neighbors: number[];
  depth: number;
  kind: TileKind;
  terrain: TileTerrain;
}

/** Khuôn vùng vòng ngoài: a là hướng ra xa thành, b là hướng ngang. Ô 0 là cửa vào (quay về phía thành). */
const RING_TPL: NodeTpl[] = [
  { a: -1.5, b: 0, neighbors: [1, 2], depth: 0, kind: 'normal', terrain: 'village' },
  { a: -0.6, b: -1.0, neighbors: [0, 3, 4], depth: 1, kind: 'normal', terrain: 'forest' },
  { a: -0.6, b: 1.0, neighbors: [0, 3, 5], depth: 1, kind: 'normal', terrain: 'mine' },
  { a: 0.4, b: 0, neighbors: [1, 2, 6, 7], depth: 2, kind: 'elite', terrain: 'temple' },
  { a: 0.9, b: -1.5, neighbors: [1, 6], depth: 3, kind: 'normal', terrain: 'forest' },
  { a: 0.9, b: 1.5, neighbors: [2, 7], depth: 3, kind: 'normal', terrain: 'mine' },
  { a: 1.6, b: -0.6, neighbors: [3, 4, 8], depth: 4, kind: 'normal', terrain: 'village' },
  { a: 1.6, b: 0.6, neighbors: [3, 5, 8], depth: 4, kind: 'normal', terrain: 'forest' },
  { a: 2.3, b: 0, neighbors: [6, 7], depth: 5, kind: 'capital', terrain: 'temple' },
];

/** Cấp đề xuất của vùng nhà từ ô sát thành ra (tăng dần tới thủ phủ nhà). */
const HOME_LEVELS = [1, 2, 3, 4, 3, 2, 5, 6, 10];

interface RingSpec {
  id: RegionId;
  name: string;
  faction: FactionId;
  base: number;
  step: number;
}

const WILD_RUNG: RingSpec = { id: 'rung', name: 'Rừng bị nguyền rủa', faction: 'wild', base: 5, step: 3 };
const WILD_HANG: RingSpec = { id: 'hang', name: 'Hang Nham Thạch', faction: 'wild', base: 20, step: 5 };
/** Độ khó của bốn vùng phe, theo thứ tự nền văn minh còn lại trong CIV_ORDER. */
const CIV_RING: { base: number; step: number }[] = [
  { base: 12, step: 4 },
  { base: 30, step: 6 },
  { base: 45, step: 8 },
  { base: 60, step: 8 },
];

const TERRAIN_NAME: Record<TileTerrain, string> = { forest: 'Rừng', mine: 'Mỏ', village: 'Làng', temple: 'Đền' };
const RING_DIST = 5.4;
const HOME_RING_R = 1.45;

const round1 = (n: number) => Math.round(n * 100) / 100;

/** Sinh bản đồ cho nền văn minh của người chơi (null thì coi là Long Tộc). */
export function buildTerritoryMap(civ: CivId | null): TerritoryMap {
  const home: CivId = civ ?? 'longtoc';
  const tiles: Record<string, TileDef> = {};
  const regions: RegionDef[] = [];

  // Vùng nhà: 6 ô vòng trong quanh thành, 2 ô giữa, thủ phủ nhà ở phía dưới.
  const homeId = home;
  const hp = (angleDeg: number, r: number) => ({ x: round1(Math.cos((angleDeg * Math.PI) / 180) * r), y: round1(Math.sin((angleDeg * Math.PI) / 180) * r) });
  const homeNodes: { pos: { x: number; y: number }; neighbors: number[]; terrain: TileTerrain; kind: TileKind; entry: boolean }[] = [];
  const terr: TileTerrain[] = ['village', 'forest', 'mine', 'village', 'forest', 'mine', 'temple', 'temple', 'temple'];
  for (let k = 0; k < 6; k++) homeNodes.push({ pos: hp(60 * k - 90, HOME_RING_R), neighbors: [(k + 1) % 6, (k + 5) % 6], terrain: terr[k], kind: 'normal', entry: true });
  homeNodes.push({ pos: hp(-60, 2.5), neighbors: [0, 1, 8], terrain: terr[6], kind: 'normal', entry: false });
  homeNodes.push({ pos: hp(120, 2.5), neighbors: [3, 4, 8], terrain: terr[7], kind: 'normal', entry: false });
  homeNodes.push({ pos: hp(90, 2.5), neighbors: [2, 3, 6, 7], terrain: terr[8], kind: 'capital', entry: false });
  // Đồng bộ hai chiều cho ô giữa (6, 7 nối với vòng trong và thủ phủ).
  homeNodes[0].neighbors.push(6);
  homeNodes[1].neighbors.push(6);
  homeNodes[3].neighbors.push(7);
  homeNodes[4].neighbors.push(7);
  homeNodes[2].neighbors.push(8);
  homeNodes[3].neighbors.push(8);
  const homeIds: string[] = [];
  homeNodes.forEach((n, i) => {
    const id = `${homeId}:${i}`;
    homeIds.push(id);
    tiles[id] = {
      id,
      region: homeId,
      name: n.kind === 'capital' ? `Thủ phủ ${CIVS[home].name}` : `${TERRAIN_NAME[n.terrain]} ${CIVS[home].name} ${i + 1}`,
      kind: n.kind,
      terrain: n.terrain,
      level: HOME_LEVELS[i],
      // Vùng nhà là đất của phe người chơi nhưng đang bị quái chiếm, nên phe giữ là quái hoang.
      // Nhờ vậy khi bước sau thay đội quái bằng quân của phe giữ ô, người chơi không phải đánh chính phe mình.
      faction: 'wild',
      entry: n.entry,
      neighbors: [],
      x: n.pos.x,
      y: n.pos.y,
    };
  });
  homeNodes.forEach((n, i) => (tiles[homeIds[i]].neighbors = [...new Set(n.neighbors)].map((j) => homeIds[j])));
  regions.push({ id: homeId, name: CIVS[home].name, faction: 'wild', home: true, color: CIVS[home].color, cx: 0, cy: 0, capital: homeIds[8], tiles: homeIds });

  // Sáu vùng vòng ngoài: hang và rừng xen giữa bốn phe.
  const others = CIV_ORDER.filter((c) => c !== home);
  const ring: RingSpec[] = [
    WILD_RUNG,
    ...[0, 1].map((i) => ({ id: others[i] as RegionId, name: CIVS[others[i]].name, faction: others[i] as FactionId, ...CIV_RING[i] })),
    WILD_HANG,
    ...[2, 3].map((i) => ({ id: others[i] as RegionId, name: CIVS[others[i]].name, faction: others[i] as FactionId, ...CIV_RING[i] })),
  ];
  const WILD_COLOR: Record<string, string> = { rung: '#5fae5a', hang: '#e0643a' };
  ring.forEach((spec, k) => {
    const ang = ((60 * k - 90) * Math.PI) / 180;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const cx = ux * RING_DIST;
    const cy = uy * RING_DIST;
    const ids = RING_TPL.map((_, i) => `${spec.id}:${i}`);
    RING_TPL.forEach((n, i) => {
      const x = cx + ux * n.a - uy * n.b;
      const y = cy + uy * n.a + ux * n.b;
      const capital = n.kind === 'capital';
      tiles[ids[i]] = {
        id: ids[i],
        region: spec.id,
        name: capital ? `Thủ phủ ${spec.name}` : `${TERRAIN_NAME[n.terrain]} ${spec.name} ${i + 1}`,
        kind: n.kind,
        terrain: n.terrain,
        level: Math.min(100, spec.base + n.depth * spec.step),
        faction: spec.faction,
        entry: false,
        neighbors: n.neighbors.map((j) => ids[j]),
        x: round1(x),
        y: round1(y),
      };
    });
    regions.push({
      id: spec.id,
      name: spec.name,
      faction: spec.faction,
      home: false,
      color: spec.faction === 'wild' ? WILD_COLOR[spec.id] : CIVS[spec.faction as CivId].color,
      cx: round1(cx),
      cy: round1(cy),
      capital: ids[8],
      tiles: ids,
    });
    // Cửa vào của vùng nối với ô vòng trong của vùng nhà (cùng hướng).
    link(tiles, ids[0], homeIds[k]);
  });
  // Hai vùng cạnh nhau nối ở ô bên (làm sau khi đủ ô để nối hai chiều).
  ring.forEach((spec, k) => link(tiles, `${spec.id}:5`, `${ring[(k + 1) % 6].id}:4`));

  return { home, regions, tiles, extent: { x: 9.2, y: 9.2 } };
}

function link(tiles: Record<string, TileDef>, a: string, b: string): void {
  if (!tiles[a].neighbors.includes(b)) tiles[a].neighbors.push(b);
  if (tiles[b] && !tiles[b].neighbors.includes(a)) tiles[b].neighbors.push(a);
}

/* ---------- Quái của ô ---------- */

/** Tầng Tháp có cấp đề xuất gần cấp ô nhất. Dùng lại đội quái đã cân bằng của Tháp. */
export function floorOfLevel(level: number): number {
  return Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.round(1 + ((level - 1) * (TOWER_MAX_FLOOR - 1)) / 99)));
}

/** Boss giữ thủ phủ: rừng là Cổ Thụ, hang là Viêm Ma Vương. Thủ phủ vùng nhà đang bị Chúa Tể Hắc Ám chiếm. */
const CAPITAL_BOSS: Partial<Record<RegionId, BossId>> = { rung: 'treantBoss', hang: 'infernoLord' };
const HOME_BOSS: BossId = 'shadowLord';

/** Boss giữ ô, chỉ có ở thủ phủ do quái hoang giữ. Boss ra ở đợt cuối của trận. */
export function tileBoss(tile: Pick<TileDef, 'kind' | 'faction' | 'region'>): BossId | null {
  return tile.kind === 'capital' && tile.faction === 'wild' ? (CAPITAL_BOSS[tile.region] ?? HOME_BOSS) : null;
}

/**
 * Đội quái chính của ô (Tháp thử thách). Ô của nền văn minh khác đánh bằng `tileArmy`; hàm này vẫn trả đội quái
 * cho mọi ô (màn giữ ô và nhãn cũ dùng). Thủ phủ vùng hoang: boss của vùng, ra ở đợt cuối.
 */
export function tileEnemies(tile: TileDef): { enemies: TowerEnemy[]; floor: number } {
  let floor = floorOfLevel(tile.level);
  const boss = tileBoss(tile);
  if (boss) {
    // Sức của boss theo tầng chia hết cho 5 gần cấp ô, còn boss nào thì theo vùng.
    floor = Math.max(5, Math.min(TOWER_MAX_FLOOR, Math.ceil(floor / 5) * 5));
    return { enemies: towerEnemies(floor, boss), floor };
  }
  if (tile.kind !== 'normal') floor = Math.min(TOWER_MAX_FLOOR, floor + 2);
  return { enemies: towerEnemies(plainFloor(floor)), floor: plainFloor(floor) };
}

/** Tầng quái thường gần nhất, tránh tầng boss. */
const plainFloor = (floor: number): number => (isBossFloor(floor) ? (floor < TOWER_MAX_FLOOR ? floor + 1 : floor - 1) : floor);

const asSpec = (e: TowerEnemy, hp = 1, atk = 1) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult * hp, atkMult: e.atkMult * atk, x: e.x, y: e.y });

/** Đợt đầu của trận chiếm ô vùng hoang. Ô có boss thì đợt đầu là quân của nó. */
export function tileOpening(tile: TileDef): NonNullable<TileWave['enemies']> {
  return (tileBoss(tile) ? towerEnemies(waveFloor(tile)) : tileEnemies(tile).enemies).map((e) => asSpec(e));
}

/* ---------- Quân của nền văn minh khác ---------- */

export interface TileArmy {
  hero: { heroId: HeroId; level: number; x: number; y: number; hpMult: number; atkMult: number };
  troops: { kind: number; level: number; x: number; y: number }[];
}

/** Vị trí đứng của tướng và lính địch trong đấu trường (bên phải, tướng đứng trước). */
const ARMY_HERO_POS = { x: 860, y: 470 };
const ARMY_TROOP_POS = [
  { x: 960, y: 400 },
  { x: 990, y: 540 },
  { x: 1080, y: 450 },
  { x: 1100, y: 560 },
];

/** Hệ số máu và sức đánh của tướng địch so với tướng người chơi cùng cấp. */
export const ARMY_POWER = { base: 0.62, perLevel: 0.0024 };

/** Băm ổn định mã ô, để cùng ô luôn ra cùng tướng. */
function tileHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Quân giữ ô của một nền văn minh: một tướng phe đó (cấp bằng cấp ô) dẫn lính phe đó.
 * Ô thường 2 lính (cận chiến, đánh xa), tinh anh thêm lính đỡ đòn, thủ phủ thêm lính hỗ trợ.
 * Vùng quái hoang trả về null.
 */
export function tileArmy(tile: TileDef): TileArmy | null {
  if (tile.faction === 'wild') return null;
  const civ = tile.faction;
  const heroes = heroesOfCiv(civ);
  const heroId = heroes[tileHash(tile.id) % heroes.length];
  // Bốn loại lính mỗi phe theo thứ tự: đỡ đòn, cận chiến, đánh xa, hỗ trợ.
  const kinds = civTroops(civ).map((d) => d.kind);
  const picks = tile.kind === 'normal' ? [kinds[1], kinds[2]] : tile.kind === 'elite' ? [kinds[0], kinds[1], kinds[2]] : kinds;
  const troopLevel = Math.max(1, Math.min(TROOP_MAX_LEVEL, Math.round(tile.level / 6)));
  // Tướng địch yếu hơn tướng người chơi cùng cấp, vì còn dẫn lính và có chiêu bậc cao ở ô cấp cao.
  const power = Math.round((ARMY_POWER.base - ARMY_POWER.perLevel * tile.level) * 1000) / 1000;
  return {
    hero: { heroId, level: tile.level, ...ARMY_HERO_POS, hpMult: power, atkMult: power },
    troops: picks.map((kind, i) => ({ kind, level: troopLevel, ...ARMY_TROOP_POS[i] })),
  };
}

/** Tên đối thủ trong ô, gộp trùng ("2 Sói Hoang"). Ô của nền văn minh: tướng và cấp, rồi lính. */
export function tileEnemyLabel(tile: TileDef): string {
  const army = tileArmy(tile);
  if (army) {
    const names = army.troops.map((t) => TROOP_DEFS[t.kind].name);
    const troops = [...new Set(names)].map((n) => {
      const c = names.filter((x) => x === n).length;
      return c > 1 ? `${c} ${n}` : n;
    });
    return [`${HEROES[army.hero.heroId].name} (cấp ${army.hero.level})`, ...troops].join(', ');
  }
  const { enemies } = tileEnemies(tile);
  const names = [...new Set(enemies.map((e) => e.name))];
  return names.map((n) => {
    const c = enemies.filter((e) => e.name === n).length;
    return c > 1 ? `${c} ${n}` : n;
  }).join(', ');
}

export function tileUnits(tile: TileDef): ForestUnitId[] {
  const waveUnits = tileWaves(tile).flatMap((w) => (w.enemies ?? []).map((e) => e.forest));
  return [...new Set([...tileEnemies(tile).enemies.map((e) => e.unit), ...waveUnits])].filter((u) => u in FOREST_UNITS);
}

/* ---------- Nhiều đợt quân khi chiếm ô ---------- */

/** Tổng số đợt quân giữ ô (kể cả đợt đầu) theo loại ô. */
export const TILE_WAVES: Record<TileKind, number> = { normal: 3, elite: 4, capital: 5 };
/** Ô có boss: ít đợt hơn vì riêng trận với boss đã dài. Đợt cuối là boss, trước đó cả đội được hồi chừng này máu. */
export const BOSS_TILE = { waves: 3, heal: 0.5 };
export const tileWaveCount = (tile: TileDef): number => (tileBoss(tile) ? BOSS_TILE.waves : TILE_WAVES[tile.kind]);
/** Mỗi đợt tiếp viện mạnh hơn đợt đầu chừng này (máu, sức đánh) nhân với số thứ tự đợt. */
export const TILE_WAVE_GROWTH = { hp: 0.12, atk: 0.08 };
/** Thời gian cho mỗi đợt; tổng thời gian trận là số đợt nhân với chừng này. */
export const TILE_WAVE_TIME_MS = 75_000;

export interface TileWave {
  /** Cả đội hồi chừng này máu tối đa trước khi đợt này ra (0..1). */
  heal?: number;
  enemies?: { name: string; look: string; forest: ForestUnitId; hpMult: number; atkMult: number; x: number; y: number }[];
  enemyTroops?: { kind: number; level: number; x: number; y: number }[];
}

/**
 * Các đợt tiếp viện sau đợt đầu khi chiếm ô. Vùng hoang: đội quái thường của tầng tương ứng, mạnh dần.
 * Ô của nền văn minh: lính phe đó, đông và cấp cao dần. Dùng lại quái và lính sẵn có nên không cần ảnh mới.
 * Ô có boss: đợt cuối là boss.
 */
export function tileWaves(tile: TileDef): TileWave[] {
  const boss = tileBoss(tile);
  const extra = tileWaveCount(tile) - (boss ? 2 : 1);
  const out: TileWave[] = [];
  const army = tileArmy(tile);
  if (army) {
    const picks = army.troops.map((t) => t.kind);
    const baseLevel = army.troops[0]?.level ?? 1;
    for (let i = 1; i <= extra; i++) {
      const count = Math.min(6, picks.length + i);
      const level = Math.max(1, Math.min(TROOP_MAX_LEVEL, baseLevel + i));
      out.push({
        enemyTroops: Array.from({ length: count }, (_, k) => {
          const spot = ARMY_TROOP_POS[k % ARMY_TROOP_POS.length];
          return { kind: picks[k % picks.length], level, x: spot.x + Math.floor(k / ARMY_TROOP_POS.length) * 60, y: spot.y };
        }),
      });
    }
    return out;
  }
  const base = towerEnemies(waveFloor(tile));
  for (let i = 1; i <= extra; i++) {
    out.push({ enemies: base.map((e) => asSpec(e, 1 + TILE_WAVE_GROWTH.hp * i, 1 + TILE_WAVE_GROWTH.atk * i)) });
  }
  if (boss) out.push({ enemies: tileEnemies(tile).enemies.map((e) => asSpec(e)), heal: BOSS_TILE.heal });
  return out;
}

/** Quái tiếp viện lấy ở tầng quái thường gần cấp ô, ô khó thì cao hơn hai tầng. */
function waveFloor(tile: TileDef): number {
  return plainFloor(Math.min(TOWER_MAX_FLOOR, floorOfLevel(tile.level) + (tile.kind === 'normal' ? 0 : 2)));
}

/** Tên phe hiện trên giao diện. */
export function factionName(f: FactionId): string {
  return f === 'wild' ? 'Quái hoang dã' : CIVS[f].name;
}
