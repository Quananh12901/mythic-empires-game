import { describe, expect, it } from 'vitest';
import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS, sampleMahoragaFlurry } from '../src/battle/mahoragaFlurry';
import { MEGUMI_TUNING } from '../src/config/megumi';

describe('Đòn 3 của Mahoraga: đấm liên hoàn hai tay', () => {
  it('hai tay thay nhau từng cú, nhịp không chậm lại', () => {
    for (let i = 1; i < MAHORAGA_FLURRY.length; i++) {
      const [p, h] = [MAHORAGA_FLURRY[i - 1], MAHORAGA_FLURRY[i]];
      expect(h.hand).not.toBe(p.hand);
      expect(h.start).toBe(p.end);
      expect(h.end - h.start).toBeLessThanOrEqual(p.end - p.start);
    }
  });

  it('lúc trúng đòn hiện đúng khung chạm của tay đang đấm, không dùng khung nhiều nắm đấm (8..10)', () => {
    for (const h of MAHORAGA_FLURRY) expect(sampleMahoragaFlurry(h.at)).toEqual({ frame: h.hand === 'R' ? 2 : 6, ext: 1 });
    for (let ms = 0; ms <= MAHORAGA_FLURRY_MS; ms += 5) expect([8, 9, 10]).not.toContain(sampleMahoragaFlurry(ms).frame);
  });

  it('tổng sát thương đòn 3 là 1.8 lần công', () => {
    expect(MAHORAGA_FLURRY.length * MEGUMI_TUNING.mahoragaCombo.flurryMult).toBeCloseTo(1.8);
  });
});
