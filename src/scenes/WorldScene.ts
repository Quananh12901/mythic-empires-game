import Phaser from 'phaser';
import { getDef, textureFor } from '../config/buildings';
import { LEVELS_PER_TIER, tierColor, tierLabel, tierOf } from '../config/evolution';
import { CAMERA, MAP_IMAGE_H, MAP_IMAGE_W } from '../config/constants';
import { RESOURCE_INFO } from '../config/resources';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { BuildingInstance, GridPoint } from '../core/types';
import { clampToGrid, footprintCenter, worldToGrid, worldToTile } from '../systems/iso';
import { BuildingView } from '../world/BuildingView';
import { activeKingdomCiv } from '../world/BuildingArt';
import { CameraController } from '../world/CameraController';
import { Effects } from '../world/Effects';
import { GridOverlay } from '../world/GridOverlay';
import { PlacementController } from '../world/PlacementController';
import { VillageHero } from '../world/VillageHero';
import { RaidView, raidEnemyFrames } from '../world/RaidView';
import { createFightTextures } from '../battle/fightTextures';
import { preloadKaelFrames } from '../heroes/kaelArt';
import type { HeroId } from '../config/heroes';

type DragKind = 'pending' | 'pan' | 'moveBuilding' | 'moveGhost' | 'wallLine';

interface PointerSession {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastT: number;
  vx: number;
  vy: number;
  kind: DragKind;
  /** Chạm xuống bóng xây dựng / công trình đang chọn. */
  onGhost: boolean;
  onSelected: boolean;
  grab: { x: number; y: number };
}

/** Cảnh chính: bản đồ, công trình, camera và thao tác chạm/kéo. */
export class WorldScene extends Phaser.Scene {
  private cameraCtl!: CameraController;
  private views = new Map<string, BuildingView>();
  /** Công trình vừa tiến hóa, để bỏ hiệu ứng "Lên cấp" thường. */
  private justEvolved = new Set<string>();
  private fx!: Effects;
  private overlay!: GridOverlay;
  private placement!: PlacementController;
  private session: PointerSession | null = null;
  private selectedId: string | null = null;
  private moveTarget: { id: string; x: number; y: number; valid: boolean } | null = null;
  private tickClock = 0;
  private dpr = 1;
  private unsubs: (() => void)[] = [];
  /** Tướng trong đội hình đi dạo trong làng, mỗi tướng một người. */
  private walkers = new Map<HeroId, VillageHero>();
  /** Trận Tập kích làng đang diễn ra trên bản đồ (null khi làng yên). */
  private raid: RaidView | null = null;
  private raidLoading = false;

  constructor() {
    super('World');
  }

  create(): void {
    const ctx = game();
    this.dpr = (this.game.registry.get('dpr') as number) ?? 1;

    this.add.image(0, 0, 'map').setOrigin(0).setDepth(0).setDisplaySize(MAP_IMAGE_W, MAP_IMAGE_H);
    this.fx = new Effects(this);
    this.overlay = new GridOverlay(this);
    this.placement = new PlacementController(this, this.overlay, ctx.buildings, ctx.resources, (st) =>
      bus.emit('world:placementState', st),
    );

    this.cameraCtl = new CameraController(this, this.dpr);
    this.cameraCtl.onZoomChanged = (z) => this.applyOverlayScale(z);
    this.cameraCtl.setZoom(this.cameraCtl.minZoom * CAMERA.startZoomFactor);
    const th = ctx.buildings.list().find((b) => b.type === 'townhall');
    const c = th ? footprintCenter(th.x, th.y, getDef('townhall').size) : { x: MAP_IMAGE_W / 2, y: MAP_IMAGE_H / 2 };
    this.cameraCtl.centerOn(c.x, c.y);

    for (const b of ctx.buildings.list()) this.addView(b);
    this.refreshAllWalls();
    this.applyOverlayScale(this.cameraCtl.userZoom);

    this.syncWalkers();
    this.setupInput();
    this.setupBus();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsubs.forEach((u) => u()));
    bus.emit('world:ready');
  }

  update(_time: number, delta: number): void {
    const ctx = game();
    this.cameraCtl.update(delta);
    this.tickClock += delta;
    if (this.tickClock >= 250) {
      this.tickClock = 0;
      ctx.buildings.tick();
    }
    const now = Date.now();
    for (const v of this.views.values()) {
      const b = ctx.buildings.get(v.id);
      if (b) v.update(delta, now, ctx.buildings.readyToCollect(b));
    }
    this.raid?.update(delta);
    for (const w of this.walkers.values()) w.update(delta);
  }

  // ---------- Tập kích làng ----------

  private startRaid(): void {
    if (this.raid || this.raidLoading) return;
    this.select(null);
    if (this.placement.active) bus.emit('ui:cancelPlacement');
    this.raidLoading = true;
    const begin = () => {
      this.raidLoading = false;
      if (this.raid) return;
      createFightTextures(this);
      const ctx = game();
      const team = ctx.heroes.activeTeam();
      const ids = team.length ? team : [ctx.heroes.leader()];
      this.syncWalkers();
      const heroes = ids.filter((id) => this.walkers.has(id)).map((id) => ({ heroId: id, level: ctx.heroes.level(id) || 1 }));
      const buildings = ctx.buildings
        .list()
        .filter((b) => b.level > 0)
        .map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, level: b.level }));
      this.raid = new RaidView(
        this,
        {
          views: this.views,
          walkers: this.walkers,
          fx: this.fx,
          overlayScale: () => this.overlayScale(),
          textScale: () => this.textScale(),
        },
        heroes,
        buildings,
      );
      bus.emit('raid:started', { ctl: this.raid });
    };
    preloadKaelFrames(this, raidEnemyFrames());
    if (this.load.list.size > 0 || this.load.isLoading()) {
      this.load.once(Phaser.Loader.Events.COMPLETE, begin);
      if (!this.load.isLoading()) this.load.start();
    } else begin();
  }

  private closeRaid(): void {
    if (!this.raid) return;
    this.raid.destroy();
    this.raid = null;
    bus.emit('raid:closed');
  }

  /** Đội hình đổi: thêm người đi dạo cho tướng mới vào đội, bỏ tướng đã rời, cập nhật bậc. */
  private syncWalkers(): void {
    const team = game().heroes.activeTeam();
    const list = team.length ? team : [game().heroes.leader()];
    for (const [id, w] of this.walkers) {
      if (!list.includes(id)) {
        w.destroy();
        this.walkers.delete(id);
      }
    }
    list.forEach((id, i) => {
      const w = this.walkers.get(id);
      if (w) w.refreshForm();
      else this.walkers.set(id, new VillageHero(this, id, i));
    });
  }

  // ---------- Đồng bộ với hệ thống ----------

  private setupBus(): void {
    const ctx = game();
    const heroPath = () => this.walkers.forEach((w) => w.onBuildingsChanged());
    this.unsubs.push(
      bus.on('ui:startRaid', () => this.startRaid()),
      bus.on('ui:closeRaid', () => this.closeRaid()),
      bus.on('building:added', heroPath),
      bus.on('building:updated', heroPath),
      bus.on('building:removed', heroPath),
      bus.on('hero:changed', () => {
        this.syncWalkers();
        for (const b of ctx.buildings.list()) {
          if (b.type === 'townhall') this.views.get(b.id)?.sync(b);
        }
      }),
      bus.on('building:added', ({ building }) => {
        const v = this.addView(building);
        if (building.type === 'wall') this.refreshWallsAround(building.x, building.y);
        v.drop();
      }),
      bus.on('building:updated', ({ building }) => {
        const v = this.views.get(building.id);
        if (!v) return;
        v.sync(building, building.type === 'wall' ? this.wallLinks(building) : undefined);
        if (this.selectedId === building.id) this.overlay.showSelection(building, v.size, v.depth);
      }),
      bus.on('building:removed', ({ id }) => {
        const v = this.views.get(id);
        if (!v) return;
        const { x, y } = v;
        v.destroy();
        this.views.delete(id);
        this.refreshWallsAround(x, y);
        if (this.selectedId === id) this.select(null);
      }),
      bus.on('building:evolved', ({ building, toTier }) => {
        this.justEvolved.add(building.id);
        this.playEvolution(building.id, toTier);
      }),
      bus.on('ui:playEvolution', ({ id }) => {
        const b = ctx.buildings.get(id);
        if (!b) return;
        const tier = tierOf(b.level);
        const from = tier > 1 ? textureFor(b.type, b.level - LEVELS_PER_TIER, activeKingdomCiv()) : undefined;
        this.playEvolution(id, tier, from);
      }),
      bus.on('building:taskComplete', ({ building }) => {
        const v = this.views.get(building.id);
        if (!v) return;
        // Tiến hóa đã có hiệu ứng riêng.
        if (this.justEvolved.delete(building.id)) return;
        v.celebrate();
        const c = v.center();
        const text = building.level <= 1 ? 'Hoàn thành!' : `Lên cấp ${building.level}!`;
        this.fx.floatText(c.x, v.topY() - 8, text, '#ffe48a', this.textScale());
      }),
      bus.on('building:collected', ({ building, amount }) => {
        const v = this.views.get(building.id);
        const prod = getDef(building.type).production;
        if (!v || !prod) return;
        const c = v.center();
        this.fx.sparkleAt(c.x, v.topY(), 6);
        this.fx.floatText(c.x, v.topY() - 6, `+${amount} ${RESOURCE_INFO[prod.resource].name}`, RESOURCE_INFO[prod.resource].color, this.textScale());
      }),
      bus.on('ui:startPlacement', ({ type }) => {
        this.select(null);
        const center = this.cameraCtl.screenToWorld(this.scale.gameSize.width / 2, this.scale.gameSize.height / 2);
        this.placement.start(type, worldToTile(center.x, center.y));
      }),
      bus.on('ui:cancelPlacement', () => this.placement.cancel()),
      bus.on('ui:confirmPlacement', () => this.confirmPlacement()),
      bus.on('ui:deselect', () => this.select(null)),
      bus.on('ui:focusBuilding', ({ id }) => {
        const b = ctx.buildings.get(id);
        if (!b) return;
        const c = footprintCenter(b.x, b.y, getDef(b.type).size);
        if (this.isNarrow()) {
          this.select(id);
          this.keepVisibleAboveSheet(b, true);
        } else {
          this.cameraCtl.centerOn(c.x, c.y, 400);
          this.select(id);
        }
      }),
      bus.on('resources:changed', () => {
        if (this.placement.active) bus.emit('world:placementState', this.placement.state());
      }),
    );
  }

  private playEvolution(id: string, tier: number, fromTexture?: string): void {
    const v = this.views.get(id);
    if (!v) return;
    v.evolve(tier, fromTexture);
    this.time.delayedCall(560, () => {
      this.cameras.main.shake(380, 0.0035);
      const c = v.center();
      this.fx.floatText(c.x, v.topY() - 10, `Tiến hóa ${tierLabel(tier)}!`, tierColor(tier).css, this.textScale() * 1.25);
    });
  }

  private addView(b: BuildingInstance): BuildingView {
    const v = new BuildingView(this, b, this.fx);
    this.views.set(b.id, v);
    v.setOverlayScale(this.overlayScale());
    return v;
  }

  private wallLinks(b: { x: number; y: number }) {
    const m = game().buildings;
    return { u: m.isWallAt(b.x + 1, b.y), v: m.isWallAt(b.x, b.y + 1) };
  }

  private refreshAllWalls(): void {
    const m = game().buildings;
    for (const b of m.list()) if (b.type === 'wall') this.views.get(b.id)?.sync(b, this.wallLinks(b));
  }

  /** Cập nhật đoạn nối của tường quanh ô (x, y). */
  private refreshWallsAround(x: number, y: number): void {
    const m = game().buildings;
    for (const [dx, dy] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ]) {
      const id = m.ownerAt(x + dx, y + dy);
      if (!id) continue;
      const b = m.get(id);
      if (b?.type === 'wall') this.views.get(id)?.sync(b, this.wallLinks(b));
    }
  }

  // ---------- Chọn công trình ----------

  private select(id: string | null): void {
    if (this.selectedId === id) return;
    if (this.selectedId) this.views.get(this.selectedId)?.setSelected(false);
    this.selectedId = id;
    const b = id ? game().buildings.get(id) : undefined;
    if (b) {
      const v = this.views.get(b.id);
      v?.setSelected(true);
      this.overlay.showSelection(b, getDef(b.type).size, v?.depth);
      this.keepVisibleAboveSheet(b);
    } else {
      this.selectedId = null;
      this.overlay.showSelection(null);
    }
    bus.emit('world:selected', { id: this.selectedId });
  }

  /** Trên điện thoại bảng thông tin chiếm nửa dưới: đưa công trình lên phần trên màn hình. */
  private keepVisibleAboveSheet(b: BuildingInstance, force = false): void {
    if (!this.isNarrow()) return;
    const cam = this.cameras.main;
    const target = this.sheetFocusPoint(b);
    const screenY = (target.y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2;
    if (!force && screenY > cam.height * 0.16 && screenY < cam.height * 0.42) return;
    this.cameraCtl.centerOn(target.x, target.y + (cam.height * 0.16) / cam.zoom, 300);
  }

  private isNarrow(): boolean {
    return this.scale.gameSize.width / this.dpr <= 760;
  }

  /** Điểm giữa phần nhìn thấy của công trình (từ đỉnh tranh tới chân đế). */
  private sheetFocusPoint(b: BuildingInstance): { x: number; y: number } {
    const v = this.views.get(b.id);
    const c = footprintCenter(b.x, b.y, getDef(b.type).size);
    if (!v) return c;
    return { x: c.x, y: (v.topY() + c.y) / 2 };
  }

  private hitBuilding(wx: number, wy: number): BuildingView | null {
    const sorted = [...this.views.values()].sort((a, b) => b.depth - a.depth);
    return sorted.find((v) => v.hitTest(wx, wy)) ?? null;
  }

  private hitBubble(wx: number, wy: number): BuildingView | null {
    for (const v of this.views.values()) if (v.hitBubble(wx, wy)) return v;
    return null;
  }

  // ---------- Thao tác chuột / cảm ứng ----------

  private setupInput(): void {
    this.input.addPointer(2);
    this.input.mouse?.disableContextMenu();

    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const factor = Math.pow(1.0015, -dy);
      this.cameraCtl.smoothZoomAt(Phaser.Math.Clamp(factor, 0.7, 1.4), p.x, p.y);
    });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('gameout', () => {
      if (this.session?.kind === 'pan') this.session = null;
    });

    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.placement.active) this.placement.cancel();
      else this.select(null);
    });
  }

  private activePointers(): Phaser.Input.Pointer[] {
    return this.input.manager.pointers.filter((p) => p.isDown);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    const down = this.activePointers();
    if (down.length >= 2) {
      // Hai ngón: huỷ thao tác đang dở, chuyển sang zoom.
      this.cancelSession();
      this.cameraCtl.pinchStart(down[0], down[1]);
      return;
    }
    this.cameraCtl.stop();
    const w = this.cameraCtl.screenToWorld(p.x, p.y);
    const g = worldToGrid(w.x, w.y);
    const onGhost = this.placement.active && this.placement.contains(w.x, w.y);
    let onSelected = false;
    let grab = { x: 0, y: 0 };
    if (onGhost && this.placement.anchor) {
      grab = { x: g.x - this.placement.anchor.x, y: g.y - this.placement.anchor.y };
    } else if (!this.placement.active && this.selectedId) {
      const v = this.views.get(this.selectedId);
      if (v?.hitTest(w.x, w.y)) {
        onSelected = true;
        grab = { x: g.x - v.x, y: g.y - v.y };
      }
    }
    this.session = {
      id: p.id,
      startX: p.x,
      startY: p.y,
      lastX: p.x,
      lastY: p.y,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
      kind: 'pending',
      onGhost,
      onSelected,
      grab,
    };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.cameraCtl.isPinching) {
      const down = this.activePointers();
      if (down.length >= 2) this.cameraCtl.pinchMove(down[0], down[1]);
      return;
    }
    const s = this.session;
    if (!s || s.id !== p.id || !p.isDown) return;
    const now = performance.now();
    const dx = p.x - s.lastX;
    const dy = p.y - s.lastY;

    if (s.kind === 'pending') {
      const dist = Phaser.Math.Distance.Between(p.x, p.y, s.startX, s.startY);
      if (dist < CAMERA.dragThreshold * this.dpr) return;
      if (s.onGhost) {
        if (this.placement.isWall) {
          s.kind = 'wallLine';
          const sw = this.cameraCtl.screenToWorld(s.startX, s.startY);
          this.placement.beginLine(worldToTile(sw.x, sw.y));
        } else s.kind = 'moveGhost';
      } else if (s.onSelected) {
        s.kind = 'moveBuilding';
        this.beginMove();
      } else s.kind = 'pan';
    }

    const w = this.cameraCtl.screenToWorld(p.x, p.y);
    switch (s.kind) {
      case 'pan': {
        this.cameraCtl.panBy(dx, dy);
        const dt = Math.max(1, now - s.lastT);
        s.vx = s.vx * 0.6 + (dx / dt) * 0.4;
        s.vy = s.vy * 0.6 + (dy / dt) * 0.4;
        break;
      }
      case 'moveGhost': {
        const g = worldToGrid(w.x, w.y);
        this.placement.moveTo({ x: Math.round(g.x - s.grab.x), y: Math.round(g.y - s.grab.y) });
        break;
      }
      case 'wallLine':
        this.placement.dragLine(worldToTile(w.x, w.y));
        break;
      case 'moveBuilding': {
        const g = worldToGrid(w.x, w.y);
        this.updateMove({ x: Math.round(g.x - s.grab.x), y: Math.round(g.y - s.grab.y) });
        break;
      }
    }
    s.lastX = p.x;
    s.lastY = p.y;
    s.lastT = now;
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.cameraCtl.isPinching) {
      if (this.activePointers().length < 2) this.cameraCtl.pinchEnd();
      this.session = null;
      return;
    }
    const s = this.session;
    if (!s || s.id !== p.id) return;
    this.session = null;
    const w = this.cameraCtl.screenToWorld(p.x, p.y);
    switch (s.kind) {
      case 'pending':
        this.onTap(w.x, w.y);
        break;
      case 'pan':
        if (performance.now() - s.lastT < 80) this.cameraCtl.release(s.vx, s.vy);
        break;
      case 'moveBuilding':
        this.endMove(true);
        break;
      default:
        break;
    }
  }

  private cancelSession(): void {
    if (this.session?.kind === 'moveBuilding') this.endMove(false);
    this.session = null;
  }

  private onTap(wx: number, wy: number): void {
    const ctx = game();
    if (this.raid) {
      // Trong trận: chạm đất để đưa tướng đang chọn tới đó gác.
      const g = worldToGrid(wx, wy);
      this.raid.moveSelectedTo(g.x, g.y);
      return;
    }
    if (this.raidLoading) return;
    if (this.placement.active) {
      // Chạm vào đất: chuyển bóng tới đó.
      const g = worldToGrid(wx, wy);
      const size = getDef(this.placement.type!).size;
      this.placement.moveTo(clampToGrid(Math.floor(g.x - size / 2 + 0.5), Math.floor(g.y - size / 2 + 0.5), size));
      return;
    }
    const bubble = this.hitBubble(wx, wy);
    if (bubble) {
      ctx.buildings.collect(bubble.id);
      return;
    }
    const hit = this.hitBuilding(wx, wy);
    if (hit) {
      // Chạm công trình đang sản xuất mà đã có hàng: thu luôn, giống game chiến thuật quen thuộc.
      const b = ctx.buildings.get(hit.id);
      if (b && hit.id !== this.selectedId && ctx.buildings.readyToCollect(b)) ctx.buildings.collect(hit.id);
      this.select(hit.id);
    } else {
      this.select(null);
    }
  }

  // ---------- Di chuyển công trình có sẵn ----------

  private beginMove(): void {
    const id = this.selectedId;
    const v = id ? this.views.get(id) : null;
    if (!id || !v) return;
    this.moveTarget = { id, x: v.x, y: v.y, valid: true };
    this.overlay.show(game().buildings.list(), id);
    this.overlay.showSelection(null);
    if (v.isWall) v.setLinksVisible(false);
    bus.emit('world:placementState', {
      type: v.type,
      mode: 'move',
      count: 1,
      validCount: 1,
      valid: true,
      cost: { gold: 0, wood: 0, stone: 0, knowledge: 0 },
      affordable: true,
    });
  }

  private updateMove(p: GridPoint): void {
    const t = this.moveTarget;
    if (!t) return;
    const v = this.views.get(t.id);
    if (!v) return;
    const c = clampToGrid(p.x, p.y, v.size);
    if (c.x === t.x && c.y === t.y) return;
    t.x = c.x;
    t.y = c.y;
    t.valid = game().buildings.canPlace(v.type, c.x, c.y, t.id).ok;
    v.setDisplayPosition(c.x, c.y);
    v.setDragTint(t.valid);
    this.overlay.drawFootprints([{ x: c.x, y: c.y, size: v.size, valid: t.valid }]);
  }

  private endMove(commit: boolean): void {
    const t = this.moveTarget;
    this.moveTarget = null;
    this.overlay.hide();
    bus.emit('world:placementState', null);
    if (!t) return;
    const ctx = game();
    const v = this.views.get(t.id);
    const b = ctx.buildings.get(t.id);
    if (!v || !b) return;
    v.setDragTint(null);
    const oldX = b.x;
    const oldY = b.y;
    const moved = t.x !== b.x || t.y !== b.y;
    if (commit && moved && t.valid && ctx.buildings.move(t.id, t.x, t.y)) {
      v.drop();
      if (b.type === 'wall') {
        this.refreshWallsAround(oldX, oldY);
        this.refreshWallsAround(b.x, b.y);
      }
    } else {
      if (commit && moved && !t.valid) bus.emit('toast', { text: 'Vị trí không hợp lệ, công trình đã quay về chỗ cũ', kind: 'error' });
      v.sync(b, b.type === 'wall' ? this.wallLinks(b) : undefined);
    }
    if (b.type === 'wall') v.setLinksVisible(true);
    this.overlay.showSelection(b, v.size, v.depth);
  }

  // ---------- Xây mới ----------

  private confirmPlacement(): void {
    const res = this.placement.confirm();
    if (res.placed === 0) {
      bus.emit('toast', { text: res.reason ?? 'Không thể xây ở đây', kind: 'error' });
      return;
    }
    const name = getDef(game().buildings.get(res.ids[0])?.type ?? 'house').name;
    bus.emit('toast', {
      text: res.placed > 1 ? `Đã đặt ${res.placed} đoạn ${name.toLowerCase()}` : `Bắt đầu xây ${name}`,
      kind: 'success',
    });
  }

  // ---------- Hiển thị ----------

  private overlayScale(): number {
    return Phaser.Math.Clamp(1.25 / this.cameraCtl.userZoom, 0.5, 1.5);
  }

  private textScale(): number {
    return Phaser.Math.Clamp(1.3 / this.cameraCtl.userZoom, 0.55, 1.6);
  }

  private applyOverlayScale(_z: number): void {
    const s = this.overlayScale();
    for (const v of this.views.values()) v.setOverlayScale(s);
  }

  private onResize(): void {
    const dpr = (this.game.registry.get('dpr') as number) ?? 1;
    if (dpr !== this.dpr) {
      const userZoom = this.cameraCtl.userZoom;
      this.dpr = dpr;
      this.cameraCtl.setDpr(dpr);
      this.cameraCtl.setZoom(userZoom * dpr);
    }
    this.cameraCtl.updateLimits();
  }
}
