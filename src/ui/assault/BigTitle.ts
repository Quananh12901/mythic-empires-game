/** Lời báo lớn giữa màn của các trận trên sân làng. Mỗi lúc một lời: lời mới thay lời cũ, hết giờ thì tự tắt. */
import { h } from '../dom';

export interface Title {
  small?: string;
  big: string;
  /** Câu nói của boss, hoặc một dòng nói thêm. */
  line?: string;
  css?: string;
  ms: number;
  /** Dải cận mặt nằm sau chữ (đường dẫn ảnh). */
  face?: string;
}

export class BigTitle {
  private el: HTMLElement | null = null;
  private timer = 0;

  /** `cls`: lớp CSS riêng của chế độ đang đánh. */
  constructor(
    private readonly root: HTMLElement,
    private readonly cls = '',
  ) {}

  /** Đang có một lời trên màn. */
  get shown(): boolean {
    return !!this.el;
  }

  show(t: Title): void {
    this.clear();
    this.el = h(
      'div.boss-phase.td-title',
      { style: `--boss:${t.css ?? '#ffd76a'};animation-duration:${t.ms}ms`, role: 'status' },
      t.face ? h('img', { src: t.face, alt: '', draggable: 'false' }) : null,
      t.small ? h('span', {}, t.small) : null,
      h('strong', {}, t.big),
      t.line ? h('q', {}, t.line) : null,
    );
    if (this.cls) this.el.classList.add(this.cls);
    this.el.classList.toggle('face', !!t.face);
    this.root.append(this.el);
    this.timer = window.setTimeout(() => this.clear(), t.ms);
  }

  clear(): void {
    window.clearTimeout(this.timer);
    this.el?.remove();
    this.el = null;
  }
}
