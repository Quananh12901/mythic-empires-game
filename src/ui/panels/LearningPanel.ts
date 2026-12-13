import { SUBJECT_IDS, SUBJECTS } from '../../config/learning/subjects';
import { game } from '../../core/GameContext';
import { h } from '../dom';
import { confirmDialog, openModal, type ModalHandle } from '../Modal';
import { examTab, type ExamTabView } from './learning/ExamTab';
import { lessonQuiz } from './learning/LessonQuiz';
import { lessonReader } from './learning/LessonReader';
import { lessonsTab, type LessonNav } from './learning/LessonsTab';
import { reviewTab, type TabView } from './learning/ReviewTab';

type Tab = 'lessons' | 'review' | 'exam';

/** Thẻ đang mở lần trước, giữ trong phiên. */
let lastTab: Tab = 'lessons';

/**
 * Bảng Học tập: công tắc môn, thẻ Bài học (chỉ môn có bài), Ôn tập (trả lời lấy tài nguyên)
 * và Thi thử (đề có giờ, chấm điểm thang 10).
 */
export function openLearning(): void {
  const learning = game().learning;
  let modal: ModalHandle | null = null;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  let exam: ExamTabView | null = null;
  const view = h('div.learn-view');

  const hasLessons = () => SUBJECTS[learning.subject].hasLessons;

  /** Đang thi dở thì hỏi trước khi rời; `go` chạy khi người chơi đồng ý. */
  const leaveExam = (go: () => void) => {
    if (exam?.inProgress()) {
      confirmDialog('Bỏ bài thi?', 'Bài đang làm sẽ không được chấm và không lưu lại.', 'Bỏ bài', () => {
        exam?.dispose();
        exam = null;
        go();
      }, true);
      return;
    }
    exam?.dispose();
    exam = null;
    go();
  };

  const tabBtn = (tab: Tab, label: string) => {
    const b = h('button.learn-tab', { type: 'button', role: 'tab', 'aria-selected': 'false' }, label);
    b.addEventListener('click', () => leaveExam(() => open(tab)));
    return b;
  };
  const tabs = { lessons: tabBtn('lessons', 'Bài học'), review: tabBtn('review', 'Ôn tập'), exam: tabBtn('exam', 'Thi thử') };

  const subjectBtns = SUBJECT_IDS.map((id) => {
    const b = h('button.subject-btn', { type: 'button', role: 'radio', 'aria-checked': 'false', title: SUBJECTS[id].name }, SUBJECTS[id].short);
    b.addEventListener('click', () => {
      if (learning.subject === id) return;
      leaveExam(() => {
        learning.setSubject(id);
        renderHead();
        open(lastTab);
      });
    });
    return { id, b };
  });
  const subjectBar = h('div.subject-switch', { role: 'radiogroup', 'aria-label': 'Chọn môn' }, ...subjectBtns.map((s) => s.b));
  const tabBar = h('div.learn-tabs', { role: 'tablist' }, tabs.lessons, tabs.review, tabs.exam);

  const subtitle = () => `${SUBJECTS[learning.subject].name}. ${hasLessons() ? 'Học theo bài, ôn' : 'Ôn'} câu hỏi để nhận tài nguyên, thi thử để kiểm tra`;

  const renderHead = () => {
    for (const { id, b } of subjectBtns) {
      b.classList.toggle('on', id === learning.subject);
      b.setAttribute('aria-checked', String(id === learning.subject));
    }
    tabs.lessons.hidden = !hasLessons();
    const p = modal?.panel.querySelector('.modal-head .ribbon p');
    if (p) p.textContent = subtitle();
  };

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

  const showExam = () => {
    setTab('exam');
    exam = examTab({
      subject: learning.subject,
      review: (chapter) => {
        exam?.dispose();
        exam = null;
        learning.setTopic(String(chapter));
        showReview();
      },
      scrollTop: () => {
        if (modal) modal.body.scrollTop = 0;
      },
    });
    show(exam.el, exam.onKey);
  };

  const open = (tab: Tab) => {
    if (tab === 'lessons' && !hasLessons()) tab = 'review';
    if (tab === 'lessons') nav.list();
    else if (tab === 'review') showReview();
    else showExam();
  };

  const onKey = (e: KeyboardEvent) => keyHandler?.(e);
  modal = openModal({
    title: 'Học tập',
    subtitle: subtitle(),
    className: 'modal-learn',
    beforeClose: (close) => {
      if (!exam?.inProgress()) return false;
      leaveExam(close);
      return true;
    },
    onClose: () => {
      exam?.dispose();
      document.removeEventListener('keydown', onKey);
    },
    content: () => h('div.learn', {}, h('div.learn-top', {}, subjectBar, tabBar), view),
  });
  document.addEventListener('keydown', onKey);
  renderHead();
  open(lastTab);
}
