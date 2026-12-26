import { sfx } from '../../audio/Sfx';
import { CIVS } from '../../config/civilizations';
import { heroFullArt } from '../../config/heroArt';
import { HEROES, rarityOfHero, type HeroId } from '../../config/heroes';
import { button } from '../common';
import { h } from '../dom';

/** Chờ tranh lớn tối đa bấy nhiêu mili giây rồi vẫn mở màn, để mạng chậm không chặn người chơi. */
const ART_WAIT_MS = 2500;

/**
 * Màn ra mắt tướng mới: tranh toàn thân hiện ra giữa luồng sáng, chạm hoặc bấm phím để tiếp tục.
 * Dùng khi chọn phe lần đầu và khi mở khoá tướng ở Giếng Ước. Lời hứa xong khi người chơi đóng màn.
 */
export async function showHeroJoin(id: HeroId, opts: { kicker?: string; done?: string } = {}): Promise<void> {
  const def = HEROES[id];
  const civ = CIVS[def.civ];
  const src = heroFullArt(id);
  const img = h('img', { alt: def.name, draggable: 'false', src });
  await Promise.race([img.decode().catch(() => undefined), new Promise((r) => setTimeout(r, ART_WAIT_MS))]);

  return new Promise((resolve) => {
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      el.classList.add('closing');
      setTimeout(() => el.remove(), 260);
      resolve();
    };
    // Bắt phím trước các bảng bên dưới: Esc ở đây chỉ đóng màn này, không đóng luôn bảng Giếng Ước.
    const onKey = (e: KeyboardEvent) => {
      if (!['Escape', 'Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    const next = button(opts.done ?? 'Tiếp tục', { variant: 'gold', cls: 'joiner-next' });
    const el = h(
      'div.joiner',
      { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${def.name} gia nhập`, style: `--civ:${civ.color}`, onclick: close },
      h('div.joiner-back', { style: `background-image:url(${src})` }),
      h('div.awaken-rays'),
      h(
        'div.joiner-card',
        {},
        h('div.joiner-art', {}, img),
        h(
          'div.joiner-text',
          {},
          h('p.joiner-kicker', {}, opts.kicker ?? 'Tướng mới gia nhập'),
          h('h2', {}, def.name),
          h('p.joiner-title', {}, def.title),
          h(
            'p.joiner-civ',
            {},
            civ.name,
            def.rank ? h('span.joiner-rar', { style: `--rar:${rarityOfHero(id, 1).css}` }, rarityOfHero(id, 1).name) : null,
            def.role ? h('span', {}, def.role) : null,
          ),
          h('p.joiner-lore', {}, def.lore),
          next,
        ),
      ),
    );
    document.addEventListener('keydown', onKey, true);
    document.body.append(el);
    sfx.fanfare();
    next.focus({ preventScroll: true });
  });
}
