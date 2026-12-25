import { h } from '../../../../dom';

/** Hàng nút chọn đi kèm mô hình bấm được, để bàn phím và trình đọc màn hình cũng dùng được. */
export function choices(items: { id: string; name: string }[], onPick: (id: string) => void): { el: HTMLElement; mark: (id: string) => void } {
  const btns = items.map((x) => ({ id: x.id, b: h('button.fig-btn', { type: 'button', 'aria-pressed': 'false', onclick: () => onPick(x.id) }, x.name) }));
  return {
    el: h('div.fig-controls.fig-choices', {}, ...btns.map((x) => x.b)),
    mark: (id) => btns.forEach((x) => x.b.setAttribute('aria-pressed', String(x.id === id))),
  };
}
