import { bus } from '../../core/EventBus';
import type { DrillKind, DrillProgress, SaveData, SubjectId } from '../../core/types';
import type { BankChapter, BankQuestion } from './QuestionBankProvider';
import type { RewardService } from './RewardService';
import type { RewardGrant } from './types';

/** Thưởng đúng hết một chương, tính bằng số lần thưởng một câu đúng: phần cố định theo loại đề cộng phần theo số câu. */
export const DRILL_REWARD_BASE: Record<DrillKind, number> = { lms: 100, calc: 40 };
export const DRILL_REWARD_PER_QUESTION = 2;

/** Công thức hiện kèm chương Tính toán. */
export interface DrillFormula {
  name: string;
  f: string;
}

export interface DrillChapter extends BankChapter {
  formulas?: DrillFormula[];
}

/** Một câu trong lượt làm, đáp án đã xáo. */
export interface DrillItem {
  sourceId: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  /** Nguồn câu, ví dụ "LMS" hoặc "Soạn thêm". */
  src: string;
}

export interface DrillStatus {
  total: number;
  right: number;
  wrong: number;
  /** Số câu chưa làm. */
  left: number;
  /** Mọi câu của chương đều đã đúng. */
  perfect: boolean;
  /** Đã nhận thưởng lớn của chương. */
  claimed: boolean;
}

export interface DrillAnswer {
  correct: boolean;
  /** Có khi câu này làm chương đúng hết lần đầu. */
  reward?: RewardGrant;
  leveledUp: boolean;
}

/**
 * Đề làm hết theo chương (câu LMS, bài tính toán): làm mọi câu của chương, câu sai gom lại để làm lại.
 * Chương không còn câu sai hay câu chưa làm thì nhận thưởng lớn, một lần cho mỗi chương.
 * Tiến độ ghi sau từng câu, nên đóng bảng giữa chừng vẫn làm tiếp được.
 */
export class DrillService {
  constructor(
    private data: SaveData,
    private subjects: Record<SubjectId, { drills?: Partial<Record<DrillKind, DrillChapter[]>> }>,
    private rewards: RewardService,
    /** Tính phần thưởng theo hệ số (LessonService.rewardFor). */
    private price: (id: string, mult: number) => RewardGrant,
    /** Ghi mức thuộc của câu (LessonService.recordAnswer). */
    private record: (sourceId: string, correct: boolean) => void,
    private rng: () => number = Math.random,
  ) {}

  chapters(kind: DrillKind, subject: SubjectId): DrillChapter[] {
    return this.subjects[subject].drills?.[kind] ?? [];
  }

  private questions(kind: DrillKind, subject: SubjectId, chapter: number): BankQuestion[] {
    return this.chapters(kind, subject).find((c) => c.id === chapter)?.questions ?? [];
  }

  private key(kind: DrillKind, subject: SubjectId, chapter: number): string {
    return `${kind}:${subject}:${chapter}`;
  }

  private progress(kind: DrillKind, subject: SubjectId, chapter: number): DrillProgress {
    return this.data.learning.drills[this.key(kind, subject, chapter)] ?? { right: [], wrong: [] };
  }

  status(kind: DrillKind, subject: SubjectId, chapter: number): DrillStatus {
    const p = this.progress(kind, subject, chapter);
    const qs = this.questions(kind, subject, chapter);
    // đếm theo ngân hàng hiện tại, để mã câu cũ không còn dùng không làm sai số
    const right = qs.filter((q) => p.right.includes(q.id)).length;
    const wrong = qs.filter((q) => p.wrong.includes(q.id)).length;
    return {
      total: qs.length,
      right,
      wrong,
      left: qs.length - right - wrong,
      perfect: qs.length > 0 && right === qs.length,
      claimed: this.rewards.hasClaimed(this.rewardId(kind, subject, chapter)),
    };
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  private toItem(q: BankQuestion): DrillItem {
    const order = q.options.map((_, i) => i);
    if (!q.fixedOrder) this.shuffle(order);
    return {
      sourceId: q.id,
      prompt: q.q,
      choices: order.map((i) => q.options[i]),
      correctIndex: order.indexOf(q.answer),
      explanation: q.explain,
      src: q.src,
    };
  }

  /** Các câu chưa làm, theo thứ tự trong ngân hàng. */
  remaining(kind: DrillKind, subject: SubjectId, chapter: number): DrillItem[] {
    const p = this.progress(kind, subject, chapter);
    return this.questions(kind, subject, chapter)
      .filter((q) => !p.right.includes(q.id) && !p.wrong.includes(q.id))
      .map((q) => this.toItem(q));
  }

  /** Các câu đang sai, đã xáo thứ tự. */
  wrongItems(kind: DrillKind, subject: SubjectId, chapter: number): DrillItem[] {
    const p = this.progress(kind, subject, chapter);
    return this.shuffle(this.questions(kind, subject, chapter).filter((q) => p.wrong.includes(q.id))).map((q) => this.toItem(q));
  }

  answer(kind: DrillKind, subject: SubjectId, chapter: number, item: DrillItem, pick: number): DrillAnswer {
    const correct = pick === item.correctIndex;
    const p = this.progress(kind, subject, chapter);
    const without = (list: string[]) => list.filter((id) => id !== item.sourceId);
    const right = without(p.right);
    const wrong = without(p.wrong);
    (correct ? right : wrong).push(item.sourceId);
    this.data.learning.drills[this.key(kind, subject, chapter)] = { right, wrong };
    this.record(item.sourceId, correct);

    const out: DrillAnswer = { correct, leveledUp: false };
    if (this.status(kind, subject, chapter).perfect) {
      const reward = this.rewardPreview(kind, subject, chapter);
      const g = this.rewards.grant(reward);
      out.leveledUp = g.leveledUp;
      if (g.granted) out.reward = reward;
    }
    bus.emit('learning:changed');
    return out;
  }

  /** Xoá tiến độ để làm lại cả chương. Thưởng đã nhận thì không nhận lại. */
  reset(kind: DrillKind, subject: SubjectId, chapter: number): void {
    delete this.data.learning.drills[this.key(kind, subject, chapter)];
    bus.emit('learning:changed');
  }

  /** Mã này không thuộc loại bị cắt bớt trong nhật ký thưởng (xem RewardService), nên mỗi chương chỉ thưởng một lần. */
  private rewardId(kind: DrillKind, subject: SubjectId, chapter: number): string {
    return `drill:${kind}:${subject}:ch${chapter}`;
  }

  rewardPreview(kind: DrillKind, subject: SubjectId, chapter: number): RewardGrant {
    const mult = DRILL_REWARD_BASE[kind] + DRILL_REWARD_PER_QUESTION * this.questions(kind, subject, chapter).length;
    return this.price(this.rewardId(kind, subject, chapter), mult);
  }
}
