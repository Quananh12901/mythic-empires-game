import { fightSettings } from '../../../battle/fightSettings';
import { SCENARIOS } from '../../../content/learning/scenarios';
import { h } from '../../dom';
import { picture } from './figures/pictures';

function water(temp: number) {
  const boils = temp === 100;
  const liquid = h('div.sim-liquid', { class: boils ? 'boils' : undefined });
  const tank = h('div.sim-tank', {}, liquid);
  for (let i = 0; i < 36; i++) {
    const gas = boils ? i % 2 === 0 : temp > 25 && i % 10 === 0;
    const x = 4 + (i * 29 % 91);
    const y = gas ? 52 + i * 13 % 44 : 4 + i * 17 % (boils ? 30 : 52);
    tank.append(h('i', { class: gas ? 'vapor' : '', style: `left:${x}%;bottom:${y}%;--delay:${i * 14}ms` }));
  }
  return h('div.sim-water', { 'aria-hidden': 'true' }, tank, h('div.sim-gauge', {}, h('i', { style: `height:${temp}%` })), h('strong', {}, temp + ' °C'));
}

function village(routes: NonNullable<typeof SCENARIOS[string]['routes']>, state?: [number, number]) {
  const [sent, delivered] = state ?? [0, 0];
  const amounts = [6 - sent, sent - delivered, delivered];
  const stage = h('div.sim-road', { 'aria-hidden': 'true' });
  routes.sites.forEach((site, i) => {
    const load = h('div.sim-load');
    for (let j = 0; j < amounts[i]; j++) {
      load.append(h('img', { src: `assets/icons/${routes.cargo}.png`, alt: '', style: `--step:${j}` }));
    }
    stage.append(h('div.sim-site', { class: state && i === 1 && !delivered ? 'broken' : undefined },
      h('img', { src: `assets/buildings/${site}_t${site === 'scaffold' ? 1 : 2}.webp`, alt: '' }),
      h('span', {}, routes.labels[i]), load));
  });
  return stage;
}

/** Chỉ thay cảnh trong bài. Tách hẳn khỏi lưu làng, điểm kiểm tra và phần thưởng. */
function scenario(id: string) {
  const s = SCENARIOS[id];
  const stage = h('div.sim-stage');
  const result = h('div.sim-result', { 'aria-live': 'polite' });
  const history = new Set<number>();
  const draw = (index: number) => {
    const choice = s.choices[index];
    const prev = s.choices[1 - index];
    const value = choice?.state;
    stage.replaceChildren(s.routes ? village(s.routes, Array.isArray(value) ? value : undefined) : water(typeof value === 'number' ? value : 25));
    stage.classList.toggle('played', !!choice);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    result.replaceChildren();
    if (choice) {
      const scroller = stage.closest('.modal-body');
      if (scroller) {
        const gap = stage.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        if (gap > 130) scroller.scrollTop += gap - 100;
      }
      history.add(index);
      result.append(h('strong', {}, choice.result), h('p', {}, choice.why));
      if (history.size === 2) result.append(h('div.sim-compare', {}, h('b', {}, prev.action + ' · '), prev.result));
    }
    reset.hidden = !choice;
  };
  const buttons = s.choices.map((choice, i) => h('button', { type: 'button', onclick: () => draw(i) }, choice.action));
  const reset = h('button.sim-reset', { type: 'button', onclick: () => { history.clear(); draw(-1); buttons[0].focus(); } }, 'Thử lại từ đầu');
  draw(-1);
  return h('figure.fig.experiment.scenario', {}, h('small', {}, 'Tình huống giả định · Thử cả hai cách'), h('figcaption', {}, s.title),
    h('p', {}, s.prompt), stage, h('div.sim-actions', {}, ...buttons), result, reset);
}

interface Lab {
  at: number; title: string; prompt: string; label: string; unit: string;
  range: [number, number, number, number]; pic: string;
  calculate: (n: number) => [string, number, string, number, string];
}
const labs: Record<string, Lab> = {
  '1.1': { at: 3, title: 'Nếu khoản nợ thay đổi?', prompt: 'Giữ tổng tài sản ở mức 800 triệu đồng. Kéo thanh nợ qua mốc 800 để xem tài sản thuần.', label: 'Nợ', unit: 'triệu đồng', pic: 'house',
    range: [0, 1000, 50, 250], calculate: n => ['Tổng tài sản', 800, 'Nợ phải trả', n, `Tài sản thuần = 800 − ${n} = ${n > 800 ? '−' : ''}${Math.abs(800 - n)} triệu đồng`] },
  '1.4': { at: 4, title: 'Chuyển tiền sang tiết kiệm', prompt: 'Chuyển một phần trong 500 triệu tiền gửi thanh toán sang tiền gửi có kỳ hạn. Giả sử ban đầu không có khoản nào khác.', label: 'Đã chuyển', unit: 'triệu đồng', pic: 'safe',
    range: [0, 500, 10, 120], calculate: n => ['M1', 500 - n, 'M2', 500, `M2 = ${500 - n} + ${n} = 500 triệu đồng. Phần chuyển đi vẫn thuộc M2.`] },
  'vm1.1': { at: 3, title: 'Một buổi xem phim mất gì?', prompt: 'Vé giá 100 nghìn đồng. Nếu đi làm thay cho xem phim, bạn có thể nhận bao nhiêu tiền?', label: 'Tiền công bỏ lỡ', unit: 'nghìn đồng', pic: 'worker',
    range: [0, 500, 25, 300], calculate: n => ['Giá vé', 100, 'Tiền công', n, `Chi phí cơ hội = 100 + ${n} = ${100 + n} nghìn đồng`] },
  'hp6.1': { at: 2, title: 'Cùng số phiếu, khác ngưỡng', prompt: 'Giả sử có 500 đại biểu. Thử dịch chuyển số phiếu tán thành qua các mốc 250 và 334.', label: 'Tán thành', unit: 'phiếu', pic: 'parliament',
    range: [0, 500, 1, 300], calculate: n => ['Tán thành', n, 'Tổng đại biểu', 500, `Luật thông thường (quá nửa) ${n > 250 ? 'đủ' : 'chưa đủ'} phiếu. Hiến pháp (ít nhất 2/3) ${n >= 334 ? 'đủ' : 'chưa đủ'} phiếu.`] },
};

function sliderLab(lab: Lab) {
  const [min, max, step, value] = lab.range;
  const slider = h('input', { type: 'range', min, max, step, value, 'aria-label': lab.label });
  const read = h('output');
  const bars = h('div.lab-bars');
  const output = h('div.lab-total', { 'aria-live': 'polite' });
  const update = () => {
    const n = slider.valueAsNumber;
    const [a, x, b, y, text] = lab.calculate(n);
    const bar = (name: string, k: number) => h('div', {}, h('span', {}, name, h('b', {}, k)), h('i', {}, h('u', { style: `width:${100 * k / max}%` })));
    bars.replaceChildren(bar(a, x), bar(b, y));
    output.textContent = text;
    read.value = n + ' ' + lab.unit;
    slider.setAttribute('aria-valuetext', read.value);
  };
  slider.addEventListener('input', update);
  update();
  return h('figure.fig.experiment', {}, h('small', {}, 'Thử thay số'), h('figcaption', {}, lab.title), h('p', {}, lab.prompt),
    h('div.lab-plot', {}, picture(lab.pic), bars), h('label', {}, lab.label, read, slider), output);
}

/** Mục lục bám theo thanh đọc. Có đường tắt tới mô hình, đồ thị và từng hình trong bài. */
export function readingTools(id: string, article: HTMLElement, top: HTMLElement, scroller: HTMLElement) {
  const heads = [...article.querySelectorAll<HTMLElement>(':scope > h2')];
  const lab = labs[id];
  const situation = SCENARIOS[id];
  if (lab) heads[lab.at - 1]?.after(sliderLab(lab));
  if (situation) heads[situation.at - 1]?.after(scenario(id));
  const figures = [...article.querySelectorAll<HTMLElement>('figure')];
  const go = (el: HTMLElement) => {
    const y = scroller.scrollTop + el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - top.offsetHeight - 12;
    scroller.scrollTo({ top: y, behavior: fightSettings().reducedFx || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  };
  const targets = [...heads, ...figures];
  const menu = h('select.read-index', { 'aria-label': 'Mục lục và hình minh họa' },
    h('option', { value: '' }, 'Mục lục'),
    ...targets.map((el, i) => h('option', { value: i }, i < heads.length ? `${i+1}. ${el.textContent}` : '◇ ' + el.querySelector('figcaption')?.textContent)));
  menu.onchange = () => {
    if (menu.value !== '') go(targets[Number(menu.value)]);
    menu.value = '';
  };
  top.insertBefore(menu, top.lastElementChild);
  const featured = figures.find(f => f.matches('.experiment,.fig-model-box,.fig-chart-box')) ?? figures[0];
  if (!featured) return;
  const type = featured.matches('.scenario') ? 'Thử tình huống' : featured.matches('.experiment') ? 'Thử thay số' :
    featured.matches('.fig-model-box') ? 'Xoay mô hình 3D' : featured.matches('.fig-chart-box') ? 'Thử đồ thị' : 'Xem hình';
  article.prepend(h('button.read-feature', { type: 'button', onclick: () => go(featured) },
    h('b', {}, type), h('span', {}, featured.querySelector('figcaption')?.textContent), h('span', {}, '↓')));
}
