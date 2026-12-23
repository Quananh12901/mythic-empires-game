import { heroFullArt, heroPortrait } from '../config/heroArt';
/**
 * Màn hình trước khi vào game, vẽ trên lớp #loading: đăng nhập hoặc đăng ký, rồi chọn nền văn minh lần đầu.
 * Chỉ dùng DOM, chạy trước Phaser, nên không đọc GameContext.
 */
import { civTroops } from '../config/army';
import { CIV_ORDER, CIVS, type CivId } from '../config/civilizations';
import { HEROES } from '../config/heroes';
import type { SaveData } from '../core/types';
import { heroesFor, sessionStore, type StoredSession } from '../systems/SaveManager';
import { troopIcon } from '../ui/army/SummonMenu';
import { button } from '../ui/common';
import { h, icon } from '../ui/dom';
import { accountApi, ApiError } from './api';

/** Thay thẻ "đang tải" bằng một thẻ khác; trả hàm trả lại thẻ tải. */
function mount(card: HTMLElement): () => void {
  const root = document.getElementById('loading')!;
  const loadingCard = root.querySelector<HTMLElement>('.loading-card');
  if (loadingCard) loadingCard.hidden = true;
  root.classList.add('account-mode');
  root.append(card);
  return () => {
    card.remove();
    root.classList.remove('account-mode');
    if (loadingCard) loadingCard.hidden = false;
  };
}

function backButton() {
  return h('button.title-tool.title-close', {
    type: 'button', 'aria-label': 'Quay lại', title: 'Quay lại', onclick: () => location.assign(location.pathname),
  }, icon('close'));
}

function setLabel(text: string) {
  const label = document.getElementById('loading-label');
  if (label) label.textContent = text;
}

/**
 * Trả về phiên đăng nhập. Có phiên cũ còn hạn thì vào thẳng. Mất mạng mà có phiên cũ thì vẫn cho vào,
 * chơi trên bản lưu của máy và gửi lên khi có mạng lại.
 */
export async function signIn(): Promise<StoredSession & { offline?: boolean }> {
  const stored = sessionStore.read();
  if (stored) {
    setLabel('Đang kiểm tra tài khoản');
    try {
      const me = await accountApi.me(stored.token);
      if (!me?.username) throw new ApiError('Phiên đăng nhập không hợp lệ', 401);
      const s = { token: stored.token, username: me.username };
      sessionStore.write(s);
      setLabel('Đang dựng vương quốc');
      return s;
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setLabel('Đang dựng vương quốc');
        return { ...stored, offline: true };
      }
      sessionStore.clear();
    }
  }
  const s = await authForm();
  sessionStore.write(s);
  setLabel('Đang dựng vương quốc');
  return s;
}

function authForm(): Promise<StoredSession> {
  return new Promise((resolve) => {
    let mode: 'login' | 'register' | 'claim' = 'login';
    const user = h('input.text-input', {
      type: 'text',
      name: 'username',
      autocomplete: 'username',
      autocapitalize: 'none',
      spellcheck: 'false',
      maxlength: 20,
      required: true,
    });
    const pass = h('input.text-input', { type: 'password', name: 'password', autocomplete: 'current-password', maxlength: 72, required: true });
    const pass2 = h('input.text-input', { type: 'password', name: 'password2', autocomplete: 'new-password', maxlength: 72 });
    const code = h('input.text-input', {
      type: 'text',
      name: 'claimcode',
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      maxlength: 32,
    });
    const codeField = h('label.field', {}, h('span', {}, 'Mã nhận tài khoản'), code);
    const passLabel = h('span', {}, 'Mật khẩu');
    const pass2Field = h('label.field', {}, h('span', {}, 'Nhập lại mật khẩu'), pass2);
    const hint = h('p.auth-hint', {}, 'Tên dài 3 đến 20 ký tự, gồm chữ không dấu, số, dấu chấm hoặc gạch dưới. Mật khẩu từ 6 ký tự.');
    const error = h('p.auth-error', { role: 'alert' });
    const submit = h('button.btn.btn-gold.auth-submit', { type: 'submit' }, 'Đăng nhập');
    const tabLogin = h('button.auth-tab', { type: 'button', role: 'tab' }, 'Đăng nhập');
    const tabRegister = h('button.auth-tab', { type: 'button', role: 'tab' }, 'Đăng ký');
    const tabClaim = h('button.auth-tab', { type: 'button', role: 'tab' }, 'Tài khoản cũ');
    const switchHint = h('p.auth-switch');

    const setMode = (m: typeof mode) => {
      mode = m;
      const reg = m === 'register';
      const claim = m === 'claim';
      tabLogin.setAttribute('aria-selected', String(m === 'login'));
      tabRegister.setAttribute('aria-selected', String(reg));
      tabClaim.setAttribute('aria-selected', String(claim));
      pass2Field.hidden = !(reg || claim);
      codeField.hidden = !claim;
      code.required = claim;
      hint.hidden = !reg;
      pass2.required = reg || claim;
      passLabel.textContent = claim ? 'Mật khẩu mới' : 'Mật khẩu';
      pass.autocomplete = reg || claim ? 'new-password' : 'current-password';
      submit.textContent = reg ? 'Tạo tài khoản' : claim ? 'Nhận tài khoản' : 'Đăng nhập';
      switchHint.replaceChildren(
        claim ? 'Đã đặt mật khẩu mới? ' : reg ? 'Đã có tài khoản? ' : 'Lần đầu chơi? ',
        h(
          'button.link-btn',
          { type: 'button', onclick: () => setMode(reg || claim ? 'login' : 'register') },
          reg || claim ? 'Đăng nhập' : 'Tạo tài khoản mới',
        ),
      );
      error.textContent = '';
      user.focus();
    };
    tabLogin.addEventListener('click', () => setMode('login'));
    tabRegister.addEventListener('click', () => setMode('register'));
    tabClaim.addEventListener('click', () => setMode('claim'));

    const form = h(
      'form.auth-form',
      { novalidate: true },
      h('label.field', {}, h('span', {}, 'Tên đăng nhập'), user),
      codeField,
      h('label.field', {}, passLabel, pass),
      pass2Field,
      hint,
      error,
      submit,
      switchHint,
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = user.value.trim();
      const password = pass.value;
      if (!/^[a-zA-Z0-9_.]{3,20}$/.test(username)) {
        error.textContent = 'Tên đăng nhập dài 3 đến 20 ký tự, chỉ gồm chữ không dấu, số, dấu chấm và gạch dưới';
        return user.focus();
      }
      if (password.length < 6) {
        error.textContent = 'Mật khẩu cần ít nhất 6 ký tự';
        return pass.focus();
      }
      if ((mode === 'register' || mode === 'claim') && password !== pass2.value) {
        error.textContent = 'Hai mật khẩu chưa khớp';
        return pass2.focus();
      }
      if (mode === 'claim' && !code.value.trim()) {
        error.textContent = 'Nhập mã nhận tài khoản bạn được cấp';
        return code.focus();
      }
      error.textContent = '';
      submit.disabled = true;
      submit.textContent = mode === 'register' ? 'Đang tạo tài khoản' : mode === 'claim' ? 'Đang nhận tài khoản' : 'Đang đăng nhập';
      try {
        const res =
          mode === 'register'
            ? await accountApi.register(username, password)
            : mode === 'claim'
              ? await accountApi.claim(username, code.value.trim(), password)
              : await accountApi.login(username, password);
        unmount();
        resolve({ token: res.token, username: res.username });
      } catch (err) {
        if (mode === 'login' && err instanceof ApiError && err.status === 403 && err.body.claim === true) {
          // Tài khoản vừa chuyển máy chủ: sang thẻ nhận tài khoản, giữ tên đã gõ, bỏ mật khẩu cũ.
          setMode('claim');
          pass.value = '';
          pass2.value = '';
          error.textContent = err.message;
          code.focus();
        } else {
          error.textContent = err instanceof Error ? err.message : 'Có lỗi xảy ra. Thử lại sau';
        }
        submit.disabled = false;
        submit.textContent = mode === 'register' ? 'Tạo tài khoản' : mode === 'claim' ? 'Nhận tài khoản' : 'Đăng nhập';
      }
    });

    const isLocalHost =
      location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.startsWith('192.168.');
    const devEntry = isLocalHost
      ? button('Chế độ thử nghiệm (?dev)', {
          variant: 'ghost',
          onClick: () => {
            location.search = '?dev';
          },
        })
      : null;

    const card = h(
      'div.account-card',
      {},
      backButton(),
      h('h1', {}, h('img.account-logo', { src: 'assets/landing/title.webp', alt: 'Mythic Empires' })),
      h('div.auth-tabs', { role: 'tablist' }, tabLogin, tabRegister, tabClaim),
      form,
      devEntry,
    );
    const unmount = mount(card);
    setMode('login');
  });
}

export interface CivChoice {
  civ: CivId;
  /** Mang tiến trình đang chơi trên máy này vào tài khoản. */
  importDevice: boolean;
}

/** Chọn nền văn minh cho tài khoản mới. `deviceSave` là tiến trình cũ trên máy, có thì hỏi có mang theo không. */
export function pickCiv(username: string | null, deviceSave: SaveData | null): Promise<CivChoice> {
  return new Promise((resolve) => {
    let chosen: CivId | null = null;
    const cards = new Map<CivId, HTMLButtonElement>();
    const confirm = button('Chọn một nền văn minh', { variant: 'gold', cls: 'civ-confirm', disabled: true });
    // Điện thoại xoay ngang: thẻ phe thu gọn, lời giới thiệu của phe đang chọn hiện ở chân bảng (title.css).
    const pitch = h('p.civ-pitch', { 'aria-hidden': 'true' }, 'Chạm một phe để xem lời giới thiệu.');

    for (const id of CIV_ORDER) {
      const c = CIVS[id];
      // Tướng dẫn đầu mà tài khoản này được dùng (Long Tộc của người khác là Vân Long, không phải Kael).
      const lead = HEROES[heroesFor(id)[0]];
      const card = h(
        'button.civ-card',
        { type: 'button', style: `--civ:${c.color}`, 'aria-pressed': 'false' },
        h('span.civ-selected', {}, icon('check')),
        h('img.civ-hero', { src: heroPortrait(lead.id), alt: lead.name, draggable: 'false' }),
        h(
          'div.civ-body',
          {},
          h('h3', {}, c.name),
          h('p.civ-lead', {}, `Tướng khởi đầu: ${lead.name}`),
          h('p.civ-motto', {}, c.motto),
          h('div.civ-troops', {}, h('span', {}, c.troopName), ...civTroops(id).map((d) => troopIcon(d.kind, 'civ-troop'))),
        ),
      );
      card.addEventListener('click', () => {
        chosen = id;
        for (const [k, el] of cards) el.setAttribute('aria-pressed', String(k === id));
        confirm.disabled = false;
        confirm.textContent = `Theo ${c.name}`;
        pitch.textContent = c.motto;
        // Tải sẵn tranh toàn thân cho màn ra mắt tướng ngay sau bước này.
        new Image().src = heroFullArt(lead.id);
      });
      cards.set(id, card);
    }

    let importBox: HTMLInputElement | null = null;
    let importRow: HTMLElement | null = null;
    if (deviceSave) {
      const th = deviceSave.buildings.find((b) => b.type === 'townhall')?.level ?? 1;
      importBox = h('input', { type: 'checkbox', checked: true });
      importRow = h(
        'label.civ-import',
        {},
        importBox,
        h('span', {}, `Mang theo vương quốc đang chơi trên máy này (nhà chính cấp ${th}, ${deviceSave.buildings.length} công trình). Tướng phe kia sẽ không theo sang.`),
      );
    }

    confirm.addEventListener('click', () => {
      if (!chosen) return;
      unmount();
      resolve({ civ: chosen, importDevice: !!importBox?.checked });
    });

    const card = h(
      'div.account-card.civ-pick',
      {},
      username ? null : backButton(),
      h('h2', {}, 'Chọn nền văn minh'),
      h('p.civ-intro', {}, username
        ? `Chào ${username}. Phe bạn chọn quyết định tướng và quân đội của bạn.`
        : 'Mỗi nền văn minh có tướng và quân đội riêng. Bạn muốn dẫn dắt phe nào?'),
      h('div.civ-grid', {}, ...cards.values()),
      importRow,
      h('div.civ-footer', {},
        pitch,
        h('p.civ-note', {}, username ? 'Lựa chọn này gắn với vương quốc của bạn.' : 'Tiến trình chơi nhanh chỉ lưu trên trình duyệt này.'),
        confirm,
      ),
    );
    const unmount = mount(card);
  });
}

function saveCard(title: string, save: SaveData, pick: () => void): HTMLElement {
  const drills = Object.values(save.learning.drills);
  const done = drills.reduce((n, d) => n + d.right.length + d.wrong.length, 0);
  return h(
    'div.save-choice',
    {},
    h('strong', {}, title),
    h('p', {}, `Lưu lúc ${new Date(save.updatedAt).toLocaleString('vi-VN')}`),
    h('p', {}, `${done} câu theo chương đã làm, ${save.learning.answered} câu hỏi khác`),
    h('p', {}, `${save.player.xp.toLocaleString('vi-VN')} XP, ${save.resources.gold.toLocaleString('vi-VN')} vàng`),
    button('Chơi bản này', { variant: 'gold', onClick: pick }),
  );
}

/** Máy này và máy chủ đều có phần chơi riêng: người chơi chọn bản giữ lại. Bản kia được sao lưu trên máy. */
export function pickSave(local: SaveData, remote: SaveData): Promise<'local' | 'remote'> {
  return new Promise((resolve) => {
    const done = (v: 'local' | 'remote') => () => {
      unmount();
      resolve(v);
    };
    const unmount = mount(
      h(
        'div.account-card',
        {},
        h('h2', {}, 'Chọn bản lưu'),
        h('p', {}, 'Máy này có phần chơi chưa gửi lên, còn tài khoản đã được lưu ở nơi khác. Bản bạn không chọn sẽ được sao lưu trên máy này.'),
        saveCard('Bản trên máy này', local, done('local')),
        saveCard('Bản trên tài khoản', remote, done('remote')),
      ),
    );
  });
}

/** Báo lỗi không vào được (ví dụ máy chủ lỗi khi tải bản lưu), có nút thử lại. */
export function showFatal(message: string, retry: () => void): void {
  const isLocalHost =
    location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.startsWith('192.168.');
  const card = h(
    'div.account-card',
    {},
    h('h2', {}, 'Chưa vào được trò chơi'),
    h('p.auth-error', { role: 'alert' }, message),
    button('Thử lại', { variant: 'gold', onClick: () => (unmount(), retry()) }),
    isLocalHost
      ? button('Vào chế độ thử nghiệm (?dev)', {
          variant: 'ghost',
          onClick: () => {
            location.search = '?dev';
          },
        })
      : null,
  );
  const unmount = mount(card);
}
