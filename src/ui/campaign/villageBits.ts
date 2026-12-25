/** Những hàng dùng chung ở trang Đánh làng, Giữ làng, Thú triều và Đấu người chơi: tướng, lính, tháp canh dưới dạng ô nhỏ. */
import { troopDef } from '../../config/army';
import type { RaidArmy } from '../../config/assault';
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import { HEROES, type HeroId } from '../../config/heroes';
import { isTower } from '../../config/towers';
import { villageCounts, type VillagePlan } from '../../systems/villageGen';
import { squadFieldStats } from '../../battle/defense/heroField';
import { game } from '../../core/GameContext';
import { formatNumber } from '../../utils/format';
import { h, icon } from '../dom';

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

/** Máu và sức đánh của cả đội tướng trong đúng trận này, chưa tính trang bị và Ân Điển. */
export function heroStatRow(): HTMLElement {
  const { heroes } = game();
  const squad = heroes.activeTeam().map((heroId) => ({ heroId, level: heroes.level(heroId) || 1 }));
  const row = villageRow(
    'Tướng ta',
    'Chỉ số tướng của bạn trong trận này',
    squadFieldStats(squad).map((s) =>
      h(
        'span.vl-hero',
        { title: `${HEROES[s.heroId].name} cấp ${s.level}: ${formatNumber(s.hp)} máu, ${formatNumber(s.atk)} tấn công trong trận này` },
        h('img', { src: HEROES[s.heroId].portrait(3), alt: HEROES[s.heroId].name, draggable: 'false' }),
        h('span', { 'aria-label': `${formatNumber(s.hp)} máu, ${formatNumber(s.atk)} tấn công` }, h('b.hp', {}, icon('heart'), formatNumber(s.hp)), h('b.atk', {}, icon('swords'), formatNumber(s.atk))),
      ),
    ),
    { note: 'trong trận' },
  );
  row.classList.add('stats');
  return row;
}

export function villageRow(label: string, about: string, tiles: readonly HTMLElement[], more: { note?: string; act?: HTMLElement } = {}): HTMLElement {
  return h('div.vl-row', { class: more.act ? 'acts' : undefined, role: 'group', 'aria-label': about }, h('span.vl-label', {}, label, more.note ? h('small', {}, more.note) : null), h('div.vl-tiles', {}, ...tiles), more.act ?? null);
}
