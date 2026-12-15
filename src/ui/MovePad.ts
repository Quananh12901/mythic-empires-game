import { h } from './dom';

export interface MovePadOptions {
  /** Hướng bấm, mỗi trục -1..1; (0, 0) là thả tay. */
  onMove: (x: number, y: number) => void;
  /** Có thì thêm nút bật/tắt tự đánh dưới bàn phím ảo. */
  toggle?: { label: string; title: string; on: boolean; onChange: (on: boolean) => void };
  /** Lớp CSS thêm cho khối, để mỗi màn đặt chỗ riêng. */
  className?: string;
}

const MOVE_KEYS = ['a', 'd', 'w', 's', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

/**
 * Bàn phím ảo điều khiển tướng (giữ nút để đi, thả ra là đứng lại) và phím A/D/W/S, mũi tên.
 * Dùng chung cho trận công thành và đấu trường (Vượt ải, Tháp).
 */
export class MovePad {
  readonly el: HTMLElement;
  private toggleBtn: HTMLButtonElement | null = null;
  private held = { x: 0, y: 0 };
  private keys = new Set<string>();
  private active = false;
  private onKeyDown = (e: KeyboardEvent) => this.key(e, true);
  private onKeyUp = (e: KeyboardEvent) => this.key(e, false);
  private onBlur = () => this.release();

  constructor(
    parent: HTMLElement,
    private opts: MovePadOptions,
    /** Phím W/S cũng dùng để đi lên/xuống (công thành dùng phím khác nên tắt). */
    private wasd = true,
  ) {
    const mk = (cls: string, label: string, dx: number, dy: number, tip: string) => {
      const b = h(`button.s-pad-btn.${cls}`, { type: 'button', title: tip, 'aria-label': tip }, label) as HTMLButtonElement;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        b.classList.add('on');
        if (dx) this.held.x = dx;
        if (dy) this.held.y = dy;
        this.push();
      };
      const up = () => {
        b.classList.remove('on');
        if (dx) this.held.x = 0;
        if (dy) this.held.y = 0;
        this.push();
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    };
    const up = wasd ? 'phím W hoặc mũi tên lên' : 'phím mũi tên lên';
    const down = wasd ? 'phím S hoặc mũi tên xuống' : 'phím mũi tên xuống';
    this.el = h(
      'div.s-pad',
      { class: opts.className },
      mk('up', '▲', 0, -1, `Tướng đi lên (${up})`),
      h('div.s-pad-mid', {}, mk('left', '◀', -1, 0, 'Tướng đi trái (phím A hoặc mũi tên trái)'), mk('right', '▶', 1, 0, 'Tướng đi phải (phím D hoặc mũi tên phải)')),
      mk('down', '▼', 0, 1, `Tướng đi xuống (${down})`),
    );
    if (opts.toggle) {
      const t = opts.toggle;
      this.toggleBtn = h('button.a-btn.auto-chip.s-follow', { type: 'button', class: t.on ? 'on' : undefined, title: t.title }, t.label) as HTMLButtonElement;
      this.toggleBtn.addEventListener('click', () => {
        const next = !this.toggleBtn!.classList.contains('on');
        this.toggleBtn!.classList.toggle('on', next);
        t.onChange(next);
      });
      this.el.append(this.toggleBtn);
    }
    this.el.hidden = true;
    parent.append(this.el);
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /** Hiện/ẩn bàn phím; khi ẩn thì phím di chuyển không có tác dụng và tướng thả tay. */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.el.hidden = !on;
    if (!on) this.release();
  }

  /** Bật/tắt nút tự đánh theo trạng thái thật trong trận. */
  setToggle(on: boolean): void {
    if (this.toggleBtn && this.toggleBtn.classList.contains('on') !== on) this.toggleBtn.classList.toggle('on', on);
  }

  /** Tướng gục: làm mờ bàn phím. */
  setDown(down: boolean): void {
    if (this.el.classList.contains('down') !== down) this.el.classList.toggle('down', down);
  }

  private release(): void {
    this.keys.clear();
    this.held = { x: 0, y: 0 };
    for (const b of this.el.querySelectorAll('.s-pad-btn.on')) b.classList.remove('on');
    this.opts.onMove(0, 0);
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.active) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    if (down && (e.ctrlKey || e.metaKey || e.altKey)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!MOVE_KEYS.includes(k) || (!this.wasd && (k === 'w' || k === 's'))) return;
    e.preventDefault();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    const has = (...ks: string[]) => ks.some((q) => this.keys.has(q));
    const x = (has('d', 'ArrowRight') ? 1 : 0) - (has('a', 'ArrowLeft') ? 1 : 0);
    const y = (has('s', 'ArrowDown') ? 1 : 0) - (has('w', 'ArrowUp') ? 1 : 0);
    this.opts.onMove(x || this.held.x, y || this.held.y);
  }

  private push(): void {
    this.opts.onMove(this.held.x, this.held.y);
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.el.remove();
  }
}
