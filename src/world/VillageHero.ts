import Phaser from 'phaser';
import { isSheetHero, pickSheetHeroFrame, type SheetHeroId } from '../battle/HeroSheetRig';
import { getDef } from '../config/buildings';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { VANLONG_TUNING, vanlongGrow } from '../config/vanlong';
import { formKey, HEROES, heroTierOf, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import { game } from '../core/GameContext';
import type { GridPoint } from '../core/types';
import { frameMeta, hasMotion, idleFrame, runFrame, texKey, type FormKey } from '../heroes/kaelArt';
import { gridToWorld, worldToGrid } from '../systems/iso';
import { findPath, nearestFreeTile, randomFreeTile } from '../systems/villagePath';
import { frameAt, wukongFrameMeta, wukongTexKey } from '../heroes/wukongArt';

/** Cao khoảng 1,3 ô so với công trình. */
const SCALE = 0.22;
/** Tốc độ đi bộ (px thế giới mỗi giây). */
const WALK_SPEED = 26;
const WANDER_RADIUS = 7;

/** Trạng thái tướng do trận Tập kích làng điều khiển (toạ độ ô). */
export interface HeroPuppet {
  gx: number;
  gy: number;
  moving: boolean;
  facing: 1 | -1;
  attacking: boolean;
  casting: boolean;
  alive: boolean;
}

/**
 * Tướng trong đội hình đi dạo quanh Đại sảnh anh hùng (hoặc Nhà chính). Kael dùng khung theo bậc,
 * Tôn Ngộ Không dùng khung đứng chờ và chạy của bộ bậc III. Chỉ để trang trí: không nhận chạm, không
 * chiếm ô, nên không cản việc xây. Đi theo đường BFS qua ô trống và tìm đường lại khi công trình đổi.
 */
export class VillageHero {
  private im: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private x = 0;
  private y = 0;
  private path: GridPoint[] = [];
  private waitMs = 1200;
  private clock = 0;
  private facing: 1 | -1 = 1;
  private form: FormKey = 't1';
  private moving = false;
  /** Mốc đổi giữa đứng và chạy, để chuỗi khung bắt đầu từ tư thế gốc. */
  private since = 0;
  /** Trong trận Tập kích làng: vị trí và tư thế lấy từ mô phỏng thay vì đi dạo. */
  private puppet: HeroPuppet | null = null;
  private attackClock = 0;

  constructor(
    private scene: Phaser.Scene,
    private heroId: HeroId = 'kael',
    /** Thứ tự trong đội: tướng sau đứng lệch chỗ để không chồng lên nhau. */
    private index = 0,
  ) {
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
    this.shadow = scene.add.image(0, 0, 'village-shadow').setAlpha(0.8);
    this.im = scene.add.image(0, 0, '__DEFAULT');
    this.refreshForm();
    const hm = this.home();
    const start = nearestFreeTile({ x: hm.x + this.index * 2, y: hm.y + (this.index % 2) }, this.blocked);
    const p = start ? this.tileCenter(start) : gridToWorld(22, 22);
    this.x = p.x;
    this.y = p.y;
    this.draw();
  }

  /** Tướng đổi cấp: cập nhật ngoại hình theo bậc (Ngộ Không mới có tranh bậc III). */
  refreshForm(): void {
    if (this.heroId !== 'kael') return;
    this.form = formKey(heroTierOf(game().heroes.level('kael') || 1));
  }

  /** Công trình thêm, bớt hoặc di chuyển: tìm đường lại nếu đường cũ bị chặn. */
  onBuildingsChanged(): void {
    if (this.path.some((t) => this.blocked(t.x, t.y))) this.retarget();
    const here = this.tileHere();
    if (this.blocked(here.x, here.y) && !this.path.length) this.retarget();
  }

  /** Giao tướng cho trận Tập kích làng (hoặc trả lại đi dạo khi `p` là null). */
  setPuppet(p: HeroPuppet | null): void {
    if (!p) {
      if (!this.puppet) return;
      this.puppet = null;
      this.im.setAlpha(1).clearTint();
      this.shadow.setAlpha(0.8);
      this.path = [];
      this.waitMs = 800;
      this.draw();
      return;
    }
    this.puppet = p;
  }

  get id(): HeroId {
    return this.heroId;
  }

  /** Điểm chân tướng (toạ độ thế giới). */
  feet(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /** Đỉnh đầu tướng (toạ độ thế giới), để đặt thanh máu. */
  topY(): number {
    return this.im.y - this.im.displayHeight * this.im.originY;
  }

  get drawDepth(): number {
    return this.im.depth;
  }

  update(delta: number): void {
    const dt = Math.min(delta, 100);
    this.clock += dt;
    if (this.puppet) {
      this.updatePuppet(dt, this.puppet);
      return;
    }
    const wasMoving = this.moving;
    this.moving = false;
    if (this.path.length) {
      const next = this.tileCenter(this.path[0]);
      const dx = next.x - this.x;
      const dy = next.y - this.y;
      const dist = Math.hypot(dx, dy);
      const step = (WALK_SPEED * dt) / 1000;
      if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
      if (dist <= step) {
        this.x = next.x;
        this.y = next.y;
        this.path.shift();
        if (!this.path.length) this.waitMs = 1800 + Math.random() * 3500;
      } else {
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
      }
      this.moving = true;
      if (!wasMoving) this.since = this.clock;
    } else {
      if (wasMoving) this.since = this.clock;
      this.waitMs -= dt;
      if (this.waitMs <= 0) this.retarget();
    }
    this.draw();
  }

  private updatePuppet(dt: number, p: HeroPuppet): void {
    const wasMoving = this.moving;
    const w = gridToWorld(p.gx, p.gy);
    this.x = w.x;
    this.y = w.y;
    this.facing = p.facing;
    this.moving = p.moving && p.alive;
    if (this.moving !== wasMoving) this.since = this.clock;
    this.attackClock = p.attacking || p.casting ? this.attackClock + dt : 0;
    this.draw();
    // Đòn đánh: nhún người lao tới theo hướng mặt. Ra chiêu: sáng ánh vàng.
    if (this.attackClock > 0) {
      const u = Math.sin(Math.min(1, this.attackClock / 260) * Math.PI);
      this.im.x += this.facing * 3.2 * u;
      this.im.y -= 1.2 * u;
    }
    if (p.casting) this.im.setTint(0xfff0b8);
    else this.im.clearTint();
    this.im.setAlpha(p.alive ? 1 : 0.28);
    this.shadow.setAlpha(p.alive ? 0.8 : 0.25);
  }

  destroy(): void {
    this.im.destroy();
    this.shadow.destroy();
  }

  private blocked = (x: number, y: number): boolean => game().buildings.ownerAt(x, y) !== null;

  private home(): GridPoint {
    const list = game().buildings.list();
    const b = list.find((v) => v.type === 'herohall' && v.level > 0) ?? list.find((v) => v.type === 'townhall');
    if (!b) return { x: 22, y: 22 };
    const size = getDef(b.type).size;
    // Đứng trước cửa (phía dưới vùng chiếm chỗ).
    return { x: b.x + Math.floor(size / 2), y: b.y + size };
  }

  private tileHere(): GridPoint {
    const g = worldToGrid(this.x, this.y);
    return { x: Math.floor(g.x), y: Math.floor(g.y) };
  }

  private tileCenter(t: GridPoint) {
    return gridToWorld(t.x + 0.5, t.y + 0.5);
  }

  private retarget(): void {
    const here = this.tileHere();
    for (let i = 0; i < 6; i++) {
      const goal = randomFreeTile(this.home(), WANDER_RADIUS, this.blocked);
      if (!goal) break;
      const path = findPath(here, goal, this.blocked);
      if (path && path.length) {
        this.path = path.slice(0, 18);
        return;
      }
    }
    this.path = [];
    this.waitMs = 2000;
  }

  private draw(): void {
    if (this.heroId === 'wukong') {
      this.drawWukong();
      return;
    }
    if (isSheetHero(this.heroId)) {
      this.drawSheetHero(this.heroId);
      return;
    }
    const frame = this.moving ? runFrame(this.form, this.clock) : idleFrame(this.form, this.clock);
    const key = texKey(frame);
    if (!this.scene.textures.exists(key)) return;
    if (this.im.texture.key !== key) this.im.setTexture(key);
    const m = frameMeta(frame);
    this.im.setOrigin((m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h);
    // Hình thái thiếu tấm chuyển động: nhún và nghiêng nhẹ theo bước chân (chuyển động tạm).
    let bob = 0;
    let lean = 0;
    let breath = 1;
    if (this.moving && !hasMotion(this.form)) {
      const ph = (this.clock / 300) * Math.PI;
      bob = -Math.abs(Math.sin(ph)) * 2.2;
      lean = Math.sin(ph) * 0.05 + 0.06 * this.facing;
    } else if (!this.moving && !hasMotion(this.form)) {
      breath = 1 + 0.012 * Math.sin((this.clock / 1400) * Math.PI * 2);
    }
    this.im.setPosition(this.x, this.y + bob);
    this.im.setScale(SCALE * this.facing, SCALE * breath);
    this.im.setRotation(lean);
    const g = worldToGrid(this.x, this.y);
    // Cùng thang độ sâu với công trình ((x+y+2·size)·10), cộng 2 để đứng trước công trình ngay sau lưng.
    const depth = (g.x + g.y) * 10 + 2;
    this.im.setDepth(depth);
    this.shadow.setPosition(this.x, this.y + 0.5).setScale(0.62 * (bob ? 0.92 : 1), 0.62).setDepth(depth - 0.5);
  }

  private drawWukong(): void {
    const anim = this.moving ? WUKONG_ANIMS.run : WUKONG_ANIMS.idle;
    const frame = frameAt(anim, this.clock - this.since).frame;
    const tier = heroTierOf(game().heroes.level('wukong') || 1);
    const key = wukongTexKey(frame, tier);
    if (!this.scene.textures.exists(key)) return;
    if (this.im.texture.key !== key) this.im.setTexture(key);
    const m = wukongFrameMeta(frame, tier);
    const s = WUKONG_TUNING.scale.village;
    this.im.setOrigin(m.anchorX / m.w, m.anchorY / m.h);
    this.im.setPosition(this.x, this.y);
    this.im.setScale(s * this.facing, s);
    this.im.setRotation(0);
    const g = worldToGrid(this.x, this.y);
    const depth = (g.x + g.y) * 10 + 2;
    this.im.setDepth(depth);
    this.shadow.setPosition(this.x, this.y + 0.5).setScale(0.55, 0.55).setDepth(depth - 0.5);
  }

  private drawSheetHero(id: SheetHeroId): void {
    const tier = heroTierOf(game().heroes.level(id) || 1, HEROES[id]);
    const picked = pickSheetHeroFrame(id, tier, this.moving ? 'run' : 'idle', this.clock - this.since);
    if (!this.scene.textures.exists(picked.texKey)) return;
    this.scene.textures.get(picked.texKey).setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (this.im.texture.key !== picked.texKey) this.im.setTexture(picked.texKey, picked.frame);
    else if (String(this.im.frame.name) !== String(picked.frame)) this.im.setFrame(picked.frame);
    const s =
      id === 'lubu'
        ? LUBU_TUNING.scale.village
        : id === 'diepham'
          ? DIEPHAM_TUNING.scale.village
          : id === 'vanlong'
            ? VANLONG_TUNING.scale.village * vanlongGrow(tier)
            : CHUCUOI_TUNING.scale.village;
    this.im.setOrigin(picked.meta.anchorX / picked.meta.fw, picked.meta.anchorY / picked.meta.fh);
    this.im.setPosition(this.x, this.y);
    this.im.setScale(s * this.facing, s);
    this.im.setRotation(0);
    const g = worldToGrid(this.x, this.y);
    const depth = (g.x + g.y) * 10 + 2;
    this.im.setDepth(depth);
    this.shadow.setPosition(this.x, this.y + 0.5).setScale(0.58, 0.58).setDepth(depth - 0.5);
  }
}
