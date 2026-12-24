import { CIVS } from '../../config/civilizations';
import { HEROES, heroTierOf, type HeroId } from '../../config/heroes';
import type { BossDef } from '../../config/bosses';
import { button } from '../common';
import { h } from '../dom';
import { bossPassives, bossSheet } from './BossSheet';

export interface PrepInfo {
  /** Tên chế độ, trùng với tên ở sảnh Viễn chinh. */
  mode: string;
  title: string;
  /** Cấp đề xuất, kỷ lục hoặc điểm của trận. `low`: tướng của người chơi còn thấp. */
  note?: { text: string; low?: boolean } | null;
  /** Một câu: phải làm gì để thắng, hoặc nên chuẩn bị gì. */
  goal?: string;
  /** Kiểu bày trận của địch mà trinh sát đoán được. */
  plan?: string;
  /** Cách đánh, chỉ hiện khi bấm nút. */
  tips?: readonly string[];
  /** Trận có boss Đấu trường: hiện hai nội tại, và nút mở ra cả bộ chiêu. */
  boss?: BossDef | null;
  squad: readonly { heroId: HeroId; level: number }[];
  leader: HeroId | null;
  onHero: (id: HeroId) => void;
  /** Bố phòng địch mà trinh sát thấy được. */
  scout?: Node | null;
  /** Ô chọn riêng của chế độ Luyện tập và ?dev. */
  extra?: readonly (Node | null)[];
  back: () => void;
  side?: { label: string; onClick: () => void } | null;
  go: { label: string; onClick: () => void };
}

/**
 * Bảng chuẩn bị trước trận, dùng chung cho mọi chế độ. Thấp và trải ngang để người chơi còn thấy sân,
 * chỗ đứng của tướng và đội hình địch. Trả về thêm các nút chọn tướng để HUD đổi viền khi đổi tướng cầm lái.
 */
export function prepCard(o: PrepInfo): { el: HTMLElement; heroes: Map<HeroId, HTMLButtonElement> } {
  const heroes = new Map<HeroId, HTMLButtonElement>();
  const many = o.squad.length > 1;
  const tiles = o.squad.map(({ heroId, level }) => {
    const def = HEROES[heroId];
    const b = h(
      'button.prep-hero',
      {
        type: 'button',
        class: heroId === o.leader ? 'active' : undefined,
        style: `--civ:${CIVS[def.civ].color}`,
        title: many ? `${def.name} cấp ${level}. Chọn để cầm lái lúc vào trận` : `${def.name} cấp ${level}`,
        'aria-pressed': String(heroId === o.leader),
        onclick: () => o.onHero(heroId),
      },
      h('img', { src: def.portrait(heroTierOf(level, def)), alt: '', draggable: 'false' }),
      h('b', {}, String(level)),
      h('span', {}, def.name),
    ) as HTMLButtonElement;
    heroes.set(heroId, b);
    return b;
  });
  const squad = tiles.length
    ? h('div.prep-squad', {}, h('small', {}, many ? 'Chọn tướng cầm lái' : 'Tướng ra trận'), h('div', {}, ...tiles))
    : h('p.prep-empty', {}, 'Chưa có tướng trong đội hình. Trận này chỉ có quân đoàn.');

  const tips = o.boss
    ? h('div.prep-tips.prep-boss', { hidden: true }, bossSheet(o.boss))
    : o.tips?.length
      ? h('ul.prep-tips', { hidden: true }, ...o.tips.map((t) => h('li', {}, t)))
      : null;
  const how = tips
    ? button(o.boss ? 'Chiêu của boss' : 'Cách đánh', {
        variant: 'ghost',
        onClick: () => {
          tips.hidden = !tips.hidden;
          how!.setAttribute('aria-expanded', String(!tips.hidden));
        },
      })
    : null;
  how?.setAttribute('aria-expanded', 'false');

  const extra = (o.extra ?? []).filter((n): n is Node => !!n);
  const el = h(
    'div.a-deploy.prep.frame',
    { class: o.scout ? 'with-scout' : extra.length ? 'with-extra' : undefined },
    tips,
    h(
      'div.prep-head',
      {},
      h('span.prep-mode', {}, o.mode),
      h('h3', {}, o.title),
      o.note ? h('span.prep-note', { class: o.note.low ? 'low' : undefined }, o.note.text) : null,
      o.goal ? h('p', {}, o.goal) : null,
      o.boss ? bossPassives(o.boss) : null,
      o.plan ? h('p.prep-plan', {}, o.plan) : null,
    ),
    extra.length ? h('div.prep-extra', {}, ...extra) : null,
    o.scout ? h('div.prep-scout', {}, o.scout) : null,
    squad,
    h(
      'div.prep-act',
      {},
      button(o.go.label, { variant: 'gold', onClick: o.go.onClick }),
      h('div', {}, o.side ? button(o.side.label, { variant: 'blue', onClick: o.side.onClick }) : null, how, button('Quay lại', { variant: 'ghost', onClick: o.back })),
    ),
  );
  return { el, heroes };
}
