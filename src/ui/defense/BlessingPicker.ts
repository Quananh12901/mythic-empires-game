import { sfx } from '../../audio/Sfx';
import { BLESSING_AUTO_MS, BLESSING_IDS, BLESSING_MAX, BLESSING_QUEUE_MS, BLESSINGS, type BlessingId } from '../../config/blessings';
import { h } from '../dom';

/** Bảng chọn Ân Điển giữa trận và hàng biểu tượng các phúc lành đang có. */
export class BlessingPicker {
  readonly owned = h('div.bless-owned', { 'aria-label': 'Ân Điển đang có' });
  private overlay: HTMLElement | null = null;
  private shown: BlessingId[] | null = null;
  private left = 0;
  private full = BLESSING_AUTO_MS;
  private bar: HTMLElement | null = null;
  private ownedKey = '';

  constructor(
    private parent: HTMLElement,
    private onPick: (id: BlessingId) => void,
    /** Lời ghi trên thẻ khi chế độ này dùng khác bản gốc. */
    private text: Partial<Record<BlessingId, string>> = {},
  ) {
    parent.append(this.owned);
    window.addEventListener('keydown', this.onKey, true);
  }

  /** Gọi mỗi khung. `dt` là thời gian thực; hết giờ thì lấy thẻ đầu. `waiting`: số lượt chọn nữa sau lượt này. */
  update(offer: BlessingId[] | null, stacks: Partial<Record<BlessingId, number>>, dt: number, waiting = 0): void {
    const key = BLESSING_IDS.map((id) => stacks[id] ?? 0).join();
    if (key !== this.ownedKey) {
      this.ownedKey = key;
      this.owned.replaceChildren(
        ...BLESSING_IDS.filter((id) => stacks[id]).map((id) =>
          h('span', { title: `${BLESSINGS[id].name}: ${this.about(id)}` }, h('img', { src: iconUrl(id), alt: BLESSINGS[id].name }), stacks[id]! > 1 ? h('b', {}, `×${stacks[id]}`) : null),
        ),
      );
    }
    if (offer !== this.shown) this.show(offer, stacks, waiting);
    if (!this.shown) return;
    this.left -= dt;
    if (this.bar) this.bar.style.transform = `scaleX(${Math.max(0, this.left / this.full)})`;
    if (this.left <= 0) this.pick(this.shown[0]);
  }

  private about(id: BlessingId): string {
    return this.text[id] ?? BLESSINGS[id].desc;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.overlay?.remove();
    this.owned.remove();
  }

  private show(offer: BlessingId[] | null, stacks: Partial<Record<BlessingId, number>>, waiting: number): void {
    this.overlay?.remove();
    this.overlay = this.bar = null;
    this.shown = offer;
    if (!offer) return;
    sfx.ui();
    this.left = this.full = waiting ? BLESSING_QUEUE_MS : BLESSING_AUTO_MS;
    this.bar = h('i');
    this.overlay = h(
      'div.bless-overlay',
      { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Chọn Ân Điển' },
      h('h2', {}, 'Chọn một Ân Điển'),
      h('p', {}, waiting ? `Có tác dụng tới hết trận. Còn ${waiting} lượt chọn nữa.` : 'Có tác dụng tới hết trận. Trận đang tạm dừng.'),
      h(
        'div.bless-cards',
        {},
        ...offer.map((id, i) => {
          const n = stacks[id] ?? 0;
          return h(
            'button.bless-card',
            { type: 'button', onclick: () => this.pick(id) },
            h('img', { src: iconUrl(id), alt: '' }),
            h('span.bless-text', {}, h('strong', {}, BLESSINGS[id].name), h('span', {}, this.about(id)), h('small', {}, n ? `Đang có ${n}/${BLESSING_MAX} tầng` : 'Mới')),
            h('kbd', {}, String(i + 1)),
          );
        }),
      ),
      h('div.bless-time', { title: 'Hết giờ thì tự lấy thẻ đầu tiên' }, this.bar),
    );
    this.parent.append(this.overlay);
  }

  private pick(id: BlessingId): void {
    sfx.unlock();
    this.onPick(id);
  }

  /** Bắt phím trước các phím gọi lính trong lúc bảng đang mở. */
  private onKey = (e: KeyboardEvent): void => {
    if (!this.shown) return;
    const id = this.shown[Number(e.key) - 1];
    if (!id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.pick(id);
  };
}

const iconUrl = (id: BlessingId): string => `assets/blessings/${id}.webp`;
