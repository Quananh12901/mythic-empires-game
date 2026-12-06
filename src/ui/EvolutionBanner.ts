import { getDef } from '../config/buildings';
import { tierColor, tierLabel, tierRange } from '../config/evolution';
import { bus } from '../core/EventBus';
import { buildingThumb } from './common';
import { h } from './dom';

/** Băng rôn "Tiến hóa thành công" hiện ở giữa phía trên khi công trình lên bậc mới. */
export function setupEvolutionBanner(parent: HTMLElement): void {
  let current: HTMLElement | null = null;
  let timer = 0;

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
    const before = type === 'wall' ? null : buildingThumb(type, tierRange(fromTier).from);
    const after = type === 'wall' ? null : buildingThumb(type, tierRange(toTier).from);
    const el = h(
      'div.evo-banner',
      { role: 'status', style: `--tier:${color.css}` },
      h('div.evo-banner-rays', { 'aria-hidden': 'true' }),
      h('p.evo-banner-kicker', {}, 'Tiến hóa thành công'),
      h('h2.evo-banner-title', {}, def.name),
      before && after
        ? h(
            'div.evo-banner-art',
            {},
            h('img.from', { src: before, alt: tierLabel(fromTier), draggable: 'false' }),
            h('span.evo-banner-arrow', { 'aria-hidden': 'true' }, '→'),
            h('img.to', { src: after, alt: tierLabel(toTier), draggable: 'false' }),
          )
        : null,
      h('p.evo-banner-tier', {}, `Từ ${tierLabel(fromTier)} lên `, h('strong', {}, `${tierLabel(toTier)} hệ ${color.name}`)),
    );
    el.addEventListener('pointerdown', dismiss);
    parent.append(el);
    current = el;
    timer = window.setTimeout(dismiss, 3600);
  };

  bus.on('building:evolved', ({ building, fromTier, toTier }) => {
    // Đợi cột sáng trong thế giới bùng lên rồi mới hiện băng rôn.
    setTimeout(() => show(building.type, fromTier, toTier), 650);
  });
}
