import { lessonNo } from '../../../systems/learning/Curriculum';
import { loadFigures } from '../../../config/learning/figureFiles';
import { loadLesson } from '../../../config/learning/lessonFiles';
import { game } from '../../../core/GameContext';
import { parseLesson } from '../../../systems/learning/lessonMarkdown';
import { button } from '../../common';
import { h } from '../../dom';
import { placeFigures } from './figures/renderFigure';
import type { LessonNav } from './LessonsTab';
import { readingTools } from './Experiments';
import { renderLesson } from './renderLesson';
import { addSectionPractice } from './Flashcards';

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

/** Mở bài từ một câu sai: cuộn tới mục `section`, nút quay lại gọi `back`. */
export interface ReaderJump {
  section: string;
  sub?: string;
  practice?: boolean;
  back: () => void;
}

/** Trang đọc một bài. `scroller` là phần tử cuộn của bảng (modal-body). */
export function lessonReader(lessonId: string, nav: LessonNav, scroller: HTMLElement, jump?: ReaderJump): HTMLElement {
  const { lessons, learning } = game();
  const lesson = lessons.curriculum.lesson(lessonId)!;
  const chapter = lessons.curriculum.chapterOf(lessonId)!;
  const { bar, update } = readProgress(() => root, scroller);
  const body = h('div.lesson-loading', {}, 'Đang mở bài');
  const done = !!game().data.learning.lessons[lessonId];

  const back = button(jump ? '← Về câu vừa làm' : '← Danh sách bài', { variant: 'ghost', onClick: () => (jump ? jump.back() : nav.list()), cls: 'lesson-back' });
  const top = h('div.reader-top', {}, back, h('span.reader-chapter', {}, `Chương ${chapter.id} · ${lesson.minutes} phút đọc`), bar);
  // Mở từ câu sai thì chỉ đọc lại rồi quay về; bài có thể chưa tới lượt nên không mời làm kiểm tra ở đây.
  const end = jump
    ? h('div.reader-end', {}, h('p', {}, 'Đọc xong thì quay lại xem tiếp các câu khác.'), button('Về câu vừa làm', { variant: 'gold', onClick: jump.back }))
    : h(
    'div.reader-end',
    {},
    h('p', {}, done ? 'Bạn đã học bài này. Làm lại kiểm tra để ôn, không nhận thêm thưởng.' : 'Đọc xong rồi thì làm bài kiểm tra ngắn để mở bài sau và nhận thưởng.'),
    button('Làm bài kiểm tra', { variant: 'gold', onClick: () => nav.quiz(lessonId) }),
  );
  const root: HTMLElement = h('div.lesson-reader', { tabindex: '-1' }, top, h('h2.lesson-title', {}, `${lessonNo(lesson.id)} ${lesson.title}`), body, end);

  // Hình hỏng thì bài vẫn đọc được.
  const figures = loadFigures(learning.subject, lessonId).catch((err) => {
    console.error(err);
    return [];
  });
  Promise.all([loadLesson(lesson.file), figures])
    .then(([md, figs]) => {
      if (!root.isConnected) return;
      const doc = parseLesson(md);
      const article = renderLesson(doc);
      placeFigures(article, figs);
      readingTools(lessonId, article, top, scroller);
      if (!jump?.practice) addSectionPractice(article, lessonId, nav.start);
      body.replaceWith(article);
      scroller.scrollTop = 0;
      let head = jump && [...article.querySelectorAll('h2')].find((x) => x.textContent === jump.section);
      if (head && jump?.sub) {
        for (let el = head.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) {
          if (el.tagName === 'H3' && el.textContent === jump.sub) { head = el as HTMLHeadingElement; break; }
        }
      }
      if (head) {
        head.classList.add('is-jump');
        head.before(h('div.jump-note', {}, jump?.practice ? 'Nội dung của thẻ đang ôn' : 'Phần này nói về câu bạn vừa sai'));
        scroller.scrollTop += head.previousElementSibling!.getBoundingClientRect().top - top.getBoundingClientRect().bottom - 12;
      }
      update();
    })
    .catch((err) => {
      console.error(err);
      body.textContent = 'Không mở được bài này.';
    });
  return root;
}
