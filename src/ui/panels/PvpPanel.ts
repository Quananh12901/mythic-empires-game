import { findOpponents, loadOverview, resourceText, saveDefense, startAttack, type PvpLogItem, type PvpOpponent, type PvpOverview } from '../../account/pvp';
import { currentAccount } from '../../account/session';
import { setFightSetting } from '../../battle/fightSettings';
import { fieldArt, fieldUrl } from '../../config/fields';
import { buildDefense, checkFormation, PVP, pvpSource, suggestFormation, type PvpMode } from '../../config/pvp';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatDuration, formatNumber } from '../../utils/format';
import { chipRow } from '../campaign/ModeStage';
import { button } from '../common';
import { h, icon } from '../dom';
import { confirmDialog } from '../Modal';
import { formationField, newField, type FieldState } from '../pvp/FormationField';
import { toast } from '../Toast';

type PvpTab = 'fight' | 'defense' | 'log';
const TABS: [PvpTab, string][] = [['fight', 'Tìm đối thủ'], ['defense', 'Trận thủ'], ['log', 'Nhật ký']];

// Giữ ngoài hàm vì bảng Viễn chinh vẽ lại từ đầu mỗi khi có sự kiện, trận hình đang bày dở không được mất.
let tab: PvpTab = 'fight';
let overview: PvpOverview | null = null;
let opponents: PvpOpponent[] | null = null;
let field: FieldState | null = null;
let raid = false;
let dirty = false;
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
}

/** Dòng dưới tên trang khi chưa đăng nhập. */
export const pvpOfflineNote = () => (currentAccount() ? null : 'Đăng nhập để lưu trận thủ và đấu với người chơi khác. Khi chưa đăng nhập, bạn vẫn bày trận và đánh thử được.');

/** Trang Đấu người chơi: tìm đối thủ, bày trận thủ và nhật ký. */
export function pvpView(): PvpViewHandle {
  const root = h('div.pvp');
  const online = !!currentAccount();
  const src = pvpSource(game().data);
  if (!online) tab = 'defense';
  const st = (field ??= newField(suggestFormation(src)));

  const load = async () => {
    if (loading) return;
    loading = true;
    error = '';
    try {
      overview = await loadOverview();
      if (!dirty) {
        raid = overview.me.raid;
        if (overview.me.formation) st.formation = overview.me.formation;
      }
      opponents = await findOpponents();
    } catch (err) {
      error = msg(err);
    }
    loading = false;
    rerender?.();
  };

  const go = async (o: PvpOpponent, mode: PvpMode) => {
    if (loading) return;
    loading = true;
    render();
    try {
      const battle = await startAttack(o.target, mode);
      refreshPvp();
      loading = false;
      setFightSetting('autoAdvance', false);
      bus.emit('ui:enterDefense', { stage: 1, mode: 'siege', pvp: battle });
    } catch (err) {
      loading = false;
      toast(msg(err), 'error');
      if (rerender) void load();
    }
  };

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

  const foeCard = (o: PvpOpponent) => {
    const off = loading || !overview?.attacksLeft;
    return h(
      'article.pvp-foe',
      {},
      h(
        'div.pvp-foe-art',
        { style: `--court:url(/${fieldUrl(fieldArt('siege', null, true))})` },
        h('img', { src: 'assets/lane/castle_foe.webp', alt: '', draggable: 'false' }),
        h('span', {}, o.bot ? 'Máy' : 'Người chơi'),
        h('b', {}, `${formatNumber(o.rating)} điểm`),
      ),
      h('h3', {}, o.name),
      h('p', {}, `Tướng mạnh nhất cấp ${o.heroLevel}`, h('br'), `Thành chính cấp ${o.castleLevel}`),
      h('p.pvp-stake', {}, h('span', {}, 'Thắng ', h('b', {}, `+${o.gain}`)), h('span', {}, 'Thua ', h('b', {}, `-${o.loss}`))),
      h(
        'div.pvp-foe-go',
        {},
        button('Đấu điểm hạng', { variant: 'gold', disabled: off, onClick: () => void go(o, 'ranked') }),
        o.raidable
          ? button('Cướp tài nguyên', {
              variant: 'red',
              disabled: off,
              onClick: () =>
                confirmDialog(
                  'Đi cướp',
                  `Thắng thì lấy được một phần vàng, gỗ, đá của ${o.name}. Sau trận này, Chế độ cướp của bạn phải bật thêm 24 giờ.`,
                  'Đi cướp',
                  () => void go(o, 'raid'),
                  true,
                ),
            })
          : null,
      ),
    );
  };

  const fightView = (): (Node | null)[] => {
    if (!opponents) return [note(error || 'Đang tìm đối thủ...')];
    return [
      note('Chọn đối thủ là tính một lượt. Rời trận giữa chừng tính là thua. Nút Cướp tài nguyên chỉ hiện khi cả hai bên cùng bật Chế độ cướp.'),
      h('div.pvp-foes', {}, ...opponents.map(foeCard)),
      h('div.pvp-foot', {}, button('Tìm đối thủ khác', { variant: 'ghost', disabled: loading, onClick: () => void load() })),
    ];
  };

  const checked = () => {
    const f = checkFormation(st.formation, src);
    if (typeof f !== 'string') return f;
    toast(f, 'error');
    return null;
  };

  const save = async () => {
    const f = checked();
    if (!f || loading) return;
    loading = true;
    render();
    try {
      st.formation = (await saveDefense(f, raid)).formation;
      dirty = false;
      toast('Đã lưu trận thủ', 'success');
    } catch (err) {
      toast(msg(err), 'error');
    }
    loading = false;
    if (rerender) void load();
  };

  const practice = () => {
    const f = checked();
    if (!f) return;
    setFightSetting('autoAdvance', false);
    bus.emit('ui:enterDefense', {
      stage: 1,
      mode: 'siege',
      pvp: { id: null, mode: 'ranked', name: 'bạn', bot: false, defense: buildDefense(f, src), gain: 0, loss: 0, loot: {} },
    });
  };

  const raidRow = () => {
    const me = overview?.me;
    const locked = !!me?.raid && me.raidLockUntil > Date.now();
    const box = h('input', { type: 'checkbox', checked: raid, disabled: locked && raid, 'data-k': 'raid' }) as HTMLInputElement;
    box.addEventListener('change', () => {
      raid = box.checked;
      dirty = true;
      render();
    });
    const text = locked
      ? `Bạn vừa đi cướp, còn ${until(me!.raidLockUntil)} nữa mới tắt được.`
      : raid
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

  const defenseView = (): (Node | null)[] => {
    const saved = !dirty && !!overview?.me.formation;
    return [
      formationField(st, src, (edited) => {
        if (edited) dirty = true;
        render();
      }),
      online ? raidRow() : null,
      h(
        'div.pvp-foot',
        {},
        button('Đánh thử', { variant: online ? 'ghost' : 'gold', disabled: loading, onClick: practice }),
        online ? button(saved ? 'Đã lưu' : 'Lưu trận thủ', { variant: 'gold', disabled: loading || saved, onClick: () => void save() }) : null,
      ),
    ];
  };

  const logRow = (l: PvpLogItem) => {
    const loot = resourceText(l.loot);
    const what = l.attacking ? (l.won ? 'Bạn phá được thành của' : 'Bạn đánh thua') : l.won ? 'Bạn thủ thắng' : 'Thành của bạn bị phá bởi';
    return h(
      'article.pvp-log',
      { class: l.won ? 'won' : undefined },
      icon(l.attacking ? 'swords' : 'shield'),
      h(
        'div',
        {},
        h('h4', {}, `${what} ${l.opponent}`),
        h('p', {}, `${new Date(l.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}${loot ? `. ${l.attacking ? 'Cướp được' : 'Bị cướp'} ${loot}` : ''}`),
      ),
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
    const body = tab === 'fight' ? fightView() : tab === 'defense' ? defenseView() : logView();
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
