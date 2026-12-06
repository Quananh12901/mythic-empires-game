import { sfx } from '../../audio/Sfx';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import {
  CAMPAIGN_STAGES,
  claimDailyQuest,
  getDailyQuestStatuses,
  isCampaignCleared,
  unclaimedQuestCount,
} from '../../systems/DailyQuestManager';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';

type CampaignTab = 'campaign' | 'quests';
let activeTab: CampaignTab = 'campaign';

/** Bảng Viễn chinh (Chương 1: Khu rừng bị nguyền rủa) & Nhiệm vụ hằng ngày. */
export function openCampaign(initialTab?: CampaignTab): void {
  if (initialTab) activeTab = initialTab;
  else if (unclaimedQuestCount() > 0) activeTab = 'quests';

  const ctx = game();
  const root = h('div.campaign-modal');
  const offs: (() => void)[] = [];

  const render = () => {
    const readyQuests = unclaimedQuestCount();
    const tabs = h(
      'nav.tabs',
      { role: 'tablist' },
      h(
        'button.tab',
        {
          type: 'button',
          role: 'tab',
          class: activeTab === 'campaign' ? 'active' : undefined,
          'aria-selected': String(activeTab === 'campaign'),
          onclick: () => {
            activeTab = 'campaign';
            render();
          },
        },
        'Chương 1 · Khu rừng bị nguyền rủa',
      ),
      h(
        'button.tab',
        {
          type: 'button',
          role: 'tab',
          class: activeTab === 'quests' ? 'active' : undefined,
          'aria-selected': String(activeTab === 'quests'),
          onclick: () => {
            activeTab = 'quests';
            render();
          },
        },
        readyQuests > 0 ? `Nhiệm vụ hằng ngày (${readyQuests})` : 'Nhiệm vụ hằng ngày',
      ),
    );

    if (activeTab === 'campaign') {
      const lead = ctx.heroes.leader();
      const leadLv = ctx.heroes.level(lead);
      const list = h(
        'div.campaign-list',
        {},
        ...CAMPAIGN_STAGES.map((st) => {
          const cleared = isCampaignCleared(st.roster);
          return h(
            'article.campaign-stage',
            { 'data-tier': st.tierClass },
            h(
              'div.campaign-stage-head',
              {},
              h('span.campaign-badge', { class: `tier-${st.tierClass}` }, `Ải ${st.stageNo} · ${st.tierLabel}`),
              h('span.campaign-rec', {}, `Đề xuất Tướng cấp ${st.recommendedLevel}+ (hiện cấp ${leadLv})`),
              cleared ? h('span.campaign-cleared', {}, icon('check'), ' Đã nhận thưởng lần đầu') : null,
            ),
            h('h3.campaign-title', {}, st.title),
            h('p.campaign-lore', {}, st.lore),
            h(
              'div.campaign-foot',
              {},
              h(
                'div.campaign-reward',
                {},
                h('span.muted', {}, cleared ? 'Thưởng lần đầu (đã nhận):' : 'Thưởng lần đầu:'),
                rewardRow(st.reward.resources),
              ),
              h(
                'div.campaign-actions',
                {},
                button('Thử kỹ năng', {
                  variant: 'ghost',
                  title: 'Vào đấu trường chế độ dùng thử toàn bộ kỹ năng (không tốn tài nguyên)',
                  onClick: () => bus.emit('ui:enterArena', { roster: st.roster, trial: true }),
                }),
                button(cleared ? 'Đánh lại' : 'Xuất quân', {
                  variant: st.tierClass === 'boss' ? 'red' : 'gold',
                  onClick: () => bus.emit('ui:enterArena', { roster: st.roster, trial: false }),
                }),
              ),
            ),
          );
        }),
        h(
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
        ),
      );
      root.replaceChildren(tabs, list);
      return;
    }

    const statuses = getDailyQuestStatuses();
    const quests = h(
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
    root.replaceChildren(tabs, quests);
  };

  openModal({
    title: 'Viễn chinh & Nhiệm vụ',
    subtitle: 'Chinh phục Khu rừng bị nguyền rủa và hoàn thành mục tiêu hằng ngày',
    className: 'modal-campaign',
    onClose: () => offs.forEach((off) => off()),
    content: () => root,
  });
  render();
  offs.push(bus.on('quest:changed', render), bus.on('learning:changed', render));
}
