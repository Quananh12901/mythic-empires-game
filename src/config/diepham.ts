/**
 * Thông số kỹ năng và nhịp khung hình của Diệp Phàm (nền văn minh Thánh Địa Hoang Cổ).
 * Đánh tay không: chuỗi 3 đấm, lướt Hành Tự Bí, 6 cú Lục Đạo Luân Hồi Quyền và biến hình Thánh Thể bật tắt
 * (dạng Thánh Thể có bộ chiêu riêng: Thánh Quyền Băng Thiên, Thánh Hư Đạp Bộ, Lục Đạo Thánh Quyền Lâm).
 *
 * Bố cục sprite sheet:
 * - t1..t5 (4×3): Hàng 0 = đứng chờ (0..3), Hàng 1 = chạy (4..7), Hàng 2 = đánh (8 đấm trái, 9 đấm phải, 10 lùi lấy đà, 11 bật người lao tới tung cú đấm)
 * - tf (4×3): cùng bố cục, dạng Hoang Cổ Thánh Thể Hiển Hóa (dùng thay tấm bậc trong lúc biến hình)
 * - skills (4×3):
 *   - Hàng 0 (0..3) = Hành Tự Bí (lướt chớp xuyên hàng địch)
 *   - Hàng 1 (4..7) = Lục Đạo Luân Hồi Quyền (đấm liên hoàn, cú cuối luân bàn lớn)
 *   - Hàng 2 (8..11) = Hiển Hóa (tụ khí, bóng thánh nhân, bùng nổ vàng, đứng trong dạng Thánh Thể)
 * - saint_skills (4×3, dạng Thánh Thể):
 *   - Hàng 0 (0..3) = Thánh Hư Đạp Bộ (khuỵu tụ lực, bật cao, dậm xuống, hố vàng)
 *   - Hàng 1 (4..7) = chưa dùng (Lục Đạo Thánh Quyền Lâm dùng khung đấm trái, phải của tấm tf: đứng đấm thẳng về trước)
 *   - Hàng 2 (8..11) = Trở về hình người (hào quang tan, thở ra, đứng thủ thế)
 */

export const DIEPHAM_TUNING = {
  scale: {
    arena: 0.47,
    defense: 0.435,
    village: 0.174,
  },
  /** Đánh thường Thánh Thể Quyền: chuỗi 3 đòn, đòn thứ 3 nặng và đẩy lùi. */
  basic: {
    /** Thời lượng mỗi đòn trong chuỗi. */
    duration: 470,
    hitAt: 230,
    mults: [0.92, 1.0, 1.65],
    knockbackPx: 54,
    /** Đòn nặng thứ 3: lùi lấy đà, bật người lao lên phía trước rồi tung cú đấm. */
    heavyDuration: 700,
    /** Lùi về sau bao nhiêu px trong pha lấy đà (0..backEnd). */
    backPx: 34,
    backEnd: 190,
    /** Pha lao tới (backEnd..heavyHitAt), không lao xa quá lungeMax px. */
    heavyHitAt: 380,
    lungeMax: 130,
    /** Độ cao cú bật người, cao nhất ở giữa pha lao. */
    leapPx: 30,
  },
  /** Chiêu 1: Hành Tự Bí (skills hàng 0). Phím 1. */
  hanhtubi: {
    cooldown: 5000,
    duration: 520,
    dashStart: 110,
    dashEnd: 330,
    hitAt: 300,
    dashDist: 300,
    corridorHalfY: 62,
    mult: 2.1,
    energyGain: 10,
    /** Lướt lần hai: bấm lại trong recastMs sau lần lướt đầu để lướt tiếp, rồi mới hồi chiêu. */
    recastMs: 2000,
  },
  /** Nội tại cấp 21: Khí Huyết Như Long. */
  khihuyet: {
    hpThreshold: 0.5,
    lifesteal: 0.15,
  },
  /** Chiêu 2: Lục Đạo Luân Hồi Quyền (skills hàng 1). Phím 2. */
  lucdao: {
    cooldown: 6500,
    duration: 1500,
    /** 6 cú đấm: 5 vòng xoáy nhỏ rồi luân bàn lớn. */
    punchTimes: [180, 330, 480, 630, 780, 1050],
    range: 360,
    halfY: 80,
    smallMult: 0.55,
    finalMult: 2.4,
    finalRadius: 150,
    stunMs: 1500,
    launchPx: 70,
    energyGain: 14,
  },
  /** Nội tại cấp 61: Kim Huyết Bất Diệt. */
  kimhuyet: {
    reviveHpPct: 0.3,
    /** Bất tử ngắn sau khi đứng dậy. */
    invulnMs: 1200,
  },
  /**
   * Chiêu 3: Hoang Cổ Thánh Thể Hiển Hóa (skills hàng 2, rồi tấm tf). Phím 3 là công tắc như Long Hóa của Kael:
   * bấm để biến hình, bấm lại để trở về hình người. Mỗi giây ở dạng Thánh Thể tốn energyPerSec năng lượng;
   * trong lúc đó không hồi năng lượng (cả tự hồi lẫn đánh trúng, trúng đòn, chiêu). Hết năng lượng thì tự trở về,
   * dưới minEnergy thì không bật được. Hết trận tự trở về.
   */
  hienhoa: {
    /** Năng lượng tối thiểu để bật. */
    minEnergy: 1,
    /** Chờ giữa hai lần bấm phím 3. */
    cooldown: 1500,
    energyPerSec: 0.67,
    /** Trở về hình người: diễn hàng 2 tấm saint_skills rồi đổi lại tấm bậc. */
    revertDuration: 640,
    /** Khựng tụ khí, không bị đánh trúng. */
    castDuration: 1050,
    burstAt: 760,
    burstRadius: 230,
    burstMult: 1.6,
    knockbackPx: 80,
    sizeMult: 1.4,
    dmg: 0.6,
    def: 0.4,
  },
  /** Đòn thường dạng Thánh Thể: Thánh Quyền Băng Thiên, mỗi cú đấm phóng sóng vàng đánh lan về phía trước. */
  bangthien: {
    waveRange: 280,
    waveHalfY: 58,
    waveMult: 0.5,
    /** Sóng bay hết tầm trong bao lâu (dùng cho hiệu ứng). */
    waveMs: 320,
  },
  /** Phím 1 dạng Thánh Thể: Thánh Hư Đạp Bộ, bật cao rồi dậm xuống chỗ đông địch nhất, tạo hố vàng gây choáng. */
  thanhhu: {
    cooldown: 5500,
    duration: 940,
    /** Khuỵu tụ lực 0..jumpAt, bay jumpAt..landAt, đáp và hố vàng ở landAt. */
    jumpAt: 200,
    landAt: 640,
    leapPx: 120,
    /** Chỉ nhảy tới chỗ cách tướng tối đa reach px. */
    reach: 460,
    /** Bán kính đếm địch để tìm chỗ đông nhất. */
    clusterRadius: 150,
    radius: 165,
    mult: 2.6,
    stunMs: 1200,
    energyGain: 12,
  },
  /**
   * Phím 2 dạng Thánh Thể: Lục Đạo Thánh Quyền Lâm. Diệp Phàm đứng đấm thẳng về phía địch; mỗi cú đấm phóng một
   * nắm đấm vàng khổng lồ (to sẵn) hiện trên cao sau đầu rồi bay chéo xuống chỗ địch, chạm đất nổ sát thương vùng.
   */
  quyenlam: {
    cooldown: 9000,
    duration: 1150,
    /** Số nắm đấm, mốc nắm đầu chạm đất và khoảng cách giữa hai nắm. */
    fists: 7,
    firstImpact: 620,
    interval: 210,
    /** Nắm đấm bay chéo từ sau đầu tướng tới chỗ địch trong bao lâu (cũng là lúc tướng tung cú đấm tương ứng). */
    flyMs: 380,
    range: 520,
    radius: 115,
    mult: 1.25,
  },
} as const;

/** Độ cao khi bật nhảy Thánh Hư Đạp Bộ: lên nhanh, rơi nhanh, chạm đất đúng lúc landAt. */
export function diephamStompLift(elapsed: number): number {
  const c = DIEPHAM_TUNING.thanhhu;
  if (elapsed <= c.jumpAt || elapsed >= c.landAt) return 0;
  const u = (elapsed - c.jumpAt) / (c.landAt - c.jumpAt);
  return c.leapPx * Math.sin(u * Math.PI) ** 0.8;
}

/** Bộ chiêu dạng Thánh Thể hiện trên thanh kỹ năng khi đang biến hình. */
export const DIEPHAM_SAINT_SKILLS = [
  {
    id: 'thanhhu',
    name: 'Thánh Hư Đạp Bộ',
    icon: 'assets/heroes/diepham/skill_thanhhu.webp',
    description: 'Chiêu 1 ở dạng Thánh Thể. Bật vọt lên cao rồi dậm xuống chỗ đông địch nhất, tạo hố vàng gây sát thương và làm choáng.',
  },
  {
    id: 'quyenlam',
    name: 'Lục Đạo Thánh Quyền Lâm',
    icon: 'assets/heroes/diepham/skill_quyenlam.webp',
    description: 'Chiêu 2 ở dạng Thánh Thể. Vung quyền gọi nhiều nắm đấm vàng khổng lồ trên không, lần lượt giáng xuống phía địch, mỗi nắm đấm gây sát thương vùng.',
  },
  {
    id: 'hoihinh',
    name: 'Trở về hình người',
    icon: 'assets/heroes/diepham/skill_hoihinh.webp',
    description: 'Chiêu 3 ở dạng Thánh Thể. Thu Thánh Thể về, trở lại hình người, ngừng tốn năng lượng.',
  },
] as const;

/** Độ nhấc khỏi mặt đất của cú đấm thứ 3 (bật người lao lên, đáp xuống đúng lúc trúng đòn). */
export function diephamLeapLift(elapsed: number): number {
  const b = DIEPHAM_TUNING.basic;
  if (elapsed <= b.backEnd || elapsed >= b.heavyHitAt) return 0;
  const u = (elapsed - b.backEnd) / (b.heavyHitAt - b.backEnd);
  return b.leapPx * Math.sin(u * Math.PI);
}
