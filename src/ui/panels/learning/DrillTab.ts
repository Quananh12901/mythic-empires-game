import { sfx } from '../../../audio/Sfx';
import { game } from '../../../core/GameContext';
import type { DrillKind, SubjectId } from '../../../core/types';
import type { DrillItem } from '../../../systems/learning/DrillService';
import type { RewardGrant } from '../../../systems/learning/types';
import { button, rewardRow } from '../../common';
import { append, h } from '../../dom';
import { confirmDialog } from '../../Modal';
import type { TabView } from './ReviewTab';

interface DrillTabOptions {
  kind: DrillKind;
  subject: SubjectId;
  /** Cuộn bảng lên đầu khi đổi màn. */
  scrollTop: () => void;
}

const INTRO: Record<DrillKind, string> = {
  lms: 'Làm hết câu LMS của từng chương, không tính giờ. Câu sai được gom lại để bạn làm lại. Khi mọi câu của chương đều đúng, bạn nhận thưởng lớn một lần. Kết quả lưu sau từng câu.',
  calc: 'Bài tập dùng công thức của từng chương, không tính giờ. Bạn mở được bảng công thức trong lúc làm. Câu sai được gom lại để bạn làm lại. Khi mọi câu của chương đều đúng, bạn nhận thưởng lớn một lần. Kết quả lưu sau từng câu.',
};

/** `rest`: các câu chưa làm. `wrong`: làm lại câu sai. */
type Mode = 'rest' | 'wrong';

/**
 * Thẻ Đề LMS và thẻ Tính toán: làm hết câu của từng chương, biết đúng sai ngay, rồi làm lại câu sai
 * tới khi đúng hết để nhận thưởng lớn. Mỗi câu trả lời được lưu ngay.
 */
export function drillTab(opts: DrillTabOptions): TabView {
  const { drills } = game();
  const { kind, subject } = opts;
  const el = h('div.exam');
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  const fill = (...c: (Node | null)[]) => {
    el.replaceChildren();
    append(el, c);
    opts.scrollTop();
  };

  const progressBar = (right: number, wrong: number, total: number) =>
    h(
      'div.drill-bar',
      { 'aria-hidden': 'true' },
      h('span.right', { style: `width:${(right / total) * 100}%` }),
      h('span.wrong', { style: `width:${(wrong / total) * 100}%` }),
    );

  /** Bảng công thức của chương, gập lại sẵn. `null` nếu đề không có công thức. */
  const formulaBox = (chapter: number) => {
    const list = drills.chapters(kind, subject).find((c) => c.id === chapter)?.formulas;
    if (!list?.length) return null;
    return h('details.drill-formulas', {}, h('summary', {}, `Công thức chương ${chapter}`), h('dl', {}, ...list.flatMap((x) => [h('dt', {}, x.name), h('dd', {}, x.f)])));
  };

  /** Nút làm tiếp, làm lại câu sai, làm lại từ đầu của một chương. */
  const chapterActions = (chapter: number) => {
    const s = drills.status(kind, subject, chapter);
    const started = s.left < s.total;
    return h(
      'div.exam-actions',
      {},
      s.left ? button(started ? `Làm tiếp ${s.left} câu` : 'Bắt đầu làm', { variant: 'gold', onClick: () => run(chapter, 'rest') }) : null,
      s.wrong ? button(`Làm lại ${s.wrong} câu sai`, { variant: s.left ? 'blue' : 'gold', onClick: () => run(chapter, 'wrong') }) : null,
      started
        ? button('Làm lại từ đầu', {
            variant: 'ghost',
            onClick: () =>
              confirmDialog(
                `Làm lại chương ${chapter}?`,
                s.claimed ? 'Kết quả chương này sẽ bị xoá. Thưởng lớn đã nhận rồi nên không nhận thêm.' : 'Kết quả chương này sẽ bị xoá.',
                'Làm lại',
                () => {
                  drills.reset(kind, subject, chapter);
                  run(chapter, 'rest');
                },
                true,
              ),
          })
        : null,
    );
  };

  // ---------- Danh sách chương ----------
  const renderList = () => {
    keyHandler = null;
    fill(
      h(
        'p.exam-intro',
        {},
        INTRO[kind],
      ),
      ...drills.chapters(kind, subject).map((c) => {
        const s = drills.status(kind, subject, c.id);
        const reward = drills.rewardPreview(kind, subject, c.id);
        return h(
          'section.drill-card',
          { class: s.perfect ? 'perfect' : undefined },
          h('div.drill-card-head', {}, h('h3', {}, `Chương ${c.id}. ${c.title}`), h('strong', {}, `${s.right}/${s.total}`)),
          progressBar(s.right, s.wrong, s.total),
          h('div.drill-counts', {}, `Đúng ${s.right}, sai ${s.wrong}, chưa làm ${s.left}`),
          s.claimed
            ? h('div.drill-claimed', {}, 'Đã nhận thưởng lớn')
            : h(
                'div.drill-reward',
                {},
                h('span', {}, 'Thưởng khi đúng hết'),
                rewardRow(reward.resources),
                h('div.hero-xp-line', {}, `+${reward.heroXp} XP tướng, +${reward.xp} XP lãnh chúa`),
              ),
          formulaBox(c.id),
          chapterActions(c.id),
        );
      }),
    );
  };

  // ---------- Làm từng câu ----------
  const run = (chapter: number, mode: Mode) => {
    const items = mode === 'rest' ? drills.remaining(kind, subject, chapter) : drills.wrongItems(kind, subject, chapter);
    const missed: { it: DrillItem; pick: number }[] = [];
    let reward: RewardGrant | undefined;
    let leveledUp = false;

    const showQuestion = (i: number) => {
      const it = items[i];
      const long = it.choices.some((c) => c.length > 18);
      const footer = h('div.learn-footer', { 'aria-live': 'polite' });
      const card = h('div.question-card.is-long', {}, h('div.q-prompt', {}, it.prompt));
      const s = drills.status(kind, subject, chapter);
      const bar = h('div.drill-progress', {}, progressBar(s.right, s.wrong, s.total));
      let answered = false;
      const last = i === items.length - 1;
      const next = () => (last ? renderResult() : showQuestion(i + 1));

      const choose = (k: number) => {
        if (answered) return;
        answered = true;
        btns.forEach((b) => (b.disabled = true));
        const out = drills.answer(kind, subject, chapter, it, k);
        if (out.correct) sfx.correct();
        else sfx.wrong();
        btns[it.correctIndex].classList.add('is-correct');
        if (!out.correct) {
          btns[k].classList.add('is-wrong');
          missed.push({ it, pick: k });
        }
        card.classList.add(out.correct ? 'correct' : 'wrong');
        reward ??= out.reward;
        leveledUp ||= out.leveledUp;
        const now = drills.status(kind, subject, chapter);
        bar.replaceChildren(progressBar(now.right, now.wrong, now.total));
        const go = button(last ? 'Xem kết quả' : 'Câu tiếp theo', { variant: 'gold', onClick: next, cls: 'next-btn' });
        footer.replaceChildren(
          h(
            'div.feedback',
            { class: out.correct ? 'good' : 'bad' },
            h('strong', {}, out.correct ? 'Chính xác!' : 'Chưa đúng.'),
            h('div.feedback-why', {}, out.correct ? null : h('b', {}, `Đáp án: ${it.choices[it.correctIndex]} `), it.explanation),
            out.correct ? null : h('div.feedback-retry', {}, 'Câu này đã vào danh sách làm lại.'),
          ),
          go,
        );
        go.focus({ preventScroll: true });
        footer.scrollIntoView({ block: 'nearest' });
      };

      const btns = it.choices.map((c, k) => {
        const b = h('button.answer', { type: 'button' }, h('span.key', {}, String(k + 1)), h('span.val', {}, c));
        b.addEventListener('click', () => choose(k));
        return b;
      });
      fill(
        h(
          'div.reader-top',
          {},
          button('← Chọn chương', { variant: 'ghost', onClick: renderList, cls: 'lesson-back' }),
          h('span.reader-chapter', {}, `Chương ${chapter}${mode === 'wrong' ? ', làm lại câu sai' : ''} · câu ${i + 1}/${items.length}`),
        ),
        bar,
        formulaBox(chapter),
        h('div', {}, it.src === 'LMS' || it.src === 'Soạn thêm' ? h('div.q-tags', {}, h('span.chip', {}, it.src)) : null, card, h('div.answers.is-text', { class: long ? 'is-long' : undefined }, ...btns), footer),
      );
      keyHandler = (e) => {
        const n = Number(e.key);
        if (n >= 1 && n <= btns.length) choose(n - 1);
        // nút "Câu tiếp theo" đang được chọn thì Enter đã bấm nó rồi
        else if (e.key === 'Enter' && answered && !(e.target instanceof HTMLButtonElement)) next();
      };
    };

    // ---------- Kết quả lượt ----------
    const renderResult = () => {
      keyHandler = null;
      const s = drills.status(kind, subject, chapter);
      const ok = items.length - missed.length;
      fill(
        h(
          'div.exam-score',
          { class: s.perfect ? 'good' : 'ok' },
          h('div.exam-score-num', {}, String(ok), h('small', {}, ` / ${items.length}`)),
          h('div.exam-score-sub', {}, s.perfect ? `Đúng hết ${s.total} câu chương ${chapter}` : `Chương ${chapter}: đúng ${s.right}/${s.total}, còn ${s.wrong} câu sai`),
          reward
            ? h(
                'div.exam-reward',
                {},
                h('div.drill-big', {}, 'Thưởng lớn'),
                rewardRow(reward.resources),
                h('div.hero-xp-line', {}, `+${reward.heroXp} XP tướng, +${reward.xp} XP lãnh chúa`),
              )
            : s.perfect && s.claimed
              ? h('div.muted', {}, 'Thưởng lớn của chương này đã nhận từ trước.')
              : h('div.muted', {}, 'Làm lại đúng các câu sai để nhận thưởng lớn.'),
          leveledUp ? h('div.exam-levelup', {}, `Bạn đã lên cấp ${game().player.level}`) : null,
        ),
        chapterActions(chapter),
        button('Chọn chương khác', { variant: 'ghost', onClick: renderList }),
        missed.length
          ? h(
              'div.exam-wrong',
              {},
              h('div.exam-history-title', {}, `Câu sai trong lượt này (${missed.length})`),
              ...missed.map(({ it, pick }) =>
                h(
                  'div.exam-wrong-item',
                  {},
                  h('div.exam-wrong-q', {}, it.prompt),
                  h('div.exam-wrong-pick', {}, `Bạn chọn: ${it.choices[pick]}`),
                  h('div.exam-wrong-right', {}, `Đáp án: ${it.choices[it.correctIndex]}`),
                  h('div.feedback-why', {}, it.explanation),
                ),
              ),
            )
          : null,
      );
    };

    if (items.length) showQuestion(0);
    else renderList();
  };

  renderList();
  return { el, onKey: (e) => keyHandler?.(e) };
}
