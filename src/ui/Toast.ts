import { bus } from '../core/EventBus';
import { h } from './dom';

/** Thông báo ngắn ở giữa phía trên màn hình. */
export function setupToasts(): void {
  const root = document.getElementById('toast-root')!;
  bus.on('toast', ({ text, kind = 'info' }) => {
    // Bỏ thông báo trùng đang hiện.
    for (const el of root.children) if (el.textContent === text) el.remove();
    const el = h('div.toast', { class: `toast-${kind}`, role: 'status' }, text);
    root.append(el);
    while (root.children.length > 3) root.firstElementChild?.remove();
    setTimeout(() => el.classList.add('leaving'), 2600);
    setTimeout(() => el.remove(), 3000);
  });
}

export function toast(text: string, kind: 'info' | 'success' | 'error' = 'info'): void {
  bus.emit('toast', { text, kind });
}
