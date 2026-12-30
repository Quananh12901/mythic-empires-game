import { describe, expect, it } from 'vitest';
import bank from '../src/config/learning/ttnh.json';
import vimo from '../src/config/learning/vimo.json';
import { QuestionBankProvider, RETRY_AFTER, type QuestionBank } from '../src/systems/learning/QuestionBankProvider';

/** Số ngẫu nhiên tất định để kiểm thử lặp lại được. */
function seeded(seed = 7): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const B = bank as QuestionBank;
const byId = new Map(B.chapters.flatMap((c) => c.questions.map((q) => [q.id, q] as const)));

describe('ngân hàng câu hỏi Tiền tệ, Ngân hàng và Fintech', () => {
  it('có đủ 6 chương, 251 câu, mã không trùng, đáp án hợp lệ', () => {
    expect(B.chapters.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(byId.size).toBe(251);
    for (const q of byId.values()) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect([1, 2, 3]).toContain(q.level);
      expect(q.q.length).toBeGreaterThan(5);
    }
  });

  it('một lượt hỏi hết mọi câu, không câu nào lặp lại', () => {
    const p = new QuestionBankProvider(B, seeded());
    const seen = new Set<string>();
    for (let i = 0; i < 251; i++) {
      const q = p.draw();
      seen.add(q.sourceId!);
      p.check(q.id, q.choices.indexOf(byId.get(q.sourceId!)!.options[byId.get(q.sourceId!)!.answer]));
    }
    expect(seen.size).toBe(251);
  });

  it('xáo đáp án nhưng chấm đúng theo nội dung đáp án gốc', () => {
    const p = new QuestionBankProvider(B, seeded(3));
    let moved = 0;
    for (let i = 0; i < 60; i++) {
      const q = p.draw();
      const src = byId.get(q.sourceId!)!;
      const want = q.choices.indexOf(src.options[src.answer]);
      if (want !== src.answer) moved++;
      expect(q.choices.slice().sort()).toEqual(src.options.slice().sort());
      const r = p.check(q.id, want);
      expect(r.correct).toBe(true);
      expect(r.correctIndex).toBe(want);
      expect(r.showAnswer).toBe(true);
    }
    expect(moved).toBeGreaterThan(10);
  });

  it('mỗi lần hỏi có mã riêng, mã cũ không chấm lại được', () => {
    const p = new QuestionBankProvider(B, seeded());
    const a = p.draw();
    const b = p.draw();
    expect(a.id).not.toBe(b.id);
    p.check(a.id, 0);
    expect(() => p.check(a.id, 0)).toThrow();
  });

  it('câu trả lời sai được hỏi lại sau vài câu', () => {
    const p = new QuestionBankProvider(B, seeded(11));
    const first = p.draw();
    const src = byId.get(first.sourceId!)!;
    const wrong = first.choices.findIndex((c) => c !== src.options[src.answer]);
    expect(p.check(first.id, wrong).correct).toBe(false);
    const after: string[] = [];
    for (let i = 0; i <= RETRY_AFTER; i++) {
      const q = p.draw();
      after.push(q.sourceId!);
      p.check(q.id, 0);
    }
    expect(after.indexOf(first.sourceId!)).toBe(RETRY_AFTER);
  });

  it('chọn chương thì chỉ hỏi câu của chương đó', () => {
    const p = new QuestionBankProvider(B, seeded());
    expect(p.topics().map((t) => t.label)).toEqual(['Chương 1', 'Chương 2', 'Chương 3', 'Chương 4', 'Chương 5', 'Chương 6']);
    p.setTopic('4');
    expect(p.currentTopic).toBe('4');
    for (let i = 0; i < 50; i++) {
      const q = p.draw();
      expect(q.subject).toBe('Chương 4');
      expect(q.sourceId!.startsWith('c4')).toBe(true);
      p.check(q.id, 0);
    }
    p.setTopic('99');
    expect(p.currentTopic).toBeNull();
  });
});

describe('ôn tập có trọng số và bài đã học', () => {
  const lessonOf = (id: string) => (id.startsWith('c1q0') ? '1.x' : id.startsWith('x') ? '1.x' : 'khác');

  it('câu hộp 0 ra nhiều hơn hẳn câu hộp 4', () => {
    const box: Record<string, number> = {};
    for (const id of byId.keys()) box[id] = id.startsWith('c1') ? 0 : 4;
    const p = new QuestionBankProvider(B, seeded(5), 'bank', { weight: (id) => 5 - (box[id] ?? 0) });
    let c1 = 0;
    const n = 500;
    for (let i = 0; i < n; i++) {
      const q = p.draw();
      if (q.sourceId!.startsWith('c1')) c1++;
      p.check(q.id, byId.get(q.sourceId!)!.answer === 0 ? 0 : 0);
    }
    // chương 1 có 42/251 câu (17%); trọng số 5 so với 1 phải đẩy tỉ lệ lên trên 40%
    expect(c1 / n).toBeGreaterThan(0.4);
  });

  it('chọn "Bài đã học" chỉ ra câu của bài đã học, kể cả câu bổ sung', () => {
    const extraQ = { id: 'x1q01', q: 'Câu bổ sung?', options: ['a', 'b'], answer: 0, explain: '', level: 1, src: '1.1 Khái niệm tiền' };
    const p = new QuestionBankProvider(B, seeded(), 'bank', { extra: [extraQ], lessonOf, learned: () => new Set(['1.x']) });
    expect(p.topics()[0]).toMatchObject({ id: 'learned', label: 'Bài đã học', count: 10 });
    p.setTopic('learned');
    expect(p.currentTopic).toBe('learned');
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const q = p.draw();
      seen.add(q.sourceId!);
      p.check(q.id, 0);
    }
    expect([...seen].every((id) => id.startsWith('c1q0') || id === 'x1q01')).toBe(true);
    expect(seen.has('x1q01')).toBe(true);
  });

  it('chọn "Bài đã học" khi chưa học bài nào thì về Tất cả', () => {
    const p = new QuestionBankProvider(B, seeded(), 'bank', { lessonOf, learned: () => new Set() });
    expect(p.topics().map((t) => t.id)).not.toContain('learned');
    p.setTopic('learned');
    expect(p.currentTopic).toBeNull();
    expect(() => p.draw()).not.toThrow();
  });

  it('câu bổ sung của bài chưa học không vào Tất cả', () => {
    const extraQ = { id: 'x1q01', q: 'Câu bổ sung?', options: ['a', 'b'], answer: 0, explain: '', level: 1, src: '' };
    const p = new QuestionBankProvider(B, seeded(), 'bank', { extra: [extraQ], lessonOf, learned: () => new Set() });
    for (let i = 0; i < 251; i++) {
      const q = p.draw();
      expect(q.sourceId).not.toBe('x1q01');
      p.check(q.id, 0);
    }
  });
});

describe('ngân hàng câu hỏi Kinh tế vĩ mô', () => {
  const V = vimo as QuestionBank;
  const all = V.chapters.flatMap((c) => c.questions);

  it('có 8 chương, 478 câu 4 đáp án, 88 câu Đúng/Sai, mã riêng và đủ lời giải', () => {
    expect(V.chapters.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(all.filter((q) => q.options.length === 4)).toHaveLength(478);
    expect(all.filter((q) => q.options.length === 2)).toHaveLength(88);
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    for (const q of all) {
      expect(q.id.startsWith('vm')).toBe(true);
      expect(q.explain.length).toBeGreaterThan(0);
      expect(q.answer).toBeLessThan(q.options.length);
    }
    expect(all.filter((q) => q.src === 'LMS')).toHaveLength(25 + 104 + 75 + 99 + 76);
  });

  it('câu giữ thứ tự đáp án thì không bị xáo', () => {
    const p = new QuestionBankProvider(V, seeded(3), 'bank-vimo');
    const fixed = all.filter((q) => q.fixedOrder);
    expect(fixed.length).toBeGreaterThan(80);
    const vById = new Map(all.map((q) => [q.id, q]));
    let checked = 0;
    for (let i = 0; i < all.length; i++) {
      const q = p.draw();
      const orig = vById.get(q.sourceId!)!;
      if (orig.fixedOrder) {
        expect(q.choices).toEqual(orig.options);
        checked++;
      }
      p.check(q.id, 0);
    }
    expect(checked).toBeGreaterThan(80);
  });
});
