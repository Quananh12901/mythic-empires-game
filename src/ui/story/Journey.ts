import { sfx } from '../../audio/Sfx';
import { AGES, ageEmblem, ageLevel, type AgeDef } from '../../config/ages';
import type { JourneyGoal } from '../../config/journey';
import { claimJourney, journeyViews, type GoalView } from '../../systems/journey';
import { formatNumber } from '../../utils/format';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { goToGuideTarget } from '../panels/GuidePanel';
import { openLearning } from '../panels/LearningPanel';
import { toast } from '../Toast';

/** Hành trình: danh sách mục tiêu theo kỷ nguyên. Mở từ nút danh sách cạnh ô nhắc việc, hoặc từ bảng Kỷ nguyên. */

const prize = (goal: JourneyGoal): HTMLElement => {
  const row = rewardRow(goal.reward.resources);
  if (goal.reward.heroXp) row.append(h('span.cost.age-xp', { title: 'XP cho tướng trong đội hình' }, `+${formatNumber(goal.reward.heroXp)} XP tướng`));
  return row;
};

/** Mở nơi làm mục tiêu này. */
export function goToGoal(goal: JourneyGoal): void {
  // Việc học thì vào thẳng Ôn tập, là nơi trả lời câu hỏi lấy thưởng.
  if (goal.target === 'learning') openLearning('review');
  else goToGuideTarget(goal.target);
}

/** Nhận quà của một mục tiêu, hoặc mọi mục tiêu đã xong, kèm tiếng và thông báo. */
export function collectJourney(only?: JourneyGoal): boolean {
  const haul = claimJourney(only);
  if (!haul.count) return false;
  sfx.coin();
  const xp = haul.heroXp ? `, ${formatNumber(haul.heroXp)} XP tướng` : '';
  toast(`${haul.count > 1 ? `Đã nhận quà của ${haul.count} mục tiêu` : 'Đã nhận quà'}: ${formatNumber(haul.resources.gold ?? 0)} vàng${xp}`, 'success');
  return true;
}

/** Việc đã làm xong, kể cả khi quà còn chờ nhận. */
const finished = (v: GoalView): boolean => v.state === 'claimed' || v.state === 'ready';

export function openJourney(): void {
  openModal({
    title: 'Hành trình',
    subtitle: 'Mỗi việc làm xong có một phần quà. Làm việc nào trước cũng được.',
    className: 'modal-journey',
    content: (m) => {
      const root = h('div.journey');
      const row = (v: GoalView, next: boolean) => {
        const { goal, state } = v;
        return h(
          'li.jr-goal',
          { class: [state, next ? 'next' : ''].filter(Boolean).join(' ') },
          h('span.jr-mark', state === 'claimed' ? { role: 'img', 'aria-label': 'Đã xong' } : { 'aria-hidden': 'true' }, icon(state === 'claimed' ? 'check' : state === 'ready' ? 'gift' : state === 'later' ? 'lock' : 'flag')),
          h(
            'div.jr-text',
            {},
            h('strong', {}, goal.title),
            state === 'open' || state === 'ready' ? h('p', {}, goal.text) : null,
            state !== 'claimed' && goal.need > 1
              ? h('div.jr-bar', { role: 'progressbar', 'aria-valuenow': String(v.now), 'aria-valuemin': '0', 'aria-valuemax': String(goal.need) }, h('i', { style: `width:${(v.now / goal.need) * 100}%` }), h('span', {}, `${formatNumber(v.now)}/${formatNumber(goal.need)}`))
              : null,
          ),
          state === 'claimed' ? null : prize(goal),
          state === 'ready'
            ? button('Nhận', {
                variant: 'gold',
                onClick: () => {
                  if (collectJourney(goal)) render();
                },
              })
            : state === 'open'
              ? button(goal.button, {
                  variant: next ? 'blue' : 'ghost',
                  onClick: () => {
                    m.close();
                    goToGoal(goal);
                  },
                })
              : null,
        );
      };

      const chapterBox = (age: AgeDef, views: GoalView[], next: GoalView | undefined) => {
        const claimed = views.filter((v) => v.state === 'claimed').length;
        const done = views.filter(finished).length;
        const later = views[0].state === 'later';
        const count =
          done < views.length ? `Xong ${done} trên ${views.length} việc` : claimed < done ? `Đã xong cả chương, còn ${done - claimed} phần quà` : 'Đã xong cả chương';
        return h(
          'details.jr-chapter',
          { style: `--age:${age.color}`, class: later ? 'later' : undefined, open: !later && claimed < views.length },
          h(
            'summary',
            {},
            h('img', { src: ageEmblem(age.no), alt: '', draggable: 'false' }),
            h('div.jr-head', {}, h('strong', {}, age.name), h('small', {}, later ? `Mở khi Nhà chính lên cấp ${ageLevel(age.no)}` : count)),
            h('div.jr-total', { 'aria-hidden': 'true' }, h('i', { style: `width:${(done / views.length) * 100}%` })),
            icon('chevronDown', 'jr-fold'),
          ),
          h('ul.jr-list', {}, ...views.map((v) => row(v, v === next))),
        );
      };

      const render = () => {
        const views = journeyViews();
        const ready = views.filter((v) => v.state === 'ready').length;
        const next = views.find((v) => v.state === 'open');
        const top = m.body.scrollTop;
        const boxes: HTMLElement[] = AGES.map((age) => chapterBox(age, views.filter((v) => v.goal.chapter === age.no), next));
        if (ready > 1) {
          const all = button('Nhận tất cả', {
            variant: 'gold',
            onClick: () => {
              if (collectJourney()) render();
            },
          });
          boxes.unshift(h('div.jr-all', {}, h('span', {}, `${ready} việc đã xong, quà đang chờ bạn.`), all));
        }
        root.replaceChildren(...boxes);
        m.body.scrollTop = top;
      };
      queueMicrotask(render);
      return root;
    },
  });
}

/** Tên kỷ nguyên và số việc đã xong của chương chứa mục tiêu, cho ô nhắc việc trên HUD. */
export function chapterLabel(view: GoalView, views: readonly GoalView[]): string {
  const own = views.filter((v) => v.goal.chapter === view.goal.chapter);
  return `${AGES[view.goal.chapter - 1].name} · ${own.filter(finished).length}/${own.length}`;
}
