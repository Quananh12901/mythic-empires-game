import type { Cell, Figure } from '../../../../content/learning/figures/types';
import { h } from '../../../dom';
import { chartFigure } from './chartFigure';
import { adAsFigure } from './adAsFigure';
import { modelFigure } from './modelFigure';
import { picture } from './pictures';

function cell(text: Cell, cls = '', tag: 'div' | 'li' = 'div'): HTMLElement {
  const [pic, label = '', note = ''] = text.split('|');
  return h(tag, { class: `fig-cell ${cls}`.trim() }, picture(pic), h('div.fig-words', {}, h('strong', {}, label), note ? h('span', {}, note) : null));
}

function body(f: Figure): HTMLElement {
  switch (f.t) {
    case 'flow':
      return h('ol.fig-flow', { style: `--n:${f.cells.length}` }, ...f.cells.map((c) => cell(c, '', 'li')));
    case 'cycle':
      return h(
        'div.fig-cycle',
        {},
        h('ol.fig-flow', { style: `--n:${f.cells.length}` }, ...f.cells.map((c) => cell(c, '', 'li'))),
        h('div.fig-return', {}, h('span', {}, 'rồi quay lại từ đầu')),
      );
    case 'time':
      return h('ol.fig-time', { style: `--n:${f.cells.length}` }, ...f.cells.map((c) => cell(c, '', 'li')));
    case 'cols':
      return h('div.fig-cols', { style: `--n:${f.cells.length}` }, ...f.cells.map((c) => cell(c)));
    case 'stack':
      return h(
        'ol.fig-stack',
        { class: f.pyramid ? 'pyramid' : undefined },
        ...f.cells.map((c, i) => {
          const el = cell(c, '', 'li');
          el.style.setProperty('--w', `${f.pyramid ? 62 + (38 * i) / Math.max(1, f.cells.length - 1) : 100}%`);
          return el;
        }),
      );
    case 'nest':
      return f.cells.reduceRight<HTMLElement | null>((inner, c) => h('div.fig-nest', {}, cell(c), inner), null)!;
    case 'hub':
      return h('div.fig-hub', {}, cell(f.center, 'fig-center'), h('div.fig-cols.fig-spokes', { style: `--n:${f.cells.length}` }, ...f.cells.map((c) => cell(c))));
    case 'sides':
      return h(
        'div.fig-sides',
        {},
        ...[f.left, f.right].map((s) => h('div.fig-side', {}, h('div.fig-side-name', {}, s.name), ...s.cells.map((c) => cell(c)))).flatMap((el, i) => (i ? [h('div.fig-sign', {}, f.sign), el] : [el])),
      );
    case 'bars': {
      const max = Math.max(...f.rows.map((r) => r[1]));
      return h(
        'dl.fig-bars',
        {},
        ...f.rows.map(([name, v]) =>
          h('div', {}, h('dt', {}, name), h('dd', {}, h('i', { style: `width:${Math.max(2, (v / max) * 100)}%` }), h('b', {}, `${v.toLocaleString('vi-VN')} ${f.unit}`))),
        ),
      );
    }
    case 'chart':
      return chartFigure(f);
    case 'adas':
      return adAsFigure(f.full);
    case 'model':
      return modelFigure(f.model);
  }
}

export function renderFigure(f: Figure): HTMLElement {
  const cls = f.t === 'adas' ? 'fig-chart-box fig-adas' : `fig-${f.t}-box`;
  return h('figure.fig', { class: cls }, h('figcaption', {}, f.title), body(f), f.note ? h('p.fig-note', {}, f.note) : null);
}

/** Chèn hình vào bài: đặt sau đoạn đầu tiên của mục, để người học đọc mở đầu rồi mới nhìn hình. */
export function placeFigures(article: HTMLElement, figures: Figure[]): void {
  const heads = [...article.querySelectorAll(':scope > h2')];
  // Duyệt ngược để hai hình cùng một mục vẫn giữ đúng thứ tự khai báo.
  for (const f of [...figures].reverse()) {
    const head = heads[f.at - 1];
    if (!head) continue;
    const next = head.nextElementSibling;
    const after = next && next.tagName === 'P' && !next.classList.contains('lesson-source') ? next : head;
    // Đoạn mở đầu kết bằng dấu hai chấm thì danh sách ngay sau nó phải đi liền.
    const list = after.textContent?.trim().endsWith(':') ? after.nextElementSibling : null;
    (list && !/^H[23]$/.test(list.tagName) ? list : after).after(renderFigure(f));
  }
}
