import { bus } from '../../../core/EventBus';
import { game } from '../../../core/GameContext';
import { lessonNo } from '../../../systems/learning/Curriculum';
import {
  practiceAnswer, practiceChoices, scheduleCard, shuffled, toggleStar,
  type PracticeMode, type Rating, type RecallCard,
} from '../../../systems/learning/recall';
import { button } from '../../common';
import { h, icon } from '../../dom';
import type { OpenRef } from './lessonLink';
import type { TabView } from './ReviewTab';

function interval(due: number, now: number) {
  const minutes = Math.ceil((due - now) / 60_000);
  if (minutes < 60) return minutes + ' phút';
  if (minutes < 1440) return Math.ceil(minutes / 60) + ' giờ';
  return Math.ceil(minutes / 1440) + ' ngày';
}

export function practiceRound(initial: PracticeMode, original: RecallCard[], back: () => void, openRef: OpenRef, inLesson: boolean): TabView {
  const progress = game().data.learning.cards;
  const root = h('div.fc-round', { tabindex: '-1' });
  const backLabel = inLesson ? 'Về bài học' : 'Về bộ thẻ';
  let mode = initial;
  let deck = original;
  let index = 0;
  let missed: RecallCard[] = [];
  let keys: HTMLButtonElement[] = [];
  const reset = (kind: PracticeMode, cards: RecallCard[]) => {
    mode = kind;
    deck = shuffled(cards);
    index = 0;
    missed = [];
    draw();
  };

  const finish = () => {
    keys = [];
    const quiz = mode === 'quiz';
    const total = deck.length;
    const good = total - missed.length;
    root.replaceChildren(h('div.fc-end', {},
      icon(quiz ? 'target' : 'book'),
      h('h3', {}, quiz ? `Đúng ${good}/${total} câu` : `Đã ôn ${total} thẻ`),
      h('p', {}, quiz
        ? missed.length ? `Còn ${missed.length} câu sai. Bạn có thể làm lại riêng những câu này.` : 'Bạn đã trả lời đúng tất cả các câu trong lượt này.'
        : missed.length ? `Còn ${missed.length} thẻ chưa nhớ. Ôn lại ngay hoặc trở lại sau 10 phút.` : 'Lịch ôn đã cập nhật theo mức nhớ bạn vừa chọn.'),
      h('div.fc-controls', {},
        missed.length ? button(quiz ? 'Làm lại câu sai' : 'Ôn thẻ chưa nhớ', { onClick: () => reset(mode, missed) }) : null,
        button(quiz ? 'Làm lại cả lượt' : 'Trắc nghiệm các thẻ này', { variant: missed.length ? 'ghost' : 'gold', onClick: () => reset('quiz', quiz ? original : deck) }),
        button(quiz ? 'Ôn bằng flashcard' : 'Lật thẻ lại', { variant: 'ghost', onClick: () => reset('cards', deck) }),
        button(backLabel, { variant: 'ghost', onClick: back }))));
    focusTop();
  };
  const focusTop = () => {
    root.closest('.modal-body')?.scrollTo(0, 0);
    root.focus({ preventScroll: true });
  };
  const draw = () => {
    if (index >= deck.length) return finish();
    const card = deck[index];
    const q = card.question;
    const quiz = mode === 'quiz';
    const { choices, answer } = practiceChoices(q);
    const name = quiz ? 'Câu' : 'Thẻ';
    const next = () => { index++; draw(); };
    const star = h('button.fc-star', { type: 'button', onclick: () => {
      toggleStar(progress, q.id);
      bus.emit('learning:changed');
      syncStar();
    } });
    const syncStar = () => {
      const marked = !!progress[q.id]?.starred;
      star.setAttribute('aria-pressed', String(marked));
      star.setAttribute('aria-label', marked ? 'Bỏ ghim thẻ' : 'Ghim thẻ');
      star.title = star.getAttribute('aria-label')!;
      star.textContent = marked ? '★' : '☆';
    };
    syncStar();
    const prompt = h('div.fc-prompt', {}, q.q);
    const face = h('div.fc-face', {},
      h('div.fc-meta', {}, h('span', {}, `Chương ${card.chapter} · Bài ${lessonNo(card.lessonId)}`), star),
      prompt);
    const controls = h('div.fc-controls');
    const feedback = h('div.fc-feedback', { 'aria-live': 'polite' });
    const choicesEl = h('div.answers.is-text.is-long');
    const read = h('button.fc-read', { type: 'button', onclick: () => openRef(card) },
      icon('book'), h('span', {}, 'Đọc lại mục · ' + (card.sub ?? card.section)));
    const explanation = () => h('div.fc-explanation', {},
      h('strong', {}, choices[answer]), q.explain ? h('p', {}, q.explain) : null);
    root.replaceChildren(
      h('div.reader-top', {}, button('← ' + backLabel, { variant: 'ghost', onClick: back, cls: 'lesson-back' }),
        h('strong', {}, `${name} ${index + 1}/${deck.length}`),
        h('div.fc-meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${100 * (index + 1) / deck.length}%` }))),
      face, choicesEl, feedback, controls);
    root.classList.toggle('is-quiz', quiz);
    const pick = (i: number) => {
      if (keys[i]?.disabled || !choicesEl.isConnected) return;
      const correct = i === answer;
      if (!correct) missed.push(card);
      progress[q.id] = practiceAnswer(progress[q.id], correct, Date.now());
      bus.emit('learning:changed');
      keys.forEach((b, k) => {
        b.disabled = true;
        if (k === answer) b.classList.add('is-correct');
        else if (k === i) b.classList.add('is-wrong');
      });
      keys = [];
      const proceed = button(index === deck.length - 1 ? 'Xem kết quả' : 'Câu tiếp theo', { onClick: next });
      feedback.classList.add(correct ? 'right' : 'wrong');
      feedback.append(h('b', {}, correct ? 'Chính xác' : 'Chưa đúng · Đáp án đúng'), explanation(), read);
      controls.append(proceed);
      proceed.focus({ preventScroll: true });
      controls.scrollIntoView({ block: 'nearest' });
    };

    if (quiz) {
      keys = choices.map((option, i) => h('button.answer', { type: 'button', onclick: () => pick(i) },
        h('span.key', {}, i + 1), h('span.val', {}, option)));
      choicesEl.append(...keys);
      focusTop();
      return;
    }
    const hint = h('details.fc-hint', {},
      h('summary', {}, 'Xem gợi ý'), h('ol', { type: 'A' }, ...choices.map(c => h('li', {}, c))));
    const flip = () => {
      if (face.classList.contains('revealed')) return;
      face.classList.add('revealed');
      hint.remove();
      face.append(explanation());
      const now = Date.now();
      const rate = (rating: Rating, label: string) => {
        const due = scheduleCard(progress[q.id], rating, now).due!;
        return h('button.fc-rate', { type: 'button', class: rating, onclick: () => {
          if (!face.isConnected) return;
          if (rating === 'again') missed.push(card);
          progress[q.id] = scheduleCard(progress[q.id], rating, Date.now());
          bus.emit('learning:changed');
          next();
        } }, label, h('small', {}, interval(due, now)));
      };
      keys = [rate('again', 'Chưa nhớ'), rate('hard', 'Chưa chắc'), rate('good', 'Đã nhớ')];
      controls.replaceChildren(...keys);
      controls.classList.add('ratings');
      root.append(read);
      focusTop();
    };
    const reveal = button('Lật thẻ', { onClick: flip, cls: 'fc-flip' });
    face.addEventListener('click', e => {
      if (!(e.target as Element).closest('button, details') && !window.getSelection()?.toString()) flip();
    });
    keys = [];
    // Một số đề cần thấy các phương án mới hiểu được câu hỏi.
    if (choices.length > 2 && (q.fixedOrder || /(?:sau đây|dưới đây|phát biểu nào|nhận định nào|phương án nào|câu nào)/i.test(q.q))) hint.open = true;
    face.append(hint);
    controls.append(reveal);
    focusTop();
    reveal.focus({ preventScroll: true });
  };

  draw();
  return { el: root, onKey: e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !root.isConnected || root.closest('[hidden]')) return;
    if (/^[1-4]$/.test(e.key)) keys[Number(e.key) - 1]?.click();
    if (e.key === ' ' && !((e.target as Element)?.closest?.('button, summary, select, input'))) {
      const flip = root.querySelector<HTMLButtonElement>('.fc-flip');
      if (flip) { e.preventDefault(); flip.click(); }
    }
  } };
}
