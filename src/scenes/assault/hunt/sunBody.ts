/**
 * Hình của La Hầu trên sân: chọn dáng theo động tác, thở, rung khi gồng, chồm khi ra đòn, nhảy khỏi mặt đất,
 * và vầng nhật thực trôi sau lưng. Tranh cắt sẵn ở nhatthucFrames.json, mỗi dáng một khung.
 */
import Phaser from 'phaser';
import type { FightFx } from '../../../battle/FightFx';
import type { Eclipse } from '../../../battle/assault/hunt';
import type { SunFrame, SunRow } from '../../../battle/assault/huntTypes';
import { BOSS_KEY, BOSS_TALL, bossPose, CORONA, CORONA_KEY, HUE, texMoon, texShell, texShellFlow, texShellRift, texSun } from '../../../battle/heroes/nhatthuc/art';

type Img = Phaser.GameObjects.Image;
const ADD = Phaser.BlendModes.ADD;
/** La Hầu cao chừng này px trên sân, gấp bốn lần một tướng. */
export const SUN_TALL = 390;
const K = SUN_TALL / BOSS_TALL;
/** Khung cũ mờ dần dưới khung mới chừng này ms, để dáng nối vào nhau thay vì giật. */
const BLEND_MS = 85;

/** Dáng bung lực: chồm tới (px), kéo ngang, kéo dọc. */
const PUNCH: Partial<Record<SunFrame, readonly [push: number, wide: number, tall: number]>> = {
  cut1: [22, 0.02, 0], cut2: [40, 0.06, -0.04], rise1: [18, 0.02, 0], rise2: [32, 0.02, 0.06], spin1: [8, 0.04, 0], spin2: [14, 0.06, -0.02],
  dash1: [24, 0.08, -0.04], toss1: [32, 0.05, -0.02], leap1: [0, -0.08, 0.12], leap3: [0, 0.16, -0.2], sun3: [16, 0.08, -0.1], roar2: [0, 0.05, 0.05], fall0: [-30, 0.02, 0],
};
/** Dáng gồng: rung và nén người, càng gần lúc bung càng mạnh. */
const TENSE = new Set<SunFrame>(['cut0', 'rise0', 'spin0', 'dash0', 'leap0', 'toss0', 'sun1', 'sun2', 'call0', 'roar1']);

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/** Tối phần nào của mặt trời ở từng pha: chỗ lệch của đĩa đen (theo bán kính), bán kính đĩa đen, độ rộng của nhật hoa. */
const COVER = [
  { dx: 0.36, dy: 0.42, r: 0.96, flame: 0.55 },
  { dx: 0, dy: 0, r: 0.87, flame: 0.8 },
  { dx: 0, dy: 0, r: 1.03, flame: 1 },
];

/** Vầng nhật thực: mặt trời, đĩa đen che dần, hai lớp nhật hoa quay ngược nhau. */
export class SunHalo {
  private readonly glow: Img;
  private readonly flames: Img[];
  private readonly sun: Img;
  private readonly moon: Img;
  private at: { x: number; y: number; r: number } | null = null;
  private cover = { ...COVER[0] };
  /** 0: tắt hẳn, 1: cháy bình thường. */
  private lit = 0;

  constructor(scene: Phaser.Scene) {
    this.glow = scene.add.image(0, 0, 'fx-glow').setTint(HUE.fire).setBlendMode(ADD);
    this.flames = [0, 1].map((i) => scene.add.image(0, 0, CORONA_KEY).setOrigin(CORONA.x, CORONA.y).setFlipX(!!i));
    this.sun = scene.add.image(0, 0, texSun(scene));
    this.moon = scene.add.image(0, 0, texMoon(scene));
  }

  get spot(): { x: number; y: number; r: number } {
    return this.at ?? { x: 0, y: 0, r: 0 };
  }

  /** `face`: hướng mặt của boss. Phần nắng còn lại ở pha đầu luôn nằm phía lưng, chỗ người xem thấy rõ. */
  update(dt: number, t: number, to: { x: number; y: number; r: number; phase: number; lit: number; depth: number; lag: number; face: 1 | -1 }): void {
    const at = (this.at ??= { x: to.x, y: to.y, r: to.r });
    const k = ease(dt, to.lag);
    at.x = lerp(at.x, to.x, k);
    at.y = lerp(at.y, to.y, k);
    at.r = lerp(at.r, to.r, ease(dt, 190));
    this.lit = lerp(this.lit, to.lit, ease(dt, 240));
    const want = COVER[to.phase];
    for (const key of ['dx', 'dy', 'r', 'flame'] as const) this.cover[key] = lerp(this.cover[key], want[key] * (key === 'dx' ? to.face : 1), ease(dt, 620));
    const { cover, lit } = this;
    const beat = 1 + 0.025 * Math.sin(t / 210);
    const flame = (at.r / (CORONA.disc * CORONA.size)) * beat;
    const show = lit > 0.02;
    this.glow.setPosition(at.x, at.y).setDisplaySize(at.r * 7.5, at.r * 7.5).setAlpha(0.42 * lit * cover.flame).setDepth(to.depth - 0.4).setVisible(show);
    this.flames.forEach((im, i) =>
      im
        .setPosition(at.x, at.y)
        .setRotation((i ? -1 : 1) * (t / 5200) + i * 0.7)
        .setScale(flame * (i ? 1.12 : 1) * (0.72 + 0.28 * cover.flame))
        .setAlpha((i ? 0.5 : 0.95) * lit * cover.flame)
        .setDepth(to.depth - 0.3 + i * 0.01)
        .setVisible(show),
    );
    this.sun.setPosition(at.x, at.y).setDisplaySize(at.r * 2.06, at.r * 2.06).setAlpha(Math.min(1, lit * 1.4)).setDepth(to.depth - 0.2).setVisible(show);
    this.moon
      .setPosition(at.x + cover.dx * at.r, at.y + cover.dy * at.r)
      .setDisplaySize(at.r * 2.06 * cover.r, at.r * 2.06 * cover.r)
      .setAlpha(show ? 1 : 0)
      .setDepth(to.depth - 0.1)
      .setVisible(show);
  }

  destroy(): void {
    for (const o of [this.glow, ...this.flames, this.sun, this.moon]) o.destroy();
  }
}

export class SunBody {
  /** Chân boss trên mặt đất, độ cao khỏi đất và hướng mặt của khung vừa vẽ. */
  x = 0;
  y = 0;
  lift = 0;
  facing: 1 | -1 = -1;
  frame: SunFrame = 'idle0';
  readonly image: Img;
  private readonly ghost: Img;
  private readonly heat: Img;
  private readonly core: Img;
  private readonly shade: Img;
  private readonly pool: Img;
  private readonly shell: Img;
  /** Lửa chảy quanh khiên, hai lớp ngược chiều. */
  private readonly flow: Img[];
  /** Vết rạn lan ra khi khiên sắp vỡ. */
  private readonly rift: Img;
  private was: { frame: SunFrame; at: number } = { frame: 'idle0', at: -1e9 };
  private walkUntil = 0;
  private hot = 0;
  private alpha = 1;
  private ward = 0;

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
  ) {
    for (const row of ['idle', 'walk', 'cut', 'rise', 'spin', 'dash', 'leap', 'toss', 'sun', 'roar', 'fall', 'call'] satisfies SunRow[]) for (const i of [0, 1, 2, 3] as const) bossPose(scene, `${row}${i}`);
    this.pool = scene.add.image(0, 0, 'fx-glow').setTint(HUE.fire).setBlendMode(ADD);
    this.shade = scene.add.image(0, 0, 'fx-shadow');
    this.ghost = scene.add.image(0, 0, BOSS_KEY, 'idle0');
    this.image = scene.add.image(0, 0, BOSS_KEY, 'idle0');
    this.heat = scene.add.image(0, 0, BOSS_KEY, 'idle0').setBlendMode(ADD).setTint(HUE.gold);
    this.core = scene.add.image(0, 0, 'fx-glow').setTint(HUE.gold).setBlendMode(ADD);
    this.shell = scene.add.image(0, 0, texShell(scene)).setBlendMode(ADD).setVisible(false);
    this.flow = [0, 1].map((i) => scene.add.image(0, 0, texShellFlow(scene)).setFlipX(!!i).setBlendMode(ADD).setVisible(false));
    this.rift = scene.add.image(0, 0, texShellRift(scene)).setTint(HUE.core).setBlendMode(ADD).setVisible(false);
  }

  /** Vị trí nhật thực trên ngực của khung vừa vẽ. */
  get chest(): { x: number; y: number } {
    const p = bossPose(this.scene, this.frame);
    return { x: this.x + p.coreX * K * this.facing, y: this.y - this.lift - p.coreY * K };
  }

  private pose(h: Eclipse, clock: number, t: number): SunFrame {
    const u = h.unit;
    if (!u.alive) {
      const age = t - (u.deadAt ?? t);
      return age < 420 ? 'fall0' : age < 1150 ? 'fall1' : age < 1900 ? 'fall2' : 'fall3';
    }
    const { act } = h;
    if (act) return act.poses.reduce((f, [from, name]) => (clock - act.start >= from ? name : f), act.poses[0][1]);
    if (u.moving) this.walkUntil = t + 140;
    if (t < this.walkUntil) return `walk${(Math.floor(t / 165) % 4) as 0 | 1 | 2 | 3}`;
    return `idle${(Math.floor(t / 290) % 4) as 0 | 1 | 2 | 3}`;
  }

  /** Độ cao khỏi mặt đất theo động tác. Rơi thì nhanh dần, bật lên thì chậm dần. */
  private height(h: Eclipse, clock: number): number {
    const air = h.unit.alive ? h.act?.air : undefined;
    if (!air) return 0;
    const at = clock - h.act!.start;
    for (let i = 1; i < air.length; i++) {
      const [t1, y1] = air[i];
      if (at >= t1) continue;
      const [t0, y0] = air[i - 1];
      const k = Math.max(0, (at - t0) / Math.max(1, t1 - t0));
      return lerp(y0, y1, y1 > y0 ? 1 - (1 - k) ** 2 : k * k);
    }
    return air[air.length - 1][1];
  }

  /**
   * `clock` là đồng hồ boss, `t` là đồng hồ trận, `charge` 0..1 là mức gồng của chiêu đang báo,
   * `cover`: tướng người chơi đang ở sau lưng boss nên phải nhìn xuyên qua được.
   */
  update(h: Eclipse, clock: number, t: number, dt: number, charge: number, cover: boolean): void {
    const u = h.unit;
    const frame = this.pose(h, clock, t);
    if (frame !== this.frame) {
      this.was = { frame: this.frame, at: t };
      this.frame = frame;
    }
    this.x = u.x;
    this.y = u.y;
    this.facing = u.facing > 0 ? 1 : -1;
    this.lift = this.height(h, clock);
    const age = Math.max(0, t - this.was.at);
    const still = this.fx.reduced;
    const kick = PUNCH[frame];
    const punch = kick ? Math.exp(-age / 95) : 0;
    const tense = TENSE.has(frame) && !still ? charge ** 2 : 0;
    const breath = Math.sin(t / (h.open ? 260 : 430));
    const sx = 1 + (kick?.[1] ?? 0) * punch + 0.02 * tense - 0.004 * breath;
    const sy = 1 + (kick?.[2] ?? 0) * punch - 0.035 * tense + (h.open ? 0.012 : 0.007) * breath;
    const x = this.x + this.facing * ((kick?.[0] ?? 0) * punch - 9 * tense) + Math.sin(t / 7) * 1.7 * tense;
    const y = this.y - this.lift;
    const depth = this.y;
    this.alpha = lerp(this.alpha, cover ? 0.5 : 1, ease(dt, 130));
    const dead = u.alive ? 0 : Math.max(0, Math.min(1, (t - (u.deadAt ?? t) - 2100) / 900));
    const alpha = this.alpha * (1 - 0.9 * dead);
    const seen = this.lift < 1200;
    this.put(this.image, frame, x, y, sx, sy, alpha, depth, seen);
    const old = still ? 0 : 1 - age / BLEND_MS;
    this.put(this.ghost, this.was.frame, x, y, 1, 1, alpha * Math.max(0, old) * 0.75, depth + 0.01, seen && old > 0);

    // Trúng đòn thì nóng lên từ từ chứ không nháy trắng: cả đội đánh liên tục, nháy là hình chớp không ngừng.
    const hit = u.alive && t - (u.hurtAt ?? -1e9) < 130 ? 0.24 : 0;
    this.hot = lerp(this.hot, Math.max(hit, 0.5 * tense, 0.55 * punch, h.phase * 0.05), ease(dt, 70));
    this.heat.setTint(h.open ? 0x9fb4ff : HUE.gold);
    this.put(this.heat, frame, x, y, sx, sy, this.hot * alpha, depth + 0.02, seen && this.hot > 0.02);

    const { x: cx, y: cy } = this.chest;
    const pulse = 0.5 + 0.5 * Math.sin(t / 190);
    const size = (h.open ? 60 : 112 + 96 * charge) * (0.9 + 0.2 * pulse);
    this.core.setPosition(cx, cy).setDisplaySize(size, size).setAlpha((h.open ? 0.35 : 0.7) * alpha).setDepth(depth + 0.03).setVisible(seen && u.alive);

    const near = Math.max(0.25, 1 - this.lift / 900);
    this.shade.setPosition(this.x, this.y + 3).setDisplaySize(330 * near, 124 * near).setAlpha(0.62 * near * (1 - dead)).setDepth(1.75);
    this.pool.setPosition(this.x, this.y).setDisplaySize(820, 470).setAlpha(u.alive ? (h.open ? 0.08 : 0.24 + 0.05 * pulse + 0.05 * h.phase) * near : 0).setDepth(1.42);

    this.ward = lerp(this.ward, h.wardLeft(t) > 0 ? 1 : 0, ease(dt, 110));
    const left = h.wardLeft(t);
    const mid = y - SUN_TALL * 0.5;
    const wide = SUN_TALL * (1.36 + 0.1 * (1 - this.ward));
    const up = this.ward > 0.03;
    const tint = left > 0.45 ? HUE.gold : HUE.fire;
    this.shell.setPosition(this.x, mid).setDisplaySize(wide, wide * 1.04).setTint(tint).setAlpha(this.ward * (0.72 + 0.2 * pulse)).setDepth(depth + 0.04).setVisible(up);
    this.flow.forEach((im, i) => im.setPosition(this.x, mid).setDisplaySize(wide, wide * 1.04).setRotation((i ? -1 : 1) * (t / (i ? 2600 : 1700))).setTint(i ? HUE.fire : tint).setAlpha(this.ward * (i ? 0.75 : 0.95)).setDepth(depth + 0.05).setVisible(up));
    // Khiên còn dưới sáu phần mười thì rạn từ rìa vào, càng gần vỡ vết rạn càng chói.
    const worn = up && left > 0 ? Math.max(0, Math.min(1, (0.62 - left) / 0.5)) : 0;
    this.rift.setPosition(this.x, mid).setDisplaySize(wide * 0.98, wide * 1.02).setAlpha(this.ward * worn * (0.78 + 0.22 * Math.sin(t / 45))).setDepth(depth + 0.06).setVisible(worn > 0.02);
  }

  private put(im: Img, frame: SunFrame, x: number, y: number, sx: number, sy: number, alpha: number, depth: number, show: boolean): void {
    im.setVisible(show);
    if (!show) return;
    const p = bossPose(this.scene, frame);
    // Phải cập nhật cả cỡ khung: gốc neo tính theo bề cao, thiếu là dáng thấp bị nhấc khỏi mặt đất.
    if (im.frame.name !== frame) im.setFrame(frame, true, false);
    im.setOrigin(p.ox, p.oy).setPosition(x, y).setScale(K * sx * this.facing, K * sy).setAlpha(alpha).setDepth(depth);
  }

  destroy(): void {
    for (const o of [this.image, this.ghost, this.heat, this.core, this.shade, this.pool, this.shell, ...this.flow, this.rift]) o.destroy();
  }
}
