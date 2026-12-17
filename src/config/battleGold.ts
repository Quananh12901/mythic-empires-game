import type { EnemyType } from './defense';

/**
 * Vàng trong trận ở mọi chế độ (Bảo vệ thành, Tử Thủ, Đấu trường, Lãnh thổ, Viễn chinh, Tháp).
 * Lính và Quân lệnh chỉ mua bằng vàng đào được trong trận, không đụng tài nguyên làng.
 * Công thành dùng LANE trong lane.ts; các chế độ còn lại dùng bảng dưới đây.
 */
export interface BattleEconomy {
  startGold: number;
  /** Vàng tự có mỗi giây. */
  passiveGoldPerSec: number;
  startMiners: number;
  maxMiners: number;
  minerCost: number;
}

/** Bảo vệ thành và Tử Thủ: thợ mỏ đi từ cổng thành ra mỏ cách mép trái 560 (như Công thành). */
export const DEFENSE_ECONOMY: Record<'defense' | 'endless', BattleEconomy> = {
  defense: { startGold: 300, passiveGoldPerSec: 3, startMiners: 2, maxMiners: 5, minerCost: 100 },
  endless: { startGold: 300, passiveGoldPerSec: 3, startMiners: 2, maxMiners: 6, minerCost: 100 },
};

/**
 * Vàng thưởng mỗi quái gục ở Bảo vệ thành và Tử Thủ (nhân thêm hệ số tinh anh).
 * Quái mạnh cho nhiều hơn để hạ trùm là gọi được thêm lính.
 */
export const KILL_GOLD: Record<EnemyType, number> = {
  grunt: 10,
  runner: 8,
  brute: 35,
  salamander: 14,
  golem: 45,
  treantBoss: 150,
  infernoBoss: 200,
};

/**
 * Đấu trường, Lãnh thổ, Viễn chinh, Tháp: sân nhỏ, trận ngắn, tối đa 6 lính.
 * Mỏ nằm ở góc trái sân, thợ mỏ đi một đoạn ngắn nên mỗi chuyến nhanh hơn.
 */
export const ARENA_ECONOMY: BattleEconomy & {
  /** Toạ độ mỏ và chỗ nộp vàng trên sân Đấu trường. */
  mineX: number;
  baseX: number;
  y: number;
  minerLoad: number;
  mineMs: number;
  /** px mỗi ms. */
  minerSpeed: number;
  /** Vàng thưởng mỗi lính hoặc quái địch gục, và mỗi tướng địch gục. */
  killGold: number;
  heroKillGold: number;
} = {
  startGold: 220,
  passiveGoldPerSec: 3,
  startMiners: 2,
  maxMiners: 4,
  minerCost: 100,
  mineX: 170,
  baseX: 40,
  y: 318,
  minerLoad: 20,
  mineMs: 2000,
  minerSpeed: 0.09,
  killGold: 12,
  heroKillGold: 80,
};

/** Giá Quân lệnh bằng vàng trong trận. */
export const WAR_ORDER_GOLD = { ram: 220, fortify: 190, volley: 160, drum: 200 };
