import { describe, expect, it } from 'vitest';
import chapterTestsJson from '../src/config/learning/chapterTests.json';
import curriculumJson from '../src/config/learning/curriculum.json';
import extraJson from '../src/config/learning/extraQuestions.json';
import bank from '../src/config/learning/ttnh.json';
import type { CurriculumDef } from '../src/systems/learning/Curriculum';
import { parseLesson, wordCount, type Block } from '../src/systems/learning/lessonMarkdown';
import type { BankQuestion, QuestionBank } from '../src/systems/learning/QuestionBankProvider';

const FILES = import.meta.glob('../src/content/learning/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const lessons = Object.entries(FILES).map(([k, md]) => ({ file: k.replace('../src/content/learning/', ''), md }));
const cur = curriculumJson as CurriculumDef;
const allLessons = cur.chapters.flatMap((c) => c.lessons);
const tests = (chapterTestsJson as { chapters: { chapter: number; questions: BankQuestion[] }[] }).chapters;
const extra = (extraJson as { questions: BankQuestion[] }).questions;

function validQuestion(q: BankQuestion) {
  expect(q.options.length, q.id).toBe(4);
  expect(new Set(q.options).size, q.id).toBe(4);
  expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
  expect(q.answer, q.id).toBeLessThan(4);
  expect([1, 2, 3], q.id).toContain(q.level);
  expect(q.explain.length, q.id).toBeGreaterThan(20);
  expect(q.q.length, q.id).toBeGreaterThan(10);
}

describe('nội dung bài học', () => {
  it('mỗi file bài có trong danh sách bài', () => {
    const known = new Set(allLessons.map((l) => l.file));
    for (const { file } of lessons) expect(known.has(file), file).toBe(true);
  });

  for (const { file, md } of lessons) {
    describe(file, () => {
      const doc = parseLesson(md);
      const lesson = allLessons.find((l) => l.file === file);

      it('tiêu đề trùng tên bài, có hộp ý cần nhớ 3–5 ý và dòng nguồn', () => {
        expect(doc.title).toBe(`${lesson?.id} ${lesson?.title}`);
        const nho = doc.blocks.filter((b): b is Extract<Block, { t: 'box' }> => b.t === 'box' && b.kind === 'nho');
        expect(nho.length).toBe(1);
        const items = nho[0].body.find((b): b is Extract<Block, { t: 'ul' | 'ol' }> => b.t === 'ul' || b.t === 'ol');
        expect(items?.items.length).toBeGreaterThanOrEqual(3);
        expect(items?.items.length).toBeLessThanOrEqual(5);
        expect(doc.blocks[doc.blocks.length - 1].t).toBe('source');
      });

      it('không có thẻ HTML và độ dài 800–2.000 chữ', () => {
        expect(md).not.toMatch(/<[a-zA-Z/!]/);
        const n = wordCount(md);
        expect(n).toBeGreaterThanOrEqual(800);
        expect(n).toBeLessThanOrEqual(2000);
      });
    });
  }

  it('câu bổ sung hợp lệ, mã không trùng với ngân hàng', () => {
    const bankIds = new Set((bank as QuestionBank).chapters.flatMap((c) => c.questions.map((q) => q.id)));
    const ids = new Set<string>();
    for (const q of extra) {
      validQuestion(q);
      expect(bankIds.has(q.id)).toBe(false);
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(allLessons.some((l) => l.extraChecks.includes(q.id)), q.id).toBe(true);
    }
  });

  it('chương đã có bài thì có đủ 15 câu kiểm tra cuối chương hợp lệ', () => {
    const chaptersWithContent = new Set(lessons.map((l) => Number(l.file.match(/^ch(\d+)\//)![1])));
    const ids = new Set<string>();
    for (const ch of chaptersWithContent) {
      const t = tests.find((x) => x.chapter === ch);
      expect(t?.questions.length, `chương ${ch}`).toBe(15);
      for (const q of t!.questions) {
        validQuestion(q);
        expect(q.id.startsWith(`t${ch}q`)).toBe(true);
        expect(ids.has(q.id)).toBe(false);
        ids.add(q.id);
      }
    }
  });
});
