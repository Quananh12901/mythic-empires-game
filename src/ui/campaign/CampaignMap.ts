import { sfx } from '../../audio/Sfx';
import { fightSettings, setFightSetting } from '../../battle/fightSettings';
import {
  ADVENTURE_CHAPTERS,
  ADVENTURE_MAX_STAGE,
  adventureRepeatReward,
  adventureStage,
  adventureStagesOfChapter,
  type AdventureChapterNo,
  type AdventureStageDef,
} from '../../config/campaign';
import { CAMPAIGN_MAP, CHAPTER_LABELS, roadPath, stageNode, tokenSide } from '../../config/campaignMap';
import { CHEST_STEPS, chestReward, STAR_BITS, STARS_PER_STAGE, starGoals } from '../../config/campaignStars';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { HEROES } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { chestState, claimChest, stageMask, starsOfChapter, totalStars } from '../../systems/campaignStars';
import { adventureBest, adventureNextStage } from '../../systems/DailyQuestManager';
import { bossDetails, bossIn } from '../battle/BossSheet';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { dragScroll } from '../dragScroll';
import { starRow } from '../stars';
import { toast } from '../Toast';

/**
 * Bản đồ chiến dịch Vượt ải: tranh thế giới cuộn ngang, 30 ải nằm trên con đường vẽ trong tranh, sao từng ải,
 * rương sao từng chương và thẻ chi tiết của ải đang chọn.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Ải đang chọn, giữ khi bảng vẽ lại và giữa các lần mở. null: chọn ải đang mở. */
let picked: number | null = null;

export interface CampaignMapHandle {
  el: HTMLElement;
  dispose: () => void;
}

/** Hình quái: ô đầu tiên (tư thế đứng chờ) của tấm tranh 4×2. */
export function enemyFace(unit: ForestUnitId, count = 1): HTMLElement {
  const def = FOREST_UNITS[unit];
  return h(
    'span.enemy-face',
    { class: def.boss ? 'boss' : undefined, title: count > 1 ? `${count} ${def.name}` : def.name },
    h('i', { style: `background-image:url(${def.sheets.base.path}.webp)` }),
    count > 1 ? h('b', {}, `×${count}`) : null,
  );
}

/** Các loại quái của một ải, gộp con trùng, boss đứng đầu. */
function enemyFaces(st: AdventureStageDef): HTMLElement[] {
  const count = new Map<ForestUnitId, number>();
  for (const e of st.enemies) count.set(e.unit, (count.get(e.unit) ?? 0) + 1);
  return [...count].sort((a, b) => Number(!!FOREST_UNITS[b[0]].boss) - Number(!!FOREST_UNITS[a[0]].boss)).map(([u, n]) => enemyFace(u, n));
}

function svgPath(d: string, cls: string): SVGPathElement {
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', d);
  p.setAttribute('class', cls);
  return p;
}

function playStage(id: number, auto: boolean): void {
  if (auto) setFightSetting('autoSkill', true);
  setFightSetting('autoAdvance', auto);
  bus.emit('ui:enterAssault', { kind: 'stage', no: id, auto });
}

export function campaignMapView(): CampaignMapHandle {
  const ctx = game();
  const root = h('div.cmap');
  const scroller = h('div.cmap-scroll', { tabindex: 0, 'aria-label': 'Bản đồ chiến dịch, kéo ngang để xem' });
  const chips = h('div.cmap-chips', { role: 'tablist', 'aria-label': 'Chọn chương' });
  const chests = h('div.cmap-chests');
  const card = h('aside.cmap-card.frame');
  let chapter: AdventureChapterNo = 1;

  const current = () => picked ?? adventureNextStage();

  const paintCard = () => {
    const id = current();
    const st = adventureStage(id);
    const best = adventureBest();
    const cleared = id <= best;
    const unlocked = id <= adventureNextStage();
    const heroLv = ctx.heroes.level(ctx.heroes.leader());
    const mask = stageMask(id, best);
    const rep = adventureRepeatReward(id);
    const goals = starGoals(id);
    const boss = bossIn(st.enemies.map((e) => e.unit));
    card.dataset.tier = st.tierClass;
    card.replaceChildren(
      h(
        'div.cmap-card-head',
        {},
        h('span.campaign-badge', { class: `tier-${st.tierClass}` }, `Ải ${id} · ${st.tierLabel}`),
        h('span.campaign-rec', { class: unlocked && heroLv < st.recommendedLevel ? 'warn' : undefined }, `Đề xuất cấp ${st.recommendedLevel}, tướng của bạn cấp ${heroLv}`),
      ),
      h('h3.campaign-title', {}, st.title),
      h('p.campaign-lore', {}, st.lore),
      h('div.enemy-faces', {}, ...enemyFaces(st)),
      ...(boss ? [h('p.boss-tip', {}, boss.tip), bossDetails(boss)] : []),
      h(
        'ul.star-goals',
        {},
        ...STAR_BITS.map((bit, i) => h('li', { class: mask & bit ? 'got' : undefined }, h('span.star', { 'aria-hidden': 'true' }), goals[i], mask & bit ? h('span.sr-only', {}, ' (đã đạt)') : null)),
      ),
      h(
        'div.campaign-reward',
        {},
        h('span.muted', {}, cleared ? `Đánh lại: +${rep.heroXp} XP tướng` : `Thưởng lần đầu: +${st.reward.heroXp} XP tướng`),
        rewardRow(cleared ? { gold: rep.gold } : st.reward.resources),
      ),
      unlocked
        ? h(
            'div.campaign-actions',
            {},
            button(cleared ? 'Đánh lại' : 'Vào trận', { variant: st.tierClass === 'boss' ? 'red' : 'gold', cls: 'cmap-go', onClick: () => playStage(id, false) }),
            button('Tự đánh', {
              variant: 'ghost',
              title: 'Tướng tự tung chiêu và tự sang ải kế tiếp cho tới khi thua',
              onClick: () => playStage(id, true),
            }),
          )
        : h('p.cmap-locked', {}, icon('lock'), ` Vượt Ải ${id - 1} để mở`),
    );
  };

  const paintChests = () => {
    const stars = starsOfChapter(chapter);
    const max = adventureStagesOfChapter(chapter).length * STARS_PER_STAGE;
    const def = ADVENTURE_CHAPTERS.find((c) => c.no === chapter)!;
    chests.replaceChildren(
      h('div.chest-info', {}, h('strong', {}, `Chương ${chapter} · ${def.title}`), h('span', {}, h('span.star.on', { 'aria-hidden': 'true' }), `${stars}/${max}`)),
      h(
        'div.chest-track',
        {},
        h('i', { style: `width:${(stars / max) * 100}%` }),
        ...CHEST_STEPS.map((step) => {
          const st = chestState(chapter, step);
          const rw = chestReward(chapter, step);
          const label = st === 'claimed' ? `Rương ${step} sao đã mở` : st === 'ready' ? `Mở rương ${step} sao` : `Rương ${step} sao: còn thiếu ${step - stars} sao`;
          return h(
            'button.chest',
            {
              type: 'button',
              class: st,
              style: `left:${(step / max) * 100}%`,
              title: `${label}. Vàng ${rw.resources.gold}, gỗ ${rw.resources.wood}, đá ${rw.resources.stone}, tri thức ${rw.resources.knowledge}, ${rw.heroXp} XP tướng`,
              'aria-label': label,
              onclick: () => {
                if (st !== 'ready') {
                  toast(st === 'claimed' ? 'Rương này đã mở' : `Cần thêm ${step - stars} sao ở chương này`, 'info');
                  return;
                }
                if (!claimChest(chapter, step)) return;
                sfx.result(true);
                toast(`Đã mở rương ${step} sao. Phần thưởng đã vào kho`, 'success');
              },
            },
            h('img', { src: `assets/result/chest_${st === 'claimed' ? 'open' : 'closed'}.webp`, alt: '', draggable: 'false' }),
            h('small', {}, String(step)),
          );
        }),
      ),
      button('Phòng thử chiêu', {
        variant: 'ghost',
        title: 'Sân tập: thử mọi kỹ năng và gọi lính miễn phí',
        onClick: () => {
          setFightSetting('autoAdvance', false);
          bus.emit('ui:enterArena', { roster: 'wolves', trial: true });
        },
      }),
    );
  };

  const paintChips = () => {
    const next = adventureNextStage();
    chips.replaceChildren(
      ...ADVENTURE_CHAPTERS.map((c) => {
        const first = adventureStagesOfChapter(c.no)[0].id;
        const open = first <= next;
        return h(
          'button.cmap-chip',
          {
            type: 'button',
            role: 'tab',
            class: [c.no === chapter ? 'on' : '', open ? '' : 'locked'].join(' ').trim() || undefined,
            'aria-selected': String(c.no === chapter),
            title: c.title,
            onclick: () => {
              // Sang chương khác thì chọn ải đang mở của chương đó, hoặc ải đầu chương.
              const list = adventureStagesOfChapter(c.no);
              picked = list.some((s) => s.id === next) ? null : list[0].id;
              sfx.ui();
              paint();
              centre(true);
            },
          },
          open ? null : icon('lock'),
          h('span', {}, `Chương ${c.no}`),
          open ? h('small', {}, h('span.star.on', { 'aria-hidden': 'true' }), String(starsOfChapter(c.no))) : null,
        );
      }),
      h('span.cmap-total', { title: 'Tổng số sao' }, h('span.star.on', { 'aria-hidden': 'true' }), `${totalStars()}/${ADVENTURE_MAX_STAGE * STARS_PER_STAGE}`),
    );
  };

  const world = h('div.cmap-world');
  const paintWorld = () => {
    const best = adventureBest();
    const next = adventureNextStage();
    const cur = current();
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${100 * CAMPAIGN_MAP.ratio} 100`);
    svg.setAttribute('class', 'cmap-road');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(svgPath(roadPath(), 'road'));
    if (best > 0) svg.append(svgPath(roadPath(next), 'road done'));
    const locked = ADVENTURE_CHAPTERS.find((c) => adventureStagesOfChapter(c.no)[0].id > next);
    const lead = ctx.heroes.leader();
    const tokenAt = stageNode(next);
    world.replaceChildren(
      h('img.cmap-bg', { src: CAMPAIGN_MAP.src, alt: '', draggable: 'false' }),
      h('i.cmap-compass', { 'aria-hidden': 'true' }),
      svg,
      // Vùng chưa tới còn phủ sương, mép trái mờ dần để không thấy đường cắt.
      ...(locked ? [h('div.cmap-fog', { style: `left:${CHAPTER_LABELS[locked.no].from - 1}%` })] : []),
      ...ADVENTURE_CHAPTERS.map((c) => {
        const p = CHAPTER_LABELS[c.no];
        const shut = adventureStagesOfChapter(c.no)[0].id > next;
        return h('div.cmap-region', { class: shut ? 'locked' : undefined, style: `left:${p.x}%` }, h('small', {}, `Chương ${c.no}`), h('strong', {}, c.title));
      }),
      ...Array.from({ length: ADVENTURE_MAX_STAGE }, (_, i) => {
        const id = i + 1;
        const st = adventureStage(id);
        const p = stageNode(id);
        const mask = stageMask(id, best);
        const state = id <= best ? 'done' : id === next ? 'next' : 'locked';
        const boss = st.tierClass === 'boss' ? st.enemies.find((e) => FOREST_UNITS[e.unit].boss)?.unit : undefined;
        const stars = STAR_BITS.filter((b) => mask & b).length;
        return h(
          'button.cmap-node',
          {
            type: 'button',
            class: [state, st.tierClass, id === cur ? 'sel' : ''].join(' ').trim(),
            style: `left:${p.x}%;top:${p.y}%`,
            'aria-label': `Ải ${id}, ${st.title}. ${state === 'done' ? `Đã vượt, ${stars} trên ${STARS_PER_STAGE} sao` : state === 'next' ? 'Đang mở' : 'Chưa mở'}`,
            onclick: () => {
              picked = id;
              sfx.ui();
              paint();
            },
          },
          boss ? h('i.node-boss', { style: `background-image:url(${FOREST_UNITS[boss].sheets.base.path}.webp)` }) : h('span.node-no', {}, String(id)),
          boss ? h('span.node-tag', {}, String(id)) : null,
          state === 'done' ? starRow(stars, 'node-stars') : null,
        );
      }),
      h('div.cmap-token', { 'data-side': tokenSide(next), style: `left:${tokenAt.x}%;top:${tokenAt.y}%`, 'aria-hidden': 'true' }, h('img', { src: HEROES[lead].portrait(ctx.heroes.tier(lead)), alt: '', draggable: 'false' })),
    );
  };

  const paint = () => {
    chapter = adventureStage(current()).chapter;
    paintWorld();
    paintChips();
    paintChests();
    paintCard();
  };

  /** Đưa ải đang chọn vào giữa phần bản đồ không bị thẻ chi tiết che, và kéo thẻ chương của nó vào tầm nhìn. */
  const centre = (smooth: boolean) => {
    const behavior = smooth && !fightSettings().reducedFx ? 'smooth' : 'auto';
    const at = stageNode(current());
    const covered = card.offsetParent && getComputedStyle(card).position === 'absolute' ? card.offsetWidth : 0;
    const left = (at.x / 100) * world.offsetWidth - (scroller.clientWidth - covered) / 2;
    const top = (at.y / 100) * world.offsetHeight - scroller.clientHeight / 2;
    scroller.scrollTo({ left, top, behavior });
    const chip = chips.querySelector<HTMLElement>('.cmap-chip.on');
    if (chip) chips.scrollTo({ left: chip.offsetLeft - chips.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2, behavior });
  };

  dragScroll(scroller);
  scroller.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      scroller.scrollLeft += e.deltaY;
    },
    { passive: false },
  );
  const onResize = () => centre(false);
  window.addEventListener('resize', onResize);

  scroller.append(world);
  root.append(chips, h('div.cmap-stage', {}, scroller, card), chests);
  paint();
  requestAnimationFrame(() => centre(false));
  const offs = [bus.on('quest:changed', paint), bus.on('hero:changed', paint)];
  return {
    el: root,
    dispose: () => {
      window.removeEventListener('resize', onResize);
      offs.forEach((off) => off());
    },
  };
}

/** Quên ải đang chọn để lần mở sau trỏ về ải đang mở. */
export const resetCampaignPick = (): void => {
  picked = null;
};
