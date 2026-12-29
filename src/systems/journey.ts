import { CIV_ORDER } from '../config/civilizations';
import { CIV_SIEGE_FORTS, civSiegeRewardId } from '../config/siegeCivs';
import type { GuideProgress } from '../config/guide';
import { JOURNEY, journeyRewardId, type JourneyGoal, type JourneyProgress } from '../config/journey';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { RESOURCE_TYPES, type Resources } from '../core/types';
import { currentAge } from './ages';
import { totalStars } from './campaignStars';
import { adventureBest, towerBest } from './DailyQuestManager';
import { witsBest } from './wits';

export function guideProgress(): GuideProgress {
  const ctx = game();
  return {
    correct: ctx.data.learning.correct,
    houses: ctx.buildings.count('house'),
    townhallLevel: ctx.buildings.townhallLevel(),
    bestHeroLevel: Math.max(0, ...ctx.heroes.owned().map((id) => ctx.heroes.level(id))),
    bestStage: adventureBest(),
    villages: ctx.assault.beaten,
    heldTiles: ctx.territory.heldCount,
  };
}

/** Pháo đài đã phá ở Công thành (đã gỡ), đọc từ bản lưu và nhật ký thưởng để giữ mục tiêu người chơi đã đạt. */
function siegeWins(): number {
  const { rewards, troops } = game();
  let wins = troops.bestSiegeStage;
  for (const civ of CIV_ORDER) for (let k = 1; k <= CIV_SIEGE_FORTS; k++) if (rewards.hasClaimed(civSiegeRewardId(civ, k))) wins++;
  return wins;
}

export function journeyProgress(): JourneyProgress {
  const ctx = game();
  return {
    ...guideProgress(),
    stars: totalStars(),
    tower: towerBest(),
    wits: witsBest(),
    hold: ctx.assault.bestHold,
    defense: ctx.troops.bestStage,
    siege: siegeWins(),
    heroes: ctx.heroes.owned().length,
    teamSlots: ctx.heroes.teamSlots(),
  };
}

/** `later`: thuộc kỷ nguyên chưa tới. `ready`: đã xong, chờ nhận quà. */
export type GoalState = 'claimed' | 'ready' | 'open' | 'later';

export interface GoalView {
  goal: JourneyGoal;
  state: GoalState;
  /** Tiến độ hiện tại, không vượt quá `goal.need`. */
  now: number;
}

export function journeyViews(): GoalView[] {
  const p = journeyProgress();
  const age = currentAge().no;
  const { rewards } = game();
  return JOURNEY.map((goal) => {
    const now = Math.min(goal.need, Math.max(0, Math.floor(goal.read(p))));
    if (rewards.hasClaimed(journeyRewardId(goal.id))) return { goal, state: 'claimed', now: goal.need };
    if (goal.chapter > age) return { goal, state: 'later', now };
    return { goal, state: now >= goal.need ? 'ready' : 'open', now };
  });
}

/** Mục tiêu hiện ở ô nhắc việc: việc đã xong chờ nhận quà trước, rồi tới việc đầu tiên chưa xong. */
export const currentGoal = (views: readonly GoalView[] = journeyViews()): GoalView | null =>
  views.find((v) => v.state === 'ready') ?? views.find((v) => v.state === 'open') ?? null;

export interface JourneyHaul {
  count: number;
  resources: Partial<Resources>;
  heroXp: number;
}

/** Nhận quà của một mục tiêu, hoặc của mọi mục tiêu đã xong. */
export function claimJourney(only?: JourneyGoal): JourneyHaul {
  const haul: JourneyHaul = { count: 0, resources: {}, heroXp: 0 };
  for (const { goal, state } of journeyViews()) {
    if (state !== 'ready' || (only && goal.id !== only.id)) continue;
    const { resources, heroXp } = goal.reward;
    if (!game().rewards.grant({ id: journeyRewardId(goal.id), source: 'journey', resources, heroXp }).granted) continue;
    haul.count++;
    haul.heroXp += heroXp;
    for (const t of RESOURCE_TYPES) if (resources[t]) haul.resources[t] = (haul.resources[t] ?? 0) + (resources[t] ?? 0);
  }
  if (haul.count) bus.emit('quest:changed');
  return haul;
}
