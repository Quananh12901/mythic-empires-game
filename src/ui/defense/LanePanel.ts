import { sfx } from '../../audio/Sfx';
import { LANE_ORDER_LABEL, type LaneOrder } from '../../config/lane';
import { formatNumber } from '../../utils/format';
import { h, icon } from '../dom';

export interface LanePanelCallbacks {
  onOrder: (order: LaneOrder) => void;
  onHireMiner: () => void;
  onAutoFollow: (on: boolean) => void;
}

const ORDER_KEYS: Record<LaneOrder, string> = { defend: 'Z', hold: 'X', attack: 'C' };
/** Lời nhắc riêng cho Tử Thủ: "Tấn công" là lính và Phó tướng tự do đi đánh. */
const ENDLESS_TIPS: Record<LaneOrder, string> = {
  defend: 'Cả quân và Phó tướng lui về trước cổng thành, chỉ đánh quái đến gần',
  hold: 'Cả quân và Phó tướng đứng lại ở hàng đầu hiện tại',
  attack: 'Cả quân và Phó tướng tự do xông lên đánh, không cần theo tướng bạn điều khiển',
};
const ORDER_TIPS: Record<LaneOrder, string> = {
  defend: 'Cả quân và Phó tướng lui về trước cổng thành, chỉ đánh kẻ địch đến gần',
  hold: 'Cả quân và Phó tướng đứng lại ở hàng đầu hiện tại',
  attack: 'Cả quân và Phó tướng tiến lên đánh quân địch và phá nhà chính địch',
};

export interface LanePanelOptions {
  /** Hiện vàng trong trận và nút thuê thợ mỏ (phím M). */
  gold: boolean;
  /** Trận dùng điểm tranh chấp thì không có thợ mỏ. */
  miners?: boolean;
  /** Ba lệnh chung Z / X / C: 'lane' (Công thành), 'endless' (Tử Thủ), null là không có. */
  orders: 'lane' | 'endless' | null;
  /** Nút tướng theo quân (Công thành). */
  follow: boolean;
  autoFollow?: boolean;
}

/** Số liệu bảng cần mỗi khung, lấy từ mô phỏng Thủ thành hoặc Đấu trường. */
export interface LanePanelState {
  gold: number;
  miners: number;
  maxMiners: number;
  minerCost: number;
  canHire: boolean;
  order?: LaneOrder;
  commanderAuto?: boolean;
}

/**
 * Bảng vàng trong trận: vàng, thợ mỏ, và tuỳ chế độ có ba lệnh chung cho quân và nút cho tướng theo quân.
 * Mọi nút chỉ có biểu tượng cho gọn, tên lệnh nằm ở chú thích khi rê chuột hoặc giữ tay.
 * Tướng được dẫn bằng điều khiển chung của trận (mũi tên, chạm sân).
 */
export class LanePanel {
  readonly el: HTMLElement;
  private gold: HTMLElement;
  private minerBtn: HTMLButtonElement;
  private minerTxt: HTMLElement;
  private orderBtns = new Map<LaneOrder, HTMLButtonElement>();
  private followBtn: HTMLButtonElement | null = null;
  private last = '';
  private onKeyDown = (e: KeyboardEvent) => this.key(e);

  constructor(
    parent: HTMLElement,
    private cb: LanePanelCallbacks,
    private opts: LanePanelOptions,
  ) {
    this.gold = h('strong.s-gold-v', {}, '0');
    this.minerTxt = h('span.s-badge');
    this.minerBtn = h(
      'button.s-btn.s-icon.s-miner',
      { type: 'button', 'aria-label': 'Thuê thợ mỏ' },
      h('img', { src: 'assets/lane/icon_miner.webp', alt: '', draggable: 'false' }),
      this.minerTxt,
      h('kbd', {}, 'M'),
    ) as HTMLButtonElement;
    this.minerBtn.addEventListener('click', () => {
      sfx.unlock();
      this.cb.onHireMiner();
    });

    const orders = h('div.s-orders');
    if (opts.orders) {
      const tips = opts.orders === 'endless' ? ENDLESS_TIPS : ORDER_TIPS;
      for (const o of ['defend', 'hold', 'attack'] as LaneOrder[]) {
        const b = h(
          'button.s-btn.s-icon.s-order',
          {
            type: 'button',
            title: `${LANE_ORDER_LABEL[o]}: ${tips[o]} · Phím ${ORDER_KEYS[o]}`,
            'aria-label': LANE_ORDER_LABEL[o],
            'data-order': o,
          },
          h('img', { src: `assets/lane/icon_${o}.webp`, alt: '', draggable: 'false' }),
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
    }

    const goldChip = h('div.s-gold', { title: opts.miners === false ? 'Vàng trong trận: giữ Tháp Canh, hạ lính và phá công sự địch để có thêm. Dùng để gọi lính, khí tài và Quân lệnh.' : 'Vàng trong trận: thợ mỏ đào về, hạ địch được thưởng, mỗi giây tự có thêm một ít. Dùng để gọi lính và Quân lệnh.' }, h('span.s-coin'), this.gold);
    this.el = h('div.lane-panel.frame');
    if (opts.gold) this.el.append(goldChip, ...(opts.miners === false ? [] : [this.minerBtn]));
    else this.el.classList.add('only-orders');

    if (opts.follow) {
      this.followBtn = h(
        'button.s-btn.s-icon.s-follow',
        {
          type: 'button',
          class: opts.autoFollow ? 'on' : undefined,
          title: 'Tướng theo quân. Bật: tướng tự đi theo quân. Tắt: tướng đứng ở chỗ bạn dẫn tới.',
          'aria-label': 'Tướng theo quân',
        },
        icon('flag'),
      ) as HTMLButtonElement;
      this.followBtn.addEventListener('click', () => {
        const next = !this.followBtn!.classList.contains('on');
        this.followBtn!.classList.toggle('on', next);
        this.cb.onAutoFollow(next);
      });
      this.el.append(this.followBtn);
    }
    if (opts.orders) this.el.append(orders);
    this.el.hidden = true;
    parent.append(this.el);
    document.addEventListener('keydown', this.onKeyDown);
  }

  private key(e: KeyboardEvent): void {
    if (this.el.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase();
    if (this.opts.orders) {
      if (k === 'z') this.cb.onOrder('defend');
      else if (k === 'x') this.cb.onOrder('hold');
      else if (k === 'c') this.cb.onOrder('attack');
    }
    if (k === 'm' && this.opts.gold && this.opts.miners !== false) this.cb.onHireMiner();
  }

  /** Gọi mỗi khung; chỉ chạm DOM khi số liệu đổi. */
  update(st: LanePanelState, visible: boolean): void {
    const key = `${visible}|${Math.floor(st.gold)}|${st.miners}|${st.maxMiners}|${st.canHire}|${st.order}|${st.commanderAuto}`;
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !visible;
    this.gold.textContent = formatNumber(Math.floor(st.gold));
    this.minerTxt.textContent = `${st.miners}/${st.maxMiners}`;
    this.minerBtn.disabled = !st.canHire;
    this.minerBtn.title = `Thuê thêm thợ mỏ (${st.minerCost} vàng, tối đa ${st.maxMiners}) · Phím M`;
    for (const [o, b] of this.orderBtns) b.classList.toggle('on', st.order === o);
    this.followBtn?.classList.toggle('on', !!st.commanderAuto);
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.el.remove();
  }
}
