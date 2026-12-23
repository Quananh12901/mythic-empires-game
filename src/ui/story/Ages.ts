import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import { AGES, ageEmblem, ageLevel, type AgeDef } from '../../config/ages';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { ageState, claimAge, currentAge } from '../../systems/ages';
import { formatNumber } from '../../utils/format';
import { buildingThumb, button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { requirementList } from '../evolutionUi';
import { anyModalOpen, openModal } from '../Modal';
import { toast } from '../Toast';
import { openJourney } from './Journey';

/** Kỷ Nguyên: màn chuyển thời đại khi Nhà chính tiến hóa, và bảng dòng thời gian mở từ huy hiệu cạnh hồ sơ. */

const rewards = (age: AgeDef) => {
  const row = rewardRow(age.reward.resources);
  row.append(h('span.cost.age-xp', { title: 'XP cho tướng trong đội hình' }, `+${formatNumber(age.reward.heroXp)} XP tướng`));
  return row;
};

function claim(age: AgeDef): boolean {
  if (!claimAge(age.no)) return false;
  sfx.coin();
  toast(`Đã nhận quà ${age.name}`, 'success');
  return true;
}

/** Màn phủ kín màn hình. Đóng bằng Esc hay nút X thì quà vẫn còn trong bảng dòng thời gian. */
export function showAgeMoment(no: number): void {
  const age = AGES[no - 1];
  if (!age) return;
  const calm = fightSettings().reducedFx;
  const from = ageLevel(no) - 1;
  sfx.fanfare();
  const modal = openModal({
    title: age.name,
    className: `modal-age${calm ? ' calm' : ''}`,
    content: (m) =>
      h(
        'div.age-moment',
        { style: `--age:${age.color}` },
        h('div.age-crest', { 'aria-hidden': 'true' }, h('i.age-rays'), h('img', { src: ageEmblem(no), alt: '', draggable: 'false' })),
        h('p.age-lead', {}, 'Vương quốc sang thời đại mới'),
        h('h2', {}, age.name),
        h('p.age-text', {}, age.text),
        from > 0
          ? h(
              'div.age-change',
              {},
              h('img', { src: buildingThumb('townhall', from), alt: 'Nhà chính trước đó', draggable: 'false' }),
              h('span', { 'aria-hidden': 'true' }, icon('chevronDown')),
              h('img.now', { src: buildingThumb('townhall', ageLevel(no)), alt: 'Nhà chính mới', draggable: 'false' }),
            )
          : null,
        h(
          'ul.age-news',
          {},
          h('li', {}, icon('check'), `Trong làng có ${lowerFirst(age.sight)}`),
          no > 1 ? h('li', {}, icon('check'), `Công trình khác được tiến hóa lên Bậc ${no}`) : null,
        ),
        rewards(age),
        button('Nhận quà', {
          variant: 'gold',
          onClick: () => {
            claim(age);
            m.close();
          },
        }),
      ),
  });
  modal.panel.querySelector<HTMLButtonElement>('.age-moment .btn')?.focus({ preventScroll: true });
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Nhà chính tiến hóa thì đợi cột sáng trong làng xong rồi mở màn chuyển thời đại. Đang đánh hay đang mở bảng thì chờ. */
export function setupAgeMoments(): void {
  let pending = 0;
  const flush = () => {
    if (!pending) return;
    if (document.body.classList.contains('in-arena') || anyModalOpen()) {
      window.setTimeout(flush, 900);
      return;
    }
    const no = pending;
    pending = 0;
    if (ageState(no) === 'ready') showAgeMoment(no);
  };
  bus.on('building:evolved', ({ building, toTier }) => {
    if (building.type !== 'townhall') return;
    const waiting = pending > 0;
    pending = toTier;
    if (!waiting) window.setTimeout(flush, 2100);
  });
}

/** Bảng dòng thời gian: năm kỷ nguyên, quà của từng kỷ và việc cần làm để sang kỷ sau. */
export function openAges(): void {
  openModal({
    title: 'Kỷ nguyên',
    subtitle: 'Nhà chính tiến hóa thì cả vương quốc sang thời đại mới.',
    className: 'modal-ages',
    content: (m) => {
      const list = h('ol.age-line');
      const render = () => {
        const ctx = game();
        const now = currentAge().no;
        const level = ctx.buildings.townhallLevel();
        list.replaceChildren(
          ...AGES.map((age) => {
            const state = ageState(age.no);
            const reached = age.no <= now;
            const next = age.no === now + 1;
            const need = ageLevel(age.no);
            return h(
              'li.age-card',
              { class: [state, age.no === now ? 'now' : '', next ? 'next' : ''].filter(Boolean).join(' '), style: `--age:${age.color}` },
              h('img.age-pic', { src: ageEmblem(age.no), alt: '', draggable: 'false' }),
              h(
                'div.age-info',
                {},
                h('strong', {}, age.name),
                h('small', {}, age.no === now ? `Đang ở đây · Nhà chính cấp ${level}` : reached ? 'Đã đi qua' : `Từ Nhà chính cấp ${need}`),
                h('p', {}, reached ? age.text : `Trong làng sẽ có ${lowerFirst(age.sight)}.`),
              ),
              next
                ? h(
                    'div.age-need',
                    {},
                    h('span', {}, 'Để sang kỷ này'),
                    requirementList([
                      { label: 'Cấp Nhà chính', current: level, target: need - 1, met: level >= need - 1 },
                      ...ctx.buildings.requirementStatus('townhall', need),
                    ]),
                  )
                : null,
              h(
                'div.age-prize',
                {},
                rewards(age),
                state === 'claimed'
                  ? h('span.age-done', {}, icon('check'), 'Đã nhận')
                  : state === 'ready'
                    ? button('Nhận quà', {
                        variant: 'gold',
                        cls: 'btn-small',
                        onClick: () => {
                          if (claim(age)) render();
                        },
                      })
                    : null,
              ),
            );
          }),
        );
      };
      render();
      const th = game().buildings.list().find((b) => b.type === 'townhall');
      return h(
        'div.ages',
        {},
        list,
        th
          ? h(
              'div.actions',
              {},
              button('Xem hành trình', {
                variant: 'ghost',
                onClick: () => {
                  m.close();
                  openJourney();
                },
              }),
              button('Tới Nhà chính', {
                variant: 'blue',
                onClick: () => {
                  m.close();
                  bus.emit('ui:focusBuilding', { id: th.id });
                },
              }),
            )
          : null,
      );
    },
  });
}
