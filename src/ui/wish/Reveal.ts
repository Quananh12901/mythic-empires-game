import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { rarityOf, type RarityTier } from '../../config/rarity';
import type { Resources } from '../../core/types';
import { game } from '../../core/GameContext';
import { button, costRow } from '../common';
import { h } from '../dom';
import { HEAVEN_EYE } from './heavenEye';

/** Bốn rương có tranh trong assets/wish. */
export type ChestArt = 'wood' | 'stone' | 'gold' | 'vault';
export type RevealRarity = RarityTier;

export const chestImage = (chest: ChestArt, open = false): string => `assets/wish/${chest}_${open ? 'open' : 'closed'}.webp`;

/** Một thẻ trong màn mở thưởng. */
export interface RevealCard {
  rarity: RevealRarity;
  /** Ảnh của món quà. */
  art: string;
  /** Tranh phủ kín thẻ (tướng, trang bị). Không có thì ảnh là biểu tượng đặt giữa thẻ. */
  full?: boolean;
  title: string;
  sub?: string;
  /** Số sao của trang bị. */
  stars?: number;
  /** Thanh tích luỹ: trước và sau lượt này. */
  bar?: { from: number; to: number; max: number };
  /** Nhãn nhỏ ở góc, ví dụ "Mới". */
  tag?: string;
}

export interface RevealOptions {
  /** Tên màn cho trình đọc màn hình. */
  label: string;
  chest: ChestArt;
  /** Nút quay tiếp. `run` tự mở màn mới. */
  again?: { label: string; cost: Partial<Resources>; ok: boolean; reason?: string; run: () => void };
  /** Chạy khi mọi thẻ đã lật, trước lúc hiện nút (ví dụ màn tướng gia nhập). */
  onShown?: () => Promise<void>;
  /** Chạy khi người chơi đóng hẳn màn này. */
  onClose?: () => void;
}

/** Chờ tranh tối đa bấy nhiêu mili giây rồi vẫn mở rương. */
const ART_WAIT_MS = 1500;
/** Nhịp của màn mở, tính bằng mili giây từ lúc rương rơi xuống. */
const OPEN_AT = 900;
const OPEN_AT_LEGEND = 1750;
/** Thần thoại: rương tắt lịm và màn mất màu (`hush`), một con mắt dựng mở ra, rồi rương mới bật nắp. */
const OPEN_AT_MYTH = { hush: 1750, eye: 2450, open: 3450 } as const;
const DEAL_MS = 620;

function face(c: RevealCard): HTMLElement {
  return h(
    'div.rv-face',
    { class: c.full ? 'full' : undefined },
    h('div.rv-art', {}, h('img', { src: c.art, alt: '', draggable: 'false' })),
    h('span.rv-rar', {}, rarityOf(c.rarity).name),
    c.tag ? h('span.rv-tag', {}, c.tag) : null,
    h(
      'div.rv-text',
      {},
      c.stars ? h('span.rv-stars', { 'aria-label': `${c.stars} sao` }, '★'.repeat(c.stars)) : null,
      h('strong', {}, c.title),
      c.sub ? h('small', {}, c.sub) : null,
      c.bar
        ? h(
            'div.rv-bar',
            { style: `--from:${(Math.min(c.bar.from, c.bar.max) / c.bar.max) * 100}%;--to:${(Math.min(c.bar.to, c.bar.max) / c.bar.max) * 100}%` },
            h('i'),
            h('span', {}, `${Math.min(c.bar.to, c.bar.max)}/${c.bar.max}`),
          )
        : null,
    ),
  );
}

/** Đốm sáng bay lên từ miệng rương. Vị trí tính sẵn để mỗi lần mở đều phủ đều hai bên. */
function sparks(count: number): HTMLElement {
  return h(
    'div.rv-sparks',
    { 'aria-hidden': 'true' },
    ...Array.from({ length: count }, (_, i) => {
      const side = ((i * 61) % 100) / 50 - 1;
      return h('i', { style: `--x:${(side * 46).toFixed(1)}vmin;--y:${-28 - ((i * 37) % 34)}vmin;--d:${(i * 73) % 420}ms;--s:${3 + ((i * 29) % 5)}px` });
    }),
  );
}

/**
 * Màn mở thưởng của Giếng Ước và Bảo Khố: rương rơi xuống, sáng dần theo màu bậc cao nhất, bật nắp, thẻ bay ra úp mặt
 * (viền thẻ hé màu bậc) rồi lật từng lá, lá quý nhất lật sau cùng. Có Huyền thoại thì rương sáng tím trước rồi mới hoá vàng,
 * có Thần thoại thì ánh vàng ấy vụt tắt và một con mắt mở ra trên rương.
 * Chạm một lần để lật hết. Bật Giảm hiệu ứng thì thẻ hiện ra đã lật sẵn.
 */
export function playReveal(list: RevealCard[], opts: RevealOptions): void {
  const calm = fightSettings().reducedFx;
  const cards = list.map((c, i) => ({ c, i })).sort((a, b) => a.c.rarity - b.c.rarity || a.i - b.i).map((x) => x.c);
  const best = cards[cards.length - 1].rarity;
  const legend = best >= 4;
  const myth = best === 5;
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const els = cards.map((c, i) =>
    h(
      'div.rv-card',
      { role: 'listitem', class: `r${c.rarity}`, style: `--i:${i};--rar:${rarityOf(c.rarity).css}` },
      h('div.rv-inner', {}, h('div.rv-back', {}, h('i')), face(c)),
    ),
  );
  const shut = h('img.rv-shut', { src: chestImage(opts.chest), alt: '', draggable: 'false' });
  const open = h('img.rv-open', { src: chestImage(opts.chest, true), alt: '', draggable: 'false' });
  const foot = h('div.rv-foot', {}, h('p.rv-hint', {}, 'Chạm để lật hết'));
  const rays = legend ? h('div.awaken-rays') : null;
  const board = h('div.rv-cards', { class: cards.length === 1 ? 'one' : undefined, role: 'list' }, ...els);
  const el = h(
    'div.reveal',
    {
      class: `best${best}${calm ? ' calm' : ''}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': opts.label,
      tabindex: '-1',
      style: `--rar:${rarityOf(legend ? 3 : best).css}`,
    },
    rays,
    myth ? h('div.rv-veil') : null,
    h('div.rv-chest', {}, h('div.rv-glow'), shut, open),
    myth ? h('div.rv-eye', { 'aria-hidden': 'true', html: HEAVEN_EYE }) : null,
    calm ? null : sparks(myth ? 40 : legend ? 26 : 14),
    board,
    foot,
    h('div.rv-flash'),
  );

  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let state: 'playing' | 'shown' | 'ready' | 'closed' = 'playing';

  /** Luồng sáng toả ra từ chính thẻ Huyền thoại, không phải từ giữa màn hình. */
  const crown = (i: number) => {
    if (rays) {
      rays.style.left = `${board.offsetLeft + els[i].offsetLeft + els[i].offsetWidth / 2}px`;
      rays.style.top = `${board.offsetTop + els[i].offsetTop + els[i].offsetHeight / 2}px`;
    }
    el.classList.add('crown');
  };

  const flip = (i: number, quiet = false) => {
    if (els[i].classList.contains('open')) return;
    els[i].classList.remove('tease');
    els[i].classList.add('open');
    if (quiet) return;
    if (cards[i].rarity >= 4) {
      sfx.fanfare();
      crown(i);
    } else if (cards[i].rarity === 3) sfx.star(3);
    else if (cards[i].rarity === 2) sfx.star(0);
    else sfx.ui();
  };

  const showButtons = () => {
    if (state === 'closed') return;
    state = 'ready';
    const done = button('Xong', { variant: 'gold', cls: 'rv-done', onClick: () => close() });
    const again = opts.again
      ? button(h('span.wish-btn', {}, h('span', {}, opts.again.label), costRow(opts.again.cost, game().resources.all, true)), {
          variant: 'blue',
          disabled: !opts.again.ok,
          title: opts.again.reason,
          onClick: () => {
            close(true);
            opts.again?.run();
          },
        })
      : null;
    foot.replaceChildren(...[again, done].filter((b): b is HTMLButtonElement => !!b));
    done.focus({ preventScroll: true });
  };

  const shown = () => {
    if (state !== 'playing') return;
    state = 'shown';
    timers.forEach((t) => clearTimeout(t));
    foot.replaceChildren();
    if (!opts.onShown) {
      showButtons();
      return;
    }
    // Để người chơi kịp nhìn thẻ Huyền thoại rồi mới tới màn tướng gia nhập.
    window.setTimeout(() => void opts.onShown?.().finally(showButtons), calm ? 200 : 900);
  };

  /** Bỏ qua phần diễn: bật nắp, chia và lật mọi thẻ ngay. */
  const skip = () => {
    if (state !== 'playing') return;
    timers.forEach((t) => clearTimeout(t));
    el.classList.remove('shake', 'surge', 'hush', 'eye');
    el.style.setProperty('--rar', rarityOf(best).css);
    el.classList.add('burst', 'dealt', 'fast');
    if (legend) sfx.fanfare();
    else if (best === 3) sfx.star(3);
    else sfx.ui();
    els.forEach((_, i) => flip(i, true));
    if (legend) crown(cards.length - 1);
    shown();
  };

  const close = (replaced = false) => {
    if (state === 'closed') return;
    state = 'closed';
    timers.forEach((t) => clearTimeout(t));
    document.removeEventListener('keydown', onKey, true);
    el.classList.add('closing');
    window.setTimeout(() => el.remove(), calm ? 0 : 220);
    if (replaced) return;
    opts.onClose?.();
    // Bảng bên dưới có thể đã vẽ lại nên nút cũ không còn: đưa tiêu điểm về thân bảng đó.
    const back = before?.isConnected ? before : [...document.querySelectorAll<HTMLElement>('.modal-body')].pop();
    back?.focus({ preventScroll: true });
  };

  // Bắt phím trước các bảng bên dưới. Lúc màn tướng gia nhập đang phủ lên trên thì nhường phím cho màn đó.
  const onKey = (e: KeyboardEvent) => {
    if (state === 'shown') return;
    const go = e.key === 'Escape' || e.key === 'Enter' || e.key === ' ';
    if (e.key === 'Tab') {
      const stops = [...foot.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const now = stops.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      if (stops.length) stops[(now + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    } else if (go && state === 'playing') {
      e.preventDefault();
      if (!e.repeat) skip();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (go && !foot.contains(document.activeElement)) {
      e.preventDefault();
      if (!e.repeat) close();
    }
    // Phím tắt của làng và Esc của bảng Giếng Ước không được chạy khi màn này đang mở.
    e.stopImmediatePropagation();
  };

  document.addEventListener('keydown', onKey, true);
  el.addEventListener('click', () => skip());
  document.body.append(el);
  el.focus({ preventScroll: true });

  if (calm) {
    skip();
    return;
  }

  const images = [...el.querySelectorAll('img')];
  void Promise.race([Promise.all(images.map((im) => im.decode().catch(() => undefined))), new Promise((r) => setTimeout(r, ART_WAIT_MS))]).then(() => {
    if (state !== 'playing') return;
    const openAt = myth ? OPEN_AT_MYTH.open : legend ? OPEN_AT_LEGEND : OPEN_AT;
    el.classList.add('drop');
    sfx.charge(Math.min(openAt, OPEN_AT_LEGEND));
    at(360, () => el.classList.add('shake'));
    // Huyền thoại: ánh tím bỗng hoá vàng, rương rung mạnh hơn.
    if (legend) {
      at(1050, () => {
        el.style.setProperty('--rar', rarityOf(4).css);
        el.classList.add('surge');
        sfx.star(4);
      });
    }
    if (myth) {
      at(OPEN_AT_MYTH.hush, () => {
        el.classList.remove('shake', 'surge');
        el.classList.add('hush');
        sfx.heaven('shut');
      });
      at(OPEN_AT_MYTH.eye, () => {
        el.style.setProperty('--rar', rarityOf(5).css);
        el.classList.add('eye');
        sfx.heaven('open');
      });
    }
    at(openAt, () => {
      el.classList.remove('shake', 'surge', 'hush');
      el.classList.add('burst');
      if (myth) sfx.heaven('thunder');
      else sfx.boom();
    });
    at(openAt + 260, () => {
      el.classList.add('dealt');
      sfx.whoosh();
    });
    let t = openAt + 260 + DEAL_MS + cards.length * 45;
    cards.forEach((c, i) => {
      // Thẻ quý dừng lại một nhịp, rung nhẹ rồi mới lật.
      if (c.rarity >= 3) {
        const hold = c.rarity >= 4 ? 850 : 420;
        at(t, () => els[i].classList.add('tease'));
        t += hold;
      }
      at(t, () => flip(i));
      t += c.rarity >= 3 ? 520 : cards.length > 1 ? 150 : 300;
    });
    at(t + (legend ? 700 : 350), shown);
  });
}
