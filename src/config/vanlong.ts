/**
 * Thông số kỹ năng và nhịp khung hình của Vân Long (rồng phương Đông, nền văn minh Long Tộc).
 * Đánh từ xa bằng nước, càng lớn càng gọi sấm. Không áp sát như Kael.
 *
 * Bố cục sprite sheet:
 * - t1..t5 (4×3): Hàng 0 = bay chờ (0..3), Hàng 1 = lướt tới (4..7), Hàng 2 = phun tia nước (8 lấy đà, 9 phun, 10 trúng, 11 thu)
 * - skills (4×3):
 *   - Hàng 0 (0..3) = Thủy Long Quyển (vòi nước xoáy trước mặt, kéo đối thủ lại gần)
 *   - Hàng 1 (4..7) = Long Châu Lôi Kích (ngọc rồng phóng sét lan)
 *   - Hàng 2 (8..11) = Cửu Thiên Lôi Vũ (gọi mây sấm, mưa sấm cả chiến trường)
 */

function byTier(g: readonly number[], tier: number): number {
  const i = Math.min(g.length - 1, Math.max(0, Math.round(Number.isFinite(tier) ? tier : 3) - 1));
  return g[i];
}

/** Cỡ vẽ theo bậc (1..5) của Vân Long; bậc ngoài khoảng thì kẹp lại. */
export const vanlongGrow = (tier: number) => byTier(VANLONG_TUNING.growByTier, tier);

/** Độ rộng thân khi va chạm theo bậc. Tách khỏi cỡ vẽ để đổi tranh không đổi cân bằng trận. */
export const vanlongBody = (tier: number) => byTier(VANLONG_TUNING.bodyByTier, tier);

export const VANLONG_TUNING = {
  scale: {
    arena: 0.56,
    defense: 0.5,
    village: 0.17,
  },
  /** Rồng lớn dần theo bậc: tranh mọi bậc vẽ cùng cỡ, nên nhân thêm hệ số này (bậc 3 là chuẩn). */
  growByTier: [0.62, 0.8, 1, 1.2, 1.42] as const,
  bodyByTier: [0.7, 0.84, 1, 1.1, 1.2] as const,
  /** Đánh thường Thủy Tức: tia nước tầm xa. */
  basic: {
    duration: 600,
    hitAt: 330,
    mult: 1.2,
    /** Tốc bay của tia nước (px mỗi ms) để vẽ, sát thương tính tại hitAt. */
    jetSpeed: 1.6,
  },
  /** Chiêu 1: Thủy Long Quyển (phím 1). Vòi nước xoáy trước mặt, sát thương nhiều nhịp, kéo đối thủ về phía rồng. */
  thuylongquyen: {
    cooldown: 6000,
    duration: 900,
    /** Tâm vòi nước cách rồng bao xa. */
    reach: 230,
    radius: 120,
    ticks: 6,
    firstTickAt: 260,
    tickEvery: 110,
    multPerTick: 0.66,
    /** Mỗi nhịp kéo đối thủ về phía rồng bao nhiêu px, không kéo gần hơn minGap. */
    pullPx: 34,
    minGap: 90,
    energyGain: 10,
  },
  /** Chiêu 2: Long Châu Lôi Kích (phím 2). Mỗi đòn trúng nạp 1 tầng sấm vào ngọc, bấm để phóng sét lan. */
  longchau: {
    cooldown: 7000,
    duration: 700,
    hitAt: 380,
    maxPearl: 10,
    /** Sát thương = atk × (baseMult + perPearl × tầng). */
    baseMult: 1.75,
    perPearl: 0.26,
    /** Sét nhảy tối đa bao nhiêu đối thủ, trong bán kính chainRadius tính từ đối thủ trước. */
    chainTargets: 6,
    chainRadius: 260,
    chainFalloff: 0.8,
    range: 520,
    energyGain: 12,
  },
  /** Khiên cấp 41: Vân Long Hộ Thể. Máu dưới ngưỡng thì cuộn mây che thân. */
  vanlonghothe: {
    hpThreshold: 0.6,
    shieldPct: 0.26,
    duration: 6000,
    cooldown: 15000,
  },
  /** Chiêu 3 (Tuyệt kỹ): Cửu Thiên Lôi Vũ (phím 3, tốn năng lượng). Mưa sấm trút xuống mọi đối thủ. */
  cuuthienloivu: {
    cost: 50,
    cooldown: 12000,
    duration: 1300,
    strikes: 7,
    firstStrikeAt: 420,
    strikeEvery: 130,
    multPerStrike: 1.05,
    /** Đợt sấm cuối làm choáng mọi đối thủ trúng đòn. */
    lastStrikeStunMs: 1000,
  },
  /** Nội tại cấp 81: Thần Long Chi Uy. Đòn nước làm ướt, sét lên đối thủ ướt mạnh hơn. */
  thanlongchiuy: {
    wetMs: 4000,
    shockBonus: 0.3,
  },
} as const;

/** Sát thương một tia Long Châu Lôi Kích với `pearl` tầng sấm (0 tầng vẫn bắn được, mạnh thấp nhất). */
export function longchauMult(pearl: number): number {
  const c = VANLONG_TUNING.longchau;
  const p = Math.max(0, Math.min(c.maxPearl, Math.floor(pearl) || 0));
  return c.baseMult + c.perPearl * p;
}
