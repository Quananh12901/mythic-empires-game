import { loadLesson } from '../../../config/learning/lessonFiles';
import { game } from '../../../core/GameContext';
import { lessonNo } from '../../../systems/learning/Curriculum';
import { keyPoints, parseLesson } from '../../../systems/learning/lessonMarkdown';
import { button } from '../../common';
import { h } from '../../dom';
import { readProgress } from './LessonReader';
import type { LessonNav } from './LessonsTab';
import { renderBlocks } from './renderLesson';

/**
 * Bản tóm tắt cả chương để ôn lại: ghép hộp "Ý cần nhớ" của từng bài, kèm công thức nếu chương có.
 * Lấy thẳng từ file bài học, nên sửa bài là bản tóm tắt đổi theo.
 */
export function chapterSummary(chapterId: number, nav: LessonNav, scroller: HTMLElement): HTMLElement {
  const { lessons, drills, learning } = game();
  const cur = lessons.curriculum;
  const chapter = cur.chapters().find((c) => c.id === chapterId)!;
  const formulas = drills.chapters('calc', learning.subject).find((c) => c.id === chapterId)?.formulas ?? [];
  const { bar, update } = readProgress(() => root, scroller);
  const body = h('div.lesson-loading', {}, 'Đang mở bản tóm tắt');
  const root: HTMLElement = h(
    'div.lesson-reader',
    {},
    h(
      'div.reader-top',
      {},
      button('← Danh sách bài', { variant: 'ghost', onClick: () => nav.list(), cls: 'lesson-back' }),
      h('span.reader-chapter', {}, `Tóm tắt chương ${chapter.id} · ${chapter.lessons.length} bài`),
      bar,
    ),
    h('h2.lesson-title', {}, `Tóm tắt chương ${chapter.id}. ${chapter.title}`),
    body,
    cur.chapterTestOpen(chapterId, game().data.learning)
      ? h(
          'div.reader-end',
          {},
          h('p', {}, 'Ôn xong thì làm 15 câu cuối chương để xem mình nhớ được bao nhiêu.'),
          button('Kiểm tra cuối chương', { variant: 'gold', onClick: () => nav.chapterQuiz(chapterId) }),
        )
      : null,
  );

  Promise.all(chapter.lessons.map((l) => loadLesson(l.file)))
    .then((files) => {
      body.replaceWith(
        h(
          'article.lesson-body.chapter-sum',
          {},
          ...chapter.lessons.map((l, i) =>
            h(
              'section',
              {},
              h('h2', {}, h('span.lesson-id', {}, lessonNo(l.id)), l.title),
              ...renderBlocks(keyPoints(parseLesson(files[i]))),
              h('button.sum-read', { type: 'button', 'aria-label': `Đọc lại bài ${lessonNo(l.id)} ${l.title}`, onclick: () => nav.read(l.id) }, 'Đọc lại bài này'),
            ),
          ),
          formulas.length
            ? h('section', {}, h('h2', {}, 'Công thức của chương'), h('dl.sum-formulas', {}, ...formulas.flatMap((x) => [h('dt', {}, x.name), h('dd', {}, x.f)])))
            : null,
        ),
      );
      scroller.scrollTop = 0;
      update();
    })
    .catch((err) => {
      console.error(err);
      body.textContent = 'Không mở được bản tóm tắt này.';
    });
  return root;
}
