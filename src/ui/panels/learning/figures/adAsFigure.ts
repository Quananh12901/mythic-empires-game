import { fightSettings } from '../../../../battle/fightSettings';
import { AD, SRAS, equilibrium } from '../../../../systems/learning/adAs';
import { curveEnds } from '../../../../systems/learning/curves';
import { h } from '../../../dom';

const examples = [
  { label: 'Tăng chi tiêu chính phủ', ad: 20, sras: 0, why: 'Chính phủ chi thêm để xây trường. Tổng cầu tăng ở mỗi mức giá nên AD dịch phải.' },
  { label: 'Giá dầu tăng', ad: 0, sras: -20, why: 'Dầu đắt làm tăng chi phí vận tải. Doanh nghiệp cung ứng ít hơn ở mỗi mức giá nên SRAS dịch trái.' },
];

const px = (x: number) => 38 + x * 264;
const py = (y: number) => 206 - y * 174;

function plotChart() {
  const grid = [0.25, 0.5, 0.75].map(t => {
    const n = 50 + t * 100;
    return `<path d="M38 ${py(t)}H302 M${px(t)} 32V206" stroke="#abcde3" opacity=".17"/>
      <text x="30" y="${py(t) + 5}" text-anchor="end">${n}</text>
      <text x="${px(t)}" y="225" text-anchor="middle">${n}</text>`;
  }).join('');
  const plot = h('div.adas-plot', { html: `<svg viewBox="0 0 360 246" role="img" aria-label="Cân bằng ngắn hạn tại giao điểm AD và SRAS. LRAS ở GDP tiềm năng 100.">
    ${grid}
    <path d="M34 35l4 -7 4 7 M38 28V206H310l-7 -4 M310 206l-7 4" fill="none" stroke="#bdd3df" stroke-width="1.6"/>
    <text x="10" y="18">Mức giá</text><text x="352" y="238" text-anchor="end">GDP thực</text>
    <g fill="#ffab96"><path d="M170 26V206" stroke="#ffab96" stroke-width="2.4"/><text x="170" y="18" text-anchor="middle">LRAS</text></g>
    <g class="adas-demand"><path/><path/><text>AD</text></g>
    <g class="adas-supply"><path/><path/><text>SRAS</text></g>
    <path class="adas-guides" stroke="white" stroke-dasharray="3 4" stroke-width="1.5" fill="none"/>
    <circle cx="170" cy="119" r="6" fill="#0a2333" stroke="white" stroke-width="2"/>
    <circle class="adas-point" r="7" fill="white" stroke="#0a2333" stroke-width="2.5"/>
  </svg>` });
  const point = plot.querySelector('.adas-point')!;
  const guides = plot.querySelector('.adas-guides')!;
  const line = (key: string, curve: typeof AD | typeof SRAS) => {
    const [original, current, label] = plot.querySelector(key)!.children;
    const path = (shift: number) => {
      const [a, b, c, d] = curveEnds(curve, shift / 100);
      return { d: `M${px(a)} ${py(b)}L${px(c)} ${py(d)}`, x: px(c), y: py(d) };
    };
    original.setAttribute('d', path(0).d);
    return (shift: number) => {
      const { d, x, y } = path(shift);
      current.setAttribute('d', d);
      label.setAttribute('x', String(x + 8));
      label.setAttribute('y', String(Math.min(194, y + 5)));
    };
  };
  const demand = line('.adas-demand', AD);
  const supply = line('.adas-supply', SRAS);
  function draw(ad: number, sras: number) {
    demand(ad);
    supply(sras);
    const { x, y, gdp, price } = equilibrium(ad, sras);
    guides.setAttribute('d', `M38 ${py(y)}H${px(x)}V206`);
    point.setAttribute('cx', String(px(x)));
    point.setAttribute('cy', String(py(y)));
    return { gdp, price };
  }
  return { plot, draw };
}

const direction = (n: number) => n > 0 ? 'dịch phải' : n < 0 ? 'dịch trái' : 'giữ nguyên';
const change = (n: number) => n > 100 ? 'tăng' : n < 100 ? 'giảm' : 'không đổi';

export function adAsFigure(): HTMLElement {
  const { plot, draw } = plotChart();
  const result = h('div.adas-result', { role: 'status', 'aria-atomic': 'true' });
  const gdp = h('b');
  const price = h('b');
  const slider = (name: string, cls: string) => {
    const input = h('input', { type: 'range', min: -24, max: 24, step: 2, value: 0, 'aria-label': name });
    const value = h('span');
    input.oninput = () => update(demand.input.valueAsNumber, supply.input.valueAsNumber);
    const set = (n: number) => {
      input.value = String(n);
      value.textContent = n ? (n > 0 ? '→ +' : '← −') + Math.abs(n) : '0';
      input.setAttribute('aria-valuetext', n ? `${direction(n)} ${Math.abs(n)} điểm` : 'Ban đầu');
    };
    return { input, set, el: h('label.adas-slider', { class: cls }, h('b', {}, name), value, input) };
  };
  const demand = slider('AD · Tổng cầu', 'adas-demand');
  const supply = slider('SRAS · Tổng cung ngắn hạn', 'adas-supply');
  const buttons = examples.map(e => h('button.fig-btn', { type: 'button', onclick: () => update(e.ad, e.sras, e) }, e.label));
  const reset = h('button.fig-btn.adas-reset', { type: 'button', onclick: () => update(0, 0) }, 'Đặt lại');
  let frame = 0;

  function update(ad: number, sras: number, example?: typeof examples[number]) {
    cancelAnimationFrame(frame);
    demand.set(ad);
    supply.set(sras);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(examples[i] === example)));
    const paint = (t: number) => {
      const p = draw(ad * t, sras * t);
      gdp.textContent = '100 → ' + p.gdp;
      price.textContent = '100 → ' + p.price;
    };
    // Mỗi ví dụ bắt đầu từ cùng một cân bằng. Kéo tay thì đường bám ngay theo ngón tay.
    if (example && !fightSettings().reducedFx && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = performance.now();
      const animate = (now: number) => {
        if (!plot.isConnected) return;
        const t = Math.max(0, Math.min(1, (now - start) / 800));
        paint(t * (2 - t));
        if (t < 1) frame = requestAnimationFrame(animate);
      };
      paint(0);
      frame = requestAnimationFrame(animate);
    } else paint(1);

    if (!ad && !sras) {
      result.replaceChildren(h('strong', {}, 'Chọn ví dụ hoặc kéo từng thanh. '),
        'Chấm trắng là điểm cân bằng. LRAS đánh dấu GDP tiềm năng. Hai chỉ số minh họa bắt đầu ở 100.');
      return;
    }
    const p = equilibrium(ad, sras);
    const outcome = `Trong ngắn hạn, GDP thực ${change(p.gdp)}, mức giá ${change(p.price)}.`;
    const why = example?.why ?? [ad && `AD ${direction(ad)}`, sras && `SRAS ${direction(sras)}`].filter(Boolean).join(', ') + '.';
    const along = ad && sras ? 'Cả hai đường đều dịch. Hãy đưa một thanh về 0 để tách riêng tác động.'
      : `Điểm cân bằng đi dọc đường ${ad ? 'SRAS' : 'AD'} đang đứng yên.`;
    result.replaceChildren(why + ' ' + along + ' ', h('strong', {}, outcome));
  }
  update(0, 0);
  return h('div.adas', {}, reset,
    h('div.adas-graph', {}, plot,
      h('div.adas-metrics', {}, h('span', {}, 'GDP thực', gdp), h('span', {}, 'Mức giá', price))),
    h('div.adas-controls', {}, h('div.adas-examples', {}, ...buttons), demand.el, supply.el),
    result, h('div.adas-key', {}, 'Nét đứt màu và vòng tròn rỗng đánh dấu vị trí ban đầu.'));
}
