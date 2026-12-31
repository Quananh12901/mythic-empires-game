import Phaser from 'phaser';
import { fightSettings } from '../battle/fightSettings';
import { getDef } from '../config/buildings';
import { MAP_IMAGE_H, MAP_IMAGE_W, MAP_TILES } from '../config/constants';
import { FOLK_SHEET, PROP, PROP_SHEET } from '../config/villageDecor';
import { villagerLine, villagerRoster, VILLAGERS, type VillagerDef, type VillagerRole } from '../config/villagers';
import { game } from '../core/GameContext';
import type { BuildingInstance, BuildingTypeId, GridPoint } from '../core/types';
import { readyChests } from '../systems/campaignStars';
import { gridToWorld, worldToGrid } from '../systems/iso';
import { frontTiles, standingDepth, type Footprint } from '../systems/villageLayout';
import { clearLine, findPath, nearestFreeTile, randomFreeTile } from '../systems/villagePath';
import type { TrailPoint } from './VillageDecor';

/** Bóng mây và chim nằm trên mọi công trình nhưng dưới lớp trời đêm (3000). */
const SKY_DEPTH = 2900;
const SPEECH_DEPTH = 960_000;
const SPEECH_MS = 3800;
/** Người ở lại ngoài đường khi trời tối. */
const NIGHT_ROLES: ReadonlySet<VillagerRole> = new Set(['guard', 'scholar']);

interface Folk {
  def: VillagerDef;
  im: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  path: GridPoint[];
  waitMs: number;
  clock: number;
  facing: 1 | -1;
  moving: boolean;
  hopMs: number;
  home: boolean;
}

interface Animal {
  im: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  /** Hai khung thay nhau (đứng, cúi ăn). Một khung thì con vật nằm yên. */
  frames: readonly number[];
  x: number;
  y: number;
  to: { x: number; y: number } | null;
  width: number;
  speed: number;
  nextMs: number;
  /** Phạm vi đi lại quanh chỗ ở (px thế giới). */
  range: number;
  anchor: { x: number; y: number };
  line: string;
  hopMs: number;
}

/** Dân làng, con vật, chim, bướm và bóng mây. Chỉ để làng có sức sống: không chiếm ô, không cản việc xây. */
export class VillageLife {
  private folks: Folk[] = [];
  private animals: Animal[] = [];
  private butterflies: { im: Phaser.GameObjects.Image; at: TrailPoint; t: number }[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  private flock: Phaser.GameObjects.Image[] = [];
  private flockIn = 9000;
  private flockV = { x: 0, y: 0 };
  private clock = 0;
  private sites: Footprint[] = [];
  private buildings: readonly BuildingInstance[] = [];
  private speech: { box: Phaser.GameObjects.Container; who: { x: number; y: number }; up: number; left: number } | null = null;
  private alpha = 1;
  private scale = 1;
  private rosterKey = '';
  /** Cài đặt "Ẩn dân làng, thú và mây" đang tắt. */
  private shown = true;
  private flowers: readonly TrailPoint[] = [];

  constructor(
    private scene: Phaser.Scene,
    private night: boolean,
  ) {
    ensureVillageTextures(scene);
    this.refresh();
  }

  /** Làng đổi bố cục: thêm bớt dân theo số nhà, tìm lại đường cho người bị chặn. */
  sync(buildings: readonly BuildingInstance[], flowers: readonly TrailPoint[]): void {
    this.buildings = buildings;
    this.flowers = flowers;
    this.sites = buildings.map((b) => ({ x: b.x, y: b.y, size: getDef(b.type).size }));
    const built = new Map<BuildingTypeId, number>();
    for (const b of buildings) if (b.level > 0) built.set(b.type, (built.get(b.type) ?? 0) + 1);
    const hall = buildings.find((b) => b.type === 'townhall');
    const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
    const roster = !this.shown ? [] : villagerRoster(built, hall?.level ?? 1, fightSettings().reducedFx ? 5 : phone ? 9 : undefined);
    const key = roster.join();
    if (key !== this.rosterKey) {
      this.rosterKey = key;
      this.folks.forEach((f) => (f.im.destroy(), f.shadow.destroy()));
      this.folks = this.scene.textures.exists(FOLK_SHEET.key) ? roster.map((r, i) => this.makeFolk(VILLAGERS[r], i)) : [];
    }
    for (const f of this.folks) {
      const here = this.tileOf(f);
      if (f.path.some((t) => this.blocked(t.x, t.y)) || this.blocked(here.x, here.y)) this.send(f);
    }
    this.makeAnimals();
    this.makeButterflies(flowers);
    this.setAlpha(this.alpha);
  }

  /** Cài đặt vừa đổi: thêm bớt dân theo mức hiệu ứng, ẩn hoặc hiện người, thú và mây. */
  refresh(): void {
    const { reducedFx, hideLife } = fightSettings();
    this.shown = !hideLife;
    if (this.shown && !reducedFx) {
      if (!this.clouds.length) this.makeClouds();
    } else {
      for (const im of [...this.clouds, ...this.flock]) im.destroy();
      this.clouds = [];
      this.flock = [];
    }
    if (this.buildings.length) this.sync(this.buildings, this.flowers);
    if (!this.shown) this.hush();
  }

  setAlpha(a: number): void {
    this.alpha = a;
    for (const f of this.folks) f.im.setAlpha(f.home ? 0 : a);
    for (const f of this.folks) f.shadow.setAlpha(f.home ? 0 : a * 0.75);
    for (const m of this.animals) (m.im.setAlpha(a), m.shadow.setAlpha(a * 0.75));
    for (const b of this.butterflies) b.im.setAlpha(a);
  }

  /** Trời tối thì dân về nhà, chỉ còn lính gác và học giả ngoài đường. */
  setNight(night: boolean): void {
    if (this.night === night) return;
    this.night = night;
    for (const f of this.folks) this.goHome(f, night && !NIGHT_ROLES.has(f.def.role));
    this.makeButterflies(this.butterflies.map((b) => b.at));
  }

  setOverlayScale(s: number): void {
    this.scale = s;
    this.speech?.box.setScale(s);
  }

  /** Có việc vui ở (x, y): người đứng gần nhảy lên reo mừng. */
  cheer(x: number, y: number): void {
    for (const f of this.folks) if (Math.hypot(f.x - x, (f.y - y) * 1.6) < 300) f.hopMs = 1500 + Math.random() * 500;
    for (const a of this.animals) if (a.frames.length > 1 && Math.hypot(a.x - x, a.y - y) < 180) a.hopMs = 700;
  }

  /** Chạm vào người hoặc con vật thì họ đáp lời. Trả true nếu có ai đó ở đấy. */
  tap(wx: number, wy: number): boolean {
    const reach = 13 * Math.max(0.8, this.scale);
    let best: { d: number; folk?: Folk; animal?: Animal } | null = null;
    for (const f of this.folks) {
      if (f.home) continue;
      const d = Math.hypot(f.x - wx, (f.y - f.def.height * 0.5 - wy) * 0.7);
      if (d < reach && (!best || d < best.d)) best = { d, folk: f };
    }
    for (const a of this.animals) {
      const d = Math.hypot(a.x - wx, a.y - a.width * 0.35 - wy);
      if (d < Math.max(reach, a.width * 0.5) && (!best || d < best.d)) best = { d, animal: a };
    }
    if (!best) return false;
    if (best.folk) {
      const f = best.folk;
      f.waitMs = Math.max(f.waitMs, SPEECH_MS);
      f.path = [];
      f.hopMs = 420;
      this.say(f, f.def.height + 6, villagerLine(f.def.role, this.news()));
    } else if (best.animal) {
      best.animal.hopMs = best.animal.frames.length > 1 ? 420 : 0;
      this.say(best.animal, best.animal.width * 0.8 + 4, best.animal.line);
    }
    return true;
  }

  update(delta: number): void {
    const dt = Math.min(delta, 100);
    this.clock += dt;
    for (const f of this.folks) if (!f.home) this.updateFolk(f, dt);
    for (const a of this.animals) this.updateAnimal(a, dt);
    this.updateSky(dt);
    if (this.speech) {
      this.speech.left -= dt;
      this.speech.box.setPosition(this.speech.who.x, this.speech.who.y - this.speech.up);
      if (this.speech.left <= 0) this.hush();
    }
  }

  // ---------- Dân làng ----------

  private blocked = (x: number, y: number): boolean => game().buildings.ownerAt(x, y) !== null;

  private tileOf(p: { x: number; y: number }): GridPoint {
    const g = worldToGrid(p.x, p.y);
    return { x: Phaser.Math.Clamp(Math.floor(g.x), 0, MAP_TILES - 1), y: Phaser.Math.Clamp(Math.floor(g.y), 0, MAP_TILES - 1) };
  }

  private makeFolk(def: VillagerDef, i: number): Folk {
    const start = this.destination(def) ?? { x: MAP_TILES / 2, y: MAP_TILES / 2 + 6 };
    const p = gridToWorld(start.x + 0.5, start.y + 0.5);
    const home = this.night && !NIGHT_ROLES.has(def.role);
    return {
      def,
      im: this.scene.add.image(p.x, p.y, FOLK_SHEET.key, def.stand).setOrigin(0.5, FOLK_SHEET.foot),
      shadow: this.scene.add.image(p.x, p.y, 'village-shadow').setScale(def.height / 82, def.height / 82),
      x: p.x,
      y: p.y,
      path: [],
      waitMs: 300 + i * 420,
      clock: i * 137,
      facing: i % 2 ? 1 : -1,
      moving: false,
      hopMs: 0,
      home,
    };
  }

  /** Ô trước cửa một công trình trong danh sách hay lui tới, hoặc một ô trống gần Nhà chính. */
  private destination(def: VillagerDef): GridPoint | null {
    const spots = this.buildings.filter((b) => b.level > 0 && def.visits.includes(b.type));
    const b = spots[Math.floor(Math.random() * spots.length)];
    if (b) {
      const front = frontTiles({ x: b.x, y: b.y, size: getDef(b.type).size }, this.blocked);
      if (front.length) return front[Math.floor(Math.random() * Math.min(5, front.length))];
    }
    const hall = this.buildings.find((v) => v.type === 'townhall');
    return randomFreeTile(hall ? { x: hall.x + 3, y: hall.y + 3 } : { x: MAP_TILES / 2, y: MAP_TILES / 2 }, 11, this.blocked);
  }

  private send(f: Folk): void {
    let from = this.tileOf(f);
    if (this.blocked(from.x, from.y)) from = nearestFreeTile(from, this.blocked) ?? from;
    for (let i = 0; i < 4; i++) {
      const goal = this.destination(f.def);
      const path = goal && findPath(from, goal, this.blocked);
      if (path?.length) {
        f.path = path;
        return;
      }
    }
    f.path = [];
    f.waitMs = 2500;
  }

  private updateFolk(f: Folk, dt: number): void {
    f.clock += dt;
    f.hopMs = Math.max(0, f.hopMs - dt);
    f.moving = false;
    if (f.hopMs > 0) {
      // Đang reo mừng thì đứng lại.
    } else if (f.path.length) {
      const next = gridToWorld(f.path[0].x + 0.5, f.path[0].y + 0.5);
      const dx = next.x - f.x;
      const dy = next.y - f.y;
      const dist = Math.hypot(dx, dy);
      const step = (f.def.speed * dt) / 1000;
      if (Math.abs(dx) > 0.6) f.facing = dx > 0 ? 1 : -1;
      if (dist <= step) {
        f.x = next.x;
        f.y = next.y;
        f.path.shift();
        if (!f.path.length) f.waitMs = (f.def.role === 'child' ? 900 : 2600) + Math.random() * 4200;
      } else {
        f.x += (dx / dist) * step;
        f.y += (dy / dist) * step;
      }
      f.moving = true;
    } else if ((f.waitMs -= dt) <= 0) this.send(f);

    const frame = f.moving ? f.def.walk[Math.floor(f.clock / f.def.stepMs) % f.def.walk.length] : f.def.stand;
    if (String(frame) !== String(f.im.frame.name)) f.im.setFrame(frame);
    const k = f.def.height / (FOLK_SHEET.h * FOLK_SHEET.foot);
    const hop = f.hopMs > 0 ? Math.abs(Math.sin((f.hopMs / 210) * Math.PI)) * 6 : f.moving ? Math.abs(Math.sin((f.clock / f.def.stepMs / 2) * Math.PI)) * 0.9 : 0;
    const breath = f.moving || f.hopMs > 0 ? 1 : 1 + 0.012 * Math.sin(f.clock / 420);
    const g = worldToGrid(f.x, f.y);
    const depth = standingDepth(g.x, g.y, this.sites, f.def.height);
    f.im.setPosition(f.x, f.y - hop).setScale(k * f.facing, k * breath).setDepth(depth);
    f.shadow.setPosition(f.x, f.y + 0.5).setDepth(depth - 0.5);
  }

  private goHome(f: Folk, home: boolean): void {
    if (f.home === home) return;
    f.home = home;
    this.scene.tweens.add({ targets: f.im, alpha: home ? 0 : this.alpha, duration: 600 });
    this.scene.tweens.add({ targets: f.shadow, alpha: home ? 0 : this.alpha * 0.75, duration: 600 });
  }

  // ---------- Con vật ----------

  private makeAnimals(): void {
    this.animals.forEach((a) => (a.im.destroy(), a.shadow.destroy()));
    this.animals = [];
    if (!this.shown || !this.scene.textures.exists(PROP_SHEET.key)) return;
    const near = (type: BuildingTypeId, gap: number, i: number) => {
      const b = this.buildings.find((v) => v.type === type && v.level > 0);
      if (!b) return null;
      const size = getDef(type).size;
      // Đứng lệch về một góc để không chắn cửa.
      const side = i % 2 ? { x: b.x + size + gap, y: b.y + size + gap - i } : { x: b.x - gap, y: b.y + size + gap - 1 + i };
      const tile = nearestFreeTile({ x: Phaser.Math.Clamp(side.x, 1, MAP_TILES - 2), y: Phaser.Math.Clamp(side.y, 1, MAP_TILES - 2) }, this.blocked);
      return tile && gridToWorld(tile.x + 0.5, tile.y + 0.5);
    };
    const add = (at: { x: number; y: number } | null, frames: readonly number[], width: number, range: number, speed: number, line: string) => {
      if (!at) return;
      this.animals.push({
        im: this.scene.add.image(at.x, at.y, PROP_SHEET.key, frames[0]).setOrigin(0.5, 0.96),
        shadow: this.scene.add.image(at.x, at.y, 'village-shadow').setScale(width / 74, width / 90),
        frames, x: at.x, y: at.y, to: null, width, speed, nextMs: 800 + Math.random() * 3000, range, anchor: at, line, hopMs: 0,
      });
    };
    add(near('farm', 2, 0), [PROP.sheep, PROP.sheepEat], 29, 46, 9, 'Beee!');
    add(near('farm', 3, 1), [PROP.sheepEat, PROP.sheep], 27, 46, 8, 'Beee, cỏ ngon quá!');
    add(near('house', 1, 0), [PROP.hen, PROP.henPeck], 16, 26, 20, 'Cục tác, cục ta cục tác!');
    add(near('house', 2, 1), [PROP.henPeck, PROP.hen], 15, 26, 20, 'Cục cục cục...');
    add(near('townhall', 1, 1), [PROP.cat], 21, 0, 0, 'Meo... khò khò...');
    add(near('herohall', 2, 0) ?? near('townhall', 3, 0), [PROP.dog, PROP.dog], 25, 90, 27, 'Gâu gâu!');
  }

  private updateAnimal(a: Animal, dt: number): void {
    a.hopMs = Math.max(0, a.hopMs - dt);
    const roam = a.range > 0;
    if (a.to) {
      const dx = a.to.x - a.x;
      const dy = a.to.y - a.y;
      const dist = Math.hypot(dx, dy);
      const step = (a.speed * dt) / 1000;
      a.im.setFlipX(dx < 0);
      if (dist <= step) {
        a.to = null;
        a.nextMs = 1200 + Math.random() * 3600;
      } else {
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
      }
    } else if (roam && (a.nextMs -= dt) <= 0) {
      if (Math.random() < 0.45) {
        const tx = a.anchor.x + (Math.random() * 2 - 1) * a.range;
        const ty = a.anchor.y + (Math.random() * 2 - 1) * a.range * 0.55;
        // Đi thẳng nên cả đường phải trống, không thì con vật lội xuyên tường.
        if (clearLine(worldToGrid(a.x, a.y), worldToGrid(tx, ty), this.blocked)) a.to = { x: tx, y: ty };
        a.im.setFrame(a.frames[0]);
      } else {
        a.im.setFrame(a.frames[Number(a.im.frame.name) === a.frames[0] ? 1 : 0]);
      }
      a.nextMs = 700 + Math.random() * 2600;
    }
    const bob = a.hopMs > 0 ? Math.abs(Math.sin((a.hopMs / 210) * Math.PI)) * 5 : a.to ? Math.abs(Math.sin(this.clock / 90)) * 1.4 : 0;
    const breath = roam ? 1 : 1 + 0.03 * Math.sin(this.clock / 700);
    const k = a.width / PROP_SHEET.art;
    const g = worldToGrid(a.x, a.y);
    const depth = standingDepth(g.x, g.y, this.sites, a.width);
    a.im.setPosition(a.x, a.y - bob + 2).setScale(k, k * breath).setDepth(depth);
    a.shadow.setPosition(a.x, a.y).setDepth(depth - 0.5);
  }

  // ---------- Bướm, chim, mây ----------

  private makeButterflies(flowers: readonly TrailPoint[]): void {
    this.butterflies.forEach((b) => b.im.destroy());
    this.butterflies = [];
    if (!this.shown || this.night || fightSettings().reducedFx || !this.scene.textures.exists(PROP_SHEET.key)) return;
    const n = Math.min(5, flowers.length);
    for (let i = 0; i < n; i++) {
      const at = flowers[Math.floor((i * flowers.length) / n)];
      const im = this.scene.add.image(at.x, at.y, PROP_SHEET.key, i % 2 ? PROP.butterflyOrange : PROP.butterflyBlue).setDepth(SKY_DEPTH - 20).setAlpha(this.alpha);
      this.butterflies.push({ im, at, t: i * 1700 });
    }
  }

  private makeClouds(): void {
    for (let i = 0; i < 3; i++) {
      this.clouds.push(
        this.scene.add
          .image((MAP_IMAGE_W / 3) * i + 120, 150 + i * 290, 'village-cloud')
          .setScale(1.25 + i * 0.25, 0.8 + i * 0.12)
          .setAlpha(0.55)
          .setDepth(SKY_DEPTH),
      );
    }
  }

  private updateSky(dt: number): void {
    for (const c of this.clouds) {
      c.x += (dt / 1000) * 11;
      c.y += (dt / 1000) * 2.4;
      if (c.x > MAP_IMAGE_W + c.displayWidth / 2) c.setPosition(-c.displayWidth / 2, Math.random() * MAP_IMAGE_H * 0.8);
    }
    for (const b of this.butterflies) {
      b.t += dt;
      const s = b.t / 1000;
      const k = 11 / PROP_SHEET.art;
      b.im
        .setPosition(b.at.x + Math.sin(s * 0.6) * 34 + Math.sin(s * 2.3) * 6, b.at.y - 16 + Math.cos(s * 0.83) * 13 + Math.sin(s * 3.1) * 3)
        .setScale(k * (0.3 + 0.7 * Math.abs(Math.sin(s * 7))), k)
        .setRotation(Math.sin(s * 0.9) * 0.4);
    }
    if (this.flock.length) {
      const frame = [PROP.doveUp, PROP.doveMid, PROP.doveDown, PROP.doveMid][Math.floor(this.clock / 105) % 4];
      let gone = true;
      this.flock.forEach((d, i) => {
        d.x += (this.flockV.x * dt) / 1000;
        d.y += ((this.flockV.y + Math.sin(this.clock / 500 + i) * 6) * dt) / 1000;
        d.setFrame(i % 2 ? frame : ([PROP.doveMid, PROP.doveDown, PROP.doveMid, PROP.doveUp][Math.floor(this.clock / 105) % 4]));
        if (this.flockV.x > 0 ? d.x < MAP_IMAGE_W + 60 : d.x > -60) gone = false;
      });
      if (gone) {
        this.flock.forEach((d) => d.destroy());
        this.flock = [];
      }
    } else if (this.shown && !this.night && !fightSettings().reducedFx && this.scene.textures.exists(PROP_SHEET.key) && (this.flockIn -= dt) <= 0) {
      this.flockIn = 22_000 + Math.random() * 20_000;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y = 160 + Math.random() * (MAP_IMAGE_H - 360);
      this.flockV = { x: dir * 92, y: -7 };
      for (let i = 0; i < 4; i++) {
        this.flock.push(
          this.scene.add
            .image((dir > 0 ? -30 : MAP_IMAGE_W + 30) - dir * (i * 34), y + (i % 2 ? 1 : -1) * i * 15, PROP_SHEET.key, PROP.doveUp)
            .setScale(24 / PROP_SHEET.art)
            .setFlipX(dir < 0)
            .setDepth(SKY_DEPTH + 10),
        );
      }
    }
  }

  // ---------- Lời nói ----------

  private news() {
    const ctx = game();
    const list = ctx.buildings.list();
    return {
      harvest: list.some((b) => ctx.buildings.readyToCollect(b)),
      building: list.some((b) => !!b.task),
      raid: !!ctx.territory.raid,
      chests: readyChests() > 0,
      night: this.night,
      correct: ctx.learning.stats.correct,
    };
  }

  private hush(): void {
    const s = this.speech;
    this.speech = null;
    if (s) this.scene.tweens.add({ targets: s.box, alpha: 0, duration: 200, onComplete: () => s.box.destroy() });
  }

  private say(who: { x: number; y: number }, up: number, line: string): void {
    this.speech?.box.destroy();
    const text = this.scene.add
      .text(0, 0, line, {
        fontFamily: '"Be Vietnam Pro", system-ui, sans-serif',
        fontStyle: '600',
        fontSize: '11px',
        color: '#33230f',
        align: 'center',
        lineSpacing: 2,
        wordWrap: { width: 150 },
        padding: { top: 2, bottom: 2 },
      })
      .setOrigin(0.5, 1)
      .setResolution(4);
    const w = text.width + 18;
    const hgt = text.height + 10;
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.22).fillRoundedRect(-w / 2 + 1, -hgt - 5, w, hgt, 9);
    g.fillStyle(0xfff6df, 1).fillRoundedRect(-w / 2, -hgt - 7, w, hgt, 9);
    g.fillTriangle(-5, -8, 5, -8, 0, 0);
    g.lineStyle(1.2, 0xc99a45, 1).strokeRoundedRect(-w / 2, -hgt - 7, w, hgt, 9);
    text.setPosition(0, -12);
    const box = this.scene.add.container(who.x, who.y - up, [g, text]).setDepth(SPEECH_DEPTH).setScale(this.scale);
    this.scene.tweens.add({ targets: box, scale: { from: this.scale * 0.6, to: this.scale }, duration: 240, ease: 'Back.easeOut' });
    this.speech = { box, who, up, left: SPEECH_MS };
  }
}

/** Bóng dưới chân và bóng mây, vẽ một lần bằng code vì chỉ là vệt mờ. */
export function ensureVillageTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('village-shadow')) {
    const tex = scene.textures.createCanvas('village-shadow', 64, 24)!;
    const ctx = tex.getContext();
    ctx.translate(32, 12);
    ctx.scale(1, 24 / 64);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  if (!scene.textures.exists('village-cloud')) {
    const tex = scene.textures.createCanvas('village-cloud', 512, 256)!;
    const ctx = tex.getContext();
    for (const [x, y, r] of [[150, 140, 110], [255, 110, 105], [355, 145, 115], [230, 170, 80], [310, 95, 75]] as const) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(8,24,30,0.3)');
      g.addColorStop(0.5, 'rgba(8,24,30,0.16)');
      g.addColorStop(1, 'rgba(8,24,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    tex.refresh();
  }
}
