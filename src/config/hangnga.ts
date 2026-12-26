/**
 * Thông số kỹ năng của Hằng Nga (nền văn minh Nguyệt Tộc).
 * Hồi máu và hỗ trợ: chữa cả đội, phủ khiên, gọi đồng đội gục đứng dậy. Đánh xa, tự thân đánh yếu.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 quất lụa.
 * - skills_t1 (4×3): hàng 0 Ánh Trăng Rằm, hàng 1 Thỏ Ngọc Giã Thuốc, hàng 2 Linh Dược Trường Sinh.
 */
export const HANGNGA_TUNING = {
  scale: { arena: 0.43, defense: 0.4, village: 0.16 },
  /** Đánh thường Lụa Trăng: quất dải lụa, hồi chút máu cho đồng đội yếu nhất. */
  basic: { duration: 560, hitAt: 300, mult: 1.08, healPct: 0.012 },
  /** Chiêu 1: Ánh Trăng Rằm. Cột trăng rọi xuống đích, cả đội hồi máu. */
  trangram: { cooldown: 6500, duration: 780, hitAt: 400, range: 430, radius: 130, mult: 1.9, healPct: 0.08, energyGain: 10 },
  /** Chiêu 2: Thỏ Ngọc Giã Thuốc. Thỏ giã ba nhịp, mỗi nhịp hồi một ít và bụi thuốc trúng địch, nhịp cuối phủ khiên và Chiến ý. */
  thongoc: {
    cooldown: 10000,
    duration: 960,
    pounds: [380, 580, 780],
    radius: 340,
    mult: 0.35,
    healPct: 0.02,
    wardPct: 0.14,
    wardMs: 5000,
    rallyMs: 4500,
    energyGain: 12,
  },
  /** Khiên cấp 41: Nghê Thường Vũ Y. */
  vuy: { hpThreshold: 0.6, shieldPct: 0.2, duration: 6000, cooldown: 14000 },
  /** Chiêu 3 (tuyệt kỹ): Linh Dược Trường Sinh. Bay lên trăng, rắc linh dược cho cả đội rồi thả sóng trăng. */
  linhduoc: {
    cost: 50,
    cooldown: 16000,
    duration: 1650,
    riseStart: 160,
    riseEnd: 620,
    fallAt: 1240,
    landAt: 1520,
    liftPx: 92,
    healAt: 760,
    healPct: 0.22,
    reviveHpPct: 0.45,
    waveAt: 920,
    waveRadius: 340,
    mult: 2.8,
    slowMs: 3000,
    stunMs: 900,
  },
  /** Nội tại cấp 81: Hương Quế Cung Hằng. Đồng đội dưới nửa máu được hồi nhiều hơn. */
  quehoa: { lowHp: 0.5, bonus: 0.4 },
  /** Nội tại cấp 100: Trăng Tròn Viên Mãn. Máu hồi thừa hoá thành khiên. */
  trangtron: { wardCapPct: 0.15, wardMs: 5000 },
} as const;

/** Độ cao khi bay lên trăng trong Linh Dược Trường Sinh (px sân đấu). */
export function hangngaLift(elapsedMs: number): number {
  const c = HANGNGA_TUNING.linhduoc;
  const ease = (u: number) => u * u * (3 - 2 * u);
  if (elapsedMs <= c.riseStart || elapsedMs >= c.landAt) return 0;
  if (elapsedMs < c.riseEnd) return ease((elapsedMs - c.riseStart) / (c.riseEnd - c.riseStart)) * c.liftPx;
  if (elapsedMs < c.fallAt) return c.liftPx + Math.sin(((elapsedMs - c.riseEnd) / (c.fallAt - c.riseEnd)) * Math.PI) * 6;
  return (1 - ease((elapsedMs - c.fallAt) / (c.landAt - c.fallAt))) * c.liftPx;
}
