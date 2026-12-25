/** Trang Đấu người chơi trong bảng Viễn chinh: trinh sát làng đối thủ, xếp quân giữ làng mình, xem nhật ký. */
import {
  findOpponents,
  loadOverview,
  resourceText,
  scoutVillage,
  setRaidMode,
  startAttack,
  type PvpLogItem,
  type PvpOpponent,
  type PvpOverview,
} from '../../account/pvp';
import { currentAccount } from '../../account/session';
import { layoutOfSide, pvpSide, type HomeSide } from '../../battle/assault/setup';
import { buildingImageUrl, textureFor } from '../../config/buildings';
import { gainFor, PVP, pvpReward, type PvpBattle, type PvpMode } from '../../config/pvp';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import { guardArmy, type GuardLayout } from '../../systems/garrison';
import { formatDuration, formatNumber } from '../../utils/format';
import { villageMapUrl } from '../../world/BuildingArt';
import { armyRow } from '../campaign/assaultPage';
import { ownGuardRows } from '../campaign/holdPage';
import { chipRow, modeStage, pickRow } from '../campaign/ModeStage';
import { adviceFor } from '../campaign/modePages';
import { heroStatRow, heroTile, towerTiles, troopTiles, villageRow } from '../campaign/villageBits';
import { villagePicture } from '../campaign/villagePicture';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { confirmDialog } from '../Modal';
import { starRow } from '../stars';
import { toast } from '../Toast';

type PvpTab = 'fight' | 'village' | 'log';
const TABS: [PvpTab, string][] = [['fight', 'Tìm đối thủ'], ['village', 'Làng của bạn'], ['log', 'Nhật ký']];

/** Làng đã trinh sát: quân, tháp, chỗ đứng đúng như lúc vào trận, và số tài nguyên cướp được. */
interface Scouted {
  side: HomeSide;
  guard: GuardLayout;
  loot: Partial<Resources>;
}

// Giữ ngoài hàm vì bảng Viễn chinh vẽ lại từ đầu mỗi khi có sự kiện, đối thủ đang xem không được mất.
let tab: PvpTab = 'fight';
let overview: PvpOverview | null = null;
let opponents: PvpOpponent[] | null = null;
let picked: string | null = null;
/** Theo mã đối thủ. Chữ là lý do không xem được, null là đang chờ máy chủ. */
const scouted = new Map<string, Scouted | string | null>();
let error = '';
let loading = false;
/** Vẽ lại bảng đang mở. Bảng có thể đã bị thay bằng bản mới trong lúc chờ máy chủ nên không giữ hàm vẽ của bản cũ. */
let rerender: (() => void) | null = null;

export interface PvpViewHandle {
  el: HTMLElement;
  dispose: () => void;
}

const msg = (err: unknown) => (err instanceof Error ? err.message : 'Có lỗi xảy ra');
const until = (at: number) => formatDuration(Math.ceil(Math.max(0, at - Date.now()) / 60_000) * 60);
const note = (text: string) => h('p.pvp-note', {}, text);

/** Quên dữ liệu máy chủ đã tải, để lần mở bảng sau tải lại. */
export function refreshPvp(): void {
  overview = null;
  opponents = null;
  scouted.clear();
}

/** Dòng dưới tên trang khi chưa đăng nhập. */
export const pvpOfflineNote = () => (currentAccount() ? null : 'Đăng nhập để đấu với người chơi khác. Khi chưa đăng nhập, bạn vẫn xếp quân giữ làng và đánh thử được.');

/** Xem làng của đối thủ. Máy thì dựng ngay, người thật thì hỏi máy chủ rồi vẽ lại khi có câu trả lời. */
function scout(o: PvpOpponent): Scouted | string | null {
  const known = scouted.get(o.target);
  if (known !== undefined) return known;
  const keep = (v: Scouted | string | null) => {
    scouted.set(o.target, v);
    return v;
  };
  const see = (foe: PvpBattle['foe'], loot: Partial<Resources>): Scouted => {
    const side = pvpSide({ foe, name: o.name });
    return { side, guard: layoutOfSide(side), loot };
  };
  if (o.bot) {
    const [, level, seed] = o.target.split(':').map(Number);
    return keep(see({ level, seed }, {}));
  }
  scoutVillage(o.target)
    .then((r) => keep(see(r.village, o.raidable ? r.loot : {})), (err) => keep(msg(err)))
    .finally(() => rerender?.());
  return keep(null);
}

export function pvpView(): PvpViewHandle {
  const root = h('div.pvp');
  const online = !!currentAccount();
  if (!online) tab = 'village';

  const load = async () => {
    if (loading) return;
    loading = true;
    error = '';
    try {
      overview = await loadOverview();
      opponents = await findOpponents();
      scouted.clear();
    } catch (err) {
      error = msg(err);
    }
    loading = false;
    rerender?.();
  };

  const attack = async (o: PvpOpponent, mode: PvpMode) => {
    if (loading) return;
    loading = true;
    render();
    try {
      const battle = await startAttack(o.target, mode);
      refreshPvp();
      loading = false;
      bus.emit('ui:enterAssault', { kind: 'pvp', battle });
    } catch (err) {
      loading = false;
      toast(msg(err), 'error');
      if (rerender) void load();
    }
  };

  const raid = (o: PvpOpponent, loot: Partial<Resources>) =>
    confirmDialog(
      'Đi cướp',
      `Phá kho của ${o.name} để lấy tối đa ${resourceText(loot)}. Có ít nhất một sao thì mới mang về được. Sau trận này, Chế độ cướp của bạn phải bật thêm 24 giờ.`,
      'Đi cướp',
      () => void attack(o, 'raid'),
      true,
    );

  const rank = () => {
    const me = overview?.me;
    const stat = (name: string, value: string) => h('span', {}, name, h('b', {}, value));
    return h(
      'div.pvp-rank',
      {},
      stat('Điểm hạng', me ? formatNumber(me.rating) : '...'),
      stat('Thắng', me ? String(me.wins) : '...'),
      stat('Thua', me ? String(me.losses) : '...'),
      stat('Lượt đánh', overview ? `${overview.attacksLeft}/${PVP.attacksPerDay}` : '...'),
    );
  };

  const stakes = (o: PvpOpponent) =>
    h(
      'div.vl-row',
      { role: 'group', 'aria-label': 'Điểm hạng theo số sao' },
      h('span.vl-label', {}, 'Điểm hạng'),
      h('div.pvp-stakes', {}, ...[1, 2, 3].map((n) => h('span', {}, starRow(n, '', n), h('b', {}, `+${gainFor(o.gain, n)}`))), h('span.lose', {}, 'Không sao', h('b', {}, `-${o.loss}`))),
    );

  const foeStage = (o: PvpOpponent) => {
    const seen = scout(o);
    const village = typeof seen === 'object' ? seen : null;
    const best = pvpReward(o.heroLevel, 3);
    const towers = village ? towerTiles(village.side.plan) : [];
    const canRob = !!village && Object.keys(village.loot).length > 0;
    return modeStage({
      art: villageMapUrl(village?.side.plan.civ ?? null),
      scene: village ? villagePicture(village.side.plan, village.guard) : undefined,
      cast: [],
      tag: o.bot ? 'Đối thủ máy' : 'Người chơi',
      title: `Làng của ${o.name}`,
      sub: `${formatNumber(o.rating)} điểm hạng, Nhà chính cấp ${o.castleLevel}`,
      body: village
        ? [
            villageRow('Quân địch', 'Tướng và lính giữ làng', [...village.side.keepers.map((k) => heroTile(k.heroId, k.level, true)), ...troopTiles(guardArmy(village.guard))]),
            towers.length ? villageRow('Tháp canh', 'Tháp canh của làng', towers) : null,
            heroStatRow(),
            armyRow(),
            canRob ? h('div.vl-row', {}, h('span.vl-label', {}, 'Cướp được'), rewardRow(village.loot)) : null,
            stakes(o),
          ]
        : [],
      ...(village ? adviceFor(o.heroLevel) : {}),
      reward: { label: `Đủ ba sao: +${best.heroXp} XP tướng`, resources: best.resources },
      locked: !village
        ? typeof seen === 'string'
          ? seen
          : 'Đang trinh sát làng này...'
        : loading
          ? 'Đang chờ máy chủ...'
          : overview?.attacksLeft
            ? undefined
            : `Bạn đã dùng hết ${PVP.attacksPerDay} lượt đánh trong 24 giờ`,
      go: { label: 'Đánh làng', onClick: () => void attack(o, 'ranked') },
      extra: canRob ? button('Đi cướp', { variant: 'red', onClick: () => raid(o, village.loot) }) : undefined,
    });
  };

  const fightView = (): (Node | null)[] => {
    if (!opponents?.length) return [note(error || 'Đang tìm đối thủ...')];
    const o = opponents.find((x) => x.target === picked) ?? opponents[0];
    return [
      foeStage(o),
      pickRow(
        'Chọn đối thủ',
        PVP.opponents,
        opponents.map((x) => ({
          label: x.name,
          note: `${formatNumber(x.rating)} điểm, tướng cấp ${x.heroLevel}`,
          pic: h('i.house', { style: `background-image:url(${buildingImageUrl(textureFor('townhall', x.castleLevel, null))})` }),
          state: 'open' as const,
          on: x === o,
          title: `Xem làng của ${x.name}`,
          onPick: () => {
            picked = x.target;
            // Lần trước không xem được thì bấm lại là thử lại.
            if (typeof scouted.get(x.target) === 'string') scouted.delete(x.target);
            render();
          },
        })),
      ),
      h(
        'div.ms-top',
        {},
        h('p', {}, 'Xem làng thì không mất gì. Bấm Đánh làng mới tính một lượt, rời đi khi chưa có sao là thua.'),
        button('Tìm đối thủ khác', { variant: 'ghost', disabled: loading, onClick: () => void load() }),
      ),
    ];
  };

  const toggleRaid = async (on: boolean) => {
    if (loading) return;
    loading = true;
    render();
    try {
      await setRaidMode(on);
      toast(on ? 'Đã bật Chế độ cướp' : 'Đã tắt Chế độ cướp', 'success');
    } catch (err) {
      toast(msg(err), 'error');
    }
    loading = false;
    if (rerender) void load();
  };

  const raidRow = () => {
    const me = overview?.me;
    const locked = !!me?.raid && me.raidLockUntil > Date.now();
    const box = h('input', { type: 'checkbox', checked: me?.raid, disabled: !me || loading || locked, 'data-k': 'raid' }) as HTMLInputElement;
    box.addEventListener('change', () => void toggleRaid(box.checked));
    const text = locked
      ? `Bạn vừa đi cướp, còn ${until(me.raidLockUntil)} nữa mới tắt được.`
      : me?.raid
        ? `Bạn cướp được người khác và cũng có thể bị cướp: mỗi lần tối đa 10% số vàng, gỗ, đá vượt mức ${formatNumber(PVP.lootSafe)}. Tri thức không bị cướp. Bị cướp xong bạn có khiên 8 giờ.`
        : 'Đang tắt: các trận chỉ tính điểm hạng, không ai lấy được tài nguyên của bạn.';
    return h(
      'label.pvp-raid',
      {},
      box,
      h('strong', {}, 'Chế độ cướp'),
      h('span', {}, text, me && me.shieldUntil > Date.now() ? ` Khiên chống cướp còn ${until(me.shieldUntil)}.` : ''),
    );
  };

  const villageView = (): (Node | null)[] => {
    const { assault, buildings, data } = game();
    const plan = assault.homePlan();
    return [
      modeStage({
        art: villageMapUrl(data.civ),
        scene: villagePicture(plan, assault.guard(plan), '#58c8ff'),
        cast: [],
        tag: `Nhà chính cấp ${buildings.highestLevel('townhall')}`,
        title: 'Làng của bạn',
        sub: 'Người khác sẽ đánh đúng ngôi làng này, kể cả lúc bạn không chơi.',
        body: ownGuardRows('pvp'),
        reward: { label: 'Mỗi lần giữ được làng, bạn có thêm điểm hạng.' },
        go: { label: 'Đánh thử', onClick: () => bus.emit('ui:enterAssault', { kind: 'drill', back: 'pvp' }) },
      }),
      online ? raidRow() : null,
    ];
  };

  const logRow = (l: PvpLogItem) => {
    const loot = resourceText(l.loot);
    const what = l.attacking
      ? `${l.won ? 'Bạn đánh thắng' : 'Bạn đánh thua'} làng của ${l.opponent}`
      : l.won
        ? `Làng bạn đứng vững trước ${l.opponent}`
        : `${l.opponent} đánh thắng làng bạn`;
    const facts = [
      new Date(l.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }),
      l.percent === null ? '' : `phá được ${l.percent}% làng`,
      loot ? `${l.attacking ? 'cướp được' : 'bị cướp'} ${loot}` : '',
    ];
    return h(
      'article.pvp-log',
      { class: l.won ? 'won' : undefined },
      icon(l.attacking ? 'swords' : 'shield'),
      h('div', {}, h('h4', {}, what), h('p', {}, facts.filter(Boolean).join(', '))),
      l.stars ? starRow(l.stars) : null,
      h('b', {}, `${l.points >= 0 ? '+' : ''}${l.points} điểm`),
    );
  };

  const logView = (): (Node | null)[] => {
    if (!overview) return [note(error || 'Đang tải nhật ký...')];
    return overview.log.length ? overview.log.map(logRow) : [note('Chưa có trận nào.')];
  };

  const render = () => {
    // Bảng dựng lại sau mỗi lần chạm: trả tiêu điểm về đúng nút vừa bấm để dùng tiếp bằng bàn phím.
    const key = root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined;
    const body = tab === 'fight' ? fightView() : tab === 'village' ? villageView() : logView();
    const top = online
      ? h(
          'div.pvp-top',
          {},
          chipRow('Đấu người chơi', TABS.map(([id, label]) => ({ label, on: tab === id, onPick: () => ((tab = id), render()) }))),
          rank(),
        )
      : null;
    root.replaceChildren(...[top, ...body].filter((n): n is HTMLElement => !!n));
    if (key) root.querySelector<HTMLElement>(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  };

  rerender = render;
  render();
  if (online && (!overview || !opponents)) void load();
  return {
    el: root,
    dispose: () => {
      if (rerender === render) rerender = null;
    },
  };
}
