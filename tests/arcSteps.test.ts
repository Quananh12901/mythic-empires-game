import { describe, expect, it } from 'vitest';
import { arcSteps, arcSweep } from '../src/systems/arcSteps';

const TAU = Math.PI / 2;

describe('arcSweep', () => {
  it('giữ đúng quy ước của canvas arc()', () => {
    expect(arcSweep(0, Math.PI * 2, false)).toBeCloseTo(Math.PI * 2);
    expect(arcSweep(-TAU, 0, false)).toBeCloseTo(TAU);
    expect(arcSweep(0, -TAU, false)).toBeCloseTo(Math.PI * 1.5);
    expect(arcSweep(0, -TAU, true)).toBeCloseTo(-TAU);
    expect(arcSweep(TAU, 0, true)).toBeCloseTo(-TAU);
    expect(arcSweep(0, TAU, true)).toBeCloseTo(-Math.PI * 1.5);
    expect(arcSweep(0, 9, false)).toBeCloseTo(Math.PI * 2);
    expect(arcSweep(0, -9, true)).toBeCloseTo(-Math.PI * 2);
  });
});

describe('arcSteps', () => {
  it('góc bo nhỏ chỉ cần vài đoạn, vòng lớn vẫn mịn', () => {
    expect(arcSteps(2, TAU)).toBeLessThanOrEqual(3);
    expect(arcSteps(1, TAU)).toBe(2);
    expect(arcSteps(15, Math.PI * 2)).toBeGreaterThan(20);
    expect(arcSteps(400, Math.PI * 2)).toBe(100);
  });

  it('đường gấp khúc lệch khỏi cung không quá một phần tám đơn vị', () => {
    for (const r of [2, 5, 12, 30, 80]) {
      const half = Math.PI / arcSteps(r, Math.PI * 2);
      expect(r * (1 - Math.cos(half))).toBeLessThan(0.125);
    }
  });

  it('bán kính bằng 0 vẫn ra số đoạn hợp lệ', () => {
    expect(arcSteps(0, Math.PI * 2)).toBe(2);
  });
});
