/**
 * Đấu người chơi: đọc làng của người thủ từ bản lưu thô trên máy chủ. Máy chủ chỉ nhặt ra phần cần dùng rồi gửi đi;
 * chỗ đứng của từng người lính do máy người công tính bằng `guardOf`, vì mỗi yêu cầu máy chủ chỉ có 10 ms.
 */
import { ALL_TROOP_IDS, TROOP_MAX_LEVEL } from '../config/army';
import { BUILDINGS, forgePower } from '../config/buildings';
import { CIV_ORDER, type CivId } from '../config/civilizations';
import { MAP_TILES } from '../config/constants';
import { tierOf } from '../config/evolution';
import { HEROES, TEAM_SIZE, type HeroId } from '../config/heroes';
import { DEFAULT_SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../config/megumi';
import type { BuildingTypeId, Resources } from '../core/types';
import { readGuardSave } from './garrison';
import { hallLevel, type OwnVillage } from './ownVillage';
import type { PlacedBuilding } from './villageGen';
import { widenSave } from './widerVillage';

/** Làng của một người chơi, đủ để người khác dựng thành trận. Cấp luôn lấy từ bản lưu, không nhận từ người gửi. */
export interface PvpVillage extends OwnVillage {
  buildings: PlacedBuilding[];
  team: HeroId[];
  /** Cấp của từng tướng trong đội. */
  levels: Partial<Record<HeroId, number>>;
  /** Cấp lính theo mã loại, và phần trăm sức mạnh cộng thêm từ Lò rèn. */
  troopLevels: number[];
  troopPower: number;
  /** Thức thần đã thu phục, chỉ có khi Megumi ở trong đội. */
  shikigami?: ShikigamiId[];
}

export interface PvpSource {
  village: PvpVillage;
  hall: number;
  /** Cấp tướng cao nhất đang sở hữu, để tìm đối thủ ngang sức. */
  heroLevel: number;
  resources: Resources;
}

/** Nhà chính cấp 25 cho chừng 370 công trình kể cả tường. Bản lưu dài hơn thế là bản hỏng. */
const MAX_BUILDINGS = 600;

const num = (v: unknown, min: number, max: number, fallback = min): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Công trình đã xây xong. Việc hết giờ trong lúc chủ làng vắng mặt cũng tính là xong. */
function readBuildings(raw: unknown, now: number): PlacedBuilding[] {
  const out: PlacedBuilding[] = [];
  for (const v of list(raw).slice(0, MAX_BUILDINGS)) {
    const b = obj(v);
    if (typeof b.type !== 'string' || !Object.hasOwn(BUILDINGS, b.type)) continue;
    const type = b.type as BuildingTypeId;
    const { size, maxLevel } = BUILDINGS[type];
    const end = obj(b.task).end;
    const level = Math.min(maxLevel, num(b.level, 0, maxLevel) + (typeof end === 'number' && end <= now ? 1 : 0));
    if (level > 0) out.push({ type, x: num(b.x, 0, MAP_TILES - size), y: num(b.y, 0, MAP_TILES - size), level });
  }
  return out;
}

const highest = (buildings: readonly PlacedBuilding[], type: BuildingTypeId): number => buildings.reduce((m, b) => (b.type === type ? Math.max(m, b.level) : m), 0);

/** Đọc bản lưu của một người chơi. Chưa có Nhà chính hoặc chưa có tướng nào thì trả về null: chưa có làng để đánh. */
export function pvpSource(save: unknown, now: number): PvpSource | null {
  const s = obj(widenSave(save));
  const heroes = obj(s.heroes);
  const roster = obj(heroes.roster);
  const owned: Partial<Record<HeroId, number>> = {};
  for (const id of Object.keys(HEROES) as HeroId[]) if (id in roster) owned[id] = num(obj(roster[id]).level, 1, HEROES[id].maxLevel);
  const [first] = Object.keys(owned) as HeroId[];
  const buildings = readBuildings(s.buildings, now);
  const hall = hallLevel(buildings);
  if (!first || !hall) return null;

  const hallTier = highest(buildings, 'herohall');
  const slots = Math.min(TEAM_SIZE, hallTier ? tierOf(hallTier) : 1);
  const team = [...new Set(list(heroes.team).slice(0, slots))].filter((id): id is HeroId => typeof id === 'string' && Object.hasOwn(owned, id));
  if (!team.length) team.push(first);
  const army = obj(s.army);
  const troops = obj(army.levels);
  const res = obj(s.resources);
  const pets = obj(heroes.shikigami);
  const civ = (CIV_ORDER as unknown[]).includes(s.civ) ? (s.civ as CivId) : null;
  const guard = readGuardSave(obj(army.assault).guard);
  return {
    village: {
      civ,
      buildings,
      team,
      ...(guard ? { guard } : {}),
      levels: Object.fromEntries(team.map((id) => [id, owned[id]])),
      troopLevels: ALL_TROOP_IDS.map((id) => num(troops[id], 1, TROOP_MAX_LEVEL)),
      troopPower: forgePower(highest(buildings, 'forge')),
      ...(team.includes('megumi') ? { shikigami: SHIKIGAMI_IDS.filter((id) => id === DEFAULT_SHIKIGAMI || pets[id] === true) } : {}),
    },
    hall,
    heroLevel: Math.max(...Object.values(owned)),
    resources: { gold: num(res.gold, 0, 1e12), wood: num(res.wood, 0, 1e12), stone: num(res.stone, 0, 1e12), knowledge: num(res.knowledge, 0, 1e12) },
  };
}

/** Cấp của tướng mạnh nhất đang giữ làng. */
export const topLevel = (v: Pick<PvpVillage, 'levels'>): number => Math.max(1, ...Object.values(v.levels));
