import { GUIDE_TABS, STARTER_STEPS, type GuideItem, type GuideProgress, type GuideTab, type GuideTarget } from '../../config/guide';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { adventureBest } from '../../systems/DailyQuestManager';
import { button } from '../common';
import { h, icon } from '../dom';
import { closeAllModals, openModal } from '../Modal';
import { openArmy } from './ArmyPanel';
import { openCampaign } from './CampaignPanel';
import { openHeroes } from './HeroPanel';
import { openLearning } from './LearningPanel';
import { openShop } from './ShopPanel';
import { openWish } from './WishPanel';

/** Thẻ đang xem, giữ trong phiên. */
let lastTab: GuideTab['id'] = 'start';

export function guideProgress(): GuideProgress {
  const ctx = game();
  return {
    correct: ctx.data.learning.correct,
    houses: ctx.buildings.count('house'),
    townhallLevel: ctx.buildings.townhallLevel(),
    bestHeroLevel: Math.max(0, ...ctx.heroes.owned().map((id) => ctx.heroes.level(id))),
    bestStage: adventureBest(),
    heldTiles: ctx.territory.heldCount,
  };
}

/** Đóng hướng dẫn (và bảng Hồ sơ phía dưới nếu có) rồi mở nơi cần tới. */
export function goToGuideTarget(target: GuideTarget): void {
  closeAllModals();
  switch (target) {
    case 'learning':
      return openLearning();
    case 'shop':
      return openShop();
    case 'heroes':
      return openHeroes();
    case 'army':
      return openArmy();
    case 'wish':
      return openWish();
    case 'townhall': {
      const hall = game().buildings.list().find((b) => b.type === 'townhall');
      if (hall) bus.emit('ui:focusBuilding', { id: hall.id });
      return;
    }
    default:
      return openCampaign(target);
  }
}

/** Bảng Hướng dẫn chơi. Nội dung nằm ở src/config/guide.ts. */
export function openGuide(): void {
  openModal({
    title: 'Hướng dẫn chơi',
    className: 'modal-guide',
    content: (m) => {
      const root = h('div.guide');
      const render = () => {
        const tab = GUIDE_TABS.find((t) => t.id === lastTab) ?? GUIDE_TABS[0];
        root.replaceChildren(
          h(
            'nav.tabs.guide-tabs',
            { role: 'tablist', 'aria-label': 'Mục hướng dẫn' },
            ...GUIDE_TABS.map((t) =>
              h(
                'button.tab',
                {
                  type: 'button',
                  role: 'tab',
                  class: t === tab ? 'active' : undefined,
                  'aria-selected': String(t === tab),
                  onclick: () => {
                    lastTab = t.id;
                    render();
                    m.body.scrollTop = 0;
                    root.querySelector<HTMLElement>('.tab.active')?.focus();
                  },
                },
                t.label,
              ),
            ),
          ),
          h('p.guide-intro', {}, tab.intro),
          ...(tab.id === 'start' ? [starterList()] : []),
          ...(tab.items ? [h('ul.guide-list', {}, ...tab.items.map(itemRow))] : []),
          ...(tab.controls ?? []).map(controlTable),
        );
      };
      render();
      return root;
    },
  });
}

function starterList(): HTMLElement {
  const p = guideProgress();
  const next = STARTER_STEPS.findIndex((s) => !s.done(p));
  return h(
    'div',
    {},
    next < 0 ? h('p.guide-done', {}, 'Bạn đã làm xong các việc đầu tiên. Xem thẻ Trận đấu để chọn chế độ đánh tiếp.') : null,
    h(
      'ol.guide-list',
      {},
      ...STARTER_STEPS.map((s, i) => {
        const done = s.done(p);
        return h(
          'li.guide-item',
          { class: done ? 'done' : i === next ? 'next' : undefined },
          h('span.guide-mark', done ? { role: 'img', 'aria-label': 'Đã xong' } : {}, done ? icon('check') : String(i + 1)),
          h('div.guide-text', {}, h('h3', {}, s.title), h('p', {}, s.text)),
          done ? null : button(s.button, { variant: i === next ? 'gold' : 'ghost', onClick: () => goToGuideTarget(s.target) }),
        );
      }),
    ),
  );
}

function itemRow(it: GuideItem): HTMLElement {
  const target = it.target;
  return h(
    'li.guide-item',
    {},
    h('div.guide-text', {}, h('h3', {}, it.title), h('p', {}, it.text)),
    target && it.button ? button(it.button, { variant: 'ghost', onClick: () => goToGuideTarget(target) }) : null,
  );
}

function controlTable(g: NonNullable<GuideTab['controls']>[number]): HTMLElement {
  return h(
    'table.guide-keys',
    {},
    h('caption', {}, g.title),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Việc'), h('th', { scope: 'col' }, 'Máy tính'), h('th', { scope: 'col' }, 'Điện thoại'))),
    h('tbody', {}, ...g.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.action), h('td', {}, r.desktop), h('td', {}, r.touch)))),
  );
}
