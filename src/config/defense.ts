import type { Resources } from '../core/types';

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

export type EnemyType = 'grunt' | 'runner' | 'brute';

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
}

/** Chỉ số quái ở màn 1. Mỗi màn sau mạnh thêm STAGE_GROWTH. */
export const ENEMY_TYPES: Record<EnemyType, EnemyTypeDef> = {
  grunt: { name: 'Bóng lính', look: 'shadow', hp: 380, atk: 38, def: 10, speed: 0.055, range: 70, cooldownMs: 1250, windupMs: 320, actionMs: 620 },
  runner: { name: 'Bóng tốc', look: 'shadowRunner', hp: 220, atk: 26, def: 5, speed: 0.1, range: 66, cooldownMs: 1000, windupMs: 280, actionMs: 560 },
  brute: { name: 'Bóng khổng lồ', look: 'shadowBoss', hp: 1500, atk: 80, def: 25, speed: 0.04, range: 86, cooldownMs: 1600, windupMs: 420, actionMs: 720 },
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
