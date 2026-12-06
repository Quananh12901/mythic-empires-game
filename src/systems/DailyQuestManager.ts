import type { ArenaRosterId } from '../config/forest';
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

export interface CampaignStageDef {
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
    roster: 'treantBoss',
    stageNo: 3,
    title: 'Boss Cổ Thụ Ma Thần',
    tierLabel: 'Boss cuối chương',
    tierClass: 'boss',
    recommendedLevel: 25,
    lore: 'Cổ thụ nghìn năm thức tỉnh với 4 kỹ năng đại ngàn và lồng rễ trói buộc.',
    reward: { resources: { gold: 900, wood: 300, stone: 300, knowledge: 10 }, xp: 100, heroXp: 180 },
  },
];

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

function storageKey(): string {
  const civ = game().data.civ ?? 'default';
  return `mythic_daily_quests_v1_${civ}`;
}

function loadState(): DailyState {
  const today = todayKey();
  try {
    const raw = localStorage.getItem(storageKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyState>;
      if (parsed.date === today) {
        return {
          date: today,
          learn: Number(parsed.learn) || 0,
          build: Number(parsed.build) || 0,
          win: Number(parsed.win) || 0,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { date: today, learn: 0, build: 0, win: 0 };
}

function saveState(st: DailyState): void {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(st));
  } catch {
    // ignore storage errors
  }
}

let initialized = false;
let lastCorrectCount = 0;

export function initDailyQuests(): void {
  if (initialized) return;
  initialized = true;
  lastCorrectCount = game().data.learning.correct;

  bus.on('learning:changed', () => {
    const cur = game().data.learning.correct;
    const diff = cur - lastCorrectCount;
    lastCorrectCount = cur;
    if (diff > 0) {
      const st = loadState();
      st.learn += diff;
      saveState(st);
      bus.emit('quest:changed');
    }
  });

  bus.on('building:added', () => {
    const st = loadState();
    st.build += 1;
    saveState(st);
    bus.emit('quest:changed');
  });

  bus.on('building:taskComplete', () => {
    const st = loadState();
    st.build += 1;
    saveState(st);
    bus.emit('quest:changed');
  });

  bus.on('battle:victory', () => {
    const st = loadState();
    st.win += 1;
    saveState(st);
    bus.emit('quest:changed');
  });
}

export function questRewardId(id: DailyQuestId): string {
  return `daily:${todayKey()}:${id}`;
}

export function campaignRewardId(roster: Exclude<ArenaRosterId, 'training'>): string {
  return `campaign:forest:${roster}`;
}

export function isCampaignCleared(roster: Exclude<ArenaRosterId, 'training'>): boolean {
  return game().rewards.hasClaimed(campaignRewardId(roster));
}

export function grantCampaignFirstClear(roster: ArenaRosterId): CampaignStageDef | null {
  if (roster === 'training') return null;
  const stage = CAMPAIGN_STAGES.find((s) => s.roster === roster);
  if (!stage) return null;
  const res = game().rewards.grant({
    id: campaignRewardId(stage.roster),
    source: 'campaign',
    resources: stage.reward.resources,
    xp: stage.reward.xp,
    heroXp: stage.reward.heroXp,
  });
  return res.granted ? stage : null;
}

export interface DailyQuestStatus {
  def: DailyQuestDef;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export function getDailyQuestStatuses(): DailyQuestStatus[] {
  const st = loadState();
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
