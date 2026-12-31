import { bus } from '../core/EventBus';
import { nightPreference } from '../world/Landscape';
import { h, icon } from './dom';

const marks = {
  moon: '<path d="M20.6 14.1A9 9 0 0 1 9.9 3.4a9 9 0 1 0 10.7 10.7Z"/><path d="M17 3v6m-3-3h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  home: '<path d="M4 21V4h3v4h3V4h4v4h3V4h3v17H4Zm5 0v-5a3 3 0 0 1 6 0v5"/>',
  in: '<path d="M4 12h16M12 4v16"/>',
  out: '<path d="M4 12h16"/>',
};

function mark(id: keyof typeof marks) {
  return h('span.svg-icon', { html: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${marks[id]}</svg>` });
}

export function mapControls(guide: () => void, settings: () => void) {
  let night = nightPreference();
  const theme = h('button.map-tool.theme', { type: 'button' });
  const updateTheme = () => {
    theme.setAttribute('aria-label', theme.title = night ? 'Chuyển sang ban ngày' : 'Chuyển sang ban đêm');
    theme.replaceChildren(mark(night ? 'sun' : 'moon'));
  };
  updateTheme();
  theme.onclick = () => {
    night = !night;
    bus.emit('ui:night', night);
  };
  // Bảng Cài đặt cũng đổi được ngày đêm.
  bus.on('ui:night', (on) => {
    night = on;
    updateTheme();
  });
  const camera = (action: 'home' | 'in' | 'out', label: string) =>
    h('button.map-tool', {
      type: 'button', class: 'cam-' + action, title: label, 'aria-label': label,
      onclick: () => bus.emit('ui:camera', action),
    }, mark(action));
  return h('div.map-tools', {},
    h('button.map-tool.edit-btn', { type: 'button', onclick: () => bus.emit('ui:editVillage'), 'aria-label': 'Sửa làng', title: 'Sửa làng: xếp lại công trình và tường' }, icon('layout')),
    camera('out', 'Thu nhỏ'), camera('in', 'Phóng to'), camera('home', 'Về Nhà chính'), theme,
    h('button.map-tool.guide-btn', { type: 'button', onclick: guide, 'aria-label': 'Hướng dẫn chơi', title: 'Hướng dẫn chơi (?)' }, '?'),
    h('button.map-tool', { type: 'button', onclick: settings, 'aria-label': 'Cài đặt', title: 'Cài đặt' }, icon('gear')),
  );
}
