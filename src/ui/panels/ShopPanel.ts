import { BUILDING_LIST, CATEGORY_LABELS, costFor, secondsFor, type BuildingCategory, type BuildingDef } from '../../config/buildings';
import { RESOURCE_INFO } from '../../config/resources';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatDuration } from '../../utils/format';
import { button, buildingThumb, costRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { openBulkUpgrade } from './BulkUpgradePanel';

const TABS: BuildingCategory[] = ['resource', 'utility', 'defense'];
let lastTab: BuildingCategory = 'resource';

/** Cửa hàng công trình, chia theo nhóm. */
/** Cấp Nhà chính nhỏ nhất cho phép xây công trình này. */
function unlockTh(def: BuildingDef): number {
  for (let th = 1; th <= 40; th++) if (def.limit(th) > 0) return th;
  return 40;
}

export function openShop(): void {
  const ctx = game();
  openModal({
    title: 'Xây dựng',
    subtitle: 'Chọn công trình rồi đặt lên bản đồ',
    className: 'modal-shop',
    content: (m) => {
      const tabs = h('nav.tabs', { role: 'tablist' });
      const grid = h('div.shop-grid');
      const render = () => {
        tabs.replaceChildren(
          ...TABS.map((t) =>
            h(
              'button.tab',
              {
                type: 'button',
                role: 'tab',
                class: t === lastTab ? 'active' : undefined,
                'aria-selected': String(t === lastTab),
                onclick: () => {
                  lastTab = t;
                  render();
                },
              },
              CATEGORY_LABELS[t],
            ),
          ),
        );
        const th = ctx.buildings.townhallLevel();
        grid.replaceChildren(
          ...BUILDING_LIST.filter((d) => d.buyable && d.category === lastTab).map((def) => {
            const count = ctx.buildings.count(def.id);
            const limit = def.limit(th);
            const cost = costFor(def.id, 1);
            const full = count >= limit;
            const affordable = ctx.resources.canAfford(cost);
            const prod = def.production;
            const card = h(
              'button.shop-card',
              {
                type: 'button',
                class: [full ? 'locked' : '', !affordable && !full ? 'poor' : ''].filter(Boolean).join(' ') || undefined,
                'aria-disabled': String(full),
              },
              h('div.shop-thumb', {}, h('img', { src: buildingThumb(def.id), alt: def.name, draggable: 'false' })),
              h('div.shop-name', {}, def.name),
              h(
                'div.shop-meta',
                {},
                h('span', {}, `${def.size}×${def.size} ô`),
                h('span', {}, icon('clock'), formatDuration(secondsFor(def.id, 1))),
              ),
              prod
                ? h('div.shop-prod', {}, `+${prod.perHour(1)} ${RESOURCE_INFO[prod.resource].name.toLowerCase()}/giờ`)
                : def.summary
                  ? h('div.shop-prod', {}, def.summary(1))
                  : h('div.shop-prod', {}, def.description.split('.')[0]),
              costRow(cost, ctx.resources.all),
              h(
                'div.shop-count',
                { class: full ? 'full' : undefined },
                full ? h('span', {}, icon('lock'), limit === 0 ? ` Nhà chính cấp ${unlockTh(def)}` : ` Tối đa ${limit}`) : `${count}/${limit}`,
              ),
            );
            card.addEventListener('click', () => {
              if (full && limit === 0) {
                bus.emit('toast', { text: `Cần Nhà chính cấp ${unlockTh(def)} để xây ${def.name.toLowerCase()}`, kind: 'error' });
                return;
              }
              if (full) {
                bus.emit('toast', { text: `Đã đủ ${limit} ${def.name.toLowerCase()}. Nâng cấp Nhà chính để xây thêm`, kind: 'error' });
                return;
              }
              if (!affordable) {
                bus.emit('toast', { text: 'Không đủ tài nguyên. Hãy học tập để nhận thêm', kind: 'error' });
                return;
              }
              m.close();
              bus.emit('ui:startPlacement', { type: def.id });
            });
            return card;
          }),
        );
      };
      render();
      const off = bus.on('resources:changed', render);
      const obs = new MutationObserver(() => {
        if (!grid.isConnected) {
          off();
          obs.disconnect();
        }
      });
      obs.observe(document.getElementById('modal-root')!, { childList: true });
      const edit = h(
        'div.shop-edit',
        {},
        h('p', {}, 'Sửa sang những công trình đã có'),
        button('Nâng hàng loạt', {
          variant: 'gold',
          onClick: () => {
            m.close();
            openBulkUpgrade();
          },
        }),
        button('Sửa làng', {
          variant: 'blue',
          onClick: () => {
            m.close();
            bus.emit('ui:editVillage');
          },
        }),
      );
      return h('div.shop', {}, edit, tabs, grid);
    },
  });
}
