import { h, icon } from './dom';

export interface ModalHandle {
  close: () => void;
  body: HTMLElement;
  panel: HTMLElement;
}

interface ModalOptions {
  title: string;
  subtitle?: string;
  className?: string;
  content: HTMLElement | ((handle: ModalHandle) => HTMLElement);
  onClose?: () => void;
  /** Gọi khi người chơi bấm X, Esc hoặc chạm nền. Trả về true để giữ hộp thoại lại (tự xử lý việc đóng). */
  beforeClose?: (close: () => void) => boolean;
}

const stack: ModalHandle[] = [];

/** Hộp thoại khung vàng. Đóng bằng nút X, phím Esc hoặc chạm nền tối. */
export function openModal(opts: ModalOptions): ModalHandle {
  const root = document.getElementById('modal-root')!;
  const body = h('div.modal-body');
  const closeBtn = h('button.modal-close', { type: 'button', 'aria-label': 'Đóng' }, icon('close'));
  const panel = h(
    'section.modal.frame',
    { class: opts.className, role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
    h(
      'header.modal-head',
      {},
      h('div.ribbon', {}, h('h2', {}, opts.title), opts.subtitle ? h('p', {}, opts.subtitle) : null),
      closeBtn,
    ),
    body,
  );
  const backdrop = h('div.modal-backdrop', {}, panel);
  let closed = false;

  const handle: ModalHandle = {
    body,
    panel,
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 160);
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      opts.onClose?.();
    },
  };
  /** Đóng do người chơi: hỏi beforeClose trước. */
  const requestClose = () => {
    if (opts.beforeClose?.(handle.close)) return;
    handle.close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && stack[stack.length - 1] === handle) {
      e.stopPropagation();
      requestClose();
    }
  };
  closeBtn.addEventListener('click', requestClose);
  backdrop.addEventListener('pointerdown', (e) => {
    if (e.target === backdrop) requestClose();
  });
  document.addEventListener('keydown', onKey);
  body.append(typeof opts.content === 'function' ? opts.content(handle) : opts.content);
  root.append(backdrop);
  stack.push(handle);
  return handle;
}

export function anyModalOpen(): boolean {
  return stack.length > 0;
}

/** Hộp xác nhận hai lựa chọn. */
export function confirmDialog(title: string, message: string, okLabel: string, onOk: () => void, danger = false): void {
  openModal({
    title,
    className: 'modal-small',
    content: (m) => {
      const ok = h('button.btn', { type: 'button', class: danger ? 'btn-red' : 'btn-gold' }, okLabel);
      const cancel = h('button.btn.btn-ghost', { type: 'button' }, 'Huỷ');
      ok.addEventListener('click', () => {
        m.close();
        onOk();
      });
      cancel.addEventListener('click', m.close);
      return h('div.confirm', {}, h('p', {}, message), h('div.actions', {}, cancel, ok));
    },
  });
}

/** Đóng mọi hộp thoại (khi rời làng sang đấu trường). */
export function closeAllModals(): void {
  for (const m of [...stack].reverse()) m.close();
}
