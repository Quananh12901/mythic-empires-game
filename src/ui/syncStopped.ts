import { button } from './common';
import { h } from './dom';

let shown = false;

/**
 * Lớp phủ khi trò chơi ngừng lưu lên tài khoản. Che cả màn hình và không có nút đóng,
 * để người chơi không chơi tiếp trên bản sẽ không được gửi đi.
 */
export function showSyncStopped(message: string): void {
  if (shown) return;
  shown = true;
  document.body.append(
    h(
      'div.sync-stopped',
      { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Đã ngừng lưu' },
      h(
        'div.account-card',
        {},
        h('h2', {}, 'Đã ngừng lưu'),
        h('p', {}, message),
        button('Tải lại trang', { variant: 'gold', onClick: () => location.reload() }),
      ),
    ),
  );
}
