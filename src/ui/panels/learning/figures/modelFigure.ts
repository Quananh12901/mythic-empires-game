import type { ModelId } from '../../../../content/learning/figures/types';
import { h } from '../../../dom';

/**
 * Khung của mô hình 3D. Three.js chỉ được tải khi người học cuộn tới gần khung này,
 * nên bài không có mô hình thì không tốn gì thêm.
 */
export function modelFigure(id: ModelId): HTMLElement {
  const host = h('div.fig-model', {}, h('div.fig-model-wait', {}, 'Đang dựng mô hình'));
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      import('./models')
        .then((m) => {
          if (host.isConnected) host.replaceChildren(...m.mountModel(id));
        })
        .catch((err) => {
          console.error(err);
          host.replaceChildren(h('div.fig-model-wait', {}, 'Máy này chưa mở được mô hình 3D. Phần chữ của bài vẫn đủ nội dung.'));
        });
    },
    { rootMargin: '300px' },
  );
  seen.observe(host);
  return host;
}
