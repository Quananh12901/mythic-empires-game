import type Phaser from 'phaser';
import { AGE_DECOR, AGE_SHEET, DECOR_BY_BUILDING, MEADOW, PROP_SHEET, type DecorSpec } from '../config/villageDecor';
import { MAP_TILES } from '../config/constants';
import { getDef } from '../config/buildings';
import { tierOf } from '../config/evolution';
import type { BuildingInstance, GridPoint } from '../core/types';
import { game } from '../core/GameContext';
import { gridToWorld } from '../systems/iso';
import { seeded, spotBeside, standingDepth, type Footprint } from '../systems/villageLayout';

/** Điểm trên lối mòn, để hoa cỏ không mọc giữa đường. */
export type TrailPoint = { x: number; y: number };

export interface Lamp {
  x: number;
  y: number;
}

/** Số cụm hoa cỏ rải trên đồng khi làng còn trống. */
const MEADOW_COUNT = 133;

/**
 * Đồ trang trí đứng yên trong làng: vật dụng cạnh công trình, đồ trưng theo kỷ nguyên, hoa cỏ trên đồng.
 * Chỉ để nhìn: không chiếm ô, không nhận chạm. Vị trí tính lại mỗi khi làng đổi bố cục nên luôn nhường đất cho công trình.
 */
export class VillageDecor {
  private items: Phaser.GameObjects.Image[] = [];
  /** Đèn đang có, Landscape dùng để khoét sáng lớp đêm. */
  lamps: Lamp[] = [];
  /** Cụm hoa trên đồng, bướm bay quanh đây. */
  flowers: TrailPoint[] = [];
  private alpha = 1;

  constructor(private scene: Phaser.Scene) {}

  sync(buildings: readonly BuildingInstance[], trails: readonly TrailPoint[]): void {
    this.items.forEach((i) => i.destroy());
    this.items = [];
    this.lamps = [];
    this.flowers = [];
    if (!this.scene.textures.exists(PROP_SHEET.key)) return;
    const sites = buildings.map((b) => ({ x: b.x, y: b.y, size: getDef(b.type).size }));
    /** Ô đã có vật, để hai vật không chồng lên nhau. */
    const taken = new Set<number>();
    const key = (x: number, y: number) => y * MAP_TILES + x;
    const blocked = (x: number, y: number) => taken.has(key(x, y)) || game().buildings.ownerAt(x, y) !== null;

    const seen = new Set<string>();
    for (const b of buildings) {
      const specs = DECOR_BY_BUILDING[b.type];
      // Đồ riêng chỉ đặt cạnh công trình đầu tiên mỗi loại. Nhà dân thì nhà nào cũng có vườn.
      if (!specs || (seen.has(b.type) && b.type !== 'house')) continue;
      seen.add(b.type);
      const site = { x: b.x, y: b.y, size: getDef(b.type).size };
      for (const s of specs) this.place(PROP_SHEET.key, s, site, sites, blocked, taken, key);
      if (b.type === 'townhall') {
        const age = Math.min(5, tierOf(Math.max(1, b.level)));
        for (const s of AGE_DECOR) this.place(AGE_SHEET.key, { ...s, frame: s.frame + age - 1 }, site, sites, blocked, taken, key);
      }
    }
    this.scatter(sites, trails, blocked);
    this.setAlpha(this.alpha);
  }

  setAlpha(a: number): void {
    this.alpha = a;
    for (const i of this.items) i.setAlpha(a);
  }

  private place(
    sheet: string,
    spec: DecorSpec,
    site: Footprint,
    sites: readonly Footprint[],
    blocked: (x: number, y: number) => boolean,
    taken: Set<number>,
    key: (x: number, y: number) => number,
  ): void {
    const spot = spotBeside(site, spec.gap, spec.from, spec.room ?? 1, blocked);
    if (!spot) return;
    const reach = Math.floor((spec.room ?? 1) / 2);
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) taken.add(key(spot.x + dx, spot.y + dy));
    const p = this.add(sheet, spec.frame, spec.width, spot, sites);
    if (spec.lit) this.lamps.push(p);
  }

  private add(sheet: string, frame: number, width: number, tile: GridPoint, sites: readonly Footprint[], jitter = { x: 0, y: 0 }): TrailPoint {
    const g = { x: tile.x + 0.5 + jitter.x, y: tile.y + 0.5 + jitter.y };
    const p = gridToWorld(g.x, g.y);
    const meta = sheet === AGE_SHEET.key ? AGE_SHEET : PROP_SHEET;
    const im = this.scene.add
      .image(p.x, p.y + 4, sheet, frame)
      .setOrigin(0.5, meta.foot)
      .setScale(width / meta.art)
      .setDepth(standingDepth(g.x, g.y, sites) - 0.5);
    this.items.push(im);
    return p;
  }

  /** Rải hoa cỏ theo cụm: mỗi lần chọn một chỗ rồi mọc hai ba khóm gần nhau, giống ngoài đồng hơn là rải đều. */
  private scatter(sites: readonly Footprint[], trails: readonly TrailPoint[], blocked: (x: number, y: number) => boolean): void {
    const rand = seeded(20261222);
    const total = MEADOW.reduce((s, m) => s + m.weight, 0);
    const pick = () => {
      let r = rand() * total;
      for (const m of MEADOW) if ((r -= m.weight) <= 0) return m;
      return MEADOW[0];
    };
    let left = MEADOW_COUNT;
    while (left > 0) {
      const cx = 1 + rand() * (MAP_TILES - 2);
      const cy = 1 + rand() * (MAP_TILES - 2);
      const n = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < n && left > 0; i++, left--) {
        // Rút đủ số ngẫu nhiên trước khi bỏ qua, để hoa ở chỗ khác không đổi chỗ khi xây thêm nhà.
        const gx = cx + (rand() - 0.5) * 3.4;
        const gy = cy + (rand() - 0.5) * 3.4;
        const kind = pick();
        const k = 0.8 + rand() * 0.45;
        const flip = rand() < 0.5;
        const tile = { x: Math.floor(gx), y: Math.floor(gy) };
        if (tile.x < 0 || tile.y < 0 || tile.x >= MAP_TILES || tile.y >= MAP_TILES || blocked(tile.x, tile.y)) continue;
        const p = gridToWorld(gx, gy);
        if (trails.some((t) => Math.abs(t.x - p.x) < 22 && Math.abs(t.y - p.y) < 14)) continue;
        this.add(PROP_SHEET.key, kind.frame, kind.width * k, tile, sites, { x: gx - tile.x - 0.5, y: gy - tile.y - 0.5 });
        if (flip) this.items[this.items.length - 1].setFlipX(true);
        if (kind.frame <= 2) this.flowers.push(p);
      }
    }
  }
}
