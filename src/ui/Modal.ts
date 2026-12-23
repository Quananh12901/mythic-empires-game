import { h, icon } from './dom';

export interface ModalHandle {
  close: () => void;
  /** Đổi tên và dòng phụ ở đầu hộp thoại. Có `back` thì hiện nút quay lại bên trái. */
  setHead: (title: string, subtitle?: string, back?: () => void) => void;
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
/** Đang đóng hết bảng để vào trận: không trả tiêu điểm về nút của làng, kẻo phím Enter trong trận bấm nhầm nút đó. */
let leaving = false;

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
const stopsIn = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((s) => !s.matches(':disabled') && s.offsetParent !== null);

/**
 * Hộp thoại khung vàng. Đóng bằng nút X, phím Esc hoặc chạm nền tối.
 * Mở ra thì tiêu điểm vào trong bảng (cuộn được bằng phím mũi tên), phím Tab đi vòng trong bảng, đóng lại thì về nút đã mở.
 */
export function openModal(opts: ModalOptions): ModalHandle {
  const root = document.getElementById('modal-root')!;
  const opener = document.activeElement as HTMLElement | null;
  const body = h('div.modal-body', { tabindex: '-1' });
  const closeBtn = h('button.modal-close', { type: 'button', 'aria-label': 'Đóng' }, icon('close'));
  const ribbon = h('div.ribbon', {}, h('h2', {}, opts.title), opts.subtitle ? h('p', {}, opts.subtitle) : null);
  const head = h('header.modal-head', {}, ribbon, closeBtn);
  const panel = h(
    'section.modal.frame',
    { class: opts.className, role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
    head,
    body,
  );
  let backBtn: HTMLButtonElement | null = null;
  const backdrop = h('div.modal-backdrop', {}, panel);
  let closed = false;

  const handle: ModalHandle = {
    body,
    panel,
    setHead: (title, subtitle, back) => {
      ribbon.replaceChildren(h('h2', {}, title), ...(subtitle ? [h('p', {}, subtitle)] : []));
      panel.setAttribute('aria-label', title);
      backBtn?.remove();
      backBtn = back ? h('button.modal-back', { type: 'button', 'aria-label': 'Quay lại', onclick: back }, icon('chevronDown')) : null;
      if (backBtn) head.prepend(backBtn);
      // Sang trang khác trong cùng bảng: nút vừa bấm đã mất, đưa tiêu điểm về đầu trang mới.
      requestAnimationFrame(() => {
        if (!closed && document.activeElement === document.body && stack[stack.length - 1] === handle) body.focus({ preventScroll: true });
      });
    },
    close: () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 160);
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      if (panel.contains(document.activeElement)) {
        if (!leaving && opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
        else (document.activeElement as HTMLElement).blur();
      }
      opts.onClose?.();
    },
  };
  /** Đóng do người chơi: hỏi beforeClose trước. */
  const requestClose = () => {
    if (opts.beforeClose?.(handle.close)) return;
    handle.close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (stack[stack.length - 1] !== handle) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      requestClose();
    } else if (e.key === 'Tab') keepTab(e);
  };
  const keepTab = (e: KeyboardEvent) => {
    const now = document.activeElement as HTMLElement | null;
    // Màn khác đang phủ lên trên bảng này (tướng gia nhập, lên cấp) thì để màn đó tự lo.
    if (now && now !== document.body && !panel.contains(now) && !now.closest('#hud')) return;
    const stops = stopsIn(panel);
    if (!stops.length) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    const inside = !!now && panel.contains(now);
    if (inside && now !== (e.shiftKey ? first : last)) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
  closeBtn.addEventListener('click', requestClose);
  backdrop.addEventListener('pointerdown', (e) => {
    if (e.target === backdrop) requestClose();
  });
  document.addEventListener('keydown', onKey);
  body.append(typeof opts.content === 'function' ? opts.content(handle) : opts.content);
  root.append(backdrop);
  stack.push(handle);
  body.focus({ preventScroll: true });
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
  leaving = true;
  for (const m of [...stack].reverse()) m.close();
  leaving = false;
}
