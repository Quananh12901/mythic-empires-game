import { HEROES } from '../config/heroes';

/**
 * Giữ các ảnh đã giải mã trong bộ nhớ để thẻ <img> cùng địa chỉ hiện ngay,
 * không phải chờ tải và giải mã khi mở Đại sảnh tướng lần đầu.
 */
const kept: HTMLImageElement[] = [];

function warm(src: string): Promise<void> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  kept.push(img);
  // decode() báo lỗi nếu ảnh hỏng hoặc thiếu; bỏ qua để không chặn màn hình tải.
  return img.decode().catch(() => undefined);
}

/** Tải trước chân dung 5 bậc và biểu tượng kỹ năng của mọi tướng. */
export function preloadHeroArt(): Promise<void> {
  const urls = new Set<string>();
  for (const def of Object.values(HEROES)) {
    for (let t = 1; t <= 5; t++) urls.add(def.portrait(t));
    for (const s of def.skills) urls.add(s.icon);
  }
  return Promise.all([...urls].map(warm)).then(() => undefined);
}
