import { describe, expect, it } from 'vitest';
import curriculumJson from '../src/config/learning/curriculum.json';
import chapterTestsJson from '../src/config/learning/chapterTests.json';
import extraJson from '../src/config/learning/extraQuestions.json';
import bank from '../src/config/learning/ttnh.json';
import type { LearningStats } from '../src/core/types';
import { Curriculum, type CurriculumDef } from '../src/systems/learning/Curriculum';
import type { BankQuestion, QuestionBank } from '../src/systems/learning/QuestionBankProvider';

const FILES = new Set(Object.keys(import.meta.glob('../src/content/learning/**/*.md')).map((k) => k.replace('../src/content/learning/', '')));
const realHasFile = (f: string) => FILES.has(f);
const B = bank as QuestionBank;
const extra = (extraJson as { questions: BankQuestion[] }).questions;
const tests = (chapterTestsJson as { chapters: { chapter: number; questions: BankQuestion[] }[] }).chapters;

function stats(lessons: string[] = []): LearningStats {
  return {
    answered: 0,
    correct: 0,
    correctIds: [],
    streak: 0,
    bestStreak: 0,
    lessons: Object.fromEntries(lessons.map((id) => [id, { at: 1, score: 1 }])),
    tests: {},
    qbox: {},
    cards: {},
    subject: 'ttnh',
    exams: [], drills: {},
  };
}

const make = (hasFile: (f: string) => boolean = () => true, t = tests) =>
  new Curriculum(curriculumJson as CurriculumDef, B, extra, t, hasFile);

describe('danh sách bài học', () => {
  it('mỗi câu của ngân hàng thuộc đúng một bài', () => {
    const c = make();
    const count = new Map<string, number>();
    for (const ch of c.chapters()) for (const l of ch.lessons) for (const q of c.checkPool(l.id)) count.set(q.id, (count.get(q.id) ?? 0) + 1);
    const ids = B.chapters.flatMap((ch) => ch.questions.map((q) => q.id));
    expect(ids.length).toBe(251);
    for (const id of ids) {
      expect(count.get(id), id).toBe(1);
      expect(c.lessonOf(id)).toBeDefined();
    }
  });

  it('bài đã có file thì có ít nhất 3 câu kiểm tra', () => {
    const c = make(realHasFile);
    for (const ch of c.chapters()) for (const l of ch.lessons) {
      if (realHasFile(l.file)) expect(c.checkPool(l.id).length, l.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('mở khoá theo thứ tự trong chương và sang chương sau', () => {
    const c = make();
    expect(c.stateOf('1.1', stats())).toBe('open');
    expect(c.stateOf('1.2', stats())).toBe('locked');
    expect(c.stateOf('1.2', stats(['1.1']))).toBe('open');
    expect(c.stateOf('1.1', stats(['1.1']))).toBe('done');
    const ch1 = c.chapters()[0].lessons.map((l) => l.id);
    expect(c.stateOf('2.1a', stats(ch1.slice(0, -1)))).toBe('locked');
    expect(c.chapterDone(1, stats(ch1))).toBe(true);
    expect(c.stateOf('2.1a', stats(ch1))).toBe('open');
    expect(c.nextLesson(stats(ch1))?.id).toBe('2.1a');
  });

  it('kiểm tra cuối chương mở khi học xong chương và có câu', () => {
    const q: BankQuestion = { id: 't1q01', q: 'Câu thử?', options: ['a', 'b'], answer: 0, explain: 'x', level: 1, src: '' };
    const ch1 = make().chapters()[0].lessons.map((l) => l.id);
    expect(make(() => true, []).chapterTestOpen(1, stats(ch1))).toBe(false);
    const c = make(() => true, [{ chapter: 1, questions: [q] }]);
    expect(c.chapterTestOpen(1, stats(ch1.slice(1)))).toBe(false);
    expect(c.chapterTestOpen(1, stats(ch1))).toBe(true);
    expect(c.testPool(1).map((x) => x.id)).toEqual(['t1q01']);
  });

  it('bài chưa có file là "soon" và nextLesson bỏ qua nó', () => {
    const c = make((f) => f.startsWith('ch1/'));
    const ch1 = c.chapters()[0].lessons.map((l) => l.id);
    expect(c.stateOf('2.1a', stats(ch1))).toBe('soon');
    expect(c.nextLesson(stats(ch1))).toBeNull();
    expect(c.stateOf('1.2', stats())).toBe('locked');
  });

  it('prune bỏ khoá bài và câu không tồn tại', () => {
    const c = make();
    const s = stats(['1.1', 'không-có']);
    s.qbox = { c1q01: 2, zzz: 1, t9q99: 3 };
    s.tests = { '1': { best: 3 }, '99': { best: 1 } };
    c.prune(s);
    expect(Object.keys(s.lessons)).toEqual(['1.1']);
    expect(s.qbox).toEqual({ c1q01: 2 });
    expect(Object.keys(s.tests)).toEqual(['1']);
  });

  it('unlockAll mở mọi bài trừ bài chưa có file', () => {
    const c = make((f) => f !== 'ch3/3.1.md');
    c.unlockAll = true;
    expect(c.stateOf('4.5b', stats())).toBe('open');
    expect(c.stateOf('3.1', stats())).toBe('soon');
  });
});
