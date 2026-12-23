import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { INTRO_FILM } from '../../config/introFilm';
import { h, icon } from '../dom';

/** Chờ tranh tải xong, nhưng không bao giờ bắt người chơi chờ quá `limit`: thiếu tranh thì phim vẫn chạy trên nền tối. */
function loaded(src: string, limit: number): Promise<void> {
  const img = new Image();
  img.src = src;
  return Promise.race([img.decode().catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, limit))]);
}

/** Tải trước tranh phim khi biết chắc sẽ chiếu. */
export function preloadIntroFilm(): void {
  for (const s of INTRO_FILM) new Image().src = s.art;
}

/**
 * Phim mở đầu. Chạm hoặc bấm phím để sang cảnh, "Bỏ qua" hoặc Esc để thoát.
 * Trả về khi phim kết thúc, nên gọi trước bước chọn nền văn minh hoặc xem lại từ Hồ sơ đều được.
 */
export function playIntroFilm(lastLabel = 'Dựng lại vương quốc'): Promise<void> {
  return new Promise((resolve) => {
    const calm = fightSettings().reducedFx;
    let index = -1;
    let timer = 0;
    let done = false;

    const stage = h('div.film-stage');
    const text = h('div.film-text', { 'aria-live': 'polite' });
    const marks = INTRO_FILM.map(() => h('i', {}, h('b')));
    const skip = h('button.film-skip', { type: 'button' }, 'Bỏ qua');
    const next = h('button.film-next', { type: 'button' }, h('span', {}, 'Tiếp'), icon('chevronDown'));
    const film = h(
      'section.film',
      { class: calm ? 'calm' : undefined, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Phim mở đầu' },
      stage,
      h('div.film-bar.top', {}, h('div.film-marks', { 'aria-hidden': 'true' }, ...marks), skip),
      h('div.film-bar.bottom', {}, text, next),
    );

    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      film.classList.add('leaving');
      window.setTimeout(() => film.remove(), calm ? 0 : 480);
      resolve();
    };

    const show = (i: number) => {
      if (done) return;
      window.clearTimeout(timer);
      if (i >= INTRO_FILM.length) return finish();
      index = i;
      const scene = INTRO_FILM[i];
      const last = i === INTRO_FILM.length - 1;
      const art = h('div.film-art', { class: scene.drift, style: `--hold:${scene.hold}ms` });
      art.style.backgroundImage = `url("${scene.art}")`;
      art.style.backgroundPosition = scene.focus;
      const old = [...stage.children] as HTMLElement[];
      stage.append(art);
      old.forEach((el) => {
        el.classList.add('gone');
        window.setTimeout(() => el.remove(), 1100);
      });
      text.replaceChildren(...scene.lines.map((l, k) => h('p', { style: `--at:${450 + k * 1500}ms` }, l)));
      marks.forEach((m, k) => {
        m.className = k < i ? 'past' : k === i ? 'now' : '';
        m.style.setProperty('--hold', `${scene.hold}ms`);
      });
      next.classList.toggle('last', last);
      next.firstElementChild!.textContent = last ? lastLabel : 'Tiếp';
      if (scene.sound) sfx.story(scene.sound);
      // Cảnh cuối đứng yên chờ người chơi bấm, để không ai lỡ mất nút vào game.
      if (!last) timer = window.setTimeout(() => show(i + 1), scene.hold);
    };

    const advance = () => {
      sfx.unlock();
      show(index + 1);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return;
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      } else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && !e.repeat) {
        // Đang chọn nút Bỏ qua thì để phím bấm đúng nút đó.
        if (document.activeElement === skip && e.key !== 'ArrowRight') return;
        e.preventDefault();
        advance();
      }
    };

    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      finish();
    });
    next.addEventListener('click', (e) => {
      e.stopPropagation();
      advance();
    });
    // Cảnh cuối chỉ đóng bằng nút, chạm nhầm lên tranh không làm mất phim.
    film.addEventListener('click', () => index < INTRO_FILM.length - 1 && advance());
    document.addEventListener('keydown', onKey, true);
    document.body.append(film);
    next.focus({ preventScroll: true });
    preloadIntroFilm();
    void loaded(INTRO_FILM[0].art, 3500).then(() => {
      if (index < 0) show(0);
    });
  });
}
