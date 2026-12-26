/**
 * Thông số kỹ năng của Gia Cát Lượng (nền văn minh Tam Quốc).
 * Quân sư khống chế: đẩy lùi, trói chân, làm chậm. Đánh xa, sát thương rải đều cả vùng.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 phất quạt.
 * - skills_t1 (4×3): hàng 0 Mượn Gió Đông, hàng 1 Bát Trận Đồ, hàng 2 Thất Tinh Đăng.
 */
export const GIACAT_TUNING = {
  scale: { arena: 0.445, defense: 0.41, village: 0.165 },
  /** Đánh thường Vũ Phiến: phất quạt lông ra lưỡi gió. */
  basic: { duration: 600, hitAt: 320, mult: 1.3 },
  /** Chiêu 1: Mượn Gió Đông. Luồng gió hình nón thổi lùi mọi kẻ phía trước. */
  giodong: {
    cooldown: 6500,
    duration: 840,
    hitAt: 380,
    reach: 430,
    nearHalfY: 62,
    farHalfY: 135,
    mult: 2.3,
    pushPx: 150,
    pushSteps: 10,
    pushMs: 300,
    slowMs: 2500,
    energyGain: 10,
  },
  /** Chiêu 2: Bát Trận Đồ. Trận đồ bát quái mở dưới chân đích: trói chân rồi làm chậm, gây sát thương theo nhịp. */
  battran: {
    cooldown: 9500,
    duration: 880,
    openAt: 420,
    range: 430,
    radius: 190,
    lastMs: 4000,
    tickMs: 500,
    multPerTick: 0.48,
    rootMs: 1600,
    slowMs: 700,
    energyGain: 12,
  },
  /** Khiên cấp 41: Không Thành Kế. Mở toang cổng, địch quanh mình ngần ngừ không dám đánh. */
  khongthanh: { hpThreshold: 0.6, shieldPct: 0.24, duration: 5500, cooldown: 14000, hushMs: 1800, radius: 260 },
  /** Chiêu 3 (tuyệt kỹ): Thất Tinh Đăng. Bảy ngọn đèn tắt dần, mỗi ngọn gọi một ngôi sao. Còn đèn thì chưa gục. */
  thattinh: {
    cost: 50,
    cooldown: 14000,
    duration: 1250,
    lightAt: 520,
    lamps: 7,
    starEvery: 560,
    mult: 1.3,
    splashRadius: 110,
    splashMult: 0.5,
    stunMs: 350,
    /** Một ngọn đèn tắt thay mạng: máu còn lại sau đòn chí tử, và khoảng né ngay sau đó. */
    saveHpPct: 0.06,
    saveMs: 220,
    /** Sao bay từ trời xuống đích (ms). */
    starFallMs: 360,
  },
  /** Nội tại cấp 81: Liên Hoàn Kế. Đánh mạnh hơn vào kẻ đang choáng, bị trói hoặc bị chậm. */
  lienhoan: { bonus: 0.25 },
  /** Nội tại cấp 100: Cẩm Nang Diệu Kế. Mỗi lần dùng chiêu, hai chiêu còn lại hồi nhanh hơn và thêm năng lượng. */
  camnang: { cdCutMs: 1000, energy: 6 },
} as const;

/** Bảy đèn xếp theo hình sao Bắc Đẩu (tỉ lệ theo chiều cao tướng, gốc ở giữa vòng đèn). */
export const DIPPER: readonly { x: number; y: number }[] = [
  { x: -1.02, y: -0.1 },
  { x: -0.68, y: -0.3 },
  { x: -0.34, y: -0.22 },
  { x: 0, y: -0.08 },
  { x: 0.1, y: 0.2 },
  { x: 0.56, y: 0.26 },
  { x: 0.66, y: -0.06 },
];
