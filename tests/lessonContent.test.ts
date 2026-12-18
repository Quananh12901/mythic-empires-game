import { describe, expect, it } from 'vitest';
import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import { Curriculum, lessonNo } from '../src/systems/learning/Curriculum';
import { parseLesson, wordCount, type Block } from '../src/systems/learning/lessonMarkdown';
import type { BankQuestion } from '../src/systems/learning/QuestionBankProvider';

const FILES = import.meta.glob('../src/content/learning/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const ALL = Object.entries(FILES).map(([k, md]) => ({ file: k.replace('../src/content/learning/', ''), md }));

/** Bài Vĩ mô nằm trong vimo/, Hiến pháp trong lhp/, Triết học trong triet/, bài Tiền tệ nằm thẳng trong ch<N>/. */
const DIR = { ttnh: '', vimo: 'vimo/', lhp: 'lhp/', triet: 'triet/' } as const;
/** Tiền tố mã câu kiểm tra cuối chương. */
const TEST_PREFIX = { ttnh: 't', vimo: 'vmt', lhp: 'hpt', triet: 'tht' } as const;

function validQuestion(q: BankQuestion) {
  expect(q.options.length, q.id).toBe(4);
  expect(new Set(q.options).size, q.id).toBe(4);
  expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
  expect(q.answer, q.id).toBeLessThan(4);
  expect([1, 2, 3], q.id).toContain(q.level);
  expect(q.explain.length, q.id).toBeGreaterThan(20);
  expect(q.q.length, q.id).toBeGreaterThan(10);
}

for (const subject of SUBJECT_IDS) {
  const { curriculum: cur, extra, tests } = SUBJECTS[subject].lessons;
  const bank = SUBJECTS[subject].bank;
  const allLessons = cur.chapters.flatMap((c) => c.lessons);
  const lessons = ALL.filter((l) => (DIR[subject] ? l.file.startsWith(DIR[subject]) : !l.file.includes('/') || /^ch\d+\//.test(l.file)));
  const chapterRe = new RegExp(`^${DIR[subject]}ch(\\d+)/`);

  describe(`nội dung bài học: ${SUBJECTS[subject].short}`, () => {
    it('mỗi file bài có trong danh sách bài, mỗi bài có file', () => {
      const known = new Set(allLessons.map((l) => l.file));
      for (const { file } of lessons) expect(known.has(file), file).toBe(true);
      const have = new Set(lessons.map((l) => l.file));
      for (const l of allLessons) expect(have.has(l.file), l.file).toBe(true);
    });

    it('mỗi bài có ít nhất 3 câu kiểm tra', () => {
      const c = new Curriculum(cur, bank, extra, tests, () => true);
      for (const l of allLessons) expect(c.checkPool(l.id).length, l.id).toBeGreaterThanOrEqual(3);
    });

    for (const { file, md } of lessons) {
      describe(file, () => {
        const doc = parseLesson(md);
        const lesson = allLessons.find((l) => l.file === file);

        it('tiêu đề trùng tên bài, có hộp ý cần nhớ 3–5 ý và dòng nguồn', () => {
          expect(doc.title).toBe(`${lessonNo(lesson?.id ?? '')} ${lesson?.title}`);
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
      const bankIds = new Set(bank.chapters.flatMap((c) => c.questions.map((q) => q.id)));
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
      const chaptersWithContent = new Set(lessons.map((l) => Number(l.file.match(chapterRe)![1])));
      const ids = new Set<string>();
      for (const ch of chaptersWithContent) {
        const t = tests.find((x) => x.chapter === ch);
        expect(t?.questions.length, `chương ${ch}`).toBe(15);
        for (const q of t!.questions) {
          validQuestion(q);
          expect(q.id.startsWith(`${TEST_PREFIX[subject]}${ch}q`)).toBe(true);
          expect(ids.has(q.id)).toBe(false);
          ids.add(q.id);
        }
      }
    });
  });
}
