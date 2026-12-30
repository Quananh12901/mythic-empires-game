import { bus } from '../../core/EventBus';
import type { Resources, SaveData } from '../../core/types';
import type { BuildingManager } from '../BuildingManager';
import type { Curriculum } from './Curriculum';
import { BASE_REWARD, HERO_XP_PER_CORRECT, XP_PER_CORRECT } from './LearningService';
import type { BankQuestion } from './QuestionBankProvider';
import { practiceAnswer } from './recall';
import type { RewardService } from './RewardService';
import type { RewardGrant } from './types';

/** Thưởng học xong một bài = 40 lần thưởng một câu đúng (một câu đúng là 100 vàng). */
export const LESSON_REWARD_MULT = 40;
export const CHAPTER_REWARD_MULT = 80;
export const LESSON_PASS_RATIO = 0.7;
export const LESSON_MAX_CHECKS = 5;
/** Số câu đúng tối thiểu (trên 15) để qua kiểm tra cuối chương. */
export const CHAPTER_PASS = 10;
export const MAX_BOX = 4;

/** Một câu trong bài kiểm tra, đáp án đã xáo. */
export interface QuizItem {
  sourceId: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
}

export interface QuizResult {
  score: number;
  total: number;
  passed: boolean;
  /** Có khi qua lần đầu. */
  reward?: RewardGrant;
  firstPass: boolean;
  leveledUp: boolean;
}

/**
 * Bài học: kiểm tra cuối bài, kiểm tra cuối chương, thưởng một lần và mức thuộc từng câu.
 * Việc đã nhận thưởng được ghi trong `learning.lessons` / `learning.tests`, không dựa vào
 * `rewardLog` (chỉ giữ 200 dòng gần nhất).
 */
export class LessonService {
  constructor(
    private data: SaveData,
    readonly curriculum: Curriculum,
    private rewards: RewardService,
    private buildings: BuildingManager,
    private rng: () => number = Math.random,
  ) {}

  static passMark(total: number): number {
    // làm tròn thường: 2/3, 3/4, 4/5 (đúng ví dụ trong thiết kế)
    return Math.max(1, Math.round(LESSON_PASS_RATIO * total));
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  private toItem(q: BankQuestion, topic: string): QuizItem {
    const order = q.options.map((_, i) => i);
    if (!q.fixedOrder) this.shuffle(order);
    return {
      sourceId: q.id,
      prompt: q.q,
      choices: order.map((i) => q.options[i]),
      correctIndex: order.indexOf(q.answer),
      explanation: q.explain,
      topic: q.src || topic,
    };
  }

  /** Tối đa 5 câu của bài, ưu tiên câu chưa gặp, rồi câu hay sai (hộp thấp). */
  lessonQuiz(lessonId: string): QuizItem[] {
    const lesson = this.curriculum.lesson(lessonId);
    if (!lesson) return [];
    const box = this.data.learning.qbox;
    const pool = this.shuffle(this.curriculum.checkPool(lessonId).slice());
    const rank = (q: BankQuestion) => (q.id in box ? 1 + box[q.id] : 0);
    pool.sort((a, b) => rank(a) - rank(b));
    return pool.slice(0, LESSON_MAX_CHECKS).map((q) => this.toItem(q, lesson.title));
  }

  chapterQuiz(chapterId: number): QuizItem[] {
    const title = this.curriculum.chapters().find((c) => c.id === chapterId)?.title ?? '';
    return this.curriculum.testPool(chapterId).map((q) => this.toItem(q, title));
  }

  recordAnswer(sourceId: string, correct: boolean): void {
    const box = this.data.learning.qbox;
    box[sourceId] = correct ? Math.min(MAX_BOX, (box[sourceId] ?? 0) + 1) : 0;
    // Ôn tập, đề thi và kiểm tra đều có thể đưa câu sai vào bộ thẻ của mục tương ứng.
    const cards = this.data.learning.cards;
    if (!correct || cards[sourceId]?.correct === false) {
      cards[sourceId] = practiceAnswer(cards[sourceId], correct, Date.now());
    }
  }

  private grade(items: QuizItem[], answers: number[]): number {
    let score = 0;
    items.forEach((it, i) => {
      const ok = answers[i] === it.correctIndex;
      if (ok) score++;
      this.recordAnswer(it.sourceId, ok);
    });
    return score;
  }

  finishLesson(lessonId: string, answers: number[], items: QuizItem[]): QuizResult {
    const score = this.grade(items, answers);
    const total = items.length;
    const passed = total > 0 && score >= LessonService.passMark(total);
    const lessons = this.data.learning.lessons;
    const prev = lessons[lessonId];
    const out: QuizResult = { score, total, passed, firstPass: passed && !prev, leveledUp: false };
    if (passed) {
      lessons[lessonId] = { at: prev?.at ?? Date.now(), score: Math.max(prev?.score ?? 0, score / total) };
      if (!prev) this.pay(this.rewardPreview('lesson', `lesson:${lessonId}`), out);
    }
    bus.emit('learning:changed');
    return out;
  }

  finishChapter(chapterId: number, answers: number[], items: QuizItem[]): QuizResult {
    const score = this.grade(items, answers);
    const total = items.length;
    const passed = total > 0 && score >= Math.min(CHAPTER_PASS, total);
    const key = this.curriculum.testKey(chapterId);
    const prev = this.data.learning.tests[key];
    const already = prev?.passedAt !== undefined;
    const rec = { best: Math.max(prev?.best ?? 0, score), ...(already ? { passedAt: prev!.passedAt } : {}) };
    const out: QuizResult = { score, total, passed, firstPass: passed && !already, leveledUp: false };
    if (out.firstPass) {
      rec.passedAt = Date.now();
      this.pay(this.rewardPreview('chapter', `chapter:${key}`), out);
    }
    this.data.learning.tests[key] = rec;
    bus.emit('learning:changed');
    return out;
  }

  private pay(reward: RewardGrant, out: QuizResult): void {
    const g = this.rewards.grant(reward);
    out.leveledUp = g.leveledUp;
    if (g.granted) out.reward = reward;
  }

  /** Thưởng bài hoặc chương: nhân thưởng Học viện cho mọi loại, Kho vàng cho riêng vàng. */
  rewardPreview(kind: 'lesson' | 'chapter', id = `${kind}:preview`): RewardGrant {
    return this.rewardFor(id, kind === 'lesson' ? LESSON_REWARD_MULT : CHAPTER_REWARD_MULT);
  }

  /** Phần thưởng bằng `mult` lần một câu đúng, đã tính Học viện và Kho vàng. */
  rewardFor(id: string, mult: number): RewardGrant {
    const academy = 1 + this.buildings.bonusTotal('academy', 'learnBonus') / 100;
    const vault = 1 + this.buildings.bonusTotal('goldvault', 'goldBonus') / 100;
    const resources: Resources = {
      gold: Math.round(BASE_REWARD.gold * mult * academy * vault),
      wood: Math.round(BASE_REWARD.wood * mult * academy),
      stone: Math.round(BASE_REWARD.stone * mult * academy),
      knowledge: Math.round(BASE_REWARD.knowledge * mult * academy),
    };
    return {
      id,
      source: 'lesson',
      resources,
      xp: XP_PER_CORRECT * mult,
      heroXp: HERO_XP_PER_CORRECT * mult,
    };
  }
}
