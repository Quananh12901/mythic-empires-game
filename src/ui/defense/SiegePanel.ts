import { sfx } from '../../audio/Sfx';
import type { DefenseSim } from '../../battle/DefenseSim';
import { ENGINE_DEFS, ENGINE_TYPES, type EngineType, type FortRoute } from '../../config/fort';
import { h } from '../dom';
import { fortIcon } from '../fortBoard';
import { toast } from '../Toast';

const ROUTES: { route: FortRoute | null; label: string }[] = [
  { route: 0, label: 'Trên' },
  { route: 1, label: 'Giữa' },
  { route: 2, label: 'Dưới' },
  { route: null, label: 'Cả ba' },
];

/** Bảng của bên công: chọn ngả cho quân và gọi khí tài bằng vàng trong trận. */
export class SiegePanel {
  readonly el: HTMLElement;
  private routeBtns: HTMLButtonElement[] = [];
  private engineBtns = new Map<EngineType, { btn: HTMLButtonElement; wait: HTMLElement }>();
  private last = '';
  private sim: DefenseSim | null = null;
  private onKey = (e: KeyboardEvent) => {
    if (this.el.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const k = e.key.toUpperCase();
    const engine = ENGINE_TYPES.find((x) => ENGINE_DEFS[x].key === k);
    if (engine) this.call(engine);
    else if (k === 'N') {
      const i = ROUTES.findIndex((r) => r.route === (this.sim?.route ?? null));
      this.setRoute(ROUTES[(i + 1) % ROUTES.length].route);
    }
  };

  constructor(
    parent: HTMLElement,
    private onRoute: (route: FortRoute | null) => void,
  ) {
    const routes = ROUTES.map(({ route, label }) => {
      const b = h('button.sp-route', { type: 'button', title: `Quân, tướng đi cùng và khí tài đánh theo ngả này · Phím N để đổi`, onclick: () => this.setRoute(route) }, label) as HTMLButtonElement;
      this.routeBtns.push(b);
      return b;
    });
    const engines = ENGINE_TYPES.map((t) => {
      const d = ENGINE_DEFS[t];
      const wait = h('span.sp-wait', { hidden: true });
      const btn = h(
        'button.sp-engine',
        { type: 'button', title: `${d.name}: ${d.desc} · Phím ${d.key}`, onclick: () => this.call(t) },
        t === 'ram' ? h('img', { src: 'assets/siege/ram.webp', alt: '', draggable: 'false' }) : fortIcon(t),
        h('strong', {}, d.name),
        h('small.d-ord-gold', {}, h('span.s-coin'), d.gold),
        h('kbd', {}, d.key),
        wait,
      ) as HTMLButtonElement;
      this.engineBtns.set(t, { btn, wait });
      return btn;
    });
    this.el = h('div.siege-panel.frame', { role: 'group', 'aria-label': 'Ngả đánh và khí tài' }, h('div.sp-routes', {}, h('span', {}, 'Ngả đánh'), ...routes), h('div.sp-engines', {}, ...engines));
    this.el.hidden = true;
    parent.append(this.el);
    document.addEventListener('keydown', this.onKey);
  }

  private setRoute(route: FortRoute | null): void {
    sfx.unlock();
    sfx.ui();
    this.onRoute(route);
  }

  private call(t: EngineType): void {
    const sim = this.sim;
    if (!sim) return;
    sfx.unlock();
    const why = sim.engineBlock(t);
    if (why) toast(why, 'error');
    else sim.callEngine(t);
  }

  update(sim: DefenseSim, visible: boolean): void {
    this.sim = sim;
    const wait = Math.ceil((sim.engineAt - sim.time) / 1000);
    const blocks = ENGINE_TYPES.map((t) => (sim.engineBlock(t) ? 1 : 0)).join('');
    const key = `${visible}|${sim.route}|${wait > 0 ? wait : 0}|${blocks}`;
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !visible;
    this.routeBtns.forEach((b, i) => {
      const on = ROUTES[i].route === sim.route;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    for (const [t, { btn, wait: w }] of this.engineBtns) {
      btn.classList.toggle('poor', !!sim.engineBlock(t));
      w.hidden = wait <= 0;
      w.textContent = `${wait}s`;
    }
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKey);
    this.el.remove();
  }
}
