import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '../src/config/learning/subjects';
import type { SaveData } from '../src/core/types';
import { createDefaultSave } from '../src/systems/SaveManager';
import { EXAM_BONUS_MULT, ExamService, localDay, score10 } from '../src/systems/learning/ExamService';
import { BASE_REWARD } from '../src/systems/learning/LearningService';
import type { RewardService } from '../src/systems/learning/RewardService';
import type { RewardGrant } from '../src/systems/learning/types';

function seeded(seed = 11): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Kho thưởng giả: nhớ mã đã nhận như RewardService thật. */
function fakeRewards() {
  const got: RewardGrant[] = [];
  const r = {
    hasClaimed: (id: string) => got.some((g) => g.id === id),
    grant: (g: RewardGrant) => {
      if (r.hasClaimed(g.id)) return { granted: false, leveledUp: false };
      got.push(g);
      return { granted: true, leveledUp: false };
    },
  };
  return { got, rewards: r as unknown as RewardService };
}

function setup(data: SaveData = createDefaultSave(0)) {
  const { got, rewards } = fakeRewards();
  const record = (id: string, ok: boolean) => {
    const box = data.learning.qbox;
    box[id] = ok ? Math.min(4, (box[id] ?? 0) + 1) : 0;
  };
  return { data, got, exams: new ExamService(data, SUBJECTS, rewards, record, seeded()) };
}

const NOON = new Date(2026, 11, 13, 12).getTime();
const all = (picks: 'right' | 'wrong' | number, items: { correctIndex: number; choices: string[] }[]) =>
  items.map((it, i) => (picks === 'right' || (typeof picks === 'number' && i < picks) ? it.correctIndex : (it.correctIndex + 1) % it.choices.length));

describe('rút đề thi thử', () => {
  it('Vĩ mô cả môn: 40 câu, 5 câu mỗi chương, không trùng, 60 phút', () => {
    const { exams } = setup();
    const e = exams.start('vimo', 'full', NOON);
    expect(e.items).toHaveLength(40);
    expect(new Set(e.items.map((i) => i.sourceId)).size).toBe(40);
    for (let ch = 1; ch <= 8; ch++) expect(e.items.filter((i) => i.chapter === ch)).toHaveLength(5);
    expect(e.end - e.start).toBe(60 * 60_000);
    expect(e.items.every((i) => i.choices.length === 4)).toBe(true);
  });

  it('TTNH cả môn chia 7, 7, 7, 7, 6, 6', () => {
    const { exams } = setup();
    const e = exams.start('ttnh', 'full', NOON);
    expect([1, 2, 3, 4, 5, 6].map((ch) => e.items.filter((i) => i.chapter === ch).length)).toEqual([7, 7, 7, 7, 6, 6]);
  });

  it('kiểm tra chương: 10 câu của đúng chương đó, 15 phút', () => {
    const { exams } = setup();
    const e = exams.start('vimo', 4, NOON);
    expect(e.items).toHaveLength(10);
    expect(e.items.every((i) => i.chapter === 4)).toBe(true);
    expect(e.end - e.start).toBe(15 * 60_000);
  });

  it('chương ít câu hơn số cần thì lấy hết, không lặp', () => {
    const { exams } = setup();
    const small = { ...SUBJECTS.vimo, examBank: [{ ...SUBJECTS.vimo.examBank[3], questions: SUBJECTS.vimo.examBank[3].questions.slice(0, 6) }] };
    const s = new ExamService(createDefaultSave(0), { ...SUBJECTS, vimo: small }, fakeRewards().rewards, () => {}, seeded());
    const e = s.start('vimo', 4, NOON);
    expect(e.items).toHaveLength(6);
    expect(new Set(e.items.map((i) => i.sourceId)).size).toBe(6);
    expect(exams.start('vimo', 'full', NOON).items).toHaveLength(40);
  });

  it('câu chưa làm bao giờ ra trước câu đã làm', () => {
    const data = createDefaultSave(0);
    const ch2 = SUBJECTS.vimo.examBank.find((c) => c.id === 2)!.questions;
    for (const q of ch2.slice(0, 100)) data.learning.qbox[q.id] = 4;
    const { exams } = setup(data);
    const ids = exams.start('vimo', 2, NOON).items.map((i) => i.sourceId);
    expect(ids.filter((id) => data.learning.qbox[id] !== undefined)).toHaveLength(0);
  });

  it('câu giữ thứ tự đáp án thì không bị xáo', () => {
    const { exams } = setup();
    const fixed = new Map(SUBJECTS.vimo.examBank.flatMap((c) => c.questions).filter((q) => q.fixedOrder).map((q) => [q.id, q]));
    for (let k = 0; k < 5; k++) {
      for (const it of exams.start('vimo', 2, NOON).items) {
        const q = fixed.get(it.sourceId);
        if (q) expect(it.choices).toEqual(q.options);
      }
    }
  });
});

describe('chấm thi thử', () => {
  it('điểm thang 10 làm tròn 0,25; bỏ trống là sai', () => {
    expect(score10(33, 40)).toBe(8.25);
    expect(score10(7, 10)).toBe(7);
    expect(score10(1, 3)).toBe(3.25);
    const { exams } = setup();
    const e = exams.start('vimo', 'full', NOON);
    const picks: (number | null)[] = all(30, e.items);
    picks[0] = null;
    const r = exams.submit(e, picks, NOON);
    expect(r.correct).toBe(29);
    expect(r.score10).toBe(7.25);
    expect(r.byChapter.reduce((s, c) => s + c.total, 0)).toBe(40);
  });

  it('cập nhật hộp ôn tập: đúng lên một hộp, sai về hộp 0', () => {
    const { data, exams } = setup();
    const e = exams.start('vimo', 3, NOON);
    data.learning.qbox[e.items[1].sourceId] = 3;
    const picks = all('right', e.items);
    picks[1] = (e.items[1].correctIndex + 1) % 4;
    exams.submit(e, picks, NOON);
    expect(data.learning.qbox[e.items[0].sourceId]).toBe(1);
    expect(data.learning.qbox[e.items[1].sourceId]).toBe(0);
  });

  it('lần nộp đầu trong ngày có thưởng theo số câu đúng, lần hai không', () => {
    const { exams } = setup();
    expect(exams.rewardAvailable('vimo', 'full', NOON)).toBe(true);
    const e = exams.start('vimo', 'full', NOON);
    const r1 = exams.submit(e, all(20, e.items), NOON);
    expect(r1.reward?.id).toBe(`exam:vimo:full:${localDay(NOON)}`);
    expect(r1.reward?.resources.gold).toBe(BASE_REWARD.gold * 20);
    expect(exams.rewardAvailable('vimo', 'full', NOON)).toBe(false);
    const r2 = exams.submit(exams.start('vimo', 'full', NOON), all('right', e.items), NOON + 1000);
    expect(r2.reward).toBeUndefined();
    // môn khác, chương khác, ngày khác vẫn có thưởng
    expect(exams.rewardAvailable('ttnh', 'full', NOON)).toBe(true);
    expect(exams.rewardAvailable('vimo', 2, NOON)).toBe(true);
    expect(exams.rewardAvailable('vimo', 'full', NOON + 86_400_000)).toBe(true);
  });

  it('cả môn từ 8 điểm được thêm thưởng; kiểm tra chương thì không', () => {
    const { exams } = setup();
    const e = exams.start('vimo', 'full', NOON);
    const r = exams.submit(e, all(32, e.items), NOON);
    expect(r.score10).toBe(8);
    expect(r.reward?.resources.wood).toBe(BASE_REWARD.wood * (32 + EXAM_BONUS_MULT));
    const c = exams.start('vimo', 2, NOON);
    expect(exams.submit(c, all('right', c.items), NOON).reward?.resources.wood).toBe(BASE_REWARD.wood * 10);
  });

  it('ghi lịch sử, điểm cao nhất, giữ tối đa 30 lần', () => {
    const { data, exams } = setup();
    expect(exams.best('vimo', 'full')).toBeNull();
    for (let k = 0; k < 32; k++) {
      const e = exams.start('vimo', 5, NOON);
      exams.submit(e, all(k === 3 ? 'right' : 5, e.items), NOON + k);
    }
    expect(data.learning.exams).toHaveLength(30);
    expect(exams.best('vimo', 5)).toBe(10);
    expect(exams.history('ttnh')).toHaveLength(0);
  });
});
