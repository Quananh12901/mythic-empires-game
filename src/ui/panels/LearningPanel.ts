import { game } from '../../core/GameContext';
import { h } from '../dom';
import { openModal, type ModalHandle } from '../Modal';
import { lessonQuiz } from './learning/LessonQuiz';
import { lessonReader } from './learning/LessonReader';
import { lessonsTab, type LessonNav } from './learning/LessonsTab';
import { reviewTab, type TabView } from './learning/ReviewTab';

type Tab = 'lessons' | 'review';

/** Thẻ đang mở lần trước, giữ trong phiên. */
let lastTab: Tab = 'lessons';

/** Bảng Học tập: thẻ Bài học (đọc bài, kiểm tra) và thẻ Ôn tập (trả lời câu hỏi lấy tài nguyên). */
export function openLearning(): void {
  let modal: ModalHandle | null = null;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  const view = h('div.learn-view');
  const tabBtn = (tab: Tab, label: string) => {
    const b = h('button.learn-tab', { type: 'button', role: 'tab', 'aria-selected': 'false' }, label);
    b.addEventListener('click', () => (tab === 'lessons' ? nav.list() : showReview()));
    return b;
  };
  const tabs = { lessons: tabBtn('lessons', 'Bài học'), review: tabBtn('review', 'Ôn tập') };
  const tabBar = h('div.learn-tabs', { role: 'tablist' }, tabs.lessons, tabs.review);

  const setTab = (tab: Tab, reading = false) => {
    lastTab = tab;
    for (const [k, b] of Object.entries(tabs)) {
      b.classList.toggle('on', k === tab);
      b.setAttribute('aria-selected', String(k === tab));
    }
    modal?.panel.classList.toggle('reading', reading);
  };

  const show = (el: HTMLElement, onKey: TabView['onKey'] | null = null) => {
    keyHandler = onKey;
    view.replaceChildren(el);
    if (modal) modal.body.scrollTop = 0;
  };

  const nav: LessonNav = {
    list: () => {
      setTab('lessons');
      show(lessonsTab(nav));
    },
    read: (id) => {
      setTab('lessons', true);
      show(lessonReader(id, nav, modal!.body));
    },
    quiz: (id) => {
      setTab('lessons', true);
      const q = lessonQuiz({ kind: 'lesson', lessonId: id }, nav);
      show(q.el, q.onKey);
    },
    chapterQuiz: (id) => {
      setTab('lessons', true);
      const q = lessonQuiz({ kind: 'chapter', chapterId: id }, nav);
      show(q.el, q.onKey);
    },
  };

  const showReview = () => {
    setTab('review');
    const r = reviewTab();
    show(r.el, r.onKey);
  };

  const onKey = (e: KeyboardEvent) => keyHandler?.(e);
  modal = openModal({
    title: 'Học tập',
    subtitle: `${game().learning.providerLabel}. Học theo bài, ôn câu hỏi để nhận tài nguyên`,
    className: 'modal-learn',
    onClose: () => document.removeEventListener('keydown', onKey),
    content: () => h('div.learn', {}, tabBar, view),
  });
  document.addEventListener('keydown', onKey);
  if (lastTab === 'review') showReview();
  else nav.list();
}
