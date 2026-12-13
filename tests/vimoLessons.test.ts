import { describe, expect, it } from 'vitest';
import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import type { SubjectId } from '../src/core/types';
import type { BuildingManager } from '../src/systems/BuildingManager';
import { Curriculum, lessonNo, pruneLearning, type CurriculumDef } from '../src/systems/learning/Curriculum';
import { LessonService } from '../src/systems/learning/LessonService';
import type { BankQuestion, QuestionBank } from '../src/systems/learning/QuestionBankProvider';
import type { RewardService } from '../src/systems/learning/RewardService';
import { createDefaultSave } from '../src/systems/SaveManager';

const buildings = { bonusTotal: () => 0 } as unknown as BuildingManager;

function rewards() {
  const ids: string[] = [];
  const r = { grant: (g: { id: string }) => (ids.push(g.id), { granted: true, leveledUp: false }) } as unknown as RewardService;
  return { ids, r };
}

const realCurricula = () =>
  SUBJECT_IDS.map((id: SubjectId) => {
    const { curriculum, extra, tests } = SUBJECTS[id].lessons;
    return new Curriculum(curriculum, SUBJECTS[id].bank, extra, tests, () => true);
  });

const q = (id: string, fixedOrder = false): BankQuestion => ({
  id,
  q: `Câu hỏi thử ${id}`,
  options: ['Phương án A', 'Phương án B', 'Phương án C', 'Tất cả các câu trên'],
  answer: 3,
  level: 2,
  src: '',
  explain: 'Lời giải thử đủ dài.',
  ...(fixedOrder ? { fixedOrder: true } : {}),
});

/** Lộ trình Vĩ mô thu nhỏ: một chương, một bài có 3 câu giữ thứ tự, 2 câu kiểm tra cuối chương. */
function tinyVimo() {
  const bank: QuestionBank = { source: 'thử', chapters: [{ id: 1, title: 'C1', questions: [q('vm1q1', true), q('vm1q2', true), q('vm1q3', true)] }] } as QuestionBank;
  const def: CurriculumDef = {
    chapters: [
      {
        id: 1,
        key: 'vm1',
        title: 'C1',
        lessons: [{ id: 'vm1.1', title: 'Bài thử', file: 'vimo/ch1/vm1.1.md', minutes: 9, srcs: [], ids: ['vm1q1', 'vm1q2', 'vm1q3'], extraChecks: [] }],
      },
    ],
  };
  return new Curriculum(def, bank, [], [{ chapter: 1, questions: [q('vmt1q1'), q('vmt1q2')] }], () => true);
}

describe('bài học Vĩ mô', () => {
  it('prune với lộ trình hai môn giữ tiến độ và mức thuộc của cả hai', () => {
    const s = createDefaultSave(0).learning;
    s.qbox = { vm1q1: 2, c1q01: 1, khongco: 3 };
    s.lessons = { '1.1': { at: 1, score: 1 }, la: { at: 1, score: 1 } };
    s.tests = { '1': { best: 12 }, vm1: { best: 10 }, x: { best: 1 } };
    pruneLearning(s, realCurricula());
    expect(Object.keys(s.qbox).sort()).toEqual(['c1q01', 'vm1q1']);
    expect(Object.keys(s.lessons)).toEqual(['1.1']);
    expect(Object.keys(s.tests).sort()).toEqual(['1', 'vm1']);
  });

  it('khoá chương: Tiền tệ giữ số, Vĩ mô có tiền tố', () => {
    const [ttnh, vimo] = realCurricula();
    expect(ttnh.testKey(1)).toBe('1');
    expect(vimo.testKey(1)).toBe('vm1');
  });

  it('kiểm tra cuối chương Vĩ mô ghi khoá vm1 và thưởng chapter:vm1', () => {
    const data = createDefaultSave(0);
    const { ids, r } = rewards();
    const svc = new LessonService(data, tinyVimo(), r, buildings);
    const items = svc.chapterQuiz(1);
    const res = svc.finishChapter(1, items.map((i) => i.correctIndex), items);
    expect(res.passed).toBe(true);
    expect(data.learning.tests.vm1?.passedAt).toBeDefined();
    expect(data.learning.tests['1']).toBeUndefined();
    expect(ids).toEqual(['chapter:vm1']);
  });

  it('bài Vĩ mô thưởng lesson:vm1.1', () => {
    const data = createDefaultSave(0);
    const { ids, r } = rewards();
    const svc = new LessonService(data, tinyVimo(), r, buildings);
    const items = svc.lessonQuiz('vm1.1');
    svc.finishLesson('vm1.1', items.map((i) => i.correctIndex), items);
    expect(ids).toEqual(['lesson:vm1.1']);
    expect(data.learning.lessons['vm1.1']).toBeDefined();
  });

  it('câu fixedOrder trong kiểm tra bài giữ thứ tự đáp án', () => {
    const svc = new LessonService(createDefaultSave(0), tinyVimo(), rewards().r, buildings, () => 0);
    for (const it of svc.lessonQuiz('vm1.1')) {
      expect(it.choices[3]).toBe('Tất cả các câu trên');
      expect(it.correctIndex).toBe(3);
    }
  });

  it('số bài hiện ra bỏ tiền tố môn', () => {
    expect(lessonNo('vm2.3')).toBe('2.3');
    expect(lessonNo('1.3.6a')).toBe('1.3.6a');
  });

  it('mã bài, câu bổ sung, câu cuối chương của hai môn không trùng', () => {
    const seen = new Set<string>();
    for (const id of SUBJECT_IDS) {
      const { curriculum, extra, tests } = SUBJECTS[id].lessons;
      const ids = [
        ...curriculum.chapters.flatMap((c) => c.lessons.map((l) => `lesson:${l.id}`)),
        ...curriculum.chapters.map((c) => `chapter:${c.key ?? c.id}`),
        ...extra.map((x) => x.id),
        ...tests.flatMap((t) => t.questions.map((x) => x.id)),
      ];
      for (const x of ids) {
        expect(seen.has(x), x).toBe(false);
        seen.add(x);
      }
    }
  });
});
