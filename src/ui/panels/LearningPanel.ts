import { fightSettings } from '../../battle/fightSettings';
import { SUBJECT_IDS, SUBJECTS } from '../../config/learning/subjects';
import { game } from '../../core/GameContext';
import type { DrillKind } from '../../core/types';
import { h } from '../dom';
import { confirmDialog, openModal, type ModalHandle } from '../Modal';
import { examTab, type ExamTabView } from './learning/ExamTab';
import { chapterSummary } from './learning/ChapterSummary';
import { lessonQuiz } from './learning/LessonQuiz';
import { lessonReader } from './learning/LessonReader';
import { drillTab } from './learning/DrillTab';
import { flashcardsTab, type StartPractice } from './learning/Flashcards';
import { practiceRound } from './learning/PracticeRound';
import type { OpenRef } from './learning/lessonLink';
import { lessonsTab, type LessonNav } from './learning/LessonsTab';
import { reviewTab, type TabView } from './learning/ReviewTab';

type Tab = 'lessons' | 'cards' | 'review' | 'exam' | DrillKind;

/** Thẻ đang mở lần trước, giữ trong phiên. */
let lastTab: Tab = 'lessons';

/**
 * Bảng Học tập: công tắc môn, Bài học, Flashcard, Ôn tập (trả lời lấy tài nguyên),
 * Thi thử (đề có giờ, chấm điểm thang 10) và hai thẻ làm hết từng chương là Đề LMS và Tính toán (chỉ môn có dữ liệu).
 */
export function openLearning(initialTab?: Tab): void {
  const learning = game().learning;
  let modal: ModalHandle | null = null;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;
  let exam: ExamTabView | null = null;
  const view = h('div.learn-view');

  const hasLessons = () => SUBJECTS[learning.subject].hasLessons;

  const hasDrill = (kind: DrillKind) => game().drills.chapters(kind, learning.subject).length > 0;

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
  const tabs = { lessons: tabBtn('lessons', 'Bài học'), cards: tabBtn('cards', 'Flashcard'), review: tabBtn('review', 'Ôn tập'), exam: tabBtn('exam', 'Thi thử'), lms: tabBtn('lms', 'Đề LMS'), calc: tabBtn('calc', 'Tính toán') };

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
  const tabBar = h('div.learn-tabs', { role: 'tablist' }, ...Object.values(tabs));

  const subtitle = () => SUBJECTS[learning.subject].name;

  const renderHead = () => {
    if (modal) modal.panel.dataset.subject = learning.subject;
    for (const { id, b } of subjectBtns) {
      b.classList.toggle('on', id === learning.subject);
      b.setAttribute('aria-checked', String(id === learning.subject));
    }
    tabs.lessons.hidden = !hasLessons();
    tabs.lms.hidden = !hasDrill('lms');
    tabs.calc.hidden = !hasDrill('calc');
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

  /** Giữ trang trước trong DOM để bảo toàn mô hình 3D, câu đang làm và vị trí đọc. */
  const push = (make: (back: () => void) => { el: HTMLElement; onKey?: TabView['onKey'] }) => {
    const kept = view.lastElementChild as HTMLElement;
    const opener = document.activeElement as HTMLElement | null;
    const keptKey = keyHandler;
    const top = modal!.body.scrollTop;
    const wasReading = modal!.panel.classList.contains('reading');
    const back = () => {
      page.el.remove();
      kept.hidden = false;
      modal!.panel.classList.toggle('reading', wasReading);
      keyHandler = keptKey;
      modal!.body.scrollTop = top;
      opener?.focus({ preventScroll: true });
    };
    kept.hidden = true;
    modal!.panel.classList.add('reading');
    const page = make(back);
    view.append(page.el);
    keyHandler = page.onKey ?? null;
    modal!.body.scrollTop = 0;
    (page.el.querySelector<HTMLButtonElement>('.fc-flip') ?? page.el).focus({ preventScroll: true });
  };

  const openRef: OpenRef = (ref) => {
    const practice = view.lastElementChild?.classList.contains('fc-round');
    push(back => ({ el: lessonReader(ref.lessonId, nav, modal!.body, { ...ref, back, practice }) }));
  };

  const start: StartPractice = (mode, cards, refresh) => {
    if (!cards.length) return;
    const inLesson = view.lastElementChild?.classList.contains('lesson-reader') ?? false;
    push(back => practiceRound(mode, cards, () => { refresh(); back(); }, openRef, inLesson));
  };

  const nav: LessonNav = {
    start,
    cards: () => open('cards'),
    openRef,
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
    summary: (id) => {
      setTab('lessons', true);
      show(chapterSummary(id, nav, modal!.body));
    },
  };

  const showReview = () => {
    setTab('review');
    const r = reviewTab(() => modal?.close(), openRef);
    show(r.el, r.onKey);
  };

  const showExam = () => {
    setTab('exam');
    exam = examTab({
      openRef,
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

  const showDrill = (kind: DrillKind) => {
    setTab(kind);
    const d = drillTab({
      openRef,
      kind,
      subject: learning.subject,
      scrollTop: () => {
        if (modal) modal.body.scrollTop = 0;
      },
    });
    show(d.el, d.onKey);
  };

  const open = (tab: Tab) => {
    if ((tab === 'lms' || tab === 'calc') && !hasDrill(tab)) tab = 'lessons';
    if (tab === 'lessons' && !hasLessons()) tab = 'review';
    if (tab === 'lessons') nav.list();
    else if (tab === 'cards') {
      setTab('cards');
      show(flashcardsTab(start));
    }
    else if (tab === 'review') showReview();
    else if (tab === 'lms' || tab === 'calc') showDrill(tab);
    else showExam();
  };

  const onKey = (e: KeyboardEvent) => keyHandler?.(e);
  modal = openModal({
    title: 'Học tập',
    subtitle: subtitle(),
    className: fightSettings().reducedFx ? 'modal-learn calm' : 'modal-learn',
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
  open(initialTab ?? lastTab);
}
