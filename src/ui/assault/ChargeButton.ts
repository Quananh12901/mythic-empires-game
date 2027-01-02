/** Nút Xung phong: vòng Khí thế đầy dần quanh nút. Đầy thì nút sáng lên và bấm được; đang Xung phong thì vòng vơi theo giờ còn lại. */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { chargeInfo } from '../../battle/assault/charge';
import { CHARGE } from '../../config/field';
import { NO_KEYS } from '../../utils/keyHint';
import { setDisabled, setHidden, setText } from '../battle/write';
import { h } from '../dom';

/** Vòng nhích theo nấc 3 độ, đủ mịn mà không vẽ lại nút ở mỗi khung hình. */
const STEPS = 120;

export class ChargeButton {
  readonly el: HTMLButtonElement;
  private readonly secs = h('b.cb-secs');
  /** Nấc đang vẽ của vòng Khí thế. */
  private step = -1;

  /** `how`: làm gì thì đầy Khí thế ở trận này. */
  constructor(onCharge: () => void, how: string) {
    this.el = h(
      'button.charge-btn',
      { type: 'button', hidden: true, disabled: true, title: `Xung phong: ${how} để đầy Khí thế, rồi cả phe chạy nhanh, đánh nhanh và mạnh hơn trong ${CHARGE.ms / 1000} giây`, onclick: onCharge },
      h('span.cb-ring', { 'aria-hidden': 'true' }),
      h('img', { src: 'assets/ui/charge.webp', alt: '', draggable: 'false' }),
      this.secs,
      h('span.cb-name', {}, 'Xung phong'),
      NO_KEYS ? null : h('kbd', {}, 'R'),
    ) as HTMLButtonElement;
  }

  update(sim: AssaultSim): void {
    const info = sim.phase === 'fight' && !sim.ended ? chargeInfo(sim) : null;
    setHidden(this.el, !info);
    if (!info) return;
    const on = info.left > 0;
    const step = Math.round((on ? info.left / CHARGE.ms : info.fill) * STEPS);
    if (step !== this.step) {
      this.step = step;
      this.el.style.setProperty('--fill', String(step / STEPS));
    }
    this.el.classList.toggle('on', on);
    this.el.classList.toggle('ready', info.ready);
    setText(this.secs, on ? String(Math.ceil(info.left / 1000)) : '');
    setDisabled(this.el, !info.ready);
  }
}
