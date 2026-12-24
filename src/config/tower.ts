import type { Resources } from '../core/types';
import type { BossId } from './bosses';
import { FOREST_UNITS, type ForestUnitId } from './forest';

/**
 * Tháp thử thách: chuỗi tầng đánh trong đấu trường, quái lấy từ mọi chương.
 *
 * - Tầng N mở khi đã qua tầng N-1. Mỗi tầng chỉ thưởng lần đầu (mã `tower:floor:N` qua RewardService),
 *   nên tiến trình tháp suy ra từ các phần thưởng đã nhận, bản lưu không cần trường mới.
 * - Tầng chia hết cho 5 là tầng boss. Mỗi vùng 10 tầng có hai boss khác nhau, đỉnh tháp là Vô Minh (`TOWER_BOSSES`).
 * - Tầng thường có 2 đến 5 quái, chọn theo hạt giống của số tầng nên mỗi tầng luôn giống nhau.
 * - Mỗi tầng có cấp đề xuất (`towerLevel`). Quái cố định theo chỉ số của tướng ở cấp đó (BattleConfig.enemyLevel),
 *   không đổi khi tướng người chơi lên cấp. Hệ số tầng chỉ cộng nhẹ vì chỉ số mẫu đã tăng theo cấp.
 */

export const TOWER_MAX_FLOOR = 60;

/** Cấp đề xuất của tầng: tầng 1 là cấp 1, tầng 60 là cấp 100, tăng đều. Quái cố định theo cấp này, không theo tướng người chơi. */
export function towerLevel(floor: number): number {
  const f = Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.floor(floor)));
  return Math.round(1 + (99 * (f - 1)) / (TOWER_MAX_FLOOR - 1));
}

/** Máu quái nhân thêm mỗi tầng sau tầng 1 (nhỏ, vì công tướng mẫu đã tăng theo cấp đề xuất). */
export const TOWER_HP_STEP = 0.01;
/** Sức đánh quái nhân thêm mỗi tầng sau tầng 1. */
export const TOWER_ATK_STEP = 0.008;

export interface TowerEnemy {
  unit: ForestUnitId;
  name: string;
  hpMult: number;
  atkMult: number;
  x: number;
  y: number;
}

export interface TowerReward {
  resources: Partial<Resources>;
  xp: number;
  heroXp: number;
}

/** Chỗ đứng cho tối đa 5 quái, theo thứ tự lấp. */
const SPOTS: { x: number; y: number }[] = [
  { x: 870, y: 470 },
  { x: 960, y: 405 },
  { x: 980, y: 545 },
  { x: 1060, y: 470 },
  { x: 880, y: 560 },
];

/** Quái thường mở dần theo tầng. */
const REGULARS: { unit: ForestUnitId; from: number }[] = [
  { unit: 'wolf', from: 1 },
  { unit: 'shadowRunner', from: 1 },
  { unit: 'salamander', from: 2 },
  { unit: 'shadowSoldier', from: 3 },
];
/** Quái tinh anh: tầng thường từ tầng 6 có một con, từ tầng 21 có hai con. */
const ELITES: { unit: ForestUnitId; from: number }[] = [
  { unit: 'alphaWolf', from: 6 },
  { unit: 'lavaGolem', from: 11 },
  { unit: 'shadowBrute', from: 16 },
];

export const isBossFloor = (floor: number): boolean => floor % 5 === 0;

/** Boss của tầng 5, 10, 15… tới 60. Boss cuối mỗi vùng hợp với cảnh của vùng đó. */
const TOWER_BOSSES: readonly BossId[] = [
  'treantBoss', 'shadowLord', // Linh Lâm
  'treantBoss', 'infernoLord', // Tinh Quáng
  'shadowLord', 'pharaoh', // Sa Mạc Cổ
  'infernoLord', 'frostQueen', // Băng Quan
  'pharaoh', 'infernoLord', // Hỏa Ngục
  'frostQueen', 'voMinh', // Thiên Đài
];

export function towerBoss(floor: number): BossId {
  return TOWER_BOSSES[Math.max(0, Math.min(TOWER_BOSSES.length - 1, Math.ceil(floor / 5) - 1))];
}

/** Bộ sinh số giả ngẫu nhiên nhỏ (mulberry32) để tầng luôn giống nhau. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Boss tầng thấp nhẹ tay hơn vì lúc đó thường chỉ có một tướng. Từ tầng 20 trở lên người chơi đã có Phó tướng,
 * boss trâu và đau dần tới đỉnh tháp.
 */
export const towerBossHpScale = (floor: number): number => 0.9 + 0.015 * Math.max(0, floor - 20);
export const towerBossAtkScale = (floor: number): number => 0.86 + 0.0065 * Math.max(0, floor - 20);
export const towerHpScale = (floor: number): number => 1 + TOWER_HP_STEP * (floor - 1);
export const towerAtkScale = (floor: number): number => 1 + TOWER_ATK_STEP * (floor - 1);

/** Danh sách quái của một tầng (đã nhân hệ số tầng). */
export function towerEnemies(floor: number, boss: BossId = towerBoss(floor)): TowerEnemy[] {
  const f = Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.floor(floor)));
  const hpK = towerHpScale(f);
  const atkK = towerAtkScale(f);
  const make = (unit: ForestUnitId, spot: { x: number; y: number }, hpK2 = 1, atkK2 = 1): TowerEnemy => {
    const d = FOREST_UNITS[unit];
    return { unit, name: d.name, hpMult: d.hpMult * hpK * hpK2, atkMult: d.atkMult * atkK * atkK2, x: spot.x, y: spot.y };
  };
  if (isBossFloor(f)) {
    // Boss đứng giữa; từ tầng 20 có thêm hai quái thường hộ vệ.
    const list = [make(boss, { x: 1020, y: 480 }, towerBossHpScale(f), towerBossAtkScale(f))];
    if (f >= 20) {
      const r = rng(f * 7919);
      const pool = REGULARS.filter((q) => q.from <= f);
      list.push(make(pool[Math.floor(r() * pool.length)].unit, { x: 880, y: 410 }));
      list.push(make(pool[Math.floor(r() * pool.length)].unit, { x: 890, y: 555 }));
    }
    return list;
  }
  const r = rng(f * 2654435761);
  const count = Math.min(5, 2 + Math.floor((f - 1) / 6));
  const elites = f >= 21 ? 2 : f >= 6 ? 1 : 0;
  const elitePool = ELITES.filter((q) => q.from <= f);
  const regPool = REGULARS.filter((q) => q.from <= f);
  const units: ForestUnitId[] = [];
  for (let i = 0; i < elites && elitePool.length; i++) units.push(elitePool[Math.floor(r() * elitePool.length)].unit);
  while (units.length < count) units.push(regPool[Math.floor(r() * regPool.length)].unit);
  // Đông quái thì mỗi con bớt máu một chút để tổng máu tầng tăng đều.
  const crowd = 1 - 0.06 * (count - 2);
  return units.map((u, i) => make(u, SPOTS[i], crowd));
}

/** Mã quái cần tải tranh cho một tầng. */
export function towerUnits(floor: number): ForestUnitId[] {
  return [...new Set(towerEnemies(floor).map((e) => e.unit))];
}

const round10 = (n: number) => Math.round(n / 10) * 10;

/** Thưởng lần đầu qua tầng. Tầng boss gấp đôi tài nguyên và thêm tri thức. */
export function towerReward(floor: number): TowerReward {
  const boss = isBossFloor(floor);
  const k = boss ? 2 : 1;
  return {
    resources: {
      gold: round10((200 + 80 * floor) * k),
      wood: round10((80 + 30 * floor) * k),
      stone: round10((80 + 30 * floor) * k),
      knowledge: 1 + Math.floor(floor / 3) + (boss ? 5 : 0),
    },
    xp: 10 + 3 * floor,
    heroXp: 15 + 5 * floor + (boss ? 40 : 0),
  };
}

export const towerRewardId = (floor: number): string => `tower:floor:${floor}`;

/** Tầng cao nhất đã qua, suy từ phần thưởng đã nhận. */
export function highestTowerFloor(hasClaimed: (id: string) => boolean): number {
  let n = 0;
  while (n < TOWER_MAX_FLOOR && hasClaimed(towerRewardId(n + 1))) n++;
  return n;
}

/** Tên ngắn của tầng để hiện trên giao diện. */
export function towerFloorLabel(floor: number): string {
  if (!isBossFloor(floor)) return `Tầng ${floor}`;
  return `Tầng ${floor} · Boss ${FOREST_UNITS[towerBoss(floor)].name}`;
}
