import { describe, expect, it } from 'vitest';
import { GUIDE_TABS, STARTER_STEPS, type GuideProgress } from '../src/config/guide';

const fresh: GuideProgress = { correct: 0, houses: 1, townhallLevel: 1, bestHeroLevel: 1, bestStage: 0, villages: 0, heldTiles: 0 };

describe('hướng dẫn chơi', () => {
  it('vương quốc mới chưa xong việc nào', () => {
    expect(STARTER_STEPS.filter((s) => s.done(fresh))).toEqual([]);
  });

  it('mỗi việc xong theo đúng tiến độ của nó', () => {
    const only: Record<string, Partial<GuideProgress>> = {
      learn: { correct: 1 },
      house: { houses: 2 },
      townhall: { townhallLevel: 2 },
      hero: { bestHeroLevel: 2 },
      stage: { bestStage: 1 },
      'raid-1': { villages: 1 },
      tile: { heldTiles: 1 },
    };
    for (const [id, p] of Object.entries(only)) {
      expect(STARTER_STEPS.filter((s) => s.done({ ...fresh, ...p })).map((s) => s.id)).toEqual([id]);
    }
    expect(Object.keys(only)).toHaveLength(STARTER_STEPS.length);
  });

  it('số lấy từ config hiện ra đúng trong lời hướng dẫn', () => {
    const text = JSON.stringify(GUIDE_TABS);
    expect(text).not.toMatch(/undefined|NaN/);
    expect(text).toContain('cấp 2 và trả lời đúng 10 câu');
  });
});
