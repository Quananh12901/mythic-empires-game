import { getDef } from '../config/buildings';
import { tierColor, tierLabel, tierRange } from '../config/evolution';
import { bus } from '../core/EventBus';
import { buildingThumb } from './common';
import { h } from './dom';

/** Băng rôn "Tiến hóa thành công" hiện ở giữa phía trên khi công trình lên bậc mới. */
export function setupEvolutionBanner(parent: HTMLElement): void {
  let current: HTMLElement | null = null;
  let timer = 0;
  const waiting = new Set<string>();

  const dismiss = () => {
    if (!current) return;
    const el = current;
    current = null;
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 320);
  };

  const show = (type: Parameters<typeof getDef>[0], fromTier: number, toTier: number) => {
    dismiss();
    clearTimeout(timer);
    const def = getDef(type);
    const color = tierColor(toTier);
    const before = buildingThumb(type, tierRange(fromTier).from);
    const after = buildingThumb(type, tierRange(toTier).from);
    const el = h(
      'div.evo-banner',
      { role: 'status', style: `--tier:${color.css}` },
      h('div.evo-banner-rays', { 'aria-hidden': 'true' }),
      h('p.evo-banner-kicker', {}, 'Tiến hóa thành công'),
      h('h2.evo-banner-title', {}, def.name),
      h(
        'div.evo-banner-art',
        {},
        h('img.from', { src: before, alt: tierLabel(fromTier), draggable: 'false' }),
        h('span.evo-banner-arrow', { 'aria-hidden': 'true' }, '→'),
        h('img.to', { src: after, alt: tierLabel(toTier), draggable: 'false' }),
      ),
      h('p.evo-banner-tier', {}, `Từ ${tierLabel(fromTier)} lên `, h('strong', {}, `${tierLabel(toTier)} hệ ${color.name}`)),
    );
    el.addEventListener('pointerdown', dismiss);
    parent.append(el);
    current = el;
    timer = window.setTimeout(dismiss, 3600);
  };

  bus.on('building:evolved', ({ building, fromTier, toTier }) => {
    // Nhà chính có màn chuyển kỷ nguyên riêng (ui/story/Ages.ts).
    if (building.type === 'townhall') return;
    // Nâng hàng loạt: nhiều cái cùng loại lên bậc một lúc chỉ hiện một băng rôn.
    const key = `${building.type}:${toTier}`;
    if (waiting.has(key)) return;
    waiting.add(key);
    // Đợi cột sáng trong thế giới bùng lên rồi mới hiện băng rôn.
    setTimeout(() => {
      waiting.delete(key);
      show(building.type, fromTier, toTier);
    }, 650);
  });
}
