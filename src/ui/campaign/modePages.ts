/** Trang của Tháp, Thủ thành, Công thành, Tử thủ và Đối luyện trong bảng Viễn chinh. */
import { setFightSetting } from '../../battle/fightSettings';
import { civTroops } from '../../config/army';
import { CIVS, type CivId } from '../../config/civilizations';
import { COURTS, homeCourt, type Court } from '../../config/courts';
import {
  DEFENSE_WAVES,
  defenseReward,
  endlessWaveAffix,
  endlessWaveEnemies,
  endlessWaveMilestoneReward,
  SIEGE_FORTRESSES,
  SIEGE_MAX_STAGE,
  siegeFortress,
  siegeRepeatReward,
  siegeReward,
  waveEnemies,
  type DefenseMode,
} from '../../config/defense';
import { fieldArt, fieldUrl } from '../../config/fields';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { heroFullArt } from '../../config/heroArt';
import { HEROES, type HeroId } from '../../config/heroes';
import { CIV_SIEGE_FORTS, civSiegeFortress, civSiegeRepeatReward, civSiegeReward, rivalCivs, type SiegeFront } from '../../config/siegeCivs';
import { TERRAINS, towerTerrain, towerZone } from '../../config/terrain';
import { isBossFloor, TOWER_MAX_FLOOR, towerBoss, towerEnemies, towerLevel, towerReward } from '../../config/tower';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { towerBest, towerNextFloor } from '../../systems/DailyQuestManager';
import { bossDetails, bossIn } from '../battle/BossSheet';
import { button } from '../common';
import { h, icon } from '../dom';
import { chipRow, facePic, faceRow, foe, kindsOf, modeStage, pickRow, soldier, stageNote, troopPic, unitPic, unitsOf, type ChipDef } from './ModeStage';

/** Trận đang xem ở từng trang, nhớ giữa các lần mở bảng. null: trận kế tiếp chưa qua. */
let floorPick: number | null = null;
let stagePick: number | null = null;
let fortPick: number | null = null;
let wavePick: number | null = null;
/** Mặt trận đang xem ở Công thành: Hắc Ám hoặc một nền văn minh. */
let front: SiegeFront = 'shadow';
let duelMe: HeroId | null = null;
let duelFoe: HeroId | null = null;

/** Số ô một trang của hàng chọn. */
const PAGE = 10;
const pageOf = (n: number) => Math.floor((n - 1) / PAGE);
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

const courtUrl = (id: Court): string => `assets/backgrounds/${COURTS[id].art}.webp`;

/** Câu so cấp tướng dẫn đầu với cấp nên có. */
function adviceFor(level: number): { advice: string; low: boolean } {
  const { heroes } = game();
  const lead = heroes.leader();
  const lv = heroes.level(lead);
  const low = lv < level;
  return { low, advice: `Nên có tướng từ cấp ${level}. ${HEROES[lead].name} của bạn cấp ${lv}.` };
}

function fightTower(floor: number, auto: boolean): void {
  if (auto) setFightSetting('autoSkill', true);
  setFightSetting('autoAdvance', auto);
  floorPick = null;
  bus.emit('ui:enterArena', { tower: floor, trial: false });
}

function fightWalls(d: { stage: number; mode: DefenseMode; foeCiv?: CivId }, auto: boolean): void {
  if (auto) {
    setFightSetting('autoSkill', true);
    setFightSetting('autoSummon', true);
  }
  // Tử thủ không có màn kế tiếp, bật tự sang màn sẽ đánh lại mãi: chỉ cho trận đầu tự bắt đầu.
  setFightSetting('autoAdvance', auto && d.mode !== 'endless');
  stagePick = fortPick = wavePick = null;
  bus.emit('ui:enterDefense', { ...d, start: auto });
}

/** Thẻ nhảy theo từng mười màn, chỉ cần khi đã có hơn một trang. */
function pageChips(label: string, unit: string, cur: number, last: number, next: number, pick: (n: number) => void): HTMLElement | null {
  const pages = pageOf(last) + 1;
  if (pages < 2) return null;
  return chipRow(
    label,
    range(0, pages - 1).map((p) => ({
      label: `${unit} ${p * PAGE + 1} đến ${(p + 1) * PAGE}`,
      on: p === pageOf(cur),
      onPick: () => pick(pageOf(next) === p ? next : p * PAGE + 1),
    })),
  );
}

const page = (...nodes: (Node | null)[]) => h('div.ms-page', {}, ...nodes);

export function towerPage(render: () => void): HTMLElement {
  const best = towerBest();
  const next = towerNextFloor();
  const floor = floorPick ?? next;
  const boss = isBossFloor(floor);
  const zone = TERRAINS[towerZone(floor)];
  const units = towerEnemies(floor).map((e) => e.unit);
  const rw = towerReward(floor);
  const done = floor <= best;
  const hazard = towerTerrain(floor);
  const need = adviceFor(towerLevel(floor));
  const kit = bossIn(units);
  const pick = (f: number) => {
    floorPick = f;
    render();
  };
  const lead = (f: number): ForestUnitId => (isBossFloor(f) ? towerBoss(f) : kindsOf(towerEnemies(f).map((e) => e.unit))[0]);

  return page(
    chipRow(
      'Chọn vùng của tháp',
      range(0, Math.ceil(TOWER_MAX_FLOOR / PAGE) - 1).map((z): ChipDef => {
        const first = z * PAGE + 1;
        return {
          label: COURTS[TERRAINS[towerZone(first)].court].name,
          note: `${first} đến ${first + PAGE - 1}`,
          on: z === pageOf(floor),
          locked: first > next,
          onPick: () => pick(pageOf(next) === z ? next : first),
        };
      }),
    ),
    modeStage({
      art: courtUrl(zone.court),
      cast: units.map(foe),
      tag: `Tầng ${floor}/${TOWER_MAX_FLOOR}`,
      done: done ? 'Đã qua' : undefined,
      title: boss ? FOREST_UNITS[towerBoss(floor)].name : COURTS[zone.court].name,
      sub: boss ? `Boss giữ tầng ${floor}` : undefined,
      // Tầng chỉ có một mình boss thì hình lớn bên cạnh đã đủ, không cần hàng hình quái.
      body: [kit && units.length === 1 ? null : faceRow(units), ...(kit ? [h('p.boss-tip', {}, kit.tip), bossDetails(kit)] : []), hazard ? stageNote(TERRAINS[hazard].name, TERRAINS[hazard].hint) : null],
      ...need,
      reward: done ? { label: 'Đã nhận thưởng của tầng này' } : { label: `Thưởng lần đầu: +${rw.heroXp} XP tướng`, resources: rw.resources },
      locked: floor > next ? `Qua tầng ${floor - 1} để mở` : undefined,
      go: { label: done ? 'Đánh lại' : 'Vào trận', onClick: () => fightTower(floor, false) },
      auto: best < TOWER_MAX_FLOOR ? { title: 'Tướng tự tung chiêu và leo từng tầng cho tới khi thua', onClick: () => fightTower(floor, true) } : undefined,
    }),
    pickRow(
      'Chọn tầng',
      PAGE,
      range(pageOf(floor) * PAGE + 1, pageOf(floor) * PAGE + PAGE).map((f) => ({
        label: `Tầng ${f}`,
        pic: unitPic(lead(f)),
        boss: isBossFloor(f),
        state: f <= best ? 'done' : f <= next ? 'open' : 'locked',
        on: f === floor,
        title: isBossFloor(f) ? `Tầng ${f}: ${FOREST_UNITS[towerBoss(f)].name}` : `Tầng ${f}`,
        onPick: () => pick(f),
      })),
    ),
  );
}

export function defensePage(render: () => void): HTMLElement {
  const { troops, heroes, buildings } = game();
  const best = troops.bestStage;
  const next = troops.maxPlayableStage;
  const stage = stagePick ?? next;
  const waves = range(1, DEFENSE_WAVES).map((w) => unitsOf(waveEnemies(stage, w)));
  const all = waves.flat();
  const rw = defenseReward(stage);
  const done = stage <= best;
  const lead = heroes.leader();
  const pick = (s: number) => {
    stagePick = s;
    render();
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
      go: { label: done ? 'Đánh lại' : 'Vào trận', onClick: () => fightWalls({ stage, mode: 'defense' }, false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính và tự sang màn kế tiếp', onClick: () => fightWalls({ stage, mode: 'defense' }, true) },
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
      go: { label: done ? 'Đánh lại' : 'Công thành', onClick: () => fightWalls({ stage: no, mode: 'siege', foeCiv: civ ?? undefined }, false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính, tự ra lệnh và tự sang pháo đài kế tiếp', onClick: () => fightWalls({ stage: no, mode: 'siege', foeCiv: civ ?? undefined }, true) },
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

export function endlessPage(render: () => void): HTMLElement {
  const best = game().troops.bestEndlessWave;
  const next = best + 1;
  const wave = wavePick ?? next;
  const affix = endlessWaveAffix(wave);
  const units = unitsOf(endlessWaveEnemies(wave));
  const rw = endlessWaveMilestoneReward(wave);
  const pick = (w: number) => {
    wavePick = w;
    render();
  };
  const faceOf = (w: number): ForestUnitId => {
    if (w % 5 === 0) return w % 10 === 0 ? 'infernoLord' : 'treantBoss';
    const id = endlessWaveAffix(w).id;
    return id === 'blitz' ? 'shadowRunner' : id === 'ironclad' ? 'lavaGolem' : 'shadowSoldier';
  };

  return page(
    h('div.ms-top', {}, h('p', {}, best ? `Kỷ lục của bạn: ${best} đợt` : 'Bạn chưa có kỷ lục'), button('Nâng cấp lính', { variant: 'ghost', onClick: () => bus.emit('ui:openArmy') })),
    pageChips('Chọn nhóm đợt', 'Đợt', wave, next, next, pick),
    modeStage({
      art: fieldUrl('blood-moon-field'),
      cast: kindsOf(units).map(foe),
      tag: `Đợt ${wave}`,
      done: wave <= best ? 'Đã trụ qua' : undefined,
      title: affix.label,
      sub: affix.desc,
      body: [
        faceRow(units),
        stageNote('Trận luôn bắt đầu từ đợt 1', 'Gia Cố Thành (R), Mưa Hỏa Tiễn (T) và Trống Trận (Y) có thời gian hồi, hãy để dành cho đợt có boss.'),
      ],
      ...adviceFor(siegeFortress(1).recommendedLevel),
      reward: wave <= best ? { label: 'Đã nhận thưởng của đợt này' } : { label: `Thưởng khi trụ qua đợt ${wave}: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources },
      go: { label: 'Vào Tử thủ', onClick: () => fightWalls({ stage: 1, mode: 'endless' }, false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính và tự ra lệnh phòng thủ', onClick: () => fightWalls({ stage: 1, mode: 'endless' }, true) },
    }),
    pickRow(
      'Xem trước từng đợt',
      PAGE,
      range(pageOf(wave) * PAGE + 1, pageOf(wave) * PAGE + PAGE).map((w) => ({
        label: `Đợt ${w}`,
        pic: unitPic(faceOf(w)),
        boss: w % 5 === 0,
        state: w <= best ? 'done' : 'open',
        on: w === wave,
        title: `Đợt ${w}: ${endlessWaveAffix(w).label}`,
        onPick: () => pick(w),
      })),
    ),
  );
}

/** Đối luyện: hai tướng của người chơi đấu một đấu một, giữ nguyên cấp hiện tại. */
export function duelPage(render: () => void): HTMLElement {
  const { heroes } = game();
  const owned = heroes.owned();
  const me = duelMe && owned.includes(duelMe) ? duelMe : heroes.leader();
  const them = duelFoe && owned.includes(duelFoe) ? duelFoe : (owned.find((id) => id !== me) ?? me);

  const side = (label: string, cur: HeroId, set: (id: HeroId) => void) =>
    h(
      'section.duel-side',
      { style: `--civ:${CIVS[HEROES[cur].civ].color}`, 'aria-label': label },
      h(
        'div.duel-art',
        {},
        h('i', { style: `background-image:url(${heroFullArt(cur)})` }),
        h('span', {}, h('small', {}, label), h('strong', {}, HEROES[cur].name), h('em', {}, `Cấp ${heroes.level(cur)}`)),
      ),
      h(
        'div.duel-picks',
        { role: 'group', 'aria-label': `Chọn tướng: ${label}` },
        ...owned.map((id) =>
          h(
            'button.duel-pick',
            {
              type: 'button',
              class: id === cur ? 'on' : undefined,
              'aria-pressed': String(id === cur),
              title: `${HEROES[id].name}, cấp ${heroes.level(id)}`,
              onclick: () => {
                set(id);
                render();
              },
            },
            h('img', { src: HEROES[id].portrait(heroes.tier(id)), alt: HEROES[id].name, draggable: 'false' }),
          ),
        ),
      ),
    );

  return page(
    h(
      'section.duel',
      { style: `--court:url(/${courtUrl(homeCourt(me))})` },
      side('Tướng của bạn', me, (id) => (duelMe = id)),
      h(
        'div.duel-mid',
        {},
        h('span.duel-vs', { 'aria-hidden': 'true' }, icon('swords')),
        button('Đổi bên', {
          variant: 'ghost',
          disabled: me === them,
          onClick: () => {
            duelMe = them;
            duelFoe = me;
            render();
          },
        }),
      ),
      side('Đối thủ', them, (id) => (duelFoe = id)),
    ),
    h(
      'div.duel-foot',
      {},
      h('p', {}, 'Mỗi tướng giữ cấp hiện tại và tự tung chiêu. Muốn tự điều khiển thì vào trận rồi bấm khung tướng của bạn. Trận dài tối đa 3 phút, không có thưởng.'),
      button('Vào đấu', { variant: 'gold', onClick: () => bus.emit('ui:enterArena', { duel: { me, foe: them } }) }),
    ),
  );
}
