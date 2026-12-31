import { button } from '../common';
import { h } from '../dom';
import { openModal } from '../Modal';
import { optionsBody } from '../options';
import { openSettings } from './SettingsPanel';

/** Bảng Cài đặt chung, mở từ bánh răng ở góc làng. Hồ sơ và bản lưu nằm ở bảng riêng. */
export function openOptions(): void {
  openModal({
    title: 'Cài đặt',
    subtitle: 'Chỉ đổi hình ảnh và âm thanh, sức mạnh trong trận giữ nguyên',
    className: 'modal-options',
    content: (m) => {
      const body = optionsBody('village');
      return h(
        'div',
        {},
        body,
        h(
          'div.actions',
          {},
          button('Hồ sơ và bản lưu', {
            variant: 'blue',
            onClick: () => {
              m.close();
              openSettings();
            },
          }),
        ),
      );
    },
  });
}
