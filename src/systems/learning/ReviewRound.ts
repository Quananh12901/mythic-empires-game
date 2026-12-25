import { RESOURCE_TYPES, type Resources } from '../../core/types';
import type { AnswerOutcome } from './LearningService';
import type { LearningQuestion } from './types';

export const ROUND_SIZE = 5;

interface RoundAnswer {
  prompt: string;
  correct: boolean;
  answer: string;
  explanation?: string;
  /** Mã câu trong ngân hàng, để tìm bài học của câu sai. */
  sourceId?: string;
}

/** Chỉ thống kê phần thưởng đã cấp, không cấp lại khi xem kết quả. */
export class ReviewRound {
  readonly answers: RoundAnswer[] = [];
  readonly resources: Resources = { gold: 0, wood: 0, stone: 0, knowledge: 0 };
  xp = 0;
  heroXp = 0;

  get complete() { return this.answers.length === ROUND_SIZE; }
  get correct() { return this.answers.filter(a => a.correct).length; }

  record(q: LearningQuestion, { result, reward }: AnswerOutcome) {
    if (this.complete) return;
    this.answers.push({
      prompt: q.prompt,
      correct: result.correct,
      answer: q.choices[result.correctIndex],
      explanation: result.explanation,
      sourceId: q.sourceId,
    });
    if (!reward) return;
    for (const key of RESOURCE_TYPES) this.resources[key] += reward.resources[key] ?? 0;
    this.xp += reward.xp ?? 0;
    this.heroXp += reward.heroXp ?? 0;
  }
}
