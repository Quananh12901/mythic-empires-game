import { lessonNo } from '../../../systems/learning/Curriculum';
import { loadLesson } from '../../../config/learning/lessonFiles';
import { game } from '../../../core/GameContext';
import { parseLesson } from '../../../systems/learning/lessonMarkdown';
import { button } from '../../common';
import { h } from '../../dom';
import type { LessonNav } from './LessonsTab';
import { renderLesson } from './renderLesson';

/** Vạch cho biết đã đọc tới đâu. Tự gỡ khi `root` bị thay. Gọi `update` khi nội dung vừa hiện ra. */
export function readProgress(root: () => HTMLElement, scroller: HTMLElement): { bar: HTMLElement; update: () => void } {
  const fill = h('span');
  const update = () => {
    const max = scroller.scrollHeight - scroller.clientHeight;
    fill.style.width = `${max > 0 ? Math.min(100, (scroller.scrollTop / max) * 100) : 100}%`;
  };
  scroller.addEventListener('scroll', update, { passive: true });
  new MutationObserver((_, obs) => {
    if (root().isConnected) return;
    scroller.removeEventListener('scroll', update);
    obs.disconnect();
  }).observe(scroller, { childList: true, subtree: true });
  return { bar: h('div.read-progress', { 'aria-hidden': 'true' }, fill), update };
}

/** Trang đọc một bài. `scroller` là phần tử cuộn của bảng (modal-body). */
export function lessonReader(lessonId: string, nav: LessonNav, scroller: HTMLElement): HTMLElement {
  const { lessons } = game();
  const lesson = lessons.curriculum.lesson(lessonId)!;
  const chapter = lessons.curriculum.chapterOf(lessonId)!;
  const { bar, update } = readProgress(() => root, scroller);
  const body = h('div.lesson-loading', {}, 'Đang mở bài');
  const done = !!game().data.learning.lessons[lessonId];

  const back = button('← Danh sách bài', { variant: 'ghost', onClick: () => nav.list(), cls: 'lesson-back' });
  const top = h('div.reader-top', {}, back, h('span.reader-chapter', {}, `Chương ${chapter.id} · ${lesson.minutes} phút đọc`), bar);
  const end = h(
    'div.reader-end',
    {},
    h('p', {}, done ? 'Bạn đã học bài này. Làm lại kiểm tra để ôn, không nhận thêm thưởng.' : 'Đọc xong rồi thì làm bài kiểm tra ngắn để mở bài sau và nhận thưởng.'),
    button('Làm bài kiểm tra', { variant: 'gold', onClick: () => nav.quiz(lessonId) }),
  );
  const root: HTMLElement = h('div.lesson-reader', {}, top, h('h2.lesson-title', {}, `${lessonNo(lesson.id)} ${lesson.title}`), body, end);

  loadLesson(lesson.file)
    .then((md) => {
      const doc = parseLesson(md);
      body.replaceWith(renderLesson(doc));
      scroller.scrollTop = 0;
      update();
    })
    .catch((err) => {
      console.error(err);
      body.textContent = 'Không mở được bài này.';
    });
  return root;
}
