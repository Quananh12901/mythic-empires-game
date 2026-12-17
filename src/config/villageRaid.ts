import type { BuildingTypeId, Resources } from '../core/types';
import { ENEMY_TYPES, type EnemyType } from './defense';
import { enemyBuffFor } from './enemyBuff';
import { durability } from './evolution';
import { HEROES, heroTierOf, STAT_GROWTH_PER_LEVEL, TIER_STAT_MULT } from './heroes';

/**
 * Tập kích làng: quái kéo tới đánh công trình trong làng, đội hình tướng ra thủ bằng đòn đánh và chiêu của mình.
 * Mô phỏng chạy trên lưới ô của làng (đơn vị là ô), còn các số của tướng và quái gốc tính bằng px của sân đấu,
 * nên mọi khoảng cách và tốc độ đổi qua RAID_TILE_PX.
 */

/** Một ô làng bằng bao nhiêu px sân đấu khi đổi tầm đánh, tầm chiêu và tốc độ. */
export const RAID_TILE_PX = 70;

/** Số đợt quái mỗi trận. */
export const RAID_WAVES = 3;
/** Đợt đầu tới sau (ms) để kịp xếp tướng. */
export const RAID_FIRST_WAVE_MS = 5000;
/** Nghỉ giữa hai đợt sau khi đợt trước bị dọn sạch (ms). */
export const RAID_WAVE_GAP_MS = 4000;
/** Đợt tiếp theo tới sau tối đa chừng này (ms) dù đợt trước chưa dọn xong. */
export const RAID_WAVE_MAX_MS = 45_000;
/** Mỗi quái trong một đợt cách nhau (ms). */
export const RAID_SPAWN_GAP_MS = 450;

/** Tướng gục sau bao lâu thì đứng dậy ở Nhà chính (ms). */
export const RAID_REVIVE_MS = 15_000;
/** Tướng được lệnh gác một chỗ thì chỉ đuổi quái trong bán kính này (ô) quanh chỗ đó. */
export const RAID_GUARD_RADIUS = 5;
/** Tướng gác mà không có quái trong vùng gác chừng này (ms) thì tự đi đánh tiếp. */
export const RAID_GUARD_IDLE_MS = 6000;
/** Quái bỏ công trình quay sang đánh tướng khi tướng đứng gần hơn mức này (ô). */
export const RAID_HERO_AGGRO = 2.2;
/** Nghỉ tối thiểu giữa hai chiêu của cùng một tướng khi tự ra chiêu (ms). */
export const RAID_AUTO_SKILL_GAP_MS = 1400;

/** Chi phí đi qua ô có tường và ô công trình khác khi quái tìm đường. Quái thà đi vòng còn hơn phá tường dày. */
export const RAID_PATH_COST = { free: 1, wall: 9, building: 40 } as const;

/** Số trận có thưởng mỗi ngày. Trận sau đó vẫn chơi được nhưng không có thưởng. */
export const RAID_DAILY_REWARDS = 3;

export const raidRewardId = (day: string, n: number) => `daily:raid:${day}:${n}`;

/**
 * Hệ số sức quái so với sức tướng ở cấp trung bình của đội, theo số tướng đi thủ (1 tướng: 0.45, 5 tướng: 0.75).
 * Quái lớn theo cấp tướng như tướng lớn theo cấp, nên trận giữ độ khó gần như nhau từ cấp 1 tới cấp 100
 * (tướng mạnh thêm nhờ mở chiêu mới).
 */
export function raidEnemyScale(teamSize: number): number {
  return 0.375 + 0.075 * Math.min(5, Math.max(1, Math.floor(teamSize)));
}

/** Hệ số sức tướng khi thủ làng. Để 1 (không tăng sức tướng), nên quái chỉ nhận mức tăng sức chung ENEMY_BUFF theo cấp. */
export const RAID_HERO_MULT = { hp: 1, atk: 1 } as const;

/** Sức tướng ở một cấp so với cấp 1 (theo cùng công thức với heroStats). */
export function heroPowerAt(level: number): number {
  const lv = Math.min(100, Math.max(1, Math.floor(level)));
  return (1 + STAT_GROWTH_PER_LEVEL * (lv - 1)) * TIER_STAT_MULT[heroTierOf(lv, HEROES.kael) - 1];
}

/** Cấp trung bình của đội đi thủ (làm tròn xuống, tối thiểu 1). */
export function raidTeamLevel(levels: readonly number[]): number {
  if (!levels.length) return 1;
  return Math.max(1, Math.floor(levels.reduce((s, l) => s + Math.max(1, l), 0) / levels.length));
}

/**
 * Bậc độ khó của trận: quyết định số và loại quái, không đổi chỉ số. Lớn theo cấp đội nhưng không vượt quá
 * (cấp Nhà chính + 1), để làng nhỏ không bị cả đoàn quái lớn kéo tới, và không vượt quá (2 + 2 × số tướng),
 * để một tướng một mình vẫn giữ được làng.
 */
export function raidStage(teamLevel: number, townhallLevel = 25, teamSize = 5): number {
  const byLevel = Math.min(13, 1 + Math.floor((Math.max(1, teamLevel) - 1) / 8));
  const size = Math.min(5, Math.max(1, Math.floor(teamSize)));
  return Math.max(1, Math.min(byLevel, Math.floor(townhallLevel) + 1, 2 + 2 * size));
}

/**
 * Danh sách quái của một đợt (1..RAID_WAVES), theo thứ tự xuất hiện. Đội càng đông tướng thì quái càng đông:
 * số lính thường nhân (0.7 + 0.15 × số tướng), nên 1 tướng gặp ít quái hơn đội 5 tướng.
 */
export function raidWaveEnemies(stage: number, wave: number, teamSize = 1): EnemyType[] {
  const base = raidWaveBase(stage, wave);
  const factor = 0.7 + 0.15 * Math.min(5, Math.max(1, Math.floor(teamSize)));
  const grunts = base.filter((t) => t === 'grunt').length;
  const runners = base.filter((t) => t === 'runner').length;
  const g = Math.max(2, Math.round(grunts * factor));
  const r = Math.max(1, Math.round(runners * factor));
  const rest = base.filter((t) => t !== 'grunt' && t !== 'runner');
  const out: EnemyType[] = [];
  for (let i = 0; i < g; i++) out.push('grunt');
  for (let i = 0; i < r; i++) out.push('runner');
  return out.concat(rest);
}

function raidWaveBase(stage: number, wave: number): EnemyType[] {
  const s = Math.max(1, Math.floor(stage));
  const extra = Math.min(6, Math.floor((s - 1) / 2));
  const out: EnemyType[] = [];
  const push = (t: EnemyType, n: number) => {
    for (let i = 0; i < n; i++) out.push(t);
  };
  if (wave <= 1) {
    push('grunt', 3 + Math.floor(extra / 2));
    push('runner', 2 + Math.floor(extra / 3));
  } else if (wave === 2) {
    push('grunt', 4 + Math.floor(extra / 2));
    push('runner', 2 + Math.floor(extra / 3));
    push('salamander', s >= 2 ? 1 + Math.floor(extra / 3) : 0);
    push('brute', s >= 5 ? 1 : 0);
  } else {
    push('grunt', 4 + Math.floor(extra / 2));
    push('runner', 3 + Math.floor(extra / 3));
    push('salamander', s >= 3 ? 2 : 1);
    push('brute', 1);
    push('golem', s >= 4 ? 1 + Math.floor(extra / 4) : 0);
  }
  return out;
}

export interface RaidEnemyStats {
  type: EnemyType;
  name: string;
  hp: number;
  /** Sát thương lên tướng. */
  atk: number;
  /** Sát thương lên công trình: lớn theo độ bền công trình ở cấp Nhà chính, không theo cấp tướng. */
  siegeAtk: number;
  def: number;
  /** Ô mỗi giây. */
  speed: number;
  /** Tầm đánh (ô). */
  range: number;
  cooldownMs: number;
  windupMs: number;
  aoe: number;
  burnMs: number;
  stunMs: number;
}

/** Chỉ số một quái tập kích theo cấp đội và cấp Nhà chính. Quái luôn nhận mức tăng sức chung theo cấp (enemyBuffFor). */
export function raidEnemyStats(type: EnemyType, teamLevel: number, townhallLevel: number, teamSize = 1): RaidEnemyStats {
  const d = ENEMY_TYPES[type];
  const buff = enemyBuffFor(teamLevel);
  const power = heroPowerAt(teamLevel) * raidEnemyScale(teamSize);
  const th = Math.max(1, Math.floor(townhallLevel));
  return {
    type,
    name: d.name,
    hp: Math.round(d.hp * power * buff.hpMult),
    atk: Math.round(d.atk * power * buff.atkMult),
    siegeAtk: Math.round(d.atk * (durability(1000, th) / 1000) * 0.5 * buff.atkMult),
    def: Math.round(d.def * Math.sqrt(power)),
    speed: (d.speed * 1000) / RAID_TILE_PX,
    range: Math.max(0.95, d.range / RAID_TILE_PX),
    cooldownMs: d.cooldownMs,
    windupMs: d.windupMs,
    aoe: (d.aoeRadius ?? 0) / RAID_TILE_PX,
    burnMs: d.burnMs ?? 0,
    stunMs: d.stunMs ?? 0,
  };
}

/** Nhà chính tự bắn tên vào quái gần nhất. */
export function townhallArrow(level: number): { dmg: number; everyMs: number; range: number } {
  const lv = Math.max(1, Math.floor(level));
  return { dmg: 30 + 14 * (lv - 1), everyMs: 1400, range: 7 };
}

/** Thưởng khi giữ được làng, theo cấp Nhà chính. */
export function raidReward(townhallLevel: number): { resources: Partial<Resources>; heroXp: number } {
  const th = Math.max(1, Math.floor(townhallLevel));
  return {
    resources: { gold: 300 * th, wood: 200 * th, stone: 160 * th, knowledge: 2 + th },
    heroXp: 60 + 20 * th,
  };
}

/** Công trình không bị quái nhắm làm mục tiêu chính (vẫn bị phá nếu chắn đường). */
export const RAID_IGNORED_TARGETS: readonly BuildingTypeId[] = ['wall'];

/** Đổi chỉ số chiêu từ px sân đấu sang ô. */
export const toTiles = (px: number | undefined, fallback = 0) => (px == null ? fallback : px / RAID_TILE_PX);

/** Số thứ tự trận có thưởng tiếp theo trong ngày (1..RAID_DAILY_REWARDS), hoặc null khi đã nhận đủ. */
export function nextRaidRewardSlot(day: string, hasClaimed: (id: string) => boolean): number | null {
  for (let n = 1; n <= RAID_DAILY_REWARDS; n++) if (!hasClaimed(raidRewardId(day, n))) return n;
  return null;
}
