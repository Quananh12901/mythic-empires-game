/**
 * Đấu người chơi: đánh thẳng vào làng thật của người khác, quân và tướng họ xếp sẵn sẽ tự giữ làng.
 * File này là luật chung cho cả trò chơi và máy chủ (`server/pvp.ts`): điểm hạng, thưởng, phần bị cướp.
 * Cách đọc một ngôi làng từ bản lưu ở `systems/pvpVillage.ts`. Không import Phaser hay thứ gì chỉ có ở trình duyệt.
 */
import type { Resources } from '../core/types';
import type { PvpVillage } from '../systems/pvpVillage';

const HOUR = 3600 * 1000;

export const PVP = {
  startRating: 1000,
  /** Số lượt đánh trong 24 giờ gần nhất. */
  attacksPerDay: 10,
  dayMs: 24 * HOUR,
  /** Không đánh lại cùng một người trong khoảng này. */
  sameTargetMs: 12 * HOUR,
  /** Bị cướp xong thì không ai cướp được nữa trong khoảng này (vẫn bị đánh tính điểm). */
  shieldMs: 8 * HOUR,
  /** Đi cướp xong phải để Chế độ cướp bật thêm chừng này, để không ai cướp rồi tắt ngay. */
  raidLockMs: 24 * HOUR,
  /** Trận không báo kết quả sau chừng này thì tính là thua. */
  pendingMs: 30 * 60 * 1000,
  /** Báo thắng sớm hơn chừng này thì máy chủ không nhận. */
  minWinMs: 4000,
  /** Phần bị cướp: 10% số vượt mức được giữ an toàn, có trần. Không cướp Tri thức. */
  lootShare: 0.1,
  lootSafe: 1000,
  lootCap: 5000,
  opponents: 3,
} as const;

/** Đường dẫn trên máy chủ. Đổi dạng dữ liệu gửi đi thì tăng số, để trang mở từ bản cũ được báo tải lại. */
export const PVP_PATH = '/pvp/v2';

export type PvpMode = 'ranked' | 'raid';

/** Đối thủ máy: làng dựng ngay trên máy người công. Cùng cấp và mã sinh luôn cho cùng một làng. */
export interface PvpBot {
  level: number;
  seed: number;
}

/** Một trận đấu người chơi. */
export interface PvpBattle {
  id: string;
  mode: PvpMode;
  name: string;
  foe: PvpVillage | PvpBot;
  /** Điểm hạng được khi đánh trọn ba sao, và điểm mất khi không lấy được sao nào. */
  gain: number;
  loss: number;
  /** Tài nguyên cướp được khi phá sạch kho (chỉ có ở kiểu cướp). */
  loot: Partial<Resources>;
}

/** Kết quả trận mà máy người công báo về. */
export interface PvpReport {
  stars: number;
  percent: number;
  /** Tài nguyên đã lấy ra khỏi kho của người thủ. */
  taken: Partial<Resources>;
}

export const isBot = (foe: PvpBattle['foe']): foe is PvpBot => 'seed' in foe;

/** Phần điểm và thưởng nhận được theo số sao. Từ một sao là thắng. */
export const starShare = (stars: number): number => [0, 0.6, 0.8, 1][stars] ?? 0;
/** Điểm hạng thắng được khi đạt `stars` sao, `gain` là điểm của trận đủ ba sao. */
export const gainFor = (gain: number, stars: number): number => Math.max(1, Math.round(gain * starShare(stars)));

/** Điểm hạng: thắng người mạnh hơn được nhiều, thua người yếu hơn mất nhiều. Trận với máy được nửa điểm. */
export function ratingStakes(attacker: number, defender: number, bot = false): { gain: number; loss: number } {
  const expected = 1 / (1 + 10 ** ((defender - attacker) / 400));
  const gain = Math.max(4, Math.round(40 * (1 - expected)));
  const loss = Math.max(4, Math.round(30 * expected));
  return { gain: bot ? Math.ceil(gain / 2) : gain, loss: Math.min(loss, Math.max(0, attacker)) };
}

/** Thưởng của hệ thống khi công thắng `stars` sao, theo cấp tướng mạnh nhất bên thủ. Không lấy từ người thủ. */
export function pvpReward(level: number, stars: number): { resources: Partial<Resources>; heroXp: number } {
  const k = starShare(stars);
  const part = (v: number) => Math.round(v * k);
  return { resources: { gold: part(120 + level * 8), wood: part(60 + level * 4), stone: part(60 + level * 4) }, heroXp: part(20 + level) };
}

const LOOT = ['gold', 'wood', 'stone'] as const;

/** Số tài nguyên một người chơi có thể mất trong một trận bị cướp. */
export function lootOf(r: Resources): Partial<Resources> {
  const part = (v: number) => Math.min(PVP.lootCap, Math.floor(Math.max(0, v - PVP.lootSafe) * PVP.lootShare));
  const out: Partial<Resources> = {};
  for (const k of LOOT) if (part(r[k]) > 0) out[k] = part(r[k]);
  return out;
}

/** Phần cướp được thật: số người công báo đã lấy, không quá số có thể mất. */
export function lootTaken(most: Partial<Resources>, taken: Partial<Resources>): Partial<Resources> {
  const out: Partial<Resources> = {};
  for (const k of LOOT) {
    const v = Math.min(most[k] ?? 0, Math.max(0, Math.floor(Number(taken[k]) || 0)));
    if (v > 0) out[k] = v;
  }
  return out;
}

export const botName = (seed: number): string => `Máy ${(Math.abs(Math.floor(seed)) % 900) + 100}`;
