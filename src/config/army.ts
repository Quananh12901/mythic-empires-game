import type { Resources } from '../core/types';
import { CIVS, type CivId } from './civilizations';
import { HEROES, type HeroId } from './heroes';
import { SIEGE_TROOP_DEFS, SIEGE_TROOP_IDS, siegeTroopDef, type SiegeTroopId } from './siegeTroops';

/** Mã ổn định của từng loại lính, dùng làm khoá trong bản lưu. Đừng đổi khi đã phát hành. */
export type TroopId =
  | 'khienhau'
  | 'chienhau'
  | 'daohau'
  | 'linhhau'
  | 'longve'
  | 'longtrao'
  | 'hoalong'
  | 'longphapsu'
  | 'thuanbinh'
  | 'thuongbinh'
  | 'liennothu'
  | 'quansu'
  | 'codahove'
  | 'thongockiem'
  | 'nguyetcungthu'
  | 'tiennuquanghan'
  | 'thetuhophap'
  | 'kiemtu'
  | 'phusu'
  | 'dansu';

/** Chỉ số gốc ở cấp 1. Độc lập với tướng: lính mạnh lên nhờ cấp của chính nó. */
export interface TroopBaseStats {
  hp: number;
  atk: number;
  def: number;
  /** Máu hồi mỗi lần thi triển (Linh Hầu, Quân Sư, Tiên Nữ Quảng Hàn, Đan Sư). */
  heal: number;
}

export interface TroopStats extends TroopBaseStats {
  level: number;
}

export interface TroopDef {
  kind: number;
  id: TroopId | SiegeTroopId;
  /** Nền văn minh. Trong đấu trường, tướng chỉ gọi được lính cùng nền văn minh. Quân công thành không thuộc phe nào (null). */
  civ: CivId | null;
  name: string;
  role: string;
  color: number;
  base: TroopBaseStats;
  /** Giá triệu hồi một lính ở cấp 1. */
  summon: Partial<Resources>;
  /** Tỉ lệ sát thương đỡ thay cho tướng trong đấu trường. */
  guardShare: number;
  /** Lính đỡ đòn: quái ưu tiên đánh nó trong chế độ bảo vệ thành. */
  taunt?: boolean;
  /** Cận chiến hay tầm xa. */
  melee: boolean;
  /** Thời gian lấy đà tới lúc tác động (ms mô phỏng). */
  windupMs: number;
  /** Tổng thời lượng chu kỳ hoạt ảnh hành động 12 khung (ms). */
  actionMs: number;
  /** Hồi chiêu giữa hai lần ra đòn (ms mô phỏng). */
  cooldownMs: number;
  /** Bán kính sát thương lan (chỉ Hỏa Long = 120). */
  aoeRadius?: number;
  /** Thời gian làm yếu địch (chỉ Long Pháp Sư = 2300 ms, còn 75% công). */
  weakenMs?: number;
  /** Bay trên không (chỉ Hỏa Long). */
  flying?: boolean;
}

export const MAX_TROOPS = 6;
export const SUMMON_COOLDOWN_MS = 2000;
export const WEAKEN_ATK_MULT = 0.75;

/** Cấp tối đa của mỗi loại lính. */
export const TROOP_MAX_LEVEL = 30;
/** Mỗi cấp cộng thêm 12% chỉ số gốc (cấp 30 gấp 4,48 lần cấp 1). */
export const TROOP_GROWTH_PER_LEVEL = 0.12;
/** Mỗi cấp giá triệu hồi tăng 8%. */
export const SUMMON_COST_GROWTH = 0.08;

export const TROOP_DEFS: readonly TroopDef[] = [
  {
    kind: 0,
    id: 'khienhau',
    civ: 'hoaquason',
    name: 'Khiên Hầu',
    role: 'Đỡ đòn',
    color: 0xffcc66,
    base: { hp: 560, atk: 24, def: 40, heal: 0 },
    summon: { gold: 60, wood: 40 },
    guardShare: 0.5,
    taunt: true,
    melee: true,
    windupMs: 340,
    actionMs: 580,
    cooldownMs: 1400,
  },
  {
    kind: 1,
    id: 'chienhau',
    civ: 'hoaquason',
    name: 'Chiến Hầu',
    role: 'Vung gậy',
    color: 0xffeb90,
    base: { hp: 320, atk: 46, def: 18, heal: 0 },
    summon: { gold: 70, wood: 20 },
    guardShare: 0.2,
    melee: true,
    windupMs: 340,
    actionMs: 580,
    cooldownMs: 1400,
  },
  {
    kind: 2,
    id: 'daohau',
    civ: 'hoaquason',
    name: 'Đào Hầu',
    role: 'Ném đào',
    color: 0xff88ac,
    base: { hp: 230, atk: 36, def: 8, heal: 0 },
    summon: { gold: 70, wood: 30 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 600,
    cooldownMs: 1400,
  },
  {
    kind: 3,
    id: 'linhhau',
    civ: 'hoaquason',
    name: 'Linh Hầu',
    role: 'Hồi máu',
    color: 0x64ffab,
    base: { hp: 240, atk: 0, def: 10, heal: 60 },
    summon: { gold: 80, knowledge: 1 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 2400,
  },
  {
    kind: 4,
    id: 'longve',
    civ: 'longtoc',
    name: 'Long Vệ',
    role: 'Đỡ đòn',
    color: 0xef6343,
    base: { hp: 600, atk: 22, def: 44, heal: 0 },
    summon: { gold: 60, stone: 40 },
    guardShare: 0.5,
    taunt: true,
    melee: true,
    windupMs: 340,
    actionMs: 580,
    cooldownMs: 1400,
  },
  {
    kind: 5,
    id: 'longtrao',
    civ: 'longtoc',
    name: 'Long Trảo',
    role: 'Tốc kích',
    color: 0xff4444,
    base: { hp: 300, atk: 28, def: 16, heal: 0 },
    summon: { gold: 70, stone: 20 },
    guardShare: 0.2,
    melee: true,
    windupMs: 340,
    actionMs: 560,
    cooldownMs: 760,
  },
  {
    kind: 6,
    id: 'hoalong',
    civ: 'longtoc',
    name: 'Hỏa Long',
    role: 'Phun lửa',
    color: 0xff9922,
    base: { hp: 260, atk: 34, def: 10, heal: 0 },
    summon: { gold: 90, stone: 30 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 1400,
    aoeRadius: 120,
    flying: true,
  },
  {
    kind: 7,
    id: 'longphapsu',
    civ: 'longtoc',
    name: 'Long Pháp Sư',
    role: 'Làm yếu',
    color: 0xed66ff,
    base: { hp: 230, atk: 30, def: 8, heal: 0 },
    summon: { gold: 80, knowledge: 1 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 1400,
    weakenMs: 2300,
  },
  {
    kind: 8,
    id: 'thuanbinh',
    civ: 'tamquoc',
    name: 'Thuẫn Binh',
    role: 'Đỡ đòn',
    color: 0xc8322b,
    base: { hp: 610, atk: 24, def: 46, heal: 0 },
    summon: { gold: 60, stone: 40 },
    guardShare: 0.5,
    taunt: true,
    melee: true,
    windupMs: 340,
    actionMs: 580,
    cooldownMs: 1400,
  },
  {
    kind: 9,
    id: 'thuongbinh',
    civ: 'tamquoc',
    name: 'Trường Thương',
    role: 'Đột kích',
    color: 0xe85a3c,
    base: { hp: 330, atk: 47, def: 19, heal: 0 },
    summon: { gold: 70, stone: 25 },
    guardShare: 0.2,
    melee: true,
    windupMs: 320,
    actionMs: 560,
    cooldownMs: 1120,
  },
  {
    kind: 10,
    id: 'liennothu',
    civ: 'tamquoc',
    name: 'Liên Nỏ Thủ',
    role: 'Bắn nỏ',
    color: 0xf09236,
    base: { hp: 235, atk: 38, def: 10, heal: 0 },
    summon: { gold: 75, stone: 30 },
    guardShare: 0.2,
    melee: false,
    windupMs: 320,
    actionMs: 580,
    cooldownMs: 1260,
  },
  {
    kind: 11,
    id: 'quansu',
    civ: 'tamquoc',
    name: 'Quân Sư',
    role: 'Hồi máu',
    color: 0x62e6a4,
    base: { hp: 245, atk: 0, def: 11, heal: 64 },
    summon: { gold: 80, knowledge: 1 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 2350,
  },
  {
    kind: 12,
    id: 'codahove',
    civ: 'nguyettoc',
    name: 'Cổ Đa Hộ Vệ',
    role: 'Đỡ đòn',
    color: 0x4fd1c5,
    base: { hp: 640, atk: 23, def: 48, heal: 0 },
    summon: { gold: 65, wood: 40 },
    guardShare: 0.52,
    taunt: true,
    melee: true,
    windupMs: 340,
    actionMs: 580,
    cooldownMs: 1420,
  },
  {
    kind: 13,
    id: 'thongockiem',
    civ: 'nguyettoc',
    name: 'Thỏ Ngọc Kiếm Sĩ',
    role: 'Tốc kiếm',
    color: 0x8ef6e4,
    base: { hp: 295, atk: 32, def: 15, heal: 0 },
    summon: { gold: 70, wood: 20 },
    guardShare: 0.2,
    melee: true,
    windupMs: 250,
    actionMs: 480,
    cooldownMs: 720,
  },
  {
    kind: 14,
    id: 'nguyetcungthu',
    civ: 'nguyettoc',
    name: 'Nguyệt Cung Thủ',
    role: 'Tên ánh trăng',
    color: 0x63e2ff,
    base: { hp: 235, atk: 39, def: 9, heal: 0 },
    summon: { gold: 75, wood: 30 },
    guardShare: 0.2,
    melee: false,
    windupMs: 320,
    actionMs: 580,
    cooldownMs: 1300,
  },
  {
    kind: 15,
    id: 'tiennuquanghan',
    civ: 'nguyettoc',
    name: 'Tiên Nữ Quảng Hàn',
    role: 'Pháp sư & hồi máu',
    color: 0xb6fff4,
    base: { hp: 250, atk: 26, def: 11, heal: 36 },
    summon: { gold: 85, knowledge: 1 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 1650,
  },
  {
    kind: 16,
    id: 'thetuhophap',
    civ: 'hoangco',
    name: 'Thể Tu Hộ Pháp',
    role: 'Đỡ đòn',
    color: 0xd4a62a,
    base: { hp: 660, atk: 24, def: 47, heal: 0 },
    summon: { gold: 65, stone: 40 },
    guardShare: 0.52,
    taunt: true,
    melee: true,
    windupMs: 360,
    actionMs: 600,
    cooldownMs: 1450,
  },
  {
    kind: 17,
    id: 'kiemtu',
    civ: 'hoangco',
    name: 'Kiếm Tu',
    role: 'Kiếm khí',
    color: 0xf0d27a,
    base: { hp: 300, atk: 33, def: 15, heal: 0 },
    summon: { gold: 70, stone: 20 },
    guardShare: 0.2,
    melee: true,
    windupMs: 250,
    actionMs: 480,
    cooldownMs: 740,
  },
  {
    kind: 18,
    id: 'phusu',
    civ: 'hoangco',
    name: 'Phù Sư',
    role: 'Phóng bùa',
    color: 0xffb347,
    base: { hp: 230, atk: 40, def: 9, heal: 0 },
    summon: { gold: 75, stone: 30 },
    guardShare: 0.2,
    melee: false,
    windupMs: 330,
    actionMs: 600,
    cooldownMs: 1320,
  },
  {
    kind: 19,
    id: 'dansu',
    civ: 'hoangco',
    name: 'Đan Sư',
    role: 'Luyện đan hồi máu',
    color: 0xffe08a,
    base: { hp: 255, atk: 24, def: 12, heal: 37 },
    summon: { gold: 85, knowledge: 1 },
    guardShare: 0.2,
    melee: false,
    windupMs: 340,
    actionMs: 620,
    cooldownMs: 1650,
  },
];

/** Lính của năm phe, theo mã kind 0..19. */
export const TROOP_IDS = TROOP_DEFS.map((d) => d.id) as readonly TroopId[];
/** Mọi loại lính có cấp trong bản lưu: lính của năm phe rồi tới quân công thành (kind 20 trở đi). */
export const ALL_TROOP_DEFS: readonly TroopDef[] = [...TROOP_DEFS, ...SIEGE_TROOP_DEFS];
export const ALL_TROOP_IDS: readonly (TroopId | SiegeTroopId)[] = [...TROOP_IDS, ...SIEGE_TROOP_IDS];

const clampLevel = (level: number) => Math.min(TROOP_MAX_LEVEL, Math.max(1, Math.floor(level) || 1));
const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
const round10 = (v: number) => Math.max(10, Math.round(v / 10) * 10);

/** Chỉ số của một lính ở cấp cho trước. `powerPct` là phần trăm cộng thêm từ Lò rèn (không đổi phòng thủ). */
export function troopStats(kind: number, level: number, powerPct = 0): TroopStats {
  const def = troopDef(kind);
  const lv = clampLevel(level);
  const m = 1 + TROOP_GROWTH_PER_LEVEL * (lv - 1);
  const p = 1 + Math.max(0, powerPct) / 100;
  return {
    level: lv,
    hp: Math.round(def.base.hp * m * p),
    atk: Math.round(def.base.atk * m * p),
    def: Math.round(def.base.def * m),
    heal: Math.round(def.base.heal * m * p),
  };
}

/** Giá triệu hồi một lính. Tri thức giữ nguyên, các tài nguyên khác tăng nhẹ theo cấp. */
export function troopSummonCost(kind: number, level: number): Partial<Resources> {
  const lv = clampLevel(level);
  const m = 1 + SUMMON_COST_GROWTH * (lv - 1);
  const out: Partial<Resources> = {};
  for (const [k, v] of Object.entries(troopDef(kind).summon) as [keyof Resources, number][]) {
    out[k] = k === 'knowledge' ? v : round5(v * m);
  }
  return out;
}

/**
 * Giá nâng từ `level` lên `level + 1`. Tài nguyên phụ lấy theo nền văn minh; từ cấp 4 cần thêm tri thức.
 * Trả null khi đã tối đa.
 */
export function troopUpgradeCost(kind: number, level: number): Partial<Resources> | null {
  const lv = clampLevel(level);
  if (lv >= TROOP_MAX_LEVEL) return null;
  const def = troopDef(kind);
  const cost: Partial<Resources> = { gold: round10(120 * lv ** 1.2) };
  cost[def.civ ? CIVS[def.civ].troopResource : siegeTroopDef(kind)!.resource] = round10(60 * lv ** 1.2);
  const knowledge = Math.floor(lv / 4);
  if (knowledge) cost.knowledge = knowledge;
  return cost;
}

export function troopDef(kind: number): TroopDef {
  const d = TROOP_DEFS[kind] ?? siegeTroopDef(kind);
  if (!d) throw new Error(`Không có quân đoàn mã ${kind}`);
  return d;
}

/** Lính tướng gọi được: lính cùng nền văn minh với tướng. */
export function factionTroops(heroId: HeroId): TroopDef[] {
  return civTroops(HEROES[heroId].civ);
}

export function civTroops(civ: CivId): TroopDef[] {
  return TROOP_DEFS.filter((d) => d.civ === civ);
}

/** Chọn chỉ số khung trong tấm 28 khung (0..7 đứng, 8..15 chạy/bay, 16..27 hành động 12 khung). */
export function pickTroopFrame(
  u: { id: number; kind: number; born: number; actionStart: number; actionEnd: number; moving: boolean },
  t: number,
): number {
  if (t >= u.actionStart && t < u.actionEnd) {
    const def = troopDef(u.kind);
    const elapsed = t - u.actionStart;
    if (elapsed < def.windupMs) {
      const sub = Math.min(6, Math.floor((elapsed / Math.max(1, def.windupMs)) * 6.5));
      return 16 + sub;
    }
    const after = elapsed - def.windupMs;
    const rem = Math.max(1, def.actionMs - def.windupMs);
    const sub = 6 + Math.min(5, Math.floor((after / rem) * 6));
    return 16 + sub;
  }
  const phaseOffset = u.id * 97;
  if (u.moving) return 8 + (Math.floor((t - u.born + phaseOffset) / 80) % 8);
  return Math.floor((t - u.born + phaseOffset) / 112) % 8;
}
