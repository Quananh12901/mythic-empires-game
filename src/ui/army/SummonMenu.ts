import { sfx } from '../../audio/Sfx';
import { troopDef } from '../../config/army';
import { game } from '../../core/GameContext';
import { costRow } from '../common';
import { h } from '../dom';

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
  private summary: HTMLElement | null = null;
  private buttons = new Map<number, { btn: HTMLButtonElement; cost: HTMLElement; level: HTMLElement }>();
  private last = '';
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const idx = Number(e.key) - this.opts.firstKey;
    const kind = this.opts.kinds[idx];
    if (kind === undefined || this.el.hidden) return;
    this.tryKind(kind);
  };

  constructor(
    parent: HTMLElement,
    private opts: SummonMenuOptions,
  ) {
    const list = h('div.army-list');
    opts.kinds.forEach((kind, i) => {
      const def = troopDef(kind);
      const level = h('span.army-lv');
      const cost = h('span.army-cost');
      const btn = h(
        'button.army-btn',
        { type: 'button', title: `${def.name} (${def.role}) · Phím ${opts.firstKey + i}`, 'data-kind': String(kind) },
        troopIcon(kind, 'army-icon'),
        h('span.army-btn-txt', {}, h('strong', {}, def.name, level), cost),
        h('kbd', {}, String(opts.firstKey + i)),
      );
      btn.addEventListener('click', () => this.tryKind(kind));
      this.buttons.set(kind, { btn, cost, level });
      list.append(btn);
    });
    if (opts.collapsible) {
      const d = h('details.army-menu.frame');
      this.summary = h('summary.army-summary', {}, 'Triệu hồi');
      d.append(this.summary, list);
      this.el = d;
    } else {
      this.summary = h('div.army-bar-status', {}, 'Lính');
      this.el = h('div.army-bar.frame', {}, this.summary, list);
    }
    this.el.hidden = true;
    this.refreshCosts();
    parent.append(this.el);
    document.addEventListener('keydown', this.onKey);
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
      const label = this.opts.collapsible ? 'Triệu hồi' : 'Lính trên sân';
      const note = st.count >= this.opts.cap ? ' · đủ quân' : wait > 0 ? ` · ${wait}s` : '';
      this.summary.textContent = `${label} ${st.count}/${this.opts.cap}${note}`;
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
