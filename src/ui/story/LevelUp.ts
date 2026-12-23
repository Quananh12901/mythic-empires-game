import { sfx } from '../../audio/Sfx';
import { AGES, ageLevel } from '../../config/ages';
import { fightSettings } from '../../battle/fightSettings';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import { currentAge } from '../../systems/ages';
import { rewardRow } from '../common';
import { h } from '../dom';

/** Lên cấp mở ra điều gì: đủ cấp cho Nhà chính sang kỷ nguyên sau thì nhắc ngay. */
function opened(from: number, level: number): string | null {
  const next = AGES[currentAge().no];
  if (!next) return null;
  const need = game().buildings.requirementStatus('townhall', ageLevel(next.no)).find((r) => r.req.kind === 'playerLevel')?.target ?? 0;
  if (need > from && need <= level) return `Đủ cấp người chơi để sang ${next.name}`;
  return null;
}

/** Băng lên cấp: hiện phía trên mọi bảng, không chặn thao tác, tự tắt. Đang đánh thì đợi về làng. */
export function setupLevelUp(): void {
  let queued: { from: number; level: number; reward: Partial<Resources> } | null = null;
  let current: HTMLElement | null = null;
  let timer = 0;

  const flush = () => {
    if (!queued) return;
    if (document.body.classList.contains('in-arena')) {
      window.setTimeout(flush, 900);
      return;
    }
    const { from, level, reward } = queued;
    queued = null;
    const note = opened(from, level);
    current?.remove();
    window.clearTimeout(timer);
    const el = h(
      'div.level-pop',
      { role: 'status', class: fightSettings().reducedFx ? 'calm' : undefined },
      h('span.lp-medal', { 'aria-hidden': 'true' }, h('i'), h('b', {}, String(level))),
      h('div.lp-body', {}, h('strong', {}, `Lên cấp ${level}`), note ? h('span', {}, note) : null, rewardRow(reward)),
    );
    current = el;
    document.body.append(el);
    sfx.levelUp();
    timer = window.setTimeout(() => {
      el.classList.add('leaving');
      window.setTimeout(() => el.remove(), 350);
    }, note ? 5200 : 3800);
  };

  bus.on('player:levelUp', ({ from, level, reward }) => {
    // Lên nhiều cấp liền nhau thì gộp thành một băng, quà cộng dồn.
    const idle = !queued;
    const sum: Partial<Resources> = { ...queued?.reward };
    for (const [k, v] of Object.entries(reward) as [keyof Resources, number][]) sum[k] = (sum[k] ?? 0) + v;
    queued = { from: queued ? queued.from : from, level, reward: sum };
    // Trễ một nhịp để tiếng "đúng" của câu trả lời vang trước.
    if (idle) window.setTimeout(flush, 420);
  });
}
