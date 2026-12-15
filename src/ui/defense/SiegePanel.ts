import { sfx } from '../../audio/Sfx';
import type { DefenseSim } from '../../battle/DefenseSim';
import { SIEGE, SIEGE_ORDER_LABEL, type SiegeOrder } from '../../config/siege';
import { formatNumber } from '../../utils/format';
import { h } from '../dom';

export interface SiegePanelCallbacks {
  onOrder: (order: SiegeOrder) => void;
  onHireMiner: () => void;
  onAutoFollow: (on: boolean) => void;
  /** Hướng bấm di chuyển tướng thống lĩnh, mỗi trục -1..1; (0, 0) là thả tay. */
  onMove: (x: number, y: number) => void;
}

const ORDER_KEYS: Record<SiegeOrder, string> = { defend: 'Z', hold: 'X', attack: 'C' };
const ORDER_TIPS: Record<SiegeOrder, string> = {
  defend: 'Cả quân lui về trước cổng thành, chỉ đánh kẻ địch đến gần',
  hold: 'Cả quân đứng lại ở hàng đầu hiện tại',
  attack: 'Cả quân tiến lên đánh quân địch và phá nhà chính địch',
};

/**
 * Bảng điều khiển chế độ công thành: vàng, thợ mỏ, ba lệnh chung cho quân,
 * và nút di chuyển tướng thống lĩnh (giữ để đi, thả là đứng lại; hoặc phím A/D và mũi tên).
 */
export class SiegePanel {
  readonly el: HTMLElement;
  private gold: HTMLElement;
  private minerBtn: HTMLButtonElement;
  private minerTxt: HTMLElement;
  private orderBtns = new Map<SiegeOrder, HTMLButtonElement>();
  private followBtn: HTMLButtonElement | null = null;
  private pad: HTMLElement | null = null;
  private last = '';
  private held = { x: 0, y: 0 };
  private keys = new Set<string>();
  private onKeyDown = (e: KeyboardEvent) => this.key(e, true);
  private onKeyUp = (e: KeyboardEvent) => this.key(e, false);
  private onBlur = () => {
    this.keys.clear();
    this.held = { x: 0, y: 0 };
    this.cb.onMove(0, 0);
  };

  constructor(
    parent: HTMLElement,
    private cb: SiegePanelCallbacks,
    hasCommander: boolean,
    autoFollow: boolean,
  ) {
    this.gold = h('strong.s-gold-v', {}, '0');
    this.minerTxt = h('span.s-btn-sub');
    this.minerBtn = h(
      'button.s-btn.s-miner',
      { type: 'button', title: `Thuê thêm thợ mỏ (${SIEGE.minerCost} vàng, tối đa ${SIEGE.maxMiners}) · Phím M` },
      h('img', { src: 'assets/siege/icon_miner.webp', alt: '', draggable: 'false' }),
      h('span.s-btn-txt', {}, h('b', {}, 'Thợ mỏ'), this.minerTxt),
      h('kbd', {}, 'M'),
    ) as HTMLButtonElement;
    this.minerBtn.addEventListener('click', () => {
      sfx.unlock();
      this.cb.onHireMiner();
    });

    const orders = h('div.s-orders');
    for (const o of ['defend', 'hold', 'attack'] as SiegeOrder[]) {
      const b = h(
        'button.s-btn.s-order',
        { type: 'button', title: `${ORDER_TIPS[o]} · Phím ${ORDER_KEYS[o]}`, 'data-order': o },
        h('img', { src: `assets/siege/icon_${o}.webp`, alt: '', draggable: 'false' }),
        h('span.s-btn-txt', {}, h('b', {}, SIEGE_ORDER_LABEL[o])),
        h('kbd', {}, ORDER_KEYS[o]),
      ) as HTMLButtonElement;
      b.addEventListener('click', () => {
        sfx.unlock();
        sfx.ui();
        this.cb.onOrder(o);
      });
      this.orderBtns.set(o, b);
      orders.append(b);
    }

    const top = h('div.s-row', {}, h('div.s-gold', { title: 'Vàng trong trận: thợ mỏ đào về và mỗi giây tự có thêm một ít' }, h('span.s-coin'), this.gold), this.minerBtn);
    this.el = h('div.siege-panel.frame', {}, top, orders);

    if (hasCommander) {
      this.followBtn = h(
        'button.a-btn.auto-chip.s-follow',
        { type: 'button', class: autoFollow ? 'on' : undefined, title: 'Bật: tướng tự đi theo quân. Tắt: tướng đứng ở chỗ bạn dẫn tới.' },
        'Tướng theo quân',
      ) as HTMLButtonElement;
      this.followBtn.addEventListener('click', () => {
        const next = !this.followBtn!.classList.contains('on');
        this.followBtn!.classList.toggle('on', next);
        this.cb.onAutoFollow(next);
      });
      this.el.append(this.followBtn);
      this.pad = this.buildPad();
      parent.append(this.pad);
    }
    this.el.hidden = true;
    parent.append(this.el);
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /** Bàn phím ảo cho điện thoại: giữ nút để tướng đi, thả ra thì đứng lại. */
  private buildPad(): HTMLElement {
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
    const pad = h(
      'div.s-pad',
      {},
      mk('up', '▲', 0, -1, 'Tướng đi lên (phím mũi tên lên)'),
      h('div.s-pad-mid', {}, mk('left', '◀', -1, 0, 'Tướng đi trái (phím A hoặc mũi tên trái)'), mk('right', '▶', 1, 0, 'Tướng đi phải (phím D hoặc mũi tên phải)')),
      mk('down', '▼', 0, 1, 'Tướng đi xuống (phím mũi tên xuống)'),
    );
    pad.hidden = true;
    return pad;
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (this.el.hidden) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (down && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (k === 'z') this.cb.onOrder('defend');
      else if (k === 'x') this.cb.onOrder('hold');
      else if (k === 'c') this.cb.onOrder('attack');
      else if (k === 'm') this.cb.onHireMiner();
    }
    if (!this.pad) return;
    const moveKeys = ['a', 'd', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!moveKeys.includes(k)) return;
    e.preventDefault();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    const has = (...ks: string[]) => ks.some((q) => this.keys.has(q));
    const x = (has('d', 'ArrowRight') ? 1 : 0) - (has('a', 'ArrowLeft') ? 1 : 0);
    const y = (has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0);
    this.cb.onMove(x || this.held.x, y || this.held.y);
  }

  private push(): void {
    this.cb.onMove(this.held.x, this.held.y);
  }

  /** Gọi mỗi khung; chỉ chạm DOM khi số liệu đổi. */
  update(sim: DefenseSim, visible: boolean): void {
    const miners = sim.miners('ally').length;
    const canHire = sim.canHireMiner();
    const key = `${visible}|${Math.floor(sim.gold)}|${miners}|${canHire}|${sim.order}|${sim.commanderAuto}|${sim.commander?.alive}`;
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !visible;
    if (this.pad) this.pad.hidden = !visible;
    this.gold.textContent = formatNumber(Math.floor(sim.gold));
    this.minerTxt.textContent = `${miners}/${SIEGE.maxMiners} · ${SIEGE.minerCost} vàng`;
    this.minerBtn.disabled = !canHire;
    for (const [o, b] of this.orderBtns) b.classList.toggle('on', sim.order === o);
    this.followBtn?.classList.toggle('on', sim.commanderAuto);
    this.pad?.classList.toggle('down', !sim.commander?.alive);
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.pad?.remove();
    this.el.remove();
  }
}
