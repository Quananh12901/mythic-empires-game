import { sfx } from '../../../audio/Sfx';
import { fightSettings } from '../../../battle/fightSettings';
import { HEROES } from '../../../config/heroes';
import { game } from '../../../core/GameContext';
import type { Resources } from '../../../core/types';
import { rewardRow } from '../../common';
import { h, icon } from '../../dom';

/** Tướng dẫn đầu và lãnh chúa đang đi tới đâu trong cấp hiện tại. */
export function progressNow() {
  const { heroes, player } = game();
  const hero = heroes.leader();
  const check = heroes.check(hero);
  return { hero, heroLevel: heroes.level(hero), heroPart: check.maxed ? 1 : (heroes.get(hero)?.xp ?? 0) / check.xpNeed, maxed: check.maxed, level: player.level, part: player.progress };
}
export type Progress = ReturnType<typeof progressNow>;

/** Hai thanh XP: tướng dẫn đầu và lãnh chúa, chạy từ mức `before` tới mức hiện tại. */
export function progressBars(before: Progress, gain: { heroXp?: number; xp?: number }): HTMLElement[] {
  const now = progressNow();
  const def = HEROES[now.hero];
  const bars: HTMLElement[] = [];
  if (gain.heroXp && !now.maxed) {
    bars.push(
      xpBar({
        art: def.portrait(game().heroes.tier(now.hero)),
        name: `${def.name} cấp ${now.heroLevel}`,
        from: before.heroPart,
        to: now.heroPart,
        gain: `+${gain.heroXp} XP`,
        ready: now.heroPart >= 1 ? 'Đủ XP lên cấp' : undefined,
      }),
    );
  }
  if (gain.xp) {
    const up = now.level > before.level;
    bars.push(xpBar({ art: 'assets/icons/avatar.png', name: `Lãnh chúa cấp ${before.level}`, from: before.part, to: up ? 1 : now.part, gain: `+${gain.xp} XP`, ready: up ? `Lên cấp ${now.level}` : undefined }));
  }
  return bars;
}

/** Thanh XP chạy từ mức trước tới mức sau khi trả lời đúng. `from`, `to` tính theo phần của cấp hiện tại, 0 đến 1. */
function xpBar(o: { art: string; name: string; from: number; to: number; gain: string; ready?: string }): HTMLElement {
  const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 1000) / 10}%`;
  return h(
    'div.qz-bar',
    { class: o.ready ? 'ready' : undefined, style: `--from:${pct(o.from)};--to:${pct(o.to)}` },
    h('img', { src: o.art, alt: '', draggable: 'false' }),
    h('div', {}, h('span', {}, h('b', {}, o.name), o.ready ?? o.gain), h('i', {}, h('u'))),
  );
}

export interface AnswerSheetInfo {
  correct: boolean;
  title: string;
  /** Đáp án đúng, nêu ra khi trả lời sai. */
  right?: string;
  /** Lời giải thích. */
  why?: string | HTMLElement;
  /** Dòng nhắc nhỏ ở cuối. */
  note?: string;
  /** Đường dẫn về bài học của câu sai, xem `lessonLink`. */
  link?: HTMLElement | null;
  /** Phần thưởng và thanh XP. */
  gain?: (Node | null)[];
  next: HTMLButtonElement;
}

/**
 * Bảng kết quả một câu: bám đáy khung cuộn, nên đáp án đúng, lời giải và nút đi tiếp luôn thấy được mà không phải cuộn.
 */
export function answerSheet(o: AnswerSheetInfo): HTMLElement {
  return h(
    'section.qz-sheet',
    { class: o.correct ? 'good' : 'bad', role: 'status' },
    h('span.qz-mark', { 'aria-hidden': 'true' }, icon(o.correct ? 'check' : 'close')),
    h(
      'div.qz-words',
      {},
      h('strong', {}, o.title),
      o.right ? h('p.qz-right', {}, 'Đáp án: ', h('b', {}, o.right)) : null,
      typeof o.why === 'string' ? (o.why ? h('p.qz-why', {}, o.why) : null) : o.why,
      o.note ? h('small', {}, o.note) : null,
      o.link,
    ),
    o.gain ? h('div.qz-gain', {}, ...o.gain) : null,
    o.next,
  );
}

/** Cuộn vừa đủ để đáp án đúng không nằm khuất sau bảng kết quả bám đáy. */
export function revealAnswer(answer: HTMLElement | undefined, sheet: HTMLElement): void {
  const body = sheet.closest<HTMLElement>('.modal-body');
  if (!answer || !body) return;
  if (sheet.parentElement && getComputedStyle(sheet.parentElement).position === 'static') {
    // Màn hẹp để lời giải dài cuộn cùng đề. Đưa cả phần cuối và nút tiếp theo vào tầm nhìn.
    body.scrollTop = body.scrollHeight;
    return;
  }
  // Bảng đang trượt lên nên tính mép trên từ chiều cao, không đo vị trí lúc này.
  const top = body.getBoundingClientRect().bottom - sheet.offsetHeight;
  const covered = answer.getBoundingClientRect().bottom + 10 - top;
  if (covered > 0) body.scrollBy({ top: covered, behavior: fightSettings().reducedFx ? 'auto' : 'smooth' });
}

export interface ScoreBoardInfo {
  /** 0 đến 3. Số sao cũng chọn loại rương. */
  stars: number;
  title: string | Node;
  sub?: string;
  resources?: Partial<Resources>;
  /** Thanh XP, xem `progressBars`. */
  bars?: HTMLElement[];
  actions: (Node | null)[];
  note?: Node | null;
}

/** Bảng tổng kết một lượt làm bài: rương, sao, phần thưởng, thanh XP và các nút đi tiếp. */
export function scoreBoard(o: ScoreBoardInfo): HTMLElement {
  const tier = ['wood', 'wood', 'stone', 'gold'][o.stars];
  const el = h(
    'section.qz-end',
    {},
    h('div.qz-chest', {}, h('img', { src: `assets/wish/${tier}_${o.resources ? 'open' : 'closed'}.webp`, alt: '', draggable: 'false' })),
    h('div.qz-stars', { role: 'img', 'aria-label': `${o.stars} trên 3 sao` }, ...[0, 1, 2].map((i) => h('span.star', { class: i < o.stars ? 'on' : undefined, style: `--i:${i}` }))),
    h('h3', {}, o.title),
    o.sub ? h('p', {}, o.sub) : null,
    o.resources ? rewardRow(o.resources) : null,
    o.bars?.length ? h('div.qz-bars', {}, ...o.bars) : null,
    h('div.actions', {}, ...o.actions),
    o.note,
  );
  for (let i = 0; i < o.stars; i++) setTimeout(() => el.isConnected && sfx.star(i), 350 + i * 240);
  if (o.stars === 3) setTimeout(() => el.isConnected && sfx.done(), 1150);
  return el;
}

/** Tài nguyên bay từ đáp án đúng xuống dòng phần thưởng, ô nào nhận xong thì nảy lên. */
export function flyRewards(from: HTMLElement, sheet: HTMLElement): void {
  const chips = [...sheet.querySelectorAll<HTMLElement>('.cost')];
  if (!chips.length || fightSettings().reducedFx || typeof from.animate !== 'function') return;
  const a = from.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const layer = h('div.qz-fly', { 'aria-hidden': 'true' });
  sheet.classList.add('flying');
  chips.forEach((chip, c) => {
    const pic = chip.querySelector('img');
    if (!pic) return;
    const b = pic.getBoundingClientRect();
    for (let i = 0; i < 3; i++) {
      const el = h('img', { src: pic.src, alt: '' });
      layer.append(el);
      const spread = (c - (chips.length - 1) / 2) * 46 + (i - 1) * 20;
      const lift = -34 - ((c * 17 + i * 23) % 40);
      const move = el.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(0.3)`, opacity: 0 },
          { transform: `translate(${x0 + spread}px, ${y0 + lift}px) scale(1.25)`, opacity: 1, offset: 0.34 },
          { transform: `translate(${b.left + b.width / 2}px, ${b.top + b.height / 2}px) scale(0.8)`, opacity: 1 },
        ],
        { duration: 640, delay: c * 60 + i * 45, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'both' },
      );
      move.onfinish = () => {
        el.remove();
        chip.classList.add('in');
      };
    }
  });
  document.body.append(layer);
  // Trang bị ẩn giữa chừng thì hoạt ảnh dừng: vẫn hiện đủ phần thưởng và dọn lớp bay.
  window.setTimeout(() => {
    layer.remove();
    sheet.classList.remove('flying');
  }, 1300);
}
