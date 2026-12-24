/** Lối chơi cũ trong bảng Viễn chinh: trang của Thủ thành và Công thành, hai chế độ đánh trên sân ba ngả. */
import { civTroops } from '../../config/army';
import { CIVS } from '../../config/civilizations';
import { DEFENSE_WAVES, defenseReward, SIEGE_FORTRESSES, SIEGE_MAX_STAGE, siegeFortress, siegeRepeatReward, siegeReward, waveEnemies } from '../../config/defense';
import { fieldArt, fieldUrl } from '../../config/fields';
import { FOREST_UNITS } from '../../config/forest';
import { heroFullArt } from '../../config/heroArt';
import { HEROES } from '../../config/heroes';
import { CIV_SIEGE_FORTS, civSiegeFortress, civSiegeRepeatReward, civSiegeReward, rivalCivs, type SiegeFront } from '../../config/siegeCivs';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { button } from '../common';
import { h } from '../dom';
import { chipRow, facePic, faceRow, foe, kindsOf, modeStage, pickRow, soldier, stageNote, troopPic, unitPic, unitsOf, type ChipDef } from './ModeStage';
import { adviceFor, fightWalls, page, PAGE, pageChips, pageOf, range } from './modePages';

/** Trận đang xem ở từng trang, nhớ giữa các lần mở bảng. null: trận kế tiếp chưa qua. */
let stagePick: number | null = null;
let fortPick: number | null = null;
/** Mặt trận đang xem ở Công thành: Hắc Ám hoặc một nền văn minh. */
let front: SiegeFront = 'shadow';

export function defensePage(render: () => void): HTMLElement {
  const { troops, heroes, buildings } = game();
  const best = troops.bestStage;
  const next = troops.maxPlayableStage;
  const stage = stagePick ?? next;
  const all = range(1, DEFENSE_WAVES).flatMap((w) => unitsOf(waveEnemies(stage, w)));
  const rw = defenseReward(stage);
  const done = stage <= best;
  const lead = heroes.leader();
  const pick = (s: number) => {
    stagePick = s;
    render();
  };
  const fight = (auto: boolean) => {
    stagePick = null;
    fightWalls({ stage, mode: 'defense' }, auto);
  };

  return page(
    h('div.ms-top', {}, h('p', {}, 'Tướng dẫn đầu giữ cổng cùng bốn loại lính'), button('Nâng cấp lính', { variant: 'ghost', onClick: () => bus.emit('ui:openArmy') })),
    pageChips('Chọn nhóm màn', 'Màn', stage, next, next, pick),
    modeStage({
      art: fieldUrl(fieldArt('defense', null)),
      cast: kindsOf(all).map(foe),
      tag: best ? `Đã qua ${best} màn` : 'Màn đầu tiên',
      done: done ? 'Đã qua' : undefined,
      title: `Màn ${stage}`,
      sub: `${DEFENSE_WAVES} đợt, tổng cộng ${all.length} quái`,
      body: [faceRow(all), stageNote('Bày công sự trước trận', 'Đặt trụ tên, máy bắn đá, bẫy chông lên ba ngả đường quái sẽ đi.')],
      advice: `${HEROES[lead].name} cấp ${heroes.level(lead)} dẫn quân, Nhà chính cấp ${buildings.highestLevel('townhall')}.`,
      reward: done ? { label: 'Đã nhận thưởng của màn này' } : { label: `Thưởng lần đầu: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources },
      locked: stage > next ? `Qua màn ${stage - 1} để mở` : undefined,
      go: { label: done ? 'Đánh lại' : 'Vào trận', onClick: () => fight(false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính và tự sang màn kế tiếp', onClick: () => fight(true) },
    }),
    pickRow(
      'Chọn màn',
      PAGE,
      range(pageOf(stage) * PAGE + 1, pageOf(stage) * PAGE + PAGE).map((s) => ({
        label: `Màn ${s}`,
        pic: unitPic(s % 5 === 0 ? 'shadowBrute' : s % 5 === 3 ? 'shadowRunner' : 'shadowSoldier'),
        state: s <= best ? 'done' : s <= next ? 'open' : 'locked',
        on: s === stage,
        title: `Màn ${s}`,
        onPick: () => pick(s),
      })),
    ),
  );
}

const ROMAN = ['I', 'II', 'III'];
/** Tên mặt trận bỏ phần "Mặt trận I ·" ở đầu. */
const chapterName = (ch: number) => SIEGE_FORTRESSES.find((f) => f.chapter === ch)!.chapterTitle.split(' · ').pop()!;
const bossesOf = (guard: 'treantBoss' | 'infernoBoss' | 'dual') => unitsOf(guard === 'dual' ? ['treantBoss', 'infernoBoss'] : [guard]);

export function siegePage(render: () => void): HTMLElement {
  const { data, troops, heroes } = game();
  const own = data.civ ?? HEROES[heroes.leader()].civ;
  const rivals = rivalCivs(own);
  if (front !== 'shadow' && !rivals.includes(front)) front = 'shadow';
  const civ = front === 'shadow' ? null : front;
  const best = civ ? troops.bestCivSiege(civ) : troops.bestSiegeStage;
  const next = civ ? troops.maxPlayableCivSiege(civ) : troops.maxPlayableSiegeStage;
  const total = civ ? CIV_SIEGE_FORTS : SIEGE_MAX_STAGE;
  const no = Math.min(total, fortPick ?? next);
  const done = no <= best;
  const pick = (n: number | null) => {
    fortPick = n;
    render();
  };
  const fight = (auto: boolean) => {
    fortPick = null;
    fightWalls({ stage: no, mode: 'siege', foeCiv: civ ?? undefined }, auto);
  };

  const fronts = chipRow('Chọn mặt trận', [
    { label: 'Hắc Ám', note: `${troops.bestSiegeStage}/${SIEGE_MAX_STAGE}`, flag: 'assets/territory/flag_wild.webp', on: !civ, onPick: () => ((front = 'shadow'), pick(null)) },
    ...rivals.map((c): ChipDef => ({
      label: CIVS[c].name,
      note: `${troops.bestCivSiege(c)}/${CIV_SIEGE_FORTS}`,
      flag: `assets/territory/flag_${c}.webp`,
      on: c === civ,
      onPick: () => ((front = c), pick(null)),
    })),
  ]);

  const f = civ ? civSiegeFortress(civ, no) : siegeFortress(no);
  const first = civ ? civSiegeReward(no) : siegeReward(no);
  const again = civ ? civSiegeRepeatReward(no) : siegeRepeatReward(no);
  const guards = 'bossGuard' in f ? bossesOf(f.bossGuard) : [];
  const keeper = 'heroId' in f ? HEROES[f.heroId] : null;
  const chapter = 'chapter' in f ? f.chapter : 0;
  const list = civ ? range(1, CIV_SIEGE_FORTS) : SIEGE_FORTRESSES.filter((x) => x.chapter === chapter).map((x) => x.stage);

  return page(
    fronts,
    chapter
      ? chipRow(
          'Chọn chặng',
          ([1, 2, 3] as const).map((ch): ChipDef => {
            const from = (ch - 1) * 5 + 1;
            return { label: `${ROMAN[ch - 1]}. ${chapterName(ch)}`, on: ch === chapter, locked: from > next, onPick: () => pick(next >= from && next < from + 5 ? next : from) };
          }),
        )
      : null,
    modeStage({
      art: fieldUrl(fieldArt('siege', civ)),
      keeper: keeper
        ? h('figure.ms-keeper', {}, h('i', { style: `background-image:url(${heroFullArt(keeper.id)})` }), h('figcaption', {}, 'Tướng giữ cổng', h('strong', {}, keeper.name)))
        : h('img.ms-castle', { src: 'assets/lane/castle_foe.webp', alt: '', draggable: 'false' }),
      cast: civ ? civTroops(civ).map((t) => soldier(t.kind)) : guards.map(foe),
      tag: `Pháo đài ${no}/${total}`,
      done: done ? 'Đã chiếm' : undefined,
      title: f.name,
      sub: keeper ? undefined : `Giữ cổng: ${guards.map((u) => FOREST_UNITS[u].name).join(' và ')}`,
      body: [
        h('p.ms-lore', {}, f.lore),
        stageNote('Cách thắng', keeper ? `Phá Trụ Hộ Thành rồi đánh sập nhà chính. ${keeper.name} xuất kích khi thành còn 65% máu.` : 'Phá Trụ Hộ Thành để gỡ khiên, rồi đánh sập nhà chính địch.'),
      ],
      ...adviceFor(f.recommendedLevel),
      reward: done
        ? { label: `Thưởng đánh lại: +${again.heroXp} XP tướng`, resources: again.resources }
        : { label: `Thưởng lần đầu: +${first.xp} XP, +${first.heroXp} XP tướng`, resources: first.resources },
      locked: no > next ? `Chiếm pháo đài ${no - 1} để mở` : undefined,
      go: { label: done ? 'Đánh lại' : 'Công thành', onClick: () => fight(false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính, tự ra lệnh và tự sang pháo đài kế tiếp', onClick: () => fight(true) },
    }),
    pickRow(
      'Chọn pháo đài',
      5,
      list.map((n) => {
        const g = civ ? civSiegeFortress(civ, n) : siegeFortress(n);
        return {
          label: g.name,
          pic: !civ
            ? unitPic('bossGuard' in g && (g.bossGuard === 'infernoBoss' || (g.bossGuard === 'dual' && n % 2 === 0)) ? 'infernoLord' : 'treantBoss')
            : keeper && n === CIV_SIEGE_FORTS
              ? facePic(keeper.portrait(3))
              : troopPic(civTroops(civ)[n - 1].kind),
          boss: n % 5 === 0,
          state: n <= best ? ('done' as const) : n <= next ? ('open' as const) : ('locked' as const),
          on: n === no,
          title: `Pháo đài ${n}: ${g.name}`,
          onPick: () => pick(n),
        };
      }),
    ),
  );
}
