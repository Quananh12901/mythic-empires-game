/**
 * Khuôn chung cho trang của một chế độ trong Viễn chinh: sân sắp đánh làm nền, quân địch đứng chờ bên trái,
 * thẻ thông tin bên phải, hàng ô chọn trận ở dưới. Kiểu dáng ở src/styles/modes.css.
 */
import { sfx } from '../../audio/Sfx';
import type { FieldSpec } from '../../battle/assault/field';
import { fieldBeasts } from '../../battle/assault/fieldSides';
import { fightSettings } from '../../battle/fightSettings';
import type { EnemyType } from '../../config/defense';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import type { HeroId } from '../../config/heroes';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { starRow } from '../stars';
import { enemyFace } from './CampaignMap';

/** Quái của các trận giữ thành và công thành dùng chung tranh với quái ở đấu trường. */
const UNIT_OF: Record<EnemyType, ForestUnitId> = {
  grunt: 'shadowSoldier',
  runner: 'shadowRunner',
  brute: 'shadowBrute',
  salamander: 'salamander',
  golem: 'lavaGolem',
  treantBoss: 'treantBoss',
  infernoBoss: 'infernoLord',
};
export const unitsOf = (types: readonly EnemyType[]): ForestUnitId[] => types.map((t) => UNIT_OF[t]);

/** Mỗi loại một lần, con to đứng trước. */
export const kindsOf = (units: readonly ForestUnitId[]): ForestUnitId[] => [...new Set(units)].sort((a, b) => FOREST_UNITS[b].height - FOREST_UNITS[a].height);

/** Hàng hình quái kèm số lượng. */
export function faceRow(units: readonly ForestUnitId[]): HTMLElement {
  return h('div.enemy-faces', {}, ...kindsOf(units).map((u) => enemyFace(u, units.filter((x) => x === u).length)));
}

/**
 * Hàng hình quái của một trận trên sân trống, đếm theo đội đang mang: càng đông Phó tướng thì bầy càng đông, chia thành nhiều đợt.
 * Trận chỉ có một con quái thì không cần hàng này: tranh lớn và tên trận đã nói rồi.
 */
export function fieldFoes(make: (lead: HeroId, angle: number, mates: readonly TeamMemberSpec[]) => FieldSpec): (HTMLElement | null)[] {
  const { team, mates } = game().heroes.battleSquad();
  const spec = make(team[0], 0, mates);
  const units = fieldBeasts(spec);
  return [
    units.length > 1 ? faceRow(units) : null,
    spec.waves.length > 1 ? h('p.muted.foe-waves', {}, `Quái ra ${spec.waves.length} đợt. Mang nhiều Phó tướng thì quái đông hơn.`) : null,
  ];
}

/** Tranh quái đứng chờ: ô đầu tiên của tấm 4×2. */
export const unitArt = (unit: ForestUnitId): string => `background-image:url(${FOREST_UNITS[unit].sheets.base.path}.webp)`;

/** Một nhân vật trên sân. `size` so với tướng: 1 là cao bằng tướng. */
export interface CastMember {
  size: number;
  el: HTMLElement;
}
export const foe = (unit: ForestUnitId): CastMember => ({ size: FOREST_UNITS[unit].height, el: h('i.ms-foe', { style: unitArt(unit) }) });
export const soldier = (kind: number, size = 0.95): CastMember => ({ size, el: h('i.ms-soldier', { style: `background-image:url(assets/army/troop_${kind}.webp)` }) });

/** Chỗ đứng theo số người: [phần trăm ngang, phần trăm cách đáy]. Người to đứng hàng sau. */
const SPOTS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[50, 3]],
  2: [[60, 11], [26, 3]],
  3: [[50, 12], [19, 3], [80, 3]],
  4: [[36, 14], [73, 13], [15, 3], [54, 1]],
  5: [[34, 15], [68, 14], [13, 4], [50, 1], [86, 4]],
};

export interface StageInfo {
  /** Ảnh nền: đúng sân sẽ vào. */
  art: string;
  /** Cảnh vẽ riêng phủ kín sân thay cho ảnh nền, ví dụ toàn cảnh ngôi làng. */
  scene?: HTMLElement;
  cast: CastMember[];
  /** Tranh lớn đứng cạnh quân địch, ví dụ tướng giữ thành. */
  keeper?: HTMLElement;
  /** Lời thách của địch, hiện trên sân. */
  quote?: string;
  /** Dòng nhỏ trên tên trận, và dấu đã qua ở bên phải. */
  tag: string;
  done?: string;
  /** Số sao đã có, hiện thay cho dấu đã qua. */
  stars?: number;
  title: string;
  sub?: string;
  body?: (Node | null)[];
  advice?: string;
  /** Tướng còn yếu hơn mức nên có. */
  low?: boolean;
  reward: { label: string; resources?: Partial<Resources> };
  /** Chưa mở: hiện lý do thay cho nút vào trận. */
  locked?: string;
  go: { label: string; onClick: () => void };
  auto?: { title: string; onClick: () => void; label?: string };
  /** Nút thứ hai cạnh nút vào trận. */
  extra?: HTMLElement;
}

export function modeStage(o: StageInfo): HTMLElement {
  const cast = [...o.cast].sort((a, b) => b.size - a.size).slice(0, 5);
  const spots = SPOTS[cast.length] ?? [];
  // Con to nhất vừa chiều cao sân, cả đội toàn con nhỏ thì phóng to lên để sân không trống.
  const unit = Math.min(230, (cast.length > 1 ? 292 : 330) / Math.max(0.1, ...cast.map((c) => c.size)));
  return h(
    'section.ms-stage',
    { style: `--court:url(/${o.art})`, class: o.keeper ? 'has-keeper' : undefined },
    o.scene ?? null,
    o.keeper ?? null,
    h(
      'div.ms-cast',
      { class: o.locked ? 'unknown' : undefined, 'aria-hidden': 'true' },
      ...cast.map((c, i) => h('span', { style: `--h:${Math.round(c.size * unit)};left:${spots[i][0]}%;bottom:${spots[i][1]}%;z-index:${20 - spots[i][1]};--wait:${-i * 0.7}s` }, c.el)),
    ),
    o.quote ? h('q.ms-quote', {}, o.quote) : null,
    h(
      'div.ms-info',
      {},
      h('small', {}, o.tag, o.stars !== undefined ? starRow(o.stars) : o.done ? h('span', {}, icon('check'), o.done) : null),
      h('h3', {}, o.title),
      o.sub ? h('p.ms-sub', {}, o.sub) : null,
      ...(o.body ?? []),
      o.advice ? h('p.ms-advice', { class: o.low ? 'warn' : undefined }, o.advice) : null,
      h('div.ms-reward', {}, h('span', {}, o.reward.label), o.reward.resources ? rewardRow(o.reward.resources) : null),
      o.locked
        ? h('p.ms-locked', {}, icon('lock'), o.locked)
        : h(
            'div.ms-go',
            {},
            button(o.go.label, { variant: 'gold', onClick: o.go.onClick }),
            o.auto ? button(h('span', {}, icon('bolt'), ` ${o.auto.label ?? 'Tự đánh'}`), { variant: 'ghost', title: o.auto.title, onClick: o.auto.onClick }) : null,
            o.extra ?? null,
          ),
    ),
  );
}

/** Ô ghi nhớ trong thẻ thông tin: tên in đậm và một câu. */
export const stageNote = (name: string, text: string): HTMLElement => h('p.ms-trait', {}, h('b', {}, name), text);

export interface ChipDef {
  label: string;
  /** Số nhỏ bên phải tên. */
  note?: string;
  flag?: string;
  on: boolean;
  locked?: boolean;
  onPick: () => void;
}

/**
 * Chọn xong thì cả trang được dựng lại: trả tiêu điểm về ô vừa chọn để dùng tiếp bằng bàn phím,
 * và nếu tên trận đang nằm khuất phía trên (màn hình điện thoại) thì cuộn lên cho thấy.
 */
function afterPick(selector: string): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    const stage = document.querySelector('.ms-stage');
    const body = stage?.closest('.modal-body');
    if (!stage || !body || stage.getBoundingClientRect().top >= body.getBoundingClientRect().top) return;
    stage.scrollIntoView({ block: 'start', behavior: fightSettings().reducedFx ? 'auto' : 'smooth' });
  });
}

/** Hàng thẻ nhỏ để đổi vùng, mặt trận hoặc nhóm màn. */
export function chipRow(label: string, chips: ChipDef[]): HTMLElement {
  const row = h(
    'div.cmap-chips.ms-chips',
    { role: 'tablist', 'aria-label': label },
    ...chips.map((c) =>
      h(
        'button.cmap-chip',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(c.on),
          class: [c.on ? 'on' : '', c.locked ? 'locked' : ''].filter(Boolean).join(' ') || undefined,
          onclick: () => {
            if (c.on) return;
            sfx.ui();
            c.onPick();
            afterPick(`.ms-chips[aria-label="${label}"] .on`);
          },
        },
        c.flag ? h('img', { src: c.flag, alt: '', draggable: 'false' }) : null,
        c.label,
        c.note ? h('small', {}, c.note) : null,
      ),
    ),
  );
  // Hàng dài hơn màn hình: đưa thẻ đang chọn vào giữa.
  requestAnimationFrame(() => {
    const on = row.querySelector('.on')?.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (on) row.scrollLeft += on.left + on.width / 2 - box.left - box.width / 2;
  });
  return row;
}

/** Hình trong ô chọn trận: quái, lính hoặc chân dung tướng. */
export const unitPic = (unit: ForestUnitId): HTMLElement => h('i', { style: unitArt(unit) });
export const troopPic = (kind: number): HTMLElement => h('i.troop', { style: `background-image:url(assets/army/troop_${kind}.webp)` });
export const facePic = (src: string): HTMLElement => h('i.face', { style: `background-image:url(${src})` });

export interface PickDef {
  /** Chữ dưới hình: số tầng hoặc tên pháo đài, và một dòng nhỏ nếu cần. */
  label: string;
  note?: string;
  pic: HTMLElement;
  state: 'done' | 'open' | 'locked';
  on: boolean;
  boss?: boolean;
  /** Số sao đã có, hiện dưới tên. */
  stars?: number;
  title: string;
  onPick: () => void;
}

/** Hàng ô chọn trận. `cols` là số ô một hàng trên máy tính. */
export function pickRow(label: string, cols: number, picks: PickDef[]): HTMLElement {
  return h(
    'div.ms-strip',
    { role: 'group', 'aria-label': label, 'data-cols': String(cols), style: `--cols:${cols}` },
    ...picks.map((p) =>
      h(
        'button.ms-pick',
        {
          type: 'button',
          class: [p.on ? 'on' : '', p.state === 'open' ? '' : p.state, p.boss ? 'boss' : ''].filter(Boolean).join(' ') || undefined,
          'aria-pressed': String(p.on),
          title: p.title,
          onclick: () => {
            sfx.ui();
            p.onPick();
            afterPick('.ms-pick.on');
          },
        },
        p.pic,
        h('span', {}, p.label),
        p.note ? h('small', {}, p.note) : null,
        p.stars !== undefined && p.state !== 'locked' ? starRow(p.stars, 'ms-stars') : null,
        p.state === 'open' ? null : h('b', {}, icon(p.state === 'done' ? 'check' : 'lock')),
      ),
    ),
  );
}
