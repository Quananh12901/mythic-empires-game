/**
 * Thông số kỹ năng và nhịp khung hình riêng cho Chiến Thần Lữ Bố (nền văn minh Tam Quốc).
 * Hoàn toàn độc lập: không dùng phân thân, lốc xoay hay Cân Đẩu Vân.
 *
 * Bố cục sprite sheet:
 * - t1..t5 (4×3): Hàng 0 = Idle (0..3), Hàng 1 = Run (4..7), Hàng 2 = Đánh thường (8..11)
 * - skills (4×3):
 *   - Hàng 0 (0..3) = Chiêu 1: Xích Thố Đột Kích (lao nhanh đâm xuyên Phương Thiên Họa Kích + đẩy lùi)
 *   - Hàng 1 (4..7) = Chiêu 2: Bá Vương Trảm (đứng trụ vung kích phóng sóng trăng khuyết lửa + thiêu đốt)
 *   - Hàng 2 (8..11) = Chiêu 3 (Tuyệt kỹ): Ma Thần Giáng Thế (tụ hắc-huyết khí -> nhảy cao -> nện xuống gây choáng)
 */

export const LUBU_TUNING = {
  scale: {
    arena: 0.465,
    defense: 0.43,
    village: 0.172,
  },
  /** Đánh thường: Phương Thiên Họa Kích (hàng 2 của t1..t5, khung 8..11). */
  basic: {
    duration: 540,
    hitAt: 310,
    mult: 1.08,
  },
  /** Chiêu 1: Xích Thố Đột Kích (skills hàng 0, khung 0..3). Bấm chủ động phím 1. */
  xichtho: {
    cost: 0,
    cooldown: 4000,
    duration: 560,
    dashStart: 90,
    dashEnd: 410,
    hitAt: 330,
    dashDist: 230,
    corridorHalfY: 58,
    mult: 2.58,
    knockbackPx: 52,
    energyGain: 10,
  },
  /** Chiêu 2: Bá Vương Trảm (skills hàng 1, khung 4..7). Bấm chủ động phím 2. */
  bavuong: {
    cost: 0,
    cooldown: 7500,
    duration: 720,
    slashAt: 340,
    hitAt: 400,
    waveRange: 430,
    waveHalfY: 96,
    mult: 2.55,
    burnDuration: 6000,
    burnTickMs: 1000,
    burnMultPerTick: 0.5,
    energyGain: 12,
  },
  /** Nội tại cấp 41: Chiến Thần Giáp — bật khiên hắc hỏa khi máu thấp. */
  chienthan: {
    hpThreshold: 0.65,
    shieldPct: 0.2,
    duration: 5500,
    cooldown: 15000,
  },
  /** Chiêu 3 (Tuyệt kỹ): Ma Thần Giáng Thế (skills hàng 2, khung 8..11). Bấm chủ động phím 3. */
  mathan: {
    cost: 50,
    cooldown: 12000,
    duration: 1120,
    chargeEnd: 300,
    leapPeakAt: 500,
    slamAt: 700,
    maxLeapDist: 340,
    liftPx: 118,
    radius: 215,
    mult: 4.35,
    stunMs: 2200,
  },
  /** Nội tại cấp 81: Sát Thần Chiến Ý — mỗi lần hạ một kẻ địch hồi năng lượng và tăng công, cộng dồn tới maxStacks. */
  satthan: {
    energyPerKill: 10,
    atkPerStack: 0.05,
    maxStacks: 5,
  },
  /** Nội tại cấp 100: Vô Song Bá Khí — xuyên phòng thủ và tăng sát thương lên mục tiêu cháy/choáng. */
  vosong: {
    armorIgnore: 0.22,
    debuffBonus: 0.2,
  },
} as const;

/** Tính độ cao nhảy của Lữ Bố theo thời gian trong tuyệt kỹ Ma Thần Giáng Thế. */
export function lubuLeapLift(elapsedMs: number): number {
  const { chargeEnd, slamAt, liftPx } = LUBU_TUNING.mathan;
  if (elapsedMs <= chargeEnd || elapsedMs >= slamAt) return 0;
  const u = (elapsedMs - chargeEnd) / (slamAt - chargeEnd);
  return Math.sin(u * Math.PI) * liftPx;
}
