import { version } from '../../package.json';
import { sfx } from '../audio/Sfx';
import { fightSettings, setFightSetting } from '../battle/fightSettings';
import { h, icon } from '../ui/dom';
import { NO_KEYS } from '../utils/keyHint';

const shapes = {
  sound: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5z" fill="currentColor"/><path d="M15 8a6 6 0 0 1 0 8M18 4a11 11 0 0 1 0 16"/>',
  muted: '<path d="M11 4 5.5 9H2v6h3.5l5.5 5z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>',
  book: '<path d="M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1"/>',
  play: '<path d="M5 3.5v17q0 1.5 1.5.7l14-8.5q1.2-.7 0-1.4l-14-8.5Q5 2 5 3.5Z" fill="currentColor"/>',
  user: '<circle cx="12" cy="7.5" r="4.5"/><path d="M3.5 21c.6-5 3.5-7 8.5-7s8 2 8.5 7z"/>',
};

function glyph(name: keyof typeof shapes) {
  return h('span.title-icon', {
    html: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`,
  });
}

function utilityButtons(signal: AbortSignal): HTMLElement {
  const sound = h('button.title-tool', { type: 'button' });
  const full = h('button.title-tool', { type: 'button', hidden: !document.fullscreenEnabled });
  function refresh() {
    const enabled = fightSettings().sound;
    sound.setAttribute('aria-label', sound.title = enabled ? 'Tắt âm thanh' : 'Bật âm thanh');
    sound.replaceChildren(glyph(enabled ? 'sound' : 'muted'));
    full.setAttribute('aria-label', full.title = document.fullscreenElement ? 'Thoát toàn màn hình' : 'Toàn màn hình');
    full.replaceChildren(glyph(document.fullscreenElement ? 'shrink' : 'expand'));
  }
  sound.onclick = () => {
    setFightSetting('sound', !fightSettings().sound);
    sfx.unlock();
    sfx.ui();
    refresh();
  };
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      full.hidden = true;
    }
  };
  document.addEventListener('fullscreenchange', refresh, { signal });
  refresh();
  return h('div.title-tools', {}, sound, full);
}

const localOnly = document.documentElement.hasAttribute('data-local-game');

function showBasics() {
  const key = (k: string) => (NO_KEYS ? '' : ` (${k})`);
  const dialog = h('dialog.account-card.title-help', { 'aria-labelledby': 'basics' },
    h('button.title-tool.title-close', { type: 'button', 'aria-label': 'Đóng', onclick: () => dialog.close() }, icon('close')),
    h('h2#basics', {}, 'Hướng dẫn chơi'),
    ...[
      ['knowledge', 'Học tập', `Trả lời đúng để nhận tài nguyên xây làng và nuôi tướng.${NO_KEYS ? '' : ' Nhấn H để học, phím 1 đến 4 để chọn đáp án.'}`],
      ['townhall', 'Xây dựng', `Mở Xây dựng${key('B')}, chọn công trình rồi chạm vào ô trống. Thu hoạch khi biểu tượng tài nguyên hiện lên.`],
      ['avatar', 'Viễn chinh', `Lập đội tướng rồi mở Viễn chinh${key('V')} để vượt ải, leo tháp, thủ thành và đấu trí với boss bằng câu hỏi.`],
    ].map(([img, title, hint]) =>
      h('section', {}, h('img', { src: 'assets/icons/' + img + '.png', alt: '' }), h('p', {}, h('strong', {}, title), hint))),
    h('p.civ-note', {}, localOnly
      ? 'Bản chơi trên máy lưu vương quốc trong trình duyệt này. Dùng lại cùng trình duyệt và địa chỉ để chơi tiếp.'
      : 'Chơi ngay tạo bản lưu riêng trên trình duyệt này. Để chơi cùng một vương quốc trên nhiều thiết bị, hãy đăng nhập trước khi bắt đầu.'),
    h('button.btn.btn-gold.civ-confirm', { onclick: () => dialog.close() }, 'Đã hiểu'),
  );
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
}

function action(text: string, primary: boolean) {
  return h('button.royal-action', { type: 'button', class: primary ? 'royal-gold' : 'royal-blue' },
    h('span.royal-rim', {}, h('span.royal-face', {}, glyph(primary ? 'play' : 'user'), text)),
    h('i'), h('i'),
  );
}

export function showTitle(resume: boolean): Promise<'guest' | 'account'> {
  return new Promise((resolve) => {
    const root = document.getElementById('loading')!;
    const start = action(resume ? 'Tiếp tục' : 'Chơi ngay', true);
    const login = action('Đăng nhập', false);
    const guide = h('button.title-guide', { type: 'button', onclick: showBasics }, glyph('book'), 'Hướng dẫn');
    const motes = h('div.title-motes', { 'aria-hidden': 'true' });
    if (!fightSettings().reducedFx) {
      for (let i = 0; i < 36; i++) {
        motes.append(h('i', { style: `left:${Math.random()*100}%;bottom:${Math.random()*70-12}%;animation-delay:-${Math.random()*12}s;animation-duration:${7+Math.random()*7}s` }));
      }
    }
    const controls = new AbortController();
    const menu = h('main.title-screen', {},
      motes, utilityButtons(controls.signal),
      h('div.title-stack', {},
        h('h1', {}, h('img', { alt: 'Mythic Empires', src: 'assets/landing/title.webp', draggable: 'false' })),
        start, localOnly ? null : login, guide,
      ),
      h('small.title-version', {}, `v${version}`),
    );
    root.classList.add('at-title');
    root.append(menu);
    const choose = (mode: 'guest' | 'account') => {
      sfx.unlock();
      sfx.ui();
      root.classList.remove('at-title');
      controls.abort();
      menu.remove();
      resolve(mode);
    };
    start.onclick = () => choose('guest');
    login.onclick = () => choose('account');
  });
}
