/**
 * Thông số tướng Megumi (thuần triệu hồi) và 6 thức thần của Thập Chủng Ảnh Pháp.
 * Chỉ có số liệu, không import Phaser. Logic dùng chung ở `systems/shikigami.ts`.
 *
 * Bố cục tranh (public/assets/heroes/megumi/, cắt bằng `npm run megumi`):
 * - t1 (bậc 1–3), t2 (bậc 4–5), 4×3: đứng chờ, chạy, bắn cầu bóng (3 khung + khung đứng).
 * - skills 4×3: kết ấn triệu hồi, chỉ tay ra lệnh, đại triệu hồi.
 * - shiki/<mã>_base 4×3: đứng, di chuyển, đánh (3 khung + khung đứng).
 * - shiki/<mã>_extra 4×3: trúng đòn, tan thành vũng bóng, chiêu riêng (3 khung + khung đứng).
 * - shiki/mahoraga_combo 4×3: đấm tay phải, đấm tay trái, đấm liên hoàn hai tay.
 */

/** Mã thức thần. Là khoá trong bản lưu (`heroes.megumi.shikigami`): đừng đổi khi đã phát hành. */
export type ShikigamiId = 'divineDogs' | 'toad' | 'nue' | 'maxElephant' | 'roundDeer' | 'mahoraga';

export const SHIKIGAMI_IDS: readonly ShikigamiId[] = ['divineDogs', 'toad', 'nue', 'maxElephant', 'roundDeer', 'mahoraga'];

/** Thức thần có sẵn từ đầu, không cần thu phục. */
export const DEFAULT_SHIKIGAMI: ShikigamiId = 'divineDogs';

export type ShikiRole = 'melee' | 'control' | 'ranged' | 'tank' | 'support' | 'boss';

export interface ShikigamiDef {
  id: ShikigamiId;
  name: string;
  role: ShikiRole;
  /** Mô tả ngắn hiện ở bảng tướng và Ải Thu Phục. */
  description: string;
  /** Tên tệp tranh trong public/assets/heroes/megumi/shiki/ (`<art>_base.webp`). */
  art: string;
  /** Máu và sức đánh tính theo chỉ số Megumi cùng cấp. */
  hpMult: number;
  atkMult: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  /** Thời điểm trúng đòn đánh thường tính từ lúc vung (ms). */
  hitAt: number;
  /** Thời lượng hoạt ảnh đánh (ms). */
  attackMs: number;
  /** Hồi chiêu triệu hồi, tính từ lúc thức thần chết (ms). */
  cooldownMs: number;
  /** Chiêu riêng tự tung: hồi giữa hai lần (ms). */
  specialEveryMs: number;
  flying?: boolean;
  /**
   * Tỉ lệ vẽ trên sân đấu (tấm ô 300 px). Mỗi loại một cỡ, so với Megumi cao khoảng 115 px:
   * Ngọc Khuyển, Cóc khoảng 80 px; Nue 95 px; Viên Lộc 120 px; Mãn Tượng 185 px; Mahoraga 210 px.
   */
  scale: number;
  /** Nửa bề ngang phần thân khi vẽ ở Đấu trường (px, đo từ tranh). Dùng để giữ khoảng cách đứng đánh, hai thân không đè lên nhau. */
  body: number;
  /** Màu chủ đạo cho hiệu ứng và vòng chọn. */
  color: number;
  /** Mã ải thu phục (thứ tự 1–6). */
  stage: number;
}

export const SHIKIGAMI: Record<ShikigamiId, ShikigamiDef> = {
  divineDogs: {
    id: 'divineDogs',
    name: 'Ngọc Khuyển',
    role: 'melee',
    description: 'Cặp sói trắng đen lao nhanh, cắn gây chảy máu. Tru gọi bóng: tăng tốc đánh cả bầy.',
    art: 'dogs',
    hpMult: 0.75,
    atkMult: 0.62,
    def: 12,
    range: 70,
    moveSpeed: 230,
    attackInterval: 780,
    hitAt: 260,
    attackMs: 520,
    cooldownMs: 6000,
    specialEveryMs: 9000,
    scale: 0.43,
    body: 44,
    color: 0xdfe6f2,
    stage: 1,
  },
  toad: {
    id: 'toad',
    name: 'Cóc',
    role: 'control',
    description: 'Lưỡi dài kéo địch về gần và trói chân. Phồng người tạo sóng bóng làm choáng xung quanh.',
    art: 'toad',
    hpMult: 1.0,
    atkMult: 0.42,
    def: 22,
    range: 210,
    moveSpeed: 120,
    attackInterval: 1500,
    hitAt: 360,
    attackMs: 620,
    cooldownMs: 9000,
    specialEveryMs: 11000,
    scale: 0.44,
    body: 42,
    color: 0x5e8a54,
    stage: 2,
  },
  nue: {
    id: 'nue',
    name: 'Nue',
    role: 'ranged',
    description: 'Chim bóng bay, bắn sét lan sang tối đa 3 địch. Lao sét gây choáng ngắn.',
    art: 'nue',
    hpMult: 0.6,
    atkMult: 0.55,
    def: 8,
    range: 320,
    moveSpeed: 190,
    attackInterval: 1250,
    hitAt: 330,
    attackMs: 600,
    cooldownMs: 9000,
    specialEveryMs: 10000,
    flying: true,
    scale: 0.4,
    body: 38,
    color: 0x8fc8ff,
    stage: 3,
  },
  maxElephant: {
    id: 'maxElephant',
    name: 'Mãn Tượng',
    role: 'tank',
    description: 'Voi bóng khổng lồ. Dậm đất dội nước gây sát thương vùng, phun nước đẩy lùi địch.',
    art: 'elephant',
    hpMult: 2.2,
    atkMult: 0.6,
    def: 40,
    range: 110,
    moveSpeed: 90,
    attackInterval: 1700,
    hitAt: 480,
    attackMs: 820,
    cooldownMs: 14000,
    specialEveryMs: 12000,
    scale: 0.9,
    body: 80,
    color: 0x5b8bd6,
    stage: 4,
  },
  roundDeer: {
    id: 'roundDeer',
    name: 'Viên Lộc',
    role: 'support',
    description: 'Đứng sau hồi máu cho Megumi và thức thần, giải mọi hiệu ứng xấu. Sóng hồi máu diện rộng.',
    art: 'deer',
    hpMult: 0.8,
    atkMult: 0.0,
    def: 14,
    range: 300,
    moveSpeed: 150,
    attackInterval: 1600,
    hitAt: 420,
    attackMs: 640,
    cooldownMs: 12000,
    specialEveryMs: 12000,
    scale: 0.48,
    body: 40,
    color: 0x9ff0c0,
    stage: 5,
  },
  mahoraga: {
    id: 'mahoraga',
    name: 'Mahoraga',
    role: 'boss',
    description:
      'Đại tướng Bát Ác Kiếm Thần. Đấm tay không chuỗi 3 đòn. Thích Nghi: mỗi đòn cùng một chiêu trúng nó giảm thêm 10% sát thương chiêu đó (tối đa 95%). Hồi 200 máu mỗi giây.',
    art: 'mahoraga',
    hpMult: 3.0,
    atkMult: 1.15,
    def: 35,
    range: 85,
    moveSpeed: 150,
    attackInterval: 620,
    hitAt: 300,
    attackMs: 560,
    cooldownMs: 45000,
    specialEveryMs: 9000,
    scale: 0.84,
    body: 56,
    color: 0xffd36a,
    stage: 6,
  },
};

/**
 * Ba chiêu của Mahoraga. Khi người chơi điều khiển Mahoraga (phím E), phím 1, 2, 3 là các chiêu này.
 * Khi tự đánh, Mahoraga dùng lần lượt chiêu nào đã hồi và hợp khoảng cách.
 */
export const MAHORAGA_SKILLS = {
  /** Lao húc tới địch (hoặc lao thẳng `freeDist` khi không có ai trong tầm), gây choáng ngắn. */
  rush: { name: 'Lao Húc', cooldown: 6000, mult: 1.6, stunMs: 450, maxDist: 560, freeDist: 300 },
  /** Dậm đất: sát thương và choáng mọi địch quanh thân. */
  slam: { name: 'Dậm Đất', cooldown: 8000, mult: 1.9, radius: 190, stunMs: 650 },
  /** Đấm phán xét của bánh xe: một cú cực mạnh vào mục tiêu trước mặt. */
  judgement: { name: 'Phán Xét Bánh Xe', cooldown: 12000, mult: 3.2 },
} as const;

/** Bảo vệ thành, Công thành: phím 1 của Megumi là đòn cắn của bầy sói bóng, hồi lâu hơn ở Đấu trường. */
export const MEGUMI_DEFENSE_SUMMON_CD = 6000;

/** Khung giữ suốt Trấn Bóng: phần của hoạt ảnh chiêu 3 (khung 2/4, chắp tay, bóng cuộn dưới chân). */
export const MEGUMI_CHANNEL_POSE = 0.375;

/** Thức thần làm boss ở Ải Thu Phục vẽ to hơn khi làm thức thần. */
export const TAMING_BOSS_SCALE = 1.35;

/** Ba chiêu bấm của Megumi (phím 1, 2, 3). */
export const MEGUMI_SKILLS = {
  /** Triệu Hồi: gọi thức thần sẵn sàng kế tiếp. */
  summon: { cooldown: 1500, duration: 700, at: 320 },
  /** Hiệu Lệnh Bóng: thức thần tung chiêu riêng ngay, đánh nhanh hơn. */
  command: { cooldown: 10000, duration: 620, at: 260, buffMs: 5000, aspd: 0.4 },
  /** Đại Triệu Hồi: gọi Mahoraga (nếu có) và lấp đầy các ô, hồi máu thức thần. */
  grand: { cost: 60, cooldown: 18000, duration: 950, at: 480, healPct: 0.3 },
} as const;

/**
 * Trấn Bóng (phím 4 ở Đấu trường, phím G ở Bảo vệ thành): Megumi đứng yên kết ấn, mọi thức thần trên sân được cường hóa
 * suốt lúc đó, không giới hạn thời gian. Di chuyển, bấm lại, tung chiêu khác, bị choáng hoặc hết thức thần thì ngừng.
 * Hồi chiêu tính từ lúc bắt đầu.
 */
export const MEGUMI_CHANNEL = {
  skillId: 'tranbong',
  /** Giữ tới khi bị ngắt: con số chỉ cần dài hơn mọi trận. */
  duration: 1e9,
  cooldown: 18000,
  /** Trong khoảng này sau khi bắt đầu, phím di chuyển đang giữ dở chưa làm ngừng chiêu. */
  moveGraceMs: 250,
  dmg: 0.4,
  aspd: 0.3,
  move: 0.3,
  /** Phần máu tối đa thức thần hồi mỗi giây. */
  regenPerSec: 0.02,
  /** Megumi làm Phó tướng: đứng kết ấn ngắn hơn vì máy không ngắt chiêu giữa chừng để gọi thức thần. */
  subMs: 5000,
} as const;

/**
 * Kiểu đánh "Megumi giữ thành" ở Bảo vệ thành và Công thành: Megumi đứng trước cổng thành mình,
 * tự gọi thức thần rồi giữ Trấn Bóng; thức thần lên đánh, có tướng địch thì nhắm tướng trước.
 */
export const MEGUMI_HOLD = {
  /** Chỗ đứng: cách cổng thành mình chừng này px. */
  homeAhead: 90,
  /** Chỉ bắt đầu Trấn Bóng khi đã về gần chỗ đứng trong chừng này px. */
  channelNear: 60,
  /** Đại Triệu Hồi khi trên sân có từ chừng này kẻ địch. */
  grandFoes: 3,
} as const;

export const MEGUMI_TUNING = {
  // Cỡ ngang Chú Cuội, Lữ Bố (cao khoảng 115 px trên sân đấu); trước 0.62 to bằng Kael hóa rồng.
  scale: { arena: 0.44, defense: 0.41, village: 0.165 },
  /**
   * Hệ số máu và công của thức thần ở Bảo vệ thành, Tử Thủ và Công thành, nhân trên chỉ số tướng thống lĩnh.
   * Để 1 là cùng tỉ lệ với tướng như ở Vượt ải; dùng khi cần chỉnh riêng sức thức thần ở các chế độ này.
   */
  defenseShiki: { hp: 1, atk: 1 },
  /** Đánh thường: cầu bóng bay xa, sát thương thấp. */
  basic: { duration: 560, hitAt: 330, mult: 0.55, range: 330, projectileSpeed: 900 },
  /** Số thức thần cùng lúc trên sân theo bậc tướng. */
  slots: (tier: number): number => (tier >= 4 ? 3 : 2),
  /** Kế Thừa: mỗi thức thần chết cộng một tầng cho các con còn lại và con gọi sau. */
  totality: { atkPerStack: 0.15, hpPerStack: 0.15, maxStacks: 5 },
  /** Thu về bóng: máu hồi theo phần trăm máu tối đa mỗi giây khi đang nằm trong bóng. */
  storedRegenPerSec: 0.06,
  /** Hồi chiêu ngắn sau khi thu về (tránh bấm gọi ra/thu về liên tục). */
  recallLockMs: 1500,
  /** Thích Nghi của Mahoraga. */
  adapt: { perHit: 0.1, max: 0.95, notches: [0.25, 0.5, 0.75, 0.95] as readonly number[] },
  /**
   * Mahoraga thích nghi với Long Bộ Tá Lực (Kael dạng rồng gạt đòn): mỗi lần bị gạt, tỉ lệ gạt đòn của Mahoraga
   * giảm thêm `perParry` phần, tối đa `max` phần. Thức thần khác và kẻ địch khác vẫn bị gạt như cũ.
   */
  parryAdapt: { perParry: 0.15, max: 0.9, notches: [0.3, 0.6, 0.9] as readonly number[] },
  /** Mahoraga hồi máu cố định mỗi giây (cả ở ải lẫn khi là thức thần). */
  mahoragaRegenPerSec: 200,
  /**
   * Chuỗi đấm của Mahoraga: đòn 3 là 8 cú luân phiên hai tay, mỗi số trong `flurrySlots` là độ dài một cú (ms), ngắn dần.
   * Tổng sát thương đòn 3 là 8 × 0.225 = 1.8 lần công.
   */
  mahoragaCombo: {
    punchMult: 1.0,
    flurryMult: 0.225,
    flurryWindup: 90,
    flurrySlots: [135, 125, 120, 115, 110, 105, 100, 100] as readonly number[],
    flurryRecover: 100,
  },
  /** Ngọc Khuyển: chảy máu. */
  bleed: { pctAtkPerSec: 0.25, durationMs: 3000 },
  /** Cóc: kéo về + trói chân. */
  toadPull: { distance: 140, rootMs: 1500, stunMs: 900, waveRadius: 150 },
  /** Nue: sét lan. */
  chain: { jumps: 3, falloff: 0.7, radius: 220, stunMs: 500 },
  /** Mãn Tượng: dậm đất vùng + đẩy lùi. */
  elephant: { slamRadius: 140, knockback: 120, waveMult: 1.6 },
  /** Viên Lộc: hồi máu theo máu tối đa Megumi. */
  deer: { healPctOfMegumi: 0.06, waveHealPct: 0.12, waveRadius: 260 },
} as const;

/**
 * Boss Ải Thu Phục: máu và sức đánh theo chỉ số Megumi ở cấp đề xuất của ải (`level`).
 * Thắng thì thức thần đó được thu phục vĩnh viễn.
 */
export const TAMING_BOSS: Record<ShikigamiId, { level: number; hpMult: number; atkMult: number; hint: string }> = {
  divineDogs: { level: 1, hpMult: 2.5, atkMult: 0.5, hint: 'Cặp sói nhanh, cắn gây chảy máu. Đánh xa và giữ khoảng cách.' },
  toad: { level: 10, hpMult: 3.2, atkMult: 0.55, hint: 'Lưỡi kéo bạn lại gần rồi phồng người gây choáng. Tách ra khi nó phồng.' },
  nue: { level: 20, hpMult: 3.0, atkMult: 0.7, hint: 'Sét lan giữa các thức thần của bạn. Đừng đứng dồn một chỗ.' },
  maxElephant: { level: 35, hpMult: 5.5, atkMult: 0.8, hint: 'Rất trâu. Tránh trước vòi nước, nó đẩy lùi cả hàng.' },
  roundDeer: { level: 50, hpMult: 4.0, atkMult: 0.55, hint: 'Tự hồi máu khi yếu. Dồn sát thương cùng lúc để kết liễu.' },
  mahoraga: {
    level: 70,
    hpMult: 6.0,
    atkMult: 1.1,
    hint: 'Thích nghi với mỗi chiêu đã trúng (giảm tới 95%) và hồi 200 máu mỗi giây. Đổi chiêu liên tục và dồn sát thương thật nhanh.',
  },
};
