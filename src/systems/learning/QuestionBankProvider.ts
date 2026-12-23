import { makeId } from '../../utils/id';
import { pickWrong } from './pickWrong';
import type { AnswerResult, LearningProvider, LearningQuestion, LearningTopic } from './types';

/** Một câu trong ngân hàng, đúng cấu trúc của web học tập (xem tools/import_learning.mjs). */
export interface BankQuestion {
  id: string;
  q: string;
  options: string[];
  answer: number;
  explain: string;
  level: number;
  src: string;
  /** Đáp án nhắc tới đáp án khác ("Tất cả các câu trên", Đúng/Sai): không xáo thứ tự. */
  fixedOrder?: boolean;
}

export interface BankChapter {
  id: number;
  title: string;
  questions: BankQuestion[];
}

export interface QuestionBank {
  source: string;
  chapters: BankChapter[];
}

interface Entry {
  chapter: BankChapter;
  q: BankQuestion;
}

interface Pending {
  entry: Entry;
  answer: number;
}

/** Câu trả lời sai được hỏi lại sau chừng này câu. */
export const RETRY_AFTER = 6;
/** Chủ đề đặc biệt: chỉ hỏi câu của các bài đã học. */
export const LEARNED_TOPIC = 'learned';

export interface BankProviderOptions {
  /** Câu bổ sung của bài học (extraQuestions.json). Chỉ được hỏi khi bài của nó đã học. */
  extra?: BankQuestion[];
  /** Bài chứa câu (mã câu gốc → mã bài). */
  lessonOf?: (sourceId: string) => string | undefined;
  /** Số lần câu xuất hiện trong một lượt xáo (mặc định 1). Câu hay sai có trọng số cao hơn. */
  weight?: (sourceId: string) => number;
  /** Các bài đã học. */
  learned?: () => Set<string>;
}

/**
 * Hỏi câu từ ngân hàng có sẵn, chạy hoàn toàn trên máy.
 * - Rút theo bộ bài đã xáo: hết một lượt mới lặp lại, nên không gặp lại câu vừa làm.
 * - Câu trả lời sai được chèn lại vào bộ bài sau `RETRY_AFTER` câu để ôn lại.
 * - Thứ tự đáp án được xáo mỗi lần hỏi.
 * - Mỗi lần hỏi có mã riêng, nên trả lời đúng lại một câu cũ vẫn được thưởng.
 */
export class QuestionBankProvider implements LearningProvider {
  readonly id: string;
  readonly label: string;
  private all: Entry[];
  private deck: Entry[] = [];
  private topic: string | null = null;
  private pending = new Map<string, Pending>();

  private extra: Entry[];

  constructor(
    private bank: QuestionBank,
    private rng: () => number = Math.random,
    id = 'bank-ttnh',
    private opts: BankProviderOptions = {},
  ) {
    this.id = id;
    this.label = bank.source;
    this.all = bank.chapters.flatMap((chapter) => chapter.questions.map((q) => ({ chapter, q })));
    if (!this.all.length) throw new Error('Ngân hàng câu hỏi trống');
    // câu bổ sung thuộc chương theo mã bài ("2.1a" → chương 2)
    this.extra = (opts.extra ?? []).flatMap((q) => {
      const lesson = opts.lessonOf?.(q.id);
      const chapter = bank.chapters.find((c) => String(c.id) === lesson?.split('.')[0]) ?? bank.chapters[0];
      return lesson ? [{ chapter, q }] : [];
    });
  }

  private learnedSet(): Set<string> {
    return this.opts.learned?.() ?? new Set();
  }

  /** Câu (kể cả câu bổ sung) thuộc các bài đã học. */
  private learnedEntries(): Entry[] {
    const learned = this.learnedSet();
    if (!learned.size || !this.opts.lessonOf) return [];
    return [...this.all, ...this.extra].filter((e) => learned.has(this.opts.lessonOf!(e.q.id) ?? ''));
  }

  topics(): LearningTopic[] {
    const chapters = this.bank.chapters.map((c) => ({ id: String(c.id), label: `Chương ${c.id}`, title: c.title, count: c.questions.length }));
    const learned = this.learnedEntries().length;
    return learned ? [{ id: LEARNED_TOPIC, label: 'Bài đã học', title: `Câu của các bài đã học (${learned} câu)`, count: learned }, ...chapters] : chapters;
  }

  get currentTopic(): string | null {
    return this.topic;
  }

  /** Chỉ hỏi một chương (`null` là tất cả). Đổi chương thì xáo lại bộ bài. */
  setTopic(id: string | null): void {
    const valid =
      id === null ||
      (id === LEARNED_TOPIC ? this.learnedEntries().length > 0 : this.bank.chapters.some((c) => String(c.id) === id));
    this.topic = valid ? id : null;
    this.deck = [];
  }

  private pool(): Entry[] {
    if (this.topic === LEARNED_TOPIC) {
      const learned = this.learnedEntries();
      if (learned.length) return learned;
      this.topic = null;
    }
    const learnedSet = this.learnedSet();
    const extras = this.extra.filter((e) => learnedSet.has(this.opts.lessonOf?.(e.q.id) ?? ''));
    const base = [...this.all, ...extras];
    return this.topic === null ? base : base.filter((e) => String(e.chapter.id) === this.topic);
  }

  /** Bộ bài một lượt: mỗi câu lặp theo trọng số, xáo, rồi tách các câu trùng đứng liền nhau. */
  private buildDeck(): Entry[] {
    const w = this.opts.weight;
    const deck = this.shuffle(this.pool().flatMap((e) => Array(Math.max(1, Math.round(w ? w(e.q.id) : 1))).fill(e) as Entry[]));
    for (let i = 1; i < deck.length; i++) {
      if (deck[i] !== deck[i - 1]) continue;
      const j = deck.findIndex((e, k) => k > i && e !== deck[i - 1] && deck[k - 1] !== deck[i] && deck[k + 1] !== deck[i]);
      if (j > 0) [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  async next(): Promise<LearningQuestion> {
    return this.draw();
  }

  /** Bản đồng bộ của `next`, dùng cho kiểm thử. */
  draw(): LearningQuestion {
    if (!this.deck.length) this.deck = this.buildDeck();
    const entry = this.deck.shift()!;
    const order = entry.q.options.map((_, i) => i);
    if (!entry.q.fixedOrder) this.shuffle(order);
    const id = makeId('q');
    this.pending.set(id, { entry, answer: order.indexOf(entry.q.answer) });
    return {
      id,
      subject: `Chương ${entry.chapter.id}`,
      topic: entry.q.src || entry.chapter.title,
      prompt: entry.q.q,
      choices: order.map((i) => entry.q.options[i]),
      difficulty: (Math.min(3, Math.max(1, Math.round(entry.q.level))) as 1 | 2 | 3),
      sourceId: entry.q.id,
    };
  }

  async submit(questionId: string, choiceIndex: number): Promise<AnswerResult> {
    return this.check(questionId, choiceIndex);
  }

  eliminate(questionId: string, count: number): number[] {
    const p = this.pending.get(questionId);
    return p ? pickWrong(p.entry.q.options.length, p.answer, count, this.rng) : [];
  }

  /** Bản đồng bộ của `submit`, dùng cho kiểm thử. */
  check(questionId: string, choiceIndex: number): AnswerResult {
    const p = this.pending.get(questionId);
    if (!p) throw new Error('Câu hỏi đã hết hạn');
    this.pending.delete(questionId);
    const correct = p.answer === choiceIndex;
    if (!correct) {
      // ôn lại câu sai sau vài câu (chỉ khi câu đó thuộc chương đang chọn)
      const inPool =
        this.topic === null ||
        String(p.entry.chapter.id) === this.topic ||
        (this.topic === LEARNED_TOPIC && this.learnedEntries().includes(p.entry));
      if (inPool) this.deck.splice(Math.min(RETRY_AFTER, this.deck.length), 0, p.entry);
    }
    return { correct, correctIndex: p.answer, explanation: p.entry.q.explain || undefined, showAnswer: true };
  }
}
