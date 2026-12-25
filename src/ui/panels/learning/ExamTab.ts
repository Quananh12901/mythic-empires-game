import { SUBJECTS } from '../../../config/learning/subjects';
import { game } from '../../../core/GameContext';
import type { SubjectId } from '../../../core/types';
import { score10, type Exam, type ExamResult, type ExamScope } from '../../../systems/learning/ExamService';
import { button } from '../../common';
import { append, h } from '../../dom';
import { confirmDialog } from '../../Modal';
import { progressBars, progressNow, scoreBoard, type Progress } from './AnswerSheet';
import { lessonLink, type OpenRef } from './lessonLink';
import type { TabView } from './ReviewTab';

export interface ExamTabView extends TabView {
  /** Đang làm bài (chưa nộp). */
  inProgress: () => boolean;
  /** Dừng đồng hồ khi rời thẻ hoặc đóng bảng. */
  dispose: () => void;
}

interface ExamTabOptions {
  subject: SubjectId;
  /** Chuyển sang Ôn tập, chọn sẵn chương yếu nhất. */
  review: (chapter: number) => void;
  openRef: OpenRef;
  /** Cuộn bảng lên đầu khi đổi màn. */
  scrollTop: () => void;
}

const fmtScore = (s: number) => s.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const scopeLabel = (scope: ExamScope) => (scope === 'full' ? 'Cả môn' : `Chương ${scope}`);

function fmtClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Thẻ Thi thử: chọn đề, làm bài có giờ, xem kết quả. */
export function examTab(opts: ExamTabOptions): ExamTabView {
  const exams = game().exams;
  const def = SUBJECTS[opts.subject];
  const el = h('div.exam');
  const fill = (...c: (Node | null)[]) => {
    el.replaceChildren();
    append(el, c);
  };
  let exam: Exam | null = null;
  let picks: (number | null)[] = [];
  let flags: boolean[] = [];
  let cur = 0;
  let timer: number | null = null;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;

  const stopTimer = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
    document.removeEventListener('visibilitychange', tick);
  };

  /** Đồng hồ chỉ để hiển thị; mốc hết giờ là exam.end nên ẩn tab rồi quay lại vẫn đúng. */
  let clockEl: HTMLElement | null = null;
  function tick() {
    if (!exam) return;
    const left = exam.end - Date.now();
    if (clockEl) {
      clockEl.textContent = fmtClock(left);
      clockEl.classList.toggle('low', left < 5 * 60_000);
    }
    if (left <= 0) finish(true);
  }

  // ---------- Màn chọn đề ----------
  const renderPick = () => {
    keyHandler = null;
    const now = Date.now();
    const scopeCard = (scope: ExamScope, title: string, sub: string) => {
      const fmt = scope === 'full' ? def.exam.full : def.exam.chapter;
      const best = exams.best(opts.subject, scope);
      const reward = exams.rewardAvailable(opts.subject, scope, now);
      const b = h(
        'button.exam-scope',
        { type: 'button', class: scope === 'full' ? 'full' : undefined, title: sub },
        h('span.exam-scope-name', {}, title),
        h('span.exam-scope-meta', {}, `${fmt.count} câu · ${fmt.minutes} phút`),
        h('span.exam-scope-best', {}, best === null ? 'Chưa thi' : `Cao nhất ${fmtScore(best)} điểm`),
        reward ? h('span.exam-scope-reward', {}, 'Có thưởng hôm nay') : null,
      );
      b.addEventListener('click', () => begin(scope));
      return b;
    };
    const hist = exams.history(opts.subject).slice(-5).reverse();
    fill(
      h(
        'p.exam-intro',
        {},
        'Làm bài như thi thật: hết giờ tự nộp, nộp rồi mới biết đúng sai. Lần nộp đầu mỗi ngày của từng đề được thưởng theo số câu đúng; thi cả môn đạt từ 8 điểm thưởng thêm.',
      ),
      scopeCard('full', 'Thi cả môn', `Rút đều từ ${def.examBank.length} chương`),
      h(
        'div.exam-chapters',
        {},
        ...def.examBank.map((c) => scopeCard(c.id, `Chương ${c.id}`, c.title)),
      ),
      hist.length
        ? h(
            'div.exam-history',
            {},
            h('div.exam-history-title', {}, 'Lần thi gần đây'),
            ...hist.map((r) =>
              h(
                'div.exam-history-row',
                {},
                h('span', {}, scopeLabel(r.scope)),
                h('span.muted', {}, new Date(r.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
                h('strong', {}, `${fmtScore(score10(r.correct, r.total))} điểm`),
                h('span.muted', {}, `${r.correct}/${r.total}`),
              ),
            ),
          )
        : null,
    );
    opts.scrollTop();
  };

  // ---------- Màn làm bài ----------
  const begin = (scope: ExamScope) => {
    exam = exams.start(opts.subject, scope);
    picks = exam.items.map(() => null);
    flags = exam.items.map(() => false);
    cur = 0;
    renderExam();
    stopTimer();
    timer = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
  };

  const qWrap = h('div.exam-q');
  const grid = h('div.exam-grid', { 'aria-label': 'Danh sách câu' });
  const countEl = h('span.exam-count');

  const renderGrid = () => {
    if (!exam) return;
    grid.replaceChildren(
      ...exam.items.map((_, i) => {
        const cls = [picks[i] !== null ? 'done' : '', flags[i] ? 'flag' : '', i === cur ? 'cur' : ''].filter(Boolean).join(' ');
        const b = h('button.exam-cell', { type: 'button', class: cls || undefined, 'aria-label': `Câu ${i + 1}` }, String(i + 1));
        b.addEventListener('click', () => goTo(i));
        return b;
      }),
    );
    const done = picks.filter((p) => p !== null).length;
    countEl.textContent = `Đã làm ${done}/${exam.items.length}`;
  };

  const renderQuestion = () => {
    if (!exam) return;
    const it = exam.items[cur];
    const long = it.choices.some((c) => c.length > 18);
    const prev = button('Câu trước', { variant: 'ghost', onClick: () => goTo(cur - 1), disabled: cur === 0 });
    const next = button('Câu sau', { variant: 'blue', onClick: () => goTo(cur + 1), disabled: cur === exam.items.length - 1 });
    const flag = button(flags[cur] ? 'Bỏ đánh dấu' : 'Đánh dấu', {
      variant: 'ghost',
      cls: flags[cur] ? 'exam-flag on' : 'exam-flag',
      onClick: () => {
        flags[cur] = !flags[cur];
        renderQuestion();
      },
    });
    qWrap.replaceChildren(
      h('div.exam-q-head', {}, h('strong', {}, `Câu ${cur + 1}`), h('span.chip', {}, `Chương ${it.chapter}`), it.lms ? h('span.chip', {}, 'LMS') : null),
      h('div.question-card.is-long', {}, h('div.q-prompt', {}, it.prompt)),
      h(
        'div.answers.is-text',
        { class: long ? 'is-long' : undefined },
        ...it.choices.map((c, i) => {
          const b = h('button.answer', { type: 'button', class: picks[cur] === i ? 'is-picked' : undefined }, h('span.key', {}, String(i + 1)), h('span.val', {}, c));
          b.addEventListener('click', () => pick(i));
          return b;
        }),
      ),
      h('div.exam-nav', {}, prev, flag, next),
    );
    renderGrid();
  };

  const goTo = (i: number) => {
    if (!exam || i < 0 || i >= exam.items.length) return;
    cur = i;
    renderQuestion();
  };

  const pick = (i: number) => {
    if (!exam) return;
    picks[cur] = picks[cur] === i ? null : i;
    renderQuestion();
  };

  const askSubmit = () => {
    if (!exam) return;
    const blank = picks.filter((p) => p === null).length;
    if (blank) confirmDialog('Nộp bài?', `Còn ${blank} câu chưa làm, câu bỏ trống tính sai.`, 'Nộp bài', () => finish(false));
    else confirmDialog('Nộp bài?', 'Nộp rồi không sửa được nữa.', 'Nộp bài', () => finish(false));
  };

  const renderExam = () => {
    if (!exam) return;
    clockEl = h('span.exam-clock', { role: 'timer', 'aria-label': 'Thời gian còn lại' });
    const submit = button('Nộp bài', { variant: 'gold', onClick: askSubmit, cls: 'exam-submit' });
    fill(
      h('div.exam-bar', {}, h('span.exam-scope-name', {}, scopeLabel(exam.scope)), clockEl, countEl, submit),
      qWrap,
      grid,
    );
    keyHandler = (e) => {
      if (!exam) return;
      const n = Number(e.key);
      if (n >= 1 && n <= exam.items[cur].choices.length) pick(n - 1);
      else if (e.key === 'ArrowRight') goTo(cur + 1);
      else if (e.key === 'ArrowLeft') goTo(cur - 1);
    };
    renderQuestion();
    tick();
    opts.scrollTop();
  };

  // ---------- Màn kết quả ----------
  const finish = (timeUp: boolean) => {
    if (!exam) return;
    const done = exam;
    const answers = picks;
    exam = null;
    stopTimer();
    const before = progressNow();
    const res = exams.submit(done, answers);
    renderResult(done, answers, res, timeUp, before);
  };

  const renderResult = (done: Exam, answers: (number | null)[], res: ExamResult, timeUp: boolean, before: Progress) => {
    keyHandler = null;
    const wrong = done.items.map((it, i) => ({ it, i, pick: answers[i] })).filter((x) => x.pick !== x.it.correctIndex);
    const weakest = [...res.byChapter].sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
    // Đúng 0 câu thì phần thưởng của ngày vẫn còn (ExamService.submit).
    const note = res.reward
      ? ''
      : exams.rewardAvailable(opts.subject, done.scope)
        ? ' Chưa đúng câu nào nên chưa có thưởng, hôm nay thi lại vẫn được nhận.'
        : ' Đề này đã nhận thưởng hôm nay.';
    fill(
      scoreBoard({
        stars: res.score10 >= 9 ? 3 : res.score10 >= 5 ? 2 : res.correct ? 1 : 0,
        title: h('span.exam-score-num', { class: res.score10 >= 8 ? 'good' : res.score10 >= 5 ? undefined : 'bad' }, fmtScore(res.score10), h('small', {}, ' / 10')),
        sub: `${timeUp ? 'Hết giờ, bài đã tự nộp. ' : ''}${scopeLabel(done.scope)}: đúng ${res.correct}/${res.total} câu.${note}`,
        resources: res.reward?.resources,
        bars: res.reward ? progressBars(before, res.reward) : undefined,
        actions: [
          wrong.length && weakest ? button(`Ôn chương ${weakest.chapter}`, { variant: 'blue', onClick: () => opts.review(weakest.chapter) }) : null,
          button('Làm đề mới', { variant: 'gold', onClick: renderPick }),
        ],
      }),
      res.byChapter.length > 1
        ? h(
            'div.exam-bychap',
            {},
            ...res.byChapter.map((c) =>
              h(
                'div.exam-bychap-row',
                {},
                h('span', {}, `Chương ${c.chapter}`),
                h('div.bar', {}, h('div.bar-fill', { style: `width:${Math.round((c.correct / c.total) * 100)}%` })),
                h('strong', {}, `${c.correct}/${c.total}`),
              ),
            ),
          )
        : null,
      wrong.length
        ? h(
            'div.exam-wrong',
            {},
            h('div.exam-history-title', {}, `Câu sai và bỏ trống (${wrong.length})`),
            ...wrong.map(({ it, i, pick }) =>
              h(
                'div.exam-wrong-item',
                {},
                h('div.exam-wrong-q', {}, h('b', {}, `Câu ${i + 1}. `), it.prompt),
                h('div.exam-wrong-pick', {}, pick === null ? 'Bỏ trống' : `Bạn chọn: ${it.choices[pick]}`),
                h('div.exam-wrong-right', {}, `Đáp án: ${it.choices[it.correctIndex]}`),
                it.explanation ? h('div.feedback-why', {}, it.explanation) : null,
                lessonLink(it.sourceId, opts.openRef),
              ),
            ),
          )
        : null,
    );
    opts.scrollTop();
  };

  renderPick();
  return {
    el,
    onKey: (e) => keyHandler?.(e),
    inProgress: () => exam !== null,
    dispose: stopTimer,
  };
}
