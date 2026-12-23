/** Bảng câu hỏi của Trí Chiến, nằm dưới sân đấu (điện thoại xoay ngang thì nằm bên phải). Chỉ vẽ và báo lựa chọn; luật và lượt đánh ở scenes/arena/wits.ts. */
import { WITS, WITS_TRAITS, type WitsTraitId } from '../../config/wits';
import type { WitsScore } from '../../battle/wits/rules';
import type { LearningQuestion } from '../../systems/learning/types';
import { h, icon } from '../dom';

export interface WitsPanelCallbacks {
  onChoose: (index: number) => void;
  onHint: () => void;
  /** Bấm "Câu tiếp" sau khi đọc lời giải, hoặc "Thử lại" khi không tải được câu hỏi. */
  onContinue: () => void;
}

export interface WitsVerdict {
  picked: number;
  correct: boolean;
  correctIndex: number;
  /** Dòng tóm tắt: đòn mạnh bao nhiêu, hoặc mất bao nhiêu máu. */
  line: string;
  explanation?: string;
}

/** Đáp án dài hơn chừng này thì trên điện thoại xếp một cột. */
const LONG_CHOICE = 22;

export class WitsPanel {
  readonly el: HTMLElement;
  /** Phần đáy màn hình (px CSS) mà bảng đang che. Camera dùng để đưa trận lên phía trên bảng. */
  space = 0;
  /** Điện thoại xoay ngang: bảng là một cột bên phải, đứng yên cả trận. Đây là bề ngang (px CSS) cột đó chiếm, trận nằm ở phần còn lại. */
  side = 0;
  private streak = h('div.wp-streak');
  private next = h('div.wp-next');
  private shield = h('div.wp-shield');
  private hint: HTMLButtonElement;
  private barFill = h('i');
  private bar = h('div.wp-bar', { title: 'Thanh còn nhiều lúc trả lời thì đòn mạnh hơn' }, this.barFill);
  private question = h('div.wp-question');
  private prompt = h('p.wp-prompt');
  private topic = h('small.wp-topic');
  private answers = h('div.wp-answers');
  private foot = h('div.wp-foot', { 'aria-live': 'polite' });
  private body = h('div.wp-body');
  /** Đặc tính của boss, hiện dưới đáp án khi chưa trả lời. */
  private rule: HTMLElement;
  private count = 0;

  constructor(
    root: HTMLElement,
    trait: WitsTraitId,
    private cb: WitsPanelCallbacks,
  ) {
    this.hint = h(
      'button.wp-hint',
      { type: 'button', title: 'Bỏ hai đáp án sai, dùng một lần mỗi trận (phím 5)', onclick: () => cb.onHint() },
      h('img', { src: 'assets/icons/knowledge.png', alt: '', draggable: 'false' }),
      h('span', {}, 'Bỏ 2 đáp án sai'),
    ) as HTMLButtonElement;
    const t = WITS_TRAITS[trait];
    this.rule = h('p.wp-line.wp-rule', {}, h('b', {}, t.name), t.text);
    this.question.append(this.prompt, this.topic);
    this.body.append(this.question, this.answers);
    this.el = h(
      'section.wits-panel.away',
      { 'aria-label': 'Câu hỏi' },
      h('header.wp-head', {}, this.streak, this.next, this.shield, this.hint),
      this.bar,
      this.body,
      this.foot,
    );
    root.append(this.el);
  }

  /** Chuỗi đúng, khiên, và chiêu sẽ ra nếu trả lời đúng câu này. */
  setScore(score: WitsScore, skill: { name: string; icon: string }): void {
    const bonus = Math.round(WITS.streakStep * Math.min(WITS.streakCap, score.streak) * 100);
    this.streak.classList.toggle('hot', score.streak >= 2);
    this.streak.replaceChildren(h('b', {}, String(score.streak)), h('span', {}, 'đúng liền', bonus ? h('small', {}, `đòn +${bonus}%`) : null));
    this.next.title = `Trả lời đúng thì tướng tung ${skill.name}`;
    this.next.replaceChildren(h('img', { src: skill.icon, alt: '', draggable: 'false' }), h('span', {}, h('small', {}, 'Đúng thì tung'), h('strong', {}, skill.name)));
    const step = score.streak % WITS.shieldEvery;
    this.shield.classList.toggle('on', score.shield);
    this.shield.title = score.shield ? 'Khiên Tri Thức đỡ thay câu sai kế tiếp' : `Đúng ${WITS.shieldEvery} câu liền thì có Khiên Tri Thức`;
    this.shield.replaceChildren(
      icon('shield'),
      score.shield ? h('span', {}, 'Có khiên') : h('span.wp-pips', {}, ...Array.from({ length: WITS.shieldEvery }, (_, i) => h('i', { class: i < step ? 'on' : undefined }))),
    );
  }

  setHint(left: boolean): void {
    this.hint.hidden = !left;
  }

  loading(): void {
    this.el.dataset.state = 'loading';
    this.prompt.textContent = 'Đang mở câu hỏi';
    this.topic.textContent = '';
    this.answers.replaceChildren();
    this.foot.replaceChildren();
    this.hint.disabled = true;
  }

  /** Không tải được câu hỏi. */
  failed(): void {
    this.el.dataset.state = 'failed';
    this.prompt.textContent = 'Không tải được câu hỏi.';
    this.foot.replaceChildren(this.nextButton('Thử lại'));
    this.hint.disabled = true;
    this.show();
  }

  ask(q: LearningQuestion, veiled: 'ice' | 'mist' | null): void {
    this.count = q.choices.length;
    this.el.dataset.state = 'ask';
    this.prompt.textContent = q.prompt;
    this.question.classList.toggle('short', q.prompt.length <= 28);
    this.topic.textContent = q.topic ?? '';
    const longest = Math.max(...q.choices.map((c) => c.length));
    this.answers.className = `wp-answers${longest > LONG_CHOICE ? ' long' : ''}${longest > 96 ? ' tall' : ''}${veiled ? ` veiled ${veiled}` : ''}`;
    this.answers.replaceChildren(
      ...q.choices.map((c, i) =>
        h('button.answer', { type: 'button', disabled: !!veiled, onclick: () => this.cb.onChoose(i) }, h('span.key', {}, String(i + 1)), h('span.val', {}, c)),
      ),
    );
    this.foot.replaceChildren(this.rule);
    this.hint.disabled = !!veiled;
    this.body.scrollTop = 0;
    this.show();
  }

  /** Băng tan hoặc sương tan: đọc được đáp án. */
  unveil(): void {
    this.answers.classList.remove('veiled', 'ice', 'mist');
    this.buttons().forEach((b) => (b.disabled = false));
    this.hint.disabled = false;
  }

  /** Phần thanh tốc độ còn lại, 0..1. */
  setBar(k: number): void {
    this.barFill.style.transform = `scaleX(${k.toFixed(4)})`;
    this.bar.classList.toggle('low', k <= 0.001);
  }

  /** Gạch bỏ các đáp án sai khi dùng gợi ý. */
  strike(indexes: number[]): void {
    const list = this.buttons();
    for (const i of indexes) {
      list[i]?.classList.add('is-out');
      if (list[i]) list[i].disabled = true;
    }
    this.setHint(false);
  }

  canChoose(i: number): boolean {
    const b = this.buttons()[i];
    return i >= 0 && i < this.count && !!b && !b.disabled;
  }

  lock(): void {
    this.buttons().forEach((b) => (b.disabled = true));
    this.hint.disabled = true;
  }

  verdict(v: WitsVerdict, question: LearningQuestion): void {
    const list = this.buttons();
    list[v.correctIndex]?.classList.add('is-correct');
    if (!v.correct) list[v.picked]?.classList.add('is-wrong');
    this.el.dataset.state = v.correct ? 'right' : 'wrong';
    if (v.correct) {
      this.foot.replaceChildren(h('p.wp-line', {}, h('strong', {}, 'Chính xác!'), v.line));
    } else {
      const next = this.nextButton('Câu tiếp');
      this.foot.replaceChildren(
        h('div.wp-why', {}, h('p.wp-line', {}, h('strong', {}, 'Chưa đúng.'), v.line), h('p', {}, v.explanation ?? `Đáp án đúng: ${question.choices[v.correctIndex]}`)),
        next,
      );
      next.focus({ preventScroll: true });
    }
    // Đề dài phải cuộn: đưa đáp án đúng vào khung nhìn.
    list[v.correctIndex]?.scrollIntoView({ block: 'nearest' });
    this.measure();
  }

  private nextButton(label: string): HTMLButtonElement {
    return h('button.btn.btn-gold.wp-go', { type: 'button', onclick: () => this.cb.onContinue() }, label) as HTMLButtonElement;
  }

  private buttons(): HTMLButtonElement[] {
    return [...this.answers.querySelectorAll<HTMLButtonElement>('.answer')];
  }

  /** Trước câu đầu của trận (kể cả đánh lại): chưa có gì để hiện. */
  reset(): void {
    this.hide();
    delete this.el.dataset.state;
    this.setHint(true);
    this.measure();
  }

  show(): void {
    this.el.classList.remove('away');
    this.el.inert = false;
    this.measure();
  }

  hide(): void {
    this.el.classList.add('away');
    this.el.inert = true;
    this.space = 0;
  }

  get open(): boolean {
    return !this.el.classList.contains('away');
  }

  measure(): void {
    // Bảng nằm dưới hay nằm bên do wits.css quyết định, báo qua biến --beside.
    const beside = getComputedStyle(this.el).getPropertyValue('--beside').trim() === '1';
    this.side = beside ? window.innerWidth - this.el.getBoundingClientRect().left + 6 : 0;
    this.space = beside || !this.open ? 0 : this.el.offsetHeight + 12;
  }

  destroy(): void {
    this.el.remove();
  }
}
