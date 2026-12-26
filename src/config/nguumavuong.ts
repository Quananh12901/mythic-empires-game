/**
 * Thông số kỹ năng của Ngưu Ma Vương (nền văn minh Hoa Quả Sơn).
 * Tướng đỡ đòn: húc vào giữa hàng địch, kéo chúng về phía mình rồi trả đòn. Đánh chậm và nặng.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 quét côn.
 * - skills_t1 (4×3): hàng 0 Man Ngưu Xung Trận, hàng 1 Bình Thiên Hống, hàng 2 Bạch Ngưu Pháp Tướng.
 */
export const NGUU_TUNING = {
  scale: { arena: 0.49, defense: 0.45, village: 0.18 },
  /** Đánh thường Hỗn Thiết Côn: quét rộng, kẻ đứng cạnh đích cũng trúng. */
  basic: { duration: 640, hitAt: 330, mult: 1.2, cleaveRadius: 120, cleaveMult: 0.5 },
  /** Chiêu 1: Man Ngưu Xung Trận. Húc thẳng, kẻ trên đường bị sừng đẩy đi theo. */
  manngu: {
    cooldown: 6000,
    duration: 780,
    dashStart: 150,
    dashEnd: 560,
    dashDist: 300,
    corridorHalfY: 60,
    mult: 2,
    /** Kẻ bị húc nằm cách ngực chừng này px trong lúc bị đẩy. */
    carryGap: 62,
    stunMs: 700,
    energyGain: 10,
  },
  /** Chiêu 2: Bình Thiên Hống. Gầm lên kéo địch, giảm sát thương nhận vào và dội đòn. */
  binhthienhong: {
    cooldown: 9000,
    duration: 860,
    hitAt: 420,
    radius: 290,
    mult: 1.1,
    tauntMs: 3500,
    guardMs: 4000,
    guardCut: 0.35,
    /** Mỗi đòn trúng lúc này dội lại chừng này công. */
    thornMult: 0.4,
    energyGain: 12,
  },
  /** Khiên cấp 41: Thiết Ngưu Giáp. */
  thietnguugiap: { hpThreshold: 0.6, shieldPct: 0.24, duration: 6000, cooldown: 14000 },
  /** Chiêu 3 (tuyệt kỹ): Bạch Ngưu Pháp Tướng. Trâu trắng khổng lồ dậm đất ba lần, vòng sau rộng hơn vòng trước. */
  bachnguu: {
    cost: 50,
    cooldown: 12000,
    duration: 2050,
    stomps: [
      { at: 620, radius: 180, mult: 1.2 },
      { at: 1100, radius: 240, mult: 1.4 },
      { at: 1640, radius: 310, mult: 2.3 },
    ],
    slowMs: 2000,
    stunMs: 1200,
    shieldPct: 0.2,
    shieldMs: 6000,
  },
  /** Nội tại cấp 81: Mình Đồng Da Trâu. Càng bị vây càng cứng. */
  minhdong: { radius: 240, cutPerFoe: 0.05, maxFoes: 5, lowHp: 0.4, lowHpCut: 0.15 },
  /** Nội tại cấp 100: Bình Thiên Đại Thánh. Bị đánh đủ số lần thì cú côn kế tiếp dậm nứt đất. */
  binhthien: { hits: 10, mult: 1.6, radius: 180, stunMs: 500, healPct: 0.04 },
} as const;
