import type { Resources } from '../core/types';
import { CIVS, type CivId } from './civilizations';
import { HEROES, type HeroId } from './heroes';

/** Mã ổn định của từng loại lính, dùng làm khoá trong bản lưu. Đừng đổi khi đã phát hành. */
export type TroopId = 'khienhau' | 'chienhau' | 'daohau' | 'linhhau' | 'longve' | 'longtrao' | 'hoalong' | 'longphapsu';

/** Chỉ số gốc ở cấp 1. Độc lập với tướng: lính mạnh lên nhờ cấp của chính nó. */
export interface TroopBaseStats {
  hp: number;
  atk: number;
  def: number;
  /** Máu hồi mỗi lần thi triển (chỉ Linh Hầu). */
  heal: number;
}

export interface TroopStats extends TroopBaseStats {
  level: number;
}

export interface TroopDef {
  kind: number;
  id: TroopId;
  /** Nền văn minh. Trong đấu trường, tướng chỉ gọi được lính cùng nền văn minh. */
  civ: CivId;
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
];

export const TROOP_IDS: readonly TroopId[] = TROOP_DEFS.map((d) => d.id);

const clampLevel = (level: number) => Math.min(TROOP_MAX_LEVEL, Math.max(1, Math.floor(level) || 1));
const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
const round10 = (v: number) => Math.max(10, Math.round(v / 10) * 10);

/** Chỉ số của một lính ở cấp cho trước. */
export function troopStats(kind: number, level: number): TroopStats {
  const def = troopDef(kind);
  const lv = clampLevel(level);
  const m = 1 + TROOP_GROWTH_PER_LEVEL * (lv - 1);
  return {
    level: lv,
    hp: Math.round(def.base.hp * m),
    atk: Math.round(def.base.atk * m),
    def: Math.round(def.base.def * m),
    heal: Math.round(def.base.heal * m),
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
 * Giá nâng từ `level` lên `level + 1`. Hầu binh tốn gỗ, Long binh tốn đá; từ cấp 4 cần thêm tri thức.
 * Trả null khi đã tối đa.
 */
export function troopUpgradeCost(kind: number, level: number): Partial<Resources> | null {
  const lv = clampLevel(level);
  if (lv >= TROOP_MAX_LEVEL) return null;
  const def = troopDef(kind);
  const cost: Partial<Resources> = { gold: round10(120 * lv ** 1.2) };
  cost[CIVS[def.civ].troopResource] = round10(60 * lv ** 1.2);
  const knowledge = Math.floor(lv / 4);
  if (knowledge) cost.knowledge = knowledge;
  return cost;
}

export function troopDef(kind: number): TroopDef {
  const d = TROOP_DEFS[kind];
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
