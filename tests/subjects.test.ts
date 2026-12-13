import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '../src/config/learning/subjects';
import { createDefaultSave } from '../src/systems/SaveManager';
import { LearningService } from '../src/systems/learning/LearningService';
import { QuestionBankProvider } from '../src/systems/learning/QuestionBankProvider';
import type { BuildingManager } from '../src/systems/BuildingManager';
import type { RewardService } from '../src/systems/learning/RewardService';

const rewards = { grant: () => ({ granted: true, leveledUp: false }) } as unknown as RewardService;
const buildings = { bonusTotal: () => 0, highestLevel: () => 0 } as unknown as BuildingManager;

function service() {
  const data = createDefaultSave(0);
  const ttnh = new QuestionBankProvider(SUBJECTS.ttnh.bank, Math.random, 'bank-ttnh');
  const vimo = new QuestionBankProvider(SUBJECTS.vimo.bank, Math.random, 'bank-vimo');
  return { data, s: new LearningService(data, { ttnh, vimo }, rewards, buildings) };
}

describe('môn học', () => {
  it('đề thi chỉ gồm câu 4 đáp án; Vĩ mô 8 chương, TTNH 6 chương', () => {
    expect(SUBJECTS.vimo.examBank).toHaveLength(8);
    expect(SUBJECTS.ttnh.examBank).toHaveLength(6);
    for (const s of Object.values(SUBJECTS)) for (const c of s.examBank) for (const q of c.questions) expect(q.options.length).toBeGreaterThanOrEqual(4);
    expect(SUBJECTS.vimo.examBank.reduce((n, c) => n + c.questions.length, 0)).toBe(303);
  });

  it('đổi môn thì câu hỏi lấy từ môn mới và ghi vào bản lưu', async () => {
    const { data, s } = service();
    expect((await s.next()).sourceId!.startsWith('vm')).toBe(false);
    s.setSubject('vimo');
    expect(data.learning.subject).toBe('vimo');
    expect((await s.next()).sourceId!.startsWith('vm')).toBe(true);
  });

  it('câu ra trước khi đổi môn vẫn được chấm bằng nguồn cũ', async () => {
    const { s } = service();
    const q = await s.next();
    s.setSubject('vimo');
    await expect(s.answer(q, 0)).resolves.toBeDefined();
  });
});
