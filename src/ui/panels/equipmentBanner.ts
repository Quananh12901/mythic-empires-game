import { sfx } from '../../audio/Sfx';
import { ITEM_IDS, ITEM_MAX_STARS, ITEM_PITY, ITEM_PULL_COST, ITEMS, type ItemBannerCurrency, type ItemDef } from '../../config/equipment';
import { HEROES } from '../../config/heroes';
import { rarityOf } from '../../config/rarity';
import { game } from '../../core/GameContext';
import { itemRatePercent, type ItemPull } from '../../systems/EquipmentManager';
import { formatNumber } from '../../utils/format';
import { button, costRow, resourceIcon, rewardRow } from '../common';
import { h } from '../dom';
import { toast } from '../Toast';

/** Hình trang bị (hình tạm đổi màu bằng bộ lọc). */
export function itemIcon(def: ItemDef, cls = 'itm-art'): HTMLElement {
  return h(`img.${cls}`, { src: def.icon, alt: def.name, draggable: 'false', style: def.artFilter ? `filter:${def.artFilter}` : undefined });
}

const pct = (r: 1 | 2 | 3 | 4) => `${itemRatePercent(r).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

const RATE_NOTE: Record<1 | 2 | 3 | 4, string> = {
  1: '200–400 vàng, hoặc 300–600 gỗ/đá loại kia',
  2: '4–10 tri thức, hoặc 150–300 XP cho đội hình',
  3: `Trang bị Sử thi (${ITEM_IDS.filter((id) => ITEMS[id].rarity === 3).length} món)`,
  4: `Trang bị Huyền thoại (${ITEM_IDS.filter((id) => ITEMS[id].rarity === 4).length} món), chắc chắn ra sau ${ITEM_PITY} lượt`,
};

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Mặt trước thẻ kết quả một lượt. */
function pullFace(p: ItemPull): HTMLElement {
  const rar = rarityOf(p.rarity);
  let art: HTMLElement;
  let title: string | HTMLElement;
  let sub = '';
  if (p.kind === 'item') {
    const def = ITEMS[p.id];
    art = itemIcon(def);
    title = def.name;
    sub = p.refund ? `Đã đủ ${ITEM_MAX_STARS} sao: đổi thành ${formatNumber(p.refund.gold ?? 0)} vàng` : p.isNew ? 'Trang bị mới!' : `Lên ${p.stars} sao`;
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
    p.kind === 'item' ? h('span.sup-stars', {}, '★'.repeat(p.stars)) : null,
  );
}

/**
 * Màn mở thẻ: tối màn hình, một luồng sáng theo màu bậc cao nhất, rồi lật từng thẻ.
 * Có Huyền thoại thì luồng sáng giả làm màu tím trước, rung, rồi bùng vàng (cảm giác "ra cái gì đó rất xịn").
 * Bấm để lật nhanh hết, bấm lần nữa để đóng.
 */
export function playItemReveal(pulls: ItemPull[], onDone: () => void): void {
  const best = Math.max(...pulls.map((p) => p.rarity)) as 1 | 2 | 3 | 4;
  const fast = reduceMotion();
  const cards = pulls.map((p, i) =>
    h(
      'div.sup-card',
      { class: `r${p.rarity}`, style: `--i:${i};--rar:${rarityOf(p.rarity).css}` },
      h('div.sup-inner', {}, h('div.sup-back', {}, h('span', {}, '?')), pullFace(p)),
    ),
  );
  const orb = h('div.sup-orb', { style: `--rar:${rarityOf(best >= 4 ? 3 : best).css}` });
  const hint = h('p.sup-hint', {}, 'Bấm để lật nhanh');
  const overlay = h(
    'div.sup-reveal',
    { class: `best${best}`, role: 'dialog', 'aria-label': 'Kết quả Bảo Khố' },
    orb,
    h('div.sup-cards', { class: pulls.length > 1 ? 'many' : 'one' }, ...cards),
    hint,
  );
  document.body.appendChild(overlay);

  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, fast ? 0 : ms));
  let finished = false;
  const flip = (el: HTMLElement, p: ItemPull) => {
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
    // Thẻ Huyền thoại rung một nhịp rồi mới lật.
    const delay = burstAt + 450 + k * 170 + (p.rarity >= 4 ? 700 : p.rarity === 3 ? 250 : 0);
    if (p.rarity >= 4) at(delay - 600, () => cards[i].classList.add('tease'));
    at(delay, () => flip(cards[i], p));
  });
  at(burstAt + 450 + order.length * 170 + 800, finish);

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

/** Tab Trang bị trong Giếng Ước: Bảo Khố (quay bằng gỗ hoặc đá) và danh sách trang bị. */
export function renderEquipmentBanner(rerender: () => void): HTMLElement[] {
  const ctx = game();
  const eq = ctx.equipment;
  const pull = (cur: ItemBannerCurrency, n: 1 | 10) => {
    const res = eq.pull(cur, n);
    if (!res) {
      toast(`Không đủ ${cur === 'wood' ? 'gỗ' : 'đá'}`, 'error');
      return;
    }
    playItemReveal(res, rerender);
    for (const p of res) if (p.kind === 'item' && p.isNew) toast(`Trang bị mới: ${ITEMS[p.id].name}!`, 'success');
  };
  const pullBtn = (cur: ItemBannerCurrency, n: 1 | 10) =>
    button(h('span.wish-btn', {}, h('span', {}, `Quay ${n}`), costRow(eq.costOf(cur, n), ctx.resources.all, true)), {
      variant: n === 10 ? 'gold' : 'blue',
      disabled: !eq.canPull(cur, n),
      title: n === 10 ? 'Chắc chắn có ít nhất một trang bị Sử thi' : undefined,
      onClick: () => pull(cur, n),
    });

  const altar = h(
    'section.sup-altar',
    {},
    h('div.sup-altar-glow', {}, h('span', {}, '✦')),
    h(
      'div.sup-altar-text',
      {},
      h('h3', {}, 'Bảo Khố'),
      h(
        'p',
        {},
        `Quay bằng gỗ hoặc đá, ${formatNumber(ITEM_PULL_COST)} mỗi lượt. Mỗi trang bị mang một chiêu đặc biệt, gắn cho một tướng ở Đại sảnh tướng. Chủ tướng bấm để dùng, Phó tướng tự dùng. Trùng thì lên sao, tối đa ${ITEM_MAX_STARS} sao.`,
      ),
      h('p.sup-pity', {}, 'Chắc chắn ra Huyền thoại sau ', h('strong', {}, `${eq.pityLeft()}`), ' lượt nữa'),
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

  const list = h(
    'section.sup-list',
    {},
    h('h4', {}, `Trang bị (có ${eq.owned().length}/${ITEM_IDS.length})`),
    ...ITEM_IDS.map((id) => {
      const def = ITEMS[id];
      const stars = eq.stars(id);
      const holder = eq.holderOf(id);
      const rar = rarityOf(def.rarity);
      return h(
        'article.sup-row',
        { class: stars ? (holder ? 'owned on' : 'owned') : 'locked', style: `--rar:${rar.css};--sup:${def.color}` },
        itemIcon(def, 'sup-row-art'),
        h(
          'div.sup-row-text',
          {},
          h(
            'div.sup-row-head',
            {},
            h('strong', {}, def.name),
            h('span.sup-tag', {}, rar.name),
            stars ? h('span.sup-stars', {}, '★'.repeat(stars)) : null,
          ),
          h('small', {}, `Khắc chế: ${def.counters}`),
          h('p', {}, h('b', {}, `${def.skill}. `), def.desc),
        ),
        h('span.sup-lock', {}, stars ? (holder ? `Đang gắn: ${HEROES[holder].name}` : 'Chưa gắn') : 'Chưa có'),
      );
    }),
  );

  return [altar, list, rates];
}
