import type { Resources } from '../core/types';
import { WAR_ORDER_GOLD } from './battleGold';

/**
 * Màn bảo vệ thành: thành bên trái, quái kéo tới từ bên phải theo đợt, lính được gọi ra từ cổng thành.
 * Toạ độ là đơn vị của sân (không phải bản đồ làng).
 */
export const FIELD = {
  width: 1600,
  height: 640,
  laneTop: 410,
  laneBottom: 590,
  /** Tâm thành và cổng thành (lính ra từ đây, quái đánh vào đây). */
  castleX: 140,
  gateX: 250,
  spawnX: 1580,
};

export const DEFENSE_WAVES = 5;
export const ENDLESS_UNLIMITED = 1_000_000_000;
/** Cấp tướng nên có trước khi vào Tử thủ. */
export const ENDLESS_LEVEL = 55;
/** Số lính còn sống tối đa cùng lúc. */
export const DEFENSE_MAX_TROOPS = 10;
/** Hồi chung giữa hai lần gọi lính (ms mô phỏng). */
export const DEFENSE_SUMMON_COOLDOWN_MS = 900;
/** Thời gian chuẩn bị trước đợt đầu. */
export const FIRST_WAVE_AT_MS = 4000;
/** Đợt kế tiếp đến sớm nhất sau khi dọn sạch đợt trước, muộn nhất sau WAVE_MAX_MS. */
export const WAVE_GAP_MS = 3000;
export const WAVE_MAX_MS = 40_000;
export const SPAWN_INTERVAL_MS = 1100;

/** Tốc độ và tầm đánh của lính trên sân bảo vệ thành. */
export const TROOP_FIELD = { speed: 0.12, meleeRange: 72, rangedRange: 290, flyingRange: 250, healRange: 320 };

export type DefenseMode = 'defense' | 'endless' | 'siege';

export type EnemyType = 'grunt' | 'runner' | 'brute' | 'salamander' | 'golem' | 'treantBoss' | 'infernoBoss';

export interface EnemyTypeDef {
  name: string;
  /** Kiểu hiển thị cho EnemyRig. */
  look: string;
  hp: number;
  atk: number;
  def: number;
  /** px mỗi ms. */
  speed: number;
  range: number;
  cooldownMs: number;
  windupMs: number;
  actionMs: number;
  /** Bán kính sát thương nổ lan của đòn đánh (quái tinh anh / đại boss). */
  aoeRadius?: number;
  /** Gây thiêu đốt khi đánh trúng (ms). */
  burnMs?: number;
  /** Làm choáng mục tiêu khi nện đòn (ms). */
  stunMs?: number;
  /** Là Đại Boss hộ thành / công thành. */
  boss?: boolean;
}

/** Chỉ số quái gốc ở hệ số 1x. Mỗi màn/đợt nhân theo stageMult, endlessWaveMult hoặc siegeMult. */
export const ENEMY_TYPES: Record<EnemyType, EnemyTypeDef> = {
  grunt: { name: 'Bóng lính', look: 'shadow', hp: 380, atk: 38, def: 10, speed: 0.055, range: 70, cooldownMs: 1250, windupMs: 320, actionMs: 620 },
  runner: { name: 'Bóng tốc', look: 'shadowRunner', hp: 220, atk: 26, def: 5, speed: 0.1, range: 66, cooldownMs: 1000, windupMs: 280, actionMs: 560 },
  brute: { name: 'Bóng khổng lồ', look: 'shadowBoss', hp: 1500, atk: 80, def: 25, speed: 0.04, range: 86, cooldownMs: 1600, windupMs: 420, actionMs: 720 },
  salamander: {
    name: 'Hỏa Tích Xà',
    look: 'forest:salamander',
    hp: 620,
    atk: 64,
    def: 18,
    speed: 0.078,
    range: 235,
    cooldownMs: 1350,
    windupMs: 320,
    actionMs: 620,
    burnMs: 2600,
  },
  golem: {
    name: 'Người Đá Nham Thạch',
    look: 'forest:lavaGolem',
    hp: 2450,
    atk: 112,
    def: 55,
    speed: 0.038,
    range: 92,
    cooldownMs: 1750,
    windupMs: 450,
    actionMs: 780,
    aoeRadius: 95,
    stunMs: 550,
  },
  treantBoss: {
    name: 'Cổ Thụ Ma Thần',
    look: 'forest:treantBoss',
    hp: 5800,
    atk: 175,
    def: 70,
    speed: 0.036,
    range: 112,
    cooldownMs: 1850,
    windupMs: 480,
    actionMs: 860,
    aoeRadius: 135,
    stunMs: 850,
    boss: true,
  },
  infernoBoss: {
    name: 'Viêm Ma Vương',
    look: 'forest:infernoLord',
    hp: 7200,
    atk: 215,
    def: 85,
    speed: 0.042,
    range: 120,
    cooldownMs: 1750,
    windupMs: 460,
    actionMs: 840,
    aoeRadius: 150,
    burnMs: 3500,
    stunMs: 650,
    boss: true,
  },
};

/**
 * Tướng thống lĩnh: tướng dẫn đầu đội hình ra trận cùng lính. Chỉ số lấy theo cấp tướng (heroStats) rồi nhân hệ số dưới đây
 * để quái của các màn đầu vẫn có sức ép.
 * - Hào quang: lính đứng gần tướng đánh mạnh hơn.
 * - Cứ mỗi `strikeEvery` đòn, đòn kế tiếp là đòn thống lĩnh đánh lan.
 * - Gục thì về thành, sau `reviveMs` trở lại ở cổng với đầy máu.
 * - Không chạy quá xa hàng lính để hào quang còn tác dụng và vẫn nằm trong khung nhìn.
 */
export const COMMANDER = {
  hpMult: 0.6,
  atkMult: 0.4,
  /** Tốc chạy đấu trường (đơn vị/giây) đổi sang px/ms của sân này. */
  speedMult: 0.0009,
  /** Thời lượng tối đa một đòn đánh thường (ms mô phỏng). Lúc trúng đòn lấy theo hoạt ảnh của từng tướng. */
  actionMs: 560,
  auraRadius: 240,
  auraAtk: 0.15,
  strikeEvery: 4,
  strikeMult: 2.4,
  strikeRadius: 120,
  reviveMs: 12_000,
  /** Tướng chỉ đuổi quái trong vùng này: tối đa `leash` px tính từ cổng, hoặc `aheadOfTroops` px trước lính đi đầu nếu lính đã tiến xa hơn. */
  leash: 560,
  aheadOfTroops: 220,
};
/** Mã kind của tướng thống lĩnh trong DefenseSim (lính là 0..7, quái là -1). */
export const COMMANDER_KIND = -2;

export const STAGE_GROWTH = 0.35;

export function stageMult(stage: number): number {
  return 1 + STAGE_GROWTH * (Math.max(1, Math.floor(stage)) - 1);
}

/** Danh sách quái của một đợt (1..DEFENSE_WAVES), theo thứ tự xuất hiện. */
export function waveEnemies(stage: number, wave: number, totalWaves = DEFENSE_WAVES): EnemyType[] {
  const s = Math.max(1, Math.floor(stage));
  const grunts = 3 + wave + Math.floor(s / 2);
  const runners = wave >= 2 ? wave - 1 + Math.floor(s / 3) : 0;
  const brutes = wave === totalWaves ? 1 + Math.floor(s / 3) : wave >= 3 ? Math.floor(s / 4) : 0;
  const out: EnemyType[] = [];
  // Xen kẽ để quái nhanh không dồn cả lên đầu.
  for (let i = 0; i < grunts; i++) {
    out.push('grunt');
    if (i < runners) out.push('runner');
  }
  for (let i = grunts; i < runners; i++) out.push('runner');
  for (let i = 0; i < brutes; i++) out.push('brute');
  return out;
}

/** Thành: máu, phòng thủ và tháp tên theo cấp Thành chính. */
export function castleStats(castleLevel: number): { hp: number; def: number; arrowDmg: number; arrowEveryMs: number; arrowRange: number } {
  const L = Math.max(1, Math.floor(castleLevel));
  return { hp: 2500 + 800 * (L - 1), def: 25 + 5 * (L - 1), arrowDmg: 40 + 15 * (L - 1), arrowEveryMs: 1200, arrowRange: 560 };
}

/** Phần thưởng lần đầu qua màn (đi qua RewardService với mã riêng). */
export function defenseReward(stage: number): { resources: Resources; xp: number; heroXp: number } {
  const s = Math.max(1, Math.floor(stage));
  return { resources: { gold: 300 * s, wood: 150 * s, stone: 120 * s, knowledge: 3 + s }, xp: 25 * s, heroXp: 35 * s };
}

// ============================================================================
// CHẾ ĐỘ ENDGAME 1: CÔNG THÀNH CHIẾN (2 THÀNH ĐỐI ĐẦU · TRỤ HỘ THÀNH · ĐẠI PHÁO · XE CÔNG THÀNH)
// ============================================================================

/** Kích thước sân mở rộng cho Công Thành Chiến: Thành ta bên trái, Trụ Hộ Thành ở giữa, Pháo Đài Địch bên phải. */
export const SIEGE_FIELD = {
  width: 1960,
  bastionX: 1110,
  enemyGateX: 1710,
  enemyCastleX: 1825,
  /** Thời gian tối đa cho một trận Công Thành (6 phút mô phỏng). */
  timeLimitMs: 360_000,
  /** Khi Trụ Hộ Thành chưa bị phá, Pháo Đài Địch được giảm 65% sát thương nhận vào. */
  bastionShieldReduce: 0.65,
};

/** Mã kind đặc biệt cho Thiết Giáp Công Thành Xa (Xe Công Thành). */
export const SIEGE_RAM_KIND = -3;

export const SIEGE_MAX_STAGE = 15;

export interface SiegeFortressDef {
  stage: number;
  chapter: 1 | 2 | 3;
  chapterTitle: string;
  name: string;
  recommendedLevel: number;
  lore: string;
  bossGuard: 'treantBoss' | 'infernoBoss' | 'dual';
}

export const SIEGE_FORTRESSES: readonly SiegeFortressDef[] = [
  { stage: 1, chapter: 1, chapterTitle: 'Mặt trận I · Biên Ải Hắc Lâm', name: 'Đồn Tiền Tiêu Hắc Mộc', recommendedLevel: 55, lore: 'Chốt chặn đầu tiên của quân đoàn bóng tối với Trụ Hộ Thành gai độc và pháo hắc hỏa.', bossGuard: 'treantBoss' },
  { stage: 2, chapter: 1, chapterTitle: 'Mặt trận I · Biên Ải Hắc Lâm', name: 'Thành Cổ Rễ Máu', recommendedLevel: 60, lore: 'Bầy Hỏa Tích Xà nấp sau tường gỗ hóa thạch liên tục bắn lửa thiêu rụi đội tiên phong.', bossGuard: 'treantBoss' },
  { stage: 3, chapter: 1, chapterTitle: 'Mặt trận I · Biên Ải Hắc Lâm', name: 'Quan Ải Sương Đen', recommendedLevel: 65, lore: 'Đội kỵ kích Bóng Tốc tràn ra mỗi 12 giây hòng tập kích ngược về cổng thành của bạn.', bossGuard: 'treantBoss' },
  { stage: 4, chapter: 1, chapterTitle: 'Mặt trận I · Biên Ải Hắc Lâm', name: 'Pháo Đài Đầm Lầy Cổ Thụ', recommendedLevel: 70, lore: 'Đại pháo hắc ám nã đạn dồn dập bảo vệ Trụ Hộ Thành giữa chiến trường.', bossGuard: 'treantBoss' },
  { stage: 5, chapter: 1, chapterTitle: 'Mặt trận I · Biên Ải Hắc Lâm', name: 'Đại Thành Hắc Lâm Vương', recommendedLevel: 75, lore: 'Tổng hành dinh rừng rậm: Cổ Thụ Ma Thần và Viêm Ma Vương luân phiên xuất kích giữ cổng!', bossGuard: 'dual' },
  { stage: 6, chapter: 2, chapterTitle: 'Mặt trận II · Thành Trì Dung Nham', name: 'Thiết Thành Xích Hỏa', recommendedLevel: 78, lore: 'Tường thành đúc từ sắt nung đỏ, Người Đá Nham Thạch dàn hàng ngang cản bước quân đoàn.', bossGuard: 'infernoBoss' },
  { stage: 7, chapter: 2, chapterTitle: 'Mặt trận II · Thành Trì Dung Nham', name: 'Pháo Đài Hắc Thạch', recommendedLevel: 82, lore: 'Pháo hắc hỏa tăng tầm nổ và thiêu đốt mặt đất dưới chân hàng lính đỡ đòn.', bossGuard: 'infernoBoss' },
  { stage: 8, chapter: 2, chapterTitle: 'Mặt trận II · Thành Trì Dung Nham', name: 'Cửa Tử Lò Luyện Ngục', recommendedLevel: 86, lore: 'Quân thủ thành đông gấp bội; cần Xe Công Thành tông sập Trụ Hộ Thành thật nhanh.', bossGuard: 'infernoBoss' },
  { stage: 9, chapter: 2, chapterTitle: 'Mặt trận II · Thành Trì Dung Nham', name: 'Thành Hỏa Long Phản Nghịch', recommendedLevel: 90, lore: 'Hỏa lực tháp tên và đại pháo dày đặc thử thách sức chống chịu của đội hình 5 tướng.', bossGuard: 'dual' },
  { stage: 10, chapter: 2, chapterTitle: 'Mặt trận II · Thành Trì Dung Nham', name: 'Hoàng Thành Viêm Ngục', recommendedLevel: 93, lore: 'Pháo đài trung tâm núi lửa do song ma thần trấn thủ với lớp giáp đá dày kiên cố.', bossGuard: 'dual' },
  { stage: 11, chapter: 3, chapterTitle: 'Mặt trận III · Đế Đô Vực Thẳm', name: 'Quỷ Môn Quan Vực Thẳm', recommendedLevel: 95, lore: 'Cánh cổng dẫn vào vùng đất tối thượng. Đợt viện binh nào của địch cũng mang giáp tinh anh.', bossGuard: 'dual' },
  { stage: 12, chapter: 3, chapterTitle: 'Mặt trận III · Đế Đô Vực Thẳm', name: 'Pháo Đài Huyết Nguyệt', recommendedLevel: 97, lore: 'Đại pháo bắn liên hoàn kèm quân đoàn Người Đá phản công dữ dội về thành chính của bạn.', bossGuard: 'dual' },
  { stage: 13, chapter: 3, chapterTitle: 'Mặt trận III · Đế Đô Vực Thẳm', name: 'Thiên La Hắc Thành', recommendedLevel: 99, lore: 'Chỉ những quân đoàn tinh nhuệ nhất kèm Trống Trận đúng nhịp mới xuyên thủng được tiền đồn.', bossGuard: 'dual' },
  { stage: 14, chapter: 3, chapterTitle: 'Mặt trận III · Đế Đô Vực Thẳm', name: 'Nội Thành Hư Không', recommendedLevel: 100, lore: 'Pháo đài cận vệ cuối cùng trước Đế Đô. Hai đợt Đại Ma Thần giữ cổng, con nào máu cũng rất dày.', bossGuard: 'dual' },
  { stage: 15, chapter: 3, chapterTitle: 'Mặt trận III · Đế Đô Vực Thẳm', name: 'Đế Đô Vực Thẳm · Thần Thoại', recommendedLevel: 100, lore: 'Thử thách tối thượng của toàn cõi: đạp đổ Đế Đô Hắc Ám để khắc tên bá chủ thiên hạ!', bossGuard: 'dual' },
];

export function siegeFortress(stage: number): SiegeFortressDef {
  const idx = Math.max(0, Math.min(SIEGE_FORTRESSES.length - 1, Math.floor(stage) - 1));
  return SIEGE_FORTRESSES[idx];
}

/** Hệ số sức mạnh quân thủ thành ở Pháo Đài `stage` (1..15): khởi điểm đã ở ngưỡng Endgame! */
export function siegeMult(stage: number): number {
  const s = Math.max(1, Math.min(SIEGE_MAX_STAGE, Math.floor(stage)));
  return Number((4.0 * Math.pow(1.15, s - 1)).toFixed(2));
}

/** Chỉ số Pháo Đài Địch & Trụ Hộ Thành Ngoại Vi theo cấp Pháo Đài `stage` (1..15). */
export function enemyFortressStats(stage: number): {
  bastionHp: number;
  bastionDef: number;
  bastionArrowDmg: number;
  castleHp: number;
  castleDef: number;
  arrowDmg: number;
  arrowEveryMs: number;
  cannonDmg: number;
  cannonEveryMs: number;
  cannonRadius: number;
  garrisonEveryMs: number;
} {
  const s = Math.max(1, Math.min(SIEGE_MAX_STAGE, Math.floor(stage)));
  const m = siegeMult(s);
  return {
    bastionHp: Math.round(4500 * m),
    bastionDef: 45 + s * 11,
    bastionArrowDmg: Math.round(44 * m),
    castleHp: Math.round(10500 * m),
    castleDef: 65 + s * 16,
    arrowDmg: Math.round(55 * m),
    arrowEveryMs: Math.max(720, 1200 - s * 28),
    cannonDmg: Math.round(92 * m),
    cannonEveryMs: Math.max(3800, 6200 - s * 150),
    cannonRadius: 118,
    garrisonEveryMs: Math.max(9200, 14_000 - s * 280),
  };
}

/** Đội quân viện binh mở cổng phản kích định kỳ từ Pháo Đài Địch. */
export function siegeGarrisonWave(stage: number, waveNo: number): EnemyType[] {
  const s = Math.max(1, Math.floor(stage));
  const out: EnemyType[] = ['grunt', 'runner'];
  if (s >= 2 || waveNo >= 2) out.push('salamander');
  if (s >= 4) out.push('grunt', 'salamander');
  if (s >= 5 || waveNo % 2 === 0) out.push('golem');
  else out.push('brute');
  if (s >= 9 && waveNo % 2 === 1) out.push('runner', 'golem');
  if (s >= 12) out.push('salamander', 'brute');
  return out;
}

export const siegeRewardId = (stage: number) => `siege:stage:${Math.max(1, Math.floor(stage))}`;

/** Thưởng lớn lần đầu đạp đổ Pháo Đài Công Thành `stage` (1..15). */
export function siegeReward(stage: number): { resources: Resources; xp: number; heroXp: number } {
  const s = Math.max(1, Math.min(SIEGE_MAX_STAGE, Math.floor(stage)));
  return {
    resources: {
      gold: 1800 + 950 * s,
      wood: 900 + 480 * s,
      stone: 900 + 520 * s,
      knowledge: 18 + 6 * s,
    },
    xp: 140 + 55 * s,
    heroXp: 260 + 110 * s,
  };
}

/** Thưởng cày lại Pháo Đài đã chinh phục. */
export function siegeRepeatReward(stage: number): { resources: Partial<Resources>; heroXp: number } {
  const s = Math.max(1, Math.min(SIEGE_MAX_STAGE, Math.floor(stage)));
  return {
    resources: { gold: 450 + 180 * s, stone: 200 + 90 * s, knowledge: 3 + Math.floor(s / 3) },
    heroXp: 75 + 25 * s,
  };
}

// ============================================================================
// CHẾ ĐỘ ENDGAME 2: HUYẾT CHIẾN TỬ THỦ (THỦ THÀNH VÔ TẬN · ĐỘT BIẾN ĐỢT · ĐẠI BOSS MỖI 5 ĐỢT)
// ============================================================================

export type EndlessAffixId = 'onslaught' | 'blitz' | 'ironclad' | 'bloodmoon';

export interface EndlessAffixDef {
  id: EndlessAffixId;
  label: string;
  desc: string;
  speedMult: number;
  hpMult: number;
  defBonus: number;
}

/** Hiệu ứng đột biến của từng đợt trong Huyết Chiến Tử Thủ. */
export function endlessWaveAffix(wave: number): EndlessAffixDef {
  const w = Math.max(1, Math.floor(wave));
  if (w % 5 === 0) {
    return {
      id: 'bloodmoon',
      label: 'Huyết Nguyệt Đại Boss',
      desc: 'Đại Ma Thần đích thân dẫn quân tinh anh công phá cổng thành! Toàn quân địch +15% Máu & Tốc chạy.',
      speedMult: 1.15,
      hpMult: 1.15,
      defBonus: 20,
    };
  }
  if (w % 4 === 2) {
    return {
      id: 'blitz',
      label: 'Cuồng Phong Đột Kích',
      desc: 'Quân tiên phong và Hỏa Tích Xà lao tới với tốc độ tăng +35%.',
      speedMult: 1.35,
      hpMult: 1,
      defBonus: 0,
    };
  }
  if (w % 4 === 3) {
    return {
      id: 'ironclad',
      label: 'Thiết Giáp Phá Thành',
      desc: 'Người Đá Nham Thạch & Bóng Khổng Lồ khoác giáp sắt (+25% Máu, +35 Phòng thủ).',
      speedMult: 1,
      hpMult: 1.25,
      defBonus: 35,
    };
  }
  return {
    id: 'onslaught',
    label: 'Quân Đoàn Ám Ảnh',
    desc: 'Quân đoàn hỗn hợp cận chiến và phun lửa ép cổng liên hoàn.',
    speedMult: 1.05,
    hpMult: 1.05,
    defBonus: 10,
  };
}

/** Hệ số sức mạnh quái ở Đợt `wave` của Tử Thủ Vô Tận: khởi đầu ngay từ ngưỡng Endgame (4.4x) và tăng luỹ tiến! */
export function endlessWaveMult(wave: number): number {
  const w = Math.max(1, Math.floor(wave));
  return Number((4.4 * Math.pow(1.15, w - 1)).toFixed(2));
}

/** Đội hình quái của Đợt `wave` trong Huyết Chiến Tử Thủ (vô hạn đợt). */
export function endlessWaveEnemies(wave: number): EnemyType[] {
  const w = Math.max(1, Math.floor(wave));
  const affix = endlessWaveAffix(w);
  const out: EnemyType[] = [];
  const grunts = 3 + Math.min(10, Math.floor(w * 0.7));
  const runners = 2 + Math.min(9, Math.floor(w * 0.6));
  const salamanders = 1 + Math.min(7, Math.floor(w / 2));
  const heavies = 1 + Math.min(6, Math.floor(w / 3));

  for (let i = 0; i < Math.max(grunts, runners); i++) {
    if (i < grunts) out.push('grunt');
    if (i < runners) out.push('runner');
    if (i < salamanders) out.push('salamander');
  }
  for (let i = 0; i < heavies; i++) {
    out.push(affix.id === 'ironclad' || i % 2 === 0 ? 'golem' : 'brute');
  }
  if (w % 5 === 0) {
    out.push(w % 10 === 0 ? 'infernoBoss' : 'treantBoss');
    if (w >= 15) out.push('treantBoss');
  }
  return out;
}

/**
 * Tử Thủ: số quái còn sống tối đa trên sân. Đủ số này thì quái đang chờ ra và đợt kế tiếp tạm hoãn tới khi sân thưa bớt,
 * để đợt cao không dồn thành đống làm máy yếu bị giật.
 */
export const ENDLESS_FIELD_CAP = 32;
/** Tử Thủ: số con tối đa của một đợt. Đợt đông hơn thì gộp quái nhỏ thành quái tinh anh mạnh gấp đôi. */
export const ENDLESS_WAVE_UNIT_CAP = 22;

/** Quái nhỏ được gộp đôi khi đợt quá đông (quái nặng và boss giữ nguyên). */
const PACKABLE: readonly EnemyType[] = ['grunt', 'runner', 'salamander'];

/**
 * Gộp đợt Tử Thủ cho gọn: khi đợt có hơn ENDLESS_WAVE_UNIT_CAP con, gộp từng đôi quái nhỏ cùng loại thành một con tinh anh
 * có `power` 2 (máu và đánh gấp đôi, đợt rất đông thì gấp 4), nên tổng sức đợt không đổi mà số con trên sân ít đi. Giữ thứ tự xuất hiện.
 */
export function packEndlessWave(list: readonly EnemyType[], cap = ENDLESS_WAVE_UNIT_CAP): { type: EnemyType; power: number }[] {
  const out = list.map((type) => ({ type, power: 1 }));
  // Gộp đôi quái nhỏ cùng loại, cùng sức (ưu tiên sức nhỏ nhất) tới khi đủ gọn; tối đa gấp 4 mỗi con.
  for (let power = 1; power <= 2 && out.length > cap; power *= 2) {
    let changed = true;
    while (out.length > cap && changed) {
      changed = false;
      for (const t of PACKABLE) {
        if (out.length <= cap) break;
        const a = out.findIndex((u) => u.type === t && u.power === power);
        if (a < 0) continue;
        const b = out.findIndex((u, i) => i > a && u.type === t && u.power === power);
        if (b < 0) continue;
        out[a].power = power * 2;
        out.splice(b, 1);
        changed = true;
      }
    }
  }
  return out;
}

export const endlessWaveRewardId = (wave: number) => `endless:wave:${Math.max(1, Math.floor(wave))}`;

/** Phần thưởng một lần cho mỗi đợt kỷ lục mới đạt được trong Tử Thủ Vô Tận. */
export function endlessWaveMilestoneReward(wave: number): { resources: Resources; xp: number; heroXp: number } {
  const w = Math.max(1, Math.floor(wave));
  const bossBonus = w % 5 === 0 ? 2 : 1;
  return {
    resources: {
      gold: (380 + 95 * w) * bossBonus,
      wood: (180 + 45 * w) * bossBonus,
      stone: (180 + 45 * w) * bossBonus,
      knowledge: (4 + Math.floor(w / 2)) * bossBonus,
    },
    xp: (35 + 8 * w) * bossBonus,
    heroXp: (65 + 16 * w) * bossBonus,
  };
}

/** Chiến lợi phẩm thưởng thêm cuối mỗi lượt Tử Thủ (tỉ lệ theo số đợt đã chặn được). */
export function endlessBattleLoot(wavesCleared: number): { resources: Partial<Resources>; heroXp: number } | null {
  const w = Math.max(0, Math.floor(wavesCleared));
  if (w <= 0) return null;
  return {
    resources: {
      gold: 160 * w,
      wood: 65 * w,
      stone: 65 * w,
      knowledge: Math.max(1, Math.floor(w * 0.8)),
    },
    heroXp: 28 * w,
  };
}

// ============================================================================
// 3 QUÂN LỆNH CHIẾN THUẬT (DÙNG TRONG CÔNG THÀNH & THỦ THÀNH)
// ============================================================================

export type WarOrderSlot = 1 | 2 | 3;

export interface WarOrderSpec {
  slot: WarOrderSlot;
  key: 'R' | 'T' | 'Y';
  name: string;
  desc: string;
  cooldownMs: number;
  cost: Partial<Resources>;
  /** Giá bằng vàng đào trong trận (khi trận có mỏ vàng thì chỉ trả bằng vàng này). */
  goldCost: number;
}

export const WAR_ORDER_TUNING = {
  /** Thiết Giáp Công Thành Xa (Phím R ở Công Thành): máu cao, miễn khống chế, ×3.5 sát thương lên Trụ & Thành Địch. */
  ram: {
    baseHp: 6500,
    hpPerCastleLv: 950,
    baseAtk: 340,
    atkPerCastleLv: 55,
    buildingMult: 3.5,
    def: 120,
    speed: 0.062,
    range: 88,
    cooldownMs: 1450,
    orderCooldownMs: 18_000,
    cost: { gold: 180, wood: 90 } as Partial<Resources>,
  },
  /** Gia Cố Thành Trì (Phím R ở Thủ Thành): hồi 15% máu thành + giảm 45% sát thương lên thành & ×2 tốc bắn tháp tên trong 8s. */
  fortify: {
    healPct: 0.15,
    dmgReduce: 0.45,
    arrowSpeedMult: 2,
    durationMs: 8000,
    orderCooldownMs: 18_000,
    cost: { gold: 150, stone: 80 } as Partial<Resources>,
  },
  /** Mưa Hỏa Tiễn (Phím T): dội mưa tên lửa xuống cụm địch đông nhất, nổ diện rộng + thiêu đốt 4s. */
  volley: {
    radius: 230,
    baseDmg: 480,
    dmgPerCastleLv: 95,
    burnMs: 4000,
    orderCooldownMs: 16_000,
    cost: { gold: 160 } as Partial<Resources>,
  },
  /** Trống Trận Tổng Công (Phím Y): hồi 10% máu toàn quân + tăng 35% tốc đánh & 25% tốc chạy trong 8s. */
  drum: {
    healPct: 0.1,
    aspdBonus: 0.35,
    moveBonus: 0.25,
    durationMs: 8000,
    orderCooldownMs: 22_000,
    cost: { gold: 200 } as Partial<Resources>,
  },
};

export function warOrdersForMode(mode: DefenseMode): [WarOrderSpec, WarOrderSpec, WarOrderSpec] {
  const first: WarOrderSpec =
    mode === 'siege'
      ? {
          slot: 1,
          key: 'R',
          name: 'Xe Công Thành',
          desc: 'Gọi Thiết Giáp Công Thành Xa miễn khống chế, lao thẳng húc Trụ & Thành Địch (×3,5 sát thương phá thành).',
          cooldownMs: WAR_ORDER_TUNING.ram.orderCooldownMs,
          cost: WAR_ORDER_TUNING.ram.cost,
          goldCost: WAR_ORDER_GOLD.ram,
        }
      : {
          slot: 1,
          key: 'R',
          name: 'Gia Cố Thành',
          desc: 'Hồi ngay 15% Máu Thành, dựng Khiên Thành giảm 45% sát thương và tăng gấp đôi tốc bắn Tháp Tên trong 8 giây.',
          cooldownMs: WAR_ORDER_TUNING.fortify.orderCooldownMs,
          cost: WAR_ORDER_TUNING.fortify.cost,
          goldCost: WAR_ORDER_GOLD.fortify,
        };
  return [
    first,
    {
      slot: 2,
      key: 'T',
      name: 'Mưa Hỏa Tiễn',
      desc: 'Bắn loạt mưa tên lửa cầu vồng xuống vùng giao tranh dày nhất, gây sát thương lớn và thiêu đốt 4 giây.',
      cooldownMs: WAR_ORDER_TUNING.volley.orderCooldownMs,
      cost: WAR_ORDER_TUNING.volley.cost,
      goldCost: WAR_ORDER_GOLD.volley,
    },
    {
      slot: 3,
      key: 'Y',
      name: 'Trống Trận',
      desc: 'Thúc trống tổng công 8 giây: hồi ngay 10% Máu cho toàn quân, tăng +35% Tốc đánh và +25% Tốc chạy.',
      cooldownMs: WAR_ORDER_TUNING.drum.orderCooldownMs,
      cost: WAR_ORDER_TUNING.drum.cost,
      goldCost: WAR_ORDER_GOLD.drum,
    },
  ];
}
