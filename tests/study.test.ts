import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '../src/config/learning/subjects';
import { lessonRef } from '../src/config/learning/lessonRefs';
import { SCENARIOS } from '../src/content/learning/scenarios';
import { Curriculum, pruneLearning } from '../src/systems/learning/Curriculum';
import { createDefaultSave, sanitizeLearning } from '../src/systems/SaveManager';
import { DrillService } from '../src/systems/learning/DrillService';
import { RewardService } from '../src/systems/learning/RewardService';
import { ResourceManager } from '../src/systems/ResourceManager';
import { PlayerManager } from '../src/systems/PlayerManager';
import { readFileSync } from 'node:fs';

const pct = (x: number) => (x * 100).toFixed(2).replace('.', ',') + '%';
const fmt = (n: number, unit: string) => n.toLocaleString('vi-VN') + ' ' + unit;
const answers = {
  ttnh: [
    [fmt(1800 + 240 - 650, 'triệu đồng'), fmt(12 * 11 / 2, 'tỷ lệ'), ...[120 + 45, 90 + 210, 80 + 240 + 350 + 30, 850 - 120].map(x => fmt(x, 'tỷ đồng'))],
    [pct(15 / 985 * 360 / 90), pct(70 / 9900 * 365 / 60), fmt(2e6 * .07, 'đồng'), pct(80 / 950), fmt(45000 / 3600, 'lần'), pct(1500 / 40000), fmt(125 * 25200, 'đồng')],
    [fmt(180 * .05, 'tỷ đồng'), fmt(160 * .09 - 200 * .04, 'tỷ đồng'), fmt(250 * .12, 'triệu đồng'), fmt(200 * .9 ** 2, 'triệu đồng')],
    [fmt(1 / .08, 'đồng'), fmt(36 / .12, 'tỷ đồng'), fmt(20 / .1 - 20 / .2, 'tỷ đồng'), fmt(1.25 / .4, 'lần'), fmt(2 / .4, 'lần'), fmt(6000 * 5000 / 6e6, 'vòng/năm'), fmt(96 / 4, 'tỷ đồng')],
    [fmt(12 * .35, 'triệu đồng'), (270 / 15) + '%', fmt(16 * (1 - .4 - .15 - .1), 'triệu đồng')],
    [fmt(36000 / 120, 'bản ghi/giây'), fmt(450 * 180, 'bản ghi'), fmt(25000 * 4 / 1000, 'MB')],
  ],
  lhp: [
    [fmt(1200 / 2 + 1, 'người'), fmt((923 - 23) / 2 + 1, 'phiếu'), fmt(3 + 2, 'người')],
    [fmt(500 / 2 + 1, 'phiếu'), fmt(Math.ceil(497 * 2 / 3), 'phiếu'), fmt(Math.ceil(495 / 3), 'người')],
  ],
};
describe('bài tính theo môn', () => {
  for (const subject of ['ttnh', 'lhp'] as const) {
    const def = SUBJECTS[subject];
    const chapters = def.drills!.calc!;
    it(subject + ' có đáp án đúng đơn vị, ba bước giải và liên kết đúng bài', () => {
      expect(chapters.map(c => c.questions.map(q => q.options[q.answer]))).toEqual(answers[subject]);
      for (const c of chapters) {
        expect(c.formulas?.length).toBeGreaterThan(0);
        for (const q of c.questions) {
          expect(new Set(q.options).size).toBe(4);
          expect(q.explain.split('\n')).toHaveLength(3);
          expect(lessonRef(q.id)?.lessonId).toBe(q.src);
          expect(def.examBank.flatMap(b => b.questions).some(item => item.id === q.id)).toBe(false);
        }
      }
    });
    it(subject + ' lưu câu sai, xáo đáp án, giữ mức thuộc và chỉ thưởng một lần', () => {
      const data = createDefaultSave(0);
      const cur = new Curriculum(def.lessons.curriculum, def.bank, def.lessons.extra, def.lessons.tests, () => true, chapters);
      const d = new DrillService(data, SUBJECTS, new RewardService(data, new ResourceManager(data), new PlayerManager(data)),
        id => ({ id, source: 'lesson', resources: { gold: 100 }, xp: 0 }), (id, ok) => { data.learning.qbox[id] = ok ? 1 : 0; }, () => 0);
      for (const c of chapters) {
        const args = ['calc', subject, c.id] as const;
        const items = d.remaining(...args);
        items.forEach((item, i) => {
          expect(item.choices[item.correctIndex]).toBe(c.questions[i].options[c.questions[i].answer]);
          expect(d.answer(...args, item, (item.correctIndex + Number(i === 0)) % 4).reward).toBeUndefined();
        });
        data.learning = sanitizeLearning(data.learning);
        pruneLearning(data.learning, [cur]);
        expect(data.learning.qbox[items[1].sourceId]).toBe(1);
        const wrong = d.wrongItems(...args);
        expect(wrong).toHaveLength(1);
        expect(d.answer(...args, wrong[0], wrong[0].correctIndex).reward?.id).toBe(`drill:calc:${subject}:ch${c.id}`);
        d.reset(...args);
        for (const item of d.remaining(...args)) expect(d.answer(...args, item, item.correctIndex).reward).toBeUndefined();
      }
    });
  }
  it('tình huống có hai diễn biến khác nhau và gắn đúng mục', () => {
    for (const [id, scene] of Object.entries(SCENARIOS)) {
      const lesson = SUBJECTS.triet.lessons.curriculum.chapters.flatMap(c => c.lessons).find(l => l.id === id)!;
      expect(readFileSync('src/content/learning/' + lesson.file, 'utf8').match(/^## /gm)!.length).toBeGreaterThanOrEqual(scene.at);
      expect(scene.choices[0].state).not.toEqual(scene.choices[1].state);
    }
  });
});
