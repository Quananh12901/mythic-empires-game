/**
 * Thông số riêng của Tôn Ngộ Không. Mọi con số cân bằng và nhịp khung hình nằm ở đây để chỉnh lại
 * mà không phải đụng vào mô phỏng trận hay phần vẽ.
 *
 * Đơn vị thời gian là ms mô phỏng. Mỗi động tác là một dãy bước { frame, ms }: khung số mấy của hàng
 * trong tấm sprite và giữ bao lâu. Thời điểm trúng đòn đặt theo mốc bắt đầu của khung tương ứng để
 * hình và sát thương khớp nhau.
 */

/** Hàng trong tấm wukong_tier3.png. */
export type WukongRow = 'idle' | 'run' | 'cloud' | 'attack' | 'spin' | 'ultimate';

export interface AnimStep {
  /** Khung thứ mấy trong hàng (0 đến 3). */
  frame: number;
  ms: number;
}

export interface AnimDef {
  row: WukongRow;
  loop: boolean;
  steps: AnimStep[];
}

const steps = (row: WukongRow, loop: boolean, list: [number, number][]): AnimDef => ({
  row,
  loop,
  steps: list.map(([frame, ms]) => ({ frame, ms })),
});

/**
 * Nhịp khung hình. Đứng chờ đi qua tư thế gốc giữa mỗi động tác quan sát để không nhảy thẳng từ
 * tư thế này sang tư thế kia. Chạy giữ đều nhịp 4 bước.
 */
export const WUKONG_ANIMS = {
  idle: steps('idle', true, [
    [0, 900],
    [1, 620],
    [0, 680],
    [2, 1150],
    [0, 640],
    [3, 1150],
  ]),
  run: steps('run', true, [
    [0, 115],
    [1, 125],
    [2, 115],
    [3, 125],
  ]),
  /** Đánh thường Thần Hầu: lấy đà, vụt gậy, chạm đích, thu gậy. */
  attack: steps('attack', false, [
    [0, 150],
    [1, 100],
    [2, 200],
    [3, 210],
  ]),
  /** Thất Thập Nhị Biến: bật nhảy, xoay gậy, hóa lốc vàng, nện xuống đất. */
  spin: steps('spin', false, [
    [0, 170],
    [1, 160],
    [2, 500],
    [3, 330],
  ]),
  /** Phân Thân Thuật: chỉ tay rồi gọi phân thân (hai khung đầu của hàng tuyệt kỹ). */
  clone: steps('ultimate', false, [
    [0, 300],
    [1, 520],
  ]),
  /** Đại Náo Thiên Cung: chỉ tay, gọi ba phân thân, hoạt cảnh gậy khổng lồ, thu thế. */
  havoc: steps('ultimate', false, [
    [0, 320],
    [1, 560],
    [2, 1100],
    [3, 420],
  ]),
} satisfies Record<string, AnimDef>;

export type WukongAnimKey = keyof typeof WUKONG_ANIMS;

export function animDuration(a: AnimDef): number {
  return a.steps.reduce((s, x) => s + x.ms, 0);
}

/** Mốc bắt đầu của bước thứ `i`. */
export function stepStart(a: AnimDef, i: number): number {
  let t = 0;
  for (let k = 0; k < i && k < a.steps.length; k++) t += a.steps[k].ms;
  return t;
}

export const WUKONG_TUNING = {
  /** Cỡ hiển thị so với điểm ảnh gốc (ô 256). Đấu trường, trình xem, làng. */
  scale: { arena: 0.52, lab: 0.84, village: 0.19 },
  basic: {
    /** Trúng đòn ở đầu khung chạm đích. */
    hitAt: stepStart(WUKONG_ANIMS.attack, 2) + 10,
    mult: 1.12,
  },
  /** Cân Đẩu Vân: cưỡi mây lao tới khi đối thủ ở xa, đáp xuống đánh một gậy. */
  candau: {
    cooldown: 6000,
    minDistance: 210,
    /** Cất cánh: ngồi mây rồi lộn nhào. */
    takeoff: [
      [0, 140],
      [1, 170],
    ] as [number, number][],
    /** Bay ngồi trên mây (khung 3), tốc độ đơn vị đấu trường mỗi giây, giới hạn thời gian bay. */
    rideFrame: 3,
    speed: 900,
    minRide: 220,
    maxRide: 620,
    /** Độ cao mây khi bay (đơn vị đấu trường). */
    lift: 26,
    /** Đáp xuống: bật khỏi mây (khung 2). */
    land: [[2, 260]] as [number, number][],
    landHitAt: 90,
    landMult: 1.3,
  },
  /** Hỏa Nhãn Kim Tinh: nội tại nhìn thấu ảo ảnh. */
  hoanhan: { illusionBonus: 0.2, critChance: 0.15, critMult: 1.8 },
  /** Thất Thập Nhị Biến: hóa lốc vàng, né mọi đòn khi đang xoay, đánh lan xung quanh. */
  bienhoa: {
    cooldown: 8000,
    firstAt: 2500,
    radius: 170,
    /** Bốn nhịp xoay trong khung lốc vàng, rồi cú nện. */
    spinHits: [0, 140, 280, 420].map((d) => stepStart(WUKONG_ANIMS.spin, 2) + 60 + d),
    spinMult: 0.62,
    slamAt: stepStart(WUKONG_ANIMS.spin, 3) + 30,
    slamMult: 1.6,
    slamRadius: 200,
    /** Né đòn từ lúc bật nhảy tới khi nện xong. */
    dodgeFrom: 100,
    dodgeTo: stepStart(WUKONG_ANIMS.spin, 3) + 80,
  },
  /** Phân Thân Thuật: tốn năng lượng, gọi năm phân thân đánh cùng. */
  phanthan: { cost: 50, cooldown: 14000, spawnAt: stepStart(WUKONG_ANIMS.clone, 1) + 120, count: 5, life: 8000 },
  /** Đại Náo Thiên Cung, tuyệt kỹ cấp 100. */
  dainao: {
    cost: 100,
    cloudsAt: 0,
    spawnAt: stepStart(WUKONG_ANIMS.havoc, 1) + 180,
    count: 3,
    life: 12000,
    /** Cây gậy khổng lồ giáng xuống mọi đối thủ. */
    hitAt: stepStart(WUKONG_ANIMS.havoc, 2) + 300,
    mult: 3.0,
  },
  /** Phân thân: đánh bằng gậy như bản thể, sức đánh theo tỉ lệ, không nhận sát thương. `alpha` dùng trên sân làng, trên 1 vì `WukongRig` còn nhân 0,55. */
  clone: { atkPct: 0.6, attackInterval: 900, moveSpeed: 210, range: 96, alpha: 1.6, tint: 0xffe2a0 },
};
