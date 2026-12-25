import type { BuildingTypeId, ResourceType, Resources } from '../core/types';
import { CIVS, type CivId } from './civilizations';
import {
  durability,
  levelCost,
  levelSeconds,
  MAX_LEVEL,
  tierOf,
  tierRange,
  type Requirement,
} from './evolution';
import spriteMeta from './spriteMeta.json';
import { campSpace, towerDamage, towerDps, TOWERS, type TowerId } from './towers';

export type BuildingCategory = 'core' | 'resource' | 'utility' | 'defense';

export interface ProductionSpec {
  resource: ResourceType;
  /** Sản lượng mỗi giờ ở cấp `level`. */
  perHour: (level: number) => number;
  /** Lượng tối đa tích trữ trước khi phải thu hoạch. */
  capacity: (level: number) => number;
}

/** Một chỉ số hiển thị trong bảng thông tin và bảng so sánh trước/sau nâng cấp. */
export interface StatLine {
  key: string;
  label: string;
  value: number;
  /** Cách hiện số: số thường, phần trăm, "/giờ", "/giây" hoặc số ô. */
  unit?: '' | '%' | '/giờ' | '/giây' | ' ô';
  resource?: ResourceType;
}

export interface BuildingDef {
  id: BuildingTypeId;
  name: string;
  description: string;
  category: BuildingCategory;
  /** Số ô mỗi cạnh. Không đổi khi tiến hóa. */
  size: number;
  /** Texture mặc định, dùng khi bậc hiện tại chưa có tranh riêng. */
  texture: string;
  /**
   * Tranh theo bậc: phần tử 0 là bậc I. Bậc chưa có tranh dùng tranh của bậc gần nhất phía dưới.
   * Ảnh nằm ở public/assets/buildings/, tên tệp lấy theo buildingImageUrl().
   */
  tiers?: string[];
  maxLevel: number;
  /** Chi phí gốc ở cấp 1. Các cấp sau tính bằng levelCost(). */
  baseCost: Resources;
  /** Thời gian gốc (giây) ở cấp 1. */
  baseSeconds: number;
  /** Độ bền ở cấp 1, cũng là máu của công trình trong trận trên sân làng. */
  baseDurability: number;
  /** Số lượng tối đa theo cấp Nhà chính. */
  limit: (townhallLevel: number) => number;
  production?: ProductionSpec;
  /** Chỉ số riêng (ngoài sản xuất và độ bền). */
  bonuses?: (level: number) => StatLine[];
  /** Điều kiện riêng để tiến hóa lên bậc `tier` (từ bậc II). */
  evolution?: (tier: number) => Requirement[];
  /** Mô tả ngắn hiệu ứng, dùng trong cửa hàng. */
  summary?: (level: number) => string;
  buyable: boolean;
  /** Chỉ số trong ảnh buildings.png ở bản v1, dùng khi chuyển dữ liệu cũ. */
  legacyIndex?: number;
}

const r = (gold: number, wood: number, stone: number, knowledge: number): Resources => ({
  gold,
  wood,
  stone,
  knowledge,
});

/** Sản xuất tăng tuyến tính theo cấp, cộng thêm 10% mỗi bậc. */
const produce = (resource: ResourceType, perHour: number, capacityHours: number): ProductionSpec => ({
  resource,
  perHour: (l) => Math.round(perHour * l * (1 + 0.1 * (tierOf(l) - 1))),
  capacity: (l) => Math.round(perHour * l * (1 + 0.1 * (tierOf(l) - 1)) * capacityHours),
});

/** Phần trăm sức mạnh lính Lò rèn cấp `level` cộng thêm: 3% mỗi cấp, thêm 5% mỗi bậc từ bậc II. */
export function forgePower(level: number): number {
  return level <= 0 ? 0 : 3 * level + 5 * (tierOf(level) - 1);
}

/** Tổng số công trình (trừ tường và bẫy) Nhà chính cấp `level` cho phép, để hiện trong bảng chỉ số. */
function totalBuildingLimit(level: number): number {
  return BUILDING_LIST.filter((d) => d.buyable && d.id !== 'wall' && d.id !== 'spiketrap').reduce((s, d) => s + d.limit(level), 0);
}

/** Số tháp Nhà chính cấp `th` cho xây: mở ở cấp `from`, cứ `every` cấp thêm một cái. */
const towerLimit = (from: number, every: number, max: number) => (th: number) => (th < from ? 0 : Math.min(max, 1 + Math.floor((th - from) / every)));

/** Phần khai báo giống nhau của mọi tháp phòng thủ: năm bậc tranh, chỉ số lấy từ config/towers.ts. */
function tower(
  id: TowerId,
  o: Pick<BuildingDef, 'name' | 'description' | 'size' | 'baseCost' | 'baseSeconds' | 'baseDurability' | 'limit'>,
): BuildingDef {
  const t = TOWERS[id];
  return {
    id,
    ...o,
    category: 'defense',
    texture: id,
    tiers: [1, 2, 3, 4, 5].map((n) => `${id}_t${n}`),
    maxLevel: MAX_LEVEL,
    bonuses: (l) => [
      t.everyMs
        ? { key: 'dps', label: 'Sát thương', value: towerDps(id, l), unit: '/giây' }
        : { key: 'hit', label: 'Sát thương khi sập', value: towerDamage(id, l) },
      ...(t.everyMs ? [{ key: 'range', label: 'Tầm bắn', value: t.range, unit: ' ô' as const }] : []),
    ],
    summary: (l) => (t.everyMs ? `${towerDps(id, l)} sát thương/giây · tầm ${t.range.toLocaleString('vi-VN')} ô` : `${towerDamage(id, l)} sát thương khi sập`),
    buyable: true,
  };
}

export const BUILDINGS: Record<BuildingTypeId, BuildingDef> = {
  townhall: {
    id: 'townhall',
    name: 'Nhà chính',
    description: 'Trái tim vương quốc. Cấp Nhà chính quyết định cấp tối đa và số lượng của các công trình khác.',
    category: 'core',
    size: 6,
    texture: 'townhall',
    tiers: ['townhall_t1', 'townhall_t2', 'townhall_t3', 'townhall_t4', 'townhall_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(400, 250, 200, 8),
    baseSeconds: 20,
    baseDurability: 22500,
    limit: () => 1,
    bonuses: (l) => [
      { key: 'maxLevel', label: 'Cấp tối đa công trình khác', value: l },
      { key: 'buildings', label: 'Số công trình được xây', value: totalBuildingLimit(l) },
      { key: 'walls', label: 'Số đoạn tường', value: BUILDINGS.wall.limit(l) },
    ],
    // Nhà chính tiến hóa nhờ việc học: cần cấp người chơi và số câu trả lời đúng.
    evolution: (tier) => {
      const table: Record<number, [number, number]> = { 2: [2, 10], 3: [4, 30], 4: [7, 80], 5: [10, 150] };
      const [playerLevel, correct] = table[tier] ?? [tier * 2, tier * 40];
      return [
        { kind: 'playerLevel', level: playerLevel },
        { kind: 'learningCorrect', count: correct },
      ];
    },
    summary: (l) => `Cho phép công trình khác lên tối đa cấp ${l}`,
    buyable: false,
    legacyIndex: 0,
  },
  house: {
    id: 'house',
    name: 'Nhà dân',
    description: 'Nơi ở của thần dân. Người dân nộp thuế bằng vàng theo thời gian.',
    category: 'resource',
    size: 3,
    texture: 'house',
    tiers: ['house_t1', 'house_t2', 'house_t3', 'house_t4', 'house_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(100, 50, 30, 2),
    baseSeconds: 6,
    baseDurability: 4000,
    limit: (th) => 1 + Math.ceil(th / 3),
    production: produce('gold', 60, 2),
    buyable: true,
    legacyIndex: 1,
  },
  sawmill: {
    id: 'sawmill',
    name: 'Xưởng gỗ',
    description: 'Đốn và xẻ gỗ từ khu rừng quanh vương quốc.',
    category: 'resource',
    size: 4,
    texture: 'sawmill',
    tiers: ['sawmill_t1', 'sawmill_t2', 'sawmill_t3', 'sawmill_t4', 'sawmill_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(120, 20, 40, 2),
    baseSeconds: 10,
    baseDurability: 5000,
    limit: (th) => Math.min(6, Math.ceil(th / 4)),
    production: produce('wood', 90, 2),
    buyable: true,
    legacyIndex: 2,
  },
  quarry: {
    id: 'quarry',
    name: 'Mỏ đá',
    description: 'Khai thác đá để xây tường và nâng cấp công trình.',
    category: 'resource',
    size: 4,
    texture: 'quarry',
    tiers: ['quarry_t1', 'quarry_t2', 'quarry_t3', 'quarry_t4', 'quarry_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(120, 60, 10, 2),
    baseSeconds: 10,
    baseDurability: 6000,
    limit: (th) => Math.min(6, Math.ceil(th / 4)),
    production: produce('stone', 60, 2.3),
    buyable: true,
    legacyIndex: 3,
  },
  goldvault: {
    id: 'goldvault',
    name: 'Kho vàng',
    description: 'Cất giữ vàng của vương quốc. Mỗi cấp Kho vàng tăng vàng nhận được khi học tập.',
    category: 'utility',
    size: 3,
    texture: 'goldvault',
    tiers: ['goldvault_t1', 'goldvault_t2', 'goldvault_t3', 'goldvault_t4', 'goldvault_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(80, 60, 60, 3),
    baseSeconds: 8,
    baseDurability: 9000,
    limit: (th) => Math.min(4, Math.ceil(th / 6)),
    bonuses: (l) => [{ key: 'goldBonus', label: 'Vàng khi học tập', value: 5 * l + 5 * (tierOf(l) - 1), unit: '%' }],
    summary: (l) => `+${5 * l}% vàng khi học tập`,
    buyable: true,
    legacyIndex: 4,
  },
  farm: {
    id: 'farm',
    name: 'Nông trại',
    description: 'Cánh đồng lúa mì và cối xay gió. Bán nông sản để thu vàng.',
    category: 'resource',
    size: 4,
    texture: 'farm',
    tiers: ['farm_t1', 'farm_t2', 'farm_t3', 'farm_t4', 'farm_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(90, 70, 20, 2),
    baseSeconds: 10,
    baseDurability: 4500,
    limit: (th) => Math.min(6, Math.ceil(th / 4)),
    production: produce('gold', 100, 2.2),
    buyable: true,
    legacyIndex: 5,
  },
  academy: {
    id: 'academy',
    name: 'Học viện',
    description: 'Nơi các học giả nghiên cứu. Tăng mọi phần thưởng học tập và tích luỹ tri thức.',
    category: 'utility',
    size: 4,
    texture: 'academy',
    tiers: ['academy_t1', 'academy_t2', 'academy_t3', 'academy_t4', 'academy_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(150, 80, 80, 5),
    baseSeconds: 15,
    baseDurability: 8000,
    limit: () => 1,
    production: produce('knowledge', 2, 3),
    bonuses: (l) => [{ key: 'learnBonus', label: 'Mọi phần thưởng học tập', value: 4 * l + 5 * (tierOf(l) - 1), unit: '%' }],
    summary: (l) => `+${4 * l}% phần thưởng học tập`,
    buyable: true,
    legacyIndex: 6,
  },
  herohall: {
    id: 'herohall',
    name: 'Đại sảnh anh hùng',
    description: 'Nơi chiêu mộ, huấn luyện và nâng bậc cho các vị tướng của vương quốc.',
    category: 'utility',
    size: 4,
    texture: 'herohall',
    tiers: ['herohall_t1', 'herohall_t2', 'herohall_t3', 'herohall_t4', 'herohall_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(200, 120, 120, 6),
    baseSeconds: 15,
    baseDurability: 10000,
    limit: () => 1,
    bonuses: (l) => [
      { key: 'heroSlots', label: 'Ô đội hình tướng', value: tierOf(l) },
      { key: 'heroTierMax', label: 'Bậc thức tỉnh tối đa', value: Math.min(5, tierOf(l) + 1) },
      { key: 'heroLevel', label: 'Giới hạn cấp tướng', value: Math.min(100, (tierOf(l) + 1) * 20) },
    ],
    summary: (l) => `Mở ${tierOf(l)} ô đội hình · Tối đa cấp ${Math.min(100, (tierOf(l) + 1) * 20)}`,
    buyable: true,
    legacyIndex: 7,
  },
  forge: {
    id: 'forge',
    name: 'Lò rèn',
    description: 'Thợ rèn đúc vũ khí và giáp cho quân đoàn. Mỗi cấp Lò rèn làm mọi lính khỏe hơn trong mọi trận.',
    category: 'utility',
    size: 4,
    texture: 'forge',
    tiers: ['forge_t1', 'forge_t2', 'forge_t3', 'forge_t4', 'forge_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(180, 140, 160, 6),
    baseSeconds: 14,
    baseDurability: 9500,
    // Mở khi Nhà chính cấp 3.
    limit: (th) => (th >= 3 ? 1 : 0),
    bonuses: (l) => [{ key: 'troopPower', label: 'Máu, đánh và hồi máu của lính', value: forgePower(l), unit: '%' }],
    summary: (l) => `+${forgePower(l)}% sức mạnh lính`,
    buyable: true,
  },
  barracks: {
    id: 'barracks',
    name: 'Doanh trại',
    description: 'Nơi đóng quân. Mỗi cấp cho mang thêm lính khi đi Đánh làng và mở thêm loại quân công thành.',
    category: 'defense',
    size: 4,
    texture: 'barracks',
    tiers: ['barracks_t1', 'barracks_t2', 'barracks_t3', 'barracks_t4', 'barracks_t5'],
    maxLevel: MAX_LEVEL,
    baseCost: r(120, 100, 60, 3),
    baseSeconds: 10,
    baseDurability: 7000,
    limit: towerLimit(1, 7, 4),
    bonuses: (l) => [{ key: 'space', label: 'Chỗ quân', value: campSpace(l) }],
    summary: (l) => `+${campSpace(l)} chỗ quân khi Đánh làng`,
    buyable: true,
  },
  archertower: tower('archertower', {
    name: 'Tháp Tên',
    description: 'Xạ thủ trên cao bắn nhanh từng kẻ địch, cả quân đi bộ lẫn quân bay.',
    size: 3,
    baseCost: r(110, 90, 40, 2),
    baseSeconds: 10,
    baseDurability: 7200,
    limit: towerLimit(1, 5, 5),
  }),
  cannon: tower('cannon', {
    name: 'Hỏa Pháo',
    description: 'Đạn sắt đánh mạnh vào quân đi bộ. Không bắn được quân bay.',
    size: 3,
    baseCost: r(130, 30, 90, 2),
    baseSeconds: 10,
    baseDurability: 9000,
    limit: towerLimit(1, 5, 5),
  }),
  mortar: tower('mortar', {
    name: 'Máy Ném Đá',
    description: 'Ném đá thật xa, nổ lan vào chỗ đông quân. Kẻ áp sát trong 3 ô thì ném không tới.',
    size: 3,
    baseCost: r(180, 140, 100, 3),
    baseSeconds: 14,
    baseDurability: 7300,
    limit: towerLimit(4, 8, 3),
  }),
  frosttower: tower('frosttower', {
    name: 'Trụ Băng',
    description: 'Phun hơi lạnh làm cả nhóm địch đi chậm lại, để các tháp khác bắn được lâu hơn.',
    size: 2,
    baseCost: r(190, 40, 150, 4),
    baseSeconds: 14,
    baseDurability: 6900,
    limit: towerLimit(6, 8, 3),
  }),
  ballista: tower('ballista', {
    name: 'Nỏ Thần',
    description: 'Mũi tên khổng lồ nhắm vào kẻ nhiều máu nhất trong tầm và xuyên phần lớn giáp.',
    size: 3,
    baseCost: r(240, 180, 90, 4),
    baseSeconds: 16,
    baseDurability: 7800,
    limit: towerLimit(9, 8, 3),
  }),
  thundertower: tower('thundertower', {
    name: 'Tháp Sấm',
    description: 'Phóng sét lan sang những kẻ đứng gần nhau. Tầm ngắn nhưng rất đau.',
    size: 3,
    baseCost: r(260, 80, 200, 5),
    baseSeconds: 18,
    baseDurability: 8100,
    limit: towerLimit(11, 6, 3),
  }),
  spiketrap: tower('spiketrap', {
    name: 'Bẫy Chông',
    description: 'Nằm ẩn dưới đất. Kẻ đi bộ giẫm vào thì chông bật lên đâm cả nhóm. Bẫy tự gài lại sau mỗi trận.',
    size: 1,
    baseCost: r(60, 40, 30, 1),
    baseSeconds: 4,
    baseDurability: 1200,
    limit: (th) => Math.min(12, 1 + Math.ceil(th / 2)),
  }),
  wall: {
    id: 'wall',
    name: 'Tường thành',
    description: 'Chặn quân địch đi bộ khi làng bị đánh. Kéo để đặt nhiều đoạn liên tiếp.',
    category: 'defense',
    size: 1,
    texture: 'wall',
    maxLevel: MAX_LEVEL,
    baseCost: r(10, 0, 15, 0),
    baseSeconds: 0,
    baseDurability: 2200,
    limit: (th) => 20 + 10 * th,
    buyable: true,
  },
};

export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);

/** Thứ tự ảnh trong buildings.png của bản v1. */
export const LEGACY_TYPE_ORDER: BuildingTypeId[] = [
  'townhall',
  'house',
  'sawmill',
  'quarry',
  'goldvault',
  'farm',
  'academy',
  'herohall',
];

export const CATEGORY_LABELS: Record<BuildingCategory, string> = {
  core: 'Trung tâm',
  resource: 'Tài nguyên',
  utility: 'Tiện ích',
  defense: 'Phòng thủ',
};

export function getDef(type: BuildingTypeId): BuildingDef {
  return BUILDINGS[type];
}

// ---------- Hàm dùng chung cho mọi công trình ----------

export function costFor(type: BuildingTypeId, level: number): Resources {
  return levelCost(getDef(type).baseCost, level);
}

export function secondsFor(type: BuildingTypeId, level: number): number {
  const def = getDef(type);
  // Tường cấp 1 đặt ngay, các cấp sau mất thời gian.
  if (def.baseSeconds <= 0) return level <= 1 ? 0 : levelSeconds(2, level);
  return levelSeconds(def.baseSeconds, level);
}

/** Giàn giáo khi đang xây, 5 giai đoạn từ bãi đất trống tới gần xong. */
export const SCAFFOLD_STAGES = ['scaffold_t1', 'scaffold_t2', 'scaffold_t3', 'scaffold_t4', 'scaffold_t5'];

/** Giai đoạn giàn giáo theo tiến độ xây từ 0 đến 1. */
export function scaffoldFor(progress: number): string {
  const n = SCAFFOLD_STAGES.length;
  const i = Math.min(n - 1, Math.max(0, Math.floor(progress * n)));
  return SCAFFOLD_STAGES[i];
}

/** Đường dẫn ảnh của một texture công trình. Tranh mới là WebP, tên tệp ghi trong spriteMeta.json. */
export function buildingImageUrl(key: string): string {
  const meta = (spriteMeta as Record<string, { file?: string }>)[key];
  return `assets/buildings/${meta?.file ?? `${key}.png`}`;
}

/** Texture theo cấp: lấy tranh của bậc hiện tại (Nhà chính có bộ 5 bậc riêng theo nền văn minh nếu có). */
export function textureFor(type: BuildingTypeId, level: number, civ?: CivId | null): string {
  const def = getDef(type);
  if (!def.tiers?.length) return def.texture;
  const tier = tierOf(level);
  const idx = Math.min(tier, def.tiers.length) - 1;
  if (type === 'townhall' && civ && CIVS[civ]?.townhallPrefix) {
    return `${CIVS[civ].townhallPrefix}_t${idx + 1}`;
  }
  return def.tiers[idx];
}

/** Bậc này có tranh riêng không (để giao diện nói rõ khi ngoại hình chưa đổi). */
export function hasTierArt(type: BuildingTypeId, tier: number): boolean {
  // Tường có bộ tranh ghép riêng (world/WallArt.ts), đủ mọi bậc.
  if (type === 'wall') return true;
  const tiers = getDef(type).tiers;
  return !!tiers && tier <= tiers.length;
}

/** Toàn bộ chỉ số của công trình ở một cấp. */
export function statsFor(type: BuildingTypeId, level: number): StatLine[] {
  const def = getDef(type);
  const l = Math.max(1, level);
  const out: StatLine[] = [];
  if (def.production) {
    out.push({ key: 'rate', label: 'Sản lượng', value: def.production.perHour(l), unit: '/giờ', resource: def.production.resource });
    out.push({ key: 'capacity', label: 'Sức chứa', value: def.production.capacity(l), resource: def.production.resource });
  }
  if (def.bonuses) out.push(...def.bonuses(l));
  out.push({ key: 'hp', label: 'Độ bền', value: durability(def.baseDurability, l) });
  return out;
}

/** Điều kiện để đạt cấp `level`. Rỗng nếu không có điều kiện. */
export function requirementsFor(type: BuildingTypeId, level: number): Requirement[] {
  const def = getDef(type);
  const reqs: Requirement[] = [];
  if (type !== 'townhall') reqs.push({ kind: 'building', type: 'townhall', level });
  if (level > 1 && tierRange(tierOf(level)).from === level && def.evolution) reqs.push(...def.evolution(tierOf(level)));
  return reqs;
}
