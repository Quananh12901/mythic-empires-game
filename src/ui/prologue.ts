import { HEROES, heroTierOf } from '../config/heroes';
import { PROLOGUE, shouldOfferPrologue } from '../config/prologue';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { button } from './common';
import { h } from './dom';
import { openModal } from './Modal';

/** Vào trận mở đầu bằng tướng dẫn đầu của người chơi. */
export function startPrologue(): void {
  bus.emit('ui:enterArena', { prologue: true });
}

/** Mời người mới đánh trận mở đầu. Đóng hộp thoại cũng tính là đã xem, không hỏi lại. */
export function offerPrologue(): void {
  const ctx = game();
  if (!shouldOfferPrologue(ctx.data)) return;
  const hero = HEROES[ctx.heroes.activeTeam()[0] ?? ctx.heroes.leader()];
  openModal({
    title: 'Trận mở đầu',
    className: 'modal-prologue',
    onClose: () => {
      ctx.data.prologueSeen = true;
      ctx.saves.schedule();
    },
    content: (m) =>
      h(
        'div.prologue',
        {},
        h('img', { src: hero.portrait(heroTierOf(PROLOGUE.heroLevel, hero)), alt: hero.name, draggable: 'false' }),
        h('p', {}, h('strong', {}, hero.name), ` là tướng đầu tiên của bạn. Hãy cầm ${hero.name} cấp ${PROLOGUE.heroLevel} đấu một trận boss ngắn, rồi bắt đầu từ cấp 1.`),
        h(
          'div.actions',
          {},
          button('Để sau', { variant: 'ghost', onClick: () => m.close() }),
          button('Vào trận', {
            variant: 'gold',
            onClick: () => {
              m.close();
              startPrologue();
            },
          }),
        ),
      ),
  });
}
