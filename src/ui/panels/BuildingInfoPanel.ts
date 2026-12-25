import { getDef, hasTierArt } from '../../config/buildings';
import { tierColor, tierLabel, tierOf } from '../../config/evolution';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { BuildingInstance } from '../../core/types';
import { formatDuration, formatNumber } from '../../utils/format';
import { buildingThumb, button, costRow, resourceIcon } from '../common';
import { h, icon } from '../dom';
import { requirementList, statCompare, statList, tierTrack } from '../evolutionUi';
import { confirmDialog } from '../Modal';
import { openBulkUpgrade } from './BulkUpgradePanel';
import { openEvolution } from './EvolutionPanel';
import { toast } from '../Toast';

/** Bảng thông tin công trình đang chọn, nằm phía dưới màn hình. */
export class BuildingInfoPanel {
  private root: HTMLElement;
  private id: string | null = null;
  private timer: number | null = null;

  constructor(parent: HTMLElement) {
    this.root = h('section.info-panel.frame', { 'aria-live': 'polite' });
    this.root.hidden = true;
    parent.append(this.root);
    const rerender = ({ building }: { building: BuildingInstance }) => {
      if (building.id === this.id) this.render();
    };
    bus.on('building:updated', rerender);
    bus.on('building:taskComplete', rerender);
    bus.on('resources:changed', () => this.id && this.render());
    bus.on('building:removed', ({ id }) => id === this.id && this.show(null));
  }

  show(id: string | null): void {
    const fresh = id !== this.id;
    this.id = id;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!id) {
      this.root.classList.remove('open');
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.add('open'));
    this.render();
    if (fresh) this.root.scrollTop = 0;
    // Cập nhật đồng hồ đếm ngược và sản lượng đang tích trữ.
    this.timer = window.setInterval(() => this.renderLive(), 500);
  }

  private render(): void {
    const ctx = game();
    const b = this.id ? ctx.buildings.get(this.id) : undefined;
    if (!b) return this.show(null);
    const def = getDef(b.type);
    const info = ctx.buildings.upgradeInfo(b);
    const close = h('button.panel-close', { type: 'button', 'aria-label': 'Đóng' }, icon('close'));
    close.addEventListener('click', () => bus.emit('ui:deselect'));

    const shown = Math.max(1, b.level);
    const tier = tierOf(shown);
    const levelText = b.level === 0 ? 'Đang xây dựng' : `Cấp ${b.level}/${def.maxLevel}`;
    const head = h(
      'header.info-head',
      {},
      h('div.info-thumb', { style: `--tier:${tierColor(tier).css}` }, h('img', { src: buildingThumb(b.type, shown), alt: '', draggable: 'false' })),
      h(
        'div.info-title',
        {},
        h('h3', {}, def.name),
        h('div.info-pills', {}, h('span.level-pill', {}, levelText), b.level > 0 ? h('span.tier-pill', { style: `--tier:${tierColor(tier).css}` }, tierLabel(tier)) : null),
      ),
      close,
    );

    const prod = def.production;
    const body = h('div.info-body', {}, h('p.info-desc', {}, def.description));
    if (b.level > 0) body.append(tierTrack(b.type, b.level, () => openEvolution(b)));

    // Số lượng và sản lượng đang tích trữ.
    const live = h('div.info-stats');
    if (prod && b.level > 0) {
      live.append(h('div.stat.stat-live', { 'data-live': 'pending' }, h('span.stat-label', {}, 'Đang có'), h('strong', {}, resourceIcon(prod.resource, 'stat-icon'), '0')));
    }
    if (b.type !== 'townhall') {
      live.append(stat('Số lượng', `${ctx.buildings.count(b.type)}/${ctx.buildings.limitFor(b.type)}`));
    }
    if (live.childElementCount) body.append(live);

    const actions = h('div.info-actions');
    if (b.task) {
      const label = b.task.kind === 'build' ? 'Đang xây' : `Đang nâng lên cấp ${b.level + 1}`;
      body.append(
        h(
          'div.task-box',
          {},
          h('div.task-label', {}, icon('hammer'), label, h('span.task-time', { 'data-live': 'time' }, '')),
          h('div.bar', {}, h('div.bar-fill', { 'data-live': 'bar' })),
        ),
      );
      if (b.level > 0) body.append(h('div.section-label', {}, 'Chỉ số khi xong'), statCompare(b.type, b.level, b.level + 1));
      const cost = ctx.buildings.speedUpCost(b);
      actions.append(
        button(h('span', {}, icon('bolt'), ' Hoàn thành ngay ', h('span.inline-cost', { 'data-live': 'speed' }, resourceIcon('knowledge', 'cost-icon'), String(cost))), {
          variant: 'blue',
          onClick: () => {
            const r = ctx.buildings.finishNow(b.id);
            if (!r.ok) toast(r.reason ?? 'Không thể hoàn thành', 'error');
          },
        }),
      );
    } else if (!info.maxed) {
      const nextTier = tierOf(info.nextLevel);
      const next = h('div.upgrade-box', { class: info.evolves ? 'evolve' : undefined, style: `--tier:${tierColor(nextTier).css}` });
      const title = info.evolves
        ? h('span.upgrade-name', {}, `Tiến hóa lên ${tierLabel(nextTier)}`)
        : h('span.upgrade-name', {}, `Nâng lên cấp ${info.nextLevel}`);
      next.append(h('div.upgrade-title', {}, title, h('span.muted', {}, icon('clock'), formatDuration(info.seconds))));
      if (info.evolves) {
        const art = hasTierArt(b.type, nextTier);
        next.append(
          h(
            'div.evolve-art',
            {},
            h('img', { src: buildingThumb(b.type, b.level), alt: tierLabel(tier), draggable: 'false' }),
            h('span.evolve-arrow', { 'aria-hidden': 'true' }, '→'),
            h('img', { src: buildingThumb(b.type, info.nextLevel), alt: tierLabel(nextTier), draggable: 'false', class: art ? 'next' : 'next no-art' }),
          ),
        );
        if (!art) next.append(h('p.evo-note', {}, 'Bậc này chưa có tranh riêng, ngoại hình giữ nguyên'));
      }
      next.append(statCompare(b.type, shown, info.nextLevel));
      const reqs = requirementList(info.requirements);
      if (reqs) next.append(h('div.section-label', {}, 'Điều kiện'), reqs);
      next.append(costRow(info.cost, ctx.resources.all));
      if (!info.ok && info.reason) next.append(h('div.warn', {}, info.reason));
      body.append(next);
      actions.append(
        button(h('span', {}, icon('arrowUp'), info.evolves ? ' Tiến hóa' : ' Nâng cấp'), {
          variant: 'gold',
          cls: info.evolves ? 'btn-evolve' : undefined,
          disabled: !info.ok,
          title: info.reason,
          onClick: () => {
            const r = ctx.buildings.startUpgrade(b.id);
            if (!r.ok) toast(r.reason ?? 'Không thể nâng cấp', 'error');
            else if (info.seconds > 0) toast(info.evolves ? `${def.name} bắt đầu tiến hóa` : `Bắt đầu nâng cấp ${def.name}`, 'success');
          },
        }),
      );
    } else {
      body.append(statList(b.type, b.level), h('div.maxed', {}, 'Đã đạt cấp tối đa'));
    }

    // Có từ hai cái cùng loại còn nâng được thì cho nâng chung.
    if (ctx.buildings.list().filter((o) => o.type === b.type && o.level < def.maxLevel).length > 1) {
      actions.append(button('Nâng hàng loạt', { variant: 'blue', cls: 'bulk-open', onClick: () => openBulkUpgrade(b.type) }));
    }
    if (prod && b.level > 0) {
      actions.append(
        button(h('span', {}, resourceIcon(prod.resource, 'btn-res'), ' Thu hoạch'), {
          variant: 'green',
          cls: 'collect-btn',
          onClick: () => {
            const n = ctx.buildings.collect(b.id);
            if (!n) toast('Chưa có gì để thu hoạch', 'info');
          },
        }),
      );
    }
    if (b.type === 'herohall' && b.level > 0) {
      actions.append(
        button('Mở Đại sảnh tướng', {
          variant: 'blue',
          onClick: () => bus.emit('ui:openHeroes'),
        }),
      );
    }
    if (b.type === 'wall') {
      actions.append(
        button(h('span', {}, icon('trash'), ' Dỡ bỏ'), {
          variant: 'red',
          onClick: () =>
            confirmDialog('Dỡ bỏ tường', 'Đoạn tường này sẽ bị xoá và không được hoàn lại tài nguyên.', 'Dỡ bỏ', () => {
              ctx.buildings.remove(b.id);
            }, true),
        }),
      );
    }
    const hint = h('p.move-hint', {}, icon('move'), 'Giữ và kéo công trình để di chuyển');

    this.root.replaceChildren(head, body, actions, hint);
    this.renderLive();
  }

  /** Chỉ cập nhật các con số thay đổi theo thời gian, không dựng lại cả bảng. */
  private renderLive(): void {
    const ctx = game();
    const b = this.id ? ctx.buildings.get(this.id) : undefined;
    if (!b) return;
    const now = Date.now();
    const q = (k: string) => this.root.querySelector<HTMLElement>(`[data-live="${k}"]`);
    const pending = q('pending');
    if (pending) {
      const v = ctx.buildings.pending(b);
      pending.querySelector('strong')!.textContent = formatNumber(v);
      const btn = this.root.querySelector<HTMLButtonElement>('.collect-btn');
      if (btn) btn.disabled = v <= 0 || !!b.task;
    }
    if (b.task) {
      const left = Math.max(0, (b.task.end - now) / 1000);
      const total = Math.max(1, b.task.end - b.task.start);
      const time = q('time');
      if (time) time.textContent = formatDuration(left);
      const bar = q('bar');
      if (bar) bar.style.width = `${Math.min(100, ((now - b.task.start) / total) * 100)}%`;
      const speed = q('speed');
      if (speed) speed.lastChild!.textContent = String(ctx.buildings.speedUpCost(b));
    }
  }
}

function stat(label: string, value: string, iconEl?: HTMLElement): HTMLElement {
  return h('div.stat', {}, h('span.stat-label', {}, label), h('strong', {}, iconEl ?? '', value));
}
