import { CIVS } from '../../config/civilizations';
import {
  FREE_SPIN_CORRECT,
  LEGENDARY_PITY,
  MARKET_OFFERS,
  MYTHIC_PITY,
  RARITY_LABEL,
  shardsToUnlock,
  WISH_BOXES,
  XP_PER_SHARD,
  type WishBoxId,
  type WishRarity,
} from '../../config/gacha';
import { heroFullArt } from '../../config/heroArt';
import { HEROES, rarityOfHero, type HeroId } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { rarityPercent, wishHeroPool } from '../../systems/GachaManager';
import { formatNumber } from '../../utils/format';
import { button, costRow, rewardRow } from '../common';
import { h } from '../dom';
import { showHeroJoin } from '../heroes/HeroJoin';
import { openModal } from '../Modal';
import { toast } from '../Toast';
import { wishCard } from '../wish/cards';
import { chestImage, playReveal } from '../wish/Reveal';
import { renderEquipmentBanner } from './equipmentBanner';

type WishTab = 'wish' | 'equipment' | 'market';
let activeTab: WishTab = 'wish';

const RARITIES: WishRarity[] = ['mythic', 'legendary', 'epic', 'rare', 'common'];

const RARITY_NOTE: Record<WishRarity, string> = {
  common: '200–500 vàng, hoặc 100–200 gỗ/đá loại kia',
  rare: '3–8 tri thức, hoặc 100–300 XP cho đội hình',
  epic: '5–10 mảnh tướng, hoặc 2.000 vàng',
  legendary: `Trọn một tướng, chắc chắn ra sau ${LEGENDARY_PITY} lượt`,
  mythic: `${HEROES[WISH_BOXES.gold.mythic!].name}, chỉ có ở Rương Vàng, chắc chắn ra sau ${formatNumber(MYTHIC_PITY)} lượt`,
};

const percent = (r: WishRarity) => `${rarityPercent(r, 'gold').toLocaleString('vi-VN', { maximumFractionDigits: r === 'mythic' ? 3 : 2 })}%`;

/** Giếng Ước: quay thưởng bằng gỗ hoặc đá, và Chợ đổi tài nguyên. */
export function openWish(tab?: WishTab): void {
  if (tab) activeTab = tab;
  const ctx = game();
  const root = h('div.wish-hall');
  const offs: (() => void)[] = [];

  const tabBtn = (id: WishTab, label: string) =>
    h(
      'button.tab',
      {
        type: 'button',
        role: 'tab',
        class: activeTab === id ? 'active' : undefined,
        'aria-selected': String(activeTab === id),
        onclick: () => {
          activeTab = id;
          render();
        },
      },
      label,
    );

  /** Quay rồi mở màn thưởng. Nút "Quay tiếp" ở màn đó gọi lại chính hàm này. */
  const spin = (id: WishBoxId, count: 1 | 10, free = false) => {
    const res = free ? ctx.gacha.spinFree(id) : ctx.gacha.spin(id, count);
    if (!res) {
      toast(ctx.gacha.check(id, count).reason ?? 'Chưa quay được', 'error');
      return;
    }
    render();
    const joined = res.flatMap((r) => (r.reward.kind === 'shards' && r.reward.unlocked ? [r.reward.hero] : []));
    const next = ctx.gacha.check(id, count);
    playReveal(res.map(wishCard), {
      label: `Kết quả ${WISH_BOXES[id].name}`,
      chest: id,
      again: { label: `Quay tiếp ${count}`, cost: next.cost, ok: next.ok, reason: next.reason, run: () => spin(id, count) },
      onShown: joined.length ? () => introduce(joined) : undefined,
      onClose: render,
    });
  };

  /** Ra mắt lần lượt từng tướng vừa mở khoá. */
  const introduce = async (ids: HeroId[]) => {
    for (const id of ids) await showHeroJoin(id);
  };

  /** Một tướng riêng của Rương Vàng: tỷ lệ mỗi lượt và số lượt nữa thì chắc chắn ra. */
  const prize = (id: HeroId, r: WishRarity, left: number) =>
    h(
      'li.wish-prize',
      { class: `r-${r}` },
      h('img', { src: HEROES[id].portrait(1), alt: '', draggable: 'false' }),
      h(
        'div',
        {},
        h('strong', {}, HEROES[id].name, h('i', {}, `${RARITY_LABEL[r]} ${percent(r)}`)),
        ctx.heroes.get(id)
          ? h('small', {}, `Đã có. Ra lần nữa thì đổi thành ${formatNumber(shardsToUnlock(id) * XP_PER_SHARD)} XP`)
          : h('small', {}, 'Chắc chắn ra sau ', h('b', {}, formatNumber(left)), ' lượt nữa'),
      ),
    );

  const boxCard = (id: WishBoxId) => {
    const box = WISH_BOXES[id];
    const one = ctx.gacha.check(id, 1);
    const ten = ctx.gacha.check(id, 10);
    const free = ctx.gacha.freeAvailable();
    return h(
      'article.wish-box',
      { class: `box-${id}` },
      box.mythic && box.featured
        ? h('div.wish-banner', {}, ...[box.mythic, box.featured].map((hero) => h('img', { src: heroFullArt(hero), alt: HEROES[hero].name, draggable: 'false' })))
        : h('div.wish-chest', {}, h('img', { src: chestImage(id), alt: '', draggable: 'false' })),
      h('h3', {}, box.name),
      h('p', {}, box.note),
      box.mythic && box.featured
        ? h('ul.wish-prizes', {}, prize(box.mythic, 'mythic', ctx.gacha.mythicPityLeft()), prize(box.featured, 'legendary', ctx.gacha.pityLeft(id)))
        : null,
      h(
        'div.wish-box-actions',
        {},
        free
          ? button('Quay miễn phí', { variant: 'green', onClick: () => spin(id, 1, true) })
          : null,
        button(h('span.wish-btn', {}, h('span', {}, 'Quay 1'), costRow(one.cost, ctx.resources.all, true)), {
          variant: 'blue',
          disabled: !one.ok,
          title: one.reason,
          onClick: () => spin(id, 1),
        }),
        button(h('span.wish-btn', {}, h('span', {}, 'Quay 10'), costRow(ten.cost, ctx.resources.all, true)), {
          variant: 'gold',
          disabled: !ten.ok,
          title: ten.reason ?? 'Chắc chắn có ít nhất một món Sử thi',
          onClick: () => spin(id, 10),
        }),
      ),
    );
  };

  const renderWish = () => {
    const correct = Math.min(FREE_SPIN_CORRECT, ctx.gacha.correctToday());
    const freeText = ctx.gacha.freeUsedToday()
      ? 'Đã dùng lượt miễn phí hôm nay'
      : ctx.gacha.freeAvailable()
        ? 'Có 1 lượt miễn phí!'
        : `Lượt miễn phí: trả lời đúng ${correct}/${FREE_SPIN_CORRECT} câu hôm nay`;
    const status = h(
      'div.wish-status',
      {},
      h('span', {}, `Hôm nay đã quay `, h('strong', {}, `${ctx.gacha.spinsTodayCount()}`), ' lượt, không giới hạn'),
      h('span', { class: ctx.gacha.freeAvailable() ? 'wish-free on' : 'wish-free' }, freeText),
      h('span', {}, 'Rương Gỗ, Đá: chắc chắn ra Huyền thoại sau ', h('strong', {}, `${ctx.gacha.pityLeft('wood')}`), ' lượt nữa'),
    );

    const note = h('p.wish-empty', {}, 'Một lượt 1.000, mười lượt 10.000 và chắc chắn có ít nhất một món Sử thi.');

    const rates = h(
      'section.wish-rates',
      {},
      h('h4', {}, 'Tỷ lệ mỗi lượt'),
      ...RARITIES.map((r) =>
        h('div.wish-rate', { class: `r-${r}` }, h('strong', {}, RARITY_LABEL[r]), h('span.wish-pct', {}, percent(r)), h('span', {}, RARITY_NOTE[r])),
      ),
    );

    // Mảnh tướng: mọi phe, trừ tướng độc quyền. Tướng đã có thì mảnh đổi thành XP.
    const shards = h(
      'section.wish-shards',
      {},
      h('h4', {}, 'Mảnh tướng (đủ mảnh thì mở)'),
      h(
        'div.wish-shard-grid',
        {},
        ...wishHeroPool().map((id) => {
          const def = HEROES[id];
          const owned = !!ctx.heroes.get(id);
          const n = ctx.gacha.shards(id);
          const need = shardsToUnlock(id);
          return h(
            'div.wish-shard',
            { class: owned ? 'owned' : undefined, style: `--civ:${CIVS[def.civ].color}` },
            h('img', { src: def.portrait(1), alt: '', draggable: 'false' }),
            h(
              'div',
              {},
              h('strong', {}, def.name),
              h('small', {}, CIVS[def.civ].name, def.rank ? h('i', { style: `color:${rarityOfHero(id, 1).css}` }, rarityOfHero(id, 1).name) : null),
              owned
                ? h('span.wish-owned', {}, 'Đã có, mảnh đổi thành XP')
                : h('div.wish-bar', {}, h('i', { style: `width:${(n / need) * 100}%` }), h('span', {}, `${n}/${need}`)),
            ),
          );
        }),
      ),
    );

    return [status, h('div.wish-boxes', {}, boxCard('gold'), boxCard('wood'), boxCard('stone')), note, h('div.wish-info', {}, rates, shards)];
  };

  const renderMarket = () => [
    h('p.wish-empty', {}, 'Đổi gỗ và đá dư lấy vàng, đổi vàng lấy gỗ và đá, hoặc đổi qua lại giữa gỗ và đá. Tỷ giá cố định.'),
    h(
      'div.market-list',
      {},
      ...MARKET_OFFERS.map((o) => {
        const max = ctx.gacha.maxTrades(o.id);
        const trade = (times: number) => {
          if (ctx.gacha.trade(o.id, times)) toast(`Đã đổi ${times} lần`, 'success');
          else toast('Không đủ tài nguyên', 'error');
        };
        return h(
          'div.market-row',
          {},
          h('div.market-deal', {}, costRow(o.give, ctx.resources.all), h('span.market-arrow', {}, '→'), rewardRow(o.get)),
          h(
            'div.market-actions',
            {},
            button('Đổi 1', { variant: 'blue', disabled: max < 1, onClick: () => trade(1) }),
            button('Đổi 10', { variant: 'blue', disabled: max < 10, onClick: () => trade(10) }),
            button(max > 0 ? `Tối đa (${formatNumber(max)})` : 'Tối đa', {
              variant: 'gold',
              disabled: max < 1,
              onClick: () => trade(ctx.gacha.maxTrades(o.id)),
            }),
          ),
        );
      }),
    ),
  ];

  const render = () => {
    root.replaceChildren(
      h('div.tabs', { role: 'tablist' }, tabBtn('wish', 'Quay thưởng'), tabBtn('equipment', 'Trang bị'), tabBtn('market', 'Chợ đổi')),
      ...(activeTab === 'wish' ? renderWish() : activeTab === 'equipment' ? renderEquipmentBanner(render) : renderMarket()),
    );
  };

  openModal({
    title: 'Giếng Ước',
    subtitle: 'Dùng vàng, gỗ hoặc đá để quay thưởng và trang bị, hoặc đổi tài nguyên ở chợ',
    className: 'modal-wish',
    onClose: () => offs.forEach((off) => off()),
    content: () => root,
  });
  render();
  // Tải trước hình rương để màn mở thưởng không phải chờ.
  for (const c of ['wood', 'stone', 'gold', 'vault'] as const) for (const open of [false, true]) new Image().src = chestImage(c, open);
  offs.push(
    bus.on('resources:changed', () => {
      if (activeTab === 'wish') refreshButtonsOnly();
      else render();
    }),
    bus.on('quest:changed', () => activeTab === 'wish' && refreshButtonsOnly()),
  );

  function refreshButtonsOnly() {
    const boxes = root.querySelector('.wish-boxes');
    const status = root.querySelector('.wish-status');
    if (!boxes || !status) return;
    const [newStatus, newBoxes] = renderWish();
    status.replaceWith(newStatus);
    boxes.replaceWith(newBoxes);
  }
}
