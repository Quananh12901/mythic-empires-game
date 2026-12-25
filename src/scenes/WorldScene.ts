import Phaser from 'phaser';
import { getDef, textureFor } from '../config/buildings';
import { LEVELS_PER_TIER, tierColor, tierLabel, tierOf } from '../config/evolution';
import { CAMERA, MAP_IMAGE_H, MAP_IMAGE_W, MAP_TILES } from '../config/constants';
import { RESOURCE_INFO } from '../config/resources';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { BuildingInstance, GridPoint } from '../core/types';
import { clampToGrid, footprintCenter, worldToGrid, worldToTile } from '../systems/iso';
import { villageArtSoon } from '../systems/villageArt';
import { WALL_REACH, wallShape, type WallShape } from '../systems/wallShape';
import { wallsShowingTimer } from '../systems/wallTimers';
import { BuildingView } from '../world/BuildingView';
import { activeKingdomCiv, fetchBuildingArt, isBuildingArt, villageMapUrl } from '../world/BuildingArt';
import { CameraController } from '../world/CameraController';
import { Landscape } from '../world/Landscape';
import { Effects } from '../world/Effects';
import { GridOverlay } from '../world/GridOverlay';
import { LayoutController } from '../world/LayoutController';
import { PlacementController } from '../world/PlacementController';
import { VillageHero, walkingHeroes } from '../world/VillageHero';
import type { HeroId } from '../config/heroes';
import { sfx } from '../audio/Sfx';

type DragKind = 'pending' | 'pan' | 'moveBuilding' | 'moveGhost' | 'wallLine' | 'moveLayout' | 'layoutLine';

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

/** Bề ngang (px CSS) bảng thông tin chiếm bên trái khi điện thoại xoay ngang, khớp với `.info-panel` trong kingdom.css. */
const SHEET_LEFT_W = 320;

/** Cảnh chính: bản đồ, công trình, camera và thao tác chạm/kéo. */
export class WorldScene extends Phaser.Scene {
  private cameraCtl!: CameraController;
  private views = new Map<string, BuildingView>();
  /** Công trình vừa tiến hóa, để bỏ hiệu ứng "Lên cấp" thường. */
  private justEvolved = new Set<string>();
  private crowdAt = 0;
  private crowdSize = 0;
  private landscape!: Landscape;
  private ground!: Phaser.GameObjects.Image;
  private layoutChanged = false;
  private fx!: Effects;
  private overlay!: GridOverlay;
  private placement!: PlacementController;
  private layout!: LayoutController;
  private session: PointerSession | null = null;
  private selectedId: string | null = null;
  private moveTarget: { id: string; x: number; y: number; valid: boolean } | null = null;
  private tickClock = 0;
  private dpr = 1;
  private unsubs: (() => void)[] = [];
  /** Tướng trong đội hình đi dạo trong làng, mỗi tướng một người. */
  private walkers = new Map<HeroId, VillageHero>();

  constructor() {
    super('World');
  }

  create(): void {
    const ctx = game();
    this.dpr = (this.game.registry.get('dpr') as number) ?? 1;

    this.ground = this.add.image(0, 0, 'map').setOrigin(0).setDepth(0).setDisplaySize(MAP_IMAGE_W, MAP_IMAGE_H);
    this.landscape = new Landscape(this);
    this.landscape.sync(ctx.buildings.list());
    this.fx = new Effects(this);
    this.overlay = new GridOverlay(this);
    this.placement = new PlacementController(this, this.overlay, ctx.buildings, ctx.resources, (st) =>
      bus.emit('world:placementState', st),
    );

    this.layout = new LayoutController(
      this,
      this.overlay,
      this.views,
      () => {
        this.select(null);
        this.placement.cancel();
        this.setPlanning(true);
        this.cameraCtl.stop();
        this.cameraCtl.setZoom(this.cameraCtl.minZoom * CAMERA.startZoomFactor);
        const mid = footprintCenter(0, 0, MAP_TILES);
        this.cameraCtl.centerOn(mid.x, mid.y, 300);
      },
      () => this.setPlanning(false),
      () => (this.layoutChanged = true),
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
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, this.onArtLoaded, this);
    this.fetchSoon();
    bus.emit('world:ready');
  }

  update(_time: number, delta: number): void {
    const ctx = game();
    this.cameraCtl.update(delta);
    if (this.layoutChanged) {
      this.layoutChanged = false;
      // Đang sửa làng thì đường đi và cây cối theo bản nháp.
      this.landscape.sync(ctx.layout?.arrange(ctx.buildings.list()) ?? ctx.buildings.list());
      this.fetchSoon();
      const timed = wallsShowingTimer(ctx.buildings.list());
      for (const v of this.views.values()) if (v.isWall) v.showTimer(timed.has(v.id));
    }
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
    for (const w of this.walkers.values()) w.update(delta);
    this.landscape.life.update(delta);
  }

  /** Nạp ngầm tranh sắp cần, để đặt công trình mới hoặc lên bậc là có tranh ngay. */
  private fetchSoon(): void {
    fetchBuildingArt(this, villageArtSoon(game().buildings.list(), activeKingdomCiv()));
  }

  /** Tranh công trình về sau khi đã vào làng: thay cho nhà và bóng xây đang dùng hình tạm. */
  private onArtLoaded(key: string): void {
    if (!isBuildingArt(key)) return;
    this.views.forEach((v) => v.refreshArt());
    this.placement.refreshArt();
  }

  /** Đội hình đổi: thêm người đi dạo cho tướng mới vào đội, bỏ tướng đã rời. */
  private syncWalkers(): void {
    const list = walkingHeroes();
    for (const [id, w] of this.walkers) {
      if (!list.includes(id)) {
        w.destroy();
        this.walkers.delete(id);
      }
    }
    list.forEach((id, i) => {
      if (!this.walkers.has(id)) this.walkers.set(id, new VillageHero(this, id, i));
    });
  }

  // ---------- Đồng bộ với hệ thống ----------

  /** Đổi mặt đất khi nền văn minh của làng đổi (bản thử chưa chọn phe thì theo tướng dẫn đầu). */
  private syncGround(): void {
    const civ = activeKingdomCiv();
    this.landscape.setCiv(civ);
    const key = civ === this.registry.get('mapCiv') ? 'map' : `map-${civ}`;
    const apply = () => {
      if (!this.sys.isActive() || activeKingdomCiv() !== civ) return;
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.ground.setTexture(key).setDisplaySize(MAP_IMAGE_W, MAP_IMAGE_H);
    };
    if (this.textures.exists(key)) return apply();
    this.load.once(`filecomplete-image-${key}`, apply);
    this.load.image(key, villageMapUrl(civ));
    this.load.start();
  }

  private setupBus(): void {
    const ctx = game();
    this.syncGround();
    this.unsubs.push(bus.on('hero:changed', () => this.syncGround()));
    const heroPath = () => {
      this.layoutChanged = true;
      this.walkers.forEach((w) => w.onBuildingsChanged());
    };
    this.unsubs.push(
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
        v.sync(building, v.isWall ? this.wallShapeAt(building.x, building.y) : undefined);
        this.layout.onBuilding(building);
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
        if (this.crowd() <= 4) this.playEvolution(building.id, toTier);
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
        const nth = this.crowd();
        if (nth > 16) return;
        v.celebrate();
        if (nth > 3) return;
        const c = v.center();
        this.landscape.life.cheer(c.x, c.y);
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
      bus.on('world:placementState', st => this.setPlanning(!!st || this.layout.active)),
      bus.on('ui:editVillage', () => this.layout.open()),
      bus.on('ui:layout', (a) => this.layout.act(a)),
      bus.on('ui:night', night => this.landscape.setNight(night)),
      bus.on('ui:camera', action => {
        this.cameraCtl.stop();
        if (action === 'home') {
          const hall = ctx.buildings.list().find(b => b.type === 'townhall');
          if (!hall) return;
          const center = footprintCenter(hall.x, hall.y, getDef(hall.type).size);
          this.select(null);
          this.cameraCtl.setZoom(this.cameraCtl.minZoom * CAMERA.startZoomFactor);
          this.cameraCtl.centerOn(center.x, center.y);
        } else {
          const {width,height} = this.scale.gameSize;
          this.cameraCtl.smoothZoomAt(action === 'in' ? 1.32 : 1 / 1.32, width / 2, height / 2);
        }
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
        if (this.sheetSide()) {
          this.select(id);
          this.keepClearOfSheet(b, true);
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

  /** Làm mờ cây cối và người đi dạo để nhìn rõ mặt bằng. */
  private setPlanning(on: boolean): void {
    this.landscape.setPlacing(on);
    this.walkers.forEach((w) => w.setAlpha(on ? 0.25 : 1));
  }

  /**
   * Thứ tự của công trình này trong lượt xong cùng lúc. Nâng cả trăm đoạn tường một lần thì vài đoạn đầu
   * có hiệu ứng là đủ, làm hết sẽ giật hình và chữ chồng lên nhau.
   */
  private crowd(): number {
    const now = this.time.now;
    if (now - this.crowdAt > 300) this.crowdSize = 0;
    this.crowdAt = now;
    return ++this.crowdSize;
  }

  private playEvolution(id: string, tier: number, fromTexture?: string): void {
    const v = this.views.get(id);
    if (!v) return;
    v.evolve(tier, fromTexture);
    this.time.delayedCall(560, () => {
      this.cameras.main.shake(380, 0.0035);
      const c = v.center();
      this.landscape.life.cheer(c.x, c.y);
      this.fx.floatText(c.x, v.topY() - 10, `Tiến hóa ${tierLabel(tier)}!`, tierColor(tier).css, this.textScale() * 1.25);
    });
  }

  private addView(b: BuildingInstance): BuildingView {
    const v = new BuildingView(this, b, this.fx);
    this.views.set(b.id, v);
    v.setOverlayScale(this.overlayScale());
    return v;
  }

  /** Hình dáng ô tường tại (x, y). Đoạn đang được kéo đi không còn tính là hàng xóm. */
  private wallShapeAt(x: number, y: number): WallShape {
    const m = game().buildings;
    const moving = this.moveTarget?.id;
    return wallShape(x, y, (gx, gy) => m.isWallAt(gx, gy) && m.ownerAt(gx, gy) !== moving);
  }

  private refreshAllWalls(): void {
    for (const b of game().buildings.list()) if (b.type === 'wall') this.views.get(b.id)?.sync(b, this.wallShapeAt(b.x, b.y));
  }

  /** Dựng lại hình dáng của các ô tường chịu ảnh hưởng khi ô (x, y) thay đổi. */
  private refreshWallsAround(x: number, y: number): void {
    const m = game().buildings;
    for (const [dx, dy] of WALL_REACH) {
      const id = m.ownerAt(x + dx, y + dy);
      const b = id ? m.get(id) : undefined;
      if (b?.type === 'wall') this.views.get(b.id)?.sync(b, this.wallShapeAt(b.x, b.y));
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
      this.keepClearOfSheet(b);
    } else {
      this.selectedId = null;
      this.overlay.showSelection(null);
    }
    bus.emit('world:selected', { id: this.selectedId });
  }

  /** Trên điện thoại bảng thông tin chiếm nửa dưới (cầm dọc) hoặc cột bên trái (xoay ngang): đưa công trình sang phần còn trống. */
  private keepClearOfSheet(b: BuildingInstance, force = false): void {
    const sheet = this.sheetSide();
    if (!sheet) return;
    const cam = this.cameras.main;
    const target = this.sheetFocusPoint(b);
    const screenY = (target.y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2;
    if (sheet === 'left') {
      const covered = SHEET_LEFT_W * this.dpr;
      const screenX = (target.x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2;
      const edge = 60 * this.dpr;
      if (!force && screenX > covered + edge && screenX < cam.width - edge && screenY > cam.height * 0.2 && screenY < cam.height * 0.85) return;
      this.cameraCtl.centerOn(target.x - covered / 2 / cam.zoom, target.y, 300);
      return;
    }
    if (!force && screenY > cam.height * 0.16 && screenY < cam.height * 0.42) return;
    this.cameraCtl.centerOn(target.x, target.y + (cam.height * 0.16) / cam.zoom, 300);
  }

  /** Bảng thông tin nằm phía nào trên điện thoại, khớp với `.info-panel` trong kingdom.css. Máy tính thì bảng ở góc, không cần dời cảnh. */
  private sheetSide(): 'bottom' | 'left' | null {
    const w = this.scale.gameSize.width / this.dpr;
    const h = this.scale.gameSize.height / this.dpr;
    if (h <= 500 && w > h) return 'left';
    return w <= 760 ? 'bottom' : null;
  }

  /** Điểm giữa phần nhìn thấy của công trình (từ đỉnh tranh tới chân đế). */
  private sheetFocusPoint(b: BuildingInstance): { x: number; y: number } {
    const v = this.views.get(b.id);
    const c = footprintCenter(b.x, b.y, getDef(b.type).size);
    if (!v) return c;
    return { x: c.x, y: (v.topY() + c.y) / 2 };
  }

  private hitBuilding(wx: number, wy: number): BuildingView | null {
    // Đang sửa làng thì công trình nằm trong khay không nhận chạm.
    const draft = game().layout;
    const sorted = [...this.views.values()].filter((v) => !draft || draft.spot(v.id)).sort((a, b) => b.depth - a.depth);
    // Tháp và mặt tường cao hơn ô của nó: chỉ nhận chạm khi phía sau không có công trình nào.
    return sorted.find((v) => v.hitTest(wx, wy)) ?? sorted.find((v) => v.isWall && v.hitImage(wx, wy)) ?? null;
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
      if (this.layout.active) return;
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
    if (this.layout.active) {
      onSelected = this.layout.onSelected(w.x, w.y);
      grab = g;
    } else if (onGhost && this.placement.anchor) {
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
    if (this.layout.active && !p.isDown) {
      const at = this.cameraCtl.screenToWorld(p.x, p.y);
      this.layout.hover(at.x, at.y);
    }
    if (!s || s.id !== p.id || !p.isDown) return;
    const now = performance.now();
    const dx = p.x - s.lastX;
    const dy = p.y - s.lastY;

    if (s.kind === 'pending') {
      const dist = Phaser.Math.Distance.Between(p.x, p.y, s.startX, s.startY);
      if (dist < CAMERA.dragThreshold * this.dpr) return;
      if (this.layout.active && (this.layout.drawing || s.onSelected)) {
        if (this.layout.drawing) {
          s.kind = 'layoutLine';
          const from = this.cameraCtl.screenToWorld(s.startX, s.startY);
          this.layout.beginLine(from.x, from.y);
        } else {
          s.kind = 'moveLayout';
          this.layout.beginDrag();
        }
      } else if (s.onGhost) {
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
      case 'layoutLine':
        this.layout.lineTo(w.x, w.y);
        break;
      case 'moveLayout': {
        const g = worldToGrid(w.x, w.y);
        this.layout.dragTo(g.x - s.grab.x, g.y - s.grab.y);
        break;
      }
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
      case 'moveLayout':
        this.layout.endDrag(true);
        break;
      case 'layoutLine':
        this.layout.endLine(true);
        break;
      default:
        break;
    }
  }

  private cancelSession(): void {
    if (this.session?.kind === 'moveBuilding') this.endMove(false);
    if (this.session?.kind === 'moveLayout') this.layout.endDrag(false);
    if (this.session?.kind === 'layoutLine') this.layout.endLine(false);
    this.session = null;
  }

  private onTap(wx: number, wy: number): void {
    const ctx = game();
    if (this.layout.active) return this.layout.tap(wx, wy, this.hitBuilding(wx, wy));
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
    for (const [id, hero] of this.walkers) {
      if (!hero.hit(wx, wy, 13 / this.cameraCtl.userZoom)) continue;
      sfx.ui();
      bus.emit('ui:openHeroes', { focus: id });
      return;
    }
    if (this.landscape.life.tap(wx, wy)) {
      sfx.ui();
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
    if (v.isWall) this.refreshWallsAround(v.x, v.y);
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
    v.setDisplayPosition(c.x, c.y, v.isWall ? this.wallShapeAt(c.x, c.y) : undefined);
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
    } else {
      if (commit && moved && !t.valid) bus.emit('toast', { text: 'Vị trí không hợp lệ, công trình đã quay về chỗ cũ', kind: 'error' });
      v.sync(b);
    }
    if (v.isWall) {
      this.refreshWallsAround(oldX, oldY);
      this.refreshWallsAround(b.x, b.y);
    }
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
    this.landscape.life.setOverlayScale(s);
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
