import { describe, expect, it } from 'vitest';
import curriculumJson from '../src/config/learning/curriculum.json';
import bank from '../src/config/learning/ttnh.json';
import { BuildingManager } from '../src/systems/BuildingManager';
import { Curriculum, type CurriculumDef } from '../src/systems/learning/Curriculum';
import { LessonService, type QuizItem } from '../src/systems/learning/LessonService';
import type { BankQuestion, QuestionBank } from '../src/systems/learning/QuestionBankProvider';
import { RewardService } from '../src/systems/learning/RewardService';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave } from '../src/systems/SaveManager';

function seeded(seed = 7): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const testQ = (i: number): BankQuestion => ({ id: `t1q${String(i).padStart(2, '0')}`, q: `Câu ${i}?`, options: ['a', 'b', 'c', 'd'], answer: 0, explain: 'vì a', level: 1, src: '' });

function setup(noBuildings = true) {
  const data = createDefaultSave(0);
  if (noBuildings) data.buildings = [];
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources);
  const rewards = new RewardService(data, resources, new PlayerManager(data));
  const cur = new Curriculum(curriculumJson as CurriculumDef, bank as QuestionBank, [], [{ chapter: 1, questions: Array.from({ length: 15 }, (_, i) => testQ(i + 1)) }], () => true);
  const svc = new LessonService(data, cur, rewards, buildings, seeded());
  return { data, resources, svc };
}

/** Trả lời đúng `right` câu đầu, sai các câu còn lại. */
const answers = (items: QuizItem[], right: number) => items.map((it, i) => (i < right ? it.correctIndex : (it.correctIndex + 1) % it.choices.length));

describe('kiểm tra bài học', () => {
  it('tự đưa câu sai vào lịch ôn và bỏ khỏi danh sách sai sau khi làm đúng', () => {
    const { svc, data } = setup();
    const id = 'c1q01';
    data.learning.cards[id] = { starred: true, level: 4, due: Date.now() + 86400000 };
    svc.recordAnswer(id, false);
    expect(data.learning.cards[id]).toMatchObject({ starred: true, level: 0, correct: false });
    expect(data.learning.cards[id].due).toBeLessThanOrEqual(Date.now());
    svc.recordAnswer(id, true);
    expect(data.learning.cards[id].correct).toBe(true);
    expect(data.learning.qbox[id]).toBe(1);
  });

  it('lessonQuiz tối đa 5 câu, đáp án đã xáo vẫn chấm đúng', () => {
    const { svc } = setup();
    const items = svc.lessonQuiz('1.4'); // mục 1.4 có 9 câu
    expect(items.length).toBe(5);
    for (const it of items) expect(it.choices[it.correctIndex]).toBe((bank as QuestionBank).chapters[0].questions.find((q) => q.id === it.sourceId)!.options[(bank as QuestionBank).chapters[0].questions.find((q) => q.id === it.sourceId)!.answer]);
  });

  it('lessonQuiz ưu tiên câu chưa gặp', () => {
    const { svc, data } = setup();
    const pool = ['c1q34', 'c1q35', 'c1q36', 'c1q37'];
    for (const id of pool) data.learning.qbox[id] = 3;
    const ids = svc.lessonQuiz('1.4').map((q) => q.sourceId);
    // 9 câu, 4 câu đã gặp: 5 câu chưa gặp đủ lấp 5 chỗ
    expect(ids.filter((id) => pool.includes(id))).toEqual([]);
  });

  it('qua bài 3/4: nhận 40 lần thưởng gốc, lưu điểm, mở bài sau', () => {
    const { svc, data, resources } = setup();
    const items = svc.lessonQuiz('1.1'); // 4 câu
    expect(items.length).toBe(4);
    const gold = resources.get('gold');
    const r = svc.finishLesson('1.1', answers(items, 3), items);
    expect(r).toMatchObject({ score: 3, total: 4, passed: true, firstPass: true });
    expect(resources.get('gold') - gold).toBe(4000);
    expect(r.reward?.resources).toEqual({ gold: 4000, wood: 2000, stone: 1200, knowledge: 80 });
    expect(data.learning.lessons['1.1'].score).toBe(0.75);
    expect(svc.curriculum.stateOf('1.2', data.learning)).toBe('open');
  });

  it('2/4 không qua, không thưởng, bài vẫn mở', () => {
    const { svc, data, resources } = setup();
    const items = svc.lessonQuiz('1.1');
    const gold = resources.get('gold');
    const r = svc.finishLesson('1.1', answers(items, 2), items);
    expect(r.passed).toBe(false);
    expect(r.reward).toBeUndefined();
    expect(resources.get('gold')).toBe(gold);
    expect(svc.curriculum.stateOf('1.1', data.learning)).toBe('open');
  });

  it('qua lần hai không thưởng thêm, kể cả khi rewardLog đã bị cắt', () => {
    const { svc, data, resources } = setup();
    let items = svc.lessonQuiz('1.1');
    svc.finishLesson('1.1', answers(items, 3), items);
    data.rewardLog = [];
    const gold = resources.get('gold');
    items = svc.lessonQuiz('1.1');
    const r = svc.finishLesson('1.1', answers(items, 4), items);
    expect(r).toMatchObject({ passed: true, firstPass: false });
    expect(r.reward).toBeUndefined();
    expect(resources.get('gold')).toBe(gold);
    expect(data.learning.lessons['1.1'].score).toBe(1);
  });

  it('ngưỡng qua: 2/3 qua, 3/5 trượt, 4/5 qua', () => {
    expect(LessonService.passMark(3)).toBe(2);
    expect(LessonService.passMark(5)).toBe(4);
    expect(LessonService.passMark(4)).toBe(3);
  });

  it('kiểm tra chương: 9/15 trượt lưu điểm cao nhất, 10/15 qua nhận 80 lần thưởng một lần', () => {
    const { svc, data, resources } = setup();
    let items = svc.chapterQuiz(1);
    expect(items.length).toBe(15);
    expect(svc.finishChapter(1, answers(items, 9), items).passed).toBe(false);
    expect(data.learning.tests['1']).toEqual({ best: 9 });
    const gold = resources.get('gold');
    items = svc.chapterQuiz(1);
    const r = svc.finishChapter(1, answers(items, 10), items);
    expect(r).toMatchObject({ passed: true, firstPass: true });
    expect(resources.get('gold') - gold).toBe(8000);
    expect(data.learning.tests['1'].best).toBe(10);
    expect(data.learning.tests['1'].passedAt).toBeTypeOf('number');
    items = svc.chapterQuiz(1);
    expect(svc.finishChapter(1, answers(items, 15), items).reward).toBeUndefined();
  });

  it('hộp thuộc: đúng lên tới 4, sai về 0; finishLesson cập nhật từng câu', () => {
    const { svc, data } = setup();
    for (let i = 0; i < 6; i++) svc.recordAnswer('c1q01', true);
    expect(data.learning.qbox.c1q01).toBe(4);
    svc.recordAnswer('c1q01', false);
    expect(data.learning.qbox.c1q01).toBe(0);
    const items = svc.lessonQuiz('1.2');
    svc.finishLesson('1.2', answers(items, items.length - 1), items);
    expect(data.learning.qbox[items[0].sourceId]).toBe(1);
    expect(data.learning.qbox[items[items.length - 1].sourceId]).toBe(0);
  });

  it('thưởng có cộng Học viện', () => {
    const { svc } = setup(false);
    expect(svc.rewardPreview('lesson').resources.wood).toBeGreaterThanOrEqual(2000);
  });
});
