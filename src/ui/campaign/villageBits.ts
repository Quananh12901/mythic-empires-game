/** Những hàng dùng chung ở trang Đánh làng, Giữ làng, Thú triều và Đấu người chơi: tướng, lính, tháp canh dưới dạng ô nhỏ. */
import { troopDef } from '../../config/army';
import type { RaidArmy } from '../../config/assault';
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import { HEROES, type HeroId } from '../../config/heroes';
import { isTower } from '../../config/towers';
import { villageCounts, type VillagePlan } from '../../systems/villageGen';
import { h } from '../dom';

const tile = (src: string, title: string, n?: number, cls?: string): HTMLElement =>
  h('span.vl-tile', { class: cls, title: n === undefined ? title : `${n} ${title}` }, h('img', { src, alt: title, draggable: 'false' }), n === undefined ? null : h('b', {}, `×${n}`));

export const heroTile = (id: HeroId, level: number, foe = false): HTMLElement => tile(HEROES[id].portrait(3), `${HEROES[id].name} cấp ${level}`, undefined, foe ? 'hero foe' : 'hero');

export const troopTiles = (army: RaidArmy): HTMLElement[] =>
  Object.entries(army)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => tile(`assets/army/icon_${k}.webp`, troopDef(Number(k)).name, n, 'troop'));

/** Từng loại tháp canh kèm số lượng. */
export function towerTiles(plan: VillagePlan): HTMLElement[] {
  const levelOf = (type: string) => Math.max(...plan.buildings.filter((b) => b.type === type).map((b) => b.level));
  return [...villageCounts(plan)].filter(([type]) => isTower(type)).map(([type, n]) => tile(buildingImageUrl(textureFor(type, levelOf(type), plan.civ)), BUILDINGS[type].name, n));
}

export function villageRow(label: string, about: string, tiles: readonly HTMLElement[], more: { note?: string; act?: HTMLElement } = {}): HTMLElement {
  return h('div.vl-row', { class: more.act ? 'acts' : undefined, role: 'group', 'aria-label': about }, h('span.vl-label', {}, label, more.note ? h('small', {}, more.note) : null), h('div.vl-tiles', {}, ...tiles), more.act ?? null);
}
