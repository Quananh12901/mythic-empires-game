import { sfx } from '../../../audio/Sfx';
import { game } from '../../../core/GameContext';
import type { DrillKind, SubjectId } from '../../../core/types';
import type { DrillItem } from '../../../systems/learning/DrillService';
import type { RewardGrant } from '../../../systems/learning/types';
import { button, rewardRow } from '../../common';
import { append, h } from '../../dom';
import { confirmDialog } from '../../Modal';
import { answerSheet, progressBars, progressNow, revealAnswer, scoreBoard } from './AnswerSheet';
import { lessonLink, type OpenRef } from './lessonLink';
import type { TabView } from './ReviewTab';

interface DrillTabOptions {
  kind: DrillKind;
  subject: SubjectId;
  openRef: OpenRef;
  /** Cuộn bảng lên đầu khi đổi màn. */
  scrollTop: () => void;
}

function solution(item: DrillItem) {
  const steps = item.explanation.split('\n');
  return steps.length === 1 ? item.explanation :
    h('ol.calc-steps', { 'aria-label': 'Lời giải từng bước' }, ...steps.map(s => h('li', {}, s)));
}

const INTRO: Record<DrillKind, string> = {
  lms: 'Làm hết câu LMS của từng chương, không tính giờ. Câu sai được gom lại để bạn làm lại. Khi mọi câu của chương đều đúng, bạn nhận thưởng lớn một lần. Kết quả lưu sau từng câu.',
  calc: 'Tra công thức khi cần. Chọn đáp án để xem lời giải. Mỗi câu được lưu ngay, bạn có thể làm lại các câu sai.',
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
  if (kind === 'calc') el.dataset.calc = subject;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  /** `quiz`: khung cao cố định như thẻ Ôn tập, dùng khi đang làm câu hỏi và xem kết quả. */
  const fill = (quiz: boolean, ...c: (Node | null)[]) => {
    el.className = quiz ? 'learn-review' : 'exam';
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
  const chapterButtons = (chapter: number) => {
    const s = drills.status(kind, subject, chapter);
    const started = s.left < s.total;
    return [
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
    ];
  };

  // ---------- Danh sách chương ----------
  const renderList = () => {
    keyHandler = null;
    fill(
      false,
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
          h('div.drill-card-head', {}, h('h3', {}, h('small', {}, `Chương ${c.id}`), c.title), h('strong', {}, `${s.right}/${s.total}`)),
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
          h('div.exam-actions', {}, ...chapterButtons(c.id)),
        );
      }),
    );
  };

  // ---------- Làm từng câu ----------
  const run = (chapter: number, mode: Mode) => {
    const items = mode === 'rest' ? drills.remaining(kind, subject, chapter) : drills.wrongItems(kind, subject, chapter);
    const missed: { it: DrillItem; pick: number }[] = [];
    let reward: RewardGrant | undefined;
    const start = progressNow();
    const prize = drills.rewardPreview(kind, subject, chapter);

    const showQuestion = (i: number) => {
      const it = items[i];
      const long = it.choices.some((c) => c.length > 18);
      const s = drills.status(kind, subject, chapter);
      const footer = h(
        'div.qz-foot',
        {},
        h(
          'div.qz-prize',
          {},
          h('span', {}, s.claimed ? 'Đã nhận thưởng lớn' : 'Đúng hết chương được'),
          s.claimed ? null : rewardRow(prize.resources),
          h('small', {}, 'Câu sai được gom lại để bạn làm lại.'),
        ),
      );
      const source = kind === 'calc' && subject !== 'vimo' ? h('span.chip', {}, 'Bài ' + it.src.replace(/^hp/, '')) : it.src === 'LMS' || it.src === 'Soạn thêm' ? h('span.chip', {}, it.src) : null;
      const card = h('div.question-card.is-long', {}, h('div.q-tags', {}, source), h('div.q-prompt', {}, it.prompt));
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
        answers.classList.add('done');
        const now = drills.status(kind, subject, chapter);
        bar.replaceChildren(progressBar(now.right, now.wrong, now.total));
        const go = button(last ? 'Xem kết quả' : 'Câu tiếp theo', { variant: 'gold', onClick: next, cls: 'next-btn' });
        const sheet = answerSheet({
          correct: out.correct,
          title: out.correct ? 'Chính xác!' : 'Chưa đúng',
          right: out.correct ? undefined : it.choices[it.correctIndex],
          why: solution(it),
          note: out.correct ? undefined : 'Câu này đã vào danh sách làm lại.',
          link: out.correct ? null : lessonLink(it.sourceId, opts.openRef),
          next: go,
        });
        footer.replaceChildren(sheet);
        revealAnswer(btns[it.correctIndex], sheet);
        go.focus({ preventScroll: true });
      };

      const btns = it.choices.map((c, k) => {
        const b = h('button.answer', { type: 'button' }, h('span.key', {}, String(k + 1)), h('span.val', {}, c));
        b.addEventListener('click', () => choose(k));
        return b;
      });
      const answers = h('div.answers.is-text', { class: long ? 'is-long' : undefined }, ...btns);
      fill(
        true,
        h(
          'div.reader-top',
          {},
          button('← Chọn chương', { variant: 'ghost', onClick: renderList, cls: 'lesson-back' }),
          h('span.reader-chapter', {}, `Chương ${chapter}${mode === 'wrong' ? ', làm lại câu sai' : ''} · câu ${i + 1}/${items.length}`),
        ),
        bar,
        formulaBox(chapter),
        card,
        answers,
        footer,
      );
      keyHandler = (e) => {
        if (e.repeat || e.target instanceof HTMLElement && e.target.closest('summary') && e.key === 'Enter') return;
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
      const stars = s.perfect ? 3 : ok / items.length >= 0.6 ? 2 : ok ? 1 : 0;
      fill(
        true,
        scoreBoard({
          stars,
          title: s.perfect ? `Đúng hết ${s.total} câu chương ${chapter}` : `Đúng ${ok}/${items.length} câu`,
          sub: reward
            ? 'Bạn nhận thưởng lớn của chương này.'
            : s.perfect && s.claimed
              ? 'Thưởng lớn của chương này đã nhận từ trước.'
              : `Cả chương: đúng ${s.right}/${s.total}, còn ${s.wrong} câu sai. Làm lại đúng các câu sai để nhận thưởng lớn.`,
          resources: reward?.resources,
          bars: reward ? progressBars(start, reward) : undefined,
          actions: [button('Chọn chương khác', { variant: 'ghost', onClick: renderList }), ...chapterButtons(chapter)],
        }),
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
                  h('div.feedback-why', {}, solution(it)),
                  lessonLink(it.sourceId, opts.openRef),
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
