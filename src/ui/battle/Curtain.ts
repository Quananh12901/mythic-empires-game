import { fightSettings } from '../../battle/fightSettings';
import { pickTip, type TipMode } from '../../config/tips';
import { bus } from '../../core/EventBus';
import { h } from '../dom';

/**
 * Màn chờ vào trận: phủ kín từ lúc rời làng tới khi sân đấu tải xong, có tên trận, thanh tải thật và một mẹo.
 * Sân đấu báo tiến độ qua `battle:loading` và báo xong qua `battle:loaded`.
 */
export interface CurtainInfo {
  /** Tên chế độ, ví dụ "Vượt ải". */
  mode: string;
  /** Tên trận, ví dụ "Ải 5 · Cổ Thụ Ma Thần". */
  title: string;
  /** Tranh nền của sân sắp vào. */
  art: string;
  tips: TipMode;
}

/** Thời gian màn chờ kéo vào (ms), khớp `curtain-in` trong campaign.css. Sân đấu dựng sau mốc này. */
export const CURTAIN_IN_MS = 220;
/** Hiện ít nhất chừng này (ms) để không chớp tắt khi tranh đã có sẵn. */
const MIN_MS = 900;
/** Lỡ sân đấu không báo xong thì vẫn mở màn sau mốc này. */
const GIVE_UP_MS = 20_000;

let lastTip = '';
let open: { el: HTMLElement; done: () => void } | null = null;

export function showCurtain(info: CurtainInfo): void {
  open?.el.remove();
  lastTip = pickTip(info.tips, lastTip);
  const fill = h('i');
  const el = h(
    'div.curtain',
    { role: 'status', class: fightSettings().reducedFx ? 'calm' : undefined },
    h('div.curtain-art', { style: `background-image:url(${info.art})` }),
    h(
      'div.curtain-body',
      {},
      h('span.curtain-mode', {}, info.mode),
      h('h2', {}, info.title),
      h('div.curtain-bar', { role: 'progressbar', 'aria-label': 'Đang tải trận' }, fill),
      h('p.curtain-tip', {}, lastTip),
    ),
  );
  document.body.append(el);
  const since = performance.now();
  let closing = false;
  const offs = [
    bus.on('battle:loading', ({ value }) => {
      fill.style.transform = `scaleX(${Math.max(0.04, Math.min(1, value))})`;
    }),
    bus.on('battle:loaded', () => done()),
    bus.on('ui:leaveArena', () => done()),
  ];
  const timer = window.setTimeout(() => done(), GIVE_UP_MS);
  const done = () => {
    if (closing) return;
    closing = true;
    window.clearTimeout(timer);
    offs.forEach((off) => off());
    fill.style.transform = 'scaleX(1)';
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => {
        el.remove();
        if (open?.el === el) open = null;
      }, 420);
    }, Math.max(0, MIN_MS - (performance.now() - since)));
  };
  open = { el, done };
}

/** Lớp tối lướt qua khi về làng, để cảnh không nhảy đột ngột. */
export function blinkHome(): void {
  if (fightSettings().reducedFx) return;
  const el = h('div.curtain-blink', { 'aria-hidden': 'true' });
  document.body.append(el);
  window.setTimeout(() => el.remove(), 520);
}
