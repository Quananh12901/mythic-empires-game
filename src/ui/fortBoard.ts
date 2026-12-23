import { FORT_CELLS, FORT_DEFS, FORT_FIELD, fortCol, fortRow, ROUTE_LABEL, type FortPiece } from '../config/fort';
import { h } from './dom';

export interface FortBoardOptions {
  list: readonly FortPiece[];
  /** Ô có Trụ Hộ Thành. */
  tower?: number;
  /** Thành ở bên phải (sân địch): cột sát cổng nằm bên phải. */
  gateRight?: boolean;
  /** Không vẽ bẫy, chỉ báo số lượng ở dòng dưới. */
  hideTraps?: boolean;
}

export const fortIcon = (id: string): HTMLImageElement => h('img', { src: `assets/fort/icon_${id}.webp`, alt: '', draggable: 'false' });

/** Bảng nhỏ ba ngả, sáu cột: xem trước bố phòng địch trên thẻ trước trận. */
export function fortBoard(o: FortBoardOptions): HTMLElement {
  const traps = o.hideTraps ? o.list.filter((p) => p.type === 'trap').length : 0;
  const cells = Array.from({ length: FORT_CELLS }, (_, i) => {
    const row = Math.floor(i / FORT_FIELD.cols);
    const shown = i % FORT_FIELD.cols;
    const cell = row * FORT_FIELD.cols + (o.gateRight ? FORT_FIELD.cols - 1 - shown : shown);
    const p = o.list.find((x) => x.cell === cell && !(o.hideTraps && x.type === 'trap'));
    const what = cell === o.tower ? 'Trụ Hộ Thành' : p ? FORT_DEFS[p.type].name : 'trống';
    const attrs = {
      class: `${p ? 'filled' : ''}${cell === o.tower ? ' tower' : ''}`.trim() || undefined,
      title: what,
      'aria-label': `${ROUTE_LABEL[fortRow(cell)]}, cột ${fortCol(cell) + 1} từ cổng: ${what}`,
    };
    const art = cell === o.tower ? h('img', { src: 'assets/siege/bastion.webp', alt: '', draggable: 'false' }) : p ? fortIcon(p.type) : null;
    return h('span.fb-cell', attrs, art);
  });
  const rows = [0, 1, 2].flatMap((r) => [h('span.fb-route', {}, ['Trên', 'Giữa', 'Dưới'][r]), ...cells.slice(r * FORT_FIELD.cols, (r + 1) * FORT_FIELD.cols)]);
  return h(
    'div.fort-board',
    { class: o.gateRight ? 'gate-right' : undefined, role: 'group', 'aria-label': 'Bố phòng ba ngả' },
    h('div.fb-grid', {}, ...rows),
    h('div.fb-gate', {}, 'Cổng thành'),
    traps ? h('p.fb-note', {}, `Địch còn giấu ${traps} bẫy, không thấy chỗ đặt.`) : null,
  );
}
