/** Trang Trí Chiến trong Viễn chinh: chọn boss, xem đặc tính và thưởng, chọn môn và phạm vi câu hỏi. */
import { sfx } from '../../audio/Sfx';
import { COURTS } from '../../config/courts';
import { FOREST_UNITS } from '../../config/forest';
import { HEROES } from '../../config/heroes';
import { SUBJECT_IDS, SUBJECTS } from '../../config/learning/subjects';
import { WITS_STAGES, WITS_TRAITS, witsStage } from '../../config/wits';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { LEARNED_TOPIC } from '../../systems/learning/QuestionBankProvider';
import { witsBest, witsOpen, witsTopic } from '../../systems/wits';
import { h } from '../dom';
import { foe, modeStage, pickRow, stageNote, unitPic } from './ModeStage';

/** Trận đang xem, nhớ giữa các lần mở bảng. null: trận kế tiếp chưa thắng. */
let picked: number | null = null;
/** Phạm vi câu hỏi người chơi tự chọn. undefined: chưa chọn, null: cả môn. */
let scope: string | null | undefined;

export function witsView(): HTMLElement {
  const root = h('div.ms-page');

  const render = (): void => {
    const { learning, heroes } = game();
    const best = witsBest();
    const next = Math.min(WITS_STAGES.length, best + 1);
    const no = picked ?? next;
    const st = witsStage(no);
    const boss = FOREST_UNITS[st.boss];
    const trait = WITS_TRAITS[st.trait];
    const won = no <= best;
    const open = witsOpen(no);
    const lead = heroes.leader();
    const level = heroes.level(lead);

    const subjects = h(
      'div.subject-switch',
      { role: 'radiogroup', 'aria-label': 'Chọn môn' },
      ...SUBJECT_IDS.map((id) => {
        const on = id === learning.subject;
        return h(
          'button.subject-btn',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(on),
            class: on ? 'on' : undefined,
            title: SUBJECTS[id].name,
            onclick: () => {
              if (on) return;
              sfx.ui();
              learning.setSubject(id);
              scope = undefined;
              render();
            },
          },
          SUBJECTS[id].short,
        );
      }),
    );

    const topics = learning.topics();
    const topic = scope !== undefined && (scope === null || topics.some((t) => t.id === scope)) ? scope : witsTopic(topics);
    const whole = topics.reduce((s, t) => (t.id === LEARNED_TOPIC ? s : s + t.count), 0);
    const range = h(
      'select',
      { 'aria-label': 'Phạm vi câu hỏi' },
      h('option', { value: '' }, `Cả môn (${whole} câu)`),
      ...topics.map((t) => h('option', { value: t.id, title: t.title }, `${t.label} (${t.count} câu)`)),
    ) as HTMLSelectElement;
    range.value = topic ?? '';
    range.addEventListener('change', () => {
      sfx.ui();
      scope = range.value || null;
    });

    root.replaceChildren(
      h('div.ms-top', {}, h('p', {}, 'Câu hỏi lấy từ'), h('div.ms-from', {}, subjects, topics.length ? range : null)),
      modeStage({
        art: `assets/backgrounds/${COURTS[st.court].art}.webp`,
        cast: [foe(st.boss)],
        quote: open ? st.taunt : undefined,
        tag: `Trận ${no}/${WITS_STAGES.length}`,
        done: won ? 'Đã thắng' : undefined,
        title: st.title,
        sub: `${boss.name}, cấp ${st.level}`,
        body: [stageNote(trait.name, trait.text)],
        advice:
          level < st.level
            ? `${HEROES[lead].name} cấp ${level}, thấp hơn boss nên đòn yếu hơn. Vẫn thắng được nếu đúng nhiều câu.`
            : `${HEROES[lead].name} cấp ${level} ra trận một mình.`,
        low: level < st.level,
        reward: won
          ? { label: 'Đánh lại vẫn nhận tài nguyên từ mỗi câu đúng.' }
          : { label: `Thưởng thắng lần đầu: +${st.reward.xp} XP, +${st.reward.heroXp} XP tướng`, resources: st.reward.resources },
        locked: open ? undefined : `Thắng trận ${no - 1} để mở`,
        go: {
          label: won ? 'Đánh lại' : 'Vào trận',
          onClick: () => {
            picked = null;
            const from = range.value || null;
            if (learning.currentTopic !== from) learning.setTopic(from);
            bus.emit('ui:enterArena', { wits: no, trial: false });
          },
        },
      }),
      pickRow(
        'Chọn boss',
        WITS_STAGES.length,
        WITS_STAGES.map((s) => ({
          label: witsOpen(s.no) ? FOREST_UNITS[s.boss].name : `Trận ${s.no}`,
          pic: unitPic(s.boss),
          boss: true,
          state: s.no <= best ? 'done' : witsOpen(s.no) ? 'open' : 'locked',
          on: s.no === no,
          title: `Trận ${s.no}: ${FOREST_UNITS[s.boss].name}`,
          onPick: () => {
            picked = s.no;
            render();
          },
        })),
      ),
    );
  };

  render();
  return root;
}
