import { MEGUMI_TUNING } from '../config/megumi';
import { MAP_TILES } from '../config/constants';
import Phaser from 'phaser';
import { heroTierSheetKey, isSheetHero, pickSheetHeroFrame, preloadSheetHero, type SheetHeroId } from '../battle/HeroSheetRig';
import { askArt } from '../battle/loadGuard';
import { getDef } from '../config/buildings';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { VANLONG_TUNING, vanlongGrow } from '../config/vanlong';
import { formKey, HEROES, heroTierOf, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import { game } from '../core/GameContext';
import type { GridPoint } from '../core/types';
import { frameMeta, hasMotion, idleFrame, preloadKaelFrames, runFrame, texKey, villageFrames } from '../heroes/kaelArt';
import { gridToWorld, worldToGrid } from '../systems/iso';
import { standingDepth } from '../systems/villageLayout';
import { findPath, nearestFreeTile, randomFreeTile } from '../systems/villagePath';
import { ensureVillageTextures } from './VillageLife';
import { frameAt, preloadWukongSheets, wukongPose, wukongTexKey } from '../heroes/wukongArt';

/** Tướng to hơn dân thường một cái đầu, để nhìn ra ngay giữa làng đông người. */
const GROW = 1.22;
const SCALE = 0.22 * GROW;
/** Tốc độ đi bộ (px thế giới mỗi giây). */
const WALK_SPEED = 26;
const WANDER_RADIUS = 7;

/** Các tướng đang đi dạo trong làng: đội hình xuất chiến, chưa có đội thì tướng dẫn đầu. */
export function walkingHeroes(): HeroId[] {
  const team = game().heroes.activeTeam();
  return team.length ? team : [game().heroes.leader()];
}

const tierNow = (id: HeroId): number => heroTierOf(game().heroes.level(id) || 1, HEROES[id]);

/** Xếp hàng tranh đứng và đi của tướng ở một bậc. Tranh ra đòn do sân đấu tự nạp. */
function preloadWalker(scene: Phaser.Scene, id: HeroId, tier: number): void {
  if (id === 'kael') preloadKaelFrames(scene, villageFrames(formKey(tier)));
  else if (id === 'wukong') preloadWukongSheets(scene, [tier]);
  else if (isSheetHero(id)) preloadSheetHero(scene, id, [tier], false);
}

function walkerReady(scene: Phaser.Scene, id: HeroId, tier: number): boolean {
  if (id === 'kael') return villageFrames(formKey(tier)).every((f) => scene.textures.exists(texKey(f)));
  return scene.textures.exists(isSheetHero(id) ? heroTierSheetKey(id, tier) : wukongTexKey(tier));
}

/** Nạp trước tranh của các tướng đi dạo, gọi trong preload của cảnh khởi động. */
export function preloadWalkers(scene: Phaser.Scene): void {
  for (const id of walkingHeroes()) preloadWalker(scene, id, tierNow(id));
}

/**
 * Tướng trong đội hình đi dạo quanh Đại sảnh anh hùng (hoặc Nhà chính), mặc đồ đúng bậc của mình.
 * Không chiếm ô nên không cản việc xây.
 * Đi theo đường BFS qua ô trống và tìm đường lại khi công trình đổi. Chạm vào thì mở hồ sơ tướng (WorldScene.onTap).
 */
export class VillageHero {
  private im: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private ring: Phaser.GameObjects.Image;
  private x = 0;
  private y = 0;
  private path: GridPoint[] = [];
  private waitMs = 1200;
  private clock = 0;
  private facing: 1 | -1 = 1;
  /** Bậc đang mặc, 0 là chưa có tranh. Tranh bậc mới về rồi mới thay, trong lúc chờ vẫn mặc đồ cũ. */
  private tier = 0;
  private moving = false;
  /** Mốc đổi giữa đứng và chạy, để chuỗi khung bắt đầu từ tư thế gốc. */
  private since = 0;

  constructor(
    private scene: Phaser.Scene,
    private heroId: HeroId = 'kael',
    /** Thứ tự trong đội: tướng sau đứng lệch chỗ để không chồng lên nhau. */
    private index = 0,
  ) {
    ensureVillageTextures(scene);
    this.shadow = scene.add.image(0, 0, 'village-shadow').setAlpha(0.8);
    this.ring = scene.add.image(0, 0, 'fx-ring').setTint(0xffd873).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
    this.ring.setScale(40 / this.ring.width, 17 / this.ring.height);
    this.im = scene.add.image(0, 0, '__DEFAULT');
    const hm = this.home();
    const start = nearestFreeTile({ x: hm.x + this.index * 2, y: hm.y + (this.index % 2) }, this.blocked);
    const p = start ? this.tileCenter(start) : gridToWorld(22, 22);
    this.x = p.x;
    this.y = p.y;
    this.draw();
  }

  /** Công trình thêm, bớt hoặc di chuyển: tìm đường lại nếu đường cũ bị chặn. */
  onBuildingsChanged(): void {
    if (this.path.some((t) => this.blocked(t.x, t.y))) this.retarget();
    const here = this.tileHere();
    if (this.blocked(here.x, here.y) && !this.path.length) this.retarget();
  }

  update(delta: number): void {
    const dt = Math.min(delta, 100);
    this.clock += dt;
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

  destroy(): void {
    this.im.destroy();
    this.shadow.destroy();
    this.ring.destroy();
  }

  setAlpha(a: number): void {
    this.im.setAlpha(a);
    this.shadow.setAlpha(a * 0.8);
    this.ring.setAlpha(a * 0.7);
  }

  /** Điểm thế giới có chạm vào tướng không. */
  hit(wx: number, wy: number, reach: number): boolean {
    return Math.hypot(this.x - wx, (this.y - 24 - wy) * 0.7) < reach;
  }

  private blocked = (x: number, y: number): boolean => game().buildings.ownerAt(x, y) !== null;

  private home(): GridPoint {
    const list = game().buildings.list();
    const b = list.find((v) => v.type === 'herohall' && v.level > 0) ?? list.find((v) => v.type === 'townhall');
    if (!b) return { x: MAP_TILES / 2, y: MAP_TILES / 2 };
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

  /** Thay đồ theo bậc hiện tại của tướng. Trả về false khi chưa có tranh nào để vẽ. */
  private dress(): boolean {
    const want = tierNow(this.heroId);
    if (want !== this.tier) {
      if (walkerReady(this.scene, this.heroId, want)) this.tier = want;
      else askArt(this.scene, `walker-${this.heroId}-${want}`, () => preloadWalker(this.scene, this.heroId, want));
    }
    return this.tier > 0;
  }

  private draw(): void {
    const ready = this.dress();
    for (const o of [this.im, this.shadow, this.ring]) o.setVisible(ready);
    if (!ready) return;
    if (this.heroId === 'wukong') {
      this.drawWukong();
      return;
    }
    if (isSheetHero(this.heroId)) {
      this.drawSheetHero(this.heroId);
      return;
    }
    const form = formKey(this.tier);
    const frame = this.moving ? runFrame(form, this.clock) : idleFrame(form, this.clock);
    const key = texKey(frame);
    if (this.im.texture.key !== key) this.im.setTexture(key);
    const m = frameMeta(frame);
    this.im.setOrigin((m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h);
    // Hình thái thiếu tấm chuyển động: nhún và nghiêng nhẹ theo bước chân (chuyển động tạm).
    let bob = 0;
    let lean = 0;
    let breath = 1;
    if (this.moving && !hasMotion(form)) {
      const ph = (this.clock / 300) * Math.PI;
      bob = -Math.abs(Math.sin(ph)) * 2.2;
      lean = Math.sin(ph) * 0.05 + 0.06 * this.facing;
    } else if (!this.moving && !hasMotion(form)) {
      breath = 1 + 0.012 * Math.sin((this.clock / 1400) * Math.PI * 2);
    }
    this.im.setPosition(this.x, this.y + bob);
    this.im.setScale(SCALE * this.facing, SCALE * breath);
    this.im.setRotation(lean);
    this.ground(bob ? 0.7 : 0.76);
  }

  private drawWukong(): void {
    const anim = this.moving ? WUKONG_ANIMS.run : WUKONG_ANIMS.idle;
    const frame = frameAt(anim, this.clock - this.since).frame;
    const { key, index, ox, oy } = wukongPose(frame, this.tier);
    if (this.im.texture.key !== key) this.im.setTexture(key, index);
    else if (String(index) !== this.im.frame.name) this.im.setFrame(index);
    const s = WUKONG_TUNING.scale.village * GROW;
    this.im.setOrigin(ox, oy);
    this.im.setPosition(this.x, this.y);
    this.im.setScale(s * this.facing, s);
    this.im.setRotation(0);
    this.ground(0.68);
  }

  /** Bóng, vòng sáng dưới chân và thứ tự vẽ: đứng trước nhà nào thì đè lên nhà đó. */
  private ground(size: number): void {
    const g = worldToGrid(this.x, this.y);
    const sites = game().buildings.list().map((b) => ({ x: b.x, y: b.y, size: getDef(b.type).size }));
    const depth = standingDepth(g.x, g.y, sites) + 0.4;
    this.im.setDepth(depth);
    this.shadow.setPosition(this.x, this.y + 0.5).setScale(size, size).setDepth(depth - 0.2);
    this.ring.setPosition(this.x, this.y + 0.5).setDepth(depth - 0.1);
  }

  private drawSheetHero(id: SheetHeroId): void {
    const picked = pickSheetHeroFrame(id, this.tier, this.moving ? 'run' : 'idle', this.clock - this.since);
    this.scene.textures.get(picked.texKey).setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (this.im.texture.key !== picked.texKey) this.im.setTexture(picked.texKey, picked.frame);
    else if (String(this.im.frame.name) !== String(picked.frame)) this.im.setFrame(picked.frame);
    const s =
      GROW *
      (id === 'lubu'
        ? LUBU_TUNING.scale.village
        : id === 'diepham'
          ? DIEPHAM_TUNING.scale.village
          : id === 'vanlong'
            ? VANLONG_TUNING.scale.village * vanlongGrow(this.tier)
            : id === 'megumi'
              ? MEGUMI_TUNING.scale.village
              : CHUCUOI_TUNING.scale.village);
    this.im.setOrigin(picked.meta.anchorX / picked.meta.fw, picked.meta.anchorY / picked.meta.fh);
    this.im.setPosition(this.x, this.y);
    this.im.setScale(s * this.facing, s);
    this.im.setRotation(0);
    this.ground(0.7);
  }
}
