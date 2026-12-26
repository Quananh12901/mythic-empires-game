/**
 * Thông số kỹ năng của Nhai Tí (con thứ của rồng, nền văn minh Long Tộc).
 * Sát thủ: đánh nhanh, chí mạng cao, tan vào bóng để hiện ra sau lưng con mồi. Máu ít.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 song nhận.
 * - skills_t1 (4×3): hàng 0 Ảnh Tập, hàng 1 Liên Ảnh Trảm, hàng 2 Nhai Tí Tất Báo.
 */
export const NHAITI_TUNING = {
  scale: { arena: 0.455, defense: 0.42, village: 0.168 },
  /** Đánh thường Song Nhận: hai lưỡi dao nối nhau, hay chí mạng. */
  basic: { duration: 430, hitAt: 200, mult: 0.95, critChance: 0.22, critMult: 1.75 },
  /** Chiêu 1: Ảnh Tập. Tan thành khói rồi hiện ra sau lưng đích, nhát này luôn chí mạng. */
  anhtap: {
    cooldown: 5500,
    duration: 640,
    vanishAt: 90,
    appearAt: 290,
    hitAt: 390,
    range: 420,
    behind: 62,
    mult: 1.35,
    energyGain: 8,
    /** Hạ gục đích bằng nhát này thì chiêu hồi xong sau chừng này ms, và hồi chừng này máu tối đa. */
    killReadyMs: 400,
    killHealPct: 0.08,
  },
  /** Chiêu 2: Liên Ảnh Trảm. Lướt qua lại giữa các đích, trong lúc đó không ai đánh trúng. */
  lienanh: {
    cooldown: 8000,
    hops: 5,
    firstAt: 140,
    gap: 110,
    recover: 270,
    hopMs: 80,
    hopRange: 320,
    mult: 1,
    energyGain: 12,
  },
  /** Khiên cấp 41: Ẩn Nanh. Máu thấp thì ẩn mình, mọc khiên, chạy và đánh nhanh. */
  annanh: { hpThreshold: 0.5, shieldPct: 0.2, duration: 5000, cooldown: 14000, stealthMs: 1400, hasteMs: 2600, aspd: 0.25 },
  /** Chiêu 3 (tuyệt kỹ): Nhai Tí Tất Báo. Hàm rồng cắn đứt con mồi, máu nó càng ít đòn càng nặng. */
  tatbao: {
    cost: 50,
    cooldown: 12000,
    duration: 1080,
    leapStart: 160,
    leapEnd: 400,
    hitAt: 640,
    range: 460,
    gap: 66,
    mult: 3.4,
    /** Đích mất hết máu thì cộng thêm chừng này lần sát thương. */
    missingBonus: 1,
    refund: 25,
    healPct: 0.2,
    stealthMs: 900,
  },
  /** Nội tại cấp 81: Thù Ấn. Ai đánh trúng Nhai Tí thì bị ghi thù. */
  thuan: { markMs: 8000, bonus: 0.25 },
  /** Nội tại cấp 100: Khát Máu. */
  khatmau: { heal: 0.15, critChance: 0.12 },
} as const;

/** Thời gian ra trọn Liên Ảnh Trảm (ms). */
export const LIENANH_MS = NHAITI_TUNING.lienanh.firstAt + NHAITI_TUNING.lienanh.hops * NHAITI_TUNING.lienanh.gap + NHAITI_TUNING.lienanh.recover;

/** Độ hiện của thân khi Ảnh Tập: tan vào khói rồi hiện ra sau lưng đích. Không về hẳn 0 để hiệu ứng vẫn bám theo hình. */
export function anhtapFade(elapsedMs: number): number {
  const c = NHAITI_TUNING.anhtap;
  if (elapsedMs <= c.vanishAt || elapsedMs >= c.appearAt) return 1;
  return 1 - 0.94 * Math.min(1, (elapsedMs - c.vanishAt) / 45, (c.appearAt - elapsedMs) / 35);
}

/** Hệ số của nhát cắn Nhai Tí Tất Báo khi đích còn `hpFrac` phần máu. */
export function tatbaoMult(hpFrac: number): number {
  const c = NHAITI_TUNING.tatbao;
  return c.mult * (1 + c.missingBonus * (1 - Math.max(0, Math.min(1, hpFrac))));
}
