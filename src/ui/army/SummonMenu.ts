import { sfx } from '../../audio/Sfx';
import { troopDef } from '../../config/army';
import { game } from '../../core/GameContext';
import { NO_KEYS } from '../../utils/keyHint';
import { costRow } from '../common';
import { h, icon } from '../dom';

const FOLD_KEY = 'mythic.summonFolded';

/** Mặc định thu gọn trên điện thoại cho đỡ che sân, máy tính thì mở. */
function loadFolded(): boolean {
  try {
    const v = localStorage.getItem(FOLD_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch {
    /* không có bộ nhớ trình duyệt */
  }
  return typeof window !== 'undefined' && window.innerWidth <= 760;
}

function saveFolded(folded: boolean): void {
  try {
    localStorage.setItem(FOLD_KEY, folded ? '1' : '0');
  } catch {
    /* không có bộ nhớ trình duyệt */
  }
}

export function troopIcon(kind: number, cls = 'troop-icon'): HTMLImageElement {
  return h('img', { class: cls, src: `assets/army/icon_${kind}.webp`, alt: troopDef(kind).name, draggable: 'false' });
}

export interface SummonMenuOptions {
  /** Các loại lính hiện trên bảng, theo thứ tự nút. */
  kinds: number[];
  /** Phím số của nút đầu tiên (đấu trường 3, bảo vệ thành 1). */
  firstKey: number;
  /** Bảng thu gọn được (đấu trường) hay thanh cố định (bảo vệ thành). */
  collapsible: boolean;
  cap: number;
  /** Thanh cố định có nút thu gọn hàng lính (công thành). Lựa chọn được nhớ giữa các trận. */
  hideable?: boolean;
  /** Công thành: giá mua lính bằng vàng kiếm trong trận thay cho tài nguyên trong kho. */
  gold?: { cost: (kind: number) => number; have: () => number };
  /** Thử triệu hồi. Bên gọi tự kiểm tra trận và trừ tài nguyên; trả true nếu lính đã ra. */
  onSummon: (kind: number) => boolean;
}

export interface SummonMenuState {
  visible: boolean;
  count: number;
  /** ms còn lại trước khi được gọi lính tiếp. */
  waitMs: number;
  /** Trận chưa cho gọi (chưa bắt đầu, đã kết thúc). */
  blocked: boolean;
}

/**
 * Bảng nút triệu hồi lính, dùng chung cho đấu trường và bảo vệ thành.
 * Mỗi nút ghi cấp và giá triệu hồi; nút mờ khi thiếu tài nguyên, đang hồi hoặc đủ quân.
 */
export class SummonMenu {
  readonly el: HTMLElement;
  private listEl: HTMLElement;
  private summary: HTMLElement | null = null;
  private buttons = new Map<number, { btn: HTMLButtonElement; cost: HTMLElement; level: HTMLElement }>();
  private last = '';
  private toggleBtn: HTMLButtonElement | null = null;
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    const idx = Number(e.key) - this.opts.firstKey;
    const kind = this.opts.kinds[idx];
    if (kind === undefined || this.el.hidden) return;
    this.tryKind(kind);
  };

  constructor(
    parent: HTMLElement,
    private opts: SummonMenuOptions,
  ) {
    this.listEl = h('div.army-list');
    this.rebuildButtons();
    if (opts.collapsible) {
      const d = h('details.army-menu.frame');
      this.summary = h('summary.army-summary', {}, 'Triệu hồi');
      d.append(this.summary, this.listEl);
      this.el = d;
    } else {
      this.summary = h('div.army-bar-status', {}, '0/10');
      this.el = h('div.army-bar.frame', {}, this.summary, this.listEl);
      if (opts.hideable) {
        this.toggleBtn = h('button.army-fold', { type: 'button' }) as HTMLButtonElement;
        this.toggleBtn.addEventListener('click', () => {
          sfx.unlock();
          this.setFolded(!this.el.classList.contains('folded'));
        });
        this.el.append(this.toggleBtn);
        this.setFolded(loadFolded());
      }
    }
    this.el.hidden = true;
    this.refreshCosts();
    parent.append(this.el);
    document.addEventListener('keydown', this.onKey);
  }

  /** Thu gọn: chỉ còn ô số quân và nút mở lại; phím số vẫn gọi lính được. */
  private setFolded(folded: boolean): void {
    if (!this.toggleBtn) return;
    this.el.classList.toggle('folded', folded);
    this.toggleBtn.replaceChildren(icon(folded ? 'chevronUp' : 'chevronDown'));
    const label = folded ? 'Hiện hàng gọi quân' : 'Ẩn hàng gọi quân';
    this.toggleBtn.title = label;
    this.toggleBtn.setAttribute('aria-label', label);
    this.toggleBtn.setAttribute('aria-expanded', String(!folded));
    saveFolded(folded);
  }

  private rebuildButtons(): void {
    this.buttons.clear();
    this.listEl.replaceChildren();
    this.opts.kinds.forEach((kind, i) => {
      const def = troopDef(kind);
      const level = h('span.army-lv');
      const cost = h('span.army-cost');
      const btn = h(
        'button.army-btn',
        { type: 'button', title: `${def.name} (${def.role}) · Phím ${this.opts.firstKey + i}`, 'data-kind': String(kind) },
        troopIcon(kind, 'army-icon'),
        h('span.army-btn-txt', {}, h('strong', {}, def.name, level), cost),
        h('kbd', {}, String(this.opts.firstKey + i)),
      );
      btn.addEventListener('click', () => this.tryKind(kind));
      this.buttons.set(kind, { btn, cost, level });
      this.listEl.append(btn);
    });
  }

  /** Cập nhật danh sách lính và phím tắt khi người chơi đổi sang điều khiển tướng thuộc nền văn minh khác. */
  setKinds(kinds: number[], firstKey = this.opts.firstKey): void {
    const same =
      firstKey === this.opts.firstKey &&
      kinds.length === this.opts.kinds.length &&
      kinds.every((k, i) => k === this.opts.kinds[i]);
    if (same) return;
    this.opts.kinds = [...kinds];
    this.opts.firstKey = firstKey;
    this.rebuildButtons();
    this.refreshCosts();
  }

  private tryKind(kind: number): void {
    sfx.unlock();
    const b = this.buttons.get(kind)?.btn;
    if (!b || b.disabled) return;
    if (this.opts.onSummon(kind)) {
      sfx.ui();
      if (this.opts.collapsible && window.innerWidth < 760) (this.el as HTMLDetailsElement).open = false;
      this.refreshCosts();
    }
  }

  /** Vẽ lại cấp và giá (gọi khi tài nguyên hoặc cấp lính đổi). */
  refreshCosts(): void {
    const ctx = game();
    const gold = this.opts.gold;
    const have = gold ? { ...ctx.resources.all, gold: Math.floor(gold.have()) } : ctx.resources.all;
    for (const [kind, b] of this.buttons) {
      b.level.textContent = ` Cấp ${ctx.troops.level(kind)}`;
      b.cost.replaceChildren(costRow(gold ? { gold: gold.cost(kind) } : ctx.troops.summonCost(kind), have, true));
    }
    this.last = '';
  }

  /** Gọi mỗi khung; chỉ chạm DOM khi trạng thái đổi. */
  update(st: SummonMenuState): void {
    const ctx = game();
    const wait = Math.ceil(st.waitMs / 1000);
    const gold = this.opts.gold;
    const afford = this.opts.kinds.map((k) => ((gold ? gold.have() >= gold.cost(k) : ctx.troops.canAffordSummon(k)) ? 1 : 0)).join('');
    const key = `${st.visible}|${st.count}|${wait}|${st.blocked}|${afford}`;
    if (key === this.last) return;
    if (gold) this.refreshCosts();
    this.last = key;
    this.el.hidden = !st.visible;
    if (this.summary) {
      if (this.opts.collapsible) {
        const note = st.count >= this.opts.cap ? ' · đủ quân' : wait > 0 ? ` · ${wait}s` : '';
        this.summary.textContent = `Triệu hồi ${st.count}/${this.opts.cap}${note}`;
      } else {
        const sub = st.count >= this.opts.cap ? 'Đủ quân' : wait > 0 ? `Hồi ${wait}s` : NO_KEYS ? 'Gọi lính' : 'Gọi 1–4';
        this.summary.replaceChildren(h('strong', {}, `${st.count}/${this.opts.cap}`), h('small', {}, sub));
      }
    }
    const full = st.count >= this.opts.cap;
    this.opts.kinds.forEach((kind, i) => {
      const b = this.buttons.get(kind)!;
      const poor = afford[i] === '0';
      b.btn.disabled = st.blocked || full || wait > 0 || poor;
      b.btn.classList.toggle('poor', poor);
    });
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKey);
    this.el.remove();
  }
}
