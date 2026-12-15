import { TROOP_MAX_LEVEL, troopDef } from './army';
import { castleStats, type EnemyType } from './defense';

/**
 * Công thành: hai nhà chính ở hai đầu một đường ngang, mỗi bên đào vàng trong trận để mua quân.
 * Không giới hạn thời gian: trận chỉ kết thúc khi một nhà chính bị phá.
 * Toạ độ là đơn vị sân như màn bảo vệ thành (FIELD), nhưng sân dài hơn. Phe ta ở bên trái.
 */
export const SIEGE_FIELD = {
  width: 2600,
  /** Tâm và cổng nhà chính phe ta (giống màn bảo vệ thành để dùng lại ảnh thành). */
  castleX: 140,
  gateX: 250,
  /** Mỏ vàng của mỗi bên, tính từ mép sân của bên đó. */
  mineFromEdge: 560,
};

/** Toạ độ cổng, tâm nhà chính và mỏ vàng của một bên. */
export function siegeSide(side: 'ally' | 'enemy', width = SIEGE_FIELD.width): { castleX: number; gateX: number; mineX: number; dir: 1 | -1 } {
  if (side === 'ally') return { castleX: SIEGE_FIELD.castleX, gateX: SIEGE_FIELD.gateX, mineX: SIEGE_FIELD.mineFromEdge, dir: 1 };
  return { castleX: width - SIEGE_FIELD.castleX, gateX: width - SIEGE_FIELD.gateX, mineX: width - SIEGE_FIELD.mineFromEdge, dir: -1 };
}

export const SIEGE = {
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
};

/** Lệnh chung cho cả quân (không tính thợ mỏ và tướng). */
export type SiegeOrder = 'defend' | 'hold' | 'attack';
export const SIEGE_ORDER_LABEL: Record<SiegeOrder, string> = { defend: 'Phòng thủ', hold: 'Giữ vị trí', attack: 'Tấn công' };

/** Giá mua một lính trong trận, chỉ tính bằng vàng (gỗ, đá quy nửa giá, tri thức 30 vàng). Không đổi theo cấp lính. */
export function siegeTroopCost(kind: number): number {
  const s = troopDef(kind).summon;
  const raw = (s.gold ?? 0) + 0.5 * ((s.wood ?? 0) + (s.stone ?? 0)) + 30 * (s.knowledge ?? 0);
  return Math.round(raw / 5) * 5;
}

/** Giá quái Bóng khi phe địch là quái hoang. */
export const SIEGE_SHADOW_COST: Record<EnemyType, number> = { grunt: 70, runner: 60, brute: 220 };

/** Một loại quân phe địch có thể mua: lính theo mã kind hoặc quái Bóng. */
export type SiegeFoeUnit = { troop: number } | { shadow: EnemyType };

export interface SiegeFoe {
  /** Cấp ô đất (1..100): quyết định cấp lính địch, máu nhà chính địch và tốc độ kiếm vàng của AI. */
  level: number;
  /** Các loại quân AI được mua. */
  roster: SiegeFoeUnit[];
}

/** Cấp lính địch theo cấp ô (1..30). */
export function siegeFoeTroopLevel(level: number): number {
  return Math.max(1, Math.min(TROOP_MAX_LEVEL, Math.round(1 + (Math.max(1, level) - 1) * 0.3)));
}

/** Nhà chính phe địch: máu, phòng thủ và tháp tên tính như Thành chính ở cấp tương ứng với ô. */
export function siegeFoeCastle(level: number): ReturnType<typeof castleStats> {
  return castleStats(Math.max(1, Math.min(25, Math.round(1 + (Math.max(1, level) - 1) / 4))));
}

/** AI phe địch: số thợ mỏ tối đa, hệ số vàng, cỡ quân trước khi kéo đi đánh. */
export function siegeFoeAi(level: number): { maxMiners: number; goldMult: number; attackAt: number } {
  const L = Math.max(1, Math.min(100, level));
  return {
    maxMiners: Math.min(SIEGE.maxMiners, 2 + Math.floor(L / 25)),
    goldMult: 0.8 + L / 200,
    attackAt: Math.min(10, 4 + Math.floor(L / 20)),
  };
}

export function siegeFoeUnitCost(u: SiegeFoeUnit): number {
  return 'troop' in u ? siegeTroopCost(u.troop) : SIEGE_SHADOW_COST[u.shadow];
}

/** Mã kind của thợ mỏ trong DefenseSim (lính 0..19, quái -1, tướng thống lĩnh -2). */
export const MINER_KIND = -3;
