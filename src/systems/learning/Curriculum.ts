import type { LearningStats } from '../../core/types';
import type { BankChapter, BankQuestion, QuestionBank } from './QuestionBankProvider';

/** Một bài học: một hoặc vài mục của slide, đọc khoảng 8–10 phút. */
export interface LessonDef {
  id: string;
  title: string;
  /** Đường dẫn file Markdown, tính từ src/content/learning/. */
  file: string;
  minutes: number;
  /** Giá trị `src` của các câu ngân hàng thuộc bài này. */
  srcs: string[];
  /** Mã câu gán thẳng cho bài, ưu tiên hơn `srcs` (dùng khi tách một mục thành hai bài). */
  ids?: string[];
  /** Mã câu bổ sung (extraQuestions.json) dùng để kiểm tra bài. */
  extraChecks: string[];
}

export interface ChapterDef {
  id: number;
  /** Khoá kiểm tra chương trong bản lưu và mã thưởng `chapter:<key>`. Thiếu thì dùng `String(id)`. */
  key?: string;
  title: string;
  lessons: LessonDef[];
}

export interface CurriculumDef {
  chapters: ChapterDef[];
}

export interface ChapterTestDef {
  chapter: number;
  questions: BankQuestion[];
}

/** locked: chưa tới lượt; open: học được; done: đã học xong; soon: chưa soạn xong. */
export type LessonState = 'locked' | 'open' | 'done' | 'soon';

/**
 * Lộ trình bài học. Thuần dữ liệu, không biết gì về giao diện hay bản lưu:
 * trạng thái bài được tính từ `LearningStats` truyền vào.
 */
export class Curriculum {
  /** Chế độ nhà phát triển: mở mọi bài đã có file. */
  unlockAll = false;
  private byId = new Map<string, { lesson: LessonDef; chapter: ChapterDef; index: number }>();
  private owner = new Map<string, string>();
  private pools = new Map<string, BankQuestion[]>();
  private tests = new Map<number, BankQuestion[]>();
  private knownQuestions = new Set<string>();

  constructor(
    private def: CurriculumDef,
    bank: QuestionBank,
    extra: BankQuestion[],
    tests: ChapterTestDef[],
    private hasFile: (file: string) => boolean,
    calculations: BankChapter[] = [],
  ) {
    // Câu riêng của thẻ Tính toán cũng có mức thuộc, nhưng không đưa vào bài kiểm tra.
    for (const c of calculations) for (const q of c.questions) this.knownQuestions.add(q.id);
    for (const chapter of def.chapters) {
      chapter.lessons.forEach((lesson, index) => {
        this.byId.set(lesson.id, { lesson, chapter, index });
        this.pools.set(lesson.id, []);
      });
    }
    const explicit = new Map<string, string>();
    const bySrc = new Map<string, string>();
    for (const { lesson } of this.byId.values()) {
      for (const id of lesson.ids ?? []) explicit.set(id, lesson.id);
      for (const s of lesson.srcs) bySrc.set(s, lesson.id);
    }
    for (const q of bank.chapters.flatMap((c) => c.questions)) {
      this.knownQuestions.add(q.id);
      const lessonId = explicit.get(q.id) ?? bySrc.get(q.src);
      if (!lessonId) continue;
      this.owner.set(q.id, lessonId);
      this.pools.get(lessonId)!.push(q);
    }
    const extraById = new Map(extra.map((q) => [q.id, q]));
    for (const q of extra) this.knownQuestions.add(q.id);
    for (const { lesson } of this.byId.values()) {
      for (const id of lesson.extraChecks) {
        const q = extraById.get(id);
        if (!q) continue;
        this.owner.set(id, lesson.id);
        this.pools.get(lesson.id)!.push(q);
      }
    }
    for (const t of tests) {
      this.tests.set(t.chapter, t.questions);
      for (const q of t.questions) this.knownQuestions.add(q.id);
    }
  }

  chapters(): ChapterDef[] {
    return this.def.chapters;
  }

  lesson(id: string): LessonDef | undefined {
    return this.byId.get(id)?.lesson;
  }

  chapterOf(lessonId: string): ChapterDef | undefined {
    return this.byId.get(lessonId)?.chapter;
  }

  /** Bài kế tiếp trong lộ trình (sang chương sau nếu là bài cuối chương). */
  following(lessonId: string): LessonDef | undefined {
    const all = this.def.chapters.flatMap((c) => c.lessons);
    const i = all.findIndex((l) => l.id === lessonId);
    return i >= 0 ? all[i + 1] : undefined;
  }

  hasContent(lessonId: string): boolean {
    const l = this.lesson(lessonId);
    return !!l && this.hasFile(l.file);
  }

  stateOf(lessonId: string, stats: LearningStats): LessonState {
    const e = this.byId.get(lessonId);
    if (!e) return 'locked';
    if (stats.lessons[lessonId]) return 'done';
    if (!this.hasFile(e.lesson.file)) return 'soon';
    if (this.unlockAll) return 'open';
    if (e.index > 0) return stats.lessons[e.chapter.lessons[e.index - 1].id] ? 'open' : 'locked';
    const ci = this.def.chapters.indexOf(e.chapter);
    if (ci === 0) return 'open';
    return this.chapterDone(this.def.chapters[ci - 1].id, stats) ? 'open' : 'locked';
  }

  /** Chương xong khi mọi bài đã học (kể cả bài chưa soạn thì chưa xong). */
  chapterDone(chapterId: number, stats: LearningStats): boolean {
    const ch = this.def.chapters.find((c) => c.id === chapterId);
    return !!ch && ch.lessons.every((l) => !!stats.lessons[l.id]);
  }

  chapterTestOpen(chapterId: number, stats: LearningStats): boolean {
    return this.testPool(chapterId).length > 0 && (this.unlockAll || this.chapterDone(chapterId, stats));
  }

  /** Bản tóm tắt mở khi đã học hết bài của chương. */
  summaryOpen(chapterId: number, stats: LearningStats): boolean {
    return this.unlockAll || this.chapterDone(chapterId, stats);
  }

  /** Bài đang mở đầu tiên có nội dung, theo thứ tự lộ trình. */
  nextLesson(stats: LearningStats): LessonDef | null {
    for (const ch of this.def.chapters) {
      for (const l of ch.lessons) if (this.stateOf(l.id, stats) === 'open') return l;
    }
    return null;
  }

  lessonOf(sourceId: string): string | undefined {
    return this.owner.get(sourceId);
  }

  /** Câu kiểm tra của bài: câu ngân hàng rồi đến câu bổ sung. */
  checkPool(lessonId: string): BankQuestion[] {
    return this.pools.get(lessonId) ?? [];
  }

  testPool(chapterId: number): BankQuestion[] {
    return this.tests.get(chapterId) ?? [];
  }

  /** Mã câu bổ sung thuộc các bài đã học, để đưa vào Ôn tập. */
  learnedLessons(stats: LearningStats): Set<string> {
    return new Set(Object.keys(stats.lessons).filter((id) => this.byId.has(id)));
  }

  /** Khoá của chương trong `learning.tests` và mã thưởng. */
  testKey(chapterId: number): string {
    const ch = this.def.chapters.find((c) => c.id === chapterId);
    return ch?.key ?? String(chapterId);
  }

  hasLesson(id: string): boolean {
    return this.byId.has(id);
  }

  hasTestKey(key: string): boolean {
    return this.def.chapters.some((c) => (c.key ?? String(c.id)) === key);
  }

  knowsQuestion(id: string): boolean {
    return this.knownQuestions.has(id);
  }

  /** Bỏ tiến độ của bài, chương và câu không còn tồn tại (đổi danh sách bài, bản lưu lạ). */
  prune(stats: LearningStats): void {
    pruneLearning(stats, [this]);
  }
}

/**
 * Bỏ tiến độ không thuộc lộ trình nào. Phải truyền đủ lộ trình của mọi môn,
 * nếu không dữ liệu của môn bị thiếu sẽ bị xoá.
 */
export function pruneLearning(stats: LearningStats, curricula: Curriculum[]): void {
  for (const id of Object.keys(stats.lessons)) if (!curricula.some((c) => c.hasLesson(id))) delete stats.lessons[id];
  for (const id of Object.keys(stats.tests)) if (!curricula.some((c) => c.hasTestKey(id))) delete stats.tests[id];
  for (const id of Object.keys(stats.qbox)) if (!curricula.some((c) => c.knowsQuestion(id))) delete stats.qbox[id];
}

/** Số bài để hiện cho người chơi: bỏ tiền tố môn (`vm2.3` → `2.3`). */
export function lessonNo(id: string): string {
  return id.replace(/^[a-z]+/, '');
}
