import { getDef, hasTierArt, statsFor, type StatLine } from '../config/buildings';
import { tierColor, tierLabel, tierOf, tierRange, TIER_NUMERALS } from '../config/evolution';
import type { BuildingTypeId } from '../core/types';
import type { RequirementStatus } from '../systems/BuildingManager';
import { formatNumber } from '../utils/format';
import { buildingThumb, resourceIcon } from './common';
import { h, icon } from './dom';

/** Chip "Bậc II · Bạc" tô màu của bậc. */
export function tierChip(tier: number, small = false): HTMLElement {
  const c = tierColor(tier);
  return h(
    'span.tier-chip',
    { class: small ? 'small' : undefined, style: `--tier:${c.css}`, title: `${tierLabel(tier)}, hệ ${c.name}` },
    h('span.tier-gem', {}, TIER_NUMERALS[tier - 1] ?? String(tier)),
    small ? null : h('span.tier-name', {}, c.name),
  );
}

/** Giá trị chỉ số dạng chữ: 12%, 240/giờ, 6,5 ô, 1.500. */
export function formatStat(s: StatLine): string {
  if (s.unit === '%') return `+${formatNumber(s.value)}%`;
  if (s.unit === ' ô') return `${s.value.toLocaleString('vi-VN')} ô`;
  return `${formatNumber(s.value)}${s.unit ?? ''}`;
}

function statLabel(s: StatLine): HTMLElement {
  return h('span.cmp-label', {}, s.resource ? resourceIcon(s.resource, 'stat-icon') : null, s.label);
}

/** Bảng chỉ số hiện tại (không so sánh). */
export function statList(type: BuildingTypeId, level: number): HTMLElement {
  const table = h('div.cmp-table');
  for (const s of statsFor(type, level)) {
    table.append(h('div.cmp-row', {}, statLabel(s), h('span.cmp-now', {}, formatStat(s))));
  }
  return table;
}

/** Bảng so sánh chỉ số cấp `from` và cấp `to`, tô xanh phần tăng. */
export function statCompare(type: BuildingTypeId, from: number, to: number): HTMLElement {
  const before = statsFor(type, from);
  const after = new Map(statsFor(type, to).map((s) => [s.key, s]));
  const table = h('div.cmp-table.compare');
  for (const s of before) {
    const n = after.get(s.key) ?? s;
    const delta = n.value - s.value;
    table.append(
      h(
        'div.cmp-row',
        { class: delta > 0 ? 'up' : undefined },
        statLabel(s),
        h('span.cmp-now', {}, formatStat(s)),
        h('span.cmp-arrow', { 'aria-hidden': 'true' }, '→'),
        h('span.cmp-next', {}, formatStat(n)),
        h('span.cmp-delta', {}, delta > 0 ? `+${formatNumber(delta)}` : ''),
      ),
    );
  }
  return table;
}

/** Danh sách điều kiện, kèm tiến độ hiện có / cần. */
export function requirementList(reqs: Pick<RequirementStatus, 'label' | 'met' | 'current' | 'target'>[]): HTMLElement | null {
  if (!reqs.length) return null;
  return h(
    'ul.req-list',
    {},
    ...reqs.map((r) =>
      h(
        'li.req',
        { class: r.met ? 'met' : 'unmet' },
        h('span.req-mark', {}, icon(r.met ? 'check' : 'lock')),
        h('span.req-label', {}, r.label),
        h('span.req-count', {}, `${formatNumber(Math.min(r.current, r.target))}/${formatNumber(r.target)}`),
      ),
    ),
  );
}

/**
 * Tiến trình trong bậc hiện tại: 5 ô cho 5 cấp của bậc, dòng "Còn N cấp đến Bậc X"
 * và ảnh xem trước ngoại hình bậc tiếp theo.
 */
export function tierTrack(type: BuildingTypeId, level: number, onOpenEvolution?: () => void): HTMLElement {
  const def = getDef(type);
  const lv = Math.max(1, level);
  const tier = tierOf(lv);
  const range = tierRange(tier);
  const maxTier = tierOf(def.maxLevel);
  const nextTier = tier + 1;
  const pips = h('div.tier-pips', { style: `--tier:${tierColor(tier).css}` });
  for (let l = range.from; l <= range.to; l++) {
    pips.append(h('span.pip', { class: l <= lv ? 'on' : undefined, title: `Cấp ${l}` }));
  }

  let caption: HTMLElement;
  let preview: HTMLElement | null = null;
  if (tier >= maxTier) {
    caption = h('div.track-caption', {}, lv >= def.maxLevel ? 'Đã đạt bậc cao nhất' : `Bậc cao nhất, còn ${def.maxLevel - lv} cấp đến cấp tối đa`);
  } else {
    const left = range.to + 1 - lv;
    caption = h(
      'div.track-caption',
      {},
      left === 1 ? 'Lần nâng cấp tới sẽ tiến hóa lên ' : `Còn ${left} cấp đến `,
      h('strong', { style: `color:${tierColor(nextTier).css}` }, tierLabel(nextTier)),
    );
    const art = hasTierArt(type, nextTier);
    preview = h(
      'button.tier-preview',
      {
        type: 'button',
        style: `--tier:${tierColor(nextTier).css}`,
        title: art ? `Xem trước ${tierLabel(nextTier)}` : `${tierLabel(nextTier)} chưa có tranh riêng`,
        'aria-label': `Xem các bậc tiến hóa của ${def.name}`,
      },
      h('img', { src: buildingThumb(type, range.to + 1), alt: '', draggable: 'false', class: art ? undefined : 'no-art' }),
      h('span.preview-tag', {}, tierLabel(nextTier)),
    );
    if (onOpenEvolution) preview.addEventListener('click', onOpenEvolution);
  }

  const head = h(
    'div.track-head',
    {},
    tierChip(tier),
    h('span.track-range', {}, `Cấp ${range.from} đến ${range.to}`),
    onOpenEvolution
      ? h('button.link-btn', { type: 'button', onclick: onOpenEvolution }, 'Xem tiến hóa')
      : null,
  );
  return h('div.tier-track', {}, h('div.track-main', {}, head, pips, caption), preview);
}

