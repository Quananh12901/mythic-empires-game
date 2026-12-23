/** Trang Đánh làng trong bảng Viễn chinh: chọn làng, trinh sát, xếp quân rồi xuất quân. */
import { setFightSetting } from '../../battle/fightSettings';
import { troopDef } from '../../config/army';
import { ASSAULT, chapterCivs, chapterTitle, spaceUsed, starReward, VILLAGE_COUNT, villageHeroLevel, villageSpec } from '../../config/assault';
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import type { CivId } from '../../config/civilizations';
import { HEROES } from '../../config/heroes';
import { isTower } from '../../config/towers';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { buildVillage, villageCounts, type VillagePlan } from '../../systems/villageGen';
import { villageMapUrl } from '../../world/BuildingArt';
import { button, rewardRow } from '../common';
import { h } from '../dom';
import { chipRow, facePic, modeStage, pickRow, type ChipDef } from './ModeStage';
import { adviceFor, page } from './modePages';
import { openRaidArmy } from './raidArmy';
import { villagePicture } from './villagePicture';

/** Làng đang xem, nhớ giữa các lần mở bảng. null: làng kế tiếp chưa có sao. */
let villagePick: number | null = null;

const plans = new Map<string, VillagePlan>();
function planOf(no: number, own: CivId | null): VillagePlan {
  const key = `${own}:${no}`;
  let p = plans.get(key);
  if (!p) plans.set(key, (p = buildVillage(villageSpec(no, own))));
  return p;
}

const pic = (src: string, title: string, n?: number, cls = ''): HTMLElement =>
  h('span.vl-tile', { class: cls || undefined, title: n === undefined ? title : `${n} ${title}` }, h('img', { src, alt: title, draggable: 'false' }), n === undefined ? null : h('b', {}, `×${n}`));

/** Hàng phòng thủ của làng: tướng giữ làng, rồi từng loại tháp kèm số lượng, sau cùng là Doanh trại. */
function guards(plan: VillagePlan, keeper: { heroId: keyof typeof HEROES; level: number } | undefined): HTMLElement {
  const counts = [...villageCounts(plan)].filter(([type]) => isTower(type) || type === 'barracks');
  const levelOf = (type: string) => Math.max(...plan.buildings.filter((b) => b.type === type).map((b) => b.level));
  return h(
    'div.vl-row',
    { role: 'group', 'aria-label': 'Phòng thủ của làng' },
    h('span.vl-label', {}, 'Phòng thủ'),
    h(
      'div.vl-tiles',
      {},
      keeper ? pic(HEROES[keeper.heroId].portrait(3), `${HEROES[keeper.heroId].name} cấp ${keeper.level}`, undefined, 'hero') : null,
      ...counts.map(([type, n]) => pic(buildingImageUrl(textureFor(type, levelOf(type), plan.civ)), BUILDINGS[type].name, n)),
    ),
  );
}

/** Đội quân sẽ mang theo và nút mở bảng xếp quân. */
function armyRow(): HTMLElement {
  const { assault } = game();
  const army = assault.army();
  return h(
    'div.vl-row',
    { role: 'group', 'aria-label': 'Quân mang theo' },
    h('span.vl-label', {}, 'Quân ta', h('small', {}, `${spaceUsed(army)}/${assault.space} chỗ`)),
    h('div.vl-tiles', {}, ...Object.entries(army).map(([k, n]) => pic(`assets/army/icon_${k}.webp`, troopDef(Number(k)).name, n, 'troop'))),
    button('Xếp quân', { variant: 'ghost', cls: 'vl-edit', onClick: openRaidArmy }),
  );
}

export function assaultPage(render: () => void): HTMLElement {
  const { data, assault } = game();
  const own = data.civ;
  const next = assault.maxPlayable;
  const no = Math.min(VILLAGE_COUNT, villagePick ?? next);
  const spec = villageSpec(no, own);
  const plan = planOf(no, own);
  const stars = assault.stars(no);
  const left = assault.left(no);
  const pick = (n: number) => {
    villagePick = n;
    render();
  };
  const raid = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    villagePick = null;
    bus.emit('ui:enterAssault', { village: no, auto });
  };
  const firstOf = (chapter: number) => (chapter - 1) * ASSAULT.perChapter + 1;
  const villagesOf = (chapter: number) => Array.from({ length: ASSAULT.perChapter }, (_, i) => firstOf(chapter) + i);
  const star = starReward(no, stars + 1);

  return page(
    chipRow(
      'Chọn vùng',
      chapterCivs(own).map((civ, i): ChipDef => {
        const chapter = i + 1;
        const first = firstOf(chapter);
        const got = villagesOf(chapter).reduce((s, n) => s + assault.stars(n), 0);
        return {
          label: chapterTitle(chapter, civ),
          note: `${got}/${ASSAULT.perChapter * 3} sao`,
          flag: `assets/territory/flag_${civ ?? 'wild'}.webp`,
          on: chapter === spec.chapter,
          locked: first > next,
          onPick: () => pick(next >= first && next < first + ASSAULT.perChapter ? next : first),
        };
      }),
    ),
    modeStage({
      art: villageMapUrl(spec.civ),
      scene: villagePicture(plan),
      cast: [],
      tag: `Làng ${no}/${VILLAGE_COUNT}`,
      stars,
      title: spec.name,
      body: [
        h('p.ms-lore', {}, spec.lore),
        guards(plan, spec.hero),
        armyRow(),
        h('div.vl-row', {}, h('span.vl-label', {}, 'Của cải', left < 1 ? h('small', {}, `còn ${Math.round(left * 100)}%`) : null), rewardRow({ ...assault.loot(no) })),
      ],
      ...adviceFor(villageHeroLevel(no)),
      reward:
        stars >= 3
          ? { label: 'Đã nhận đủ thưởng của ba sao' }
          : { label: `Thưởng sao thứ ${stars + 1}: +${star.xp} XP, +${star.heroXp} XP tướng`, resources: star.resources },
      locked: no > next ? `Lấy ít nhất một sao ở làng ${no - 1} để mở` : undefined,
      go: { label: stars ? 'Đánh lại' : 'Đánh làng', onClick: () => raid(false) },
      auto: { title: 'Máy tự thả quân, tướng tự tung chiêu', onClick: () => raid(true) },
    }),
    pickRow(
      'Chọn làng',
      ASSAULT.perChapter,
      villagesOf(spec.chapter).map((n) => {
        const v = villageSpec(n, own);
        const got = assault.stars(n);
        return {
          label: v.name,
          pic: v.hero ? facePic(HEROES[v.hero.heroId].portrait(3)) : h('i.house', { style: `background-image:url(${buildingImageUrl(textureFor('townhall', v.level, v.civ))})` }),
          boss: !!v.hero,
          state: n > next ? ('locked' as const) : ('open' as const),
          stars: got,
          on: n === no,
          title: `Làng ${n}: ${v.name}`,
          onPick: () => pick(n),
        };
      }),
    ),
  );
}
