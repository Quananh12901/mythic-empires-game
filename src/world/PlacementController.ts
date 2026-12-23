import Phaser from 'phaser';
import { costFor, getDef } from '../config/buildings';
import { MAP_TILES } from '../config/constants';
import type { PlacementState } from '../core/EventBus';
import type { BuildingTypeId, GridPoint } from '../core/types';
import { multiply, type BuildingManager } from '../systems/BuildingManager';
import { axisLine, clampToGrid, footprintCorners } from '../systems/iso';
import type { ResourceManager } from '../systems/ResourceManager';
import { wallShape } from '../systems/wallShape';
import { createBuildingImage, positionBuildingImage } from './BuildingArt';
import type { GridOverlay } from './GridOverlay';
import { createWallImage, positionWallImage, wallArmFrames, wallNodeFrame } from './WallArt';

const GHOST_DEPTH_BONUS = 400_000;

/** Đặt công trình mới: bóng mờ theo lưới, xanh/đỏ, kéo để đổi chỗ, tường kéo thành đoạn dài. */
export class PlacementController {
  type: BuildingTypeId | null = null;
  private size = 1;
  private tiles: GridPoint[] = [];
  private valid: boolean[] = [];
  private ghosts: Phaser.GameObjects.Image[] = [];
  private lineStart: GridPoint | null = null;
  private direction: GridPoint = { x: 1, y: 0 };

  constructor(
    private scene: Phaser.Scene,
    private overlay: GridOverlay,
    private buildings: BuildingManager,
    private resources: ResourceManager,
    private onChange: (state: PlacementState | null) => void,
  ) {}

  get active(): boolean {
    return this.type !== null;
  }

  get isWall(): boolean {
    return this.type === 'wall';
  }

  get anchor(): GridPoint | null {
    return this.tiles[0] ?? null;
  }

  start(type: BuildingTypeId, near: GridPoint): void {
    this.cancel(false);
    this.type = type;
    this.size = getDef(type).size;
    const spot = this.findFreeSpot(near) ?? clampToGrid(near.x, near.y, this.size);
    this.tiles = [spot];
    this.overlay.show(this.buildings.list());
    this.refresh();
  }

  moveTo(p: GridPoint): void {
    if (!this.type) return;
    this.lineStart = null;
    this.tiles = [clampToGrid(p.x, p.y, this.size)];
    this.refresh();
  }

  /** Tường: kéo từ ô `a` tới ô `b` tạo một đoạn thẳng theo trục. */
  beginLine(a: GridPoint): void {
    this.lineStart = clampToGrid(a.x, a.y, 1);
  }

  dragLine(b: GridPoint): void {
    if (!this.lineStart) return;
    const end = clampToGrid(b.x, b.y, 1);
    const pts = axisLine(this.lineStart, end).slice(0, 60);
    this.tiles = pts;
    if (pts.length > 1) {
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      this.direction = { x: last.x - prev.x, y: last.y - prev.y };
    }
    this.refresh();
  }

  contains(wx: number, wy: number): boolean {
    for (const t of this.tiles) {
      const [a, b, c, d] = footprintCorners(t.x, t.y, this.size);
      const poly = new Phaser.Geom.Polygon([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]);
      if (Phaser.Geom.Polygon.Contains(poly, wx, wy)) return true;
    }
    if (!this.isWall && this.ghosts[0]) return this.ghosts[0].getBounds().contains(wx, wy);
    return false;
  }

  /** Xây theo bóng hiện tại. Trả về số công trình đã đặt. */
  confirm(): { placed: number; reason?: string; ids: string[] } {
    if (!this.type) return { placed: 0, ids: [] };
    const st = this.state();
    if (!st) return { placed: 0, ids: [] };
    if (st.validCount === 0) return { placed: 0, reason: st.reason ?? 'Vị trí không hợp lệ', ids: [] };
    const before = new Set(this.buildings.list().map((b) => b.id));
    let placed = 0;
    if (this.isWall) {
      placed = this.buildings.buildWalls(this.tiles);
    } else {
      const check = this.buildings.canBuy(this.type);
      if (!check.ok) return { placed: 0, reason: check.reason, ids: [] };
      placed = this.buildings.build(this.type, this.tiles[0].x, this.tiles[0].y) ? 1 : 0;
    }
    const ids = this.buildings.list().filter((b) => !before.has(b.id)).map((b) => b.id);
    if (placed === 0) return { placed, reason: 'Không đủ tài nguyên hoặc đã đạt giới hạn', ids };

    if (this.isWall && this.buildings.canBuy('wall').ok) {
      // Tiếp tục đặt tường: bóng chuyển sang ô kế tiếp theo hướng vừa kéo.
      const last = this.tiles[this.tiles.length - 1];
      this.lineStart = null;
      const next = { x: last.x + this.direction.x, y: last.y + this.direction.y };
      const inside = next.x >= 0 && next.y >= 0 && next.x < MAP_TILES && next.y < MAP_TILES;
      this.tiles = [inside ? next : last];
      this.overlay.show(this.buildings.list());
      this.refresh();
    } else {
      this.cancel();
    }
    return { placed, ids };
  }

  cancel(emit = true): void {
    this.ghosts.forEach((g) => g.destroy());
    this.ghosts = [];
    this.tiles = [];
    this.type = null;
    this.lineStart = null;
    this.overlay.clearFootprints();
    this.overlay.hide();
    if (emit) this.onChange(null);
  }

  state(): PlacementState | null {
    if (!this.type) return null;
    const def = getDef(this.type);
    const validCount = this.valid.filter(Boolean).length;
    const remaining = Math.max(0, this.buildings.limitFor(this.type) - this.buildings.count(this.type));
    const buyCount = Math.min(validCount, remaining);
    const cost = multiply(costFor(this.type, 1), Math.max(1, buyCount));
    const affordable = this.resources.canAfford(cost);
    let reason: string | undefined;
    if (remaining === 0) reason = `Đã đạt giới hạn ${def.name.toLowerCase()}`;
    else if (validCount === 0) reason = 'Vị trí đã có công trình';
    else if (!affordable) reason = 'Không đủ tài nguyên';
    return {
      type: this.type,
      mode: 'new',
      count: this.tiles.length,
      validCount: buyCount,
      valid: buyCount > 0 && affordable,
      cost,
      affordable,
      reason,
    };
  }

  /** Tranh công trình vừa tải xong: vẽ lại bóng xây. */
  refreshArt(): void {
    if (this.type && !this.isWall) this.drawGhosts();
  }

  // ---------- Nội bộ ----------

  private refresh(): void {
    if (!this.type) return;
    const type = this.type;
    this.valid = this.tiles.map((t, i) => {
      if (!this.buildings.canPlace(type, t.x, t.y).ok) return false;
      // Trùng ô trong cùng một đoạn kéo.
      return this.tiles.findIndex((o) => o.x === t.x && o.y === t.y) === i;
    });
    this.overlay.drawFootprints(this.tiles.map((t, i) => ({ ...t, size: this.size, valid: this.valid[i] })));
    this.drawGhosts();
    this.onChange(this.state());
  }

  private drawGhosts(): void {
    this.ghosts.forEach((g) => g.destroy());
    this.ghosts = [];
    if (!this.type) return;
    if (!this.isWall) {
      const img = createBuildingImage(this.scene, this.type);
      positionBuildingImage(img, this.type, this.tiles[0].x, this.tiles[0].y);
      img.setDepth(img.depth + GHOST_DEPTH_BONUS).setAlpha(0.82);
      if (!this.valid[0]) img.setTint(0xff9a9a);
      this.ghosts.push(img);
      return;
    }
    const set = new Set(this.tiles.map((t) => `${t.x},${t.y}`));
    this.tiles.forEach((t, i) => {
      const tint = this.valid[i] ? 0xd8ffe0 : 0xff9a9a;
      const shape = wallShape(t.x, t.y, (x, y) => set.has(`${x},${y}`) || this.buildings.isWallAt(x, y));
      const add = (frame: string, isArm: boolean) => {
        const img = createWallImage(this.scene, frame);
        positionWallImage(img, t.x, t.y, isArm);
        img.setDepth(img.depth + GHOST_DEPTH_BONUS).setAlpha(0.85).setTint(tint);
        this.ghosts.push(img);
      };
      wallArmFrames(shape, 1).forEach((frame) => add(frame, true));
      add(wallNodeFrame(shape, 1), false);
    });
  }

  /** Tìm ô trống gần `near` nhất theo vòng xoắn. */
  private findFreeSpot(near: GridPoint): GridPoint | null {
    if (!this.type) return null;
    const start = clampToGrid(Math.round(near.x - this.size / 2), Math.round(near.y - this.size / 2), this.size);
    for (let r = 0; r < MAP_TILES; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const p = { x: start.x + dx, y: start.y + dy };
          if (this.buildings.canPlace(this.type, p.x, p.y).ok) return p;
        }
      }
    }
    return null;
  }
}
