/** Trang Thú triều trong bảng Viễn chinh: xem trước từng đợt quái, xếp quân giữ làng rồi vào trận. */
import { sfx } from '../../audio/Sfx';
import { setFightSetting } from '../../battle/fightSettings';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { BEASTS, isBossWave, TIDE, TIDE_BOSSES, tideGifts, tideReward, tideStarts, tideWave, type TideWave } from '../../config/tide';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { villageMapUrl } from '../../world/BuildingArt';
import { button } from '../common';
import { h } from '../dom';
import { ownGuardRows } from './holdPage';
import { faceRow, kindsOf, modeStage, pickRow, stageNote, unitPic } from './ModeStage';
import { page, PAGE, pageChips, pageOf, range } from './modePages';
import { villagePicture } from './villagePicture';

/** Đợt đang xem, nhớ giữa các lần mở bảng. null: đợt kế tiếp chưa quét sạch. */
let wavePick: number | null = null;
/** Đợt mở đầu đã chọn. null: chặng xa nhất được phép. */
let startPick: number | null = null;

const beastsOf = (w: TideWave) => w.packs.flatMap((p) => p.beasts);
/** Con đáng chú ý nhất của đợt: boss, không có boss thì con to nhất. */
const leadOf = (w: TideWave): ForestUnitId => w.bosses[0] ?? kindsOf(beastsOf(w))[0];

/** Cách đánh của boss, hoặc của con to nhất trong đợt thường. */
function wayNotes(w: TideWave): HTMLElement[] {
  // Một boss thì tên nó đã là tên đợt ở ngay trên.
  if (w.bosses.length === 1) return [h('p.boss-tip', {}, TIDE_BOSSES[w.bosses[0]].tip)];
  if (w.bosses.length) return w.bosses.map((id) => stageNote(FOREST_UNITS[id].name, TIDE_BOSSES[id].tip));
  const id = kindsOf(beastsOf(w))[0] as keyof typeof BEASTS;
  return [stageNote(FOREST_UNITS[id].name, BEASTS[id].text)];
}

/** Ô chọn đợt mở đầu. Chưa qua chặng nào đủ xa thì không có gì để chọn. */
function startPicker(starts: readonly number[], from: number, render: () => void): HTMLElement | null {
  if (starts.length < 2) return null;
  const list = h(
    'select',
    { 'aria-label': 'Đợt mở đầu' },
    ...starts.map((n) => h('option', { value: String(n) }, n > 1 ? `Bắt đầu từ đợt ${n}, có sẵn ${tideGifts(n)} Ân Điển` : 'Bắt đầu từ đợt 1')),
  ) as HTMLSelectElement;
  list.value = String(from);
  list.addEventListener('change', () => {
    sfx.ui();
    startPick = Number(list.value);
    render();
  });
  return list;
}

export function tidePage(render: () => void): HTMLElement {
  const { data, assault } = game();
  const best = assault.bestTide;
  const starts = tideStarts(best);
  const from = startPick !== null && starts.includes(startPick) ? startPick : starts[starts.length - 1];
  const second = 1 + TIDE.legWaves;
  const next = best + 1;
  const n = wavePick ?? next;
  const w = tideWave(n);
  const beasts = beastsOf(w);
  const rw = tideReward(n);
  const plan = assault.homePlan();
  const pick = (to: number) => {
    wavePick = to;
    render();
  };
  const fight = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    wavePick = null;
    bus.emit('ui:enterAssault', { kind: 'tide', from, auto });
  };

  return page(
    h(
      'div.ms-top',
      {},
      h('p', {}, `${best ? `Kỷ lục: ${best} đợt` : 'Bạn chưa có kỷ lục'}.${starts.length < 2 ? ` Quét sạch ${second + TIDE.headStart} đợt thì được bắt đầu từ đợt ${second}.` : ''}`),
      h('div.ms-from', {}, startPicker(starts, from, render), button('Nâng cấp lính', { variant: 'ghost', onClick: () => bus.emit('ui:openArmy') })),
    ),
    pageChips('Chọn nhóm đợt', 'Đợt', n, next, next, pick),
    modeStage({
      art: villageMapUrl(data.civ),
      scene: villagePicture(plan, assault.guard(plan), '#58c8ff'),
      cast: [],
      tag: `Đợt ${n}`,
      done: n <= best ? 'Đã quét sạch' : undefined,
      title: w.bosses.length ? w.bosses.map((id) => FOREST_UNITS[id].name).join(' và ') : w.leg.name,
      sub: `${w.bosses.length ? `Boss dẫn theo ${beasts.length} con` : `${beasts.length} con`}, tràn vào từ ${w.packs.length} phía`,
      body: [faceRow([...w.bosses, ...beasts]), ...wayNotes(w), ...ownGuardRows('tide')],
      reward: n <= best ? { label: 'Đã nhận thưởng của đợt này' } : { label: `Thưởng khi quét sạch đợt ${n}: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources },
      go: { label: 'Vào trận', onClick: () => fight(false) },
      auto: { title: 'Bắt đầu ngay với cách xếp hiện tại, tướng tự tung chiêu', onClick: () => fight(true) },
    }),
    pickRow(
      'Xem trước từng đợt',
      PAGE,
      range(pageOf(n) * PAGE + 1, pageOf(n) * PAGE + PAGE).map((k) => {
        const at = tideWave(k);
        const lead = leadOf(at);
        return {
          label: `Đợt ${k}`,
          pic: unitPic(lead),
          boss: isBossWave(k),
          state: k <= best ? ('done' as const) : ('open' as const),
          on: k === n,
          title: `Đợt ${k}: ${isBossWave(k) ? FOREST_UNITS[lead].name : at.leg.name}`,
          onPick: () => pick(k),
        };
      }),
    ),
  );
}
