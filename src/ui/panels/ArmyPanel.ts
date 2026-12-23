import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { civTroops, TROOP_MAX_LEVEL, type TroopDef } from '../../config/army';
import { raidTraits, VILLAGE_COUNT } from '../../config/assault';
import { CIV_ORDER, CIVS, type CivId } from '../../config/civilizations';
import { SIEGE_MAX_STAGE } from '../../config/defense';
import type { CampaignMode } from '../../config/expedition';
import { fieldArt } from '../../config/fields';
import { HEROES } from '../../config/heroes';
import { laneTroopCost } from '../../config/lane';
import { SIEGE_TROOP_DEFS, siegeTroopDef } from '../../config/siegeTroops';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { heroesFor } from '../../systems/SaveManager';
import { formatNumber } from '../../utils/format';
import { chipRow } from '../campaign/ModeStage';
import { MODE_HEAD, modeArt } from '../campaign/Hub';
import { button, costRow, resourceIcon } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';
import { openCampaign } from './CampaignPanel';

const RES_NAME = { wood: 'gỗ', stone: 'đá' } as const;
const SIEGE_COLOR = '#ff9a3c';

/** Phe đang xem (hoặc quân công thành), nhớ giữa các lần mở bảng. */
type ArmyTab = CivId | 'siege';
let tabPick: ArmyTab | null = null;

/** Thao trường của mỗi phe: mẩu nền chiến trường cỡ nhỏ do tools/cut_sheets.py cắt sẵn. Quân công thành tập ở thung lũng. */
const groundOf = (civ: CivId | null): string => `/assets/army/ground_${civ ? fieldArt('siege', civ).replace('-lanes-field', '') : 'valley'}.webp`;

interface SoldierCard {
  el: HTMLElement;
  /** Vẽ lại số liệu. Vừa lên cấp thì lính ra một đòn. */
  refresh: () => void;
}

function soldierCard(def: TroopDef): SoldierCard {
  const { troops, resources } = game();
  const calm = fightSettings().reducedFx;
  const siege = siegeTroopDef(def.kind);
  let shown = troops.level(def.kind);

  const lv = h('b.sq-lv');
  const fig = h('i.sq-fig', { style: `background-image:url(assets/army/troop_${def.kind}.webp)` });
  const art = h(
    'button.sq-art',
    { type: 'button', class: calm ? 'calm' : undefined, style: `--ground:url(${groundOf(def.civ)})`, 'aria-label': `Xem ${def.name} ra đòn`, onclick: () => (sfx.ui(), strike()) },
    fig,
    lv,
    h('span.sq-role', {}, def.role),
    siege && !troops.unlocked(def.kind) ? h('span.sq-lock', {}, icon('lock'), `Doanh trại cấp ${siege.unlock}`) : null,
  );
  const bar = h('i');
  const stats = h('dl.sq-stats');
  const cost = h('div.sq-cost');

  const strike = () => {
    if (calm) return;
    art.classList.remove('act');
    void fig.offsetWidth;
    art.classList.add('act');
  };
  fig.addEventListener('animationend', (e) => e.animationName === 'sq-act' && art.classList.remove('act'));

  /** Nâng liền tối đa `times` cấp theo tài nguyên đang có. */
  const raise = (times: number) => {
    let n = 0;
    while (n < times && troops.upgrade(def.kind)) n++;
    if (n) toast(`${def.name} lên cấp ${troops.level(def.kind)}`, 'success');
    else toast(troops.check(def.kind).reason ?? 'Chưa nâng được', 'error');
  };
  const up = button('', { variant: 'gold', cls: 'sq-up', onClick: () => raise(1) });
  const up5 = button('+5', { variant: 'ghost', cls: 'sq-up5', title: 'Nâng nhanh tối đa 5 cấp theo tài nguyên hiện có', onClick: () => raise(5) });
  up5.setAttribute('aria-label', `Nâng ${def.name} tối đa 5 cấp`);

  const stat = (name: string, now: number, next?: number) =>
    h('div', {}, h('dt', {}, name), h('dd', {}, formatNumber(now), next !== undefined && next > now ? h('small', {}, `+${formatNumber(next - now)}`) : null));

  const refresh = () => {
    const level = troops.level(def.kind);
    const st = troops.stats(def.kind);
    const check = troops.check(def.kind);
    const next = check.next ?? undefined;
    lv.textContent = `Cấp ${level}`;
    bar.style.width = `${(level / TROOP_MAX_LEVEL) * 100}%`;
    stats.replaceChildren(
      stat('Máu', st.hp, next?.hp),
      def.base.heal ? stat('Hồi máu', st.heal, next?.heal) : stat('Tấn công', st.atk, next?.atk),
      stat('Phòng thủ', st.def, next?.def),
    );
    cost.replaceChildren(check.cost ? costRow(check.cost, resources.all, true) : h('span', {}, `Đã đạt cấp ${TROOP_MAX_LEVEL}`));
    up.textContent = check.locked ? 'Chưa mở' : check.maxed ? 'Tối đa' : `Lên cấp ${level + 1}`;
    up.title = check.reason ?? '';
    up.disabled = up5.disabled = !check.ok;
    up5.hidden = check.locked || check.maxed || level + 1 >= TROOP_MAX_LEVEL;
    if (level > shown) {
      strike();
      if (!calm) stats.animate([{ color: '#9dffb0', textShadow: '0 0 12px #5dff8a' }, { color: '#fff', textShadow: '0 0 0 #5dff8a00' }], 900);
    }
    shown = level;
  };
  refresh();

  return {
    refresh,
    el: h(
      'article.sq-card',
      { 'data-kind': String(def.kind), class: siege && !troops.unlocked(def.kind) ? 'locked' : undefined },
      art,
      h(
        'div.sq-body',
        {},
        h('h4', {}, def.name),
        h(
          'p.sq-kind',
          {},
          def.flying ? 'Bay' : def.melee ? 'Cận chiến' : 'Tầm xa',
          siege
            ? h('span', { title: 'Số chỗ quân một lính chiếm khi đánh làng' }, `${raidTraits(def.kind).space} chỗ`)
            : h('span', { title: 'Vàng trong trận để gọi một lính' }, 'Gọi', resourceIcon('gold', 'cost-icon'), String(laneTroopCost(def.kind))),
        ),
        siege ? h('p.sq-hint', {}, siege.hint) : null,
        h('div.sq-bar', { role: 'img', 'aria-label': `Cấp ${shown} trên ${TROOP_MAX_LEVEL}` }, bar),
        stats,
        cost,
        h('div.sq-foot', {}, up, up5),
      ),
    ),
  };
}

/** Lối ra trận ở cuối bảng: ảnh của bốn chế độ có dùng lính. */
function battleRow(open: (mode: CampaignMode) => void): HTMLElement {
  const { troops, assault } = game();
  const lines: [CampaignMode, string][] = [
    ['assault', `Làng ${assault.maxPlayable}/${VILLAGE_COUNT}`],
    ['defense', `Màn ${troops.maxPlayableStage}`],
    ['siege', `Pháo đài ${troops.bestSiegeStage}/${SIEGE_MAX_STAGE}`],
    ['endless', troops.bestEndlessWave ? `Kỷ lục ${troops.bestEndlessWave} đợt` : 'Chưa có kỷ lục'],
  ];
  return h(
    'div.sq-wars',
    { role: 'group', 'aria-label': 'Đem quân ra trận' },
    ...lines.map(([id, line]) =>
      h('button.sq-war', { type: 'button', style: `background-image:url(${modeArt(id)})`, onclick: () => (sfx.ui(), open(id)) }, h('span', {}, h('strong', {}, MODE_HEAD[id].title), line)),
    ),
  );
}

/**
 * Bảng Quân đoàn: lính của phe mình và của các tướng đã mở, chỉ số, nâng cấp.
 * `inBattlePage`: mở chồng lên một trang chế độ của Viễn chinh, khi đó bỏ hàng lối ra trận vì đóng bảng là về lại trang ấy.
 */
export function openArmy(inBattlePage = false): void {
  const ctx = game();
  const root = h('div.squad');
  const offs: (() => void)[] = [];
  let cards: SoldierCard[] = [];

  // Tài khoản đã chọn nền văn minh thì chỉ thấy lính của phe mình và phe của tướng mở từ Giếng Ước.
  const heroCivs = new Set(ctx.heroes.owned().map((id) => HEROES[id].civ));
  const civs = CIV_ORDER.filter((c) => !ctx.data.civ || c === ctx.data.civ || heroCivs.has(c));

  const render = () => {
    const tab: ArmyTab = tabPick && (tabPick === 'siege' || civs.includes(tabPick)) ? tabPick : (ctx.data.civ ?? HEROES[ctx.heroes.leader()].civ);
    const civ = tab === 'siege' ? null : tab;
    const c = civ ? CIVS[civ] : null;
    const pick = (next: ArmyTab) => () => {
      tabPick = next;
      render();
    };
    cards = (civ ? civTroops(civ) : SIEGE_TROOP_DEFS).map(soldierCard);
    let note: Node[];
    if (civ && c) {
      // Hỏi lúc mở bảng (sau khi đăng nhập) để không nêu tướng độc quyền của người khác.
      const leaders = heroesFor(civ).map((id) => HEROES[id].name);
      note = [
        h('strong', { style: `--civ:${c.color}` }, `${c.troopName} ${c.name}`),
        document.createTextNode(`${leaders.length ? ` theo ${leaders.join(', ')} ra trận.` : '.'} Nâng cấp tốn vàng và ${RES_NAME[c.troopResource]}.`),
      ];
    } else {
      const camp = ctx.troops.barracksLevel;
      note = [
        h('strong', { style: `--civ:${SIEGE_COLOR}` }, 'Quân công thành'),
        document.createTextNode(` ra trận khi đánh làng, phe nào cũng dùng được. ${camp ? `Doanh trại của bạn cấp ${camp}.` : 'Xây Doanh trại để gọi loại đầu tiên.'}`),
      ];
    }
    root.replaceChildren(
      chipRow('Chọn phe', [
        ...civs.map((id) => ({ label: CIVS[id].name, flag: `assets/territory/flag_${id}.webp`, on: id === civ, onPick: pick(id) })),
        { label: 'Quân công thành', flag: 'assets/army/icon_21.webp', on: !civ, onPick: pick('siege') },
      ]),
      h('p.sq-note', {}, ...note),
      h('div.sq-grid', { class: civ ? undefined : 'siege', style: `--civ:${c?.color ?? SIEGE_COLOR}` }, ...cards.map((x) => x.el)),
      ...(inBattlePage ? [] : [battleRow((mode) => (modal.close(), openCampaign(mode)))]),
    );
  };

  const modal = openModal({
    title: 'Quân đoàn',
    subtitle: 'Lính có máu và sức đánh riêng, mạnh lên theo cấp',
    className: 'modal-army',
    onClose: () => offs.forEach((off) => off()),
    content: () => root,
  });
  render();
  const refresh = () => cards.forEach((x) => x.refresh());
  offs.push(bus.on('army:changed', refresh), bus.on('resources:changed', refresh));
}
