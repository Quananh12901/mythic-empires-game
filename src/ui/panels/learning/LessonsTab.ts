import { SCENARIOS } from '../../../content/learning/scenarios';
import { recallDeck } from '../../../config/learning/recallDeck';
import { lessonNo } from '../../../systems/learning/Curriculum';
import { game } from '../../../core/GameContext';
import type { LessonDef, LessonState } from '../../../systems/learning/Curriculum';
import { CHAPTER_PASS } from '../../../systems/learning/LessonService';
import { button, rewardRow } from '../../common';
import { h, icon } from '../../dom';
import type { OpenRef } from './lessonLink';
import type { StartPractice } from './Flashcards';

export interface LessonNav {
  start: StartPractice;
  cards: () => void;
  list: () => void;
  read: (lessonId: string) => void;
  quiz: (lessonId: string) => void;
  chapterQuiz: (chapterId: number) => void;
  summary: (chapterId: number) => void;
  /** Mở bài đúng mục của câu sai, có nút quay lại màn đang xem. */
  openRef: OpenRef;
}

const STATE_LABEL: Record<LessonState, string> = { done: 'Đã học', open: 'Học ngay', locked: 'Chưa mở', soon: 'Đang soạn' };

/** Thẻ Bài học: lộ trình theo chương. */
export function lessonsTab(nav: LessonNav): HTMLElement {
  const { lessons } = game();
  const cur = lessons.curriculum;
  const stats = game().data.learning;
  const next = cur.nextLesson(stats);
  const lessonReward = lessons.rewardPreview('lesson');
  const chapterReward = lessons.rewardPreview('chapter');

  const all = cur.chapters().flatMap(c => c.lessons);
  const count = all.filter(l => stats.lessons[l.id]).length;
  const head = next
    ? h(
        'div.lesson-next',
        {},
        h('div', {},
          h('div.lesson-next-label', {}, `Đã học ${count}/${all.length} bài  ·  ${next.minutes} phút đọc`),
          h('strong', {}, `${lessonNo(next.id)}  ${next.title}`),
          h('div.learn-journey', { 'aria-hidden': 'true' }, ...cur.chapters().map(c =>
            h('i', {}, h('u', { style: `width:${100 * c.lessons.filter(l => stats.lessons[l.id]).length / c.lessons.length}%` })))),
          button('Học tiếp', { variant: 'gold', onClick: () => nav.read(next.id) })),
        h('img', { src: 'assets/buildings/academy_t4.webp', alt: '' }),
      )
    : h('div.lesson-next.done', {}, h('strong', {}, 'Bạn đã học hết các bài đã soạn. Vào Ôn tập để giữ kiến thức.'));

  const rewardNote = h(
    'div.lesson-reward-note',
    {},
    h('span', {}, 'Học xong một bài lần đầu được'),
    rewardRow(lessonReward.resources),
  );

  const row = (l: LessonDef) => {
    const st = cur.stateOf(l.id, stats);
    const rec = stats.lessons[l.id];
    const meta = rec ? `Đúng ${Math.round(rec.score * 100)}%` : st === 'open' ? `${l.minutes} phút đọc` : '';
    const el = h(
      'button.lesson-row',
      { type: 'button', class: `st-${st}`, disabled: st === 'locked' || st === 'soon', 'aria-label': `${lessonNo(l.id)} ${l.title}, ${STATE_LABEL[st]}` },
      h('span.lesson-mark', { 'aria-hidden': 'true' }, st === 'done' ? '✓' : st === 'open' ? '▶' : ''),
      h('span.lesson-name', {}, h('span.lesson-id', {}, lessonNo(l.id)), l.title, SCENARIOS[l.id] ? h('small.scene-tag', {}, 'Tình huống') : null),
      h('span.lesson-meta', {}, meta || STATE_LABEL[st]),
    );
    el.addEventListener('click', () => nav.read(l.id));
    return el;
  };

  const chapters = cur.chapters().map((ch) => {
    const done = ch.lessons.filter((l) => stats.lessons[l.id]).length;
    const hasOpen = ch.lessons.some((l) => cur.stateOf(l.id, stats) === 'open');
    const test = stats.tests[lessons.curriculum.testKey(ch.id)];
    const testOpen = lessons.curriculum.chapterTestOpen(ch.id, stats);
    const hasTest = cur.testPool(ch.id).length > 0;
    const testMeta = test?.passedAt !== undefined ? `Đã qua, cao nhất ${test.best}/15` : test ? `Cao nhất ${test.best}/15, cần ${CHAPTER_PASS}` : testOpen ? '15 câu' : hasTest ? 'Học xong chương để mở' : 'Đang soạn';
    const testBtn = h(
      'button.lesson-row.chapter-test',
      { type: 'button', class: test?.passedAt !== undefined ? 'st-done' : testOpen ? 'st-open' : 'st-locked', disabled: !testOpen },
      h('span.lesson-mark', { 'aria-hidden': 'true' }, test?.passedAt !== undefined ? '✓' : testOpen ? '▶' : ''),
      h('span.lesson-name', {}, 'Kiểm tra cuối chương'),
      h('span.lesson-meta', {}, testMeta),
    );
    testBtn.addEventListener('click', () => nav.chapterQuiz(ch.id));
    // Học xong chương thì bản tóm tắt lên đầu danh sách, để lần sau ôn lại mở được ngay.
    const sumOpen = cur.summaryOpen(ch.id, stats);
    const sumBtn = h(
      'button.lesson-row.chapter-test',
      { type: 'button', class: sumOpen ? 'st-open' : 'st-locked', disabled: !sumOpen },
      h('span.lesson-mark', { 'aria-hidden': 'true' }, sumOpen ? '★' : ''),
      h('span.lesson-name', {}, 'Tóm tắt chương'),
      h('span.lesson-meta', {}, sumOpen ? 'Xem để ôn lại' : 'Học xong chương để mở'),
    );
    sumBtn.addEventListener('click', () => nav.summary(ch.id));
    const rows = ch.lessons.map(row);
    const details = h(
      'details.lesson-chapter',
      { open: hasOpen || (next ? cur.chapterOf(next.id)?.id === ch.id : false) },
      h(
        'summary',
        {},
        h('span.chapter-title', {}, `Chương ${ch.id}. ${ch.title}`),
        h('span.chapter-progress', { class: done === ch.lessons.length ? 'full' : undefined }, `${done}/${ch.lessons.length}`),
      ),
      h('div.lesson-list', {}, ...(sumOpen ? [sumBtn, ...rows] : [...rows, sumBtn]), testBtn),
    );
    if (hasTest && test?.passedAt === undefined) {
      details.querySelector('.lesson-list')!.append(h('div.chapter-reward', {}, h('span', {}, 'Qua kiểm tra chương lần đầu được'), rewardRow(chapterReward.resources)));
    }
    return details;
  });

  const now = Date.now();
  const due = recallDeck(stats.subject).filter(c => (stats.cards[c.question.id]?.due ?? Infinity) <= now).length;
  const reminder = due ? h('button.fc-due', { type: 'button', onclick: nav.cards },
    icon('clock'), h('span', {}, `${due} thẻ đến hạn ôn`), h('b', {}, 'Mở Flashcard →')) : null;
  return h('div.lessons-tab', {}, head, reminder, rewardNote, ...chapters);
}
