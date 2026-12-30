import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '../src/config/learning/subjects';
import { lessonRef } from '../src/config/learning/lessonRefs';
import chapter4 from '../data-src/vimo/lms_c4.json';
import chapter5 from '../data-src/vimo/lms_c5.json';
import overrides from '../data-src/vimo/lms_overrides.json';
import calcJson from '../src/config/learning/vimoCalc.json';
import type { SaveData } from '../src/core/types';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, sanitizeLearning } from '../src/systems/SaveManager';
import { DRILL_REWARD_BASE, DRILL_REWARD_PER_QUESTION, DrillService, type DrillItem } from '../src/systems/learning/DrillService';
import { BASE_REWARD } from '../src/systems/learning/LearningService';
import { RewardService } from '../src/systems/learning/RewardService';

function setup(data: SaveData = createDefaultSave(0)) {
  const rewards = new RewardService(data, new ResourceManager(data), new PlayerManager(data));
  const drills = new DrillService(
    data,
    SUBJECTS,
    rewards,
    (id, mult) => ({ id, source: 'lesson', resources: { gold: BASE_REWARD.gold * mult, wood: 0, stone: 0, knowledge: 0 }, xp: 0 }),
    (id, ok) => {
      data.learning.qbox[id] = ok ? 1 : 0;
    },
  );
  return { data, drills };
}
const bad = (it: DrillItem) => (it.correctIndex + 1) % it.choices.length;

describe('đề làm hết theo chương', () => {
  it('Đề LMS Vĩ mô có đủ câu của 5 chương đầu, môn khác không có đề', () => {
    const { drills } = setup();
    expect(drills.chapters('lms', 'vimo').map((c) => [c.id, c.questions.length])).toEqual([[1, 25], [2, 104], [3, 75], [4, 99], [5, 76]]);
    expect(drills.remaining('lms', 'vimo', 2)).toHaveLength(104);
    expect(drills.chapters('lms', 'triet')).toEqual([]);
    expect(drills.chapters('calc', 'triet')).toEqual([]);
  });

  it.each([4, 5])('chương %i giữ đúng đáp án LMS khi xáo, có lời giải và đường về bài học', (chapter) => {
    const { drills } = setup();
    const items = drills.remaining('lms', 'vimo', chapter);
    const original = chapter === 4 ? chapter4 : chapter5;
    expect(items).toHaveLength(original.length);
    const edits: Record<string, { q?: string; options?: string[] }> = overrides;
    items.forEach((item, i) => {
      const id = `vm${chapter}lms${i + 1}`;
      const source = original[i];
      const choices = edits[id]?.options ?? source.o;
      expect(item.sourceId).toBe(id);
      expect(item.prompt).toBe(edits[id]?.q ?? source.q);
      expect(new Set(item.choices).size).toBe(4);
      expect(new Set(item.choices)).toEqual(new Set(choices));
      expect(item.choices[item.correctIndex]).toBe(choices[source.a]);
      expect(item.explanation).toBeTruthy();
      expect(lessonRef(id)?.lessonId).toMatch(/^vm/);
    });
  });

  it('còn câu sai thì chưa thưởng; làm lại đúng hết mới thưởng, và chỉ một lần', () => {
    const { drills, data } = setup();
    const gold = data.resources.gold;
    drills.remaining('lms', 'vimo', 1).forEach((it, i) => {
      expect(drills.answer('lms', 'vimo', 1, it, i < 3 ? bad(it) : it.correctIndex).reward).toBeUndefined();
    });
    expect(drills.status('lms', 'vimo', 1)).toMatchObject({ total: 25, right: 22, wrong: 3, left: 0, perfect: false, claimed: false });

    const redo = drills.wrongItems('lms', 'vimo', 1);
    expect(redo).toHaveLength(3);
    // sai lần nữa thì vẫn nằm trong danh sách, không bị nhân đôi
    drills.answer('lms', 'vimo', 1, redo[0], bad(redo[0]));
    expect(drills.status('lms', 'vimo', 1).wrong).toBe(3);
    const outs = drills.wrongItems('lms', 'vimo', 1).map((it) => drills.answer('lms', 'vimo', 1, it, it.correctIndex));
    expect(outs.map((o) => !!o.reward)).toEqual([false, false, true]);
    const prize = BASE_REWARD.gold * (DRILL_REWARD_BASE.lms + DRILL_REWARD_PER_QUESTION * 25);
    expect(data.resources.gold).toBe(gold + prize);
    expect(drills.status('lms', 'vimo', 1)).toMatchObject({ right: 25, perfect: true, claimed: true });

    drills.reset('lms', 'vimo', 1);
    expect(drills.status('lms', 'vimo', 1).left).toBe(25);
    for (const it of drills.remaining('lms', 'vimo', 1)) expect(drills.answer('lms', 'vimo', 1, it, it.correctIndex).reward).toBeUndefined();
    expect(data.resources.gold).toBe(gold + prize);
  });

  it('tiến độ giữ nguyên qua bản lưu, dữ liệu hỏng bị bỏ', () => {
    const { drills, data } = setup();
    const [a, b] = drills.remaining('lms', 'vimo', 3);
    drills.answer('lms', 'vimo', 3, a, a.correctIndex);
    drills.answer('lms', 'vimo', 3, b, bad(b));
    data.learning = sanitizeLearning(JSON.parse(JSON.stringify(data.learning)));
    expect(setup(data).drills.status('lms', 'vimo', 3)).toMatchObject({ right: 1, wrong: 1, left: 73 });
    expect(sanitizeLearning({ drills: { x: 5, y: { right: ['q', 'q', 'w', 1], wrong: ['w'] } } }).drills).toEqual({ y: { right: ['q'], wrong: ['w'] } });
    expect(sanitizeLearning({}).drills).toEqual({});
  });

  it('Đề LMS và Tính toán giữ tiến độ và thưởng riêng', () => {
    const { drills } = setup();
    for (const it of drills.remaining('calc', 'vimo', 1)) drills.answer('calc', 'vimo', 1, it, it.correctIndex);
    expect(drills.status('calc', 'vimo', 1).claimed).toBe(true);
    expect(drills.status('lms', 'vimo', 1)).toMatchObject({ left: 25, claimed: false });
  });
});

/** Số trong đáp án: "giảm" là số âm, "1 USD = x đồng" lấy x, phân số thì chia ra. */
function valueOf(text: string): number {
  const body = text.includes('=') ? text.split('=')[1] : text;
  const m = /(−?)(\d[\d.]*(?:,\d+)?)(?:\/(\d+))?/.exec(body)!;
  const n = Number(m[2].replace(/\./g, '').replace(',', '.')) / Number(m[3] ?? 1);
  return m[1] || /giảm/.test(text) ? -n : n;
}

/** Lời giải tính lại từ số trong đề, không lấy từ tệp dữ liệu. */
const nominal24 = 120 * 25 + 60 * 110;
const real24 = 120 * 20 + 60 * 100;
const real23 = 100 * 20 + 50 * 100;
const SOLVED: Record<string, number> = {
  vmc1q1: 8 / 2,
  vmc1q2: 20 + 2 + 60,
  vmc1q3: (2400 - 2100) / (600 - 500),
  vmc1q4: 300 / 900,
  vmc1q5: (60 - 20) / (30 - 10),
  vmc1q6: 300 - 10,
  vmc1q7: (46 / 40 - 1) * 100,
  vmc2q1: nominal24,
  vmc2q2: real24,
  vmc2q3: (nominal24 / real24) * 100,
  vmc2q4: (real24 / real23 - 1) * 100,
  vmc2q5: ((4 * 12 + 2 * 18) / (4 * 10 + 2 * 15)) * 100,
  vmc2q6: (11 / 1.15 / 10 - 1) * 100,
  vmc2q7: 20 + (35 - 20) + (60 - 35),
  vmc3q1: 500 * 1.04 ** 2,
  vmc3q2: 70 / 10,
  vmc4q1: (1 / 8) * 100,
  vmc4q2: 800 - 0.1 * 5000,
  vmc4q3: 50 / 0.2,
  vmc4q4: 300 + 1200,
  vmc4q5: 1000 * 0.9 ** 2,
  vmc5q1: 5000 + 20 * (105 - 100),
  vmc5q2: 110 + (7800 - 8000) / 50,
  vmc5q3: 120 - (3150 - 3000) / 10,
  vmc5q4: 6000 + 30 * (112 - 112),
  vmc5q5: 3000 + 700 + 900 + 400 - 500,
  vmc5q6: 60 + 40 + 20,
  vmc5q7: (3880 / 4000 - 1) * 100,
  vmc5q8: (80 / 120) * 100,
  vmc5q9: 10 / 0.95,
  vmc6q1: 1 - 1 / 2.5,
  vmc6q2: 300 * (1 - 0.75),
  vmc6q3: 160 / 200,
  vmc6q4: 40 / (1 - 0.8) - 60,
  vmc6q5: -30 / (1 - 0.5),
  vmc6q6: 100 * 0.75,
  vmc6q7: (100 * 0.75) / (1 - 0.75),
  vmc6q8: 100 * (1 + 0.6 + 0.6 ** 2),
  vmc7q1: 50 * (1 - 0.04),
  vmc7q2: 75 * 0.68 - 48,
  vmc7q3: (500 * 6) / 1500,
  vmc7q4: 5 - 0.5 * (6 - 4),
  vmc7q5: 8 - (7 - 5) / 0.5,
  vmc7q6: 3 + (9 - 4),
  vmc7q7: (10 - 4) * 5,
  vmc7q8: 8 * (1 - 0.25) - 4,
  vmc8q1: 90 - 130,
  vmc8q2: 2000 - 1300 - 400 - 250,
  vmc8q3: (0.9 * 1000) / 1200,
  vmc8q4: 3_900_000 / 26_000,
  vmc8q5: (2_500_000 * 1.08) / 100,
  vmc8q6: 400 - 60,
  vmc8q7: 350 + 70,
};

describe('bài Tính toán Vĩ mô', () => {
  it('đủ 8 chương, có công thức, ít nhất 9 câu mỗi chương, không mất câu nào lấy từ ngân hàng', () => {
    const chapters = setup().drills.chapters('calc', 'vimo');
    expect(chapters.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const def of calcJson.chapters) {
      const c = chapters.find((x) => x.id === def.id)!;
      expect(c.questions).toHaveLength(def.pick.length + def.questions.length);
      expect(c.questions.length).toBeGreaterThanOrEqual(9);
      expect(new Set(c.questions.map((q) => q.id)).size).toBe(c.questions.length);
      expect(c.formulas!.length).toBeGreaterThan(3);
      for (const q of c.questions) {
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options[q.answer]).toBeTruthy();
        expect(q.explain).toBeTruthy();
      }
    }
  });

  it('đáp án của mọi câu soạn thêm khớp với phép tính làm lại', () => {
    const own = calcJson.chapters.flatMap((c) => c.questions);
    expect(own.map((q) => q.id).sort()).toEqual(Object.keys(SOLVED).sort());
    for (const q of own) {
      const want = SOLVED[q.id];
      const hit = q.options.map((o) => Math.abs(valueOf(o) - want) <= Math.abs(want) * 0.012 + 1e-9 && Math.abs(valueOf(o) - want) < 0.06);
      expect([q.id, hit.indexOf(true), hit.filter(Boolean).length]).toEqual([q.id, q.answer, 1]);
    }
  });
});
