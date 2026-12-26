/**
 * Thông số kỹ năng của Thanh Sương (nữ kiếm tiên, nền văn minh Thánh Địa Hoang Cổ).
 * Xạ thủ ngự kiếm: tầm đánh xa nhất trong các tướng, đứng yên bắn càng lâu càng nhanh.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 chỉ kiếm.
 * - skills_t1 (4×3): hàng 0 Ngự Kiếm Hồi Phong, hàng 1 Kiếm Triều, hàng 2 Vạn Kiếm Quy Tông.
 */
export const THANHSUONG_TUNING = {
  scale: { arena: 0.44, defense: 0.405, village: 0.163 },
  /** Đánh thường Phi Kiếm. Mỗi đòn trúng thêm một tầng Kiếm Ý, mỗi tầng đánh nhanh hơn. */
  basic: { duration: 500, hitAt: 270, mult: 0.98 },
  kiemy: { max: 8, aspdPerStack: 0.03 },
  /** Chiêu 1: Ngự Kiếm Hồi Phong. Nhảy lùi, để lại ba thanh kiếm xoè quạt. */
  hoiphong: {
    cooldown: 5500,
    duration: 560,
    hitAt: 250,
    dashStart: 50,
    dashEnd: 330,
    backDist: 180,
    swords: 3,
    reach: 440,
    /** Độ lệch dọc của kiếm ngoài khi tới hết tầm, và nửa bề rộng đường kiếm. */
    spreadY: 120,
    halfY: 46,
    mult: 0.8,
    slowMs: 1500,
    energyGain: 8,
  },
  /** Chiêu 2: Kiếm Triều. Thả hết kiếm đang giữ thành dòng, đi rồi về, trúng hai lần. */
  kiemtrieu: {
    cooldown: 7500,
    duration: 940,
    outAt: 330,
    backAt: 690,
    reach: 470,
    halfY: 84,
    baseSwords: 3,
    multPerSword: 0.17,
    energyGain: 10,
  },
  /** Khiên cấp 41: Kiếm Cương Hộ Thể. */
  kiemcuong: { hpThreshold: 0.6, shieldPct: 0.18, duration: 5500, cooldown: 15000 },
  /** Chiêu 3 (tuyệt kỹ): Vạn Kiếm Quy Tông. Mưa kiếm phủ một vùng, rồi một thanh cự kiếm cắm xuống. */
  vankiem: {
    cost: 50,
    cooldown: 13000,
    duration: 1720,
    range: 460,
    radius: 230,
    hits: 12,
    firstAt: 480,
    every: 70,
    mult: 0.32,
    finalAt: 1480,
    finalRadius: 170,
    finalMult: 1.9,
    stunMs: 900,
  },
  /** Nội tại cấp 81: Song Kiếm Hợp Bích. Cứ ba đòn thường thì thêm một thanh kiếm bay theo. */
  songkiem: { every: 3, delayMs: 110, mult: 0.6 },
  /** Nội tại cấp 100: Kiếm Tâm Thông Minh. Kiếm Ý đầy thì phi kiếm xuyên qua cả hàng. */
  kiemtam: { reach: 470, halfY: 44, mult: 0.65 },
} as const;

/** Hệ số mỗi lượt (đi hoặc về) của Kiếm Triều với `stacks` tầng Kiếm Ý. */
export function kiemtrieuMult(stacks: number): number {
  const c = THANHSUONG_TUNING.kiemtrieu;
  const n = Math.max(0, Math.min(THANHSUONG_TUNING.kiemy.max, Math.floor(stacks) || 0));
  return (c.baseSwords + n) * c.multPerSword;
}
