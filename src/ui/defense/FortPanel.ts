import { sfx } from '../../audio/Sfx';
import type { DefenseSim } from '../../battle/DefenseSim';
import { ENEMY_TYPES, type EnemyType } from '../../config/defense';
import {
  FORT,
  FORT_AIM,
  FORT_AIMS,
  FORT_DEFS,
  FORT_PLANS,
  FORT_TYPES,
  fortBudget,
  fortPoints,
  fortRow,
  planFort,
  ROUTE_LABEL,
  scoutWave,
  type FortAim,
  type FortPiece,
  type FortType,
} from '../../config/fort';
import { h, icon } from '../dom';
import { fortIcon } from '../fortBoard';
import { toast } from '../Toast';

export interface FortPanelCallbacks {
  /** Lưu bố phòng mới lúc chuẩn bị. Trả về câu báo lỗi nếu không hợp lệ. */
  onLayout: (list: FortPiece[]) => string | null;
  onToggle: (open: boolean) => void;
}

type Phase = 'deploy' | 'fight' | 'result';

/**
 * Bảng Bố phòng của Thủ thành. Lúc chuẩn bị: bày công sự theo điểm, bản bày được lưu lại.
 * Trong trận: dựng thêm, nâng bậc, sửa, đổi cách ngắm bằng vàng trong trận. Chạm ô ngay trên sân.
 */
export class FortPanel {
  readonly el: HTMLElement;
  readonly openBtn: HTMLButtonElement;
  readonly scout: HTMLElement;
  open = false;
  pick: FortType | null = 'arrow';
  sel: number | null = null;
  private body = h('div.fort-body');
  private phase: Phase = 'deploy';
  private sim: DefenseSim | null = null;
  private last = '';
  private lastScout = '';
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.phase === 'result') return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (e.key === 'b' || e.key === 'B') this.setOpen(!this.open);
  };

  constructor(
    parent: HTMLElement,
    private castleLevel: number,
    private layout: FortPiece[],
    private cb: FortPanelCallbacks,
  ) {
    this.el = h('div.fort-panel.frame', { role: 'region', 'aria-label': 'Bố phòng' }, this.body);
    this.el.hidden = true;
    this.openBtn = h(
      'button.a-btn.fort-open',
      { type: 'button', title: 'Mở Bố phòng: dựng, nâng, sửa công sự bằng vàng trong trận · Phím B' },
      icon('hammer'),
      h('span', {}, 'Bố phòng'),
    ) as HTMLButtonElement;
    this.openBtn.addEventListener('click', () => this.setOpen(true));
    this.openBtn.hidden = true;
    this.scout = h('div.fort-scout.frame', { 'aria-live': 'polite' });
    parent.append(this.el, this.openBtn, this.scout);
    document.addEventListener('keydown', this.onKey);
  }

  setPhase(phase: Phase): void {
    this.phase = phase;
    this.sel = null;
    this.last = '';
    if (phase !== 'deploy' || this.open) this.setOpen(false, true);
    this.openBtn.hidden = phase !== 'fight';
    this.scout.hidden = phase === 'result';
  }

  setOpen(open: boolean, quiet = false): void {
    if (this.open === open) return;
    this.open = open;
    this.sel = null;
    this.last = '';
    this.el.hidden = !open;
    this.openBtn.classList.toggle('on', open);
    if (!quiet) {
      sfx.unlock();
      sfx.ui();
    }
    if (open && this.sim) this.update(this.sim, true);
    this.cb.onToggle(open);
  }

  /** Chạm một ô trên sân. */
  tapCell(cell: number): void {
    const sim = this.sim;
    if (!sim) return;
    sfx.unlock();
    const here = this.phase === 'fight' ? !!sim.fortAt(cell) : this.layout.some((p) => p.cell === cell);
    if (here) this.sel = this.sel === cell ? null : cell;
    else if (this.pick && this.phase === 'fight') {
      const why = sim.buildBlock(this.pick, cell);
      if (why) toast(why, 'error');
      else sim.buildFort(this.pick, cell);
      this.sel = null;
    } else if (this.pick) this.setLayout([...this.layout, { type: this.pick, cell }]);
    this.last = '';
    this.update(sim, true);
  }

  private setLayout(list: FortPiece[]): void {
    const err = this.cb.onLayout(list);
    if (err) {
      toast(err, 'error');
      return;
    }
    sfx.ui();
    this.layout = list;
    this.last = '';
  }

  update(sim: DefenseSim, force = false): void {
    this.sim = sim;
    this.updateScout(sim);
    if (!this.open) return;
    const b = this.sel !== null ? sim.fortAt(this.sel) : undefined;
    if (this.phase === 'fight' && this.sel !== null && !b) this.sel = null;
    const c = b && this.phase === 'fight' ? sim.fortCosts(b) : null;
    const key = [this.phase, Math.floor(sim.gold), this.pick, this.sel, b?.level, b?.aim, c?.upgrade, c?.repair, sim.forts.length, sim.time < sim.fortBuildAt].join('|');
    if (!force && key === this.last) return;
    this.last = key;
    this.render(sim);
  }

  private updateScout(sim: DefenseSim): void {
    const next = this.phase === 'deploy' ? 1 : sim.wave + 1;
    const wait = Math.ceil((sim.nextWaveAt - sim.time) / 1000);
    const show = this.phase !== 'result' && next <= sim.totalWaves;
    const soon = this.phase === 'fight' && wait <= 8;
    const key = `${show}|${next}|${soon ? wait : ''}`;
    if (key === this.lastScout) return;
    this.lastScout = key;
    this.scout.hidden = !show;
    if (!show) return;
    this.scout.classList.toggle('soon', soon);
    const rows = scoutWave(sim.stage, next, sim.totalWaves);
    this.scout.replaceChildren(
      h('strong', {}, `Đợt ${next}${soon ? ` sau ${Math.max(0, wait)} giây` : ''}`),
      ...rows.map((r, i) => {
        const list = Object.entries(r) as [EnemyType, number][];
        return h(
          'div.fs-row',
          { class: list.length ? undefined : 'none' },
          h('b', {}, ['Trên', 'Giữa', 'Dưới'][i]),
          h('span', {}, list.length ? list.map(([t, n]) => `${n} ${ENEMY_TYPES[t].name}`).join(', ') : 'không có địch'),
        );
      }),
    );
  }

  private render(sim: DefenseSim): void {
    const fight = this.phase === 'fight';
    const used = fortPoints(this.layout);
    const max = fortBudget(this.castleLevel);
    const count = (t: FortType) => (fight ? sim.forts.filter((f) => f.type === t && f.side === 'ally').length : this.layout.filter((p) => p.type === t).length);
    const palette = FORT_TYPES.map((t) => {
      const d = FORT_DEFS[t];
      const full = count(t) >= d.max;
      const poor = fight ? sim.gold < d.gold : used + d.points > max;
      return h(
        'button.fort-pick',
        {
          type: 'button',
          class: `${this.pick === t && this.sel === null ? 'on ' : ''}${full || poor ? 'poor' : ''}`.trim() || undefined,
          'aria-pressed': String(this.pick === t),
          title: `${d.desc} ${d.counter}`,
          onclick: () => {
            this.pick = t;
            this.sel = null;
            sfx.ui();
            this.last = '';
            this.update(sim, true);
          },
        },
        fortIcon(t),
        h('strong', {}, d.name),
        h('small', {}, fight ? h('span.d-ord-gold', {}, h('span.s-coin'), d.gold) : `${d.points} điểm`, ` · ${count(t)}/${d.max}`),
      );
    });
    this.body.replaceChildren(
      h(
        'div.fort-head',
        {},
        h('strong', {}, 'Bố phòng'),
        h('span.fort-budget', {}, fight ? `${Math.floor(sim.gold)} vàng` : `${used}/${max} điểm`),
        ...(fight
          ? []
          : [
              h(
                'select.fort-plan',
                {
                  'aria-label': 'Chọn kiểu bày sẵn',
                  onchange: (e) => {
                    const v = Number((e.target as HTMLSelectElement).value);
                    this.sel = null;
                    this.setLayout(planFort(v, this.castleLevel));
                    this.update(sim, true);
                  },
                },
                h('option', { value: '', selected: true, disabled: true }, 'Kiểu bày sẵn'),
                ...FORT_PLANS.map((p) => h('option', { value: String(p.id) }, `${p.name}: ${p.note}`)),
              ),
              h(
                'button.btn.btn-ghost.fort-small',
                {
                  type: 'button',
                  onclick: () => {
                    this.sel = null;
                    this.setLayout([]);
                    this.update(sim, true);
                  },
                },
                'Gỡ hết',
              ),
            ]),
        h('button.btn.btn-gold.fort-small', { type: 'button', onclick: () => this.setOpen(false) }, 'Xong'),
      ),
      h('div.fort-palette', {}, ...palette),
      this.info(sim, fight),
    );
  }

  /** Dòng dưới: thông tin loại đang chọn, hoặc thao tác với công sự đang chọn trên sân. */
  private info(sim: DefenseSim, fight: boolean): HTMLElement {
    const sel = this.sel;
    const piece = this.layout.find((p) => p.cell === sel);
    const live = sel !== null && fight ? sim.fortAt(sel) : undefined;
    const type = live?.type ?? (sel !== null ? piece?.type : null);
    if (sel === null || !type) {
      const d = this.pick ? FORT_DEFS[this.pick] : null;
      return h('p.fort-info', {}, d ? `${d.name}: ${d.desc} ${d.counter} Chạm ô trống trên sân để đặt, chạm công sự để chỉnh.` : 'Chọn một công sự.');
    }
    const d = FORT_DEFS[type];
    const aim = live?.aim ?? piece?.aim ?? d.aim;
    const act = (label: string, cost: number | null, ok: boolean, run: () => void) =>
      h(
        'button.btn.btn-ghost.fort-small',
        {
          type: 'button',
          disabled: !ok,
          onclick: () => {
            run();
            sfx.ui();
            this.last = '';
            this.update(sim, true);
          },
        },
        label,
        cost ? h('span.d-ord-gold', {}, h('span.s-coin'), cost) : null,
      );
    const u = live ? sim.unit(live.unitId) : undefined;
    const costs = live ? sim.fortCosts(live) : null;
    const actions = live
      ? [
          costs!.upgrade ? act(`Nâng bậc ${live.level + 1}`, costs!.upgrade, sim.gold >= costs!.upgrade, () => sim.upgradeFort(live.id)) : null,
          costs!.repair ? act('Sửa', costs!.repair, sim.gold >= costs!.repair, () => sim.repairFort(live.id)) : null,
          act('Gỡ', null, true, () => sim.removeFort(live.id)),
        ]
      : [act('Gỡ', null, true, () => this.setLayout(this.layout.filter((p) => p.cell !== sel)))];
    const status = live ? (type === 'trap' ? `Còn sập ${live.charges} lần.` : `Bậc ${live.level}/${FORT.maxLevel}${u ? `, còn ${Math.ceil((u.hp / u.maxHp) * 100)}% máu` : ''}.`) : d.desc;
    return h(
      'div.fort-info.sel',
      {},
      h('span', {}, h('strong', {}, `${d.name}, ${ROUTE_LABEL[fortRow(sel)].toLowerCase()}. `), status),
      h(
        'div.fort-actions',
        {},
        d.aim
          ? h(
              'label.fort-aim',
              {},
              'Ngắm ',
              h(
                'select',
                {
                  onchange: (e) => {
                    const v = (e.target as HTMLSelectElement).value as FortAim;
                    if (live) sim.aimFort(live.id, v);
                    else this.setLayout(this.layout.map((p) => (p.cell === sel ? { ...p, aim: v } : p)));
                    this.last = '';
                    this.update(sim, true);
                  },
                },
                ...FORT_AIMS.map((a) => h('option', { value: a, selected: a === aim }, FORT_AIM[a].label)),
              ),
            )
          : null,
        ...actions,
      ),
    );
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKey);
    this.el.remove();
    this.openBtn.remove();
    this.scout.remove();
  }
}
