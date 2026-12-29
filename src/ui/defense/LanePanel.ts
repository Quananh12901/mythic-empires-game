import { sfx } from '../../audio/Sfx';
import { formatNumber } from '../../utils/format';
import { h } from '../dom';

/** Số liệu bảng cần mỗi khung, lấy từ mô phỏng Đấu trường. */
export interface LanePanelState {
  gold: number;
  miners: number;
  maxMiners: number;
  minerCost: number;
  canHire: boolean;
}

/** Bảng vàng trong trận: số vàng đang có và nút thuê thợ mỏ (phím M). Tên nút nằm ở chú thích khi rê chuột hoặc giữ tay. */
export class LanePanel {
  readonly el: HTMLElement;
  private gold: HTMLElement;
  private minerBtn: HTMLButtonElement;
  private minerTxt: HTMLElement;
  private last = '';
  private onKeyDown = (e: KeyboardEvent) => this.key(e);

  constructor(
    parent: HTMLElement,
    private onHireMiner: () => void,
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
      this.onHireMiner();
    });

    const goldChip = h('div.s-gold', { title: 'Vàng trong trận: thợ mỏ đào về, hạ địch được thưởng, mỗi giây tự có thêm một ít. Dùng để gọi lính.' }, h('span.s-coin'), this.gold);
    this.el = h('div.lane-panel.frame', {}, goldChip, this.minerBtn);
    this.el.hidden = true;
    parent.append(this.el);
    document.addEventListener('keydown', this.onKeyDown);
  }

  private key(e: KeyboardEvent): void {
    if (this.el.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    if (e.key.toLowerCase() === 'm') this.onHireMiner();
  }

  /** Gọi mỗi khung; chỉ chạm DOM khi số liệu đổi. */
  update(st: LanePanelState, visible: boolean): void {
    const key = `${visible}|${Math.floor(st.gold)}|${st.miners}|${st.maxMiners}|${st.canHire}`;
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !visible;
    this.gold.textContent = formatNumber(Math.floor(st.gold));
    this.minerTxt.textContent = `${st.miners}/${st.maxMiners}`;
    this.minerBtn.disabled = !st.canHire;
    this.minerBtn.title = `Thuê thêm thợ mỏ (${st.minerCost} vàng, tối đa ${st.maxMiners}) · Phím M`;
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.el.remove();
  }
}
