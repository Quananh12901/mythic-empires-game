import { sfx } from '../../audio/Sfx';
import type { CampaignMode } from '../../config/expedition';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { claimDailyQuest, getDailyQuestStatuses } from '../../systems/DailyQuestManager';
import { assaultPage } from '../campaign/assaultPage';
import { campaignMapView, type CampaignMapHandle } from '../campaign/CampaignMap';
import { campaignHub, MODE_HEAD } from '../campaign/Hub';
import { holdPage } from '../campaign/holdPage';
import { duelPage, towerPage } from '../campaign/modePages';
import { defensePage, siegePage } from '../campaign/oldPages';
import { huntPage } from '../campaign/huntPage';
import { tidePage } from '../campaign/tidePage';
import { witsView } from '../campaign/WitsView';
import { button, rewardRow } from '../common';
import { h } from '../dom';
import { openModal } from '../Modal';
import { territoryView, type TerritoryViewHandle } from '../territory/TerritoryView';
import { toast } from '../Toast';
import { pvpOfflineNote, pvpView, refreshPvp, type PvpViewHandle } from './PvpPanel';

/** null: đang ở sảnh, thấy thẻ của mọi chế độ. */
type CampaignTab = CampaignMode | null;

/** Bảng Viễn chinh. Không truyền gì thì mở sảnh chọn chế độ; truyền tên chế độ thì vào thẳng chế độ đó. */
export function openCampaign(initialTab?: CampaignMode | 'campaign' | 'train'): void {
  let activeTab: CampaignTab = initialTab === 'campaign' || initialTab === 'train' ? 'stages' : (initialTab ?? null);

  refreshPvp();
  const ctx = game();
  const root = h('div.campaign-modal');
  const offs: (() => void)[] = [];

  const questsView = () => {
    const statuses = getDailyQuestStatuses();
    return h(
      'div.quest-list',
      {},
      ...statuses.map((q) => {
        const pct = Math.round((q.progress / q.def.target) * 100);
        return h(
          'article.quest-card',
          { class: q.claimed ? 'claimed' : q.done ? 'ready' : undefined },
          h(
            'div.quest-main',
            {},
            h('h4', {}, q.def.title),
            h('p.muted', {}, q.def.description),
            h('div.quest-bar', {}, h('div.quest-fill', { style: `width:${pct}%` })),
            h('div.quest-meta', {}, h('span', {}, `Tiến độ: ${q.progress}/${q.def.target}`), rewardRow(q.def.reward.resources)),
          ),
          button(q.claimed ? 'Đã nhận' : q.done ? 'Nhận thưởng' : 'Chưa xong', {
            variant: q.done && !q.claimed ? 'green' : 'ghost',
            disabled: !q.done || q.claimed,
            onClick: () => {
              if (claimDailyQuest(q.def.id)) {
                sfx.ui();
                toast(`Đã nhận thưởng nhiệm vụ "${q.def.title}"!`, 'success');
              }
            },
          }),
        );
      }),
    );
  };

  let mapHandle: TerritoryViewHandle | null = null;
  let pvpHandle: PvpViewHandle | null = null;
  let stageMap: CampaignMapHandle | null = null;
  const dropViews = () => {
    mapHandle?.dispose();
    pvpHandle?.dispose();
    stageMap?.dispose();
    mapHandle = pvpHandle = stageMap = null;
  };
  const show = (tab: CampaignTab) => {
    activeTab = tab;
    render();
    modal.body.scrollTop = 0;
  };

  const modeBody = (): (HTMLElement | null)[] => {
    switch (activeTab) {
      case 'stages':
        stageMap = campaignMapView();
        return [stageMap.el];
      case 'map':
        mapHandle = territoryView();
        return [mapHandle.el];
      case 'pvp':
        pvpHandle = pvpView();
        return [pvpHandle.el];
      case 'tower':
        return [towerPage(render)];
      case 'assault':
        return [assaultPage(render)];
      case 'hold':
        return [holdPage(render)];
      case 'hunt':
        return [huntPage()];
      case 'tide':
        return [tidePage(render)];
      case 'duel':
        return [duelPage(render)];
      case 'wits':
        return [witsView()];
      case 'quests':
        return [questsView()];
      case 'defense':
        return [defensePage(render)];
      case 'siege':
        return [siegePage(render)];
      case null:
        return [campaignHub(show)];
    }
  };

  const render = () => {
    dropViews();
    ctx.territory.tick();
    const head = activeTab ? MODE_HEAD[activeTab] : { title: 'Viễn chinh', text: 'Chọn nơi xuất quân' };
    modal.setHead(head.title, (activeTab === 'pvp' && pvpOfflineNote()) || head.text, activeTab ? () => show(null) : undefined);
    modal.panel.dataset.view = activeTab ?? 'hub';
    root.replaceChildren(...modeBody().filter((el) => el !== null));
  };

  const modal = openModal({
    title: 'Viễn chinh',
    subtitle: 'Chọn nơi xuất quân',
    className: 'modal-campaign',
    onClose: () => {
      dropViews();
      offs.forEach((off) => off());
    },
    content: () => root,
  });
  render();
  // Bản đồ Vượt ải tự vẽ lại khi có thay đổi, dựng lại cả bảng sẽ làm mất chỗ đang xem.
  const refresh = () => activeTab !== 'stages' && render();
  offs.push(bus.on('quest:changed', refresh), bus.on('learning:changed', refresh), bus.on('army:changed', refresh));
}
