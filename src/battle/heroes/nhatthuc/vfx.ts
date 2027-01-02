/**
 * Hiệu ứng của La Hầu khi là tướng, phần hình người cầm lưỡi hái. Mặt trời bay theo vai ở `sun.ts`, bộ nắm đấm của dạng Toàn Thực ở `formVfx.ts`,
 * nét lửa vẽ tay dùng chung với boss Săn boss ở `fire.ts`. Chỉ phần vẽ: nhịp chạm đòn lấy từ `SUN` như mô phỏng.
 */
import { SUN } from '../../../config/nhatthuc';
import type { FightFx } from '../../FightFx';
import { feetOf, firstHit, flat, live, onFloor, rim, sizeOf as baseSize, slotOf, type Spot } from '../../vfx/cast';
import { afterimages, at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, implode, qty, rand, sparks, sprite } from '../../vfx/kit';
import { texSlash } from '../../vfx/textures';
import type { CastFx, CueFx, FrameFx, HeroVfx, HitFx } from '../heroVfx';
import { FIRE_KEY, FIRE_R, fireFrame, HOT, HUE, SUN_R, texSwirl } from './art';
import { blast, blaze, comet, corona, crater, cut, disc, geyser, paint, scar, scorch, shards, spike, wave } from './fire';
import * as form from './formVfx';
import { breakSun, callSun, followSun, leaveSun, popSun, sunAt } from './sun';

/** La Hầu vẽ to hơn tướng thường một bậc để thấy rõ nét tranh lửa vẽ tay. */
const BIG = 1.18;
const sizeOf = (c: { h: number; arena: boolean }) => baseSize(c) * BIG;
/** Quầng cộng sáng vừa phải: quầng dày làm nhoè mép lửa. */
const CRISP = 0.32;

/** Đấu trường nhìn nghiêng dẹt hơn sân làng. */
const flatOf = (c: { arena: boolean }) => (c.arena ? 0.42 : 0.5625);
/** Lớp đất của sân: vết cháy nằm trên nền, dưới chân người. */
const soil = (fx: FightFx, k = 0.3) => fx.depthGround + k;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Đòn thường: một nhát lưỡi hái cong trước mặt, để lại vết cháy mờ. `wait`: còn bao lâu nữa thì lưỡi chạm. */
function reap(fx: FightFx, p: Spot, f: 1 | -1, h: number, arena: boolean, wait = 0): void {
  const from = Math.max(0, wait - 120);
  cut(fx, p.x + f * h * 0.24, p.y - h * 0.1, h * 0.8, f > 0 ? -0.35 : Math.PI + 0.35, f > 0 ? 1 : -1, { delay: from, flat: arena ? 0.8 : 0.7, life: 340, sweep: 1.5, glow: CRISP, depth: fx.depthTop + 2 });
  scar(fx, p.x + f * h * 0.42, p.y, h * 0.34, f > 0 ? 0.2 : Math.PI - 0.2, 900, wait, soil(fx));
}

/** Lưỡi lửa bay khỏi lưỡi hái từ nhật thực một phần trở lên: vành trăng cháy xuyên cả hàng, đất phía dưới cháy sém. */
function crescent(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), { x, y, toX, toY, ms } = c, turn = Math.atan2(toY - y, toX - x), life = ms + 120, up = h * 0.34;
  for (const late of fx.reduced || fx.load > 260 ? [0] : [0, 40, 80]) {
    paint(fx, 'crescent', x, y - up, (im, u) => {
      const t = u * life - late, k = clamp01(t / ms);
      im.setPosition(lerp(x, toX, k), lerp(y, toY, k) - up).setRotation(turn);
      im.setScale((h * 0.52) / FIRE_R.crescent, ((h * 0.66) / FIRE_R.crescent) * (0.6 + 0.4 * easeOut(k))).setAlpha(clamp01(t / 30) * clamp01((life - t) / 120) * (late ? 0.34 - late / 400 : 1));
    }, { life, glow: late ? 0 : CRISP, depth: fx.depthTop - 3 - late / 100 });
  }
  scar(fx, (x + toX) / 2, (y + toY) / 2, Math.hypot(toX - x, toY - y) * 0.42, turn, 800, ms * 0.5, soil(fx));
}

/** Xung Nhật: người lướt đi như sao chổi lửa và chém một vầng ở chỗ dừng, mặt trời đứng lại phía sau. */
function rush(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[0], f = c.facing;
  const from = feetOf(c), to = onFloor(c.arena, { x: c.toX, y: c.toY });
  const lift = h * 0.42;
  leaveSun(c.body, SUN.trail.at + 400);
  afterimages(fx, c.body, to.x, to.y, 5, HUE.fire, 420, { stagger: 48, delay: 80 });
  comet(fx, { x: from.x, y: from.y - lift }, { x: to.x + f * h * 0.15, y: to.y - lift }, h * 0.95, Math.max(120, s.at - 120), { delay: 80 });
  const span = Math.hypot(to.x - from.x, to.y - from.y);
  if (span > h * 0.3) scar(fx, (from.x + to.x) / 2, (from.y + to.y) / 2, span * 0.55, Math.atan2(to.y - from.y, to.x - from.x), 1500, s.at, soil(fx));
  // Nhát chém ngang ở chỗ dừng, rộng bằng vùng đòn.
  cut(fx, to.x + f * h * 0.1, to.y - h * 0.18, s.radius * 0.95 * BIG, f > 0 ? 0 : Math.PI, f > 0 ? 1 : -1, { delay: s.at - 60, flat: flatOf(c) + 0.15, life: 360, sweep: 1.6, glow: CRISP + 0.1 });
  blast(fx, to.x + f * h * 0.2, to.y - h * 0.32, h * 1.25, { delay: s.at, life: 560 });
  blaze(fx, to.x, to.y, s.radius, { delay: s.at, thin: true, life: 480, depth: soil(fx, 1.6) });
  spike(fx, to.x + f * h * 0.2, to.y - h * 0.45, h * 1.15, { delay: s.at + 30 });
  scorch(fx, to.x, to.y, s.radius * 0.7, 1800, s.at, soil(fx));
  if (c.aimed) at(fx, SUN.trail.at, () => homeward(fx, { ...c, x: from.x, y: from.y, toX: to.x, toY: to.y }, SUN.trail.ms));
}

/** Xung Nhật, nửa sau: mặt trời lao về sau lưng chủ, cột lửa mọc dọc đường nó đi qua. */
function homeward(fx: FightFx, c: { x: number; y: number; toX: number; toY: number; h: number; arena: boolean; facing: 1 | -1; body?: CastFx['body'] }, ms: number): void {
  const h = sizeOf(c), a = sunAt(c), to = feetOf({ x: c.toX, y: c.toY, body: c.body }), up = h * 0.4;
  callSun(c.body, ms);
  comet(fx, { x: a.x, y: c.y - up }, { x: to.x, y: to.y - up }, h * 1.2, ms, { glow: CRISP });
  const span = Math.hypot(to.x - c.x, to.y - c.y), n = Math.min(qty(fx, 6), Math.round(span / (h * 0.5)));
  for (let i = 1; i <= n; i++) {
    const k = i / (n + 1);
    geyser(fx, lerp(c.x, to.x, k), lerp(c.y, to.y, k) + rand(-6, 6), h * rand(0.6, 0.85), { delay: ms * k, glow: CRISP });
  }
  if (span > h * 0.5) scar(fx, (c.x + to.x) / 2, (c.y + to.y) / 2, span * 0.5, Math.atan2(to.y - c.y, to.x - c.x), 1500, ms * 0.6, soil(fx));
  at(fx, ms, () => {
    wave(fx, to.x, to.y, h * 0.8, HUE.fire, 380, { squash: flatOf(c) });
    spike(fx, to.x, to.y - up, h * 0.9);
  });
}

/** Nhật Luân: hai lưỡi lửa đối nhau quay tít quanh người và đi theo người, mỗi nhịp chém là nửa vòng, nhịp cuối bung vành lửa. */
function wheel(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[1], f = c.facing, low = flatOf(c), r = s.radius * BIG * 0.9, { scene } = fx;
  const from = s.at - 150, life = (s.hits - 1) * s.gap + 340, flame = fireFrame(scene, 'crescent');
  if (flame) for (const half of [0, Math.PI]) {
    const dark = scene.add.image(0, 0, texSlash(scene)).setTint(HUE.dark);
    const fire = scene.add.image(0, 0, FIRE_KEY, flame.frame).setOrigin(flame.ox, flame.oy);
    const lit = scene.add.image(0, 0, FIRE_KEY, flame.frame).setOrigin(flame.ox, flame.oy).setBlendMode('ADD');
    const plane = scene.add.container(c.x, c.y, [dark, fire, lit]);
    fx.add([plane], life, (u) => {
      const t = u * life, p = feetOf(c), turn = f * ((t + from - s.at) / s.gap) * Math.PI + half, grow = easeOut(clamp01(t / 200)) * (1 + 0.14 * easeIn(u)), fade = clamp01(t / 60) * clamp01((life - t) / 170);
      // Nửa vòng ở phía sau nằm sau lưng người, nửa phía trước đè lên mọi người.
      const front = Math.sin(turn) > 0, k = (r / FIRE_R.crescent) * grow;
      plane.setPosition(p.x, p.y - h * 0.24).setScale(1, low).setDepth(front ? fx.depthTop - 5 : (live(c.body) ? c.body.depth : p.y) - 0.45);
      dark.setRotation(turn).setScale((r / 234) * grow * 0.96, f * (r / 234) * grow).setAlpha(0.8 * fade);
      fire.setRotation(turn).setScale(k, f * k).setAlpha(fade);
      lit.setRotation(turn).setScale(k, f * k).setAlpha(fade * (fx.reduced ? 0 : CRISP));
    }, from);
  }
  for (let i = 0; i < s.hits; i++) {
    const last = i === s.hits - 1, angle = i * 2.4 + 0.5;
    at(fx, s.at + i * s.gap, () => {
      const p = feetOf(c), q = rim(p.x, p.y, s.radius * 0.72, angle, low);
      spike(fx, q.x, q.y - h * 0.28, h * (last ? 1 : 0.6));
      if (!fx.reduced) sparks(fx, q.x, q.y - h * 0.25, qty(fx, 5), h * 2.8, HOT, { angle: angle + f * 1.4, spread: 0.7, life: 340 });
      if (i % 2 === 0) scorch(fx, p.x, p.y, s.radius * 0.6, 1300, 0, soil(fx));
      if (!last) return;
      blaze(fx, p.x, p.y, s.radius * 1.1, { life: 560, depth: soil(fx, 1.6) });
      wave(fx, p.x, p.y, s.radius * 1.2, HUE.gold, 460, { squash: low });
      for (let j = 0, n = qty(fx, 6); j < n; j++) {
        const g = rim(p.x, p.y, s.radius * 0.95, (j / n) * Math.PI * 2 + 0.3, low);
        geyser(fx, g.x, g.y, h * 0.85, { delay: j * 18, glow: CRISP });
      }
    });
  }
}

/** Hắc Nhật: mặt trời đen lớn dần trên hai bàn tay, ném vào giữa đám địch nơi xoáy lửa đang hút họ lại, rồi nổ ba đợt. */
function blackSun(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[2], { pull } = SUN, low = flatOf(c), r = h * 0.4, throwAt = s.at - 230, last = s.at + (s.hits - 1) * s.gap;
  const p = onFloor(c.arena, { x: c.toX, y: c.toY });
  const hands = (): Spot => { const q = feetOf(c); return { x: q.x, y: q.y - c.h * 1.1 - r * 0.9 }; };
  const sky = hands(), rest = { x: p.x, y: p.y - r * 0.95 };
  dim(fx, HUE.dark, 0.42, last + 260);
  implode(fx, sky.x, sky.y, h * 1.3, throwAt, HOT, 20);

  // Xoáy lửa trên đất hút kẻ địch vào tâm.
  sprite(fx, 'fx-glow', p.x, p.y, HUE.dark, last - 240, (im, u) => im.setScale((s.radius * 2.3) / 128, (s.radius * 2.3 * low) / 128).setAlpha(0.72 * envelope(u, 0.2, 0.25)), { additive: false, delay: 240, depth: soil(fx, 0.5) });
  flat(fx, texSwirl(fx.scene), p.x, p.y, last - 300, 300, soil(fx, 1.2), (plate, face, u) => {
    const t = 300 + u * (last - 300), suck = clamp01((t - pull.from) / pull.ms);
    plate.setScale(1, low);
    face.setTint(HUE.fire).setBlendMode(fx.reduced ? 0 : 1).setRotation(-u * 9).setScale((s.radius / 312) * (1.15 - 0.25 * suck)).setAlpha(0.85 * envelope(u, 0.2, 0.2));
  });
  implode(fx, p.x, p.y - h * 0.15, s.radius, pull.ms + 60, HOT, 22, { delay: pull.from - 30 });

  // Mặt trời đen: tụ trên tay, bay vòng tới tâm xoáy, nằm đó phồng lên sau mỗi đợt nổ.
  const live0 = last + 300;
  let gone: Spot = sky;
  disc(fx, 'black', sky.x, sky.y, (im, u) => {
    const t = u * live0, k = clamp01((t - throwAt) / (s.at - throwAt));
    if (!k) gone = hands();
    const beat = t < s.at ? 0 : 1 - ((t - s.at) % s.gap) / s.gap, n = t < s.at ? 0 : Math.min(s.hits, 1 + Math.floor((t - s.at) / s.gap)), burst = clamp01((t - last) / 300);
    im.setPosition(lerp(gone.x, rest.x, k), lerp(gone.y, rest.y, k * k) - Math.sin(Math.PI * k) * h * 0.5).setRotation(t / 700);
    im.setScale((r / SUN_R) * easeOut(clamp01((t - 90) / (throwAt - 120))) * (1 + 0.14 * n + 0.22 * beat ** 3) * (1 - easeIn(burst))).setAlpha(1);
  }, { life: live0, depth: fx.depthTop - 1 });

  for (let i = 0; i < s.hits; i++) {
    const delay = s.at + i * s.gap, wide = s.radius * (0.55 + (0.45 * (i + 1)) / s.hits), end = i === s.hits - 1;
    blaze(fx, p.x, p.y, wide, { delay, life: 560, from: 0.3, depth: soil(fx, 1.6) });
    wave(fx, p.x, p.y, wide, i % 2 ? HUE.gold : HUE.fire, 480, { delay, squash: low });
    blast(fx, rest.x, rest.y, h * (1.5 + 0.5 * i), { delay, life: 600, depth: fx.depthTop - 2 });
    for (let j = 0, n = qty(fx, end ? 9 : 5); j < n; j++) {
      const q = rim(p.x, p.y, wide * 0.85, (j / n) * Math.PI * 2 + i * 0.5 + rand(-0.2, 0.2), low);
      geyser(fx, q.x, q.y, h * (end ? 1.5 : 1.05), { delay: delay + j * 20, glow: CRISP });
    }
    if (!end) continue;
    spike(fx, rest.x, rest.y, h * 2, { delay: delay + 20 });
    crater(fx, p.x, p.y, s.radius * 0.62, 2600, delay, soil(fx, 0.34));
    crack(fx, p.x, p.y, s.radius, HUE.fire, 900, { delay });
    flash(fx, HUE.gold, 130, delay);
  }
}

/** Nuốt chửng mặt trời: nó vọt lên trước mặt rồi chui vào miệng, trời tối đi, ngực La Hầu rực lên và lửa bung ra khắp quanh. */
function swallow(fx: FightFx, c: { x: number; y: number; facing: 1 | -1; h: number; arena: boolean; body?: CastFx['body'] }, radius: number, ms: number): void {
  const h = sizeOf(c), low = flatOf(c), chest = (): Spot => { const p = feetOf(c); return { x: p.x + c.facing * c.h * 0.03, y: p.y - c.h * 0.7 }; };
  dim(fx, HUE.dark, 0.6, ms + 420);
  callSun(c.body, ms - 190, true);
  const q = chest();
  implode(fx, q.x, q.y, h * 1.5, ms - 40, HOT, 24);
  // Lửa nuốt vào sáng dần trong lồng ngực.
  sprite(fx, 'fx-glow', q.x, q.y, HUE.gold, 420, (im, u) => { const p = chest(); im.setPosition(p.x, p.y).setScale(((c.h * 0.9) / 128) * (0.3 + 0.9 * easeIn(u))).setAlpha(0.95 * clamp01(u * 3)); }, { delay: ms - 210, depth: fx.depthTop });
  at(fx, ms, () => {
    const p = chest(), { x } = feetOf(c), y = c.y;
    flash(fx, HUE.gold, 170);
    corona(fx, p.x, p.y, h * 0.42, { life: 760, spin: 1, moon: true, depth: (live(c.body) ? c.body.depth : y) - 0.5 });
    blast(fx, p.x, p.y, h * 2.3, { life: 620, alpha: 0.9 });
    spike(fx, p.x, p.y, h * 1.9);
    blaze(fx, x, y, radius, { life: 620, from: 0.2, depth: soil(fx, 1.6) });
    blaze(fx, x, y, radius * 0.72, { life: 520, from: 0.2, delay: 90, thin: true, depth: soil(fx, 1.5) });
    wave(fx, x, y, radius * 1.15, HUE.gold, 540, { squash: low });
    scorch(fx, x, y, radius * 0.8, 2200, 0, soil(fx));
    for (let i = 0, n = qty(fx, 10); i < n; i++) {
      const g = rim(x, y, radius * 0.82, (i / n) * Math.PI * 2, low);
      geyser(fx, g.x, g.y, h * 1.15, { delay: 40 + i * 14, glow: CRISP });
    }
    sparks(fx, p.x, p.y, 16, h * 4.5, HOT, { life: 620, size: h / 150 });
  });
}

/** Nhật Giáp nổ: vỏ khiên vỡ thành mảnh kính cháy, lửa quét ra quanh người. */
function shell(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), { x, y, n } = c;
  shards(fx, x, y - c.h * 0.5, 16, n * 2.2, c.h * 0.7);
  blaze(fx, x, y, n, { life: 560, depth: soil(fx, 1.6) });
  wave(fx, x, y, n * 1.1, HUE.gold, 460, { squash: flatOf(c) });
  blast(fx, x, y - c.h * 0.5, h * 1.9, { life: 520, alpha: 0.85 });
}

/** Nhật thực sang nấc mới: mặt trời sau vai nảy lên trong một vành lửa. */
function stage(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), q = sunAt(c);
  popSun(c.body);
  corona(fx, q.x, q.y, h * 0.16, { life: 620, spin: 1.2 });
  spike(fx, q.x, q.y, h * 0.8, { life: 260 });
  if (c.n === 2) blaze(fx, c.x, c.y, SUN.halo.radius * 1.2, { life: 620, thin: true, depth: soil(fx, 1.6) });
}

/** Tàn lửa bay lên quanh thân, và mặt trời đi theo. */
function frame(fx: FightFx, f: FrameFx): void {
  followSun(fx, f);
  if (fx.reduced || fx.load > 220 || !live(f.body)) return;
  if (Math.random() > f.dt / (f.giant ? 120 : 260)) return;
  const x = f.body.x + rand(-0.32, 0.32) * f.h, y = f.groundY - rand(0.1, 0.8) * f.h;
  sparks(fx, x, y, 1, f.h * 0.5, HOT, { angle: -Math.PI / 2, spread: 0.6, gravity: -f.h * 0.4, life: rand(520, 820), size: f.h / 230, depth: f.body.depth + (Math.random() < 0.5 ? 0.2 : -0.2) });
}

// ------------------------------------------------------------------ trúng đòn

/** Chiêu Phó tướng vừa tung (4 tới 6: ba chiêu của dạng Toàn Thực, 7: nuốt chửng): sự kiện trúng đòn của Phó tướng không báo chiêu nào. */
const casts = new WeakMap<FightFx, number>();
/** Mỗi nhát đánh thường chỉ vẽ lưỡi chém hay nắm đấm một lần: tướng mình một khoá, Phó tướng một khoá. */
const LEAD = {}, SUB = {};

function hit(fx: FightFx, e: HitFx): boolean {
  const kind = e.kind.replace(/^nhatthuc/, '').toLowerCase(), busy = fx.load > 320;
  const m = /^(giantskill|saint|skill)([123])$/.exec(kind), slot = kind === 'strike' ? casts.get(fx) ?? 0 : m ? Number(m[2]) + (m[1] === 'skill' ? 0 : 3) : 0;
  // Dạng Toàn Thực cao gấp đôi: tia trúng đòn không to theo.
  const h = baseSize(e) * (kind.startsWith('giant') || (slot > 3 && slot < 7) ? 0.6 : 1);
  if (kind === 'erupt') return true;
  if (kind === 'halo') {
    if (!busy) sparks(fx, e.x, e.groundY - 14, 2, h * 1.6, HOT, { angle: -Math.PI / 2, spread: 0.8, life: 300, size: h / 190 });
    return true;
  }
  if (!e.arena && e.from) {
    if (kind === 'basic' && firstHit(fx.soft ? SUB : LEAD, fx)) reap(fx, e.from, e.facing, sizeOf(e), false);
    // Phó tướng không báo từng nắm đấm, nên một lần trúng vẽ đủ hai tay.
    if (kind === 'giantbasic' && fx.soft && firstHit(SUB, fx)) form.oneTwo(fx, e, e.from);
  }
  // Chiêu nhiều nhịp thì mỗi nhịp chỉ một tia nhỏ.
  if (slot === 2 || slot === 5) {
    if (!busy) spike(fx, e.x, e.y, h * 0.55, { glow: 0, life: 200 });
    return true;
  }
  // Đòn thường tóe lửa nhỏ thôi, để còn thấy nhát lưỡi hái và nắm đấm.
  const light = kind === 'basic' || kind === 'giantbasic';
  spike(fx, e.x, e.y, h * (e.crit ? 1.25 : 0.9) * (light ? 0.62 : 1), { glow: light ? 0.2 : CRISP + 0.1, life: light ? 220 : 300 });
  if (!busy && ((e.crit && !light) || e.killed || slot === 3 || slot > 3 || /shell|swallow/.test(kind))) blast(fx, e.x, e.y, h * 1.1, { life: 420, glow: CRISP });
  sparks(fx, e.x, e.y, qty(fx, e.crit ? 7 : 5), h * 3.5, HOT, { life: 310 });
  return true;
}

function cast(fx: FightFx, c: CastFx): boolean {
  const giant = /(?:GiantSkill|^saint)([123])$/.exec(c.action), slot = giant ? 0 : slotOf(c.action), gulp = /swallow$/i.test(c.action);
  if (fx.soft) casts.set(fx, giant ? Number(giant[1]) + 3 : gulp ? 7 : slot);
  if (giant) [form.clash, form.nine, form.shatter][Number(giant[1]) - 1](fx, c);
  else if (slot === 1) rush(fx, c);
  else if (slot === 2) wheel(fx, c);
  else if (slot === 3) blackSun(fx, c);
  else if (gulp) {
    // Tướng chính và tướng địch báo nhịp nuốt riêng (`cue`).
    if (c.aimed) swallow(fx, c, SUN.swallow.radius, SUN.swallow.at);
  } else if (c.action === 'nhatthucBasic') reap(fx, feetOf(c), c.facing, sizeOf(c), c.arena, SUN.basic.hitAt);
  return true;
}

function cue(fx: FightFx, c: CueFx): void {
  switch (c.cue) {
    case 'eclipse': return stage(fx, c);
    case 'crescent': return crescent(fx, c);
    case 'trail': return homeward(fx, c, c.ms);
    case 'swallow': return swallow(fx, c, c.n, c.ms);
    case 'shell': return shell(fx, c);
    case 'fist': return form.throwFist(fx, c, c.n ? 1 : 0, c.ms);
    case 'erupt': return form.erupt(fx, c.x, c.y, c.n, c.arena);
    case 'nectar': return form.nectar(fx, c);
    case 'giant':
      if (c.n) return form.become(fx, c);
      breakSun(c.body, 900);
      return form.revert(fx, c);
  }
}

export const vfx: HeroVfx = { cast, hit, frame, cue, resizes: true };
