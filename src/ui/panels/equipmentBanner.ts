import { ITEM_IDS, ITEM_MAX_STARS, ITEM_PITY, ITEM_PULL_COST, ITEMS, type ItemBannerCurrency, type ItemDef } from '../../config/equipment';
import { HEROES } from '../../config/heroes';
import { rarityOf } from '../../config/rarity';
import { game } from '../../core/GameContext';
import { itemRatePercent } from '../../systems/EquipmentManager';
import { formatNumber } from '../../utils/format';
import { button, costRow } from '../common';
import { h } from '../dom';
import { toast } from '../Toast';
import { itemCard } from '../wish/cards';
import { chestImage, playReveal } from '../wish/Reveal';

/** Hình trang bị. */
export function itemIcon(def: ItemDef, cls = 'itm-art'): HTMLElement {
  return h(`img.${cls}`, { src: def.icon, alt: def.name, draggable: 'false' });
}

const pct = (r: 1 | 2 | 3 | 4) => `${itemRatePercent(r).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

const RATE_NOTE: Record<1 | 2 | 3 | 4, string> = {
  1: '200–400 vàng, hoặc 300–600 gỗ/đá loại kia',
  2: '4–10 tri thức, hoặc 150–300 XP cho đội hình',
  3: `Trang bị Sử thi (${ITEM_IDS.filter((id) => ITEMS[id].rarity === 3).length} món)`,
  4: `Trang bị Huyền thoại (${ITEM_IDS.filter((id) => ITEMS[id].rarity === 4).length} món), chắc chắn ra sau ${ITEM_PITY} lượt`,
};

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
    playReveal(res.map(itemCard), {
      label: 'Kết quả Bảo Khố',
      chest: 'vault',
      again: { label: `Quay tiếp ${n}`, cost: eq.costOf(cur, n), ok: eq.canPull(cur, n), reason: `Không đủ ${cur === 'wood' ? 'gỗ' : 'đá'}`, run: () => pull(cur, n) },
      onClose: rerender,
    });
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
    h('div.sup-altar-chest', {}, h('img', { src: chestImage('vault'), alt: '', draggable: 'false' })),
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
