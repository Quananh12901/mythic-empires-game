import { lessonRef, type LessonRef } from '../../../config/learning/lessonRefs';
import { game } from '../../../core/GameContext';
import { lessonNo } from '../../../systems/learning/Curriculum';
import { h, icon } from '../../dom';

/** Mở bài học đúng mục, đọc xong quay lại đúng màn đang xem. */
export type OpenRef = (ref: LessonRef) => void;

/** Nút "Xem lại bài ..." dưới một câu sai. `null` nếu câu không gắn với bài nào. */
export function lessonLink(sourceId: string | undefined, open: OpenRef): HTMLButtonElement | null {
  const ref = lessonRef(sourceId);
  const cur = game().lessons.curriculum;
  if (!ref || !cur.hasContent(ref.lessonId)) return null;
  const section = ref.section.replace(/^\d+\.\s+/, '');
  return h(
    'button.lesson-link',
    { type: 'button', onclick: () => open(ref) },
    icon('book'),
    h('span', {}, h('b', {}, `Xem lại bài ${lessonNo(ref.lessonId)}`), h('small', {}, section)),
  );
}
