import { bus } from '../../core/EventBus';
import type { ExamRecord, Resources, SaveData, SubjectId } from '../../core/types';
import { EXAM_HISTORY_LIMIT } from '../SaveManager';
import { BASE_REWARD, HERO_XP_PER_CORRECT, XP_PER_CORRECT } from './LearningService';
import type { BankChapter } from './QuestionBankProvider';
import type { RewardService } from './RewardService';
import type { RewardGrant } from './types';

/** Phần môn học ExamService cần (xem src/config/learning/subjects.ts). */
export interface ExamSubject {
  examBank: BankChapter[];
  exam: { full: { count: number; minutes: number }; chapter: { count: number; minutes: number } };
}

export type ExamScope = 'full' | number;

export interface ExamItem {
  sourceId: string;
  chapter: number;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation?: string;
  /** Câu chép từ LMS của trường. */
  lms: boolean;
}

/** Bài thi đang làm. Chỉ nằm trong bộ nhớ, không ghi vào bản lưu. */
export interface Exam {
  subject: SubjectId;
  scope: ExamScope;
  items: ExamItem[];
  /** Mốc bắt đầu và hết giờ (ms, giờ máy). */
  start: number;
  end: number;
}

export interface ExamResult {
  correct: number;
  total: number;
  /** Điểm thang 10, làm tròn tới 0,25 như đề trắc nghiệm. */
  score10: number;
  byChapter: { chapter: number; correct: number; total: number }[];
  reward?: RewardGrant;
  leveledUp: boolean;
}

/** Thi cả môn đạt từ mức này được thêm thưởng. */
export const EXAM_BONUS_SCORE = 8;
/** Thưởng thêm, tính bằng số lần BASE_REWARD. */
export const EXAM_BONUS_MULT = 10;

/** Ngày theo giờ máy người chơi, dạng YYYY-MM-DD. */
export function localDay(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function score10(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 40) / 4 : 0;
}

/**
 * Thi thử: rút đề, chấm bài, ghi lịch sử và trả thưởng.
 * Mỗi môn, mỗi phạm vi (cả môn hoặc từng chương) chỉ có thưởng ở lần nộp đầu tiên trong ngày.
 */
export class ExamService {
  constructor(
    private data: SaveData,
    private subjects: Record<SubjectId, ExamSubject>,
    private rewards: RewardService,
    /** Ghi mức thuộc của câu (LessonService.recordAnswer). */
    private record: (sourceId: string, correct: boolean) => void,
    private rng: () => number = Math.random,
  ) {}

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Câu chưa làm bao giờ (không có trong qbox) đứng trước, trong mỗi nhóm thì xáo. */
  private ordered(chapter: BankChapter) {
    const box = this.data.learning.qbox;
    const fresh = this.shuffle(chapter.questions.filter((q) => box[q.id] === undefined));
    const seen = this.shuffle(chapter.questions.filter((q) => box[q.id] !== undefined));
    return [...fresh, ...seen];
  }

  /** Chia `count` câu đều cho các chương; chương thiếu câu thì dồn phần thiếu sang chương còn câu. */
  private allocate(sizes: number[], count: number): number[] {
    const n = sizes.length;
    const take = sizes.map((s, i) => Math.min(s, Math.floor(count / n) + (i < count % n ? 1 : 0)));
    let left = count - take.reduce((a, b) => a + b, 0);
    while (left > 0) {
      let moved = false;
      for (let i = 0; i < n && left > 0; i++) {
        if (take[i] < sizes[i]) {
          take[i]++;
          left--;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return take;
  }

  start(subject: SubjectId, scope: ExamScope, now = Date.now()): Exam {
    const def = this.subjects[subject];
    const chapters = scope === 'full' ? def.examBank : def.examBank.filter((c) => c.id === scope);
    if (!chapters.length) throw new Error(`Không có chương ${scope}`);
    const format = scope === 'full' ? def.exam.full : def.exam.chapter;
    const take = this.allocate(
      chapters.map((c) => c.questions.length),
      format.count,
    );
    const picked = chapters.flatMap((c, i) => this.ordered(c).slice(0, take[i]).map((q) => ({ q, chapter: c.id })));
    const items = this.shuffle(picked).map(({ q, chapter }): ExamItem => {
      const order = q.options.map((_, i) => i);
      if (!q.fixedOrder) this.shuffle(order);
      return {
        sourceId: q.id,
        chapter,
        prompt: q.q,
        choices: order.map((i) => q.options[i]),
        correctIndex: order.indexOf(q.answer),
        explanation: q.explain || undefined,
        lms: q.src === 'LMS',
      };
    });
    return { subject, scope, items, start: now, end: now + format.minutes * 60_000 };
  }

  rewardId(subject: SubjectId, scope: ExamScope, now = Date.now()): string {
    return `exam:${subject}:${scope === 'full' ? 'full' : `ch${scope}`}:${localDay(now)}`;
  }

  rewardAvailable(subject: SubjectId, scope: ExamScope, now = Date.now()): boolean {
    return !this.rewards.hasClaimed(this.rewardId(subject, scope, now));
  }

  /** Chấm bài. `picks[i]` là đáp án đã chọn của câu i, `null` là bỏ trống (tính sai). */
  submit(exam: Exam, picks: (number | null)[], now = Date.now()): ExamResult {
    const chapters = new Map<number, { chapter: number; correct: number; total: number }>();
    let correct = 0;
    exam.items.forEach((it, i) => {
      const ok = picks[i] === it.correctIndex;
      if (ok) correct++;
      this.record(it.sourceId, ok);
      const c = chapters.get(it.chapter) ?? { chapter: it.chapter, correct: 0, total: 0 };
      c.total++;
      if (ok) c.correct++;
      chapters.set(it.chapter, c);
    });
    const total = exam.items.length;
    const score = score10(correct, total);
    const out: ExamResult = {
      correct,
      total,
      score10: score,
      byChapter: [...chapters.values()].sort((a, b) => a.chapter - b.chapter),
      leveledUp: false,
    };

    const history = this.data.learning.exams;
    const rec: ExamRecord = { subject: exam.subject, scope: exam.scope, correct, total, at: now };
    history.push(rec);
    if (history.length > EXAM_HISTORY_LIMIT) history.splice(0, history.length - EXAM_HISTORY_LIMIT);

    const mult = correct + (exam.scope === 'full' && score >= EXAM_BONUS_SCORE ? EXAM_BONUS_MULT : 0);
    if (mult > 0) {
      const reward = this.reward(this.rewardId(exam.subject, exam.scope, now), mult);
      const g = this.rewards.grant(reward);
      out.leveledUp = g.leveledUp;
      if (g.granted) out.reward = reward;
    }
    bus.emit('learning:changed');
    return out;
  }

  private reward(id: string, mult: number): RewardGrant {
    const resources = Object.fromEntries(Object.entries(BASE_REWARD).map(([k, v]) => [k, v * mult])) as unknown as Resources;
    return { id, source: 'exam', resources, xp: XP_PER_CORRECT * mult, heroXp: HERO_XP_PER_CORRECT * mult };
  }

  history(subject: SubjectId): ExamRecord[] {
    return this.data.learning.exams.filter((r) => r.subject === subject);
  }

  /** Điểm cao nhất thang 10 của một phạm vi, `null` nếu chưa thi lần nào. */
  best(subject: SubjectId, scope: ExamScope): number | null {
    const list = this.history(subject).filter((r) => r.scope === scope);
    return list.length ? Math.max(...list.map((r) => score10(r.correct, r.total))) : null;
  }
}
