import { sfx } from '../../audio/Sfx';
import { rarityOf } from '../../config/rarity';
import {
  SUPPORT_HEROES,
  SUPPORT_IDS,
  SUPPORT_MAX_STARS,
  SUPPORT_PITY,
  SUPPORT_PULL_COST,
  type SupportBannerCurrency,
  type SupportHeroDef,
} from '../../config/supportHeroes';
import { game } from '../../core/GameContext';
import { supportRatePercent, type SupportPull } from '../../systems/SupportManager';
import { formatNumber } from '../../utils/format';
import { button, costRow, resourceIcon, rewardRow } from '../common';
import { h } from '../dom';
import { toast } from '../Toast';

/** Chân dung Hộ tướng (tranh tạm đổi màu bằng bộ lọc). */
export function supportPortrait(def: SupportHeroDef, cls = 'sup-art'): HTMLElement {
  return h(`img.${cls}`, { src: def.portrait, alt: def.name, draggable: 'false', style: def.artFilter ? `filter:${def.artFilter}` : undefined });
}

const pct = (r: 1 | 2 | 3 | 4) => `${supportRatePercent(r).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

const RATE_NOTE: Record<1 | 2 | 3 | 4, string> = {
  1: '200–400 vàng, hoặc 300–600 gỗ/đá loại kia',
  2: '4–10 tri thức, hoặc 150–300 XP cho đội hình',
  3: 'Hộ tướng Sử thi: Lôi Công hoặc Thanh Liên',
  4: `Hộ tướng Huyền thoại: Hắc Nha hoặc Pháp Minh, chắc chắn ra sau ${SUPPORT_PITY} lượt`,
};

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Thẻ kết quả một lượt (mặt trước). */
function pullFace(p: SupportPull): HTMLElement {
  const rar = rarityOf(p.rarity);
  let art: HTMLElement;
  let title: string | HTMLElement;
  let sub = '';
  if (p.kind === 'support') {
    const def = SUPPORT_HEROES[p.id];
    art = supportPortrait(def);
    title = def.name;
    sub = p.refund ? `Đã đủ ${SUPPORT_MAX_STARS} sao: đổi thành ${formatNumber(p.refund.gold ?? 0)} vàng` : p.isNew ? 'Hộ tướng mới!' : `Lên ${p.stars} sao`;
  } else if (p.kind === 'resources') {
    const type = (Object.keys(p.gain) as (keyof typeof p.gain)[])[0];
    art = resourceIcon(type, 'wish-res-art');
    title = rewardRow(p.gain);
  } else {
    art = h('img.wish-res-art', { src: 'assets/icons/avatar.png', alt: '', draggable: 'false' });
    title = `+${formatNumber(p.amount)} XP tướng`;
    sub = 'Chia cho đội hình';
  }
  return h(
    'div.sup-face',
    {},
    h('span.sup-rar', {}, rar.name),
    h('div.sup-face-art', {}, art),
    h('strong', {}, title),
    sub ? h('small', {}, sub) : null,
    p.kind === 'support' ? h('span.sup-stars', {}, '★'.repeat(p.stars)) : null,
  );
}

/**
 * Màn mở thẻ: tối màn hình, một luồng sáng theo màu bậc cao nhất, rồi lật từng thẻ.
 * Có Huyền thoại thì luồng sáng giả làm màu tím trước, rung, rồi bùng vàng (cảm giác "ra cái gì đó rất xịn").
 * Bấm để lật nhanh hết, bấm lần nữa để đóng.
 */
export function playSupportReveal(pulls: SupportPull[], onDone: () => void): void {
  const best = Math.max(...pulls.map((p) => p.rarity)) as 1 | 2 | 3 | 4;
  const fast = reduceMotion();
  const cards = pulls.map((p, i) =>
    h(
      'div.sup-card',
      { class: `r${p.rarity}`, style: `--i:${i};--rar:${rarityOf(p.rarity).css}` },
      h('div.sup-inner', {}, h('div.sup-back', {}, h('span', {}, '?')), pullFace(p)),
    ),
  );
  const orb = h('div.sup-orb', { class: best >= 4 ? 'fake' : undefined, style: `--rar:${rarityOf(best >= 4 ? 3 : best).css}` });
  const hint = h('p.sup-hint', {}, 'Bấm để lật nhanh');
  const overlay = h(
    'div.sup-reveal',
    { class: `best${best}`, role: 'dialog', 'aria-label': 'Kết quả Đài Hộ Tướng' },
    orb,
    h('div.sup-cards', { class: pulls.length > 1 ? 'many' : 'one' }, ...cards),
    hint,
  );
  document.body.appendChild(overlay);

  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, fast ? 0 : ms));
  let finished = false;
  const flip = (el: HTMLElement, p: SupportPull) => {
    if (el.classList.contains('open')) return;
    el.classList.add('open');
    if (p.rarity >= 4) sfx.fanfare();
    else if (p.rarity === 3) sfx.boom();
    else sfx.ui();
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach((t) => clearTimeout(t));
    cards.forEach((c, i) => flip(c, pulls[i]));
    overlay.classList.add('done');
    hint.textContent = 'Bấm để đóng';
  };

  // Nhịp: tụ sáng → (Huyền thoại: rung, đổi màu, bùng sáng) → thẻ bay ra → lật lần lượt, thẻ bậc cao lật sau cùng.
  sfx.charge(best >= 4 ? 1400 : 700);
  overlay.classList.add('charge');
  const burstAt = best >= 4 ? 1500 : 800;
  if (best >= 4) {
    at(900, () => overlay.classList.add('shake'));
    at(1300, () => orb.style.setProperty('--rar', rarityOf(4).css));
  }
  at(burstAt, () => {
    overlay.classList.remove('charge', 'shake');
    overlay.classList.add('burst');
    if (best >= 4 && !fast) overlay.animate?.([{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 500 });
  });
  const order = pulls.map((p, i) => ({ p, i })).sort((a, b) => a.p.rarity - b.p.rarity || a.i - b.i);
  order.forEach(({ p, i }, k) => {
    // Thẻ Huyền thoại chờ thêm một nhịp trước khi lật.
    const delay = burstAt + 450 + k * 170 + (p.rarity >= 4 ? 700 : p.rarity === 3 ? 250 : 0);
    if (p.rarity >= 4) at(delay - 600, () => cards[i].classList.add('tease'));
    at(delay, () => flip(cards[i], p));
  });
  const last = burstAt + 450 + order.length * 170 + 800;
  at(last, finish);

  overlay.addEventListener('click', () => {
    if (!finished) {
      finish();
      return;
    }
    overlay.classList.add('closing');
    window.setTimeout(() => overlay.remove(), fast ? 0 : 220);
    onDone();
  });
}

/** Tab Hộ tướng trong Giếng Ước: Đài Hộ Tướng (quay bằng gỗ hoặc đá) và danh sách Hộ tướng. */
export function renderSupportBanner(rerender: () => void): HTMLElement[] {
  const ctx = game();
  const sm = ctx.supports;
  const pull = (cur: SupportBannerCurrency, n: 1 | 10) => {
    const res = sm.pull(cur, n);
    if (!res) {
      toast(`Không đủ ${cur === 'wood' ? 'gỗ' : 'đá'}`, 'error');
      return;
    }
    playSupportReveal(res, rerender);
    for (const p of res) if (p.kind === 'support' && p.isNew) toast(`Hộ tướng mới: ${SUPPORT_HEROES[p.id].name}!`, 'success');
  };
  const pullBtn = (cur: SupportBannerCurrency, n: 1 | 10) =>
    button(h('span.wish-btn', {}, h('span', {}, `Quay ${n}`), costRow(sm.costOf(cur, n), ctx.resources.all, true)), {
      variant: n === 10 ? 'gold' : 'blue',
      disabled: !sm.canPull(cur, n),
      title: n === 10 ? 'Chắc chắn có ít nhất một Hộ tướng Sử thi' : undefined,
      onClick: () => pull(cur, n),
    });

  const altar = h(
    'section.sup-altar',
    {},
    h('div.sup-altar-glow', {}, h('span', {}, '✦')),
    h(
      'div.sup-altar-text',
      {},
      h('h3', {}, 'Đài Hộ Tướng'),
      h('p', {}, `Quay bằng gỗ hoặc đá, ${formatNumber(SUPPORT_PULL_COST)} mỗi lượt. Hộ tướng đứng sau Chủ tướng và tự tung chiêu khắc chế. Trùng thì lên sao, tối đa ${SUPPORT_MAX_STARS} sao.`),
      h('p.sup-pity', {}, 'Chắc chắn ra Huyền thoại sau ', h('strong', {}, `${sm.pityLeft()}`), ' lượt nữa'),
    ),
    h('div.sup-altar-actions', {}, h('div', {}, pullBtn('wood', 1), pullBtn('wood', 10)), h('div', {}, pullBtn('stone', 1), pullBtn('stone', 10))),
  );

  const rates = h(
    'section.wish-rates',
    {},
    h('h4', {}, 'Tỷ lệ mỗi lượt'),
    ...([4, 3, 2, 1] as const).map((r) =>
      h('div.wish-rate', { style: `--rar:${rarityOf(r).css}` }, h('strong.sup-rate-name', {}, rarityOf(r).name), h('span.wish-pct', {}, pct(r)), h('span', {}, RATE_NOTE[r])),
    ),
  );

  const slots = sm.slots();
  const list = h(
    'section.sup-list',
    {},
    h('h4', {}, `Hộ tướng (mang theo ${slots.filter(Boolean).length}/${slots.length})`),
    ...SUPPORT_IDS.map((id) => {
      const def = SUPPORT_HEROES[id];
      const stars = sm.stars(id);
      const on = slots.includes(id);
      const rar = rarityOf(def.rarity);
      return h(
        'article.sup-row',
        { class: stars ? (on ? 'owned on' : 'owned') : 'locked', style: `--rar:${rar.css};--sup:${def.color}` },
        supportPortrait(def, 'sup-row-art'),
        h(
          'div.sup-row-text',
          {},
          h('div.sup-row-head', {}, h('strong', {}, def.name), h('span.sup-tag', {}, rar.name), h('span.sup-role', {}, def.role), stars ? h('span.sup-stars', {}, '★'.repeat(stars)) : null),
          h('small', {}, `${def.title} · Khắc chế: ${def.counters}`),
          h('p', {}, h('b', {}, `${def.skill.name}. `), def.skill.desc),
        ),
        stars
          ? button(on ? 'Gỡ' : 'Mang theo', {
              variant: on ? 'ghost' : 'green',
              onClick: () => {
                sm.toggle(id);
                rerender();
              },
            })
          : h('span.sup-lock', {}, 'Chưa có'),
      );
    }),
  );

  return [altar, list, rates];
}
