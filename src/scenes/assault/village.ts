/** Vẽ ngôi làng trong trận Đánh làng: mặt đất, công trình, tường, bẫy, đống đổ nát, thanh máu và vùng cấm thả quân. */
import Phaser from 'phaser';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { RAID_SCALE, STEP_X, STEP_Y, toField, toTile } from '../../battle/assault/grid';
import type { RaidBuilding, RaidTrap, RaidWall } from '../../battle/assault/types';
import type { FightFx } from '../../battle/FightFx';
import { hasOrQueued } from '../../battle/loadGuard';
import { groundArt, type GroundId } from '../../config/battlefields';
import { BUILDINGS, buildingImageUrl, textureFor } from '../../config/buildings';
import type { CivId } from '../../config/civilizations';
import { MAP_IMAGE_H, MAP_IMAGE_W, MAP_TILES } from '../../config/constants';
import type { BuildingTypeId } from '../../core/types';
import { footprintBottom } from '../../systems/iso';
import type { VillagePlan } from '../../systems/villageGen';
import { wallShape } from '../../systems/wallShape';
import { flames, smoke } from '../../battle/vfx/kit';
import { applyBuildingTexture, villageMapUrl } from '../../world/BuildingArt';
import type { CameraArea } from '../../world/CameraController';
import { addWallFrames, createWallImage, WALL_SHEET, wallArmFrames, wallNodeFrame } from '../../world/WallArt';
import { fieldArea } from './fieldView';
import { seen } from './shared';

export const FIELD_W = MAP_IMAGE_W * RAID_SCALE;
export const FIELD_H = MAP_IMAGE_H * RAID_SCALE;
/** Phần đất camera nhìn được: thêm viền quanh bản đồ để kéo được ô ngoài rìa ra khỏi thanh quân ở đáy màn. */
export const RAID_AREA: CameraArea = { x: -300, y: -2400, w: FIELD_W + 600, h: FIELD_H + 4800, maxZoom: 0.95 };

const GROUND_DEPTH = -20;
const ZONE_DEPTH = -3;
/** Cánh tường nằm sau trụ hoặc tháp cùng ô (nửa ô theo chiều sâu). */
const ARM_BACK = STEP_Y / 2;

const groundKey = (civ: CivId | null): string => `raid-ground-${civ ?? 'meadow'}`;

/** Đống đổ nát hợp với từng loại công trình (tools/cut_sheets.py cắt ra năm hình). */
const RUBBLE: Partial<Record<BuildingTypeId, number>> = {
  house: 1,
  farm: 1,
  sawmill: 1,
  quarry: 2,
  academy: 2,
  forge: 2,
  herohall: 2,
  barracks: 4,
  goldvault: 4,
  townhall: 5,
};
/** Đống đổ nát nằm sát đất: người đi qua và vùng chiêu của boss luôn vẽ đè lên nó. */
const RUBBLE_DEPTH = 0.2;
/** Làng vỡ: cứ chừng này (ms) có thêm một lượt lửa, mỗi lượt nhiều nhất chừng này nhà. */
const FIRE_MS = 170;
const FIRE_MAX = 6;
const rubbleKey = (type: BuildingTypeId): string => `rubble_${RUBBLE[type] ?? 3}`;

/** Xếp hàng tranh của làng sắp đánh: mặt đất, công trình đúng bậc, đống đổ nát, tường. `ground`: tranh chiến trường của trận trên sân trống. */
export function preloadVillage(scene: Phaser.Scene, plan: VillagePlan, ground?: GroundId): void {
  const want = (key: string, url: string) => {
    if (!hasOrQueued(scene, key)) scene.load.image(key, url);
  };
  if (ground) {
    const art = groundArt(ground);
    want(art.key, art.url);
  } else want(groundKey(plan.civ), villageMapUrl(plan.civ));
  want(WALL_SHEET.key, WALL_SHEET.url);
  for (const b of plan.buildings) {
    if (b.type === 'wall') continue;
    for (const key of [textureFor(b.type, b.level, plan.civ), ...(b.type === 'spiketrap' ? [] : [rubbleKey(b.type)])]) want(key, buildingImageUrl(key));
  }
}

interface HouseView {
  img: Phaser.GameObjects.Image;
  /** Chỗ đặt tranh lúc đứng yên, và mép trên của nhà. */
  x: number;
  y: number;
  top: number;
  half: number;
}

export class VillageView {
  private houses: HouseView[] = [];
  private walls: Phaser.GameObjects.Image[][] = [];
  private wallAt = new Map<number, number>();
  private traps = new Map<RaidTrap, Phaser.GameObjects.Image>();
  private zone: Phaser.GameObjects.Graphics;
  private zoneStamp = '';
  private zoneAlpha = 0;
  private flashUntil = 0;
  private fireAt = 0;

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
    private sim: AssaultSim,
    ground?: GroundId,
  ) {
    if (ground && sim.field) this.drawBattlefield(ground, fieldArea(sim.field.spec.angle));
    else this.drawGround();
    this.zone = scene.add.graphics().setDepth(ZONE_DEPTH).setAlpha(0);
    this.houses = sim.buildings.map((b) => this.addHouse(b));
    if (!scene.textures.get(WALL_SHEET.key).has('u1')) addWallFrames(scene);
    sim.walls.forEach((w, i) => this.wallAt.set(w.rect.y * MAP_TILES + w.rect.x, i));
    this.walls = sim.walls.map((w) => this.addWall(w));
  }

  // ------------------------------------------------------------ dựng làng

  /** Mặt đất phóng to theo sân trận. Quanh rìa nối bằng bản lật gương để không lộ khoảng trống. */
  private drawGround(): void {
    const key = groundKey(this.sim.raid.plan.civ);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        this.scene.add
          .image((i + 0.5) * FIELD_W, (j + 0.5) * FIELD_H, key)
          .setDisplaySize(FIELD_W + 2, FIELD_H + 2)
          .setFlip(i !== 0, j !== 0)
          .setDepth(GROUND_DEPTH);
      }
    }
  }

  /** Trận trên sân trống: một tấm tranh chiến trường vừa khít vùng máy quay được nhìn. */
  private drawBattlefield(id: GroundId, a: CameraArea): void {
    this.scene.add
      .image(a.x + a.w / 2, a.y + a.h / 2, groundArt(id).key)
      .setDisplaySize(a.w, a.h)
      .setDepth(GROUND_DEPTH);
  }

  private place(img: Phaser.GameObjects.Image, type: BuildingTypeId, texture: string, at: { x: number; y: number }): void {
    const size = BUILDINGS[type].size;
    const scale = applyBuildingTexture(img, type, texture) * RAID_SCALE;
    const p = footprintBottom(at.x, at.y, size);
    img.setScale(scale).setPosition(p.x * RAID_SCALE, (p.y + size * 0.35) * RAID_SCALE);
  }

  private addHouse(b: RaidBuilding): HouseView {
    const img = this.scene.add.image(0, 0, '__DEFAULT');
    this.place(img, b.type, textureFor(b.type, b.level, this.sim.raid.plan.civ), b.rect);
    img.setDepth(b.y);
    return { img, x: img.x, y: img.y, top: img.y - img.displayOriginY * img.scaleY, half: b.rect.size * STEP_X };
  }

  private addWall(w: RaidWall): Phaser.GameObjects.Image[] {
    const { x, y } = w.rect;
    const has = (tx: number, ty: number): boolean => {
      const i = tx >= 0 && ty >= 0 && tx < MAP_TILES ? this.wallAt.get(ty * MAP_TILES + tx) : undefined;
      return i !== undefined && !this.sim.walls[i].gone;
    };
    const shape = wallShape(x, y, has);
    const p = toField(x + 0.5, y + 0.5);
    const piece = (frame: string, depth: number) => {
      const img = createWallImage(this.scene, frame);
      return img.setScale(img.scale * RAID_SCALE).setPosition(p.x, p.y).setDepth(depth);
    };
    return [...wallArmFrames(shape, w.level).map((f) => piece(f, p.y - ARM_BACK)), piece(wallNodeFrame(shape, w.level), p.y)];
  }

  // ------------------------------------------------------------ biến cố trong trận

  /** Mép trên của công trình trên sân, để đặt nòng súng, chữ và khói. */
  topOf(index: number): number {
    return this.houses[index].top;
  }

  collapse(index: number): void {
    const b = this.sim.buildings[index];
    const h = this.houses[index];
    this.place(h.img, b.type, rubbleKey(b.type), b.rect);
    // Cộng thêm một chút theo hàng để đống phía trước vẫn che đống phía sau.
    h.img.setAlpha(1).clearTint().setDepth(RUBBLE_DEPTH + b.y * 1e-6);
    const full = h.img.scale;
    this.scene.tweens.add({ targets: h.img, scale: { from: full * 0.72, to: full }, duration: 260, ease: 'Back.easeOut' });
    const n = b.rect.size;
    const calm = this.fx.reduced;
    this.fx.dust(b.x, b.y + n * 8, calm ? 5 : 8 + n * 2, 0.9 + n * 0.32);
    this.fx.rocks(b.x, b.y - n * 14, calm ? 4 : 5 + n * 2, 0, 0.9 + n * 0.12);
    this.fx.groundRing(b.x, b.y, n * 0.62, 0xffc98a, 0, 0.7);
  }

  /** Đoạn tường vỡ: gỡ hình, ghép lại bốn đoạn bên cạnh cho khớp chỗ hổng. */
  breakWall(index: number): void {
    const w = this.sim.walls[index];
    const { x, y } = w.rect;
    this.walls[index].forEach((im) => im.destroy());
    this.walls[index] = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = this.wallAt.get((y + dy) * MAP_TILES + x + dx);
      if (i === undefined || this.sim.walls[i].gone) continue;
      this.walls[i].forEach((im) => im.destroy());
      this.walls[i] = this.addWall(this.sim.walls[i]);
    }
    const p = toField(x + 0.5, y + 0.5);
    this.fx.dust(p.x, p.y, this.fx.reduced ? 2 : 4, 0.9);
    this.fx.rocks(p.x, p.y - 26, this.fx.reduced ? 2 : 5, 0, 0.85);
  }

  /** Bẫy Chông vừa sập: chông bật lên khỏi mặt đất. */
  springTrap(x: number, y: number): void {
    const trap = this.sim.traps.find((t) => t.x === x && t.y === y);
    if (!trap || this.traps.has(trap)) return;
    const img = this.scene.add.image(0, 0, '__DEFAULT');
    this.place(img, 'spiketrap', textureFor('spiketrap', trap.level, this.sim.raid.plan.civ), { x: trap.cx - 0.5, y: trap.cy - 0.5 });
    img.setDepth(y);
    const full = img.scale;
    this.scene.tweens.add({ targets: img, scale: { from: full * 0.3, to: full }, duration: 220, ease: 'Back.easeOut' });
    this.traps.set(trap, img);
  }

  // ------------------------------------------------------------ mỗi khung hình

  /** Công trình ở điểm (x, y) trên sân: ưu tiên nhà đứng gần người nhìn hơn. */
  buildingAt(x: number, y: number): number {
    let best = -1;
    this.sim.buildings.forEach((b, i) => {
      if (b.gone) return;
      const h = this.houses[i];
      // Thân nhà hẹp hơn nền: phần trên chỉ tính nửa bề ngang.
      const low = b.y - b.rect.size * STEP_Y * 0.4;
      const half = y > low ? h.half * (1 - Math.abs(y - b.y) / (b.rect.size * STEP_Y + 1)) : h.half * 0.6;
      if (y < h.top || Math.abs(x - b.x) > Math.max(half, y > low ? 0 : 24)) return;
      if (y > b.y + b.rect.size * STEP_Y) return;
      if (best < 0 || b.y > this.sim.buildings[best].y) best = i;
    });
    return best;
  }

  /** Đoạn tường còn đứng ở điểm (x, y); -1 nếu không có. Tường cao hơn ô của nó nên dò thêm một ô phía dưới. */
  wallNear(x: number, y: number): number {
    for (const low of [STEP_Y * 1.1, 0]) {
      const t = toTile(x, y + low);
      const i = this.wallAt.get(Math.floor(t.y) * MAP_TILES + Math.floor(t.x));
      if (i !== undefined && !this.sim.walls[i].gone) return i;
    }
    return -1;
  }

  /** Nháy vùng cấm khi người chơi chạm vào chỗ không thả được. */
  flashZone(now: number): void {
    this.flashUntil = now + 650;
  }

  /** `zone`: đang cầm một thẻ quân nên phải thấy vùng cấm. */
  update(dt: number, now: number, zone: boolean): void {
    const { sim } = this;
    const t = sim.time;
    const hero = sim.commander?.alive ? (sim.pilotUnit() ?? sim.commander) : null;
    sim.buildings.forEach((b, i) => {
      if (b.gone) return;
      const { img, x, y, top, half } = this.houses[i];
      const age = t - b.unit.hurtAt;
      const hit = age >= 0 && age < 130 ? 1 - age / 130 : 0;
      const kick = b.tower ? Math.max(0, 1 - (t - b.tower.shotAt) / 150) : 0;
      const back = kick && b.tower ? Math.sign(b.tower.aimX - b.x || 1) * -5 * kick : 0;
      img.setPosition(x + Math.sin(t * 0.09) * 3.5 * hit + back, y - kick * 3);
      if (hit > 0.3) img.setTint(0xffc9b4);
      else if (img.isTinted) img.clearTint();
      // Tướng đang ở sau nhà thì nhà mờ đi để còn nhìn thấy mà điều khiển.
      const hidden = !!hero && hero.y < b.y && hero.y > top && Math.abs(hero.x - b.x) < half * 0.85 && b.rect.size > 2;
      img.alpha += ((hidden ? 0.45 : 1) - img.alpha) * Math.min(1, dt / 120);
    });
    if (sim.relief?.routed) this.burn(t);
    this.updateZone(dt, now, zone);
  }

  /** Làng vỡ: lửa liếm từ cửa và mái của những nhà còn đứng trong khung nhìn. */
  private burn(t: number): void {
    if (t < this.fireAt) return;
    const { fx, sim } = this;
    this.fireAt = t + FIRE_MS * (fx.reduced ? 3 : 1);
    const near = sim.buildings.map((_, i) => i).filter((i) => !sim.buildings[i].gone && seen(this.scene, sim.buildings[i].x, sim.buildings[i].y));
    const most = fx.load > 420 ? 1 : fx.load > 240 ? 3 : FIRE_MAX;
    for (let n = 0; n < most && near.length; n++) {
      const [i] = near.splice(Math.floor(Math.random() * near.length), 1);
      const b = sim.buildings[i];
      const { top, half } = this.houses[i];
      const x = b.x + (Math.random() - 0.5) * half * 1.1;
      const y = b.y - Math.random() * (b.y - top) * 0.6;
      flames(fx, x, y, 1, 90 + b.rect.size * 26, 0xff7a2a, { spread: 16, life: 620, depth: b.y + 1, additive: false });
      if (n % 2) smoke(fx, x, y - 70, 1, 130, 0x4a4038, { rise: 130, life: 1300, alpha: 0.45, depth: b.y + 2 });
    }
  }

  private updateZone(dt: number, now: number, on: boolean): void {
    const flash = now < this.flashUntil;
    const want = flash ? 1 : on ? 0.42 : 0;
    this.zoneAlpha += (want - this.zoneAlpha) * Math.min(1, dt / (flash ? 50 : 160));
    this.zone.setAlpha(this.zoneAlpha).setVisible(this.zoneAlpha > 0.01);
    if (!this.zone.visible) return;
    const stamp = `${this.sim.fallen}:${this.sim.wallsDown}`;
    if (stamp === this.zoneStamp) return;
    this.zoneStamp = stamp;
    this.drawZone();
  }

  /** Tô đỏ nền các ô không thả được, viền sáng chạy quanh mép vùng. */
  private drawZone(): void {
    const g = this.zone.clear();
    const n = MAP_TILES;
    const shut = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && this.sim.noDrop[y * n + x] > 0;
    /** Gom các ô liền nhau thỏa `ok` thành từng đoạn cho đỡ nét vẽ. */
    const runs = (ok: (i: number) => boolean, draw: (from: number, to: number) => void) => {
      for (let i = 0; i < n; i++) {
        if (!ok(i)) continue;
        const from = i;
        while (i + 1 < n && ok(i + 1)) i++;
        draw(from, i + 1);
      }
    };
    g.fillStyle(0xff3a34, 0.3);
    for (let y = 0; y < n; y++) {
      runs(
        (x) => shut(x, y),
        (a, b) => g.fillPoints([toField(a, y), toField(b, y), toField(b, y + 1), toField(a, y + 1)] as Phaser.Math.Vector2[], true),
      );
    }
    g.lineStyle(5, 0xffe3d3, 0.95);
    const line = (ax: number, ay: number, bx: number, by: number) => {
      const p = toField(ax, ay);
      const q = toField(bx, by);
      g.lineBetween(p.x, p.y, q.x, q.y);
    };
    for (let k = 0; k <= n; k++) {
      runs((x) => shut(x, k - 1) !== shut(x, k), (a, b) => line(a, k, b, k));
      runs((y) => shut(k - 1, y) !== shut(k, y), (a, b) => line(k, a, k, b));
    }
  }

  /** Thanh máu của công trình và tường đang bị đánh; vòng choáng, vòng chậm của tháp. */
  drawBars(g: Phaser.GameObjects.Graphics, status: Phaser.GameObjects.Graphics): void {
    const t = this.sim.time;
    const bar = (cx: number, y: number, w: number, k: number, h: number) => {
      g.fillStyle(0x100d18, 0.85).fillRoundedRect(cx - w / 2 - 2, y - 2, w + 4, h + 4, 3);
      g.fillStyle(k > 0.5 ? 0xffb347 : 0xff5a4a, 1).fillRect(cx - w / 2, y, w * Math.max(0, k), h);
    };
    this.sim.buildings.forEach((b, i) => {
      const u = b.unit;
      if (b.gone) return;
      const { top } = this.houses[i];
      if (b.tower && t < u.stunnedUntil) {
        const a = t / 260;
        status.lineStyle(4, 0xffe066, 0.9).strokeEllipse(b.x, top - 34, 92, 26);
        for (let k = 0; k < 3; k++) status.fillStyle(0xfff3b0, 1).fillCircle(b.x + Math.cos(a + k * 2.1) * 46, top - 34 + Math.sin(a + k * 2.1) * 13, 7);
      } else if (b.tower && t < u.slowedUntil) status.lineStyle(4, 0x4fd1c5, 0.75).strokeEllipse(b.x, b.y, b.rect.size * STEP_X * 1.5, b.rect.size * STEP_Y * 1.5);
      if (u.hp < u.maxHp) bar(b.x, top - 16, 44 + b.rect.size * 14, u.hp / u.maxHp, 8);
    });
    for (const w of this.sim.walls) {
      const u = w.unit;
      if (w.gone || u.hp >= u.maxHp) continue;
      const p = toField(w.rect.x + 0.5, w.rect.y + 0.5);
      bar(p.x, p.y - 74, 42, u.hp / u.maxHp, 5);
    }
  }
}
