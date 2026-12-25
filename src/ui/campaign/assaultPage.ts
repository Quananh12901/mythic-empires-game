/** Trang Đánh làng trong bảng Viễn chinh: chọn làng, trinh sát, xếp quân rồi xuất quân. */
import { setFightSetting } from '../../battle/fightSettings';
import { ASSAULT, chapterCivs, chapterTitle, spaceUsed, starReward, VILLAGE_COUNT, villageHeroLevel, villageSpec, type VillageSpec } from '../../config/assault';
import type { CivId } from '../../config/civilizations';
import { HEROES } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { arrangeGuard, type GuardLayout } from '../../systems/garrison';
import { buildVillage, type VillagePlan } from '../../systems/villageGen';
import { villageMapUrl } from '../../world/BuildingArt';
import { button, rewardRow } from '../common';
import { h } from '../dom';
import { chipRow, facePic, modeStage, pickRow, type ChipDef } from './ModeStage';
import { adviceFor, page } from './modePages';
import { openRaidArmy } from './raidArmy';
import { heroStatRow, heroTile, towerTiles, troopTiles, villageRow } from './villageBits';
import { villagePicture } from './villagePicture';

/** Làng đang xem, nhớ giữa các lần mở bảng. null: làng kế tiếp chưa có sao. */
let villagePick: number | null = null;

interface Scouted {
  plan: VillagePlan;
  guard: GuardLayout;
}
const plans = new Map<string, Scouted>();
/** Làng và chỗ đứng của quân canh, đúng như lúc vào trận. */
function scout(spec: VillageSpec, own: CivId | null): Scouted {
  const key = `${own}:${spec.no}`;
  let p = plans.get(key);
  if (!p) {
    const plan = buildVillage(spec);
    plans.set(key, (p = { plan, guard: arrangeGuard(plan.buildings, spec.guard, [spec.hero.heroId], spec.seed) }));
  }
  return p;
}

/** Đội quân sẽ mang theo và nút mở bảng xếp quân. */
export function armyRow(): HTMLElement {
  const { assault } = game();
  const army = assault.army();
  const row = villageRow('Quân ta', 'Quân mang theo', troopTiles(army), {
    note: `${spaceUsed(army)}/${assault.space} chỗ`,
    act: button('Xếp quân', { variant: 'ghost', cls: 'vl-edit', onClick: openRaidArmy }),
  });
  row.classList.add('army');
  return row;
}

export function assaultPage(render: () => void): HTMLElement {
  const { data, assault } = game();
  const own = data.civ;
  const next = assault.maxPlayable;
  const no = Math.min(VILLAGE_COUNT, villagePick ?? next);
  const spec = villageSpec(no, own);
  const { plan, guard } = scout(spec, own);
  const towers = towerTiles(plan);
  const stars = assault.stars(no);
  const left = assault.left(no);
  const pick = (n: number) => {
    villagePick = n;
    render();
  };
  const raid = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    villagePick = null;
    bus.emit('ui:enterAssault', { kind: 'village', no, auto });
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
      scene: villagePicture(plan, guard),
      cast: [],
      tag: `Làng ${no}/${VILLAGE_COUNT}`,
      stars,
      title: spec.name,
      body: [
        h('p.ms-lore', {}, spec.lore),
        villageRow('Quân địch', 'Tướng lĩnh và quân canh của làng', [heroTile(spec.hero.heroId, spec.hero.level, true), ...troopTiles(spec.guard)]),
        towers.length ? villageRow('Tháp canh', 'Tháp canh của làng', towers) : null,
        heroStatRow(),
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
        return {
          label: v.name,
          pic: facePic(HEROES[v.hero.heroId].portrait(3)),
          boss: n % ASSAULT.perChapter === 0,
          state: n > next ? ('locked' as const) : ('open' as const),
          stars: assault.stars(n),
          on: n === no,
          title: `Làng ${n}: ${v.name}, tướng lĩnh ${HEROES[v.hero.heroId].name}`,
          onPick: () => pick(n),
        };
      }),
    ),
  );
}
