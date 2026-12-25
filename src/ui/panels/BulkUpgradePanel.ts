import { BUILDING_LIST, getDef } from '../../config/buildings';
import { tierColor, tierLabel, tierOf } from '../../config/evolution';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { BuildingTypeId } from '../../core/types';
import { multiply, type UpgradeGroup } from '../../systems/BuildingManager';
import { formatDuration, formatNumber } from '../../utils/format';
import { button, buildingThumb, costRow, resourceIcon } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';

/** Tường đứng đầu vì có nhiều nhất, sau đó theo thứ tự trong cấu hình. */
const ORDER: BuildingTypeId[] = ['wall', ...BUILDING_LIST.map((d) => d.id).filter((id) => id !== 'wall')];

let lastGo = -Infinity;

/**
 * Bảng Nâng hàng loạt: công trình cùng loại, cùng cấp gộp thành một dòng, kéo thanh để chọn số lượng rồi nâng một lần.
 * `first` là loại hiện lên đầu, dùng khi mở từ bảng của một công trình.
 */
export function openBulkUpgrade(first?: BuildingTypeId): void {
  const ctx = game();
  /** Số lượng người chơi tự chọn ở từng dòng. Chưa chọn thì lấy tối đa. */
  const picked = new Map<string, number>();
  const offs: (() => void)[] = [];
  let frame = 0;
  let clock = 0;
  openModal({
    title: 'Nâng hàng loạt',
    subtitle: 'Mỗi công trình lên một cấp. Tất cả thi công cùng lúc.',
    className: 'modal-bulk',
    onClose: () => {
      cancelAnimationFrame(frame);
      window.clearInterval(clock);
      offs.forEach((off) => off());
    },
    content: (m) => {
      const list = h('div.bulk');
      const render = () => {
        const groups = ctx.buildings.upgradeGroups();
        const busy = new Map<BuildingTypeId, number>();
        for (const b of ctx.buildings.list()) if (b.task) busy.set(b.type, (busy.get(b.type) ?? 0) + 1);
        const types = ORDER.filter((t) => busy.has(t) || groups.some((g) => g.type === t));
        if (first && types.includes(first)) types.unshift(...types.splice(types.indexOf(first), 1));
        list.replaceChildren(
          ...types.map((type) =>
            h(
              'section.bulk-type',
              { 'data-type': type },
              h('h3', {}, getDef(type).name, busy.has(type) ? h('small', {}, icon('hammer'), `${busy.get(type)} đang thi công`) : null),
              busy.has(type) ? finishBar(type) : null,
              ...groups.filter((g) => g.type === type).map((g) => row(g, picked)),
            ),
          ),
          ...(types.length ? [] : [h('p.bulk-none', {}, 'Mọi công trình đã đạt cấp tối đa.')]),
        );
        // Nút vừa bấm đã bị dựng lại: giữ tiêu điểm trong bảng.
        if (document.activeElement === document.body) m.body.focus({ preventScroll: true });
      };
      // Trăm đoạn tường xong cùng lúc báo trăm lần, chỉ dựng lại một lần mỗi khung hình.
      const refresh = () => {
        cancelAnimationFrame(frame);
        if (!dragging) frame = requestAnimationFrame(render);
      };
      // Đang kéo thanh số lượng mà dựng lại thì tay kéo bị tuột: đợi thả ra.
      let dragging = false;
      list.addEventListener('pointerdown', (e) => (dragging = (e.target as HTMLElement).matches('input')));
      const release = () => {
        if (!dragging) return;
        dragging = false;
        refresh();
      };
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
      offs.push(() => {
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      });
      offs.push(bus.on('resources:changed', refresh), bus.on('building:updated', refresh));
      render();
      // Giá hoàn thành nhanh giảm dần theo thời gian còn lại.
      clock = window.setInterval(() => list.querySelectorAll<HTMLElement>('.bulk-finish').forEach((el) => paintFinish(el, el.dataset.type as BuildingTypeId)), 1000);
      return list;
    },
  });
}

/** Dòng Hoàn thành nhanh: trả tri thức để mọi công trình `type` đang thi công xong ngay. */
function finishBar(type: BuildingTypeId): HTMLElement {
  const go = button('', {
    variant: 'blue',
    cls: 'bulk-finish-go',
    onClick: () => {
      if (performance.now() - lastGo < 450) return;
      lastGo = performance.now();
      const done = game().buildings.finishAll(type);
      if (done) toast(`Đã hoàn thành ${done} ${getDef(type).name}`, 'success');
      else toast('Không đủ tri thức', 'error');
    },
  });
  const el = h('div.bulk-finish', { 'data-type': type }, h('span.bulk-finish-text'), go);
  paintFinish(el, type);
  return el;
}

function paintFinish(el: HTMLElement, type: BuildingTypeId): void {
  const p = game().buildings.finishPlan(type);
  const n = p.ids.length;
  const all = n === p.total;
  el.querySelector('.bulk-finish-text')!.textContent = all
    ? 'Trả tri thức để xong ngay, không phải chờ.'
    : `Xong hết ${p.total} cái cần ${formatNumber(p.totalCost)} tri thức.${n ? ` Bạn đủ cho ${n} cái.` : ''}`;
  const go = el.querySelector<HTMLButtonElement>('.bulk-finish-go')!;
  go.disabled = !n;
  go.replaceChildren(
    icon('bolt'),
    n ? (all ? 'Hoàn thành nhanh' : `Xong ngay ${n} cái`) : 'Thiếu tri thức',
    h('span.inline-cost', {}, resourceIcon('knowledge', 'cost-icon'), formatNumber(n ? p.cost : p.totalCost)),
  );
}

function row(g: UpgradeGroup, picked: Map<string, number>): HTMLElement {
  const ctx = game();
  const def = getDef(g.type);
  const key = `${g.type}:${g.level}`;
  const total = g.ids.length;
  const { nextLevel, evolves, seconds, cost } = g.info;
  const color = tierColor(tierOf(nextLevel)).css;
  const head = h(
    'div.bulk-name',
    {},
    h('strong', {}, `Cấp ${g.level} lên ${nextLevel}`),
    evolves ? h('span.tier-pill', { style: `--tier:${color}` }, `Tiến hóa ${tierLabel(tierOf(nextLevel))}`) : null,
    h('small', {}, `${total} cái`, h('span', {}, icon('clock'), formatDuration(seconds))),
  );
  const thumb = h('div.bulk-thumb', { style: `--tier:${color}` }, h('img', { src: buildingThumb(g.type, g.level), alt: '', draggable: 'false' }));
  if (g.locked) return h('div.bulk-row.locked', {}, thumb, head, h('p.bulk-lock', {}, icon('lock'), g.locked));

  let n = Math.min(Math.max(1, picked.get(key) ?? g.affordable), Math.max(1, g.affordable));
  const price = h('div.bulk-cost');
  const count = h('output', {}, '');
  const go = button('', {
    variant: 'gold',
    cls: 'bulk-go',
    disabled: !g.affordable,
    onClick: () => {
      // Dòng vừa nâng biến mất, dòng dưới trồi lên đúng chỗ ngón tay: bỏ qua cú bấm đúp.
      if (performance.now() - lastGo < 450) return;
      lastGo = performance.now();
      picked.delete(key);
      const done = ctx.buildings.startUpgrades(g.ids.slice(0, n));
      if (done) toast(`Đang nâng ${done} ${def.name} lên cấp ${nextLevel}`, 'success');
      else toast('Chưa nâng được', 'error');
    },
  });
  const slider = h('input', { type: 'range', min: 1, max: Math.max(1, g.affordable), step: 1, value: n, 'aria-label': `Số ${def.name} nâng lên cấp ${nextLevel}` });
  const step = (d: number, label: string) =>
    h('button.bulk-step', { type: 'button', 'aria-label': label, onclick: () => set(n + d) }, d > 0 ? '+' : '−');
  const minus = step(-1, 'Bớt một cái');
  const more = step(1, 'Thêm một cái');
  const paint = () => {
    price.replaceChildren(costRow(multiply(cost, n), ctx.resources.all));
    count.textContent = `${n}/${total}`;
    go.textContent = g.affordable ? `Nâng ${formatNumber(n)}` : 'Thiếu tài nguyên';
    minus.disabled = n <= 1;
    more.disabled = n >= g.affordable;
  };
  const set = (v: number) => {
    n = Math.min(g.affordable, Math.max(1, v));
    slider.value = String(n);
    picked.set(key, n);
    paint();
  };
  slider.addEventListener('input', () => set(Number(slider.value)));
  paint();
  return h(
    'div.bulk-row',
    { 'data-level': String(g.level) },
    thumb,
    head,
    g.affordable > 1 ? h('div.bulk-pick', {}, minus, slider, more, count) : null,
    price,
    go,
  );
}
