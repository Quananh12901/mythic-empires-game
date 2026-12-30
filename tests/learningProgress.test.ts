import { describe, expect, it } from 'vitest';
import { createDefaultSave, migrateV1, sanitizeLearning, sanitizeV2 } from '../src/systems/SaveManager';

describe('bản lưu tiến độ học', () => {
  it('bản mới và bản v1 học môn Tiền tệ, chưa có lần thi nào', () => {
    expect(createDefaultSave(0).learning.subject).toBe('ttnh');
    const v1 = migrateV1({ r: [1, 2, 3, 4], b: [{ t: 0, x: 19, y: 19, l: 1 }] }, 0)!;
    expect([v1.learning.subject, v1.learning.exams]).toEqual(['ttnh', []]);
  });

  it('làm sạch môn và lịch sử thi', () => {
    expect(sanitizeLearning({ subject: 'vimo' }).subject).toBe('vimo');
    expect(sanitizeLearning({ subject: 'hoa' }).subject).toBe('ttnh');
    expect(sanitizeLearning({ subject: 'lhp' }).subject).toBe('lhp');
    expect(sanitizeLearning({ subject: 'triet' }).subject).toBe('triet');
    expect(sanitizeLearning({ exams: [{ subject: 'lhp', scope: 3, correct: 12, total: 15, at: 1 }] }).exams)
      .toEqual([{ subject: 'lhp', scope: 3, correct: 12, total: 15, at: 1 }]);
    const s = sanitizeLearning({
      exams: [
        { subject: 'vimo', scope: 'full', correct: 30, total: 40, at: 5 },
        { subject: 'ttnh', scope: 2, correct: 99, total: 10, at: 6 },
        { subject: 'toan', scope: 'full', correct: 1, total: 40, at: 7 },
        { subject: 'vimo', scope: 0, correct: 1, total: 10, at: 8 },
        { subject: 'vimo', scope: 'full', correct: 1, total: 0, at: 9 },
        null,
      ],
    });
    expect(s.exams).toEqual([
      { subject: 'vimo', scope: 'full', correct: 30, total: 40, at: 5 },
      { subject: 'ttnh', scope: 2, correct: 10, total: 10, at: 6 },
    ]);
    const many = Array.from({ length: 40 }, (_, i) => ({ subject: 'vimo', scope: 'full', correct: 1, total: 40, at: i }));
    const cut = sanitizeLearning({ exams: many }).exams;
    expect(cut).toHaveLength(30);
    expect(cut[0].at).toBe(10);
  });

  it('bản lưu cũ không có lessons, tests, qbox thì nhận rỗng', () => {
    const old = createDefaultSave(0) as unknown as Record<string, unknown>;
    old.learning = { answered: 3, correct: 2, streak: 1, bestStreak: 2 };
    const fixed = sanitizeV2(old)!;
    expect(fixed.learning).toEqual({ answered: 3, correct: 2, correctIds: [], streak: 1, bestStreak: 2, lessons: {}, tests: {}, qbox: {}, cards: {}, subject: 'ttnh', exams: [], drills: {} });
  });

  it('bản mới và bản chuyển từ v1 có ba trường rỗng', () => {
    const fresh = createDefaultSave(0).learning;
    expect([fresh.lessons, fresh.tests, fresh.qbox]).toEqual([{}, {}, {}]);
    const v1 = migrateV1({ r: [1, 2, 3, 4], b: [{ t: 0, x: 19, y: 19, l: 1 }] }, 0)!;
    expect([v1.learning.lessons, v1.learning.tests, v1.learning.qbox]).toEqual([{}, {}, {}]);
  });

  it('làm sạch dữ liệu hỏng', () => {
    const s = sanitizeLearning({
      answered: 1,
      lessons: { '1.1': { at: 5, score: 7 }, x: 3, '1.2': { at: 'a', score: 0.5 } },
      qbox: { c1q01: 9, c1q02: -2, c1q03: 'a', c1q04: 2.6 },
      tests: { '1': { best: 99, passedAt: 'x' }, '2': { best: 12, passedAt: 40 }, '3': null },
    });
    expect(s.lessons).toEqual({ '1.1': { at: 5, score: 1 }, '1.2': { at: 0, score: 0.5 } });
    expect(s.qbox).toEqual({ c1q01: 4, c1q02: 0, c1q04: 2 });
    expect(s.tests).toEqual({ '1': { best: 15 }, '2': { best: 12, passedAt: 40 } });
  });

  it('dữ liệu không phải object thì về mặc định', () => {
    expect(sanitizeLearning(null)).toEqual({ answered: 0, correct: 0, correctIds: [], streak: 0, bestStreak: 0, lessons: {}, tests: {}, qbox: {}, cards: {}, subject: 'ttnh', exams: [], drills: {} });
    expect(sanitizeLearning({ lessons: [1], qbox: 'x', tests: 5 }).lessons).toEqual({});
  });

  it('chỉ chuyển câu hộp 0 từ bản chưa có thẻ một lần', () => {
    const old = { qbox: { c1q01: 0, c1q02: 1 } };
    const stats = sanitizeLearning(old);
    expect(stats.cards).toEqual({ c1q01: { correct: false, level: 0, due: 0 } });
    stats.cards.c1q01.correct = true;
    expect(sanitizeLearning(stats).cards.c1q01.correct).toBe(true);
  });
});

describe('câu đúng khác nhau cho mốc Nhà chính', () => {
  it('bản lưu cũ chưa có danh sách thì lấy các câu ở hộp thuộc 1 trở lên', () => {
    const old = createDefaultSave(0) as unknown as Record<string, unknown>;
    old.learning = { answered: 9, correct: 7, streak: 0, bestStreak: 3, qbox: { a: 2, b: 0, c: 1 } };
    expect(sanitizeV2(old)!.learning.correctIds.sort()).toEqual(['a', 'c']);
  });

  it('bỏ mã trùng và mã không phải chuỗi', () => {
    const old = createDefaultSave(0) as unknown as Record<string, unknown>;
    old.learning = { answered: 3, correct: 3, correctIds: ['x', 'x', 5, '', 'y'] };
    expect(sanitizeV2(old)!.learning.correctIds).toEqual(['x', 'y']);
  });
});
