/**
 * Mặt trời đi theo La Hầu. Ở hình người nó lơ lửng sau vai và bị bóng đen ăn dần theo thanh nhật thực. Xung Nhật để nó đứng lại phía sau
 * rồi gọi về, ăn đủ thì nó chui vào miệng chủ. Từ nhật thực hình khuyên và ở dạng Toàn Thực còn có vòng lửa quanh chân.
 */
import type Phaser from 'phaser';
import { SUN } from '../../../config/nhatthuc';
import type { FightFx } from '../../FightFx';
import { live, type Spot } from '../../vfx/cast';
import { clamp01, easeIn } from '../../vfx/kit';
import type { FrameFx, HeroBody } from '../heroVfx';
import { FIRE_KEY, FIRE_R, fireFrame, HUE, PHASE_R, phaseFrame, PHASES, SUN_KEY, texPhases } from './art';
import { ON_GRASS } from './fire';

type Image = Phaser.GameObjects.Image;

interface Orb {
  sun: Image;
  glow: Image;
  ring: Image | null;
  /** Chỗ đang vẽ. */
  x: number;
  y: number;
  /** Chiều cao và chân tướng ở khung vừa rồi. */
  h: number;
  ground: number;
  seen: number;
  now: number;
  eaten: number;
  giant: boolean;
  /** Phần đã ăn đang vẽ, cỡ đang vẽ, độ nảy khi sang nấc mới, độ hiện của vòng lửa: đều đuổi dần theo số thật. */
  shown: number;
  size: number;
  pop: number;
  fire: number;
  /** Xung Nhật: đứng lại ở chỗ này. */
  stay?: Spot & { until: number };
  /** Đang bay về chủ. `eaten`: bay vào miệng rồi mất. */
  trip?: { from: Spot; at: number; ms: number; eaten: boolean };
  /** Chưa hiện lại trước lúc này. */
  away: number;
}

const orbs = new WeakMap<HeroBody, Orb>();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sideOf = (b: HeroBody): 1 | -1 => (b.scaleX < 0 ? -1 : 1);
/** Chỗ nghỉ sau vai, và miệng lúc ngửa mặt nuốt. */
const perch = (b: HeroBody, h: number, now: number): Spot => ({ x: b.x - sideOf(b) * h * 0.4, y: b.y - h * (1.02 + 0.022 * Math.sin(now / 340)) });
const mouth = (b: HeroBody, h: number): Spot => ({ x: b.x + sideOf(b) * h * 0.05, y: b.y - h * 0.8 });

/** Chỗ mặt trời đang lơ lửng. Chưa có hình thì lấy chỗ nó sẽ đứng. */
export function sunAt(c: { x: number; y: number; h: number; facing: 1 | -1; body?: HeroBody }): Spot {
  const o = c.body && orbs.get(c.body);
  return o && o.size > 0.3 ? { x: o.x, y: o.y } : { x: c.x - c.facing * c.h * 0.4, y: c.y - c.h };
}

/** Xung Nhật: chủ lướt đi, mặt trời đứng lại tối đa `ms`. */
export function leaveSun(body: HeroBody | undefined, ms: number): void {
  const o = body && orbs.get(body);
  if (o) o.stay = { x: o.x, y: o.y, until: o.now + ms };
}

/** Gọi mặt trời bay về trong `ms`. `eaten`: bay vào miệng chủ. */
export function callSun(body: HeroBody | undefined, ms: number, eaten = false): void {
  const o = body && orbs.get(body);
  if (!o) return;
  o.stay = undefined;
  o.trip = { from: { x: o.x, y: o.y }, at: o.now, ms, eaten };
}

/** Nhật thực sang nấc mới: mặt trời nảy lên. */
export function popSun(body: HeroBody | undefined): void {
  const o = body && orbs.get(body);
  if (o) o.pop = 1;
}

/** Mặt trời vừa vỡ nát: chừng `ms` nữa mới mọc lại. */
export function breakSun(body: HeroBody | undefined, ms: number): void {
  const o = body && orbs.get(body);
  if (o) o.away = o.now + ms;
}

function move(fx: FightFx, o: Orb, body: HeroBody, now: number): void {
  const dt = Math.max(0, Math.min(60, now - o.now));
  o.now = now;
  const near = (from: number, to: number, ms: number) => from + (to - from) * (1 - Math.exp(-dt / ms));
  const on = live(body) && Math.abs(now - o.seen) < 160;
  const { h } = o;
  if (o.trip && now >= o.trip.at + o.trip.ms) {
    if (o.trip.eaten) {
      o.away = now + 900;
      o.size = 0;
    } else o.pop = 1;
    o.trip = undefined;
  }
  if (o.stay && now > o.stay.until) o.stay = undefined;
  const { trip, stay } = o;
  const home = perch(body, h, now);
  let swell = 1;
  if (trip) {
    const k = clamp01((now - trip.at) / trip.ms), arch = Math.sin(Math.PI * k), to = trip.eaten ? mouth(body, h) : home, go = trip.eaten ? k ** 1.7 : k;
    // Bị nuốt thì vọt lên trước mặt rồi chui vào miệng; đuổi theo thì sà xuống ngang thân để đốt kẻ trên đường.
    o.x = lerp(trip.from.x, to.x, go) + (trip.eaten ? sideOf(body) * h * 0.5 * arch : 0);
    o.y = lerp(trip.from.y, to.y, go) + h * (trip.eaten ? -0.32 : 0.55) * arch;
    swell = trip.eaten ? (1 + 1.5 * Math.sin(Math.PI * Math.min(1, k * 1.15))) * (1 - 0.86 * easeIn(k)) : 1 + 1.7 * arch;
  } else if (stay) {
    o.x = near(o.x, stay.x, 60);
    o.y = near(o.y, stay.y, 60);
    swell = 1.25;
  } else if (Math.hypot(home.x - o.x, home.y - o.y) > h * 5) {
    o.x = home.x;
    o.y = home.y;
  } else {
    o.x = near(o.x, home.x, 105);
    o.y = near(o.y, home.y, 105);
  }
  o.size = near(o.size, on && !o.giant && now >= o.away ? 1 : 0, o.giant ? 50 : 170);
  o.pop = near(o.pop, 0, 130);
  o.shown = near(o.shown, o.eaten, 120);
  o.fire = near(o.fire, on && (o.giant || o.eaten >= SUN.stages[1]) ? 1 : 0, 150);

  const seen = on && o.size > 0.04;
  const ringed = clamp01((o.shown - SUN.stages[1]) / 12), beat = ringed * (0.5 + 0.5 * Math.sin(now / 85));
  const r = h * (0.155 + 0.03 * ringed + 0.01 * beat) * o.size * swell * (1 + 0.55 * o.pop);
  const depth = trip ? (trip.eaten ? body.depth + 0.4 : fx.depthTop - 8) : body.depth - 0.4;
  o.sun.setVisible(seen);
  o.glow.setVisible(seen);
  if (seen) {
    const i = Math.round(clamp01(o.shown / SUN.stages[1]) * (PHASES - 1));
    o.sun.setFrame(phaseFrame(fx.scene, i)).setPosition(o.x, o.y).setDepth(depth).setScale(r / PHASE_R).setAlpha(body.alpha);
    o.glow.setPosition(o.x, o.y).setDepth(depth - 0.02).setScale((r * (4 + beat)) / 128).setTint(ringed > 0.5 ? HUE.blood : HUE.fire).setAlpha((0.5 + 0.25 * beat + 0.4 * o.pop) * body.alpha);
  }
  if (!o.ring) return;
  o.ring.setVisible(o.fire > 0.03);
  if (o.fire <= 0.03) return;
  // Lửa vẽ tay không đối xứng nên lật qua lật lại là thấy lửa nhảy.
  const k = ((SUN.halo.radius * (o.giant ? SUN.form.size ** 0.5 : 1)) / FIRE_R.halo) * (0.7 + 0.3 * o.fire), lick = Math.floor(now / 95) % 4;
  o.ring.setPosition(body.x, o.ground).setScale((lick % 2 ? -1 : 1) * k * (lick > 1 ? 1.03 : 1), k * (fx.meadow ? 1.12 : 0.86)).setAlpha(o.fire * ((fx.meadow ? 0.74 : 0.5) + 0.12 * Math.sin(now / 130)) * body.alpha);
}

/** Gọi mỗi khung hình khi La Hầu còn đứng trên sân. */
export function followSun(fx: FightFx, { body, groundY, h, t, giant = false, eaten = 0 }: FrameFx): void {
  let o = orbs.get(body);
  if (!o?.sun.active) {
    const { scene } = fx;
    if (!scene.textures.exists(SUN_KEY)) return;
    const at = perch(body, h, t), flame = fireFrame(scene, 'halo');
    const made: Orb = {
      sun: scene.add.image(at.x, at.y, texPhases(scene), phaseFrame(scene, 0)),
      glow: scene.add.image(at.x, at.y, 'fx-glow').setBlendMode('ADD'),
      ring: flame && scene.add.image(body.x, groundY, FIRE_KEY, flame.frame).setOrigin(flame.ox, flame.oy).setDepth(fx.depthGround + 1.7).setTint(fx.meadow ? ON_GRASS : 0xffffff).setVisible(false),
      ...at, h, ground: groundY, seen: t, now: t, eaten, giant, shown: eaten, size: 0, pop: 0, fire: 0, away: 0,
    };
    o = made;
    orbs.set(body, made);
    fx.add(made.ring ? [made.sun, made.glow, made.ring] : [made.sun, made.glow], 3_600_000, (_u, now) => move(fx, made, body, now));
  }
  o.h = h;
  o.ground = groundY;
  o.seen = t;
  o.eaten = eaten;
  o.giant = giant;
}
