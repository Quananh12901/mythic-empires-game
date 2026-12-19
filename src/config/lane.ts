import { civTroops, TROOP_MAX_LEVEL, troopDef } from './army';
import type { CivId } from './civilizations';
import { castleStats, type EnemyType } from './defense';
import type { HeroId } from './heroes';
import type { ShikigamiId } from './megumi';
import { CIV_SIEGE_HERO } from './siegeCivs';

/**
 * Công thành: hai nhà chính ở hai đầu một đường ngang, mỗi bên đào vàng trong trận để mua quân.
 * Không giới hạn thời gian: trận chỉ kết thúc khi một nhà chính bị phá.
 * Toạ độ là đơn vị sân như màn bảo vệ thành (FIELD), nhưng sân dài hơn. Phe ta ở bên trái.
 */
export const LANE_FIELD = {
  width: 2600,
  /** Tâm và cổng nhà chính phe ta (giống màn bảo vệ thành để dùng lại ảnh thành). */
  castleX: 140,
  gateX: 250,
  /** Mỏ vàng của mỗi bên, tính từ mép sân của bên đó. */
  mineFromEdge: 560,
};

/** Toạ độ cổng, tâm nhà chính và mỏ vàng của một bên. */
export function laneSide(side: 'ally' | 'enemy', width = LANE_FIELD.width): { castleX: number; gateX: number; mineX: number; dir: 1 | -1 } {
  if (side === 'ally') return { castleX: LANE_FIELD.castleX, gateX: LANE_FIELD.gateX, mineX: LANE_FIELD.mineFromEdge, dir: 1 };
  return { castleX: width - LANE_FIELD.castleX, gateX: width - LANE_FIELD.gateX, mineX: width - LANE_FIELD.mineFromEdge, dir: -1 };
}

export const LANE = {
  startGold: 250,
  /** Vàng tự có mỗi giây (thuế), để bên mất hết thợ mỏ vẫn gượng dậy được. */
  passiveGoldPerSec: 2,
  startMiners: 2,
  maxMiners: 6,
  minerCost: 100,
  /** Mỗi chuyến thợ mỏ mang về chừng này vàng. */
  minerLoad: 30,
  /** Thời gian đào một chuyến (ms mô phỏng). */
  mineMs: 2200,
  /** px mỗi ms. */
  minerSpeed: 0.11,
  minerHp: 260,
  minerDef: 6,
  /** Số lính chiến tối đa mỗi bên (không tính thợ mỏ và tướng). */
  maxArmy: 14,
  summonCooldownMs: 900,
  /** Lính phe ta đi trước cổng chừng này khi Phòng thủ. */
  defendRallyPx: 170,
  /** Khi Phòng thủ, chỉ đánh kẻ địch đã vào trong chừng này tính từ cổng. */
  defendZonePx: 700,
  /** Tầm để ý kẻ địch khi Giữ vị trí và khi Tấn công. */
  holdAggroPx: 260,
  attackAggroPx: 320,
  /** Tướng đứng yên (không bấm di chuyển) thì tự đánh kẻ địch trong tầm đánh cộng thêm chừng này. */
  commanderEngagePx: 140,
  /** AI phe địch suy nghĩ mỗi chừng này ms. */
  foeThinkMs: 1000,
  /** Trụ Hộ Thành của phe địch (Công Thành Chiến): cách mép phải sân chừng này. */
  towerFromEdge: 900,
  /** Máu trụ so với máu nhà chính địch. */
  towerHpRatio: 0.55,
  /** Tầm bắn và nhịp bắn tên của trụ. */
  towerRange: 470,
  towerArrowMs: 1150,
  /** Trụ còn đứng thì nhà chính địch chỉ nhận chừng này phần sát thương. */
  towerShieldTake: 0.35,
  /** Nửa bề ngang thân trụ trên sân (px): đứng sát mép trụ là đánh tới, khỏi phải chui vào giữa trụ. */
  towerHalfWidth: 100,
  /** Sức đánh công trình của kỹ năng 1, 2, 3 ở tướng 3 chiêu (nhân với sức đánh tướng). */
  skillStructMult: [1.5, 2, 3] as const,
};

/** Lệnh chung cho cả quân (không tính thợ mỏ và tướng). */
export type LaneOrder = 'defend' | 'hold' | 'attack';
export const LANE_ORDER_LABEL: Record<LaneOrder, string> = { defend: 'Phòng thủ', hold: 'Giữ vị trí', attack: 'Tấn công' };

/** Giá mua một lính trong trận, chỉ tính bằng vàng (gỗ, đá quy nửa giá, tri thức 30 vàng). Không đổi theo cấp lính. */
export function laneTroopCost(kind: number): number {
  const s = troopDef(kind).summon;
  const raw = (s.gold ?? 0) + 0.5 * ((s.wood ?? 0) + (s.stone ?? 0)) + 30 * (s.knowledge ?? 0);
  return Math.round(raw / 5) * 5;
}

/** Quái Bóng phe địch có thể mua. */
export type LaneShadow = Extract<EnemyType, 'grunt' | 'runner' | 'brute'>;

/** Giá quái Bóng khi phe địch là quái hoang. */
export const LANE_SHADOW_COST: Record<LaneShadow, number> = { grunt: 70, runner: 60, brute: 220 };

/** Một loại quân phe địch có thể mua: lính theo mã kind hoặc quái Bóng. */
export type LaneFoeUnit = { troop: number } | { shadow: LaneShadow };

export interface LaneFoe {
  /** Cấp ô đất (1..100): quyết định cấp lính địch, máu nhà chính địch và tốc độ kiếm vàng của AI. */
  level: number;
  /** Các loại quân AI được mua. */
  roster: LaneFoeUnit[];
  /** Có Trụ Hộ Thành giữa đường: bắn tên vào quân ta và che chắn nhà chính địch tới khi bị phá. */
  tower?: boolean;
  /** Tướng trấn thủ ra trận giữ nhà chính địch: đứng trước cổng, đánh quân ta tới gần, gục thì hồi sinh. */
  guards?: { heroId: HeroId; level: number; x?: number; y?: number }[];
  /** Trụ Hộ Thành cách mép sân phía địch chừng này (mặc định LANE.towerFromEdge). */
  towerFromEdge?: number;
  /** Đấu người chơi: bên thủ dùng đúng cấp của người đó, có lính đứng sẵn theo trận hình và trận có giới hạn giờ. */
  pvp?: {
    castleLevel: number;
    /** Cấp lính theo mã kind. */
    troopLevels: Record<number, number>;
    troopPower: number;
    /** Thức thần mà Megumi của người thủ đã thu phục. Thiếu thì chỉ có Ngọc Khuyển. */
    shikigami?: ShikigamiId[];
    garrison: { kind: number; x: number; y: number }[];
    timeLimitMs: number;
  };
}

/** Thứ tự chọn thêm tướng trấn thủ sau tướng của phe. */
const GUARD_POOL: HeroId[] = ['lubu', 'kael', 'chucuoi', 'wukong', 'diepham', 'vanlong'];

/** Tướng trấn thủ của pháo đài: 1 tướng ở pháo đài nhỏ, 2 ở pháo đài vừa, 3 ở pháo đài lớn; tướng đầu là tướng của phe. */
export function laneFoeGuards(level: number, power: number, civ: CivId | null): { heroId: HeroId; level: number }[] {
  const n = power <= 3 ? 1 : power <= 8 ? 2 : 3;
  const lv = Math.max(1, Math.min(120, Math.round(level)));
  const first: HeroId = civ ? CIV_SIEGE_HERO[civ] : GUARD_POOL[Math.max(0, Math.round(level)) % GUARD_POOL.length];
  const rest = GUARD_POOL.filter((h) => h !== first);
  const start = Math.max(0, Math.round(power)) % rest.length;
  const picks = [first, ...[...rest.slice(start), ...rest.slice(0, start)].slice(0, n - 1)];
  return picks.map((heroId) => ({ heroId, level: lv }));
}

/** Cấp lính địch theo cấp ô (1..30). */
export function laneFoeTroopLevel(level: number): number {
  return Math.max(1, Math.min(TROOP_MAX_LEVEL, Math.round(1 + (Math.max(1, level) - 1) * 0.3)));
}

/** Nhà chính phe địch: máu, phòng thủ và tháp tên tính như Thành chính ở cấp tương ứng với ô. */
export function laneFoeCastle(level: number): ReturnType<typeof castleStats> {
  return castleStats(Math.max(1, Math.min(25, Math.round(1 + (Math.max(1, level) - 1) / 4))));
}

/** AI phe địch: số thợ mỏ tối đa, hệ số vàng, cỡ quân trước khi kéo đi đánh. */
export function laneFoeAi(level: number): { maxMiners: number; goldMult: number; attackAt: number } {
  const L = Math.max(1, Math.min(100, level));
  return {
    maxMiners: Math.min(LANE.maxMiners, 2 + Math.floor(L / 25)),
    goldMult: 0.8 + L / 200,
    attackAt: Math.min(10, 4 + Math.floor(L / 20)),
  };
}

export function laneFoeUnitCost(u: LaneFoeUnit): number {
  return 'troop' in u ? laneTroopCost(u.troop) : LANE_SHADOW_COST[u.shadow];
}

/** Mã kind của thợ mỏ trong DefenseSim (lính 0..19, quái -1, tướng thống lĩnh -2). */
export const MINER_KIND = -4;

/**
 * Phe địch của một pháo đài Công Thành Chiến.
 * `level` là cấp đề xuất của pháo đài (55..100), `power` là bậc khó (pháo đài Hắc Ám 1..15) quyết định số loại quân.
 * `civ` bỏ trống là Quân Hắc Ám (quái Bóng); có thì dùng lính của nền văn minh đó.
 */
export function laneFoeOfSiege(level: number, power: number, civ: CivId | null): LaneFoe {
  const n = power <= 3 ? 2 : power <= 8 ? 3 : 4;
  const lv = Math.max(1, Math.min(100, Math.round(level)));
  if (!civ) {
    const shadows: LaneFoeUnit[] = [{ shadow: 'grunt' }, { shadow: 'runner' }, { shadow: 'brute' }];
    return { level: lv, roster: shadows.slice(0, Math.min(3, n)), tower: true, guards: laneFoeGuards(level, power, civ) };
  }
  // Bốn loại lính mỗi phe theo thứ tự: đỡ đòn, cận chiến, đánh xa, hỗ trợ.
  const kinds = civTroops(civ).map((d) => d.kind);
  const picks = n === 2 ? [kinds[1], kinds[2]] : n === 3 ? [kinds[0], kinds[1], kinds[2]] : kinds;
  return { level: lv, roster: picks.filter((k) => k !== undefined).map((troop) => ({ troop })), tower: true, guards: laneFoeGuards(level, power, civ) };
}
