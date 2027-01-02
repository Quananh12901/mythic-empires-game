import { describe, expect, it } from 'vitest';
import { SKILL_TUNING } from '../src/config/heroes';
import { rampageBeats, sampleRampage } from '../src/heroes/dragonMoves';
import { fightFrames, selectCombatFrame } from '../src/heroes/kaelArt';
import { actionPose } from '../src/heroes/actions';

const OLD = /_(jabL|crossR|charge|finisher)$/;

describe('Khung hình Kael rồng', () => {
  it('không tải và không hiện khung đấm nét vẽ cũ', () => {
    const loaded = fightFrames('dragon');
    expect(loaded.some((f) => OLD.test(f))).toBe(false);
    for (const kind of ['basic', 'upper', 'rampage', 'chase', 'avatar'] as const)
      for (let t = 0; t < 2600; t += 20)
        for (const hand of ['L', 'R'] as const) {
          const f = selectCombatFrame('dragon', actionPose(kind, t, hand), t);
          expect(loaded, `${kind} ${t}`).toContain(f);
        }
  });
});

describe('Cuồng Long Loạn Vũ', () => {
  it('chín cú dồn dập, khựng lại lâu hơn hẳn một nhịp, rồi cú cuối nặng nhất', () => {
    const c = SKILL_TUNING.cuonglong, beats = rampageBeats(), last = beats[beats.length - 1], prev = beats[beats.length - 2];
    expect(beats).toHaveLength(c.hits);
    expect(last.at - prev.at).toBeGreaterThan(c.gap * 2);
    expect(last.mult).toBeGreaterThan(prev.mult * 3);
    expect(last.at).toBeLessThan(c.duration);
    expect(sampleRampage(last.at - 150).phase).toBe('charge');
    expect(sampleRampage(last.at + 10).phase).toBe('finisher');
  });
});
