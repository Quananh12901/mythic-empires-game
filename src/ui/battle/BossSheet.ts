/** Thẻ thông tin boss Đấu trường: cách đánh, nội tại và bộ chiêu. Dùng ở bảng chuẩn bị, trang ải, trang tháp và lúc tạm dừng. */
import { BOSSES, bossIconUrl, isBossId, type BossDef } from '../../config/bosses';
import type { ForestUnitId } from '../../config/forest';
import { h } from '../dom';

/** Boss (có bộ chiêu riêng) đầu tiên trong danh sách quái của một trận. */
export function bossIn(units: readonly ForestUnitId[]): BossDef | null {
  const id = units.find(isBossId);
  return id && isBossId(id) ? BOSSES[id] : null;
}

/** Hai nội tại dạng huy hiệu kèm tên. */
export const bossPassives = (def: BossDef): HTMLElement =>
  h('ul.boss-passives', { style: `--boss:${def.css}` }, ...def.passives.map((p) => h('li', { title: p.text }, h('img', { src: bossIconUrl(p.icon), alt: '', draggable: 'false' }), p.name)));

/** Nội tại và từng chiêu, mỗi mục một câu nói cách tránh. */
export function bossSheet(def: BossDef): HTMLElement {
  return h(
    'div.boss-sheet',
    { style: `--boss:${def.css}` },
    ...def.passives.map((p) => h('p.bs-passive', {}, h('img', { src: bossIconUrl(p.icon), alt: '', draggable: 'false' }), h('span', {}, h('b', {}, p.name), h('small', {}, 'Nội tại'), h('br'), p.text))),
    ...def.moves
      .filter((m) => !m.passive)
      .sort((a, b) => a.phase - b.phase)
      .map((m) => h('p', {}, h('b', {}, m.name), m.phase > 1 ? h('small', {}, `Từ giai đoạn ${m.phase}`) : null, h('br'), m.text)),
  );
}

/** Mục mở ra được trong trang ải và trang tháp. */
export const bossDetails = (def: BossDef): HTMLElement => h('details.boss-more', {}, h('summary', {}, 'Xem nội tại và bộ chiêu'), bossSheet(def));
