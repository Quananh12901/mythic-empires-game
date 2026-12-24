/** Thanh Sửa làng: nút trên cùng, khay công trình ở đáy, việc làm được với phần đang chọn, và bảng Mẫu bố cục. */
import { sfx } from '../../audio/Sfx';
import { getDef } from '../../config/buildings';
import { bus, type LayoutAction, type LayoutState } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { LayoutSave } from '../../core/types';
import { LAYOUT_SLOTS } from '../../systems/layoutEditor';
import { NO_KEYS } from '../../utils/keyHint';
import { villagePicture } from '../campaign/villagePicture';
import { button, buildingThumb } from '../common';
import { h, icon, type ICONS } from '../dom';
import { anyModalOpen, confirmDialog, openModal } from '../Modal';
import { toast } from '../Toast';

const act = (a: LayoutAction) => bus.emit('ui:layout', a);

export class LayoutBar {
  private status = h('span');
  private hint = h('p.le-hint', { 'aria-live': 'polite' });
  private picked = h('div.le-picked');
  private tray = h('div.le-tray', { role: 'group', 'aria-label': 'Khay công trình' });
  private undoBtn = this.tool('undo', 'Hoàn tác', () => act({ do: 'undo' }), 'Quay lại một bước (Ctrl+Z)');
  private rangeBtn = this.tool('target', 'Tầm bắn', () => act({ do: 'ranges' }), 'Hiện tầm bắn của mọi tháp canh');
  private storeAllBtn = this.tool('box', 'Cất hết', () => act({ do: 'storeAll' }), 'Đưa cả làng vào khay để xếp lại từ đầu');
  private slotsBtn = this.tool('list', 'Mẫu', () => openSlots(), 'Cất hoặc dùng lại một bố cục');
  private drillBtn = this.tool('swords', 'Đánh thử', () => this.drill(), 'Đem quân của bạn đánh vào bố cục đang xếp');
  private saveBtn = button('Lưu', { variant: 'gold', onClick: () => act({ do: 'save' }) });
  private root = h(
    'div.le',
    { hidden: true },
    h(
      'div.le-top.frame',
      {},
      h('div.le-title', {}, h('strong', {}, 'Sửa làng'), this.status),
      button('Huỷ', { variant: 'ghost', onClick: () => this.leave() }),
      this.saveBtn,
    ),
    h('div.le-dock', {}, this.hint, this.picked, this.tray, h('div.le-tools', {}, this.undoBtn, this.rangeBtn, this.storeAllBtn, this.slotsBtn, this.drillBtn)),
  );
  private trayKey = '';

  constructor(private hud: HTMLElement) {
    hud.append(this.root);
    bus.on('world:layout', (st) => this.render(st));
    document.addEventListener('keydown', (e) => this.onKey(e));
    // Chuột chỉ lăn dọc: đổi thành kéo ngang khay.
    this.tray.addEventListener(
      'wheel',
      (e) => {
        if (this.tray.scrollWidth <= this.tray.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        this.tray.scrollLeft += e.deltaY;
      },
      { passive: false },
    );
  }

  private tool(ic: keyof typeof ICONS, label: string, run: () => void, title: string): HTMLButtonElement {
    return h('button.le-tool', { type: 'button', title, onclick: run }, icon(ic), h('span', {}, label));
  }

  private onKey(e: KeyboardEvent): void {
    if (this.root.hidden || anyModalOpen() || document.body.classList.contains('in-arena')) return;
    if (e.key === 'Escape') act({ do: 'drop' });
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') act({ do: 'undo' });
    else if (e.key === 'Delete' || e.key === 'Backspace') act({ do: 'store' });
    else if (e.key === 'r' || e.key === 'R') act({ do: 'rotate' });
    else return;
    e.preventDefault();
  }

  private leave(): void {
    if (!game().layout?.dirty) return act({ do: 'close' });
    confirmDialog('Bỏ bố cục này?', 'Làng sẽ trở về như trước khi sửa. Các mẫu đã cất vẫn còn.', 'Bỏ bố cục', () => act({ do: 'close' }), true);
  }

  private drill(): void {
    const left = game().layout?.stored ?? 0;
    if (left) return toast(`Còn ${left} công trình trong khay. Đặt hết ra sân rồi mới đánh thử được`, 'error');
    bus.emit('ui:enterAssault', { kind: 'drill' });
  }

  private render(st: LayoutState | null): void {
    const ed = game().layout;
    const on = !!st && !!ed;
    this.root.hidden = !on;
    this.hud.classList.toggle('editing', on);
    if (!on) {
      this.trayKey = '';
      return;
    }
    const { stored, dirty } = ed;
    this.status.textContent = stored ? `Còn ${stored} trong khay` : dirty ? 'Chưa lưu' : 'Chưa đổi gì';
    this.status.classList.toggle('warn', stored > 0);
    this.saveBtn.disabled = stored > 0 || !dirty;
    this.undoBtn.disabled = !ed.canUndo;
    this.drillBtn.classList.toggle('off', stored > 0);
    this.rangeBtn.setAttribute('aria-pressed', String(st.ranges));

    const groups = ed.tray();
    this.tray.hidden = !groups.length;
    // Chỉ dựng lại khay khi nội dung đổi, để không mất chỗ đang cuộn.
    const key = groups.map((g) => `${g.key}×${g.ids.length}`).join(' ');
    if (key !== this.trayKey) {
      const at = this.tray.scrollLeft;
      this.trayKey = key;
      this.tray.replaceChildren(
        ...groups.map((g) => {
          const name = `${getDef(g.type).name} cấp ${Math.max(1, g.level)}`;
          return h(
            'button.le-card',
            { type: 'button', title: name, 'aria-label': `${name}, còn ${g.ids.length}`, 'data-key': g.key, onclick: () => (sfx.ui(), act({ do: 'pick', key: g.key })) },
            h('img', { src: buildingThumb(g.type, Math.max(1, g.level)), alt: '', draggable: 'false' }),
            h('b', {}, `×${g.ids.length}`),
            h('small', {}, `Cấp ${Math.max(1, g.level)}`),
          );
        }),
      );
      this.tray.scrollLeft = at;
    }
    for (const c of this.tray.children as HTMLCollectionOf<HTMLElement>) {
      const held = c.dataset.key === st.armed;
      c.classList.toggle('picked', held);
      c.setAttribute('aria-pressed', String(held));
    }

    const [one] = st.selected;
    const type = one ? ed.type(one) : undefined;
    this.picked.hidden = !type;
    if (type) {
      const n = st.selected.length;
      const wall = type === 'wall';
      const run = wall ? ed.run(one).length : 1;
      const all = wall ? ed.wholeWall(one).length : 1;
      const more = n < run ? `Cả dải ${run}` : n < all ? `Cả tường ${all}` : '';
      this.picked.replaceChildren(
        h('strong', {}, n > 1 ? `${n} ô tường` : `${getDef(type).name} cấp ${Math.max(1, ed.level(one))}`),
        ...(more ? [button(more, { variant: 'blue', onClick: () => act({ do: 'more' }) })] : []),
        ...(wall && n > 1 ? [button('Xoay', { variant: 'blue', title: 'Xoay 90 độ (phím R)', onClick: () => act({ do: 'rotate' }) })] : []),
        button('Cất vào khay', { variant: 'ghost', title: 'Phím Delete', onClick: () => act({ do: 'store' }) }),
      );
    }

    const armed = groups.find((g) => g.key === st.armed);
    this.hint.textContent = armed
      ? armed.type === 'wall'
        ? `Kéo trên sân để vẽ một dải tường, chạm để đặt một ô. ${NO_KEYS ? 'Dùng hai ngón tay' : 'Bấm lại thẻ rồi kéo'} để dời bản đồ`
        : `Chạm chỗ trống để đặt ${getDef(armed.type).name}`
      : type
        ? 'Giữ phần đang chọn rồi kéo để dời'
        : groups.length
          ? 'Chọn một thẻ trong khay rồi chạm lên sân để đặt'
          : 'Chạm một công trình để chọn, rồi kéo để dời';
  }
}

/** Bảng Mẫu: cất bố cục đang xếp vào một trong ba ô, hoặc xếp lại theo mẫu đã cất. */
function openSlots(): void {
  const { data, layout, buildings } = game();
  if (!layout) return;
  openModal({
    title: 'Mẫu bố cục',
    subtitle: 'Cất nhiều cách xếp để đổi qua lại',
    className: 'modal-layouts',
    content: (m) => {
      const list = h('div.le-slots');
      const keep = (slot: number) => {
        const next = Array.from({ length: LAYOUT_SLOTS }, (_, i) => data.layouts?.[i] ?? null);
        next[slot] = layout.toSave();
        data.layouts = next;
        bus.emit('layouts:changed');
        toast(`Đã cất vào mẫu ${slot + 1}`, 'success');
        render();
      };
      const picture = (save: LayoutSave) =>
        villagePicture({
          civ: data.civ,
          name: '',
          level: buildings.townhallLevel(),
          buildings: buildings.list().flatMap((b) => {
            const p = Object.hasOwn(save.pos, b.id) ? save.pos[b.id] : null;
            return p ? [{ type: b.type, level: Math.max(1, b.level), x: p[0], y: p[1] }] : [];
          }),
        });
      const render = () =>
        list.replaceChildren(
          ...Array.from({ length: LAYOUT_SLOTS }, (_, i) => {
            const save = data.layouts?.[i] ?? null;
            const put = button(save ? 'Cất đè' : 'Cất vào đây', {
              variant: 'ghost',
              disabled: layout.stored > 0,
              title: layout.stored ? 'Đặt hết công trình ra sân rồi mới cất được' : undefined,
              onClick: () => (save ? confirmDialog(`Cất đè mẫu ${i + 1}?`, 'Bố cục cũ trong mẫu này sẽ mất.', 'Cất đè', () => keep(i)) : keep(i)),
            });
            return h(
              'section.le-slot',
              {},
              h('div.le-shot', {}, save ? picture(save) : h('p', {}, 'Chưa có gì')),
              h('div.le-slot-head', {}, h('strong', {}, `Mẫu ${i + 1}`), save ? h('small', {}, `Cất ngày ${new Date(save.at).toLocaleDateString('vi-VN')}`) : null),
              h(
                'div.le-slot-acts',
                {},
                put,
                save
                  ? button('Dùng mẫu', {
                      variant: 'gold',
                      onClick: () => {
                        m.close();
                        act({ do: 'load', slot: i });
                      },
                    })
                  : null,
              ),
            );
          }),
        );
      render();
      return h('div', {}, layout.stored ? h('p.le-note', {}, `Còn ${layout.stored} công trình trong khay nên chưa cất mẫu được.`) : null, list);
    },
  });
}
