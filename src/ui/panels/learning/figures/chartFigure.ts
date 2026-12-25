import type { Curve, Figure } from '../../../../content/learning/figures/types';
import { crossing, type Shifts } from '../../../../systems/learning/curves';
import { h } from '../../../dom';

type ChartSpec = Extract<Figure, { t: 'chart' }>;

const W = 460;
const H = 300;
const PAD = { l: 34, r: 78, t: 18, b: 34 };
const px = (x: number) => PAD.l + x * (W - PAD.l - PAD.r);
const py = (y: number) => PAD.t + (1 - y) * (H - PAD.t - PAD.b);
const COLORS = ['#ffcf5c', '#6cc6ff', '#ff8f7a'];

/** Hai đầu mút của đường khi đã dịch `s`, cắt trong khung 0..1. */
function ends(c: Curve, s: number): [number, number, number, number] {
  if (c.d === 'vert') return [0.5 + s, 0.02, 0.5 + s, 0.98];
  const lo = Math.max(0.04, 0.04 + s);
  const hi = Math.min(0.96, 0.96 + s);
  return c.d === 'down' ? [lo, 1 - lo + s, hi, 1 - hi + s] : [lo, lo - s, hi, hi - s];
}

/** Đồ thị cung cầu có thanh trượt: kéo một đường, điểm cân bằng chạy theo, lời giải đổi theo. */
export function chartFigure(f: ChartSpec): HTMLElement {
  const shifts: Shifts = {};
  const plot = h('div.fig-plot');
  const text = h('p.fig-read', { 'aria-live': 'polite' });
  const curve = (k: string) => f.curves.find((c) => c.k === k)!;
  const color = (k: string) => COLORS[f.curves.findIndex((c) => c.k === k) % COLORS.length];

  const draw = () => {
    const line = (c: Curve, s: number, ghost: boolean) => {
      const [x1, y1, x2, y2] = ends(c, s);
      return `<line x1="${px(x1)}" y1="${py(y1)}" x2="${px(x2)}" y2="${py(y2)}" stroke="${color(c.k)}" stroke-width="${ghost ? 2 : 3.5}" ${ghost ? 'stroke-dasharray="5 6" opacity="0.5"' : ''} stroke-linecap="round"/>`;
    };
    const label = (c: Curve) => {
      const [, , x2, y2] = ends(c, shifts[c.k] ?? 0);
      return c.d === 'vert'
        ? `<text x="${px(x2) + 6}" y="${py(0.95)}" fill="${color(c.k)}">${c.k}</text>`
        : `<text x="${px(x2) + 6}" y="${py(y2) + 4}" fill="${color(c.k)}">${c.k}</text>`;
    };
    const dot = (p: { x: number; y: number }, ghost: boolean) =>
      `<path d="M${px(0)} ${py(p.y)}H${px(p.x)}V${py(0)}" fill="none" stroke="#fff6df" stroke-width="1.3" stroke-dasharray="3 4" opacity="${ghost ? 0.3 : 0.8}"/><circle cx="${px(p.x)}" cy="${py(p.y)}" r="${ghost ? 4 : 6.5}" fill="${ghost ? 'none' : '#fff6df'}" stroke="#fff6df" stroke-width="1.5" opacity="${ghost ? 0.5 : 1}"/>`;
    const moved = f.curves.filter((c) => shifts[c.k]);
    const [a, b] = f.eq.map(curve);
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Đồ thị ${f.title}">
      <path d="M${px(0)} ${py(1) - 8}V${py(0)}H${px(1) + 10}" fill="none" stroke="#b7b2a2" stroke-width="2"/>
      <text x="${px(0) + 6}" y="${py(1) - 2}" class="axis">${f.y}</text><text x="${px(1) + 8}" y="${py(0) + 22}" text-anchor="end" class="axis">${f.x}</text>
      ${moved.map((c) => line(c, 0, true)).join('')}${moved.length ? dot(crossing(a, b, {}), true) : ''}
      ${f.curves.map((c) => line(c, shifts[c.k] ?? 0, false)).join('')}${f.curves.map(label).join('')}${dot(crossing(a, b, shifts), false)}</svg>`;
  };

  const idle = 'Kéo thanh trượt để dịch đường và xem điểm cân bằng chạy tới đâu.';
  const sliders = f.moves.map((m) => {
    const input = h('input', { type: 'range', min: -0.25, max: 0.25, step: 0.01, value: 0, 'aria-label': m.name });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      shifts[m.k] = Math.abs(v) < 0.02 ? 0 : v;
      text.textContent = shifts[m.k] ? (v < 0 ? m.less : m.more) : idle;
      draw();
    });
    return { input, el: h('label.fig-slider', {}, h('span', {}, m.name), h('small', { 'aria-hidden': 'true' }, 'giảm'), input, h('small', { 'aria-hidden': 'true' }, 'tăng')) };
  });
  const reset = h(
    'button.fig-btn',
    {
      type: 'button',
      onclick: () => {
        for (const s of sliders) s.input.value = '0';
        for (const k of Object.keys(shifts)) shifts[k] = 0;
        text.textContent = idle;
        draw();
      },
    },
    'Về ban đầu',
  );
  text.textContent = idle;
  draw();
  return h('div.fig-chart', {}, plot, h('div.fig-controls', {}, ...sliders.map((s) => s.el), reset), text);
}
