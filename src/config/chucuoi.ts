/**
 * Thông số kỹ năng và Lãnh Địa Mặt Trăng riêng cho Chú Cuội (nền văn minh Nguyệt Tộc).
 * Hoàn toàn độc lập: cơ chế tốc chạy, sóng trăng làm chậm và chuyển cảnh Lãnh Địa Mặt Trăng 15 giây.
 *
 * Bố cục sprite sheet:
 * - t1..t5 (4×3): Hàng 0 = Idle (0..3), Hàng 1 = Run (4..7), Hàng 2 = Đánh thường (8..11)
 * - skills (4×3):
 *   - Hàng 0 (0..3) = Chiêu 1: Nguyệt Ảnh Lướt (lướt nhanh chém Nguyệt Phủ + tăng tốc chạy ngắn)
 *   - Hàng 1 (4..7) = Chiêu 2: Trảm Cành Đa (phóng sóng ánh trăng lá đa hình quạt + làm chậm địch)
 *   - Hàng 2 (8..11) = Chiêu 3 (Tuyệt kỹ): Cây Đa Lên Trăng (bay lơ lửng + mở Lãnh Địa Mặt Trăng 15 giây)
 */

export const CHUCUOI_TUNING = {
  scale: {
    arena: 0.455,
    defense: 0.42,
    village: 0.168,
  },
  /** Đánh thường: Nguyệt Phủ (hàng 2 của t1..t5, khung 8..11). */
  basic: {
    duration: 520,
    hitAt: 290,
    mult: 1.02,
  },
  /** Chiêu 1: Nguyệt Ảnh Lướt (skills hàng 0, khung 0..3). Bấm chủ động phím 1. */
  nguyetanh: {
    cost: 0,
    cooldown: 4000,
    duration: 540,
    dashStart: 80,
    dashEnd: 380,
    hitAt: 310,
    dashDist: 215,
    corridorHalfY: 56,
    mult: 1.95,
    hasteMs: 3500,
    hasteMult: 1.4,
    /** Đòn đánh thường đầu tiên trong empoweredMs sau khi lướt mạnh thêm empoweredBonus. */
    empoweredMs: 3500,
    empoweredBonus: 0.5,
    energyGain: 10,
  },
  /** Chiêu 2: Trảm Cành Đa (skills hàng 1, khung 4..7). Bấm chủ động phím 2. */
  tramcanhda: {
    cost: 0,
    cooldown: 7500,
    duration: 700,
    slashAt: 330,
    hitAt: 390,
    fanRange: 410,
    fanNearHalfY: 52,
    fanFarHalfY: 135,
    mult: 2.76,
    slowMs: 3500,
    slowFactor: 0.6,
    energyGain: 12,
  },
  /** Nội tại cấp 41: Hơi Thở Cây Đa — giảm sát thương nhận và mỗi đòn đánh thứ 3 tự hồi máu nhẹ. */
  hoithocayda: {
    dmgReduce: 0.12,
    everyHits: 3,
    healPct: 0.035,
  },
  /**
   * Chiêu 3 (Tuyệt kỹ): Cây Đa Lên Trăng (skills hàng 2, khung 8..11) — Lãnh Địa Mặt Trăng 15 giây.
   * - Địch: giảm 35% tốc chạy & tốc đánh, lơ lửng nhẹ và chịu sát thương ánh trăng mỗi giây.
   * - Đồng minh (Chú Cuội + quân đoàn): hồi máu mỗi giây + tăng 25% tốc đánh.
   */
  caydalentrang: {
    cost: 50,
    /** Phải dài hơn hẳn domainDuration: trước đây 14 giây nên lãnh địa phủ liên tục và Chú Cuội gần như bất tử. */
    cooldown: 26000,
    castDuration: 1160,
    ascendStartAt: 420,
    domainDuration: 15000,
    fadeMs: 600,
    liftPx: 46,
    openBurstMult: 1.85,
    tickEveryMs: 1000,
    ticks: 15,
    enemyMoveMult: 0.65,
    enemyAtkSpeedMult: 0.65,
    moonDotMult: 0.42,
    allyAspdBonus: 0.25,
    heroHealPctPerSec: 0.03,
    troopHealPctPerSec: 0.06,
  },
  /** Nội tại cấp 100: Quảng Hàn Thần Uy — tăng sát thương lên mục tiêu chậm / trong Lãnh Địa Mặt Trăng. */
  quanghan: {
    moonBonus: 0.22,
  },
} as const;

/** Độ cao bay lơ lửng của Chú Cuội trong hoạt ảnh thi triển Cây Đa Lên Trăng. */
export function chucuoiAscendLift(elapsedMs: number): number {
  const { castDuration, liftPx } = CHUCUOI_TUNING.caydalentrang;
  if (elapsedMs <= 120 || elapsedMs >= castDuration) return 0;
  const u = (elapsedMs - 120) / (castDuration - 120);
  return Math.sin(u * Math.PI) * liftPx;
}
