import {
  ADVENTURE_MAX_STAGE,
  adventureRepeatReward,
  adventureRewardId,
  adventureStage,
  highestAdventureStage,
} from '../config/campaign';
import type { ArenaRosterId } from '../config/forest';
import { highestTowerFloor, towerReward, towerRewardId, TOWER_MAX_FLOOR } from '../config/tower';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { Resources } from '../core/types';

export type DailyQuestId = 'learn_5' | 'build_1' | 'win_1';

export interface DailyQuestDef {
  id: DailyQuestId;
  title: string;
  description: string;
  target: number;
  reward: { resources: Partial<Resources>; xp: number; heroXp: number };
}

export type CampaignChapter = 1 | 2;

export interface CampaignChapterDef {
  no: CampaignChapter;
  title: string;
  /** Tiền tố mã phần thưởng: `campaign:<key>:<đội hình>`. */
  key: string;
  intro: string;
}

export const CAMPAIGN_CHAPTERS: CampaignChapterDef[] = [
  { no: 1, title: 'Khu rừng bị nguyền rủa', key: 'forest', intro: 'Bầy sói và cổ thụ thức tỉnh ở bìa rừng phía bắc.' },
  {
    no: 2,
    title: 'Hang Nham Thạch',
    key: 'lava',
    intro: 'Dưới chân núi lửa, Viêm Ma Vương gọi bầy thằn lằn lửa và người đá dung nham. Mở khi hạ boss Chương 1.',
  },
];

export interface CampaignStageDef {
  chapter: CampaignChapter;
  roster: Exclude<ArenaRosterId, 'training'>;
  stageNo: number;
  title: string;
  tierLabel: string;
  tierClass: 'common' | 'elite' | 'boss';
  recommendedLevel: number;
  lore: string;
  reward: { resources: Partial<Resources>; xp: number; heroXp: number };
}

export const CAMPAIGN_STAGES: CampaignStageDef[] = [
  {
    chapter: 1,
    roster: 'wolves',
    stageNo: 1,
    title: 'Bầy Sói Hoang',
    tierLabel: 'Quái thường',
    tierClass: 'common',
    recommendedLevel: 1,
    lore: 'Đàn sói rừng hung dữ tuần tra rìa Khu rừng bị nguyền rủa.',
    reward: { resources: { gold: 250, wood: 120, knowledge: 2 }, xp: 25, heroXp: 40 },
  },
  {
    chapter: 1,
    roster: 'alphaWolf',
    stageNo: 2,
    title: 'Thủ lĩnh Sói Chúa',
    tierLabel: 'Quái tinh anh',
    tierClass: 'elite',
    recommendedLevel: 10,
    lore: 'Sói Chúa mang tinh thể lục bảo trên lưng, dẫn dắt bầy sói săn mồi.',
    reward: { resources: { gold: 450, stone: 200, knowledge: 4 }, xp: 45, heroXp: 80 },
  },
  {
    chapter: 1,
    roster: 'treantBoss',
    stageNo: 3,
    title: 'Boss Cổ Thụ Ma Thần',
    tierLabel: 'Boss cuối chương',
    tierClass: 'boss',
    recommendedLevel: 25,
    lore: 'Cổ thụ nghìn năm thức tỉnh với 4 kỹ năng đại ngàn và lồng rễ trói buộc.',
    reward: { resources: { gold: 900, wood: 300, stone: 300, knowledge: 10 }, xp: 100, heroXp: 180 },
  },
  {
    chapter: 2,
    roster: 'salamanders',
    stageNo: 1,
    title: 'Ổ Thằn Lằn Hỏa Ngục',
    tierLabel: 'Quái thường',
    tierClass: 'common',
    recommendedLevel: 30,
    lore: 'Bốn con thằn lằn vảy hắc thạch canh lối vào hang, phun lửa vào bất cứ ai lại gần.',
    reward: { resources: { gold: 1100, stone: 400, knowledge: 8 }, xp: 110, heroXp: 200 },
  },
  {
    chapter: 2,
    roster: 'lavaGolem',
    stageNo: 2,
    title: 'Người Đá Dung Nham',
    tierLabel: 'Quái tinh anh',
    tierClass: 'elite',
    recommendedLevel: 38,
    lore: 'Khối đá núi lửa tự đứng dậy, mỗi cú đập tay làm dung nham bắn tung.',
    reward: { resources: { gold: 1500, wood: 400, stone: 600, knowledge: 12 }, xp: 150, heroXp: 260 },
  },
  {
    chapter: 2,
    roster: 'infernoLord',
    stageNo: 3,
    title: 'Boss Viêm Ma Vương',
    tierLabel: 'Boss cuối chương',
    tierClass: 'boss',
    recommendedLevel: 45,
    lore: 'Chúa tể lửa cầm búa nham thạch: đập vỡ mặt đất, trói hồn bằng xích lửa và gọi mưa thiên thạch khi bị dồn ép.',
    reward: { resources: { gold: 2600, wood: 700, stone: 900, knowledge: 22 }, xp: 240, heroXp: 400 },
  },
];

export const stagesOfChapter = (no: CampaignChapter): CampaignStageDef[] => CAMPAIGN_STAGES.filter((s) => s.chapter === no);


export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    id: 'learn_5',
    title: 'Học giả chăm chỉ',
    description: 'Trả lời đúng 5 câu hỏi học tập trong ngày.',
    target: 5,
    reward: { resources: { gold: 250, knowledge: 5 }, xp: 20, heroXp: 30 },
  },
  {
    id: 'build_1',
    title: 'Kiến thiết vương quốc',
    description: 'Xây mới hoặc nâng cấp xong 1 công trình trong ngày.',
    target: 1,
    reward: { resources: { wood: 200, stone: 150 }, xp: 15, heroXp: 20 },
  },
  {
    id: 'win_1',
    title: 'Chiến binh dũng cảm',
    description: 'Giành chiến thắng 1 trận Viễn chinh hoặc Bảo vệ thành.',
    target: 1,
    reward: { resources: { gold: 350, knowledge: 6 }, xp: 30, heroXp: 50 },
  },
];

interface DailyState {
  date: string;
  learn: number;
  build: number;
  win: number;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Đọc và chuẩn hoá tiến độ nhiệm vụ hằng ngày trực tiếp từ `SaveData` (đồng bộ qua SaveManager & Cloudflare D1). */
function ensureDailyState(): DailyState {
  const data = game().data;
  const today = todayKey();
  if (!data.dailyQuests || data.dailyQuests.date !== today) {
    data.dailyQuests = { date: today, learn: 0, build: 0, win: 0 };
  }
  return data.dailyQuests;
}

let initialized = false;
let lastCorrectCount = 0;

export function initDailyQuests(): void {
  lastCorrectCount = game().data.learning.correct;
  ensureDailyState();
  if (initialized) return;
  initialized = true;

  bus.on('learning:changed', () => {
    const cur = game().data.learning.correct;
    const diff = cur - lastCorrectCount;
    lastCorrectCount = cur;
    if (diff > 0) {
      const st = ensureDailyState();
      st.learn += diff;
      bus.emit('quest:changed');
    }
  });

  bus.on('building:taskComplete', () => {
    const st = ensureDailyState();
    st.build += 1;
    bus.emit('quest:changed');
  });

  bus.on('battle:victory', () => {
    const st = ensureDailyState();
    st.win += 1;
    bus.emit('quest:changed');
  });
}

export function questRewardId(id: DailyQuestId): string {
  return `daily:${todayKey()}:${id}`;
}

export function campaignRewardId(roster: Exclude<ArenaRosterId, 'training'>): string {
  const st = CAMPAIGN_STAGES.find((s) => s.roster === roster);
  const key = CAMPAIGN_CHAPTERS.find((c) => c.no === st?.chapter)?.key ?? 'forest';
  return `campaign:${key}:${roster}`;
}

/** Phần thưởng lần đầu của 6 trận cũ nhận từ bản lưu trước đó (nay các trận này là Luyện tập, không còn thưởng mới). */
export function isCampaignCleared(roster: Exclude<ArenaRosterId, 'training'>): boolean {
  return game().rewards.hasClaimed(campaignRewardId(roster));
}

/** Ải cao nhất của chế độ Vượt ải đã chinh phục. */
export function adventureBest(): number {
  const rewards = game().rewards;
  return highestAdventureStage((id) => rewards.hasClaimed(id));
}

/** Ải đang mở kế tiếp để vượt (1..ADVENTURE_MAX_STAGE). */
export function adventureNextStage(): number {
  return Math.min(ADVENTURE_MAX_STAGE, adventureBest() + 1);
}

/**
 * Thưởng vượt ải:
 * - Lần đầu vượt ải đang mở: nhận thưởng lớn qua RewardService (`firstClear: true`).
 * - Đánh lại ải đã qua: nhận thưởng cày lại nhẹ (vàng + XP tướng, `firstClear: false`).
 */
export function grantAdventureStage(stageId: number): { firstClear: boolean; repeatReward: { gold: number; heroXp: number } | null } {
  const id = Math.floor(stageId);
  if (id < 1 || id > adventureNextStage()) return { firstClear: false, repeatReward: null };
  const ctx = game();
  const st = adventureStage(id);
  const res = ctx.rewards.grant({
    id: adventureRewardId(id),
    source: 'campaign',
    resources: st.reward.resources,
    xp: st.reward.xp,
    heroXp: st.reward.heroXp,
  });
  if (res.granted) {
    bus.emit('quest:changed');
    return { firstClear: true, repeatReward: null };
  }
  const rep = adventureRepeatReward(id);
  ctx.resources.add({ gold: rep.gold });
  ctx.heroes.addXp(rep.heroXp);
  return { firstClear: false, repeatReward: rep };
}

/** Tầng cao nhất của Tháp thử thách đã qua. */
export function towerBest(): number {
  const rewards = game().rewards;
  return highestTowerFloor((id) => rewards.hasClaimed(id));
}

/** Tầng đang mở để đánh: tầng kế tiếp sau tầng cao nhất đã qua. */
export function towerNextFloor(): number {
  return Math.min(TOWER_MAX_FLOOR, towerBest() + 1);
}

/** Thưởng lần đầu qua tầng. Chỉ nhận khi tầng đó đang mở (đã qua tầng trước). */
export function grantTowerFloor(floor: number): boolean {
  if (floor < 1 || floor > towerNextFloor()) return false;
  const rw = towerReward(floor);
  const res = game().rewards.grant({
    id: towerRewardId(floor),
    source: 'tower',
    resources: rw.resources,
    xp: rw.xp,
    heroXp: rw.heroXp,
  });
  if (res.granted) bus.emit('quest:changed');
  return res.granted;
}

export interface DailyQuestStatus {
  def: DailyQuestDef;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export function getDailyQuestStatuses(): DailyQuestStatus[] {
  const st = ensureDailyState();
  const ctx = game();
  return DAILY_QUESTS.map((def) => {
    const raw = def.id === 'learn_5' ? st.learn : def.id === 'build_1' ? st.build : st.win;
    const progress = Math.min(def.target, raw);
    const claimed = ctx.rewards.hasClaimed(questRewardId(def.id));
    return { def, progress, done: progress >= def.target, claimed };
  });
}

export function unclaimedQuestCount(): number {
  return getDailyQuestStatuses().filter((q) => q.done && !q.claimed).length;
}

export function claimDailyQuest(id: DailyQuestId): boolean {
  const status = getDailyQuestStatuses().find((q) => q.def.id === id);
  if (!status || !status.done || status.claimed) return false;
  const res = game().rewards.grant({
    id: questRewardId(id),
    source: 'daily_quest',
    resources: status.def.reward.resources,
    xp: status.def.reward.xp,
    heroXp: status.def.reward.heroXp,
  });
  if (res.granted) bus.emit('quest:changed');
  return res.granted;
}
