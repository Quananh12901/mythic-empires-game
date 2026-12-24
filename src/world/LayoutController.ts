import Phaser from 'phaser';
import { BUILDINGS } from '../config/buildings';
import { TILE_HALF_H, TILE_HALF_W } from '../config/constants';
import { isTower, TOWERS } from '../config/towers';
import { bus, type LayoutAction } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { BuildingInstance, GridPoint } from '../core/types';
import { axisLine, clampToGrid, footprintCenter, footprintCorners, worldToGrid, worldToTile } from '../systems/iso';
import { LayoutEditor, type TrayGroup } from '../systems/layoutEditor';
import { wallShape, type WallShape } from '../systems/wallShape';
import type { BuildingView } from './BuildingView';
import type { GridOverlay } from './GridOverlay';

/** Vòng tầm bắn nằm trên lưới, dưới công trình. */
const RANGE_DEPTH = 6;
/** Viền vàng phần đang chọn: trên mọi công trình, dưới ô xanh đỏ. */
const PICK_DEPTH = 940_000;

const NO_ROOM = 'Chỗ này vướng công trình khác';

/**
 * Chế độ Sửa làng trên bản đồ: vẽ bản nháp, chọn, kéo, đặt từ khay. Luật nằm ở `LayoutEditor`.
 * Không có công trình thật nào đổi chỗ cho tới khi bấm Lưu.
 */
export class LayoutController {
  private armed: string | null = null;
  private selected: string[] = [];
  private ranges = false;
  /** Đang kéo phần đã chọn: độ dời và có đặt xuống được không. */
  private drag: { dx: number; dy: number; ok: boolean } | null = null;
  /** Phần đang kéo, để tra nhanh khi vẽ tường. */
  private held: ReadonlySet<string> = new Set();
  private line: { from: GridPoint; tiles: GridPoint[] } | null = null;
  private rings: Phaser.GameObjects.Graphics;
  private marks: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private overlay: GridOverlay,
    private views: ReadonlyMap<string, BuildingView>,
    /** Dời máy quay cho cả làng nằm gọn trong màn. */
    private onOpen: () => void,
    private onClose: () => void,
    /** Mặt bằng vừa đổi: vẽ lại đường đi, cây cối. */
    private onChanged: () => void,
  ) {
    this.rings = scene.add.graphics().setDepth(RANGE_DEPTH);
    this.marks = scene.add.graphics().setDepth(PICK_DEPTH);
  }

  private get ed(): LayoutEditor {
    return game().layout!;
  }

  get active(): boolean {
    return !!game().layout;
  }

  /** Đang cầm tường trong khay: kéo trên sân là vẽ một dải. */
  get drawing(): boolean {
    return this.group()?.type === 'wall';
  }

  open(): void {
    if (this.active) return;
    game().layout = new LayoutEditor(game().buildings.list());
    this.onOpen();
    this.refresh();
    if (this.ed.stored) bus.emit('toast', { text: 'Có công trình chồng lên nhau, đã đưa vào khay để bạn đặt lại', kind: 'info' });
  }

  private close(): void {
    this.armed = null;
    this.selected = [];
    this.ranges = false;
    this.drag = null;
    this.line = null;
    game().layout = null;
    const m = game().buildings;
    for (const b of m.list()) {
      const v = this.views.get(b.id);
      v?.setPlan(null);
      v?.setDragTint(null);
      v?.sync(b, v.isWall ? wallShape(b.x, b.y, (x, y) => m.isWallAt(x, y)) : undefined);
    }
    this.rings.clear();
    this.marks.clear();
    this.overlay.hide();
    this.onClose();
    this.onChanged();
    bus.emit('world:layout', null);
  }

  act(a: LayoutAction): void {
    if (!this.active || this.drag) return;
    const { ed } = this;
    switch (a.do) {
      case 'pick':
        this.armed = this.armed === a.key ? null : a.key;
        this.selected = [];
        break;
      case 'drop':
        this.armed = null;
        this.selected = [];
        break;
      case 'store':
        ed.store(this.selected);
        this.selected = [];
        break;
      case 'storeAll':
        ed.storeAll();
        this.selected = [];
        break;
      case 'more':
        this.grow();
        break;
      case 'rotate': {
        // Xoay quanh ô giữa dải.
        const by = [...this.selected].sort((p, q) => ed.spot(p)!.x + ed.spot(p)!.y - ed.spot(q)!.x - ed.spot(q)!.y);
        if (!ed.rotate(this.selected, by[by.length >> 1])) bus.emit('toast', { text: 'Không đủ chỗ trống để xoay dải tường này', kind: 'error' });
        break;
      }
      case 'undo':
        ed.undo();
        this.selected = this.selected.filter((id) => ed.spot(id));
        break;
      case 'ranges':
        this.ranges = !this.ranges;
        break;
      case 'load': {
        const save = game().data.layouts?.[a.slot];
        if (!save) return;
        this.selected = [];
        this.armed = null;
        const left = ed.load(save);
        bus.emit('toast', left ? { text: `Đã xếp theo mẫu ${a.slot + 1}. Còn ${left} công trình trong khay`, kind: 'info' } : { text: `Đã xếp theo mẫu ${a.slot + 1}`, kind: 'success' });
        break;
      }
      case 'save':
        return this.save();
      case 'close':
        return this.close();
    }
    this.refresh();
  }

  private save(): void {
    const { ed } = this;
    if (ed.stored) return bus.emit('toast', { text: `Còn ${ed.stored} công trình trong khay. Đặt hết ra sân rồi mới lưu được`, kind: 'error' });
    const moved = game().buildings.applyLayout(ed.positions);
    if (moved < 0) return bus.emit('toast', { text: 'Bố cục này chưa hợp lệ', kind: 'error' });
    this.close();
    bus.emit('toast', { text: moved ? 'Đã lưu bố cục làng' : 'Làng không có gì thay đổi', kind: moved ? 'success' : 'info' });
  }

  /** Một ô tường, rồi cả dải thẳng, rồi cả bức tường nối liền, rồi quay về một ô. */
  private grow(): void {
    const [id] = this.selected;
    if (!id) return;
    const steps = [[id], this.ed.run(id), this.ed.wholeWall(id)];
    this.selected = steps.find((s) => s.length > this.selected.length) ?? [id];
  }

  // ---------- Chạm và kéo ----------

  /** Điểm này có nằm trên phần đang chọn không. */
  onSelected(wx: number, wy: number): boolean {
    return this.selected.some((id) => this.views.get(id)?.hitTest(wx, wy));
  }

  tap(wx: number, wy: number, hit: BuildingView | null): void {
    const g = this.group();
    let fresh: string | undefined;
    if (g) {
      const at = this.under(g, wx, wy);
      const [id] = this.ed.put(g.ids, [at]);
      if (!id) return bus.emit('toast', { text: NO_ROOM, kind: 'error' });
      fresh = id;
      // Hết loại này thì buông tay và chọn luôn cái vừa đặt, để kéo chỉnh tiếp.
      if (!this.group()) {
        this.armed = null;
        this.selected = [id];
      }
    } else {
      const id = hit && this.ed.spot(hit.id) ? hit.id : null;
      this.selected = id && !(this.selected.length === 1 && this.selected[0] === id) ? [id] : [];
    }
    this.refresh();
    if (fresh) this.views.get(fresh)?.drop();
  }

  /** Chuột rà trên sân khi đang cầm một ô khay: ô xanh hoặc đỏ dưới con trỏ. */
  hover(wx: number, wy: number): void {
    const g = this.group();
    if (!g || this.line) return;
    const at = this.under(g, wx, wy);
    this.overlay.drawFootprints([{ ...at, size: BUILDINGS[g.type].size, valid: this.ed.canPut(g.ids[0], at.x, at.y) }]);
  }

  beginDrag(): void {
    this.held = new Set(this.selected);
    this.drag = { dx: 0, dy: 0, ok: true };
    this.marks.clear();
    // Tường đứng cạnh phần vừa nhấc lên phải đổi hình.
    for (const [id, v] of this.views) if (v.isWall || this.held.has(id)) this.place(id);
  }

  /** `dx`, `dy`: con trỏ đã đi bao nhiêu ô kể từ lúc chạm xuống. */
  dragTo(dx: number, dy: number): void {
    const { drag, ed } = this;
    if (!drag) return;
    const d = ed.clampMove(this.selected, Math.round(dx), Math.round(dy));
    if (d.x === drag.dx && d.y === drag.dy) return;
    Object.assign(drag, { dx: d.x, dy: d.y, ok: ed.canMove(this.selected, d.x, d.y) });
    this.selected.forEach((id) => this.place(id));
    this.overlay.drawFootprints(this.selected.map((id) => ({ x: ed.spot(id)!.x + d.x, y: ed.spot(id)!.y + d.y, size: ed.size(id), valid: drag.ok })));
    this.drawRings();
  }

  endDrag(commit: boolean): void {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    for (const id of this.selected) this.views.get(id)?.setDragTint(null);
    const moved = drag.dx !== 0 || drag.dy !== 0;
    if (commit && moved && !this.ed.move(this.selected, drag.dx, drag.dy)) bus.emit('toast', { text: `${NO_ROOM}, đã đưa về chỗ cũ`, kind: 'error' });
    this.refresh();
  }

  beginLine(wx: number, wy: number): void {
    const from = clampToGrid(worldToTile(wx, wy).x, worldToTile(wx, wy).y, 1);
    this.line = { from, tiles: [from] };
  }

  lineTo(wx: number, wy: number): void {
    const g = this.group();
    if (!this.line || !g) return;
    const t = worldToTile(wx, wy);
    this.line.tiles = axisLine(this.line.from, clampToGrid(t.x, t.y, 1));
    let left = g.ids.length;
    this.overlay.drawFootprints(this.line.tiles.map((p) => ({ ...p, size: 1, valid: this.ed.canPut(g.ids[0], p.x, p.y) && left-- > 0 })));
  }

  endLine(commit: boolean): void {
    const g = this.group();
    const { line } = this;
    this.line = null;
    if (line && g && commit) {
      const placed = this.ed.put(g.ids, line.tiles);
      if (!placed.length) bus.emit('toast', { text: NO_ROOM, kind: 'error' });
      if (!this.group()) this.armed = null;
    }
    this.refresh();
  }

  // ---------- Vẽ ----------

  /** Dữ liệu công trình vừa đổi (lên cấp, xong giàn giáo): vẽ lại đúng chỗ trong bản nháp. */
  onBuilding(b: BuildingInstance): void {
    if (!this.active) return;
    this.ed.setLevel(b.id, b.level);
    this.place(b.id);
    bus.emit('world:layout', { armed: this.armed, selected: this.selected, ranges: this.ranges });
  }

  refresh(): void {
    if (!this.active) return;
    if (this.armed && !this.group()) this.armed = null;
    const { ed } = this;
    for (const id of this.views.keys()) this.place(id);
    this.overlay.clearFootprints();
    this.overlay.show(ed.arrange(game().buildings.list()));
    this.marks.clear();
    for (const id of this.selected) {
      const p = ed.spot(id);
      if (!p) continue;
      const pts = footprintCorners(p.x, p.y, ed.size(id));
      this.marks.fillStyle(0xffd86a, 0.24).fillPoints(pts, true).lineStyle(2.5, 0xffe08a, 1).strokePoints(pts, true);
    }
    this.drawRings();
    this.onChanged();
    bus.emit('world:layout', { armed: this.armed, selected: this.selected, ranges: this.ranges });
  }

  private group(): TrayGroup | null {
    return this.armed && this.active ? (this.ed.tray().find((g) => g.key === this.armed) ?? null) : null;
  }

  /** Ô đặt sao cho công trình nằm giữa điểm chạm. */
  private under(g: TrayGroup, wx: number, wy: number): GridPoint {
    const { size } = BUILDINGS[g.type];
    const at = worldToGrid(wx, wy);
    return clampToGrid(Math.floor(at.x - size / 2 + 0.5), Math.floor(at.y - size / 2 + 0.5), size);
  }

  private place(id: string): void {
    const v = this.views.get(id);
    if (!v) return;
    const p = this.ed.spot(id);
    v.setPlan(!!p);
    if (!p) return;
    const moving = this.drag && this.held.has(id) ? this.drag : null;
    const [x, y] = [p.x + (moving?.dx ?? 0), p.y + (moving?.dy ?? 0)];
    v.setDisplayPosition(x, y, v.isWall ? this.shape(x, y, !!moving) : undefined);
    // Cánh tường mới sinh ra khi đổi hình cũng phải ẩn hiện theo.
    v.setPlan(true);
    if (moving) v.setDragTint(moving.ok);
  }

  /** Ô tường nối với các ô cùng nhóm: phần đang kéo nối với nhau, phần đứng yên coi như phần kia không có. */
  private shape(x: number, y: number, moving: boolean): WallShape {
    const { ed, drag } = this;
    if (!drag) return wallShape(x, y, (gx, gy) => ed.isWallAt(gx, gy));
    const group = this.held;
    const [dx, dy] = moving ? [drag.dx, drag.dy] : [0, 0];
    return wallShape(x, y, (gx, gy) => ed.isWallAt(gx - dx, gy - dy) && group.has(ed.ownerAt(gx - dx, gy - dy)!) === moving);
  }

  private drawRings(): void {
    const g = this.rings.clear();
    const { ed } = this;
    for (const id of ed.ids()) {
      const type = ed.type(id)!;
      const p = ed.spot(id);
      const on = this.selected.includes(id);
      // Bẫy chỉ có tầm một ô, vẽ hết thì rối.
      if (!p || !isTower(type) || !(on || (this.ranges && type !== 'spiketrap'))) continue;
      const d = on && this.drag ? this.drag : { dx: 0, dy: 0 };
      const c = footprintCenter(p.x + d.dx, p.y + d.dy, ed.size(id));
      const { range, minRange } = TOWERS[type];
      // Vòng tròn bán kính r ô trên lưới nghiêng là một hình bầu dục.
      const wide = (r: number) => [r * Math.SQRT2 * TILE_HALF_W * 2, r * Math.SQRT2 * TILE_HALF_H * 2] as const;
      g.fillStyle(0xff6a55, on ? 0.14 : 0.05).fillEllipse(c.x, c.y, ...wide(range), 72);
      g.lineStyle(on ? 2.5 : 1.5, 0xff8a70, on ? 0.95 : 0.55).strokeEllipse(c.x, c.y, ...wide(range), 72);
      if (minRange && on) g.lineStyle(2, 0xcfe9ff, 0.8).strokeEllipse(c.x, c.y, ...wide(minRange), 72);
    }
  }
}
