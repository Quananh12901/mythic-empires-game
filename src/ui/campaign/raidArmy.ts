/** Bảng xếp quân cho trận Đánh làng: chọn số lính từng loại trong giới hạn chỗ quân. */
import { sfx } from '../../audio/Sfx';
import { civTroops, troopDef } from '../../config/army';
import { fitArmy, raidTraits, spaceUsed, suggestArmy, type RaidArmy } from '../../config/assault';
import { CIVS, type CivId } from '../../config/civilizations';
import { isSiegeKind, SIEGE_TROOP_DEFS, siegeTroopDef } from '../../config/siegeTroops';
import { game } from '../../core/GameContext';
import { button } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';

/** Giữ nút chừng này (ms) thì số chạy liên tục. */
const HOLD_AFTER = 380;
const HOLD_EVERY = 80;

/** Nút cộng, trừ: bấm một lần đổi một, giữ thì chạy liên tục. */
function stepButton(sign: 1 | -1, label: string, step: () => boolean): HTMLButtonElement {
  let timer = 0;
  let held = false;
  const stop = () => window.clearTimeout(timer);
  const again = () => {
    held = true;
    if (step()) timer = window.setTimeout(again, HOLD_EVERY);
  };
  return h(
    'button.ra-step',
    {
      type: 'button',
      'aria-label': label,
      onpointerdown: () => {
        stop();
        held = false;
        timer = window.setTimeout(again, HOLD_AFTER);
      },
      onpointerup: stop,
      onpointerleave: stop,
      onpointercancel: stop,
      onclick: () => {
        if (!held && step()) sfx.ui();
        held = false;
      },
      oncontextmenu: (e) => e.preventDefault(),
    },
    sign > 0 ? '+' : '−',
  ) as HTMLButtonElement;
}

export function openRaidArmy(): void {
  const { assault, troops } = game();
  const roster = assault.roster;
  const space = assault.space;
  let army: RaidArmy = { ...assault.army(roster) };
  /** Còn đang dùng đội xếp sẵn: đội tự đổi theo khi có thêm chỗ quân hay loại lính mới. */
  let preset = !assault.custom;
  let changed = false;

  const rows = new Map<number, () => void>();
  const count = h('b');
  const fill = h('i');
  const note = h('span');
  const bar = h('div.ra-space', { role: 'status' }, h('span', {}, 'Chỗ quân ', count), h('div.ra-fill', { 'aria-hidden': 'true' }, fill), note);

  const refresh = () => {
    const used = spaceUsed(army);
    count.textContent = `${used}/${space}`;
    fill.style.width = `${Math.min(100, (used / space) * 100)}%`;
    bar.classList.toggle('full', used >= space);
    note.textContent = used < space ? `Còn trống ${space - used} chỗ` : 'Đã đầy chỗ';
    rows.forEach((f) => f());
  };
  const set = (next: RaidArmy, asPreset = false) => {
    army = next;
    preset = asPreset;
    changed = true;
    refresh();
  };
  const step = (kind: number, d: 1 | -1) => (): boolean => {
    const n = (army[kind] ?? 0) + d;
    if (n < 0 || (d > 0 && spaceUsed(army) + raidTraits(kind).space > space)) return false;
    set({ ...army, [kind]: n });
    return true;
  };

  const row = (kind: number): HTMLElement => {
    const def = troopDef(kind);
    const siege = siegeTroopDef(kind);
    const open = roster.includes(kind);
    const slots = raidTraits(kind).space;
    const n = h('output', {}, '0');
    const less = stepButton(-1, `Bớt một ${def.name}`, step(kind, -1));
    const more = stepButton(1, `Thêm một ${def.name}`, step(kind, 1));
    const el = h(
      'div.ra-row',
      { class: open ? undefined : 'locked', 'data-kind': String(kind) },
      h('img', { src: `assets/army/icon_${kind}.webp`, alt: '', draggable: 'false' }),
      h(
        'div.ra-text',
        {},
        h('strong', {}, def.name),
        h('small', {}, `${def.role} · ${slots} chỗ`, h('span.ra-lv', {}, ` · Cấp ${troops.level(kind)}`)),
        siege ? h('p', {}, siege.hint) : null,
      ),
      open ? h('div.ra-count', {}, less, n, more) : h('span.ra-lock', {}, icon('lock'), `Doanh trại cấp ${siege?.unlock ?? 1}`),
    );
    rows.set(kind, () => {
      const have = army[kind] ?? 0;
      n.textContent = String(have);
      el.classList.toggle('has', have > 0);
      less.disabled = have <= 0;
      more.disabled = spaceUsed(army) + slots > space;
    });
    return el;
  };
  const group = (title: string, kinds: readonly number[]) => h('section.ra-group', {}, h('h3', {}, title), h('div.ra-list', {}, ...kinds.map(row)));
  const civs = [...new Set(roster.map((k) => troopDef(k).civ).filter((c): c is CivId => !!c))];

  const groups = civs.map((c) =>
    group(
      `${CIVS[c].troopName} ${CIVS[c].name}`,
      civTroops(c).map((d) => d.kind),
    ),
  );
  const siege = group(
    'Quân công thành',
    SIEGE_TROOP_DEFS.map((d) => d.kind),
  );
  // Chưa gọi được loại quân công thành nào thì để lính đang có lên trước.
  if (roster.some(isSiegeKind)) groups.unshift(siege);
  else groups.push(siege);

  const camp = troops.barracksLevel;
  const modal = openModal({
    title: 'Xếp quân',
    subtitle: 'Lính ngã trong trận không mất, trận sau lại có đủ',
    className: 'modal-raid-army',
    onClose: () => {
      if (changed) assault.setArmy(preset ? null : fitArmy(army, roster, space));
    },
    content: () =>
      h(
        'div.ra',
        {},
        h('p.ra-note', {}, camp ? 'Nâng Doanh trại hoặc xây thêm để có nhiều chỗ quân hơn.' : 'Xây Doanh trại để có thêm chỗ quân và gọi được quân công thành.'),
        ...groups,
        h(
          'div.ra-foot',
          {},
          bar,
          h(
            'div.ra-act',
            {},
            button('Bỏ hết', { variant: 'ghost', onClick: () => (sfx.ui(), set({})) }),
            button('Xếp sẵn', { variant: 'blue', title: 'Lấy lại đội hình máy gợi ý', onClick: () => (sfx.ui(), set(suggestArmy(roster, space), true)) }),
            button('Xong', { variant: 'gold', onClick: () => modal.close() }),
          ),
        ),
      ),
  });
  refresh();
}
