import { sfx } from '../../audio/Sfx';
import { RAID_GOALS, VILLAGE_COUNT, villageSpec } from '../../config/assault';
import { ADVENTURE_MAX_STAGE, adventureStage } from '../../config/campaign';
import { STARS_PER_STAGE } from '../../config/campaignStars';
import { DEFENSE_WAVES, SIEGE_MAX_STAGE } from '../../config/defense';
import type { CampaignMode, OldMode } from '../../config/expedition';
import { holdStage } from '../../config/hold';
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
  /** Một dòng tiến độ hoặc việc sẽ làm. */
  line: string;
  /** Chấm báo ở góc thẻ. */
  alert?: string;
}

interface MainCard extends ModeCard {
  art: string;
  /** Phần đã xong, 0..1. */
  done: number;
  count: string;
  stars: string;
}

/** Tên và lời giới thiệu ở đầu mỗi chế độ. */
export const MODE_HEAD: Record<CampaignMode, { title: string; text: string }> = {
  stages: { title: 'Vượt ải', text: 'Mỗi ải có ba sao, đủ sao thì mở rương của chương.' },
  tower: { title: 'Tháp thử thách', text: `${TOWER_MAX_FLOOR} tầng, quái mạnh dần từ cấp 1 đến cấp 100. Cứ 5 tầng gặp một boss.` },
  assault: { title: 'Đánh làng', text: 'Thả quân quanh làng địch, hạ lính canh và tướng lĩnh, phá công trình để lấy sao và của cải.' },
  hunt: { title: 'Săn boss', text: 'Cùng cả đội hạ La Hầu trên sân làng trống. Mỗi chiến thắng có 1% cơ hội chiêu mộ ngài. Cứ đúng 10 câu trắc nghiệm được một lượt săn.' },
  hold: { title: 'Giữ làng', text: 'Xếp lính và tướng quanh làng mình, rồi giữ Nhà chính trước ba đợt địch.' },
  tide: { title: 'Thú triều', text: 'Quái vật và boss tràn từng đợt vào làng bạn. Quét sạch càng nhiều đợt thưởng càng lớn.' },
  map: { title: 'Lãnh thổ', text: 'Chiếm ô đất để có thêm tài nguyên mỗi giờ, và giữ chúng khi địch đánh lại.' },
  duel: { title: 'Đối luyện', text: 'Cho hai tướng của bạn đấu một đấu một.' },
  pvp: { title: 'Đấu người chơi', text: 'Xếp quân giữ làng mình, rồi đem quân đánh thẳng vào làng của người khác.' },
  wits: { title: 'Trí Chiến', text: 'Đánh boss bằng câu trả lời đúng. Đúng liên tiếp thì đòn càng mạnh.' },
  quests: { title: 'Nhiệm vụ hằng ngày', text: 'Ba việc mỗi ngày, làm mới lúc nửa đêm.' },
  defense: { title: 'Thủ thành', text: `Giữ cổng qua ${DEFENSE_WAVES} đợt quái đi theo ba ngả đường.` },
  siege: { title: 'Công thành', text: 'Phá Trụ Hộ Thành rồi đánh sập nhà chính địch. Không giới hạn thời gian.' },
};

/** Ảnh nền của thẻ chế độ. */
export const modeArt = (id: CampaignMode): string => `assets/campaign/mode_${id}.webp`;

/** Hai thẻ lớn ở hàng đầu, có thanh tiến độ và số sao. */
function mainCards(): MainCard[] {
  const { assault, data } = game();
  const no = assault.maxPlayable;
  const next = adventureNextStage();
  const best = adventureBest();
  const chests = readyChests();
  return [
    {
      id: 'assault',
      art: modeArt('assault'),
      line: assault.beaten >= VILLAGE_COUNT ? 'Đã thắng mọi làng. Đánh lại để lấy đủ sao' : `Làng ${no}: ${villageSpec(no, data.civ).name}`,
      done: assault.beaten / VILLAGE_COUNT,
      count: `${assault.beaten}/${VILLAGE_COUNT} làng`,
      stars: `${assault.totalStars}/${VILLAGE_COUNT * RAID_GOALS.length}`,
    },
    {
      id: 'stages',
      art: 'assets/campaign/world_road.webp',
      line: best >= ADVENTURE_MAX_STAGE ? 'Đã qua mọi ải. Đánh lại để lấy đủ sao' : `Ải ${next}: ${adventureStage(next).title}`,
      done: best / ADVENTURE_MAX_STAGE,
      count: `${best}/${ADVENTURE_MAX_STAGE} ải`,
      stars: `${totalStars()}/${ADVENTURE_MAX_STAGE * STARS_PER_STAGE}`,
      alert: chests ? `${chests} rương chờ mở` : undefined,
    },
  ];
}

function modeCards(): ModeCard[] {
  const { assault, data, territory } = game();
  const { raid } = territory;
  const wits = witsBest();
  return [
    { id: 'hunt', line: 'La Hầu · Thần thoại', alert: 'Chiêu mộ 1%' },
    { id: 'hold', line: `Màn ${assault.maxHold}: quân ${holdStage(assault.maxHold, data.civ).from.name}` },
    { id: 'tide', line: assault.bestTide ? `Kỷ lục ${assault.bestTide} đợt` : 'Quái và boss tràn vào làng' },
    { id: 'pvp', line: 'Đánh làng của người khác' },
    { id: 'map', line: raid ? 'Địch đang đánh một ô' : `Đang giữ ${territory.heldCount} ô`, alert: raid ? 'Bị tấn công' : undefined },
    { id: 'wits', line: wits >= WITS_STAGES.length ? 'Đã thắng cả sáu boss' : `Boss ${wits + 1}/${WITS_STAGES.length}: ${FOREST_UNITS[witsStage(wits + 1).boss].name}` },
    { id: 'tower', line: `Tầng ${towerBest()}/${TOWER_MAX_FLOOR}` },
    { id: 'duel', line: 'Thử sức hai tướng' },
  ];
}

/** Hai chế độ của lối chơi cũ và tiến độ của chúng. */
function oldCards(): { id: OldMode; line: string }[] {
  const { troops } = game();
  return [
    { id: 'defense', line: `Màn ${troops.maxPlayableStage}` },
    { id: 'siege', line: `Pháo đài ${troops.bestSiegeStage}/${SIEGE_MAX_STAGE}` },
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
  const go = (id: CampaignMode) => () => {
    sfx.unlock();
    sfx.ui();
    open(id);
  };
  const alert = (text?: string) => (text ? h('span.hub-alert', {}, text) : null);
  return h(
    'div.hub',
    {},
    questStrip(),
    h(
      'div.hub-grid',
      {},
      ...mainCards().map((c) =>
        h(
          'button.hub-card.hub-main',
          { type: 'button', 'data-mode': c.id, onclick: go(c.id), style: `background-image:url(${c.art})` },
          alert(c.alert),
          h(
            'span.hub-text',
            {},
            h('strong', {}, MODE_HEAD[c.id].title),
            h('span', {}, c.line),
            h('span.hub-progress', {}, h('i', { style: `width:${c.done * 100}%` })),
            h('small', {}, c.count, h('span.star.on', { 'aria-hidden': 'true' }), c.stars),
          ),
        ),
      ),
      ...modeCards().map((c) =>
        h(
          'button.hub-card',
          { type: 'button', 'data-mode': c.id, onclick: go(c.id), style: `background-image:url(${modeArt(c.id)})` },
          alert(c.alert),
          h('span.hub-text', {}, h('strong', {}, MODE_HEAD[c.id].title), h('span', {}, c.line)),
        ),
      ),
      h(
        'div.hub-old',
        { role: 'group', 'aria-label': 'Lối chơi cũ' },
        h('span', { 'aria-hidden': 'true' }, 'Lối chơi cũ'),
        ...oldCards().map((c) =>
          h(
            'button.hub-old-card',
            { type: 'button', 'data-mode': c.id, onclick: go(c.id), style: `background-image:url(${modeArt(c.id)})` },
            h('strong', {}, MODE_HEAD[c.id].title),
            h('span', {}, c.line),
          ),
        ),
      ),
    ),
  );
}
