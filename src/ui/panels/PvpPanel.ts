import { findOpponents, loadOverview, resourceText, saveDefense, startAttack, type PvpOpponent, type PvpOverview } from '../../account/pvp';
import { currentAccount } from '../../account/session';
import { sfx } from '../../audio/Sfx';
import { setFightSetting } from '../../battle/fightSettings';
import { civTroops, troopDef } from '../../config/army';
import { CIVS } from '../../config/civilizations';
import { HEROES, heroTierOf, type HeroId } from '../../config/heroes';
import {
  buildDefense,
  checkFormation,
  PVP,
  pvpSource,
  suggestFormation,
  TOWER_SPOTS,
  towerCell,
  type Formation,
  type PvpMode,
  type TowerSpot,
} from '../../config/pvp';
import { FORT_AIM, FORT_AIMS, FORT_DEFS, FORT_PLANS, FORT_TYPES, fortBudget, fortPoints, planFort, type FortAim, type FortPiece, type FortType } from '../../config/fort';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatDuration, formatNumber } from '../../utils/format';
import { button } from '../common';
import { h } from '../dom';
import { fortBoard, fortIcon } from '../fortBoard';
import { confirmDialog } from '../Modal';
import { toast } from '../Toast';

type PvpTab = 'fight' | 'defense' | 'log';
type Pick = { hero: HeroId } | { kind: number };

// Giữ ngoài hàm vì bảng Viễn chinh vẽ lại từ đầu mỗi khi có sự kiện, trận hình đang bày dở không được mất.
let tab: PvpTab = 'fight';
let overview: PvpOverview | null = null;
let opponents: PvpOpponent[] | null = null;
let draft: Formation | null = null;
let draftRaid = false;
let dirty = false;
let picked: Pick | null = null;
let fortPick: FortType = 'arrow';
let fortSel: number | null = null;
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

/** Quên dữ liệu máy chủ đã tải, để lần mở bảng sau tải lại. */
export function refreshPvp(): void {
  overview = null;
  opponents = null;
}

/** Tab Đấu người chơi: tìm đối thủ, bày trận thủ và nhật ký. */
export function pvpView(): PvpViewHandle {
  const root = h('div.campaign-list.pvp');
  const online = !!currentAccount();
  const src = pvpSource(game().data);
  if (!online) tab = 'defense';
  draft ??= suggestFormation(src);

  const load = async () => {
    if (loading) return;
    loading = true;
    error = '';
    try {
      overview = await loadOverview();
      if (!dirty) {
        draftRaid = overview.me.raid;
        if (overview.me.formation) draft = overview.me.formation;
      }
      opponents = await findOpponents();
    } catch (err) {
      error = msg(err);
    }
    loading = false;
    rerender?.();
  };

  const header = () => {
    if (!online) return h('p.campaign-intro', {}, 'Đăng nhập để đấu với người chơi khác. Khi chưa đăng nhập, bạn vẫn bày được trận thủ và đánh thử.');
    const me = overview?.me;
    return h(
      'div.tower-progress',
      {},
      h('div.tower-best', {}, h('span.muted', {}, 'Điểm hạng'), h('strong', {}, me ? formatNumber(me.rating) : '...')),
      h('div.tower-best', {}, h('span.muted', {}, 'Công thắng / thua'), h('strong', {}, me ? `${me.wins} / ${me.losses}` : '...')),
      h('div.tower-best', {}, h('span.muted', {}, 'Lượt đánh còn lại'), h('strong', {}, overview ? `${overview.attacksLeft}/${PVP.attacksPerDay}` : '...')),
    );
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

  const opponentCard = (o: PvpOpponent) => {
    const noTurns = loading || !overview?.attacksLeft;
    return h(
      'article.campaign-stage',
      {},
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: o.bot ? 'tier-common' : 'tier-elite' }, o.bot ? 'Máy' : 'Người chơi'),
        h('span.campaign-rec', {}, `${formatNumber(o.rating)} điểm`),
      ),
      h('h3.campaign-title', {}, o.name),
      h('p.campaign-lore', {}, `Tướng mạnh nhất cấp ${o.heroLevel}, Thành chính cấp ${o.castleLevel}. Thắng được ${o.gain} điểm, thua mất ${o.loss} điểm.`),
      h(
        'div.campaign-actions',
        {},
        button('Đấu điểm hạng', { variant: 'gold', disabled: noTurns, onClick: () => void go(o, 'ranked') }),
        o.raidable
          ? button('Cướp tài nguyên', {
              variant: 'red',
              disabled: noTurns,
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
    if (!opponents) return [h('p.campaign-intro', {}, error || 'Đang tìm đối thủ...')];
    return [
      h('p.campaign-intro', {}, 'Chọn đối thủ là tính một lượt. Rời trận giữa chừng tính là thua. Nút Cướp tài nguyên chỉ hiện khi cả hai bên cùng bật Chế độ cướp.'),
      h('div.siege-grid', {}, ...opponents.map(opponentCard)),
      h('div.campaign-actions', {}, button('Tìm đối thủ khác', { variant: 'ghost', disabled: loading, onClick: () => void load() })),
    ];
  };

  const unitImg = (p: Pick) =>
    'hero' in p
      ? h('img', { src: HEROES[p.hero].portrait(heroTierOf(src.heroes[p.hero] ?? 1, HEROES[p.hero])), alt: '', draggable: 'false' })
      : h('img', { src: `assets/army/icon_${p.kind}.webp`, alt: '', draggable: 'false' });
  const unitName = (p: Pick) => ('hero' in p ? HEROES[p.hero].name : troopDef(p.kind).name);
  const at = (cell: number): Pick | null => draft!.guards.find((g) => g.cell === cell) ?? draft!.troops.find((t) => t.cell === cell) ?? null;

  const place = (cell: number) => {
    const f = draft!;
    const here = at(cell);
    const clearCell = () => {
      f.guards = f.guards.filter((g) => g.cell !== cell);
      f.troops = f.troops.filter((t) => t.cell !== cell);
    };
    const same = here && picked && ('hero' in picked ? 'hero' in here && here.hero === picked.hero : 'kind' in here && here.kind === picked.kind);
    if (!picked || same) {
      if (!here) return toast('Chọn tướng hoặc lính ở dưới trước, rồi chạm ô để đặt');
      clearCell();
    } else if ('hero' in picked) {
      const hero = picked.hero;
      const others = f.guards.filter((g) => g.hero !== hero && g.cell !== cell);
      if (others.length >= PVP.maxGuards) return toast(`Chỉ đặt được ${PVP.maxGuards} tướng. Gỡ bớt một tướng trước`, 'error');
      clearCell();
      f.guards = [...others, { hero, cell }];
    } else {
      const others = f.troops.filter((t) => t.cell !== cell);
      if (others.length >= PVP.maxTroops) return toast(`Chỉ đặt được ${PVP.maxTroops} lính. Gỡ bớt một lính trước`, 'error');
      clearCell();
      f.troops = [...f.troops, { kind: picked.kind, cell }];
    }
    dirty = true;
    sfx.ui();
    render();
  };

  const pickBtn = (p: Pick, label: string, note: string) => {
    const on = !!picked && ('hero' in p ? 'hero' in picked && picked.hero === p.hero : 'kind' in picked && picked.kind === p.kind);
    return h(
      'button.deploy-hero-pick',
      {
        type: 'button',
        class: on ? 'active' : undefined,
        'aria-pressed': String(on),
        style: `--civ:${CIVS['hero' in p ? HEROES[p.hero].civ : src.civ].color}`,
        onclick: () => {
          picked = on ? null : p;
          render();
        },
      },
      unitImg(p),
      h('span', {}, h('strong', {}, label), h('small', {}, note)),
    );
  };

  const save = async () => {
    const f = checkFormation(draft, src);
    if (typeof f === 'string') return toast(f, 'error');
    if (loading) return;
    loading = true;
    render();
    try {
      const r = await saveDefense(f, draftRaid);
      draft = r.formation;
      dirty = false;
      toast('Đã lưu trận thủ', 'success');
    } catch (err) {
      toast(msg(err), 'error');
    }
    loading = false;
    if (rerender) void load();
  };

  /** Bố phòng trước cổng: chọn loại, chạm ô để đặt, chạm công sự để đổi cách ngắm hoặc gỡ. */
  const fortView = (): HTMLElement => {
    const f = draft!;
    const level = src.castleLevel ?? 1;
    const tower = towerCell(f.tower);
    const list = (f.fort ??= planFort(0, level, [tower]));
    const set = (next: FortPiece[]) => {
      f.fort = next;
      dirty = true;
      sfx.ui();
      render();
    };
    const used = fortPoints(list);
    const max = fortBudget(level);
    const count = (t: FortType) => list.filter((p) => p.type === t).length;
    const sel = list.find((p) => p.cell === fortSel);
    const onCell = (cell: number) => {
      if (list.some((p) => p.cell === cell)) {
        fortSel = fortSel === cell ? null : cell;
        return render();
      }
      fortSel = null;
      const d = FORT_DEFS[fortPick];
      if (count(fortPick) >= d.max) return toast(`Chỉ đặt được ${d.max} ${d.name}`, 'error');
      if (used + d.points > max) return toast(`Còn ${max - used} điểm, ${d.name} cần ${d.points}`, 'error');
      set([...list, { type: fortPick, cell }]);
    };
    const plan = h(
      'select.fort-plan',
      {
        'aria-label': 'Chọn kiểu bày sẵn',
        onchange: (e) => {
          fortSel = null;
          set(planFort(Number((e.target as HTMLSelectElement).value), level, [tower]));
        },
      },
      h('option', { value: '', selected: true, disabled: true }, 'Kiểu bày sẵn'),
      ...FORT_PLANS.map((p) => h('option', { value: String(p.id) }, `${p.name}: ${p.note}`)),
    );
    const d = FORT_DEFS[sel?.type ?? fortPick];
    return h(
      'div.pvp-fort',
      {},
      h(
        'div.fort-head',
        {},
        h('strong', {}, 'Bố phòng'),
        h('span.fort-budget', {}, `${used}/${max} điểm`),
        plan,
        h('button.btn.btn-ghost.fort-small', { type: 'button', onclick: () => ((fortSel = null), set([])) }, 'Gỡ hết'),
      ),
      h(
        'div.fort-palette',
        {},
        ...FORT_TYPES.map((t) =>
          h(
            'button.fort-pick',
            {
              type: 'button',
              class: `${fortPick === t && !sel ? 'on ' : ''}${count(t) >= FORT_DEFS[t].max || used + FORT_DEFS[t].points > max ? 'poor' : ''}`.trim() || undefined,
              'aria-pressed': String(fortPick === t),
              onclick: () => {
                fortPick = t;
                fortSel = null;
                render();
              },
            },
            fortIcon(t),
            h('strong', {}, FORT_DEFS[t].name),
            h('small', {}, `${FORT_DEFS[t].points} điểm · ${count(t)}/${FORT_DEFS[t].max}`),
          ),
        ),
      ),
      fortBoard({ list, tower, gateRight: true, selected: fortSel, onCell }),
      h(
        'div.fort-info',
        { class: sel ? 'sel' : undefined },
        h('span', {}, h('strong', {}, `${d.name}: `), `${d.desc} ${d.counter}`),
        sel
          ? h(
              'div.fort-actions',
              {},
              d.aim
                ? h(
                    'label.fort-aim',
                    {},
                    'Ngắm ',
                    h(
                      'select',
                      { onchange: (e) => set(list.map((p) => (p === sel ? { ...p, aim: (e.target as HTMLSelectElement).value as FortAim } : p))) },
                      ...FORT_AIMS.map((a) => h('option', { value: a, selected: a === (sel.aim ?? d.aim) }, FORT_AIM[a].label)),
                    ),
                  )
                : null,
              h('button.btn.btn-ghost.fort-small', { type: 'button', onclick: () => ((fortSel = null), set(list.filter((p) => p !== sel))) }, 'Gỡ'),
            )
          : null,
      ),
    );
  };

  const practice = () => {
    const f = checkFormation(draft, src);
    if (typeof f === 'string') return toast(f, 'error');
    setFightSetting('autoAdvance', false);
    bus.emit('ui:enterDefense', {
      stage: 1,
      mode: 'siege',
      pvp: { id: null, mode: 'ranked', name: 'bạn', bot: false, defense: buildDefense(f, src), gain: 0, loss: 0, loot: {} },
    });
  };

  const defenseView = (): (Node | null)[] => {
    const f = draft!;
    const me = overview?.me;
    const locked = !!me?.raid && me.raidLockUntil > Date.now();
    const raidBox = h('input', { type: 'checkbox', checked: draftRaid, disabled: locked && draftRaid }) as HTMLInputElement;
    raidBox.addEventListener('change', () => {
      draftRaid = raidBox.checked;
      dirty = true;
      render();
    });
    const raidNote = locked
      ? `Bạn vừa đi cướp, còn ${until(me!.raidLockUntil)} nữa mới tắt được.`
      : draftRaid
        ? `Bạn cướp được người khác và cũng có thể bị cướp: mỗi lần tối đa 10% số vàng, gỗ, đá vượt mức ${formatNumber(PVP.lootSafe)}. Tri thức không bị cướp. Bị cướp xong bạn có khiên 8 giờ.`
        : 'Đang tắt: các trận chỉ tính điểm hạng, không ai lấy được tài nguyên của bạn.';
    return [
      h('p.campaign-intro', {}, 'Chọn tướng hoặc lính rồi chạm vào ô để đặt. Chạm lại đúng ô đó để gỡ. Khi bạn bị đánh, máy điều khiển trận này với cấp tướng và lính hiện tại của bạn. Nếu bạn chưa bày, game dùng sẵn một trận gợi ý.'),
      h(
        'div.pvp-board',
        { role: 'group', 'aria-label': 'Sân bày trận' },
        h('span.pvp-side', {}, 'Địch tới'),
        h(
          'div.pvp-grid',
          { style: `--cols:${PVP.cols}` },
          ...Array.from({ length: PVP.cols * PVP.rows }, (_, cell) => {
            const u = at(cell);
            return h(
              'button.pvp-cell',
              {
                type: 'button',
                class: u ? ('hero' in u ? 'hero' : 'troop') : undefined,
                'aria-label': `Hàng ${Math.floor(cell / PVP.cols) + 1}, cột ${(cell % PVP.cols) + 1}: ${u ? unitName(u) : 'trống'}`,
                title: u ? unitName(u) : undefined,
                onclick: () => place(cell),
              },
              u ? unitImg(u) : null,
            );
          }),
        ),
        h('span.pvp-side', {}, 'Cổng thành'),
      ),
      h('div.deploy-squad', {}, h('span.deploy-squad-lbl', {}, `Tướng trấn thủ ${f.guards.length}/${PVP.maxGuards}`), h('div.deploy-squad-list', {}, ...(Object.keys(src.heroes) as HeroId[]).map((id) => pickBtn({ hero: id }, HEROES[id].name, `Cấp ${src.heroes[id]}`)))),
      h('div.deploy-squad', {}, h('span.deploy-squad-lbl', {}, `Lính ${f.troops.length}/${PVP.maxTroops}`), h('div.deploy-squad-list', {}, ...civTroops(src.civ).map((d) => pickBtn({ kind: d.kind }, d.name, `${d.role}, cấp ${src.troopLevels[d.kind]}`)))),
      h(
        'div.deploy-squad',
        {},
        h('span.deploy-squad-lbl', {}, 'Trụ Hộ Thành'),
        h(
          'div.siege-fronts',
          {},
          ...(Object.keys(TOWER_SPOTS) as TowerSpot[]).map((k) =>
            h(
              'button.siege-front',
              {
                type: 'button',
                class: f.tower === k ? 'active' : undefined,
                'aria-pressed': String(f.tower === k),
                onclick: () => {
                  f.tower = k;
                  // Trụ chiếm một ô ngả giữa: công sự đang ở ô đó phải nhường.
                  if (f.fort?.some((p) => p.cell === towerCell(k))) {
                    f.fort = f.fort.filter((p) => p.cell !== towerCell(k));
                    fortSel = null;
                    toast('Đã gỡ công sự ở ô đặt Trụ Hộ Thành');
                  }
                  dirty = true;
                  render();
                },
              },
              TOWER_SPOTS[k].label,
            ),
          ),
        ),
      ),
      fortView(),
      online ? h('div.pvp-raid', {}, h('label', {}, raidBox, h('strong', {}, 'Chế độ cướp')), h('p.campaign-lore', {}, raidNote)) : null,
      online && me && me.shieldUntil > Date.now() ? h('p.campaign-intro', {}, `Khiên chống cướp còn ${until(me.shieldUntil)}.`) : null,
      h(
        'div.campaign-actions',
        {},
        button('Đánh thử', { variant: 'ghost', disabled: loading, onClick: practice }),
        online ? button(dirty || !me?.formation ? 'Lưu trận thủ' : 'Đã lưu', { variant: 'gold', disabled: loading || (!dirty && !!me?.formation), onClick: () => void save() }) : null,
      ),
    ];
  };

  const logView = (): (Node | null)[] => {
    if (!overview) return [h('p.campaign-intro', {}, error || 'Đang tải nhật ký...')];
    if (!overview.log.length) return [h('p.campaign-intro', {}, 'Chưa có trận nào.')];
    return overview.log.map((l) => {
      const loot = resourceText(l.loot);
      const what = l.attacking ? (l.won ? 'Bạn phá được thành của' : 'Bạn đánh thua') : l.won ? 'Bạn thủ thắng' : 'Thành của bạn bị phá bởi';
      return h(
        'article.quest-card',
        { class: l.won ? 'ready' : undefined },
        h(
          'div.quest-main',
          {},
          h('h4', {}, `${what} ${l.opponent}`),
          h('p.muted', {}, `${new Date(l.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}${loot ? `. ${l.attacking ? 'Cướp được' : 'Bị cướp'} ${loot}` : ''}`),
        ),
        h('strong', { class: l.points < 0 ? 'warn' : undefined }, `${l.points >= 0 ? '+' : ''}${l.points} điểm`),
      );
    });
  };

  const render = () => {
    const tabs: [PvpTab, string][] = online ? [['fight', 'Tìm đối thủ'], ['defense', 'Trận thủ'], ['log', 'Nhật ký']] : [['defense', 'Trận thủ']];
    const body = tab === 'fight' ? fightView() : tab === 'defense' ? defenseView() : logView();
    root.replaceChildren(
      header(),
      h(
        'div.siege-fronts',
        { role: 'tablist', 'aria-label': 'Đấu người chơi' },
        ...tabs.map(([id, label]) =>
          h(
            'button.siege-front',
            {
              type: 'button',
              role: 'tab',
              class: tab === id ? 'active' : undefined,
              'aria-selected': String(tab === id),
              onclick: () => {
                tab = id;
                render();
              },
            },
            label,
          ),
        ),
      ),
      ...body.filter((n): n is Node => !!n),
    );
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
