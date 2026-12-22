import { heroPortrait } from '../config/heroArt';
import { HEROES } from '../config/heroes';
import { PROLOGUE, shouldOfferPrologue } from '../config/prologue';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { h, icon } from './dom';

/** Vào trận mở đầu bằng tướng dẫn đầu của người chơi. */
export function startPrologue(): void {
  bus.emit('ui:enterArena', { prologue: true });
}

/** Đề xuất trận đầu ngay trên bản đồ. Người chơi có thể xây hoặc học trước. */
export function offerPrologue(): void {
  const ctx = game();
  if (!shouldOfferPrologue(ctx.data)) return;
  const hero = HEROES[ctx.heroes.leader()];
  const dismiss = () => {
    invite.remove();
    ctx.data.prologueSeen = true;
    ctx.saves.schedule();
  };
  const invite = h('aside.first-battle.frame', {},
    h('button.first-play', {
      type: 'button', title: 'Đánh thử một trận với tướng cấp 100. Cấp tướng trong làng không thay đổi.',
      onclick: () => { dismiss(); startPrologue(); },
    },
      h('img', { src: heroPortrait(hero.id), alt: '' }),
      h('span', {}, h('strong', {}, 'Trận mở đầu'), h('small', {}, `Thử ${hero.name} cấp ${PROLOGUE.heroLevel}`)),
    ),
    h('button.first-skip', { type: 'button', 'aria-label': 'Để sau', title: 'Để sau', onclick: dismiss }, icon('close')),
  );
  document.getElementById('hud')?.append(invite);
}
