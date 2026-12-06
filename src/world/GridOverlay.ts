import Phaser from 'phaser';
import { COLORS, MAP_TILES } from '../config/constants';
import { getDef } from '../config/buildings';
import type { BuildingInstance, GridPoint } from '../core/types';
import { footprintCorners, gridToWorld } from '../systems/iso';

const GRID_DEPTH = 5;
/** Vùng xanh/đỏ vẽ trên cả bóng công trình để luôn nhìn thấy. */
const FOOTPRINT_DEPTH = 950_000;

/** Lưới ô và vùng chiếm chỗ xanh/đỏ. Chỉ hiện khi xây hoặc di chuyển công trình. */
export class GridOverlay {
  private grid: Phaser.GameObjects.Graphics;
  private occupied: Phaser.GameObjects.Graphics;
  private footprint: Phaser.GameObjects.Graphics;
  private selection: Phaser.GameObjects.Graphics;
  private visible = false;
  private selectionTween?: Phaser.Tweens.Tween;

  constructor(private scene: Phaser.Scene) {
    this.grid = scene.add.graphics().setDepth(GRID_DEPTH).setAlpha(0);
    this.occupied = scene.add.graphics().setDepth(GRID_DEPTH).setAlpha(0);
    this.footprint = scene.add.graphics().setDepth(FOOTPRINT_DEPTH);
    this.selection = scene.add.graphics().setDepth(GRID_DEPTH);
    this.drawGrid();
  }

  private drawGrid(): void {
    const g = this.grid;
    g.clear();
    // Viền ngoài đậm hơn để thấy rõ vùng được phép xây.
    const corners = footprintCorners(0, 0, MAP_TILES);
    g.fillStyle(0x0c1d10, 0.12);
    g.fillPoints(corners, true);
    g.lineStyle(1, COLORS.gridLine, 0.16);
    for (let i = 1; i < MAP_TILES; i++) {
      const a = gridToWorld(i, 0);
      const b = gridToWorld(i, MAP_TILES);
      g.lineBetween(a.x, a.y, b.x, b.y);
      const c = gridToWorld(0, i);
      const d = gridToWorld(MAP_TILES, i);
      g.lineBetween(c.x, c.y, d.x, d.y);
    }
    g.lineStyle(2, 0xffe9a8, 0.55);
    g.strokePoints(corners, true);
  }

  show(buildings: readonly BuildingInstance[], ignoreId?: string): void {
    this.occupied.clear();
    this.occupied.fillStyle(0x000000, 0.16);
    for (const b of buildings) {
      if (b.id === ignoreId) continue;
      this.occupied.fillPoints(footprintCorners(b.x, b.y, getDef(b.type).size), true);
    }
    if (this.visible) return;
    this.visible = true;
    this.scene.tweens.add({ targets: [this.grid, this.occupied], alpha: 1, duration: 180 });
  }

  hide(): void {
    this.footprint.clear();
    if (!this.visible) return;
    this.visible = false;
    this.scene.tweens.add({ targets: [this.grid, this.occupied], alpha: 0, duration: 180 });
  }

  /** Vẽ vùng chiếm chỗ cho một hoặc nhiều vị trí. */
  drawFootprints(items: { x: number; y: number; size: number; valid: boolean }[]): void {
    const g = this.footprint;
    g.clear();
    for (const it of items) {
      const pts = footprintCorners(it.x, it.y, it.size);
      const color = it.valid ? COLORS.valid : COLORS.invalid;
      g.fillStyle(color, 0.3);
      g.fillPoints(pts, true);
      g.lineStyle(2.5, color, 1);
      g.strokePoints(pts, true);
    }
  }

  clearFootprints(): void {
    this.footprint.clear();
  }

  /** Viền vàng nhấp nháy quanh công trình đang chọn. */
  showSelection(p: GridPoint | null, size = 1, depth = GRID_DEPTH): void {
    this.selectionTween?.stop();
    const g = this.selection;
    g.clear();
    if (!p) return;
    // Ngay trên công trình được chọn, dưới các công trình đứng trước nó.
    g.setDepth(depth + 1);
    const pts = footprintCorners(p.x, p.y, size);
    g.fillStyle(0xffd86a, 0.1);
    g.fillPoints(pts, true);
    g.lineStyle(2.5, 0xffd86a, 1);
    g.strokePoints(pts, true);
    g.setAlpha(1);
    this.selectionTween = this.scene.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0.45 },
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
