import { sfx } from '../../audio/Sfx';
import { CIVS } from '../../config/civilizations';
import {
  FREE_SPIN_CORRECT,
  LEGENDARY_PITY,
  MARKET_OFFERS,
  RARITY_LABEL,
  SHARDS_TO_UNLOCK,
  WISH_BOXES,
  type WishBoxId,
  type WishRarity,
} from '../../config/gacha';
import { HEROES } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { rarityPercent, wishHeroPool, type WishResult } from '../../systems/GachaManager';
import { formatNumber } from '../../utils/format';
import { button, costRow, resourceIcon, rewardRow } from '../common';
import { h } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';
import { renderEquipmentBanner } from './equipmentBanner';

type WishTab = 'wish' | 'equipment' | 'market';
let activeTab: WishTab = 'wish';

const RARITIES: WishRarity[] = ['legendary', 'epic', 'rare', 'common'];

const RARITY_NOTE: Record<WishRarity, string> = {
  common: '200–500 vàng, hoặc 100–200 gỗ/đá loại kia',
  rare: '3–8 tri thức, hoặc 100–300 XP cho đội hình',
  epic: '5–10 mảnh tướng, hoặc 2.000 vàng',
  legendary: `Trọn một tướng (${SHARDS_TO_UNLOCK} mảnh), chắc chắn ra sau ${LEGENDARY_PITY} lượt`,
};

const percent = (r: WishRarity) => `${rarityPercent(r).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

/** Thẻ kết quả của một lượt quay. */
function resultCard(r: WishResult, index: number): HTMLElement {
  const rw = r.reward;
  let art: HTMLElement;
  let title: string | HTMLElement;
  let sub = '';
  if (rw.kind === 'resources') {
    const type = (Object.keys(rw.gain) as (keyof typeof rw.gain)[])[0];
    art = resourceIcon(type, 'wish-res-art');
    title = rewardRow(rw.gain);
  } else if (rw.kind === 'heroXp') {
    art = h('img.wish-res-art', { src: 'assets/icons/avatar.png', alt: '', draggable: 'false' });
    title = `+${formatNumber(rw.amount)} XP tướng`;
    sub = 'Chia cho đội hình';
  } else {
    const def = HEROES[rw.hero];
    art = h('img.wish-hero-art', { src: def.portrait(1), alt: def.name, draggable: 'false' });
    title = `${rw.amount} mảnh ${def.name}`;
    sub = rw.unlocked
      ? 'Mở khoá tướng mới!'
      : rw.xp
        ? `Đã có tướng: đổi thành ${formatNumber(rw.xp)} XP`
        : `${game().gacha.shards(rw.hero)}/${SHARDS_TO_UNLOCK} mảnh`;
  }
  return h(
    'div.wish-result',
    { class: `r-${r.rarity}`, style: `--i:${index}` },
    h('span.wish-rarity', {}, RARITY_LABEL[r.rarity]),
    h('div.wish-result-art', {}, art),
    h('div.wish-result-title', {}, title),
    sub ? h('small', {}, sub) : null,
  );
}

/** Giếng Ước: quay thưởng bằng gỗ hoặc đá, và Chợ đổi tài nguyên. */
export function openWish(tab?: WishTab): void {
  if (tab) activeTab = tab;
  const ctx = game();
  const root = h('div.wish-hall');
  const offs: (() => void)[] = [];
  let lastResults: WishResult[] = [];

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

  const afterSpin = (res: WishResult[] | null, fail?: string) => {
    if (!res) {
      toast(fail ?? 'Chưa quay được', 'error');
      return;
    }
    lastResults = res;
    sfx.ui();
    const unlocked = res.filter((r) => r.reward.kind === 'shards' && r.reward.unlocked);
    for (const r of unlocked) if (r.reward.kind === 'shards') toast(`Mở khoá tướng ${HEROES[r.reward.hero].name}!`, 'success');
    if (res.some((r) => r.rarity === 'legendary')) toast('Huyền thoại! Một tướng đã về với bạn.', 'success');
    render();
  };

  const boxCard = (id: WishBoxId) => {
    const box = WISH_BOXES[id];
    const one = ctx.gacha.check(id, 1);
    const ten = ctx.gacha.check(id, 10);
    const free = ctx.gacha.freeAvailable();
    return h(
      'article.wish-box',
      { class: `box-${id}` },
      box.featured
        ? h('div.wish-chest.featured', {}, h('img', { src: HEROES[box.featured].portrait(1), alt: HEROES[box.featured].name, draggable: 'false' }))
        : h('div.wish-chest', {}, resourceIcon(id, 'wish-chest-icon')),
      h('h3', {}, box.name),
      h('p', {}, box.note),
      h(
        'div.wish-box-actions',
        {},
        free
          ? button('Quay miễn phí', { variant: 'green', onClick: () => afterSpin(ctx.gacha.spinFree(id)) })
          : null,
        button(h('span.wish-btn', {}, h('span', {}, 'Quay 1'), costRow(one.cost, ctx.resources.all, true)), {
          variant: 'blue',
          disabled: !one.ok,
          title: one.reason,
          onClick: () => afterSpin(ctx.gacha.spin(id, 1), ctx.gacha.check(id, 1).reason),
        }),
        button(h('span.wish-btn', {}, h('span', {}, 'Quay 10'), costRow(ten.cost, ctx.resources.all, true)), {
          variant: 'gold',
          disabled: !ten.ok,
          title: ten.reason ?? 'Chắc chắn có ít nhất một món Sử thi',
          onClick: () => afterSpin(ctx.gacha.spin(id, 10), ctx.gacha.check(id, 10).reason),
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
      h('span', {}, 'Rương Vàng: chắc chắn ra Megumi sau ', h('strong', {}, `${ctx.gacha.pityLeft('gold')}`), ' lượt nữa'),
    );

    const results = lastResults.length
      ? h('section.wish-results', {}, ...lastResults.map(resultCard))
      : h('p.wish-empty', {}, 'Chọn một rương để quay. Một lượt 1.000, mười lượt 10.000 và chắc chắn có ít nhất một món Sử thi.');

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
      h('h4', {}, `Mảnh tướng (đủ ${SHARDS_TO_UNLOCK} mảnh để mở)`),
      h(
        'div.wish-shard-grid',
        {},
        ...wishHeroPool().map((id) => {
          const def = HEROES[id];
          const owned = !!ctx.heroes.get(id);
          const n = ctx.gacha.shards(id);
          return h(
            'div.wish-shard',
            { class: owned ? 'owned' : undefined, style: `--civ:${CIVS[def.civ].color}` },
            h('img', { src: def.portrait(1), alt: '', draggable: 'false' }),
            h(
              'div',
              {},
              h('strong', {}, def.name),
              h('small', {}, CIVS[def.civ].name),
              owned
                ? h('span.wish-owned', {}, 'Đã có, mảnh đổi thành XP')
                : h('div.wish-bar', {}, h('i', { style: `width:${(n / SHARDS_TO_UNLOCK) * 100}%` }), h('span', {}, `${n}/${SHARDS_TO_UNLOCK}`)),
            ),
          );
        }),
      ),
    );

    return [status, h('div.wish-boxes', {}, boxCard('gold'), boxCard('wood'), boxCard('stone')), results, h('div.wish-info', {}, rates, shards)];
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
  // Kết quả đang hiện không bị vẽ lại theo tài nguyên để hiệu ứng lật thẻ chạy một lần.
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
