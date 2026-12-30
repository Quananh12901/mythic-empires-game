import { sfx } from '../../audio/Sfx';
import { isBossFloor, towerEnemies, towerFloorLabel, towerLevel, towerReward, TOWER_MAX_FLOOR } from '../../config/tower';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import {
  CAMPAIGN_CHAPTERS,
  claimDailyQuest,
  getDailyQuestStatuses,
  isCampaignCleared,
  stagesOfChapter,
  towerBest,
  towerNextFloor,
  unclaimedQuestCount,
  type CampaignStageDef,
} from '../../systems/DailyQuestManager';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { territoryView, type TerritoryViewHandle } from '../territory/TerritoryView';
import { toast } from '../Toast';

type CampaignTab = 'map' | 'train' | 'tower' | 'quests';
let activeTab: CampaignTab = 'map';

/** Bảng Viễn chinh: Lãnh thổ (bản đồ chiếm ô), Tháp thử thách, Luyện tập (6 trận cũ), Bảo vệ thành và Nhiệm vụ hằng ngày. */
export function openCampaign(initialTab?: CampaignTab | 'campaign'): void {
  if (initialTab === 'campaign') activeTab = 'map';
  else if (initialTab) activeTab = initialTab;
  else if (unclaimedQuestCount() > 0) activeTab = 'quests';

  const ctx = game();
  const root = h('div.campaign-modal');
  const offs: (() => void)[] = [];

  const tabBtn = (id: CampaignTab, label: string, locked = false) =>
    h(
      'button.tab',
      {
        type: 'button',
        role: 'tab',
        class: [activeTab === id ? 'active' : '', locked ? 'locked' : ''].join(' ').trim() || undefined,
        'aria-selected': String(activeTab === id),
        title: locked ? 'Hạ boss Chương 1 để mở' : undefined,
        onclick: () => {
          activeTab = id;
          render();
        },
      },
      locked ? icon('lock') : null,
      label,
    );

  const stageCard = (st: CampaignStageDef) => {
    const cleared = isCampaignCleared(st.roster);
    return h(
      'article.campaign-stage',
      { 'data-tier': st.tierClass },
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: `tier-${st.tierClass}` }, `Ải ${st.stageNo} · ${st.tierLabel}`),
        h('span.campaign-rec', {}, `Quy theo tướng của bạn, không thưởng`),
        cleared ? h('span.campaign-cleared', {}, icon('check'), ' Đã nhận thưởng lần đầu (bản lưu cũ)') : null,
      ),
      h('h3.campaign-title', {}, st.title),
      h('p.campaign-lore', {}, st.lore),
      h(
        'div.campaign-foot',
        {},
        h('span.muted', {}, 'Luyện tập trong Đấu trường'),
        h(
          'div.campaign-actions',
          {},
          button('Thử kỹ năng', {
            variant: 'ghost',
            title: 'Vào đấu trường chế độ dùng thử toàn bộ kỹ năng (không tốn tài nguyên)',
            onClick: () => bus.emit('ui:enterArena', { roster: st.roster, trial: true }),
          }),
          button('Luyện tập', {
            variant: st.tierClass === 'boss' ? 'red' : 'gold',
            onClick: () => bus.emit('ui:enterArena', { roster: st.roster, trial: false }),
          }),
        ),
      ),
    );
  };

  const trainView = () => {
    const defense = h(
      'article.campaign-stage.campaign-defense-card',
      {},
      h('div.campaign-stage-head', {}, h('span.campaign-badge.tier-common', {}, 'Phòng thủ vương quốc')),
      h('h3.campaign-title', {}, `Bảo vệ thành · Màn ${ctx.troops.maxPlayableStage}`),
      h('p.campaign-lore', {}, 'Chặn 5 đợt quái bóng tối tiến vào cổng thành cùng tướng thống lĩnh và quân đoàn của bạn.'),
      h(
        'div.campaign-foot',
        {},
        h('span.muted', {}, ctx.troops.bestStage ? `Kỷ lục hiện tại: qua màn ${ctx.troops.bestStage}` : 'Chưa vượt màn nào'),
        button(`Vào màn ${ctx.troops.maxPlayableStage}`, {
          variant: 'blue',
          onClick: () => bus.emit('ui:enterDefense', { stage: ctx.troops.maxPlayableStage }),
        }),
      ),
    );
    return h(
      'div.campaign-list',
      {},
      h('p.campaign-intro', {}, 'Sáu trận cũ của hai chương rừng và hang nham thạch là Luyện tập: chọn đối thủ tự do, quái quy theo sức tướng của bạn nên luôn vừa sức, không có thưởng mới.'),
      ...CAMPAIGN_CHAPTERS.flatMap((ch) => [h('h4.campaign-chapter', {}, `Chương ${ch.no} · ${ch.title}`), ...stagesOfChapter(ch.no).map(stageCard)]),
      defense,
    );
  };

  const towerView = () => {
    const best = towerBest();
    const next = towerNextFloor();
    const done = best >= TOWER_MAX_FLOOR;
    const enemies = towerEnemies(next);
    const names = [...new Set(enemies.map((e) => e.name))];
    const count = (n: string) => enemies.filter((e) => e.name === n).length;
    const rw = towerReward(next);
    // Ba tầng sắp tới: tầng boss đánh dấu riêng.
    const upcoming = [next, next + 1, next + 2].filter((f) => f <= TOWER_MAX_FLOOR);
    return h(
      'div.campaign-list',
      {},
      h(
        'p.campaign-intro',
        {},
        'Mỗi tầng có cấp đề xuất riêng, quái cố định theo cấp đó: tướng cấp cao hơn thì thắng dễ hơn, thấp hơn thì rất khó. Tầng 5, 10, 15 và cứ thế tiếp là tầng boss. Mỗi tầng chỉ thưởng lần đầu qua. Thua thì đánh lại tầng đó.',
      ),
      h(
        'div.tower-progress',
        {},
        h('div.tower-best', {}, h('span.muted', {}, 'Tầng cao nhất đã qua'), h('strong', {}, best ? String(best) : 'Chưa có')),
        h(
          'div.tower-steps',
          { 'aria-label': 'Các tầng sắp tới' },
          ...upcoming.map((f) => h('span.tower-step', { class: [f === next ? 'current' : '', isBossFloor(f) ? 'boss' : ''].join(' ').trim() || undefined }, String(f))),
        ),
      ),
      done
        ? h('article.campaign-stage', {}, h('h3.campaign-title', {}, `Đã chinh phục cả ${TOWER_MAX_FLOOR} tầng`), h('p.campaign-lore', {}, 'Bạn vẫn có thể đánh lại tầng cao nhất để luyện tay.'))
        : null,
      h(
        'article.campaign-stage',
        { 'data-tier': isBossFloor(next) ? 'boss' : 'common' },
        h(
          'div.campaign-stage-head',
          {},
          h('span.campaign-badge', { class: isBossFloor(next) ? 'tier-boss' : 'tier-common' }, isBossFloor(next) ? 'Tầng boss' : 'Tầng thường'),
          h('span.campaign-rec', {}, `Đề xuất Tướng cấp ${towerLevel(next)}+ (hiện cấp ${ctx.heroes.level(ctx.heroes.leader())})`),
        ),
        h('h3.campaign-title', {}, towerFloorLabel(next)),
        h('p.campaign-lore', {}, `Đối thủ: ${names.map((n) => (count(n) > 1 ? `${count(n)} ${n}` : n)).join(', ')}.`),
        h(
          'div.campaign-foot',
          {},
          h('div.campaign-reward', {}, h('span.muted', {}, done ? 'Đã nhận hết thưởng' : 'Thưởng lần đầu:'), done ? null : rewardRow(rw.resources)),
          h(
            'div.campaign-actions',
            {},
            button(`Leo tầng ${next}`, {
              variant: isBossFloor(next) ? 'red' : 'gold',
              onClick: () => bus.emit('ui:enterArena', { tower: next, trial: false }),
            }),
          ),
        ),
      ),
    );
  };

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
  const render = () => {
    mapHandle?.dispose();
    mapHandle = null;
    ctx.territory.tick();
    const readyQuests = unclaimedQuestCount();
    const tabs = h(
      'nav.tabs.campaign-tabs',
      { role: 'tablist' },
      tabBtn('map', ctx.territory.raid ? 'Lãnh thổ (!)' : 'Lãnh thổ'),
      tabBtn('tower', 'Tháp thử thách'),
      tabBtn('train', 'Luyện tập'),
      tabBtn('quests', readyQuests > 0 ? `Nhiệm vụ (${readyQuests})` : 'Nhiệm vụ'),
    );
    if (activeTab === 'map') mapHandle = territoryView();
    const body = activeTab === 'map' ? mapHandle!.el : activeTab === 'train' ? trainView() : activeTab === 'tower' ? towerView() : questsView();
    root.replaceChildren(tabs, body);
  };

  openModal({
    title: 'Viễn chinh & Nhiệm vụ',
    subtitle: 'Chiếm lãnh thổ, Tháp thử thách, Luyện tập và nhiệm vụ hằng ngày',
    className: 'modal-campaign',
    onClose: () => {
      mapHandle?.dispose();
      offs.forEach((off) => off());
    },
    content: () => root,
  });
  render();
  offs.push(bus.on('quest:changed', render), bus.on('learning:changed', render));
}
