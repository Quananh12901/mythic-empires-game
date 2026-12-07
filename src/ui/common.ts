import { buildingImageUrl, textureFor } from '../config/buildings';
import { RESOURCE_INFO } from '../config/resources';
import { RESOURCE_TYPES, type BuildingTypeId, type Resources } from '../core/types';
import { formatCompact, formatNumber } from '../utils/format';
import { activeKingdomCiv } from '../world/BuildingArt';
import { h } from './dom';

let wallThumb = '';

export function setWallThumb(url: string): void {
  wallThumb = url;
}

/** Ảnh nhỏ của công trình cho giao diện. */
export function buildingThumb(type: BuildingTypeId, level = 1): string {
  if (type === 'wall') return wallThumb;
  return buildingImageUrl(textureFor(type, level, activeKingdomCiv()));
}

export function resourceIcon(type: keyof Resources, cls = 'res-icon'): HTMLImageElement {
  const info = RESOURCE_INFO[type];
  return h('img', { class: cls, src: info.icon, alt: info.name, draggable: 'false' });
}

/** Dòng chi phí: biểu tượng + số, tô đỏ phần không đủ. */
export function costRow(cost: Partial<Resources>, have?: Resources, compact = false): HTMLDivElement {
  const row = h('div.cost-row');
  for (const t of RESOURCE_TYPES) {
    const v = cost[t] ?? 0;
    if (!v) continue;
    const lacking = have ? have[t] < v : false;
    row.append(
      h(
        'span.cost',
        { class: lacking ? 'lacking' : undefined, title: RESOURCE_INFO[t].name },
        resourceIcon(t, 'cost-icon'),
        compact ? formatCompact(v) : formatNumber(v),
      ),
    );
  }
  if (!row.childElementCount) row.append(h('span.cost.free', {}, 'Miễn phí'));
  return row;
}

/** Dòng phần thưởng (dấu cộng). */
export function rewardRow(gain: Partial<Resources>): HTMLDivElement {
  const row = h('div.cost-row.reward');
  for (const t of RESOURCE_TYPES) {
    const v = gain[t] ?? 0;
    if (!v) continue;
    row.append(h('span.cost', { title: RESOURCE_INFO[t].name }, resourceIcon(t, 'cost-icon'), `+${formatNumber(v)}`));
  }
  return row;
}

export function button(
  label: string | Node,
  opts: { variant?: 'gold' | 'blue' | 'green' | 'red' | 'ghost'; onClick?: () => void; disabled?: boolean; title?: string; cls?: string } = {},
): HTMLButtonElement {
  const b = h(
    'button.btn',
    {
      class: [`btn-${opts.variant ?? 'gold'}`, opts.cls].filter(Boolean).join(' '),
      type: 'button',
      title: opts.title,
      disabled: opts.disabled,
    },
    label,
  );
  if (opts.onClick) b.addEventListener('click', () => !b.disabled && opts.onClick?.());
  return b;
}
