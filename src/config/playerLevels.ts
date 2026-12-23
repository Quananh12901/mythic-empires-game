import type { Resources } from '../core/types';

/** Quà mỗi khi người chơi lên cấp, nhận tự động (GameContext). Mã một lần: `level:<cấp>`. */
export const levelRewardId = (level: number): string => `level:${level}`;

export function levelReward(level: number): Resources {
  return { gold: 100 + 50 * level, wood: 60 + 25 * level, stone: 40 + 20 * level, knowledge: 3 + level };
}
