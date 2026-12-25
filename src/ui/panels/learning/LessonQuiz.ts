import { lessonNo } from '../../../systems/learning/Curriculum';
import { game } from '../../../core/GameContext';
import { CHAPTER_PASS, LessonService, type QuizItem, type QuizResult } from '../../../systems/learning/LessonService';
import { button, rewardRow } from '../../common';
import { h } from '../../dom';
import { progressBars, progressNow, scoreBoard } from './AnswerSheet';
import { lessonLink } from './lessonLink';
import type { LessonNav } from './LessonsTab';
import type { TabView } from './ReviewTab';

type Target = { kind: 'lesson'; lessonId: string } | { kind: 'chapter'; chapterId: number };

/**
 * Bài kiểm tra: trả lời lần lượt, chưa báo đúng sai; làm hết mới chấm và hiện kết quả.
 * Đóng bảng giữa chừng thì không chấm gì cả.
 */
export function lessonQuiz(target: Target, nav: LessonNav): TabView {
  const { lessons } = game();
  const cur = lessons.curriculum;
  const items: QuizItem[] = target.kind === 'lesson' ? lessons.lessonQuiz(target.lessonId) : lessons.chapterQuiz(target.chapterId);
  const picks: number[] = [];
  const title =
    target.kind === 'lesson'
      ? `Kiểm tra bài ${lessonNo(target.lessonId)} ${cur.lesson(target.lessonId)?.title ?? ''}`
      : `Kiểm tra cuối chương ${target.chapterId}`;
  const need = target.kind === 'lesson' ? LessonService.passMark(items.length) : Math.min(CHAPTER_PASS, items.length);
  const back = () => (target.kind === 'lesson' ? nav.read(target.lessonId) : nav.list());
  const root = h('div.learn-review.lesson-quiz');
  let finished = false;
  const { learning: stats } = game().data;
  const claimed = target.kind === 'lesson' ? !!stats.lessons[target.lessonId] : stats.tests[cur.testKey(target.chapterId)]?.passedAt !== undefined;
  const prize = lessons.rewardPreview(target.kind);
  const start = progressNow();

  const showQuestion = (i: number) => {
    const q = items[i];
    const answers = h('div.answers.is-text.is-long');
    const last = i === items.length - 1;
    const card = h('div.question-card.is-long', { tabindex: '-1' }, h('div.q-tags', {}, h('span.q-topic', {}, q.topic)), h('div.q-prompt', {}, q.prompt));
    q.choices.forEach((c, k) => {
      const b = h('button.answer', { type: 'button' }, h('span.key', {}, String(k + 1)), h('span.val', {}, c));
      b.addEventListener('click', () => choose(k));
      answers.append(b);
    });
    root.replaceChildren(
      h('div.reader-top', {}, button(target.kind === 'lesson' ? '← Đọc lại bài' : '← Danh sách bài', { variant: 'ghost', onClick: back, cls: 'lesson-back' }), h('strong.quiz-name', {}, title)),
      h(
        'div.qz-top',
        {},
        h('div.qz-pips', {}, h('strong', {}, `Câu ${i + 1}/${items.length}`), ...items.map((_, k) => h('i', { class: k < i ? 'past' : k === i ? 'now' : undefined }))),
        h('div.qz-stats', {}, h('span.qz-need', {}, `Cần đúng ${need} câu để qua`)),
      ),
      card,
      answers,
      h(
        'div.qz-foot',
        {},
        h(
          'div.qz-prize',
          {},
          h('span', {}, claimed ? 'Đã nhận thưởng' : 'Qua lần đầu được'),
          claimed ? null : rewardRow(prize.resources),
          claimed || !prize.heroXp ? null : h('span.qz-xp', {}, `+${prize.heroXp} XP tướng`),
          h('small', {}, last ? 'Chọn xong câu này là chấm bài.' : 'Trả lời hết rồi mới chấm, đúng sai hiện ở cuối.'),
        ),
      ),
    );
    // Đưa tiêu điểm về câu hỏi, không phải đáp án 1: lỡ nhấn Enter thêm lần nữa thì không thành trả lời.
    card.focus({ preventScroll: true });
  };

  const choose = (k: number) => {
    if (finished || picks.length >= items.length) return;
    picks.push(k);
    if (picks.length < items.length) showQuestion(picks.length);
    else finish();
  };

  const finish = () => {
    finished = true;
    const r: QuizResult = target.kind === 'lesson' ? lessons.finishLesson(target.lessonId, picks, items) : lessons.finishChapter(target.chapterId, picks, items);
    const next = target.kind === 'lesson' ? cur.following(target.lessonId) : undefined;
    const nextOpen = next && cur.stateOf(next.id, game().data.learning) === 'open';
    // Vừa học xong bài cuối của chương, hoặc vừa làm kiểm tra chương: mời xem bản tóm tắt.
    const chapter = target.kind === 'lesson' ? cur.chapterOf(target.lessonId) : cur.chapters().find((c) => c.id === target.chapterId);
    const sumOpen = !!chapter && cur.summaryOpen(chapter.id, game().data.learning) && (target.kind === 'chapter' || (r.passed && chapter.lessons.at(-1)?.id === target.lessonId));
    const sumGold = sumOpen && (target.kind === 'lesson' || !r.passed);
    const stars = !r.score ? 0 : !r.passed ? 1 : r.score / r.total >= 0.9 ? 3 : 2;
    const actions = [
      button('Danh sách bài', { variant: 'ghost', onClick: () => nav.list() }),
      button('Làm lại', { variant: 'ghost', onClick: () => (target.kind === 'lesson' ? nav.quiz(target.lessonId) : nav.chapterQuiz(target.chapterId)) }),
      target.kind === 'lesson' ? button('Đọc lại bài', { variant: r.passed ? 'ghost' : 'gold', onClick: () => nav.read(target.lessonId) }) : null,
      sumOpen ? button(`Tóm tắt chương ${chapter!.id}`, { variant: sumGold ? 'gold' : 'ghost', onClick: () => nav.summary(chapter!.id) }) : null,
      r.passed && nextOpen ? button(`Bài tiếp theo: ${lessonNo(next!.id)}`, { variant: sumGold ? 'blue' : 'gold', onClick: () => nav.read(next!.id) }) : null,
    ].filter((b): b is HTMLButtonElement => !!b);
    const summary = r.passed
      ? r.firstPass
        ? target.kind === 'lesson'
          ? sumOpen
            ? `Bạn đã học xong chương ${chapter!.id}. Bản tóm tắt chương đã mở.`
            : `Bạn đã học xong bài này.${nextOpen ? ' Bài sau đã mở.' : ''}`
          : 'Bạn đã qua kiểm tra chương này.'
        : 'Phần thưởng của bài này đã nhận từ lần trước.'
      : `Cần đúng ${need} câu để qua. Đọc lại phần bị sai rồi làm lại nhé.`;
    root.replaceChildren(
      scoreBoard({
        stars,
        title: `${r.passed ? 'Qua rồi!' : 'Chưa qua.'} Đúng ${r.score}/${r.total} câu`,
        sub: summary,
        resources: r.reward?.resources,
        bars: r.reward ? progressBars(start, r.reward) : undefined,
        actions,
      }),
      h(
        'ol.quiz-review',
        {},
        ...items.map((q, i) => {
          const ok = picks[i] === q.correctIndex;
          return h(
            'li',
            { class: ok ? 'ok' : 'bad' },
            h('div.qr-prompt', {}, q.prompt),
            ok
              ? h('div.qr-line', {}, h('b', {}, 'Đúng: '), q.choices[q.correctIndex])
              : h('div.qr-line', {}, h('b', {}, 'Bạn chọn: '), q.choices[picks[i]], h('br'), h('b', {}, 'Đáp án: '), q.choices[q.correctIndex]),
            q.explanation ? h('div.qr-why', {}, q.explanation) : null,
            ok ? null : lessonLink(q.sourceId, nav.openRef),
          );
        }),
      ),
    );
    (actions.find((b) => b.classList.contains('btn-gold')) ?? actions[0]).focus({ preventScroll: true });
    root.closest('.modal-body')?.scrollTo(0, 0);
  };

  if (items.length) showQuestion(0);
  else root.append(h('div.warn', {}, 'Bài này chưa có câu kiểm tra.'));

  const onKey = (e: KeyboardEvent) => {
    if (finished || e.repeat) return;
    const n = Number(e.key);
    if (n >= 1 && n <= (items[picks.length]?.choices.length ?? 0)) choose(n - 1);
  };
  return { el: root, onKey };
}
