import { AGES, ageLevel, ageOf, ageRewardId, type AgeDef } from '../config/ages';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';

export type AgeState = 'locked' | 'ready' | 'claimed';

export const currentAge = (): AgeDef => ageOf(game().buildings.townhallLevel());

/** `ready`: đã tới kỷ nguyên này nhưng chưa nhận quà (bản lưu có Nhà chính cao từ trước khi có Kỷ Nguyên). */
export function ageState(no: number): AgeState {
  if (game().rewards.hasClaimed(ageRewardId(no))) return 'claimed';
  return game().buildings.townhallLevel() >= ageLevel(no) ? 'ready' : 'locked';
}

/** Nhận quà của một kỷ nguyên đã tới. Mỗi kỷ nguyên một lần. */
export function claimAge(no: number): boolean {
  const def = AGES[no - 1];
  if (!def || ageState(no) !== 'ready') return false;
  const res = game().rewards.grant({ id: ageRewardId(no), source: 'age', resources: def.reward.resources, heroXp: def.reward.heroXp });
  if (res.granted) bus.emit('quest:changed');
  return res.granted;
}

export const readyAges = (): number => AGES.filter((a) => ageState(a.no) === 'ready').length;
