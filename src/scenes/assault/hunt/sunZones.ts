/**
 * Vùng chiêu của La Hầu trên mặt đất, vệt lửa đang cháy, lưỡi hái đang bay và các vòng sáng an toàn.
 * Hình lấy thẳng từ vùng trong mô phỏng nên thấy sao thì trúng vậy. Đất nứt đỏ dần là sắp nổ, xanh lá là chỗ an toàn.
 */
import Phaser from 'phaser';
import { STEP_X, toField, type Pt } from '../../../battle/assault/grid';
import { bladeAt, type Eclipse } from '../../../battle/assault/hunt';
import type { SunBlade, SunZone } from '../../../battle/assault/huntTypes';
import type { SafeTile } from '../../../battle/assault/tideTypes';
import type { FightFx } from '../../../battle/FightFx';
import { SUN_FIGHT } from '../../../config/hunt';
import { CORONA, CORONA_KEY, FIRE_H, FIRE_KEY, FIRE_R, fireFrame, hotSeal, HUE, PATCH, PATCH_KEY, SCYTHE_KEY, SEAL, texSwirl, texWedge } from '../../../battle/heroes/nhatthuc/art';
import { GROUND, meteor } from '../../../battle/heroes/nhatthuc/fire';
import { blend } from '../../arena/bossArt';
import { DEEP, RED, SAFE } from '../../arena/bossZones';
import { FxPool } from '../../arena/fxPool';
import { FLAT, strokeShape, wideOf } from '../bossZones';

type Gfx = Phaser.GameObjects.Graphics;
type Img = Phaser.GameObjects.Image;
const ADD = Phaser.BlendModes.ADD;
/** Sao băng rơi mất chừng này ms, chạm đất đúng lúc vùng nổ. */
const FALL_MS = 330;
/** Lưỡi hái bay cao chừng này px khỏi mặt đất. */
const FLY = 70;
/** Bề ngang một ô trên màn. */
const TILE_PX = Math.SQRT2 * STEP_X;

const clamp = (k: number) => Math.max(0, Math.min(1, k));
type Paint = readonly [color: number, alpha: number];

/** Tô chuyển màu theo từng cặp điểm: `a` màu `from`, `b` màu `to`. Hai dãy dài bằng nhau, nối thành dải. */
function blendStrip(g: Gfx, a: Pt[], b: Pt[], from: Paint, to: Paint): void {
  for (let i = 1; i < a.length; i++) {
    const [p, q, r, s] = [a[i - 1], a[i], b[i - 1], b[i]];
    g.fillGradientStyle(from[0], to[0], to[0], to[0], from[1], to[1], to[1], to[1]).fillTriangle(p.x, p.y, r.x, r.y, s.x, s.y);
    g.fillGradientStyle(from[0], from[0], to[0], to[0], from[1], from[1], to[1], to[1]).fillTriangle(p.x, p.y, q.x, q.y, s.x, s.y);
  }
}

const arcOf = (z: SunZone, r: number, from: number, to: number, n: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => toField(z.x + Math.cos(from + ((to - from) * i) / n) * r, z.y + Math.sin(from + ((to - from) * i) / n) * r));
/** Đường chạy dọc vệt thẳng, lệch ngang `side` ô. */
const along = (z: SunZone, from: number, to: number, side: number): Pt[] => [from, to].map((d) => toField(z.x + Math.cos(z.angle ?? 0) * d - Math.sin(z.angle ?? 0) * side, z.y + Math.sin(z.angle ?? 0) * d + Math.cos(z.angle ?? 0) * side));

/** Tô một vùng nhạt ở giữa, đậm dần ra mép. */
function shadeShape(g: Gfx, z: SunZone, middle: Paint, rim: Paint): void {
  if (z.shape === 'line') for (const side of [-z.r, z.r]) blendStrip(g, along(z, 0, z.len ?? 0, 0), along(z, 0, z.len ?? 0, side), middle, rim);
  else if (z.shape === 'fan') blendStrip(g, arcOf(z, 0, 0, 1, 18), arcOf(z, z.r, (z.angle ?? 0) - (z.arc ?? 0), (z.angle ?? 0) + (z.arc ?? 0), 18), middle, rim);
  else blendStrip(g, arcOf(z, z.inner ?? 0, 0, Math.PI * 2, 48), arcOf(z, z.r, 0, Math.PI * 2, 48), middle, rim);
}

/** Vành ấn hoặc hình lửa nằm bẹp trên đất và xoay tại chỗ. Khung này không gọi tới thì gỡ. */
class Discs {
  private list = new Map<string, { plane: Phaser.GameObjects.Container; faces: Img[] }>();
  private used = new Set<string>();

  constructor(private scene: Phaser.Scene) {}

  begin(): void {
    this.used.clear();
  }

  get(key: string, make: (scene: Phaser.Scene) => Img[]): { plane: Phaser.GameObjects.Container; faces: Img[] } {
    let d = this.list.get(key);
    if (!d) {
      const faces = make(this.scene);
      d = { faces, plane: this.scene.add.container(0, 0, faces).setScale(1, FLAT) };
      this.list.set(key, d);
    }
    this.used.add(key);
    return d;
  }

  sweep(): void {
    for (const [key, d] of this.list) {
      if (this.used.has(key)) continue;
      d.plane.destroy();
      this.list.delete(key);
    }
  }
}

export class SunZones {
  /** Nền tối của vùng, nằm dưới mảng đất nứt. */
  private readonly low: Gfx;
  private readonly g: Gfx;
  /** Vòng an toàn, nổi trên vành ấn. */
  private readonly ring: Gfx;
  /** Mũi tên chỉ chỗ an toàn, nằm trên đầu mọi người. */
  private readonly top: Gfx;
  private readonly pool: FxPool;
  private readonly discs: Discs;
  /** Vùng đã cho sao băng rơi. */
  private fired = new Set<number>();
  /** Mức gồng của chiêu đang báo, 0..1: thân boss rung theo. */
  charge = 0;

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
  ) {
    this.low = scene.add.graphics().setDepth(1.44);
    this.g = scene.add.graphics().setDepth(1.46);
    this.ring = scene.add.graphics().setDepth(1.52);
    this.top = scene.add.graphics().setDepth(4796);
    this.pool = new FxPool(scene);
    this.discs = new Discs(scene);
  }

  destroy(): void {
    this.pool.clear();
    this.discs.begin();
    this.discs.sweep();
    this.low.destroy();
    this.g.destroy();
    this.ring.destroy();
    this.top.destroy();
  }

  private get px(): number {
    return this.fx.textScale;
  }

  update(h: Eclipse, clock: number, t: number): void {
    this.low.clear();
    this.g.clear();
    this.ring.clear();
    this.top.clear();
    this.pool.begin();
    this.discs.begin();
    this.charge = 0;
    // La Hầu gục thì trận dừng ngay nên sổ vùng chiêu giữ nguyên: thôi vẽ, kẻo vòng báo nằm lại trên đất.
    if (h.unit.alive) {
      for (const z of h.zones) if (z.struck && z.part === 'trail') this.trail(z, clock, t);
      for (const z of h.zones) if (!z.struck && clock >= z.warnAt) this.warn(z, clock, t);
      for (const b of h.blades) this.blade(b, clock, t);
    }
    this.pool.sweep();
    this.discs.sweep();
    if (!h.zones.length) this.fired.clear();
  }

  // ------------------------------------------------------------ vùng sắp nổ

  private warn(z: SunZone, clock: number, t: number): void {
    const { g, px } = this;
    const left = Math.max(0, z.hitAt - clock);
    const k = clamp(1 - left / Math.max(1, z.hitAt - z.warnAt));
    if (z.part !== 'flare') this.charge = Math.max(this.charge, k);
    if (z.part === 'dark') return this.lights(z, clock, t);
    // Lưỡi hái đã rời tay: đường bay chỉ còn viền, để biết lúc nó quay về còn đi qua đây.
    if (z.part === 'flight' && left <= 0) return this.path(z, clock, t);
    const beat = 0.5 + 0.5 * Math.sin(t / 80);
    const big = z.r > 6 ? 0.7 : 1;
    const rise = clamp((clock - z.warnAt) / 120);
    const hot = blend(RED, HUE.gold, 0.25 + 0.5 * k);
    shadeShape(this.low, z, [0x16040a, 0.34 * rise], [0x16040a, 0.62 * big * rise]);
    shadeShape(g, z, [RED, 0.04 * rise], [RED, (0.42 + 0.14 * beat) * rise]);
    if (left < 150) shadeShape(g, z, [HUE.fire, 0.1 * (1 - left / 150)], [HUE.core, 0.75 * (1 - left / 150) * big]);
    for (const [w, color, a] of [
      [9, 0x140206, 0.55],
      [4.6, hot, 0.95],
      [1.7, HUE.core, 0.4 + 0.6 * k],
    ] as const) {
      if (z.shape === 'line') this.rails(z, w * px, color, a * rise);
      else strokeShape(g.lineStyle(w * px, color, a * rise), z);
    }
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    switch (z.part) {
      case 'slash':
        this.wedge(z, c, r, k, rise);
        this.sweepLine(z, k);
        break;
      case 'spin':
        this.melt(z, c, r, k, rise);
        this.seal(`seal${z.id}`, c, r, t / 240, 0.9 * rise);
        break;
      case 'flight':
      case 'rush': {
        // Khe nứt chạy dọc đường tới tận đầu xa đúng lúc La Hầu lao.
        const far = (z.len ?? 0) * k;
        this.fissure(z, c, r, k, rise);
        for (let i = 0; i < 8; i++) {
          const [a, b] = [far * (i / 8), far * ((i + 1) / 8)];
          const heat = 0.34 * ((i + 1) / 8) ** 2.2 * rise;
          for (const side of [-z.r, z.r]) blendStrip(g, along(z, a, b, 0), along(z, a, b, side), [hot, heat], [HUE.fire, heat * 0.35]);
        }
        this.arrows(z, t, HUE.gold, z.part === 'rush' ? 620 : 860, false, 0.95 * rise);
        break;
      }
      case 'crash': {
        // Bóng của boss đang rơi: lúc còn đuổi thì nhỏ, khoá lại thì đặc dần.
        const near = z.chase ? 0.45 : 0.45 + 0.55 * clamp(1 - left / 660);
        if (!z.chase) this.melt(z, c, r, near, rise);
        g.fillStyle(0x050006, 0.72 * near).fillEllipse(c.x, c.y, 1.5 * r * near, 1.5 * r * FLAT * near, 40);
        this.seal(`seal${z.id}`, c, r * (1 + 0.9 * (1 - near)), -t / 420, 0.95 * rise);
        break;
      }
      case 'ring': {
        const inner = z.inner ?? 0;
        blendStrip(g, arcOf(z, inner, 0, Math.PI * 2, 48), arcOf(z, inner + (z.r - inner) * k, 0, Math.PI * 2, 48), [hot, 0.1], [hot, 0.5]);
        this.seal(`seal${z.id}`, c, r, t / 700, 0.7 * rise);
        break;
      }
      case 'flare':
        this.melt(z, c, r, k, rise);
        this.seal(`seal${z.id}`, c, r, t / 500 + z.id, 0.95 * rise);
        if (left < FALL_MS && !this.fired.has(z.id)) {
          this.fired.add(z.id);
          meteor(this.fx, c.x, c.y, 120, Math.max(60, left));
        }
        break;
      case 'sun':
        this.seal(`seal${z.id}`, c, r, t / 1500, 0.9 * rise);
        this.pullIn(z, clock, k, rise);
        break;
      default:
        break;
    }
    for (const [i, s] of (z.safe ?? []).entries()) this.safeRing(`${z.id}.${i}`, s, t);
  }

  private seal(key: string, c: Pt, r: number, turn: number, alpha: number): void {
    const { plane, faces } = this.discs.get(key, (s) => [hotSeal(s, r)]);
    plane.setPosition(c.x, c.y).setDepth(1.5);
    const size = (r * SEAL.size) / SEAL.r;
    faces[0].setDisplaySize(size, size).setRotation(turn).setAlpha(alpha);
  }

  /** Đất nứt ra từ tâm, dung nham loang tới mép vùng đúng lúc nổ. */
  private melt(z: SunZone, c: Pt, r: number, k: number, rise: number): void {
    const { plane, faces } = this.discs.get(`melt${z.id}`, (s) => [s.add.image(0, 0, PATCH_KEY), s.add.image(0, 0, PATCH_KEY).setBlendMode(ADD)]);
    plane.setPosition(c.x, c.y).setDepth(1.45);
    const size = (r * PATCH.size) / PATCH.r;
    faces.forEach((im, i) => im.setDisplaySize(size, size).setRotation(z.id * 1.7).setScale(im.scaleX * (0.24 + 0.74 * k)).setAlpha(rise * (i ? 0.75 * k : 0.92)));
  }

  /** Đất nứt trong hình quạt của nhát chém, đỏ dần tới lúc lưỡi hái quét qua. */
  private wedge(z: SunZone, c: Pt, r: number, k: number, rise: number): void {
    const { plane, faces } = this.discs.get(`wedge${z.id}`, (s) => [0, 1].map((i) => s.add.image(0, 0, texWedge(s, z.arc ?? 1)).setBlendMode(i ? ADD : Phaser.BlendModes.NORMAL)));
    plane.setPosition(c.x, c.y).setDepth(1.45);
    faces.forEach((im, i) => im.setDisplaySize(r * 2, r * 2).setRotation((z.angle ?? 0) + Math.PI / 4).setAlpha(rise * (i ? 0.6 * k * k : 0.55 + 0.4 * k)));
  }

  /** Khe nứt chạy dọc đường thẳng: dải ngang giữa mảng đất vỡ, lộ dần theo `k`. */
  private fissure(z: SunZone, c: Pt, r: number, k: number, rise: number): void {
    const len = wideOf(z.len ?? 0);
    const { plane, faces } = this.discs.get(`rift${z.id}`, (s) => [0, 1].map((i) => s.add.image(0, 0, PATCH_KEY).setBlendMode(i ? ADD : Phaser.BlendModes.NORMAL)));
    plane.setPosition(c.x, c.y).setDepth(1.45);
    const x0 = PATCH.size / 2 - PATCH.r;
    const scale = len / (2 * PATCH.r);
    const tall = (2 * r) / scale;
    faces.forEach((im, i) =>
      im
        .setOrigin(x0 / PATCH.size, 0.5)
        .setCrop(x0, (PATCH.size - tall) / 2, 2 * PATCH.r * Math.max(0.02, k), tall)
        .setScale(scale)
        .setRotation((z.angle ?? 0) + Math.PI / 4)
        .setAlpha(rise * (i ? 0.6 * k : 0.95)),
    );
  }

  /** Vệt sáng quét trong hình quạt theo đúng chiều nhát chém sắp tới, phía sau nó đất đỏ lên. */
  private sweepLine(z: SunZone, k: number): void {
    const { g } = this;
    const turn = (u: number) => (z.angle ?? 0) + z.side * (z.arc ?? 0) * (2 * u - 1);
    const n = 14;
    const now = clamp(k * 1.05);
    for (let i = 0; i < n; i++) {
      const [a, b] = [now * (i / n), now * ((i + 1) / n)];
      const heat = 0.06 + 0.6 * ((i + 1) / n) ** 2.4;
      blendStrip(g, arcOf(z, z.r * 0.3, turn(a), turn(b), 1), arcOf(z, z.r, turn(a), turn(b), 1), [HUE.fire, heat * 0.2], [i > n - 3 ? HUE.gold : HUE.fire, heat]);
    }
    const [tip, root] = [z.r, z.r * 0.26].map((r) => toField(z.x + Math.cos(turn(now)) * r, z.y + Math.sin(turn(now)) * r));
    g.lineStyle(7 * this.px, HUE.gold, 0.8).lineBetween(root.x, root.y, tip.x, tip.y);
    g.lineStyle(3 * this.px, HUE.core, 1).lineBetween(root.x, root.y, tip.x, tip.y);
  }

  /** Hai mép của đường thẳng: mờ ở chân boss, sáng dần tới đầu xa, rồi một nét chặn cuối đường. */
  private rails(z: SunZone, w: number, color: number, alpha: number): void {
    const len = z.len ?? 0;
    const half = w / TILE_PX / 2;
    for (const side of [-z.r, z.r]) {
      for (let i = 0; i < 6; i++) {
        const [a, b] = [i / 6, (i + 1) / 6];
        const [p, q] = [along(z, len * a, len * b, side - half), along(z, len * a, len * b, side + half)];
        const [from, to] = [alpha * Math.min(1, a * 1.9), alpha * Math.min(1, b * 1.9)];
        this.g.fillGradientStyle(color, color, color, color, from, to, to, to).fillTriangle(p[0].x, p[0].y, p[1].x, p[1].y, q[1].x, q[1].y);
        this.g.fillGradientStyle(color, color, color, color, from, from, to, to).fillTriangle(p[0].x, p[0].y, q[0].x, q[0].y, q[1].x, q[1].y);
      }
    }
    const [a, b] = [along(z, len, len, -z.r)[0], along(z, len, len, z.r)[0]];
    this.g.lineStyle(w, color, alpha).lineBetween(a.x, a.y, b.x, b.y);
  }

  /** Mũi tên lửa chạy dọc vệt thẳng, mũi sáng, đuôi tan dần. `back`: chạy ngược về phía boss. */
  private arrows(z: SunZone, t: number, color: number, every: number, back = false, alpha = 0.85): void {
    const len = z.len ?? 0;
    const w = z.r * 0.6;
    const n = Math.max(2, Math.round(len / 2.6));
    const f = back ? -1 : 1;
    const spot = (d: number, side: number) => along(z, d, d, side)[0];
    for (let i = 0; i < n; i++) {
      const u = (i / n + t / (every * 2.4)) % 1;
      const d = (back ? 1 - u : u) * len;
      const a = alpha * Math.min(1, u * 5, (1 - u) * 5);
      const [tip, notch] = [spot(d + f * w * 0.9, 0), spot(d + f * w * 0.1, 0)];
      for (const side of [-w, w]) {
        const [wing, tail] = [spot(d - f * w * 0.5, side), spot(d - f * w * 1.5, side * 0.9)];
        this.g.fillGradientStyle(HUE.core, color, color, color, a, a * 0.8, a * 0.7, a * 0.7).fillTriangle(tip.x, tip.y, wing.x, wing.y, notch.x, notch.y);
        this.g.fillGradientStyle(color, color, HUE.fire, HUE.fire, a * 0.7, a * 0.8, 0, 0).fillTriangle(notch.x, notch.y, wing.x, wing.y, tail.x, tail.y);
      }
    }
  }

  private path(z: SunZone, clock: number, t: number): void {
    const { g, px } = this;
    const back = clamp((clock - z.hitAt) / 500);
    shadeShape(g, z, [DEEP, 0.12], [DEEP, 0.34]);
    this.rails(z, 5 * px, 0x140206, 0.4);
    this.rails(z, 2.2 * px, HUE.fire, 0.7 + 0.25 * Math.sin(t / 90));
    this.arrows(z, t, HUE.fire, 520, true, 0.8 * back);
  }

  /** Mọi thứ quanh mặt trời đen bị hút vào: ba lớp xoáy trôi về giữa, một vòng lửa khép dần tới sát vòng an toàn. */
  private pullIn(z: SunZone, clock: number, k: number, rise: number): void {
    const c = toField(z.x, z.y);
    const age = clock - z.warnAt;
    const safe = wideOf(z.safe?.[0]?.r ?? 1);
    const r = wideOf(z.r);
    const n = this.fx.reduced ? 2 : 3;
    const swirl = this.discs.get(`swirl${z.id}`, (s) => Array.from({ length: n }, (_, i) => s.add.image(0, 0, texSwirl(s)).setTint(i % 2 ? HUE.gold : HUE.fire)));
    swirl.plane.setPosition(c.x, c.y).setDepth(1.47);
    swirl.faces.forEach((im, i) => {
      const p = (age / 1500 + i / n) % 1;
      im.setRotation(age / 640 + i * 2.1).setScale((r / 312) * (1.25 - 0.78 * p)).setAlpha(0.95 * rise * Math.sin(Math.PI * p) ** 0.8);
    });
    const wall = this.discs.get(`wall${z.id}`, (s) => [0, 1].map((i) => s.add.image(0, 0, CORONA_KEY).setOrigin(CORONA.x, CORONA.y).setFlipX(!!i)));
    wall.plane.setPosition(c.x, c.y).setDepth(1.48);
    const near = (safe + (r - safe) * (1 - k)) / (CORONA.disc * CORONA.size);
    wall.faces.forEach((im, i) => im.setRotation((i ? -1 : 1) * (age / 1700)).setScale(near).setAlpha(rise * (i ? 0.5 : 0.85)));
  }

  // ------------------------------------------------------------ chỗ an toàn

  /** Vòng an toàn: xanh lá, có ánh sáng rọi và mũi tên để thấy từ xa. */
  private safeRing(key: string, s: SafeTile, t: number): void {
    const { ring: g, px } = this;
    const c = toField(s.x, s.y);
    const w = 2 * wideOf(s.r);
    const h = w * FLAT;
    const beat = 0.5 + 0.5 * Math.sin(t / 130);
    // Vòng nằm giữa Hắc Nhật thì nền phải đặc hơn, để nổi khỏi đất đang cháy.
    g.fillStyle(0x04180d, s.onBoss ? 0.72 : 0.5).fillEllipse(c.x, c.y, w, h, 48);
    g.fillStyle(SAFE, 0.26 + 0.12 * beat).fillEllipse(c.x, c.y, w, h, 48);
    g.lineStyle(8 * px, 0x052815, 0.7).strokeEllipse(c.x, c.y, w, h, 48);
    g.lineStyle(4 * px, SAFE, 1).strokeEllipse(c.x, c.y, w, h, 48);
    g.lineStyle(2 * px, 0xffffff, 0.5 + 0.4 * beat).strokeEllipse(c.x, c.y, w * (0.72 + 0.1 * beat), h * (0.72 + 0.1 * beat), 40);
    this.pool.glow(`safe${key}`, c.x, c.y - 62, w * 0.8, 260, SAFE, 0.26 + 0.1 * beat, 1.62);
    if (s.onBoss) return;
    const y = c.y - 34 - 12 * beat;
    const n = 14 * px;
    this.top.fillStyle(0x052815, 0.85).fillTriangle(c.x - n * 1.3, y - n * 1.6, c.x + n * 1.3, y - n * 1.6, c.x, y + n * 0.3);
    this.top.fillStyle(SAFE, 1).fillTriangle(c.x - n * 0.95, y - n * 1.35, c.x + n * 0.95, y - n * 1.35, c.x, y);
  }

  /** Toàn Thực: chỉ còn ba chỗ có nắng. */
  private lights(z: SunZone, clock: number, t: number): void {
    const rise = clamp((clock - z.warnAt) / 420);
    for (const [i, s] of (z.safe ?? []).entries()) {
      const c = toField(s.x, s.y);
      const w = 2 * wideOf(s.r);
      this.safeRing(`${z.id}.${i}`, s, t);
      const sway = 0.9 + 0.1 * Math.sin(t / 310 + i * 2);
      this.pool.beam(`ray${z.id}.${i}`, c.x, c.y + 10, w * 1.3, 0xffd9a0, 0.2 * rise * sway, c.y + 40);
      this.pool.beam(`rayIn${z.id}.${i}`, c.x, c.y + 6, w * 0.7, 0xfff4dc, 0.24 * rise * sway, c.y + 41);
    }
  }

  // ------------------------------------------------------------ vệt cháy và lưỡi hái

  /** Đường vừa lướt qua còn cháy. */
  private trail(z: SunZone, clock: number, t: number): void {
    if (clock >= z.endAt) return;
    const born = clock - z.warnAt;
    const fade = clamp((z.endAt - clock) / 500);
    const run = (z.len ?? 0) * clamp(born / 200);
    const ember = (0.36 + 0.08 * Math.sin(t / 90)) * fade;
    for (const side of [-z.r, z.r]) {
      const edge = along(z, 0, run, side);
      blendStrip(this.low, along(z, 0, run, 0), along(z, 0, run, side * 1.12), [0x120408, 0.72 * fade], [0x120408, 0]);
      blendStrip(this.g, along(z, 0, run, 0), edge, [HUE.fire, ember], [HUE.blood, 0.06 * fade]);
      this.g.lineStyle(2 * this.px, HUE.fire, 0.5 * fade).lineBetween(edge[0].x, edge[0].y, edge[1].x, edge[1].y);
    }
    const f = fireFrame(this.scene, 'pillar');
    if (!f) return;
    const len = z.len ?? 0;
    const n = Math.max(3, Math.round(len * (this.fx.reduced ? 0.6 : 1.5)));
    const c = Math.cos(z.angle ?? 0);
    const s = Math.sin(z.angle ?? 0);
    for (let i = 0; i < n; i++) {
      const along = ((i + 0.5) / n) * len;
      const up = clamp((born - (along / Math.max(1, len)) * 200) / 160);
      if (up <= 0) continue;
      const side = (((i * 0.618) % 1) - 0.5) * 1.3 * z.r;
      const p = toField(z.x + c * along - s * side, z.y + s * along + c * side);
      const tall = (70 + 44 * ((i * 0.382) % 1)) * (0.86 + 0.14 * Math.sin(t / 74 + i * 2.1)) * up * (0.35 + 0.65 * fade);
      const { faces, plane } = this.discs.get(`burn${z.id}.${i}`, (sc) => [sc.add.image(0, 0, FIRE_KEY, f.frame).setOrigin(f.ox, f.oy)]);
      plane.setPosition(p.x, p.y).setScale(1, 1).setDepth(p.y);
      faces[0].setScale((i % 2 ? 1 : -1) * (tall / FIRE_H.pillar) * 1.25, tall / FIRE_H.pillar).setRotation(0.06 * Math.sin(t / 120 + i)).setAlpha(0.95 * fade);
    }
  }

  /** Lưỡi hái đang bay: xoay tít, kéo hai lưỡi lửa. Chỉ lưỡi giữa là vũ khí thật, hai bên là lửa. */
  private blade(b: SunBlade, clock: number, t: number): void {
    if (clock < b.at[0]) return;
    const p = bladeAt(b, clock);
    const c = toField(p.x, p.y);
    const f = fireFrame(this.scene, 'crescent');
    if (!f) return;
    const real = b.real;
    const { plane, faces } = this.discs.get(`blade${b.id}`, (s) => [
      ...[0, 1].map(() => s.add.image(0, 0, FIRE_KEY, f.frame).setOrigin(f.ox, f.oy)),
      ...[0, 1].map(() => s.add.image(0, 0, FIRE_KEY, f.frame).setOrigin(f.ox, f.oy).setBlendMode(ADD)),
      ...(real ? [s.add.image(0, 0, SCYTHE_KEY).setOrigin(0.62, 0.34)] : []),
    ]);
    const turn = t / 46;
    const r = wideOf(SUN_FIGHT.wheel.half) * 1.15;
    const pop = clamp((clock - b.at[0]) / 90);
    plane.setPosition(c.x, c.y - FLY).setScale(1, GROUND + 0.08).setDepth(c.y + 30);
    faces.forEach((im, i) => {
      if (i === 4) im.setRotation(turn).setDisplaySize(r * 2.9, (r * 2.9 * 293) / 720).setAlpha(1);
      else {
        const k = (r / FIRE_R.crescent) * pop;
        im.setRotation(turn - 0.5 + (i % 2) * Math.PI).setScale(k, k * 0.94).setAlpha(i < 2 ? 0.95 : 0.4);
      }
    });
    this.g.fillStyle(0x050006, 0.5).fillEllipse(c.x, c.y, r * 1.7, r * 1.7 * FLAT, 32);
    this.pool.glow(`bladeGlow${b.id}`, c.x, c.y - 10, r * 3.4, r * 2, HUE.fire, 0.5, 1.6);
  }
}
