/** Trang Giữ làng trong bảng Viễn chinh: xem quân nào sắp tới, xếp lính giữ làng mình rồi đón đánh. */
import { setFightSetting } from '../../battle/fightSettings';
import { spaceUsed } from '../../config/assault';
import { defenseReward } from '../../config/defense';
import type { AfterBattle } from '../../config/expedition';
import { HEROES } from '../../config/heroes';
import { holdArmy, holdStage } from '../../config/hold';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { guardArmy } from '../../systems/garrison';
import { villageMapUrl } from '../../world/BuildingArt';
import { button } from '../common';
import { h } from '../dom';
import { closeAllModals } from '../Modal';
import { facePic, modeStage, pickRow } from './ModeStage';
import { adviceFor, page, PAGE, pageChips, pageOf, range } from './modePages';
import { heroStatRow, heroTile, towerTiles, troopTiles, villageRow } from './villageBits';
import { villagePicture } from './villagePicture';

/** Màn đang xem, nhớ giữa các lần mở bảng. null: màn kế tiếp chưa qua. */
let stagePick: number | null = null;

/** Tướng, lính và tháp đang giữ làng của người chơi, kèm nút mở sân xếp quân. `back`: trang mở lại khi xếp xong. */
export function ownGuardRows(back?: AfterBattle): HTMLElement[] {
  const { assault, heroes } = game();
  const plan = assault.homePlan();
  const guard = assault.guard(plan);
  const army = guardArmy(guard);
  const towers = towerTiles(plan);
  return [
    villageRow('Quân ta', 'Tướng và lính giữ làng của bạn', [...guard.heroes.map((p) => heroTile(p.heroId, heroes.level(p.heroId) || 1)), ...troopTiles(army)], {
      note: `${spaceUsed(army)}/${assault.guardSpace} chỗ`,
      act: button('Xếp quân', { variant: 'ghost', cls: 'vl-edit', onClick: () => bus.emit('ui:enterAssault', { kind: 'home', back }) }),
    }),
    villageRow('Tháp canh', 'Tháp canh trong làng bạn', towers.length ? towers : [h('span.vl-none', {}, 'Chưa có. Xây ở mục Xây dựng.')], {
      act: button('Sửa làng', {
        variant: 'ghost',
        cls: 'vl-edit',
        onClick: () => {
          closeAllModals();
          bus.emit('ui:editVillage');
        },
      }),
    }),
  ];
}

export function holdPage(render: () => void): HTMLElement {
  const { data, assault } = game();
  const best = assault.bestHold;
  const next = assault.maxHold;
  const stage = stagePick ?? next;
  const s = holdStage(stage, data.civ);
  const army = holdArmy(s);
  const captain = HEROES[s.from.hero.heroId];
  const count = Object.values(army).reduce((n, v) => n + v, 0);
  const rw = defenseReward(stage);
  const done = stage <= best;
  const plan = assault.homePlan();
  const pick = (n: number) => {
    stagePick = n;
    render();
  };
  const fight = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    stagePick = null;
    bus.emit('ui:enterAssault', { kind: 'hold', stage, auto });
  };

  return page(
    pageChips('Chọn nhóm màn', 'Màn', stage, next, next, pick),
    modeStage({
      art: villageMapUrl(data.civ),
      scene: villagePicture(plan, assault.guard(plan), '#58c8ff'),
      cast: [],
      tag: `Màn ${stage}`,
      done: done ? 'Đã qua' : undefined,
      title: `Quân ${s.from.name}`,
      sub: `${captain.name} dẫn ${count} lính, chia ${s.waves.length} đợt`,
      body: [villageRow('Quân địch', 'Tướng và lính sắp kéo tới', [heroTile(captain.id, s.heroLevel, true), ...troopTiles(army)]), heroStatRow(), ...ownGuardRows()],
      ...adviceFor(s.heroLevel),
      reward: done ? { label: 'Đã nhận thưởng lần đầu. Thắng lại vẫn có XP tướng.' } : { label: `Thưởng lần đầu: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources },
      locked: stage > next ? `Qua màn ${stage - 1} để mở` : undefined,
      go: { label: done ? 'Giữ lại' : 'Giữ làng', onClick: () => fight(false) },
      auto: { title: 'Bắt đầu ngay với cách xếp hiện tại, tướng tự tung chiêu', onClick: () => fight(true) },
    }),
    pickRow(
      'Chọn màn',
      PAGE,
      range(pageOf(stage) * PAGE + 1, pageOf(stage) * PAGE + PAGE).map((n) => {
        const { from } = holdStage(n, data.civ);
        return {
          label: `Màn ${n}`,
          pic: facePic(HEROES[from.hero.heroId].portrait(3)),
          boss: n % 5 === 0,
          state: n <= best ? ('done' as const) : n <= next ? ('open' as const) : ('locked' as const),
          on: n === stage,
          title: `Màn ${n}: quân ${from.name}`,
          onPick: () => pick(n),
        };
      }),
    ),
  );
}
