import { bus } from '../../core/EventBus';
import type { Resources, SaveData, SubjectId } from '../../core/types';
import type { BuildingManager } from '../BuildingManager';
import type { RewardService } from './RewardService';
import type { AnswerResult, LearningProvider, LearningQuestion, LearningTopic, RewardGrant } from './types';

/** Phần thưởng gốc cho mỗi câu đúng, giữ nguyên như bản v1. */
export const BASE_REWARD: Resources = { gold: 100, wood: 50, stone: 30, knowledge: 2 };
export const XP_PER_CORRECT = 10;
/** XP tướng cho mỗi câu đúng (giả định cân bằng, xem src/config/heroes.ts). */
export const HERO_XP_PER_CORRECT = 15;

export interface RewardBreakdown {
  resources: Resources;
  xp: number;
  heroXp: number;
  /** Các dòng giải thích hệ số, hiển thị cho người chơi. */
  bonuses: { label: string; percent: number }[];
}

export interface AnswerOutcome {
  result: AnswerResult;
  reward?: RewardGrant;
  leveledUp: boolean;
}

export class LearningService {
  private providers: Partial<Record<SubjectId, LearningProvider>>;
  /** Câu đang chờ trả lời → nguồn đã ra câu đó, để đổi môn giữa chừng vẫn chấm đúng nguồn. */
  private owner = new Map<string, LearningProvider>();

  constructor(
    private data: SaveData,
    providers: LearningProvider | Partial<Record<SubjectId, LearningProvider>>,
    private rewards: RewardService,
    private buildings: BuildingManager,
    /** Ghi mức thuộc của câu gốc sau mỗi lần trả lời (LessonService.recordAnswer). */
    private onAnswered?: (sourceId: string, correct: boolean) => void,
  ) {
    this.providers = 'next' in providers ? { ttnh: providers as LearningProvider } : providers;
  }

  /** Nguồn câu hỏi của môn đang chọn (môn chưa có nguồn thì dùng TTNH). */
  private get provider(): LearningProvider {
    return this.providers[this.data.learning.subject] ?? this.providers.ttnh!;
  }

  get subject(): SubjectId {
    return this.data.learning.subject;
  }

  /** Đổi môn đang học. Ghi vào bản lưu để lần sau mở lại đúng môn. */
  setSubject(id: SubjectId): void {
    if (id === this.data.learning.subject || !this.providers[id]) return;
    this.data.learning.subject = id;
    bus.emit('learning:changed');
  }

  get stats() {
    return this.data.learning;
  }

  get providerLabel(): string {
    return this.provider.label;
  }

  /** Các chương để chọn ôn riêng. Rỗng nếu nguồn không chia chương. */
  topics(): LearningTopic[] {
    return this.provider.topics?.() ?? [];
  }

  get currentTopic(): string | null {
    return this.provider.currentTopic ?? null;
  }

  setTopic(id: string | null): void {
    this.provider.setTopic?.(id);
  }

  /** Đổi nguồn câu hỏi của môn đang chọn, ví dụ sang ApiLearningProvider khi có website. */
  setProvider(provider: LearningProvider): void {
    this.providers[this.data.learning.subject] = provider;
  }

  async next(): Promise<LearningQuestion> {
    const provider = this.provider;
    const q = await provider.next();
    this.owner.set(q.id, provider);
    return q;
  }

  /** Tính phần thưởng dự kiến cho câu hỏi kế tiếp, dựa trên công trình và chuỗi đúng hiện tại. */
  preview(difficulty: 1 | 2 | 3 = 1, streak = this.data.learning.streak + 1): RewardBreakdown {
    const bonuses: { label: string; percent: number }[] = [];
    const academy = this.buildings.bonusTotal('academy', 'learnBonus');
    if (academy) bonuses.push({ label: `Học viện cấp ${this.buildings.highestLevel('academy')}`, percent: academy });
    const streakBonus = Math.min(5, Math.max(0, streak - 1)) * 5;
    if (streakBonus) bonuses.push({ label: `Chuỗi ${streak} câu đúng`, percent: streakBonus });
    const diffBonus = (difficulty - 1) * 25;
    if (diffBonus) bonuses.push({ label: difficulty === 3 ? 'Câu khó' : 'Câu vừa', percent: diffBonus });
    const vault = this.buildings.bonusTotal('goldvault', 'goldBonus');

    const all = 1 + bonuses.reduce((s, b) => s + b.percent, 0) / 100;
    const goldExtra = 1 + vault / 100;
    if (vault) bonuses.push({ label: `Kho vàng (chỉ vàng)`, percent: vault });

    return {
      resources: {
        gold: Math.round(BASE_REWARD.gold * all * goldExtra),
        wood: Math.round(BASE_REWARD.wood * all),
        stone: Math.round(BASE_REWARD.stone * all),
        knowledge: Math.max(1, Math.round(BASE_REWARD.knowledge * all)),
      },
      xp: Math.round(XP_PER_CORRECT * (1 + diffBonus / 100)),
      heroXp: Math.round(HERO_XP_PER_CORRECT * (1 + diffBonus / 100)),
      bonuses,
    };
  }

  /** Các đáp án sai được bỏ khi dùng gợi ý. Rỗng nếu nguồn câu hỏi không hỗ trợ hoặc câu chỉ có hai đáp án. */
  eliminate(question: LearningQuestion, count = 2): number[] {
    return (this.owner.get(question.id) ?? this.provider).eliminate?.(question.id, count) ?? [];
  }

  async answer(question: LearningQuestion, choiceIndex: number): Promise<AnswerOutcome> {
    const provider = this.owner.get(question.id) ?? this.provider;
    this.owner.delete(question.id);
    const result = await provider.submit(question.id, choiceIndex);
    const s = this.data.learning;
    s.answered++;
    if (question.sourceId) this.onAnswered?.(question.sourceId, result.correct);
    let reward: RewardGrant | undefined;
    let leveledUp = false;
    if (result.correct) {
      s.correct++;
      if (question.sourceId && !s.correctIds.includes(question.sourceId)) s.correctIds.push(question.sourceId);
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (result.reward) {
        reward = result.reward;
      } else {
        const b = this.preview(question.difficulty, s.streak);
        reward = { id: `learn:${question.id}`, source: provider.id, resources: b.resources, xp: b.xp, heroXp: b.heroXp };
      }
      const g = this.rewards.grant(reward);
      leveledUp = g.leveledUp;
      if (!g.granted) reward = undefined;
    } else {
      s.streak = 0;
    }
    bus.emit('learning:changed');
    return { result, reward, leveledUp };
  }
}
