import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { STAR_BITS, starGoals } from '../../config/campaignStars';
import { RESOURCE_INFO } from '../../config/resources';
import { RESOURCE_TYPES, type Resources } from '../../core/types';
import { readyChests } from '../../systems/campaignStars';
import { formatNumber } from '../../utils/format';
import { resourceIcon } from '../common';
import { h } from '../dom';

/**
 * Bảng kết quả dùng chung cho mọi trận: huy hiệu thắng thua, ba sao của Vượt ải, phần thưởng đếm lên và các nút.
 * Các nút bấm được ngay, không phải chờ hiệu ứng.
 */
export interface ResultReward {
  label: string;
  resources?: Partial<Resources>;
}

/** Vượt ải ghi số ải ở `id` để tra ba mốc. Chế độ khác tự ghi ba mốc vào `goals`. */
export type ResultStars = { mask: number; fresh: number } & ({ id: number; goals?: undefined } | { goals: readonly string[] });

export interface ResultCardSpec {
  tone: 'victory' | 'defeat' | 'timeout' | 'aborted';
  title: string;
  note: string;
  /** Ba sao của trận: các mốc đã có và các mốc vừa đạt lần đầu ở trận này. */
  stars?: ResultStars | null;
  reward?: ResultReward | null;
  stats: ([label: string, value: string] | null)[];
  /** Phần riêng của chế độ (danh sách dài), nằm dưới hàng nút để nút luôn thấy ngay. */
  extra?: HTMLElement | null;
  foot?: string | null;
  banner?: HTMLElement | null;
  actions: (HTMLElement | null)[];
}

/** Mốc bắt đầu từng phần (ms), khớp `animation-delay` trong result.css. */
const STAR_AT = 420;
const STAR_GAP = 230;
const COUNT_AT = 520;
const COUNT_MS = 700;

/** Số chạy từ 0 lên. Mốc cuối đặt bằng hẹn giờ nên số luôn đúng cả khi thẻ trình duyệt bị ẩn. */
function countUp(el: HTMLElement, value: number, delay: number): void {
  const text = (n: number) => `+${formatNumber(n)}`;
  el.textContent = text(0);
  const start = performance.now() + delay;
  const step = (now: number) => {
    if (!el.isConnected || el.dataset.done) return;
    const k = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
    el.textContent = text(value * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  window.setTimeout(() => {
    el.dataset.done = '1';
    el.textContent = text(value);
  }, delay + COUNT_MS);
}

/** Phần thưởng của trận. Tách riêng vì Đấu người chơi chờ máy chủ ghi xong mới biết thưởng. */
export function rewardBlock(reward: ResultReward, delay = COUNT_AT): HTMLElement {
  const calm = fightSettings().reducedFx;
  const chips = RESOURCE_TYPES.filter((t) => reward.resources?.[t]).map((t) => {
    const value = reward.resources![t]!;
    const b = h('b', {}, `+${formatNumber(value)}`);
    if (!calm) countUp(b, value, delay);
    return h('span.r-chip', { title: RESOURCE_INFO[t].name }, resourceIcon(t, 'r-chip-icon'), b);
  });
  return h('div.d-reward', {}, h('span', {}, reward.label), chips.length ? h('div.r-chips', {}, ...chips) : null);
}

function starBlock(s: ResultStars, calm: boolean): HTMLElement {
  const goals = s.goals ?? starGoals(s.id);
  const chests = s.goals ? 0 : readyChests();
  let order = 0;
  const items = STAR_BITS.map((bit, i) => {
    const got = !!(s.mask & bit);
    const at = STAR_AT + order * STAR_GAP;
    if (got) {
      if (!calm) window.setTimeout((n: number) => sfx.star(n), at + 90, order);
      order++;
    }
    return h(
      'li',
      { class: [got ? 'got' : '', s.fresh & bit ? 'fresh' : ''].join(' ').trim() || undefined, style: `--at:${at}ms` },
      h('span.star', { class: got ? 'on' : undefined, 'aria-hidden': 'true' }),
      h('span', {}, goals[i], h('span.sr-only', {}, got ? ' (đã đạt)' : ' (chưa đạt)')),
    );
  });
  return h(
    'div.r-star-box',
    {},
    h('ul.r-stars', {}, ...items),
    chests ? h('p.r-chest', {}, h('img', { src: 'assets/result/chest_closed.webp', alt: '' }), chests > 1 ? `${chests} rương đang chờ mở ở bản đồ` : 'Một rương đang chờ mở ở bản đồ') : null,
  );
}

export function resultCard(s: ResultCardSpec): HTMLElement {
  const calm = fightSettings().reducedFx;
  const win = s.tone === 'victory';
  return h(
    'div.a-result-card.frame',
    { class: `${s.tone}${calm ? ' calm' : ''}` },
    // Hai nhóm này chỉ thành hai cột ở điện thoại xoay ngang; các cỡ khác xếp dọc như một khối (result.css).
    h(
      'div.r-head',
      {},
      h(
        'div.r-crest',
        { 'aria-hidden': 'true' },
        win ? h('i.r-rays') : null,
        h('img', { src: `assets/result/crest_${win ? 'win' : 'lose'}.webp`, alt: '', draggable: 'false' }),
      ),
      h('h2', {}, s.title),
      h('p.r-lead', {}, s.note),
      s.stars ? starBlock(s.stars, calm) : null,
    ),
    h(
      'div.r-body',
      {},
      s.reward ? rewardBlock(s.reward) : null,
      h('dl.r-stats', {}, ...s.stats.map((v) => (v ? h('div.r-stat', {}, h('dt', {}, v[0]), h('dd', {}, v[1])) : null))),
      s.foot ? h('p.r-note', {}, s.foot) : null,
      s.banner ?? null,
    ),
    h('div.r-actions', {}, ...s.actions),
    s.extra ?? null,
  );
}
