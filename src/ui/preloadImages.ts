import { TROOP_DEFS } from '../config/army';
import { BUILDING_LIST, buildingImageUrl } from '../config/buildings';
import { CIVS } from '../config/civilizations';
import { game } from '../core/GameContext';
import { HEROES } from '../config/heroes';
import { buildingThumb } from './common';

/**
 * Giữ các ảnh đã giải mã trong bộ nhớ để thẻ <img> cùng địa chỉ hiện ngay,
 * không phải chờ tải và giải mã khi mở Đại sảnh tướng, Xây dựng hoặc Quân đoàn lần đầu.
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

/** Tải trước chân dung & kỹ năng tướng, ảnh công trình bậc I-II và icon toàn bộ lính. */
export function preloadHeroArt(): Promise<void> {
  const urls = new Set<string>();
  const ctx = game();
  for (const id of ctx.heroes.owned()) {
    const def = HEROES[id];
    for (let t = 1; t <= 5; t++) urls.add(def.portrait(t));
    for (const s of def.skills) urls.add(s.icon);
  }
  for (const b of BUILDING_LIST) {
    if (b.tiers?.length) {
      urls.add(buildingImageUrl(b.tiers[0]));
      if (b.tiers[1]) urls.add(buildingImageUrl(b.tiers[1]));
    } else {
      urls.add(buildingThumb(b.id));
    }
  }
  for (const c of Object.values(CIVS)) {
    if (ctx.data.civ && ctx.data.civ !== c.id) continue;
    if (c.townhallPrefix) {
      urls.add(buildingImageUrl(`${c.townhallPrefix}_t1`));
      urls.add(buildingImageUrl(`${c.townhallPrefix}_t2`));
    }
  }
  for (const t of TROOP_DEFS) {
    if (ctx.data.civ && ctx.data.civ !== t.civ) continue;
    urls.add(`assets/army/icon_${t.kind}.webp`);
  }
  return Promise.all([...urls].map(warm)).then(() => undefined);
}
