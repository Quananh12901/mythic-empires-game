import { getDef, hasTierArt, statsFor } from '../../config/buildings';
import { LEVELS_PER_TIER, tierColor, tierLabel, tierOf, tierRange } from '../../config/evolution';
import { game } from '../../core/GameContext';
import type { BuildingInstance } from '../../core/types';
import { buildingThumb } from '../common';
import { h } from '../dom';
import { formatStat, requirementList, tierChip } from '../evolutionUi';
import { openModal } from '../Modal';

/** Toàn bộ các bậc tiến hóa của một công trình: ngoại hình, khoảng cấp, điều kiện, chỉ số chính. */
export function openEvolution(b: BuildingInstance): void {
  const ctx = game();
  const def = getDef(b.type);
  const current = tierOf(Math.max(1, b.level));
  const maxTier = tierOf(def.maxLevel);

  const cards = Array.from({ length: maxTier }, (_, i) => {
    const tier = i + 1;
    const range = tierRange(tier);
    const state = tier < current ? 'done' : tier === current ? 'current' : 'locked';
    const reqs = tier > 1 ? ctx.buildings.requirementStatus(b.type, range.from) : [];
    // Chỉ số chính ở cấp cao nhất của bậc.
    const key = statsFor(b.type, range.to).slice(0, 2);
    const art = b.type === 'wall' || hasTierArt(b.type, tier);
    return h(
      'article.evo-card',
      { class: state, style: `--tier:${tierColor(tier).css}` },
      h(
        'div.evo-art',
        {},
        b.type === 'wall'
          ? h('span.evo-wall', {}, tierColor(tier).name)
          : h('img', { src: buildingThumb(b.type, range.from), alt: `${def.name} ${tierLabel(tier)}`, draggable: 'false', class: art ? undefined : 'no-art' }),
        state === 'current' ? h('span.evo-badge', {}, 'Hiện tại') : null,
      ),
      h('div.evo-head', {}, tierChip(tier), h('span.evo-range', {}, `Cấp ${range.from} đến ${range.to}`)),
      h(
        'dl.evo-stats',
        {},
        ...key.flatMap((s) => [h('dt', {}, s.label), h('dd', {}, formatStat(s))]),
      ),
      !art ? h('p.evo-note', {}, 'Chưa có tranh riêng, dùng ngoại hình bậc trước') : null,
      state === 'locked' ? requirementList(reqs) : null,
    );
  });

  openModal({
    title: `Tiến hóa: ${def.name}`,
    subtitle: `Mỗi ${LEVELS_PER_TIER} cấp đổi ngoại hình một lần. Vùng chiếm chỗ không đổi.`,
    className: 'modal-evolution',
    content: h('div.evo-grid', {}, ...cards),
  });
}
