import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadFigures } from '../src/config/learning/figureFiles';
import { equilibrium, recovery } from '../src/systems/learning/adAs';

describe('mô phỏng AD–AS', () => {
  it.each([
    ['vm5.1', 'Mô hình tổng cầu và tổng cung'],
    ['vm5.4', 'Cú sốc tổng cầu'],
  ])('đặt đúng mục trong %s và làm đồ thị đầu tiên', async (id, title) => {
    const figures = await loadFigures('vimo', id);
    const first = figures.find(f => f.t === 'adas' || f.t === 'chart' || f.t === 'model')!;
    expect(first.t).toBe('adas');
    const md = readFileSync(`src/content/learning/vimo/ch5/${id}.md`, 'utf8');
    expect(md.match(/^## .+$/gm)?.[first.at - 1]).toBe('## ' + title);
  });

  it.each([
    [0, 0, 100, 100], [20, 0, 110, 110], [0, -20, 90, 110],
    [-20, 0, 90, 90], [0, 20, 110, 90], [20, -20, 100, 120],
    [20, 20, 120, 100], [-24, 24, 100, 76], [24, 24, 124, 100],
  ])('AD %i và SRAS %i cho GDP %i và mức giá %i', (ad, sras, gdp, price) => {
    const point = equilibrium(ad, sras);
    expect(point).toMatchObject({ gdp, price });
    expect(point.x + point.y).toBeCloseTo(1 + ad / 100);
    expect(point.x - point.y).toBeCloseTo(sras / 100);
  });

  // Bảng "Tóm tắt các trường hợp" của bài 5.4.
  it.each([
    ['AD giảm, tự điều chỉnh', 'wait', [-20, 0], 80],
    ['AD tăng, tự điều chỉnh', 'wait', [20, 0], 120],
    ['SRAS dịch trái, tự điều chỉnh', 'wait', [0, -20], 100],
    ['SRAS dịch trái, chính sách thích ứng', 'policy', [0, -20], 120],
    ['AD giảm, chính sách đẩy AD trở lại', 'policy', [-20, 0], 100],
    ['hai đường cùng dịch, tự điều chỉnh', 'wait', [-12, -8], 88],
  ] as const)('%s: GDP về 100, mức giá đúng bài học', (_, step, shock, price) => {
    expect(equilibrium(...recovery[step](shock))).toMatchObject({ gdp: 100, price });
  });

  it('chỉ bài 5.4 có bước sau cú sốc', async () => {
    const full = async (id: string) => (await loadFigures('vimo', id)).some(f => f.t === 'adas' && f.full);
    expect(await full('vm5.1')).toBe(false);
    expect(await full('vm5.4')).toBe(true);
  });
});
