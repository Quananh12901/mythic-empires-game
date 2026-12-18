import type { SubjectId } from '../../core/types';
import type { ChapterTestDef, CurriculumDef } from '../../systems/learning/Curriculum';
import type { BankChapter, BankQuestion, QuestionBank } from '../../systems/learning/QuestionBankProvider';
import chapterTestsJson from './chapterTests.json';
import curriculumJson from './curriculum.json';
import extraJson from './extraQuestions.json';
import lhpBank from './lhp.json';
import lhpChapterTestsJson from './lhpChapterTests.json';
import lhpCurriculumJson from './lhpCurriculum.json';
import trietBank from './triet.json';
import trietChapterTestsJson from './trietChapterTests.json';
import trietCurriculumJson from './trietCurriculum.json';
import ttnhBank from './ttnh.json';
import vimoBank from './vimo.json';
import vimoChapterTestsJson from './vimoChapterTests.json';
import vimoCurriculumJson from './vimoCurriculum.json';
import vimoExtraJson from './vimoExtra.json';

/** Thể thức một bài thi thử. */
export interface ExamFormat {
  count: number;
  minutes: number;
}

export interface SubjectDef {
  id: SubjectId;
  /** Tên đầy đủ, hiện ở phụ đề bảng Học tập. */
  name: string;
  /** Tên ngắn trên công tắc môn. */
  short: string;
  /** Ngân hàng cho thẻ Ôn tập. */
  bank: QuestionBank;
  /** Có thẻ Bài học hay không. */
  hasLessons: boolean;
  /** Lộ trình bài học, câu bổ sung của bài và câu kiểm tra cuối chương. */
  lessons: { curriculum: CurriculumDef; extra: BankQuestion[]; tests: ChapterTestDef[] };
  /** Câu dùng để ra đề thi thử, chia theo chương. Chỉ gồm câu 4 đáp án. */
  examBank: BankChapter[];
  exam: { full: ExamFormat; chapter: ExamFormat };
}

const EXAM = { full: { count: 40, minutes: 60 }, chapter: { count: 10, minutes: 15 } };

const ttnh = ttnhBank as QuestionBank;
const vimo = vimoBank as QuestionBank;
const lhp = lhpBank as QuestionBank;
const lhpTests = (lhpChapterTestsJson as { chapters: ChapterTestDef[] }).chapters;
const triet = trietBank as QuestionBank;
const trietTests = (trietChapterTestsJson as { chapters: ChapterTestDef[] }).chapters;
const extra = (extraJson as { questions: BankQuestion[] }).questions;
const chapterTests = (chapterTestsJson as { chapters: ChapterTestDef[] }).chapters;

/** Câu bổ sung mang mã `x<chương>q<số>`. */
const extraChapter = (id: string) => Number(/^x(\d+)q/.exec(id)?.[1] ?? 0);

/** Đề thi TTNH: ngân hàng chính, câu kiểm tra cuối chương và câu bổ sung của từng chương. */
function ttnhExamBank(): BankChapter[] {
  return ttnh.chapters.map((c) => ({
    ...c,
    questions: [
      ...c.questions,
      ...(chapterTests.find((t) => t.chapter === c.id)?.questions ?? []),
      ...extra.filter((q) => extraChapter(q.id) === c.id),
    ].filter((q) => q.options.length >= 4),
  }));
}

/** Đề thi lấy cả ngân hàng lẫn câu kiểm tra cuối chương, cho môn có ngân hàng mỗi chương còn mỏng. */
function bankWithTests(bank: QuestionBank, tests: ChapterTestDef[]): BankChapter[] {
  return bank.chapters.map((c) => ({
    ...c,
    questions: [...c.questions, ...(tests.find((t) => t.chapter === c.id)?.questions ?? [])].filter((q) => q.options.length >= 4),
  }));
}

export const SUBJECTS: Record<SubjectId, SubjectDef> = {
  ttnh: {
    id: 'ttnh',
    name: ttnh.source,
    short: 'Tiền tệ',
    bank: ttnh,
    hasLessons: true,
    lessons: { curriculum: curriculumJson as CurriculumDef, extra, tests: chapterTests },
    examBank: ttnhExamBank(),
    exam: EXAM,
  },
  vimo: {
    id: 'vimo',
    name: vimo.source,
    short: 'Vĩ mô',
    bank: vimo,
    hasLessons: true,
    lessons: {
      curriculum: vimoCurriculumJson as CurriculumDef,
      extra: (vimoExtraJson as { questions: BankQuestion[] }).questions,
      tests: (vimoChapterTestsJson as { chapters: ChapterTestDef[] }).chapters,
    },
    examBank: vimo.chapters.map((c) => ({ ...c, questions: c.questions.filter((q) => q.options.length >= 4) })),
    exam: EXAM,
  },
  lhp: {
    id: 'lhp',
    name: lhp.source,
    short: 'Hiến pháp',
    bank: lhp,
    hasLessons: true,
    lessons: {
      curriculum: lhpCurriculumJson as CurriculumDef,
      extra: [],
      tests: lhpTests,
    },
    examBank: bankWithTests(lhp, lhpTests),
    exam: EXAM,
  },
  triet: {
    id: 'triet',
    name: triet.source,
    short: 'Triết học',
    bank: triet,
    hasLessons: true,
    lessons: { curriculum: trietCurriculumJson as CurriculumDef, extra: [], tests: trietTests },
    examBank: bankWithTests(triet, trietTests),
    exam: EXAM,
  },
};

export const SUBJECT_IDS: SubjectId[] = ['ttnh', 'vimo', 'lhp', 'triet'];
