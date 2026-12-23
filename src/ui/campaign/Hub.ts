import { sfx } from '../../audio/Sfx';
import { VILLAGE_COUNT, villageSpec } from '../../config/assault';
import { ADVENTURE_MAX_STAGE, adventureStage } from '../../config/campaign';
import { STARS_PER_STAGE } from '../../config/campaignStars';
import { SIEGE_MAX_STAGE } from '../../config/defense';
import type { CampaignMode } from '../../config/expedition';
import { TOWER_MAX_FLOOR } from '../../config/tower';
import { game } from '../../core/GameContext';
import { readyChests, totalStars } from '../../systems/campaignStars';
import { adventureBest, adventureNextStage, claimDailyQuest, getDailyQuestStatuses, towerBest } from '../../systems/DailyQuestManager';
import { WITS_STAGES, witsStage } from '../../config/wits';
import { FOREST_UNITS } from '../../config/forest';
import { witsBest } from '../../systems/wits';
import { h, icon } from '../dom';
import { toast } from '../Toast';

interface ModeCard {
  id: CampaignMode;
  title: string;
  /** Một dòng tiến độ hoặc việc sẽ làm. */
  line: string;
  /** Chấm báo ở góc thẻ. */
  alert?: string;
}

/** Tên và lời giới thiệu ở đầu mỗi chế độ. */
export const MODE_HEAD: Record<CampaignMode, { title: string; text: string }> = {
  stages: { title: 'Vượt ải', text: 'Mỗi ải có ba sao, đủ sao thì mở rương của chương.' },
  tower: { title: 'Tháp thử thách', text: `${TOWER_MAX_FLOOR} tầng, quái mạnh dần từ cấp 1 đến cấp 100. Cứ 5 tầng gặp một boss.` },
  assault: { title: 'Đánh làng', text: 'Thả quân quanh làng địch, phá công trình để lấy sao và của cải.' },
  defense: { title: 'Thủ thành', text: 'Giữ cổng qua 5 đợt quái đi theo ba ngả đường.' },
  siege: { title: 'Công thành', text: 'Phá Trụ Hộ Thành rồi đánh sập nhà chính địch. Không giới hạn thời gian.' },
  endless: { title: 'Tử thủ', text: 'Quái kéo tới không dứt. Trụ càng nhiều đợt thưởng càng lớn.' },
  map: { title: 'Lãnh thổ', text: 'Chiếm ô đất để có thêm tài nguyên mỗi giờ, và giữ chúng khi địch đánh lại.' },
  duel: { title: 'Đối luyện', text: 'Cho hai tướng của bạn đấu một đấu một.' },
  pvp: { title: 'Đấu người chơi', text: 'Bày trận thủ của mình, rồi đi đánh trận thủ của người khác.' },
  wits: { title: 'Trí Chiến', text: 'Đánh boss bằng câu trả lời đúng. Đúng liên tiếp thì đòn càng mạnh.' },
  quests: { title: 'Nhiệm vụ hằng ngày', text: 'Ba việc mỗi ngày, làm mới lúc nửa đêm.' },
};

/** Ảnh nền của thẻ chế độ. */
export const modeArt = (id: CampaignMode): string => `assets/campaign/mode_${id}.webp`;

function modeCards(): ModeCard[] {
  const ctx = game();
  const raid = ctx.territory.raid;
  const wits = witsBest();
  return [
    {
      id: 'assault',
      title: MODE_HEAD.assault.title,
      line: `Làng ${ctx.assault.maxPlayable}/${VILLAGE_COUNT}: ${villageSpec(ctx.assault.maxPlayable, ctx.data.civ).name}`,
    },
    {
      id: 'wits',
      title: MODE_HEAD.wits.title,
      line: wits >= WITS_STAGES.length ? 'Đã thắng cả sáu boss' : `Boss ${wits + 1}/${WITS_STAGES.length}: ${FOREST_UNITS[witsStage(wits + 1).boss].name}`,
    },
    { id: 'tower', title: MODE_HEAD.tower.title, line: `Tầng ${towerBest()}/${TOWER_MAX_FLOOR}` },
    { id: 'map', title: MODE_HEAD.map.title, line: raid ? 'Địch đang đánh một ô' : `Đang giữ ${ctx.territory.heldCount} ô`, alert: raid ? 'Bị tấn công' : undefined },
    { id: 'defense', title: MODE_HEAD.defense.title, line: `Màn ${ctx.troops.maxPlayableStage}` },
    { id: 'siege', title: MODE_HEAD.siege.title, line: `Pháo đài ${ctx.troops.bestSiegeStage}/${SIEGE_MAX_STAGE}` },
    { id: 'endless', title: MODE_HEAD.endless.title, line: ctx.troops.bestEndlessWave ? `Kỷ lục ${ctx.troops.bestEndlessWave} đợt` : 'Chưa có kỷ lục' },
    { id: 'pvp', title: MODE_HEAD.pvp.title, line: 'Leo hạng với người khác' },
    { id: 'duel', title: MODE_HEAD.duel.title, line: 'Thử sức hai tướng' },
  ];
}

/** Hàng nhiệm vụ trong ngày: thấy tiến độ và nhận thưởng ngay tại sảnh. */
function questStrip(): HTMLElement {
  return h(
    'div.hub-quests',
    { role: 'group', 'aria-label': 'Nhiệm vụ hôm nay' },
    h('span.hub-quests-title', {}, 'Nhiệm vụ hôm nay'),
    ...getDailyQuestStatuses().map((q) => {
      const ready = q.done && !q.claimed;
      return h(
        'button.hub-quest',
        {
          type: 'button',
          class: q.claimed ? 'claimed' : ready ? 'ready' : undefined,
          disabled: !ready,
          title: q.def.description,
          onclick: () => {
            if (!claimDailyQuest(q.def.id)) return;
            sfx.unlock();
            sfx.result(true);
            toast(`Đã nhận thưởng "${q.def.title}"`, 'success');
          },
        },
        h('i', { style: `width:${Math.round((q.progress / q.def.target) * 100)}%` }),
        h('span', {}, q.def.title),
        h('b', {}, q.claimed ? icon('check') : ready ? 'Nhận' : `${q.progress}/${q.def.target}`),
      );
    }),
  );
}

export function campaignHub(open: (id: CampaignMode) => void): HTMLElement {
  const next = adventureNextStage();
  const best = adventureBest();
  const st = adventureStage(next);
  const chests = readyChests();
  const go = (id: CampaignMode) => () => {
    sfx.unlock();
    sfx.ui();
    open(id);
  };
  return h(
    'div.hub',
    {},
    questStrip(),
    h(
      'div.hub-grid',
      {},
      h(
        'button.hub-card.hub-main',
        { type: 'button', onclick: go('stages'), style: 'background-image:url(assets/campaign/world_road.webp)' },
        chests ? h('span.hub-alert', {}, `${chests} rương chờ mở`) : null,
        h(
          'span.hub-text',
          {},
          h('strong', {}, MODE_HEAD.stages.title),
          h('span', {}, best >= ADVENTURE_MAX_STAGE ? 'Đã qua mọi ải. Đánh lại để lấy đủ sao' : `Ải ${next}: ${st.title}`),
          h('span.hub-progress', {}, h('i', { style: `width:${(best / ADVENTURE_MAX_STAGE) * 100}%` })),
          h('small', {}, `${best}/${ADVENTURE_MAX_STAGE} ải`, h('span.star.on', { 'aria-hidden': 'true' }), `${totalStars()}/${ADVENTURE_MAX_STAGE * STARS_PER_STAGE}`),
        ),
      ),
      ...modeCards().map((c) =>
        h(
          'button.hub-card',
          { type: 'button', 'data-mode': c.id, onclick: go(c.id), style: `background-image:url(${modeArt(c.id)})` },
          c.alert ? h('span.hub-alert', {}, c.alert) : null,
          h('span.hub-text', {}, h('strong', {}, c.title), h('span', {}, c.line)),
        ),
      ),
    ),
  );
}
