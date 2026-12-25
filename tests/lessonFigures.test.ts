import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadFigures } from '../src/config/learning/figureFiles';
import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import type { Figure } from '../src/content/learning/figures/types';
import { crossing } from '../src/systems/learning/curves';
import { buildChain, chainValidity, depositRounds, moneyMultiplier, waterPhase } from '../src/systems/learning/modelMath';
import { PICTURES } from '../src/ui/panels/learning/figures/pictures';

const cellsOf = (f: Figure): string[] => {
  if (f.t === 'sides') return [...f.left.cells, ...f.right.cells];
  if (f.t === 'hub') return [f.center, ...f.cells];
  return 'cells' in f ? f.cells : [];
};

describe('hình minh họa bài học', () => {
  it('bài nào cũng có hình, đặt đúng mục, dùng tranh có thật', async () => {
    const problems: string[] = [];
    for (const s of SUBJECT_IDS) {
      for (const l of SUBJECTS[s].lessons.curriculum.chapters.flatMap((c) => c.lessons)) {
        const figs = await loadFigures(s, l.id);
        if (!figs.length) problems.push(`${l.id}: chưa có hình`);
        const heads = readFileSync(`src/content/learning/${l.file}`, 'utf8').match(/^## /gm)?.length ?? 0;
        for (const f of figs) {
          if (f.at < 1 || f.at > heads) problems.push(`${l.id}: "${f.title}" ở mục ${f.at}, bài có ${heads} mục`);
          for (const c of cellsOf(f)) {
            const [pic, label] = c.split('|');
            if (!label) problems.push(`${l.id}: ô thiếu nhãn "${c}"`);
            if (pic && !(pic in PICTURES)) problems.push(`${l.id}: không có tranh "${pic}"`);
          }
          if (f.t === 'chart') {
            const of = (k: string) => f.curves.find((c) => c.k === k)!;
            for (const m of f.moves) if (!of(m.k)) problems.push(`${l.id}: thanh trượt cho đường lạ ${m.k}`);
            // Kéo hết cỡ mọi thanh thì điểm cân bằng vẫn nằm trong khung.
            for (const v of [-0.25, 0, 0.25]) {
              for (const m of f.moves) {
                const p = crossing(of(f.eq[0]), of(f.eq[1]), { [m.k]: v });
                if (Math.min(p.x, p.y) < 0 || Math.max(p.x, p.y) > 1) problems.push(`${l.id}: cân bằng ra ngoài khung`);
              }
            }
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('cầu tăng thì giá và lượng cùng tăng, cung tăng thì giá giảm', () => {
    const D = { k: 'D', d: 'down' } as const;
    const S = { k: 'S', d: 'up' } as const;
    expect(crossing(D, S, {})).toEqual({ x: 0.5, y: 0.5 });
    const more = crossing(D, S, { D: 0.2 });
    expect(more.x).toBeCloseTo(0.6);
    expect(more.y).toBeCloseTo(0.6);
    expect(crossing(D, S, { S: 0.2 }).y).toBeCloseTo(0.4);
    expect(() => crossing(D, { k: 'D2', d: 'down' }, {})).toThrow();
  });
});

describe('số của mô hình tương tác', () => {
  it('tạo tiền: cộng các vòng thì tiến tới số nhân 1/rr', () => {
    expect(depositRounds(100, 0.1, 3).map((x) => +x.toFixed(2))).toEqual([100, 90, 81]);
    expect(depositRounds(100, 0.1, 400).reduce((a, b) => a + b, 0)).toBeCloseTo(100 * moneyMultiplier(0.1));
  });

  it('nước đổi chất ở hai điểm nút', () => {
    expect([-1, 0, 99, 100].map(waterPhase)).toEqual(['ice', 'water', 'water', 'steam']);
  });

  it('sửa một khối thì khối đó và mọi khối sau hỏng, trả lại thì chuỗi lành', () => {
    const data = ['a', 'b', 'c', 'd'];
    const chain = buildChain(data);
    expect(chainValidity(chain, data).every((x) => x.ok)).toBe(true);
    expect(chainValidity(chain, ['a', 'B', 'c', 'd']).map((x) => x.ok)).toEqual([true, false, false, false]);
  });
});
