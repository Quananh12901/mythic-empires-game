/**
 * Bày trận thủ cho Đấu người chơi: một sân thật (nền của phe mình, thành ở bên phải, địch tới từ bên trái) có hai lớp.
 * Lớp Quân đặt tướng và lính, lớp Công sự đặt tháp, tường, bẫy và Trụ Hộ Thành. Vị trí các ô lấy đúng toạ độ của trận,
 * nên bày sao thì lúc đánh đứng y vậy. Kiểu dáng ở src/styles/pvp.css.
 */
import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { civTroops, troopDef } from '../../config/army';
import { CIVS } from '../../config/civilizations';
import { fieldArt, fieldUrl } from '../../config/fields';
import { FORT_AIM, FORT_AIMS, FORT_CELLS, FORT_DEFS, FORT_FIELD, FORT_PLANS, FORT_TYPES, fortBudget, fortPoints, fortPos, fortRow, planFort, ROUTE_LABEL, type FortAim, type FortPiece, type FortType } from '../../config/fort';
import { HEROES, heroTierOf, type HeroId } from '../../config/heroes';
import { LANE_FIELD } from '../../config/lane';
import { cellPos, PVP, suggestFormation, TOWER_SPOTS, towerCell, type Formation, type PvpSource, type TowerSpot } from '../../config/pvp';
import { button } from '../common';
import { h, icon } from '../dom';
import { fortIcon } from '../fortBoard';
import { heroFigure } from '../heroes/figure';
import { toast } from '../Toast';

type Unit = { hero: HeroId } | { kind: number };
type Layer = 'army' | 'fort';

export interface FieldState {
  formation: Formation;
  layer: Layer;
  /** Thẻ đang cầm ở mỗi lớp. */
  unit: Unit | null;
  piece: FortType | 'tower';
  /** Ô công sự đang chọn để đổi cách ngắm hoặc gỡ. */
  sel: number | null;
}
export const newField = (formation: Formation): FieldState => ({ formation, layer: 'army', unit: null, piece: 'arrow', sel: null });

/** Chiều cao mỗi thứ trên sân, đơn vị của trận (theo bảng LOOK ở scenes/defense/fort.ts). */
const FORT_TALL: Record<FortType | 'tower', number> = { arrow: 160, ballista: 96, catapult: 96, frost: 118, wall: 84, trap: 46, tower: 230 };
const GATE = LANE_FIELD.width - LANE_FIELD.gateX;
const at = (p: { x: number; y: number }) => `--d:${Math.round(GATE - p.x)};--y:${Math.round(p.y)}`;
const same = (a: Unit | null, b: Unit | null) => !!a && !!b && ('hero' in a ? 'hero' in b && a.hero === b.hero : 'kind' in b && a.kind === b.kind);

/** `changed`: vẽ lại bảng, `edited` là true khi trận hình đã đổi (cần lưu). */
export function formationField(s: FieldState, src: PvpSource, changed: (edited: boolean) => void): HTMLElement {
  const f = s.formation;
  const level = src.castleLevel;
  const fort = (f.fort ??= planFort(0, level, [towerCell(f.tower)]));
  const tower = towerCell(f.tower);
  const budget = fortBudget(level);
  const used = fortPoints(fort);
  const count = (t: FortType) => fort.filter((p) => p.type === t).length;
  const edit = () => {
    sfx.ui();
    changed(true);
  };
  const tierOf = (id: HeroId) => heroTierOf(src.heroes[id] ?? 1, HEROES[id]);
  const nameOf = (u: Unit) => ('hero' in u ? HEROES[u.hero].name : troopDef(u.kind).name);
  const levelOf = (u: Unit) => ('hero' in u ? src.heroes[u.hero] : src.troopLevels[u.kind]);

  /* ---------- Lớp Quân ---------- */
  const unitAt = (cell: number): Unit | null => f.guards.find((g) => g.cell === cell) ?? f.troops.find((t) => t.cell === cell) ?? null;
  const placeUnit = (cell: number) => {
    const here = unitAt(cell);
    const guards = f.guards.filter((g) => g.cell !== cell);
    const troops = f.troops.filter((t) => t.cell !== cell);
    const pick = s.unit;
    if (!pick || same(pick, here)) {
      if (!here) return toast('Chọn tướng hoặc lính ở dưới trước, rồi chạm ô để đặt');
      f.guards = guards;
      f.troops = troops;
    } else if ('hero' in pick) {
      const others = guards.filter((g) => g.hero !== pick.hero);
      if (others.length >= PVP.maxGuards) return toast(`Chỉ đặt được ${PVP.maxGuards} tướng. Gỡ bớt một tướng trước`, 'error');
      f.guards = [...others, { hero: pick.hero, cell }];
      f.troops = troops;
    } else {
      if (troops.length >= PVP.maxTroops) return toast(`Chỉ đặt được ${PVP.maxTroops} lính. Gỡ bớt một lính trước`, 'error');
      f.guards = guards;
      f.troops = [...troops, { kind: pick.kind, cell }];
    }
    edit();
  };
  const unitCell = (cell: number) => {
    const u = unitAt(cell);
    const what = u ? nameOf(u) : 'trống';
    const figure = !u ? null : 'hero' in u ? heroFigure(u.hero, tierOf(u.hero)) : h('i.pf-troop', { style: `background-image:url(assets/army/troop_${u.kind}.webp);animation-delay:${-cell * 0.13}s` });
    const inside = [figure, u ? h('b', {}, String(levelOf(u))) : null];
    const cls = u ? ('hero' in u ? 'hero' : 'troop') : '';
    const style = at(cellPos(cell));
    if (s.layer !== 'army') return u ? h('span.pf-cell.pf-ghost', { class: cls, style, 'aria-hidden': 'true' }, ...inside) : null;
    return h(
      'button.pf-cell',
      {
        type: 'button',
        class: cls || undefined,
        style,
        'data-k': `u${cell}`,
        'aria-label': `${ROUTE_LABEL[Math.floor(cell / PVP.cols)]}, cột ${(cell % PVP.cols) + 1}: ${what}`,
        title: u ? what : undefined,
        onclick: () => placeUnit(cell),
      },
      ...inside,
    );
  };

  /* ---------- Lớp Công sự ---------- */
  const towerSpots = Object.keys(TOWER_SPOTS) as TowerSpot[];
  const placeFort = (cell: number) => {
    if (cell === tower) {
      s.piece = 'tower';
      s.sel = null;
      return changed(false);
    }
    if (s.piece === 'tower') {
      const spot = towerSpots.find((k) => towerCell(k) === cell);
      if (!spot) return toast('Trụ Hộ Thành chỉ đứng được ở ba chỗ đang sáng');
      f.tower = spot;
      if (fort.some((p) => p.cell === cell)) {
        f.fort = fort.filter((p) => p.cell !== cell);
        toast('Đã gỡ công sự ở ô đặt Trụ Hộ Thành');
      }
      return edit();
    }
    if (fort.some((p) => p.cell === cell)) {
      s.sel = s.sel === cell ? null : cell;
      return changed(false);
    }
    s.sel = null;
    const d = FORT_DEFS[s.piece];
    if (count(s.piece) >= d.max) return toast(`Chỉ đặt được ${d.max} ${d.name}`, 'error');
    if (used + d.points > budget) return toast(`Còn ${budget - used} điểm, ${d.name} cần ${d.points}`, 'error');
    f.fort = [...fort, { type: s.piece, cell }];
    edit();
  };
  const fortCellEl = (cell: number) => {
    const p = fort.find((x) => x.cell === cell);
    const type = cell === tower ? 'tower' : p?.type;
    const pos = fortPos(cell, LANE_FIELD.width);
    const art = type
      ? h('img.pf-fort', { src: type === 'tower' ? 'assets/siege/bastion.webp' : `assets/fort/${type}.webp`, style: `--h:${FORT_TALL[type]}`, alt: '', draggable: 'false' })
      : null;
    const cls = [type ? 'filled' : '', type === 'tower' ? 'tower' : '', type === 'trap' ? 'trap' : '', cell === s.sel ? 'sel' : '', s.piece === 'tower' && towerSpots.some((k) => towerCell(k) === cell) ? 'spot' : ''].filter(Boolean).join(' ');
    if (s.layer !== 'fort') return art ? h('span.pf-cell.pf-site.pf-ghost', { class: cls, style: at(pos), 'aria-hidden': 'true' }, art) : null;
    const what = type === 'tower' ? 'Trụ Hộ Thành' : type ? FORT_DEFS[type].name : 'trống';
    return h(
      'button.pf-cell.pf-site',
      {
        type: 'button',
        class: cls || undefined,
        style: at(pos),
        'data-k': `f${cell}`,
        'aria-label': `${ROUTE_LABEL[fortRow(cell)]}, cột ${(cell % FORT_FIELD.cols) + 1} từ cổng: ${what}`,
        title: type ? what : undefined,
        onclick: () => placeFort(cell),
      },
      art,
    );
  };

  /* ---------- Khay chọn ---------- */
  const tile = (o: { k: string; img: HTMLElement; name: string; note: string; on: boolean; face?: boolean; dim?: boolean; tag?: string; civ?: string; onPick: () => void }) =>
    h(
      'button.pf-tile',
      {
        type: 'button',
        class: [o.on ? 'on' : '', o.dim ? 'dim' : '', o.face ? 'face' : ''].filter(Boolean).join(' ') || undefined,
        'aria-pressed': String(o.on),
        'data-k': o.k,
        style: o.civ ? `--civ:${o.civ}` : undefined,
        onclick: () => {
          sfx.ui();
          o.onPick();
          changed(false);
        },
      },
      o.img,
      h('strong', {}, o.name),
      h('small', {}, o.note),
      o.tag ? h('b', {}, o.tag) : null,
    );
  const pic = (url: string) => h('img', { src: url, alt: '', draggable: 'false' });
  const unitTile = (u: Unit) => {
    const on = same(s.unit, u);
    const hero = 'hero' in u ? u.hero : null;
    const n = 'hero' in u ? 0 : f.troops.filter((t) => t.kind === u.kind).length;
    return tile({
      k: hero ? `h${hero}` : `t${(u as { kind: number }).kind}`,
      img: pic(hero ? HEROES[hero].portrait(tierOf(hero)) : `assets/army/icon_${(u as { kind: number }).kind}.webp`),
      name: nameOf(u),
      note: `Cấp ${levelOf(u)}`,
      on,
      face: !!hero,
      tag: hero ? (f.guards.some((g) => g.hero === hero) ? 'Trên sân' : undefined) : n ? `x${n}` : undefined,
      civ: CIVS[hero ? HEROES[hero].civ : src.civ].color,
      onPick: () => (s.unit = on ? null : u),
    });
  };
  const fortTile = (t: FortType) =>
    tile({
      k: `p${t}`,
      img: fortIcon(t),
      name: FORT_DEFS[t].name,
      note: `${FORT_DEFS[t].points} điểm`,
      on: s.piece === t && s.sel === null,
      dim: count(t) >= FORT_DEFS[t].max || used + FORT_DEFS[t].points > budget,
      tag: `${count(t)}/${FORT_DEFS[t].max}`,
      onPick: () => {
        s.piece = t;
        s.sel = null;
      },
    });
  const tray =
    s.layer === 'army'
      ? h('div.pf-tray', { role: 'group', 'aria-label': 'Tướng và lính' }, ...(Object.keys(src.heroes) as HeroId[]).map((hero) => unitTile({ hero })), ...civTroops(src.civ).map((d) => unitTile({ kind: d.kind })))
      : h(
          'div.pf-tray.forts',
          { role: 'group', 'aria-label': 'Công sự' },
          ...FORT_TYPES.map(fortTile),
          tile({
            k: 'ptower',
            img: pic('assets/siege/bastion.webp'),
            name: 'Trụ Hộ Thành',
            note: TOWER_SPOTS[f.tower].label,
            on: s.piece === 'tower' && s.sel === null,
            onPick: () => {
              s.piece = 'tower';
              s.sel = null;
            },
          }),
        );

  /* ---------- Dòng giải thích ---------- */
  const armyInfo = () => h('p.pf-info', {}, s.unit ? h('span', {}, h('strong', {}, nameOf(s.unit)), 'kind' in s.unit ? ` (${troopDef(s.unit.kind).role.toLowerCase()})` : '', ': chạm một ô trên sân để đặt. Chạm lại ô đó để gỡ.') : 'Chọn tướng hoặc lính, rồi chạm ô trên sân. Chạm vào quân đã đặt để gỡ. Khi bạn bị đánh, máy điều khiển trận này.');
  const fortInfo = () => {
    const sel = fort.find((p) => p.cell === s.sel);
    const type = sel?.type ?? s.piece;
    if (type === 'tower') return h('p.pf-info', {}, h('span', {}, h('strong', {}, 'Trụ Hộ Thành'), ': trụ còn đứng thì nhà chính chỉ nhận 35% sát thương. Chạm một trong ba chỗ đang sáng để dời.'));
    const d = FORT_DEFS[type];
    const set = (next: FortPiece[]) => {
      f.fort = next;
      edit();
    };
    return h(
      'div.pf-info',
      {},
      h('span', {}, h('strong', {}, d.name), `: ${d.desc} ${d.counter}`),
      sel && d.aim
        ? h(
            'label',
            {},
            'Ngắm ',
            h(
              'select',
              { 'data-k': 'aim', onchange: (e) => set(fort.map((p) => (p === sel ? { ...p, aim: (e.target as HTMLSelectElement).value as FortAim } : p))) },
              ...FORT_AIMS.map((a) => h('option', { value: a, selected: a === (sel.aim ?? d.aim) }, FORT_AIM[a].label)),
            ),
          )
        : null,
      sel
        ? button('Gỡ', {
            variant: 'ghost',
            onClick: () => {
              s.sel = null;
              set(fort.filter((p) => p !== sel));
            },
          })
        : null,
    );
  };

  /* ---------- Thanh trên sân ---------- */
  const layerTab = (id: Layer, name: string, note: string) =>
    h(
      'button.pf-layer',
      {
        type: 'button',
        role: 'tab',
        'aria-selected': String(s.layer === id),
        'data-k': `l${id}`,
        onclick: () => {
          if (s.layer === id) return;
          sfx.ui();
          s.layer = id;
          s.sel = null;
          changed(false);
        },
      },
      h('strong', {}, name),
      h('small', {}, note),
    );
  const small = (label: string, k: string, onClick: () => void) => h('button.pf-small', { type: 'button', 'data-k': k, onclick: onClick }, label);
  const tools =
    s.layer === 'army'
      ? [
          small('Bày giúp', 'auto', () => {
            const g = suggestFormation(src);
            f.guards = g.guards;
            f.troops = g.troops;
            edit();
          }),
          small('Gỡ hết', 'clear', () => {
            f.guards = [];
            f.troops = [];
            edit();
          }),
        ]
      : [
          h(
            'select.pf-small',
            {
              'aria-label': 'Chọn kiểu bày sẵn',
              'data-k': 'plan',
              onchange: (e) => {
                s.sel = null;
                f.fort = planFort(Number((e.target as HTMLSelectElement).value), level, [tower]);
                edit();
              },
            },
            h('option', { value: '', selected: true, disabled: true }, 'Kiểu bày sẵn'),
            ...FORT_PLANS.map((p) => h('option', { value: String(p.id) }, `${p.name}: ${p.note}`)),
          ),
          small('Gỡ hết', 'clear', () => {
            s.sel = null;
            f.fort = [];
            edit();
          }),
        ];

  return h(
    'section.pf',
    {},
    h(
      'div.pf-stage',
      { class: fightSettings().reducedFx ? 'calm' : undefined },
      h(
        'div.pf-in',
        { style: `--court:url(/${fieldUrl(fieldArt('siege', src.civ))})`, role: 'group', 'aria-label': 'Sân bày trận: địch tới từ bên trái, cổng thành bên phải' },
        h('img.pf-city', { src: 'assets/lane/city_ally.webp', alt: '', draggable: 'false' }),
        h('span.pf-from', { 'aria-hidden': 'true' }, icon('swords'), 'Địch tới'),
        ...Array.from({ length: FORT_CELLS }, (_, c) => fortCellEl(c)),
        ...Array.from({ length: PVP.cols * PVP.rows }, (_, c) => unitCell(c)),
      ),
      h(
        'div.pf-bar',
        {},
        h('div.pf-layers', { role: 'tablist', 'aria-label': 'Lớp đang bày' }, layerTab('army', 'Quân', `Tướng ${f.guards.length}/${PVP.maxGuards}, lính ${f.troops.length}/${PVP.maxTroops}`), layerTab('fort', 'Công sự', `${used}/${budget} điểm`)),
        h('div.pf-tools', {}, ...tools),
      ),
    ),
    s.layer === 'army' ? armyInfo() : fortInfo(),
    tray,
  );
}
