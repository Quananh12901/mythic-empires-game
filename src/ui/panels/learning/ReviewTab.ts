import { sfx } from '../../../audio/Sfx';
import { game } from '../../../core/GameContext';
import { LEARNED_TOPIC } from '../../../systems/learning/QuestionBankProvider';
import type { LearningQuestion } from '../../../systems/learning/types';
import { button, resourceIcon, rewardRow } from '../../common';
import { h } from '../../dom';

const DIFFICULTY = { 1: 'Dễ', 2: 'Vừa', 3: 'Khó' } as const;

/** Lần đầu mở Ôn tập trong phiên: có bài đã học thì chọn sẵn "Bài đã học". */
let autoTopicDone = false;

export interface TabView {
  el: HTMLElement;
  onKey: (e: KeyboardEvent) => void;
}

/** Thẻ Ôn tập: trả lời câu hỏi để nhận tài nguyên. */
export function reviewTab(): TabView {
  const ctx = game();
  const learning = ctx.learning;
  let question: LearningQuestion | null = null;
  let answered = false;
  let busy = false;

  const statsEl = h('div.learn-stats');
  const card = h('div.question-card');
  const answers = h('div.answers');
  const footer = h('div.learn-footer');
  const preview = h('div.reward-preview');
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
        if (busy || learning.currentTopic === id) return;
        learning.setTopic(id);
        renderTopics();
        void load();
      });
      return b;
    };
    const total = list.reduce((s, t) => s + t.count, 0);
    topicsEl.replaceChildren(chip(null, 'Tất cả', `Tất cả ${total} câu`), ...list.map((t) => chip(t.id, t.label, `${t.title} (${t.count} câu)`)));
  };

  const renderStats = () => {
    const s = learning.stats;
    const rate = s.answered ? Math.round((s.correct / s.answered) * 100) : 0;
    statsEl.replaceChildren(
      h('div.lstat', {}, h('span', {}, 'Đúng'), h('strong', {}, `${s.correct}/${s.answered}`)),
      h('div.lstat', {}, h('span', {}, 'Tỉ lệ'), h('strong', {}, `${rate}%`)),
      h('div.lstat', { class: s.streak >= 2 ? 'hot' : undefined }, h('span', {}, 'Chuỗi đúng'), h('strong', {}, String(s.streak))),
      h('div.lstat', {}, h('span', {}, 'Kỷ lục'), h('strong', {}, String(s.bestStreak))),
    );
  };

  const renderPreview = () => {
    if (!question) return;
    const p = learning.preview(question.difficulty);
    preview.replaceChildren(
      h('div.preview-title', {}, 'Phần thưởng nếu trả lời đúng'),
      rewardRow(p.resources),
      h('div.hero-xp-line', {}, `+${p.heroXp} XP cho tướng trong đội hình`),
    );
    if (p.bonuses.length) {
      preview.append(h('div.bonus-list', {}, ...p.bonuses.map((b) => h('span.bonus', {}, `${b.label} +${b.percent}%`))));
    }
  };

  const load = async () => {
    busy = true;
    answered = false;
    card.classList.remove('correct', 'wrong');
    answers.replaceChildren(h('div.loading-dots', {}, 'Đang tải câu hỏi'));
    footer.replaceChildren();
    try {
      question = await learning.next();
    } catch (err) {
      console.error(err);
      answers.replaceChildren(h('div.warn', {}, 'Không tải được câu hỏi. Thử lại sau.'));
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
      h('div.q-tags', {}, h('span.chip', {}, q.subject), h('span.chip', { class: `diff-${q.difficulty}` }, DIFFICULTY[q.difficulty])),
      h('div.q-prompt', {}, q.prompt),
      ...(q.topic ? [h('div.q-topic', {}, q.topic)] : []),
    );
    answers.replaceChildren(
      ...q.choices.map((c, i) => {
        const b = h('button.answer', { type: 'button' }, h('span.key', {}, String(i + 1)), h('span.val', {}, c));
        b.addEventListener('click', () => choose(i));
        return b;
      }),
    );
    renderPreview();
    busy = false;
  };

  const choose = async (index: number) => {
    if (!question || answered || busy) return;
    busy = true;
    answered = true;
    const btns = [...answers.querySelectorAll<HTMLButtonElement>('.answer')];
    btns.forEach((b) => (b.disabled = true));
    try {
      const out = await learning.answer(question, index);
      if (out.result.correct) sfx.correct(learning.stats.streak);
      else sfx.wrong();
      btns[out.result.correctIndex]?.classList.add('is-correct');
      if (!out.result.correct) btns[index]?.classList.add('is-wrong');
      card.classList.add(out.result.correct ? 'correct' : 'wrong');
      const r = out.result;
      const right = question.choices[r.correctIndex];
      // câu lý thuyết: nêu đáp án đúng rồi lời giải thích; câu toán: lời giải là phép tính
      const why = r.showAnswer
        ? h('div.feedback-why', {}, r.correct ? null : h('b', {}, `Đáp án: ${right}. `), r.explanation ?? '')
        : null;
      const msg = r.correct
        ? h(
            'div.feedback.good',
            {},
            h('strong', {}, out.leveledUp ? `Chính xác! Bạn đã lên cấp ${ctx.player.level}` : 'Chính xác!'),
            out.reward ? rewardRow(out.reward.resources) : null,
            out.reward?.heroXp ? h('div.hero-xp-line', {}, `+${out.reward.heroXp} XP tướng`) : null,
            why,
          )
        : h(
            'div.feedback.bad',
            {},
            h('strong', {}, 'Chưa đúng.'),
            why ?? h('span', {}, ` Đáp án: ${r.explanation ?? right}`),
            r.showAnswer ? h('div.feedback-retry', {}, 'Câu này sẽ được hỏi lại sau vài câu.') : null,
          );
      const next = button(h('span', {}, 'Câu tiếp theo'), { variant: 'gold', onClick: () => void load(), cls: 'next-btn' });
      footer.replaceChildren(msg, next);
      next.focus();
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
    if (!question) return;
    const n = Number(e.key);
    if (n >= 1 && n <= question.choices.length && !answered) void choose(n - 1);
    else if (e.key === 'Enter' && answered) {
      e.preventDefault();
      void load();
    }
  };


  if (!autoTopicDone) {
    autoTopicDone = true;
    if (learning.currentTopic === null && learning.topics().some((t) => t.id === LEARNED_TOPIC)) learning.setTopic(LEARNED_TOPIC);
  }
  const el = h(
    'div.learn-review',
    {},
    statsEl,
    topicsEl,
    h('div.learn-main', {}, h('div.learn-left', {}, card, answers, footer), preview),
    h('p.learn-note', {}, resourceIcon('knowledge', 'note-icon'), 'Tri thức dùng để hoàn thành ngay công trình đang xây.'),
  );
  renderStats();
  renderTopics();
  void load();
  return { el, onKey };
}
