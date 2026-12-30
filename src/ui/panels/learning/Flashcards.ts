import { recallDeck } from '../../../config/learning/recallDeck';
import { game } from '../../../core/GameContext';
import { lessonNo } from '../../../systems/learning/Curriculum';
import { cardGroups, sectionCards, shuffled, type PracticeMode, type RecallCard } from '../../../systems/learning/recall';
import { button } from '../../common';
import { h, icon } from '../../dom';

export type StartPractice = (mode: PracticeMode, deck: RecallCard[], refresh: () => void) => void;

const BATCH = 10;

export function flashcardsTab(start: StartPractice): HTMLElement {
  const { learning, lessons, data } = game();
  const chapters = lessons.curriculum.chapters();
  const deck = recallDeck(learning.subject);
  const progress = data.learning.cards;
  const chapter = h('select', { 'aria-label': 'Chọn chương' }, h('option', { value: '' }, 'Tất cả chương'),
    ...chapters.map(c => h('option', { value: c.id }, `Chương ${c.id}. ${c.title}`)));
  const lesson = h('select', { 'aria-label': 'Chọn bài' });
  const content = h('div.fc-library');
  const draw = () => {
    const scope = deck.filter(c => (!chapter.value || c.chapter === +chapter.value) && (!lesson.value || c.lessonId === lesson.value));
    const now = Date.now();
    const { due, fresh, wrong, starred, next, scheduled } = cardGroups(scope, progress, now);
    const run = (mode: PracticeMode, cards: RecallCard[]) => start(mode, cards, draw);
    const count = scope.length - fresh.length;
    const label = due.length ? `${due.length} thẻ đến hạn` : fresh.length ? 'Học thẻ mới' : 'Đã ôn hết thẻ đến hạn';
    const tip = due.length ? 'Ôn thẻ đến hạn trước, rồi học tiếp thẻ mới.' : fresh.length
      ? 'Thử trả lời trước khi lật thẻ. Chọn mức nhớ để hẹn lần ôn sau.'
      : 'Lần ôn tiếp theo vào ' + new Date(next).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) + '.';
    const action = (title: string, note: string, cards: RecallCard[], glyph: 'undo' | 'target' | 'layout', mode: PracticeMode) =>
      h('button.fc-row', { type: 'button', disabled: !cards.length, onclick: () => run(mode, shuffled(cards).slice(0, BATCH)) },
        icon(glyph), h('span', {}, h('b', {}, title), h('small', {}, note)), h('strong', {}, cards.length), h('span', {}, '›'));
    content.replaceChildren(
      h('div.fc-banner', {},
        h('small', {}, `Đã lên lịch ${count}/${scope.length} thẻ`), h('h3', {}, label), h('p', {}, tip),
        scheduled.length
          ? button(`Bắt đầu · ${Math.min(BATCH, scheduled.length)} thẻ`, { onClick: () => {
            // Tính lại ngày hẹn nếu để bảng mở lâu.
            run('cards', cardGroups(scope, progress, Date.now()).scheduled.slice(0, BATCH));
          } })
          : button('Ôn trộn thẻ', { onClick: () => run('cards', shuffled(scope).slice(0, BATCH)) })),
      h('div.fc-actions', {},
        action('Làm lại câu sai', 'Ôn riêng câu sai từ các lượt luyện và kiểm tra', wrong, 'undo', 'quiz'),
        action('Thẻ đã ghim', 'Ôn các thẻ bạn đã đánh dấu sao', starred, 'layout', 'cards'),
        action('Trắc nghiệm nhanh', 'Trộn tối đa 10 câu trong phần đã chọn', scope, 'target', 'quiz')),
    );
  };
  const updateLessons = () => {
    const pool = chapters.filter(c => !chapter.value || c.id === +chapter.value).flatMap(c => c.lessons);
    lesson.replaceChildren(h('option', { value: '' }, 'Tất cả bài'),
      ...pool.map(l => h('option', { value: l.id }, lessonNo(l.id) + ' · ' + l.title)));
    draw();
  };
  lesson.onchange = draw;
  chapter.onchange = updateLessons;
  updateLessons();
  return h('div.fc-home', {}, h('div.fc-filters', {}, chapter, lesson), content);
}

/** Đặt nút sau nội dung từng mục. Mục chính gom cả các mục nhỏ bên trong. */
export function addSectionPractice(article: HTMLElement, lessonId: string, start: StartPractice) {
  const { data, learning } = game();
  const deck = recallDeck(learning.subject).filter(c => c.lessonId === lessonId);
  const heads = [...article.querySelectorAll<HTMLElement>(':scope > h2, :scope > h3')];
  const end = article.querySelector(':scope > .lbox.nho, :scope > .lesson-source');
  let section = '';
  const updates: (() => void)[] = [];
  const refresh = () => updates.forEach(fn => fn());
  heads.forEach((head, i) => {
    const title = head.textContent!;
    const small = head.tagName === 'H3';
    if (!small) section = title;
    const cards = sectionCards(deck, { lessonId, section, sub: small ? title : undefined });
    if (!cards.length) return;
    const info = h('span');
    const quiz = h('button', { type: 'button', onclick: () => start('quiz', shuffled(cards), refresh) });
    const flash = h('button', { type: 'button', onclick: () => start('cards', shuffled(cards), refresh) }, 'Flashcard');
    const group = h('div.fc-section', { class: small ? 'minor' : undefined, role: 'group', 'aria-label': 'Ôn ' + title },
      info, flash, quiz);
    updates.push(() => {
      const progress = data.learning.cards;
      const right = cards.filter(c => progress[c.question.id]?.correct).length;
      const missed = cards.filter(c => progress[c.question.id]?.correct === false).length;
      const attempted = right + missed > 0;
      const text = attempted ? `${right}/${cards.length} đúng` : `${cards.length} câu`;
      info.textContent = small ? text : `Ôn mục · ${text}`;
      info.classList.toggle('perfect', right === cards.length);
      quiz.textContent = attempted ? 'Làm lại' : 'Trắc nghiệm';
    });
    const stop = heads.slice(i + 1).find(el => small || el.tagName === 'H2') ?? end;
    if (small && stop?.previousElementSibling?.matches('.fc-section:not(.minor)')) stop.previousElementSibling.before(group);
    else if (stop) stop.before(group);
    else article.append(group);
  });
  refresh();
}
