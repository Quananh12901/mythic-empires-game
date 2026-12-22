import { describe, expect, it } from 'vitest';
import { getDef } from '../src/config/buildings';
import { DEV_SAVE_KEY, GUEST_SAVE_KEY, SAVE_KEY } from '../src/config/constants';
import { inBounds } from '../src/systems/iso';
import { createDefaultSave, SaveManager, accountSaveKey, applyCiv } from '../src/systems/SaveManager';
import { ReviewRound, ROUND_SIZE } from '../src/systems/learning/ReviewRound';
import type { LearningQuestion } from '../src/systems/learning/types';

describe('Vương quốc mới', () => {
  it('các công trình ban đầu nằm trong lưới và không chồng lên nhau', () => {
    const occupied = new Set<string>();
    for (const b of createDefaultSave().buildings) {
      const size = getDef(b.type).size;
      expect(inBounds(b.x, b.y, size)).toBe(true);
      for (let i = b.x; i < b.x+size; i++) for (let j = b.y; j < b.y+size; j++) {
        expect(occupied.has(`${i},${j}`)).toBe(false);
        occupied.add(`${i},${j}`);
      }
    }
  });

  it('lưu và mở lại phe của khách, không chạm tới tài khoản, bản lưu cũ hay dữ liệu thử nghiệm', () => {
    const keys = [accountSaveKey('player'), SAVE_KEY, DEV_SAVE_KEY];
    const store = new Map(keys.map(key => [key, 'untouched']));
    const open = () => new SaveManager({
      getItem: k => store.get(k) ?? null,
      setItem: (k,v) => store.set(k,v),
      removeItem: k => store.delete(k),
    }, { key: GUEST_SAVE_KEY, migrateLegacy: false });
    const saves = open();
    const fresh = saves.load();
    applyCiv(fresh.data, 'nguyettoc');
    fresh.data.resources.gold = 567;
    saves.saveNow();
    const data = open().load().data;
    expect(data.civ).toBe('nguyettoc');
    expect(data.resources.gold).toBe(567);
    for (const key of keys) expect(store.get(key)).toBe('untouched');
  });
});

describe('Lượt ôn tập', () => {
  it('chốt sau 5 câu và chỉ cộng các phần thưởng đã nhận', () => {
    const round = new ReviewRound();
    const q: LearningQuestion = { id:'a', prompt:'1+1', subject:'Toán', choices:['3','2'], difficulty:1 };
    const result = { correct: true, correctIndex: 1 };
    const reward = { id:'r1', source:'test', resources:{gold:123,knowledge:2}, xp:10, heroXp:12 };
    round.record(q, { result, reward, leveledUp:false });
    round.record(q, { result, leveledUp:false });
    expect(round.complete).toBe(false);
    for (let i=2; i<ROUND_SIZE; i++) round.record(q, { result:{ ...result, correct:false }, leveledUp:false });
    expect(round.complete).toBe(true);
    round.record(q, { result, reward, leveledUp:false });
    expect(round.answers).toHaveLength(5);
    expect(round.answers[2].answer).toBe('2');
    expect(round.correct).toBe(2);
    expect(round.resources).toEqual({ gold:123, knowledge:2, wood:0, stone:0 });
    expect([round.xp, round.heroXp]).toEqual([10,12]);
  });
});
