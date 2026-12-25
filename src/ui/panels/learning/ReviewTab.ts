import { sfx } from '../../../audio/Sfx';
import { fightSettings } from '../../../battle/fightSettings';
import { HEROES } from '../../../config/heroes';
import { game } from '../../../core/GameContext';
import { LEARNED_TOPIC } from '../../../systems/learning/QuestionBankProvider';
import type { LearningQuestion } from '../../../systems/learning/types';
import { ReviewRound, ROUND_SIZE } from '../../../systems/learning/ReviewRound';
import { button, resourceIcon, rewardRow } from '../../common';
import { h } from '../../dom';
import { openHeroes } from '../HeroPanel';
import { lessonLink, type OpenRef } from './lessonLink';
import { answerSheet, flyRewards, progressBars, progressNow, revealAnswer, scoreBoard } from './AnswerSheet';

const DIFFICULTY = { 1: 'Dễ', 2: 'Vừa', 3: 'Khó' } as const;

/** Lời khen theo chuỗi đúng. */
const praise = (streak: number) => (streak < 2 ? 'Chính xác!' : `Đúng ${streak} câu liền!`);

/** Lần đầu mở Ôn tập trong phiên: có bài đã học thì chọn sẵn "Bài đã học". */
let autoTopicDone = false;

export interface TabView {
  el: HTMLElement;
  onKey: (e: KeyboardEvent) => void;
}

/** Thẻ Ôn tập: trả lời câu hỏi để nhận tài nguyên. */
export function reviewTab(close: () => void, openRef: OpenRef): TabView {
  const ctx = game();
  const learning = ctx.learning;
  let question: LearningQuestion | null = null;
  let answered = false;
  let busy = false;
  let round = new ReviewRound();
  let inSummary = false;
  const calm = fightSettings().reducedFx;
  /** Tiến độ lúc bắt đầu lượt, để bảng tổng kết cho thấy cả lượt đi được bao xa. */
  let start = progressNow();
  const progress = h('div.qz-pips', { 'aria-live': 'polite' });
  const paintProgress = () => {
    const at = Math.min(ROUND_SIZE, round.answers.length + (answered ? 0 : 1));
    progress.replaceChildren(
      h('strong', {}, `Câu ${at}/${ROUND_SIZE}`),
      ...Array.from({ length: ROUND_SIZE }, (_, i) => {
        const answer = round.answers[i];
        return h('i', { class: answer ? (answer.correct ? 'right' : 'wrong') : i === at - 1 ? 'now' : undefined });
      }),
    );
  };

  const statsEl = h('div.qz-stats');
  const card = h('div.question-card');
  const answers = h('div.answers');
  const footer = h('div.qz-foot');
  const preview = h('div.qz-prize');
  const topicsEl = h('div.learn-topics', { role: 'radiogroup', 'aria-label': 'Chọn chương' });

  /** Hàng nút chọn chương. Chỉ hiện khi nguồn câu hỏi có chia chương. */
  const renderTopics = () => {
    const list = learning.topics();
    if (!list.length) {
      topicsEl.replaceChildren();
      return;
    }
    const current = learning.currentTopic;
    const chip = (id: string | null, label: string, title: string) => {
      const on = current === id;
      const b = h('button.topic-chip', { type: 'button', role: 'radio', 'aria-checked': String(on), title, class: on ? 'on' : undefined }, label);
      b.addEventListener('click', () => {
        if (busy || round.complete || learning.currentTopic === id) return;
        learning.setTopic(id);
        renderTopics();
        void load();
      });
      return b;
    };
    const total = list.reduce((s, t) => (t.id === LEARNED_TOPIC ? s : s + t.count), 0);
    topicsEl.replaceChildren(chip(null, 'Tất cả', `Tất cả ${total} câu`), ...list.map((t) => chip(t.id, t.label, `${t.title} (${t.count} câu)`)));
  };

  const renderStats = () => {
    const s = learning.stats;
    const rate = s.answered ? Math.round((s.correct / s.answered) * 100) : 0;
    // Mỗi câu đúng liền nhau cộng 5% thưởng cho câu sau, tối đa 25% (LearningService.preview).
    const bonus = Math.min(5, s.streak) * 5;
    statsEl.replaceChildren(
      h('span.qz-rate', {}, `Đúng ${s.correct}/${s.answered} (${rate}%)`),
      h('span', {}, `Kỷ lục ${s.bestStreak}`),
      h(
        'span.qz-streak',
        { class: s.streak >= 2 ? 'hot' : undefined, title: 'Mỗi câu đúng liền nhau cộng 5% thưởng, tối đa 25%' },
        h('img', { src: 'assets/result/torch.webp', alt: '', draggable: 'false' }),
        h('b', {}, `Chuỗi ${s.streak}`),
        bonus ? h('em', {}, `+${bonus}%`) : null,
      ),
    );
  };

  const renderPreview = () => {
    if (!question) return;
    const p = learning.preview(question.difficulty);
    preview.replaceChildren(
      h('span', {}, 'Đúng thì nhận'),
      rewardRow(p.resources),
      h('span.qz-xp', {}, `+${p.heroXp} XP tướng`),
      p.bonuses.length ? h('small', {}, p.bonuses.map((b) => `${b.label} +${b.percent}%`).join(', ')) : '',
    );
  };

  const showSummary = () => {
    inSummary = true;
    const missed = round.answers.filter((a) => !a.correct);
    const stars = round.correct === ROUND_SIZE ? 3 : round.correct >= 3 ? 2 : round.correct ? 1 : 0;
    const again = button('Ôn tiếp 5 câu', { variant: 'gold', onClick: restart });
    const hero = start.hero;
    const grow = game().heroes.check(hero).ok
      ? button(`Nâng cấp ${HEROES[hero].name}`, {
          variant: 'green',
          onClick: () => {
            close();
            openHeroes(hero);
          },
        })
      : null;
    el.replaceChildren(
      scoreBoard({
        stars,
        title: missed.length ? `Đúng ${round.correct}/${ROUND_SIZE} câu` : 'Đúng cả 5 câu!',
        sub: round.correct ? undefined : 'Xem lại lời giải bên dưới rồi thử lượt mới nhé.',
        resources: round.correct ? round.resources : undefined,
        bars: progressBars(start, round),
        actions: [button('Về làng', { variant: 'ghost', onClick: close }), grow, again],
        note: round.resources.knowledge ? h('p.learn-note', {}, resourceIcon('knowledge', 'note-icon'), 'Tri thức dùng để hoàn thành ngay công trình đang xây.') : null,
      }),
      ...(missed.length
        ? [
            h(
              'section.qz-missed',
              {},
              h('h4', {}, 'Câu cần xem lại'),
              ...missed.map((item) => h('details', {}, h('summary', {}, item.prompt), h('strong', {}, item.answer), item.explanation ? h('p', {}, item.explanation) : null, lessonLink(item.sourceId, openRef))),
            ),
          ]
        : []),
    );
    again.focus({ preventScroll: true });
    el.closest('.modal-body')?.scrollTo(0, 0);
  };

  const restart = () => {
    inSummary = false;
    round = new ReviewRound();
    start = progressNow();
    renderTopics();
    el.replaceChildren(...parts);
    void load();
  };

  const advance = () => {
    if (busy) return;
    if (inSummary) restart();
    else if (round.complete) showSummary();
    else void load();
  };

  const load = async () => {
    if (busy) return;
    question = null;
    busy = true;
    answered = false;
    paintProgress();
    card.classList.remove('correct', 'wrong');
    answers.classList.remove('done');
    answers.replaceChildren(h('div.loading-dots', {}, 'Đang tải câu hỏi'));
    footer.replaceChildren();
    try {
      question = await learning.next();
    } catch (err) {
      console.error(err);
      card.replaceChildren(h('strong', {}, 'Không tải được câu hỏi.'));
      answers.replaceChildren(button('Thử lại', { onClick: () => void load() }));
      busy = false;
      return;
    }
    const q = question;
    // câu chữ dài (lý thuyết) dùng cỡ chữ đọc được, câu toán ngắn giữ chữ to
    const longChoices = q.choices.some((c) => c.length > 18);
    const long = longChoices || q.prompt.length > 28;
    card.classList.toggle('is-long', long);
    answers.classList.toggle('is-text', long);
    answers.classList.toggle('is-long', longChoices);
    card.replaceChildren(
      h('div.q-tags', {}, h('span.chip', {}, q.subject), h('span.q-topic', {}, q.topic ?? ''), h('span.chip', { class: `diff-${q.difficulty}` }, DIFFICULTY[q.difficulty])),
      h('div.q-prompt', {}, q.prompt),
    );
    answers.replaceChildren(
      ...q.choices.map((c, i) => {
        const b = h('button.answer', { type: 'button' }, h('span.key', {}, String(i + 1)), h('span.val', {}, c));
        b.addEventListener('click', () => choose(i));
        return b;
      }),
    );
    renderPreview();
    footer.replaceChildren(preview);
    if (!calm) card.animate?.([{ opacity: 0, transform: 'translateX(12px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    el.closest('.modal-body')?.scrollTo(0, 0);
    busy = false;
  };

  const choose = async (index: number) => {
    if (!question || answered || busy) return;
    busy = true;
    answered = true;
    const btns = [...answers.querySelectorAll<HTMLButtonElement>('.answer')];
    btns.forEach((b) => (b.disabled = true));
    const before = progressNow();
    try {
      const out = await learning.answer(question, index);
      round.record(question, out);
      if (round.complete) topicsEl.querySelectorAll('button').forEach(b => b.disabled = true);
      paintProgress();
      if (out.result.correct) sfx.correct(learning.stats.streak);
      else sfx.wrong();
      btns[out.result.correctIndex]?.classList.add('is-correct');
      if (!out.result.correct) btns[index]?.classList.add('is-wrong');
      card.classList.add(out.result.correct ? 'correct' : 'wrong');
      answers.classList.add('done');
      const r = out.result;
      const right = question.choices[r.correctIndex];
      const next = button(round.complete ? 'Xem kết quả' : 'Câu tiếp theo', { variant: 'gold', onClick: advance, cls: 'next-btn' });
      // câu lý thuyết: nêu đáp án đúng rồi lời giải thích; câu toán: lời giải là phép tính
      const sheet = answerSheet({
        correct: r.correct,
        title: r.correct ? praise(learning.stats.streak) : 'Chưa đúng',
        right: r.correct ? undefined : r.showAnswer ? right : (r.explanation ?? right),
        why: r.showAnswer ? r.explanation : undefined,
        note: !r.correct && r.showAnswer ? 'Câu này sẽ được hỏi lại sau vài câu.' : undefined,
        link: r.correct ? null : lessonLink(question.sourceId, openRef),
        gain: out.reward ? [rewardRow(out.reward.resources), ...progressBars(before, out.reward)] : undefined,
        next,
      });
      footer.replaceChildren(sheet);
      revealAnswer(btns[r.correctIndex], sheet);
      if (r.correct && btns[r.correctIndex]) flyRewards(btns[r.correctIndex], sheet);
      if (next.isConnected) next.focus({ preventScroll: true });
      renderStats();
    } catch (err) {
      console.error(err);
      footer.replaceChildren(h('div.warn', {}, 'Không gửi được câu trả lời.'));
      answered = false;
      btns.forEach((b) => (b.disabled = false));
    }
    busy = false;
  };

  const onKey = (e: KeyboardEvent) => {
    if (!question || busy || e.repeat || e.defaultPrevented) return;
    if (e.key === 'Enter' && (e.target as HTMLElement)?.closest('button,summary')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= question.choices.length && !answered) void choose(n - 1);
    else if (e.key === 'Enter' && answered) {
      e.preventDefault();
      advance();
    }
  };

  if (!autoTopicDone) {
    autoTopicDone = true;
    if (learning.currentTopic === null && learning.topics().some((t) => t.id === LEARNED_TOPIC)) learning.setTopic(LEARNED_TOPIC);
  }
  const parts = [h('div.qz-top', {}, progress, statsEl), topicsEl, card, answers, footer];
  const el = h('div.learn-review', {}, ...parts);
  renderStats();
  renderTopics();
  void load();
  return { el, onKey };
}
