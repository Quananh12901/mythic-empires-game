import { fightSettings, setFightSetting } from '../battle/fightSettings';
import { h } from './dom';

/** Công tắc âm thanh và hai thanh âm lượng, dùng chung cho Hồ sơ, đấu trường và màn thủ thành. */
export function audioControls(): HTMLElement[] {
  const s = fightSettings();
  const on = h('input', { type: 'checkbox', checked: s.sound }) as HTMLInputElement;
  const slider = (label: string, key: 'musicVolume' | 'sfxVolume') => {
    const input = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(s[key] * 100), 'aria-label': `Âm lượng ${label.toLowerCase()}` }) as HTMLInputElement;
    input.disabled = !s.sound;
    input.addEventListener('input', () => setFightSetting(key, Number(input.value) / 100));
    return { input, row: h('label.vol-row', {}, h('span', {}, label), input) };
  };
  const music = slider('Nhạc nền', 'musicVolume');
  const fx = slider('Tiếng động', 'sfxVolume');
  on.addEventListener('change', () => {
    setFightSetting('sound', on.checked);
    music.input.disabled = fx.input.disabled = !on.checked;
  });
  return [h('label.a-toggle', {}, on, h('span', {}, 'Âm thanh')), music.row, fx.row];
}
