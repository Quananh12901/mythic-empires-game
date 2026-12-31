/**
 * Cài đặt chung: đồ họa, những thứ muốn ẩn bớt, âm thanh. Cùng một bộ công tắc dùng ở hai nơi:
 * bảng Cài đặt trong làng (panels/OptionsPanel.ts) và nút bánh răng trong trận.
 * Mọi mục chỉ đổi phần nhìn và phần nghe. Lưu ở fightSettings, giữ qua các lần mở game.
 */
import { fightSettings, resetDisplay, setFightSetting, type FightSettings, type SharpnessMode } from '../battle/fightSettings';
import { BATTLE_HIDES, VILLAGE_HIDES, type HideText } from '../config/hideOptions';
import { bus } from '../core/EventBus';
import { nightPreference } from '../world/Landscape';
import { audioControls } from './audioControls';
import { button } from './common';
import { h, icon } from './dom';

const SHARPNESS: Record<SharpnessMode, string> = {
  auto: 'Tự động',
  high: 'Nét nhất',
  medium: 'Vừa',
  low: 'Nhẹ máy',
};

type Flag = { [K in keyof FightSettings]: FightSettings[K] extends boolean ? K : never }[keyof FightSettings];

function check(label: string, desc: string, on: boolean, set: (on: boolean) => void): HTMLElement {
  const box = h('input', { type: 'checkbox', checked: on }) as HTMLInputElement;
  box.addEventListener('change', () => set(box.checked));
  return h('label.opt-row', {}, box, h('span', {}, h('strong', {}, label), h('small', {}, desc)));
}

const flag = (key: Flag, label: string, desc: string): HTMLElement => check(label, desc, fightSettings()[key], (on) => setFightSetting(key, on));

function sharpness(): HTMLElement {
  const now = fightSettings().sharpness;
  const select = h(
    'select.opt-select',
    { 'aria-label': 'Độ nét hình' },
    ...(Object.keys(SHARPNESS) as SharpnessMode[]).map((id) => h('option', { value: id, selected: id === now }, SHARPNESS[id])),
  ) as HTMLSelectElement;
  select.addEventListener('change', () => setFightSetting('sharpness', select.value as SharpnessMode));
  return h('label.opt-row.pick', {}, h('span', {}, h('strong', {}, 'Độ nét hình'), h('small', {}, 'Tự động thì máy chậm mới giảm nét')), select);
}

const group = (title: string, tools: HTMLElement | null, ...rows: HTMLElement[]): HTMLElement =>
  h('section.opt-group', {}, h('header', {}, h('h3', {}, title), tools), h('div.opt-rows', {}, ...rows));

/** `redraw`: dựng lại bảng sau khi một nút đổi nhiều mục cùng lúc. */
function groups(place: 'village' | 'battle', redraw: () => void): HTMLElement[] {
  const all = (list: readonly HideText[], on: boolean) => () => {
    for (const { key } of list) setFightSetting(key, on);
    redraw();
  };
  const both = (list: readonly HideText[]) =>
    h('div.opt-all', {}, button('Ẩn hết', { variant: 'ghost', onClick: all(list, true) }), button('Hiện hết', { variant: 'ghost', onClick: all(list, false) }));
  const hides = (list: readonly HideText[]) => list.map((o) => flag(o.key, o.label, o.desc));
  const village = place === 'village';
  return [
    group(
      'Đồ họa',
      null,
      sharpness(),
      flag('reducedFx', 'Giảm hiệu ứng', 'Bớt hạt sáng, bụi và chuyển động phụ'),
      flag('shake', 'Rung màn hình', 'Rung nhẹ khi trúng đòn nặng'),
      ...(village ? [check('Làng ban đêm', 'Trời tối, nhà và đuốc sáng đèn', nightPreference(), (on) => bus.emit('ui:night', on))] : []),
    ),
    group(village ? 'Ẩn bớt trong trận' : 'Ẩn bớt trên màn hình', both(BATTLE_HIDES), ...hides(BATTLE_HIDES)),
    ...(village ? [group('Ẩn bớt trong làng', both(VILLAGE_HIDES), ...hides(VILLAGE_HIDES))] : []),
    h('section.opt-group', {}, h('header', {}, h('h3', {}, 'Âm thanh')), h('div.audio-box', {}, ...audioControls())),
  ];
}

/** Nội dung bảng Cài đặt. Tự vẽ lại khi bấm Ẩn hết, Hiện hết hoặc Về mặc định. */
export function optionsBody(place: 'village' | 'battle'): HTMLElement {
  const body = h('div.opts', { 'data-place': place });
  const draw = () =>
    body.replaceChildren(
      ...groups(place, draw),
      h(
        'div.opt-foot',
        {},
        button('Về mặc định', {
          variant: 'ghost',
          title: 'Trả đồ họa và các mục ẩn về như lúc mới chơi',
          onClick: () => {
            resetDisplay();
            draw();
          },
        }),
      ),
    );
  draw();
  return body;
}

/** Khung cài đặt mở từ nút bánh răng trong trận. Trận vẫn chạy nên thấy ngay thứ vừa ẩn. */
export function battleOptions(gear: HTMLElement): HTMLElement {
  const panel = h('div.a-opts.frame');
  panel.hidden = true;
  const close = h('button.opt-close', { type: 'button', 'aria-label': 'Đóng cài đặt', onclick: () => (panel.hidden = true) }, icon('close'));
  gear.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) panel.replaceChildren(h('div.opt-head', {}, h('strong', {}, 'Cài đặt'), close), optionsBody('battle'));
  });
  return panel;
}
