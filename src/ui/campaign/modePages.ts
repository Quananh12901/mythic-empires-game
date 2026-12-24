/** Trang của Tháp, Tử thủ và Đối luyện trong bảng Viễn chinh, và vài mảnh dùng chung cho các trang khác. */
import { setFightSetting } from '../../battle/fightSettings';
import { CIVS, type CivId } from '../../config/civilizations';
import { COURTS, homeCourt, type Court } from '../../config/courts';
import { ENDLESS_LEVEL, endlessWaveAffix, endlessWaveEnemies, endlessWaveMilestoneReward, type DefenseMode } from '../../config/defense';
import { fieldUrl } from '../../config/fields';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { heroFullArt } from '../../config/heroArt';
import { HEROES, type HeroId } from '../../config/heroes';
import { TERRAINS, towerTerrain, towerZone } from '../../config/terrain';
import { isBossFloor, TOWER_MAX_FLOOR, towerBoss, towerEnemies, towerLevel, towerReward } from '../../config/tower';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { towerBest, towerNextFloor } from '../../systems/DailyQuestManager';
import { bossDetails, bossIn } from '../battle/BossSheet';
import { button } from '../common';
import { h, icon } from '../dom';
import { chipRow, faceRow, foe, kindsOf, modeStage, pickRow, stageNote, unitPic, unitsOf, type ChipDef } from './ModeStage';

/** Trận đang xem ở từng trang, nhớ giữa các lần mở bảng. null: trận kế tiếp chưa qua. */
let floorPick: number | null = null;
let wavePick: number | null = null;
let duelMe: HeroId | null = null;
let duelFoe: HeroId | null = null;

/** Số ô một trang của hàng chọn. */
export const PAGE = 10;
export const pageOf = (n: number) => Math.floor((n - 1) / PAGE);
export const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

const courtUrl = (id: Court): string => `assets/backgrounds/${COURTS[id].art}.webp`;

/** Câu so cấp tướng dẫn đầu với cấp nên có. */
export function adviceFor(level: number): { advice: string; low: boolean } {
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

/** Vào trận trên sân ba ngả: Tử thủ, và hai chế độ cũ Thủ thành, Công thành. */
export function fightWalls(d: { stage: number; mode: DefenseMode; foeCiv?: CivId }, auto: boolean): void {
  if (auto) {
    setFightSetting('autoSkill', true);
    setFightSetting('autoSummon', true);
  }
  // Tử thủ không có màn kế tiếp, bật tự sang màn sẽ đánh lại mãi: chỉ cho trận đầu tự bắt đầu.
  setFightSetting('autoAdvance', auto && d.mode !== 'endless');
  bus.emit('ui:enterDefense', { ...d, start: auto });
}

/** Thẻ nhảy theo từng mười màn, chỉ cần khi đã có hơn một trang. */
export function pageChips(label: string, unit: string, cur: number, last: number, next: number, pick: (n: number) => void): HTMLElement | null {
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

export const page = (...nodes: (Node | null)[]) => h('div.ms-page', {}, ...nodes);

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
  const fight = (auto: boolean) => {
    wavePick = null;
    fightWalls({ stage: 1, mode: 'endless' }, auto);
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
      ...adviceFor(ENDLESS_LEVEL),
      reward: wave <= best ? { label: 'Đã nhận thưởng của đợt này' } : { label: `Thưởng khi trụ qua đợt ${wave}: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources },
      go: { label: 'Vào Tử thủ', onClick: () => fight(false) },
      auto: { title: 'Tướng tự tung chiêu, tự gọi lính và tự ra lệnh phòng thủ', onClick: () => fight(true) },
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
