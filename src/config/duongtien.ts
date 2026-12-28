/**
 * Thông số kỹ năng của Dương Tiễn (Nhị Lang Thần), tướng Thần thoại chỉ mở được bằng Rương Vàng ở Giếng Ước.
 * Sức ngang Kael ở cấp 100: tests/duongtien.test.ts cho hai tướng đấu tay đôi nhiều trận để giữ mốc này.
 *
 * Một bộ tranh cho mọi bậc:
 * - t1 (4×3): hàng 0 đứng, hàng 1 chạy, hàng 2 đâm đao.
 * - skills_t1 (4×3): hàng 0 Hóa Ưng, hàng 1 Phách Sơn, hàng 2 Khai Thiên Nhãn.
 * Dạng Pháp Tướng (cấp 100) có bộ tranh, bộ chiêu và bộ nội tại riêng:
 * - tf (4×3): hàng 0 đứng, hàng 1 bước, hàng 2 quét đao.
 * - tf_skills (4×3): hàng 0 Thiên La Địa Võng, hàng 1 Di Sơn Trấn Yêu, hàng 2 Thiên Cẩu Thực Nhật.
 */
export const DUONGTIEN_TUNING = {
  scale: { arena: 0.47, defense: 0.43, village: 0.172 },
  /** Đánh thường Tam Tiêm Đao: đâm thẳng, kẻ đứng sau đích cũng trúng. */
  basic: { duration: 520, hitAt: 230, mult: 1, pierceReach: 130, pierceHalfY: 42, pierceMult: 0.5 },
  /** Chiêu 1: Hóa Ưng. Hóa chim ưng vọt lên rồi bổ nhào xuống đích. Đang bay thì không trúng đòn. */
  hoaung: {
    cooldown: 6000,
    duration: 900,
    riseAt: 130,
    /** Dang cánh bay lên tới lúc này thì thân mới hóa thành chim. */
    formAt: 220,
    hitAt: 620,
    range: 470,
    /** Chỗ đáp cách đích chừng này, và độ cao nhất của đường bay (px). */
    gap: 66,
    peak: 230,
    radius: 140,
    mult: 2,
    stunMs: 800,
    energyGain: 10,
  },
  /** Chiêu 2: Phách Sơn. Búa ánh sáng bổ đứt mặt đất thành một đường dài, rồi đường nứt bùng lên. */
  phachson: {
    cooldown: 8000,
    duration: 1060,
    hitAt: 470,
    quakeAt: 660,
    reach: 430,
    halfY: 80,
    mult: 2,
    quakeMult: 1.2,
    stunMs: 900,
    slowMs: 2500,
    energyGain: 12,
  },
  /** Khiên cấp 41: Bát Cửu Huyền Công. */
  huyencong: { hpThreshold: 0.6, shieldPct: 0.22, healPct: 0.06, duration: 6000, cooldown: 15000 },
  /**
   * Chiêu 3 (tuyệt kỹ): Khai Thiên Nhãn. Cả sân dừng hình tới `burstAt`. Mốc tính từ lúc bấm (ms):
   * vạch sáng giữa trán, mắt mở trên trời, một nhịp lặng, tia sáng quét ngang sân, con ngươi giãn ra và sân mất màu,
   * mắt khép lại thành một vạch, vạch đó quay ngang chém qua cả sân, lặng thêm một nhịp rồi sát thương mới nổ.
   */
  thiennhan: {
    cost: 50,
    cooldown: 13000,
    duration: 2350,
    slitAt: 260,
    openAt: 420,
    stillAt: 720,
    sweepAt: 900,
    sweepMs: 380,
    blackAt: 1290,
    closeAt: 1430,
    cutAt: 1540,
    burstAt: 1880,
    /** Tia quét qua ai thì đánh người đó chừng này nhịp. */
    sweepHits: 3,
    sweepGap: 55,
    sweepMult: 0.5,
    cutMult: 4.2,
    stunMs: 1300,
    /** Nhát cuối hạ được ai đó thì cả sân dừng thêm chừng này. */
    killPause: 260,
    /** Trên sân rộng (làng, ba ngả): trúng mọi kẻ địch trong bán kính này. */
    radius: 560,
  },
  /** Nội tại cấp 81: Thần Nhãn Thấu Thị. Trúng đủ số đòn thì mắt thứ ba phóng một tia, không né và không gạt được. */
  thauthi: { every: 6, delayMs: 90, mult: 1.3, pierce: 0.6 },
  /** Nội tại cấp 100: Pháp Thiên Tượng Địa. Khai Thiên Nhãn xong thì hóa Pháp Tướng, đổi sang bộ chiêu và nội tại bên dưới. */
  phaptuong: {
    ms: 20000,
    growMs: 340,
    size: 2,
    reach: 1.45,
    dmg: 0.35,
    aspd: 0.2,
    /** Vừa hóa xong thì hai chiêu đầu dùng được ngay, tuyệt kỹ của dạng này chờ thêm chừng này. */
    ultAfter: 6000,
    /** Về hình người rồi thì Khai Thiên Nhãn còn phải chờ ít nhất chừng này. */
    rest: 6000,
  },
  /** Pháp Tướng, đánh thường: Hoành Tảo Thiên Quân. Đao quét cả hàng trước mặt, cú thứ ba bổ xuống nện sóng quanh đích. */
  hoanhtao: {
    duration: 620,
    hitAt: 270,
    mult: 1,
    sweepMult: 0.85,
    halfY: 90,
    every: 3,
    chop: { duration: 720, hitAt: 330, mult: 1.6, radius: 170, shockMult: 0.8 },
  },
  /** Pháp Tướng, chiêu 1: Thiên La Địa Võng. Xích đen xích trắng khóa mọi kẻ địch phía trước rồi giật cả đám về trước mặt. */
  thienla: {
    cooldown: 6500,
    duration: 1000,
    bindAt: 430,
    yankAt: 640,
    landAt: 800,
    range: 520,
    halfY: 140,
    /** Kẻ bị giật về đứng cách chừng này, dạt ra hai bên tối đa `spread`. */
    gap: 64,
    spread: 34,
    mult: 0.9,
    yankMult: 1.5,
    stunMs: 1100,
    energyGain: 12,
  },
  /** Pháp Tướng, chiêu 2: Di Sơn Trấn Yêu. Nhổ một ngọn núi khỏi mặt đất rồi úp lên đám địch. `lockAt`: từ lúc này chỗ rơi đứng yên. */
  dison: {
    cooldown: 9000,
    duration: 1350,
    ripAt: 260,
    liftAt: 560,
    lockAt: 620,
    hitAt: 900,
    range: 460,
    radius: 190,
    mult: 3.6,
    stunMs: 1300,
    slowMs: 2500,
    energyGain: 14,
  },
  /**
   * Pháp Tướng, chiêu 3 (tuyệt kỹ): Thiên Cẩu Thực Nhật. Cả sân dừng hình tới `burstAt`. Mốc tính từ lúc bấm (ms):
   * mặt trời trắng mọc lên, Hao Thiên Khuyển hóa khổng lồ nhảy lên trời, há miệng đớp lấy mặt trời, trời tối hẳn,
   * trong bóng tối chỉ còn những con mắt, hai hàm răng khép lại ngang màn hình, rồi sát thương mới nổ.
   */
  thucnhat: {
    cost: 50,
    cooldown: 13000,
    duration: 2500,
    sunAt: 160,
    leapAt: 560,
    biteAt: 900,
    darkAt: 980,
    eyesAt: 1180,
    jawAt: 1560,
    burstAt: 1720,
    mult: 6,
    /** Kẻ còn dưới chừng này phần máu thì bị nuốt luôn. Boss, tướng và công trình không bị nuốt. */
    devour: 0.15,
    stunMs: 1500,
    killPause: 260,
    /** Trên sân rộng (làng, ba ngả): trúng mọi kẻ địch trong bán kính này. */
    radius: 620,
  },
  /** Pháp Tướng, thay khiên: Vạn Pháp Bất Xâm. Không bị khống chế, chịu ít sát thương hơn, một đòn không lấy quá `hitCap` máu tối đa. */
  vanphap: { cut: 0.3, hitCap: 0.08 },
  /** Pháp Tướng, nội tại: Âm Dương Luân Chuyển. Bắt đầu ở Dương, cứ `every` ms thì đổi. Dương đánh đau hơn, Âm hút máu. */
  amduong: { every: 4000, dmg: 0.25, heal: 0.12 },
  /** Pháp Tướng, nội tại: Phong Thần Bảng. Hạ một kẻ địch thì dạng này kéo dài thêm, không quá thời gian ban đầu. */
  phongthan: { ms: 2000, energy: 10 },
} as const;

/** Độ hiện của thân khi Hóa Ưng: ẩn đi lúc đã hóa chim, hiện lại lúc đáp. Không về hẳn 0 để hiệu ứng vẫn bám theo hình. */
export function hoaungFade(elapsedMs: number): number {
  const c = DUONGTIEN_TUNING.hoaung;
  if (elapsedMs <= c.formAt || elapsedMs >= c.hitAt) return 1;
  return 1 - 0.98 * Math.min(1, (elapsedMs - c.formAt) / 60, (c.hitAt - elapsedMs) / 24);
}

/** Độ cao của chim ưng: vọt lên nhanh, lượn một nhịp rồi bổ nhào. */
export function hoaungLift(elapsedMs: number): number {
  const c = DUONGTIEN_TUNING.hoaung;
  const u = (elapsedMs - c.riseAt) / (c.hitAt - c.riseAt);
  if (u <= 0 || u >= 1) return 0;
  return c.peak * (u < 0.45 ? Math.sin(((u / 0.45) * Math.PI) / 2) : u < 0.62 ? 1 : 1 - ((u - 0.62) / 0.38) ** 2.4);
}

/** Dạng Pháp Tướng của một người: bắt đầu lúc nào, còn tới lúc nào (thiếu là đang ở hình người), và vừa hết lúc nào. */
export interface GiantForm {
  giantFrom?: number;
  giantUntil?: number;
  giantOffAt?: number;
}

export const isGiant = (f: GiantForm): boolean => f.giantUntil !== undefined;

export function growGiant(f: GiantForm, now: number, ms: number = DUONGTIEN_TUNING.phaptuong.ms): void {
  f.giantFrom = now;
  f.giantUntil = now + ms;
  f.giantOffAt = undefined;
}

export function shrinkGiant(f: GiantForm, now: number): void {
  f.giantFrom = f.giantUntil = undefined;
  f.giantOffAt = now;
}

/** Bỏ dạng này ngay, không có đoạn thu nhỏ: lúc gục hoặc khi thân này đổi sang tướng khác. */
export function dropGiant(f: GiantForm): void {
  f.giantFrom = f.giantUntil = f.giantOffAt = undefined;
}

/** Đổi tướng giữa chừng: dạng này đi theo Dương Tiễn sang thân mới. */
export function moveGiant(from: GiantForm, to: GiantForm): void {
  to.giantFrom = from.giantFrom;
  to.giantUntil = from.giantUntil;
  dropGiant(from);
}

/** Phong Thần Bảng: hạ một kẻ địch thì Pháp Tướng kéo dài thêm. */
export function feedGiant(f: GiantForm, now: number): void {
  const { phaptuong, phongthan } = DUONGTIEN_TUNING;
  if (f.giantUntil === undefined) return;
  f.giantUntil = Math.max(f.giantUntil, Math.min(now + phaptuong.ms, Math.max(now, f.giantUntil) + phongthan.ms));
}

/** Vạn Pháp Bất Xâm: một đòn không lấy quá chừng này máu. */
export const giantCap = (f: GiantForm, maxHp: number, dmg: number): number => (isGiant(f) ? Math.min(dmg, Math.ceil(maxHp * DUONGTIEN_TUNING.vanphap.hitCap)) : dmg);

/** Cú đánh thường thứ `swing` của Pháp Tướng là cú bổ từ trên xuống. */
export const isChop = (swing: number): boolean => swing % DUONGTIEN_TUNING.hoanhtao.every === 0;

/** Âm Dương Luân Chuyển đang ở pha Dương. Không ở dạng Pháp Tướng thì không có pha nào. */
export const isYang = (f: GiantForm, now: number): boolean =>
  f.giantFrom !== undefined && Math.floor(Math.max(0, now - f.giantFrom) / DUONGTIEN_TUNING.amduong.every) % 2 === 0;

/** Hệ số sát thương và phần hút máu của Pháp Tướng lúc này, đã tính Âm Dương Luân Chuyển. */
export function giantPower(f: GiantForm, now: number): { dmg: number; lifesteal: number } {
  const { phaptuong, amduong } = DUONGTIEN_TUNING;
  return isYang(f, now) ? { dmg: (1 + phaptuong.dmg) * (1 + amduong.dmg), lifesteal: 0 } : { dmg: 1 + phaptuong.dmg, lifesteal: amduong.heal };
}

/** Cỡ thân đang vẽ: lớn dần trong `growMs` đầu của dạng Pháp Tướng, thu về trong `growMs` sau khi hết dạng. */
export function giantSize(f: GiantForm, now: number): number {
  const c = DUONGTIEN_TUNING.phaptuong;
  const since = f.giantUntil !== undefined ? now - (f.giantFrom ?? 0) : f.giantOffAt !== undefined ? c.growMs - (now - f.giantOffAt) : 0;
  const u = Math.max(0, Math.min(1, since / c.growMs));
  return 1 + (c.size - 1) * u * u * (3 - 2 * u);
}
