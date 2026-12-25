/**
 * Hiệu ứng của Ngộ Không: gậy Như Ý dài ra, mây tường vân cuộn có viền, lông khỉ vàng bay, lốc gậy quanh thân.
 * Thân hình khối vẽ đặc có viền sẫm; cộng sáng chỉ là điểm nhấn.
 */
import Phaser from 'phaser';
import { ARENA } from '../../arena/types';
import { stepStart, WUKONG_ANIMS, WUKONG_TUNING } from '../../../config/wukong';
import { cloudPlan } from '../../../heroes/wukongArt';
import type { FightFx } from '../../FightFx';
import { at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, groundWave, motes, qty, rand, sparks, sprite } from '../../vfx/kit';
import type { CastFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { texCloud, texCurl, texGiantStaff, texHair, texLeaf, texDust, texPortal, texRock, texShaft, texStaff, texStar } from './art';

const GOLD = 0xffc53a;
const RED = 0xd8301c;
const INK = 0x4a120a;
const CREAM = 0xfff3cf;
const TAU = Math.PI * 2;
const WHITE = 0xffffff;

type P = { x: number; y: number };
const overshoot = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
const nonZero = (h: number) => Math.max(50, h);

// ------------------------------------------------------------------ hình khối riêng

/** Dải thon hai đầu dọc theo các điểm `pts` (đuôi tới đầu), rộng nhất gần đầu. */
function band(g: Phaser.GameObjects.Graphics, pts: readonly P[], width: number, color: number, alpha: number): void {
  const n = pts.length - 1;
  if (n < 1) return;
  g.fillStyle(color, alpha);
  let lx = pts[0].x, ly = pts[0].y, rx = lx, ry = ly;
  for (let i = 1; i <= n; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[Math.min(n, i + 1)], t = i / n;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = width * 0.5 * t ** 0.8 * Math.min(1, (1 - t) * 9);
    const x1 = p.x - (dy / d) * w, y1 = p.y + (dx / d) * w, x2 = p.x + (dy / d) * w, y2 = p.y - (dx / d) * w;
    g.fillTriangle(lx, ly, rx, ry, x1, y1).fillTriangle(rx, ry, x2, y2, x1, y1);
    lx = x1; ly = y1; rx = x2; ry = y2;
  }
}

/** Vệt gậy sơn son thếp vàng: viền mực, thân đỏ, chỉ vàng, lõi kem ngắn ở đầu. */
function staffTrail(g: Phaser.GameObjects.Graphics, pts: readonly P[], w: number, alpha: number): void {
  band(g, pts, w * 1.3, INK, 0.75 * alpha);
  band(g, pts, w, RED, 0.95 * alpha);
  band(g, pts, w * 0.56, GOLD, alpha);
  band(g, pts.slice(Math.floor(pts.length * 0.55)), w * 0.24, CREAM, alpha);
}

/** Vết gậy quét một cung quanh `x,y` từ góc `a0` tới `a1` (radian, quay mặt phải), dày gọn ở đầu gậy. */
function swing(fx: FightFx, x: number, y: number, facing: 1 | -1, r: number, a0: number, a1: number, w: number, ms: number, o: { delay?: number; depth?: number; squash?: number } = {}): void {
  const g = fx.scene.add.graphics().setDepth(o.depth ?? fx.depthTop);
  fx.add([g], ms, (u) => {
    const head = easeOut(clamp01(u / 0.45)), tail = easeIn(clamp01((u - 0.25) / 0.75));
    g.clear();
    if (head - tail < 0.02) return;
    const pts = Array.from({ length: 19 }, (_, i) => {
      const a = a0 + (a1 - a0) * (tail + ((head - tail) * i) / 18);
      return { x: x + facing * Math.cos(a) * r, y: y + Math.sin(a) * r * (o.squash ?? 1) };
    });
    staffTrail(g, pts, w, 1);
  }, o.delay ?? 0);
}

/** Mây bung ra từ một điểm: nảy to, trôi rồi teo lại (không mờ dần thành khói). */
function cloudPuff(fx: FightFx, x: number, y: number, w: number, life: number, o: { kind?: number; dx?: number; dy?: number; delay?: number; depth?: number; flip?: boolean; alpha?: number } = {}): void {
  const kind = o.kind ?? 2, s = w / (kind === 3 ? 256 : 512), sx = o.flip ? -1 : 1;
  sprite(fx, kind === 3 ? texCurl(fx.scene) : texCloud(fx.scene, kind), x, y, WHITE, life, (im, u) => {
    const e = easeOut(u), k = s * (u < 0.28 ? 0.25 + 0.75 * overshoot(u / 0.28) : 1 - 0.55 * easeIn((u - 0.28) / 0.72));
    im.setPosition(x + (o.dx ?? 0) * e, y + (o.dy ?? 0) * e).setScale(sx * k, k).setAlpha((o.alpha ?? 1) * clamp01((1 - u) * 4));
  }, { additive: false, delay: o.delay, depth: o.depth ?? y + 6 });
}

/** Vòng tường vân bung sát đất: các cuộn mây lăn ra ngoài theo hình bầu dục, đuôi mây chỉ về tâm. */
function cloudRing(fx: FightFx, x: number, y: number, radius: number, n: number, size: number, life: number, delay = 0): void {
  const count = fx.reduced ? 5 : Math.max(7, qty(fx, n));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + 0.2, c = Math.cos(a), s = Math.sin(a), k = (size / 256) * (1 + 0.28 * s) * rand(0.85, 1.12), r = radius * rand(0.92, 1.06);
    sprite(fx, texCurl(fx.scene), x, y, WHITE, life * rand(0.88, 1.08), (im, u) => {
      const e = easeOut(u), q = r * (0.12 + 0.88 * e), py = y + s * q * 0.42;
      const grow = k * (u < 0.3 ? 0.35 + 0.65 * easeOut(u / 0.3) : 1 - 0.7 * easeIn((u - 0.3) / 0.7));
      im.setPosition(x + c * q, py - size * 0.22 - size * 0.16 * Math.sin(u * Math.PI)).setScale((c < 0 ? -1 : 1) * grow, grow).setAlpha(clamp01((1 - u) * 4)).setDepth(py + 2);
    }, { additive: false, delay });
  }
}

/** Cây gậy vẽ đặc, neo ở chân gậy. */
function staffImage(fx: FightFx, depth: number, key = texStaff(fx.scene)): Phaser.GameObjects.Image {
  return fx.img(key, 0, 0, WHITE, false, depth).setOrigin(0.5, 0.994);
}

/** Chớp đầu gậy: sao nhọn đặc, xoay nhẹ rồi tắt gọn. */
function star(fx: FightFx, x: number, y: number, size: number, life = 170, delay = 0, depth = fx.depthTop + 6): void {
  const rot = rand(0, 1), s = size / 384;
  sprite(fx, texStar(fx.scene), x, y, WHITE, life, (im, u) => im.setRotation(rot + u * 0.35).setScale(s * (0.45 + 0.75 * easeOut(u)) * (u > 0.6 ? 1 - easeIn((u - 0.6) / 0.4) * 0.9 : 1)), { additive: false, delay, depth });
}

/** Lông khỉ vàng tung ra, nhẹ và xoay lững lờ. */
function hairs(fx: FightFx, x: number, y: number, n: number, h: number, o: { angle?: number; spread?: number; speed?: number; delay?: number; life?: number } = {}): void {
  sparks(fx, x, y, n, h * (o.speed ?? 2), [WHITE], { tex: texHair(fx.scene), tumble: true, additive: false, size: h / 430, gravity: h * 1.1, life: o.life ?? 800, angle: o.angle, spread: o.spread, delay: o.delay });
}

/** Đá văng từ nhiều chỗ trên vòng đất nứt, rơi lại theo đạn đạo. */
function rocks(fx: FightFx, x: number, y: number, n: number, radius: number, h: number, speed: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rand(0, TAU);
    sparks(fx, x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.4, 1, speed, [WHITE], { tex: texRock(fx.scene, i), tumble: true, additive: false, angle: -Math.PI / 2 + Math.cos(a) * 0.7, spread: 0.35, gravity: h * 9, life: 760, size: h / 330, delay });
  }
}

/** Bụi nâu mềm lan sát đất. */
function dust(fx: FightFx, x: number, y: number, n: number, radius: number, size: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rand(0, TAU), c = Math.cos(a), s = Math.sin(a) * 0.4, k = (size / 256) * rand(0.7, 1.15), py = y + s * radius;
    sprite(fx, texDust(fx.scene), x, y, 0x7a5236, rand(650, 1050), (im, u) => {
      const e = easeOut(u);
      im.setPosition(x + c * radius * (0.35 + 0.65 * e), py - size * (0.12 + 0.16 * u)).setScale(k * (0.6 + 0.7 * e), k * (0.4 + 0.45 * e)).setAlpha(0.62 * envelope(u, 0.1, 0.75));
    }, { additive: false, delay, depth: y - 0.8 });
  }
}

/** Đất vỡ: khe sẫm có lửa vàng đỏ bên trong, mảnh đá văng và bụi nâu sát đất. */
function quake(fx: FightFx, x: number, y: number, radius: number, h: number, life: number, delay = 0): void {
  crack(fx, x, y, radius * 1.06, 0x3a0d06, life * 1.15, { delay, alpha: 0.2 });
  crack(fx, x, y, radius, 0xff7a24, life, { delay });
  rocks(fx, x, y, Math.round((radius / h) * 7), radius * 0.4, h, h * 4.4, delay);
  dust(fx, x, y, 7, radius * 0.75, h * 1.1, delay);
}

// ------------------------------------------------------------------ Thần Hầu: gậy thường

/** Gậy bổ từ trên vai xuống, rồi đầu gậy vươn dài thêm một nhịp đúng lúc chạm. */
function castStaff(fx: FightFx, c: CastFx, h: number): void {
  const hit = WUKONG_TUNING.basic.hitAt, f = c.facing, sy = c.y - h * 0.62;
  swing(fx, c.x + f * h * 0.08, sy, f, h * 0.92, -2.2, 0.06, h * 0.24, 250, { delay: hit - 95 });
  const s = staffImage(fx, fx.depthTop - 4);
  fx.add([s], 190, (u) => {
    const reach = h * (0.45 + 0.6 * (u < 0.25 ? easeOut(u / 0.25) : 1 - easeIn((u - 0.25) / 0.75)));
    s.setPosition(c.x + f * h * 0.42, sy).setRotation((f * Math.PI) / 2).setScale((h * 0.115) / 84, reach / 1024).setAlpha(u > 0.8 ? (1 - u) * 5 : 1);
  }, hit - 30);
}

// ------------------------------------------------------------------ Cân Đẩu Vân

interface Ride { body: HeroBody | undefined; landed: boolean }
const rides = new WeakMap<FightFx, Set<Ride>>();

/** Mây nâng dưới chân suốt đường bay, thả lại các cuộn mây nối đuôi nhau. */
function castCloud(fx: FightFx, c: CastFx, h: number): void {
  const { takeoff } = WUKONG_TUNING.candau, up = takeoff.reduce((s, [, ms]) => s + ms, 0);
  const plan = c.arena ? null : cloudPlan(Math.hypot(c.toX - c.x, c.toY - c.y));
  const life = plan ? up + plan.ride + 40 : up + WUKONG_TUNING.candau.maxRide + 60;
  const ride: Ride = { body: c.body, landed: false };
  const list = rides.get(fx) ?? new Set<Ride>();
  rides.set(fx, list.add(ride));
  cloudRing(fx, c.x, c.y, h * 0.85, 8, h * 0.42, 460);
  rocks(fx, c.x, c.y, 4, h * 0.3, h * 0.8, h * 2.6);
  const im = fx.img(texCloud(fx.scene, 1), c.x, c.y, WHITE, false);
  let lastX = c.x, lastY = c.y, gap = 0, n = 0;
  fx.add([im], life, (u) => {
    const b = ride.body?.visible ? ride.body : null;
    if (ride.landed || !b) { im.setVisible(false); return; }
    const t = u * life, x = b.x, y = b.y, k = (h * 1.5) / 512 * overshoot(clamp01(t / 200)), sway = Math.sin(t / 60) * 0.03;
    im.setPosition(x - c.facing * h * 0.12, y + h * 0.02).setScale(c.facing * k * (1 + sway), k * 0.8 * (1 - sway)).setDepth(b.depth + 0.4);
    gap += Math.hypot(x - lastX, y - lastY);
    lastX = x; lastY = y;
    const step = h * (fx.reduced ? 0.9 : 0.34);
    while (gap > step) {
      gap -= step;
      n++;
      const big = h * (0.62 + 0.2 * (n % 3)), py = y - h * (0.02 + 0.13 * Math.sin(n * 1.7));
      cloudPuff(fx, x - c.facing * h * 0.55, py, big, 520, { kind: 3, dx: -c.facing * h * 0.18, dy: -h * 0.1, flip: c.facing < 0, depth: b.depth - 0.5 });
      if (n % 3 === 0) hairs(fx, x - c.facing * h * 0.3, y - h * 0.4, 1, h, { angle: c.facing > 0 ? Math.PI : 0, spread: 0.4, speed: 1.2, life: 520 });
    }
  });
  at(fx, life + 60, () => { list.delete(ride); });
  if (plan) at(fx, up + plan.ride, () => landCloud(fx, c.toX, c.toY, h, c.facing));
}

/** Đáp xuống: mây dưới chân vỡ thành vòng tường vân, gậy bổ theo. Đấu trường gọi từ WukongPerformer đúng mốc đáp. */
export function landCloud(fx: FightFx, x: number, y: number, rawH: number, facing: 1 | -1): void {
  const h = nonZero(rawH);
  for (const r of rides.get(fx) ?? []) if (!r.body || Math.abs(r.body.x - x) < h * 1.5) r.landed = true;
  groundWave(fx, x, y, h * 1.5, 0x6a3216, 420, { additive: false, alpha: 0.6 });
  cloudRing(fx, x, y, h * 1.45, 12, h * 0.62, 640);
  dust(fx, x, y, 5, h * 1.1, h * 0.9);
  swing(fx, x + facing * h * 0.08, y - h * 0.6, facing, h * 1.05, -2.5, 0.5, h * 0.3, 300, { delay: WUKONG_TUNING.candau.landHitAt - 70 });
}

// ------------------------------------------------------------------ Thất Thập Nhị Biến

/** Lốc gậy ba tầng quấn quanh thân (nửa sau đi khuất sau lưng), lá và mây bị cuốn theo, rồi nện gậy nứt đất. */
function castSpin(fx: FightFx, c: CastFx, h: number): void {
  const from = stepStart(WUKONG_ANIMS.spin, 1), slam = WUKONG_TUNING.bienhoa.slamAt, life = slam - from + 40;
  const back = fx.scene.add.graphics(), front = fx.scene.add.graphics().setDepth(fx.depthTop - 20);
  const tiers = [[0.1, 0.95, 0.17, 0], [0.42, 1.5, 0.27, 2.1], [0.82, 1.12, 0.2, 4.2]] as const;
  const pos = () => (c.body?.visible ? { x: c.body.x, y: c.body.y } : { x: c.x, y: c.y });
  const spinAt = (u: number) => c.facing * (u * life * 0.0225 + 2.6 * u * u);
  dim(fx, 0x2a1008, 0.34, life + 260, from - 90);
  fx.add([back, front], life, (u) => {
    const { x, y } = pos(), open = easeOut(clamp01(u / 0.22)) * (u > 0.88 ? 1 - 0.55 * easeIn((u - 0.88) / 0.12) : 1), a = spinAt(u), fade = clamp01((1 - u) * 9);
    back.clear().setDepth((c.body?.depth ?? c.y) - 1.5);
    front.clear();
    for (const [up, rad, w, ph] of tiers) for (const tip of [0, Math.PI]) {
      const len = 2.35 * open, r = rad * h * open, cy = y - up * h, N = fx.reduced ? 10 : 18;
      let run: P[] = [], side = 0;
      const flush = () => { if (run.length > 1) staffTrail(side < 0 ? back : front, run, w * h, (side < 0 ? 0.75 : 0.95) * fade); };
      for (let i = 0; i <= N; i++) {
        const b = a + ph + tip - c.facing * len * (1 - i / N), s = Math.sin(b), p = { x: x + Math.cos(b) * r, y: cy + s * r * 0.27 + Math.sin(b + ph) * h * 0.05 };
        const now = s < 0 ? -1 : 1;
        if (side && now !== side) { run.push(p); flush(); run = []; }
        side = now;
        run.push(p);
      }
      flush();
    }
  }, from);
  // vật bị cuốn: lá, lông, cuộn mây đi vòng, đổi trước sau theo nửa vòng
  const n = qty(fx, 20);
  for (let i = 0; i < n; i++) {
    const kind = i % 5 === 0 ? 'curl' : i % 2 ? 'leaf' : 'hair', ph = (i / n) * TAU, r0 = h * rand(0.75, 1.65), up = rand(0, 1.25), sp = rand(0.7, 1.1);
    const key = kind === 'curl' ? texCurl(fx.scene) : kind === 'leaf' ? texLeaf(fx.scene) : texHair(fx.scene);
    const s = kind === 'curl' ? (h * 0.5) / 256 : (h * 0.2) / (kind === 'leaf' ? 64 : 110);
    sprite(fx, key, c.x, c.y, WHITE, life + 60, (im, u) => {
      const { x, y } = pos(), b = ph + spinAt(u) * sp, r = r0 * easeOut(clamp01(u / 0.3)) * (1 + (u > 0.9 ? (u - 0.9) * 5 : 0));
      im.setPosition(x + Math.cos(b) * r, y - (up * (0.4 + 0.6 * u)) * h + Math.sin(b) * r * 0.27).setDepth(Math.sin(b) < 0 ? (c.body?.depth ?? c.y) - 1.2 : fx.depthTop - 10);
      if (kind === 'curl') im.setScale((Math.sin(b) * c.facing > 0 ? -1 : 1) * s, s);
      else im.setRotation(b * 1.7).setScale(s, s * (0.4 + 0.6 * Math.abs(Math.cos(b * 2))));
      im.setAlpha(envelope(u, 0.12, 0.12));
    }, { additive: false, delay: from });
  }
  dust(fx, c.x, c.y, 6, h * 1.4, h, from + 80);
  at(fx, slam, () => spinSlam(fx, pos().x, c.y, c.facing, h));
}

function spinSlam(fx: FightFx, x: number, y: number, f: 1 | -1, h: number): void {
  const px = x + f * h * 0.33;
  flash(fx, 0xffe0a0, 60);
  // gậy trong tay vọt dài lên trời rồi co lại
  const s = staffImage(fx, y - 0.4);
  fx.add([s], 420, (u) => {
    const len = h * (0.9 + 1.5 * (u < 0.2 ? easeOut(u / 0.2) : 1 - easeIn((u - 0.2) / 0.8)));
    s.setPosition(px, y + h * 0.03).setScale((h * 0.2) / 84 * (1 - 0.4 * u), len / 1024).setAlpha(clamp01((1 - u) * 5));
  });
  quake(fx, px, y, h * 1.75, h, 1300);
  groundWave(fx, px, y, h * 1.95, RED, 460, { additive: false, alpha: 0.85 });
  groundWave(fx, px, y, h * 1.6, GOLD, 520, { alpha: 0.8 });
  cloudRing(fx, px, y, h * 1.7, 13, h * 0.66, 760, 30);
  star(fx, px, y - h * 0.04, h * 0.8, 150, 0, y - 0.2);
  hairs(fx, x, y - h * 0.6, 6, h, { angle: -Math.PI / 2, spread: 1.3, speed: 2.4 });
}

// ------------------------------------------------------------------ Phân Thân Thuật

/** Chỗ từng phân thân hiện ra, tính y như mô phỏng để lông bay đúng nơi. */
function cloneSpots(c: CastFx, count: number): P[] {
  return Array.from({ length: count }, (_, i) => {
    if (!c.arena) return { x: c.x - 24 + (i % 2) * 32, y: c.y + (i - (count - 1) / 2) * 38 };
    const f = c.facing, [ox, oy] = [[-f * 50, -46], [-f * 50, 46], [f * 34, -64], [f * 34, 64], [-f * 96, 0]][i % 5];
    return { x: Phaser.Math.Clamp(c.x + ox, 40, ARENA.width - 40), y: Phaser.Math.Clamp(c.y + oy, ARENA.floorTop, ARENA.floorBottom) };
  });
}

/** Nắm lông thổi từ tay bay cong tới từng chỗ, chạm là nổ cụm mây. `land`: đúng lúc phân thân hiện. */
function blowHairs(fx: FightFx, c: CastFx, h: number, spots: readonly P[], land: number): void {
  const f = c.facing, sx = c.x + f * h * 0.3, sy = c.y - h * 0.82;
  spots.forEach((p, i) => {
    const per = fx.reduced ? 1 : 3, fly = 300 + (i % 3) * 25;
    for (let k = 0; k < per; k++) {
      const cx = sx + f * h * rand(0.9, 1.5), cy = sy - h * rand(0.3, 1.1), ex = p.x + rand(-0.1, 0.1) * h, ey = p.y - h * rand(0.35, 0.7), lag = k * 16;
      let ox = sx, oy = sy;
      sprite(fx, texHair(fx.scene), sx, sy, WHITE, fly, (im, u) => {
        const v = 1 - u, x = v * v * sx + 2 * v * u * cx + u * u * ex, y = v * v * sy + 2 * v * u * cy + u * u * ey;
        im.setPosition(x, y).setRotation(Math.atan2(y - oy, x - ox)).setScale((h / 430) * (0.9 + 0.5 * Math.sin(u * Math.PI)), h / 640);
        ox = x; oy = y;
      }, { additive: false, delay: Math.max(0, land - fly - lag), depth: fx.depthTop + 4 });
    }
    const d = land - 10 + i * 14;
    const fromMid = p.x >= c.x ? 1 : -1;
    cloudPuff(fx, p.x, p.y - h * 0.42, h * 1.05, 460, { delay: d, dy: -h * 0.12, depth: fx.depthTop + 1, flip: i % 2 > 0 });
    cloudPuff(fx, p.x + h * 0.22, p.y - h * 0.18, h * 0.55, 540, { kind: 3, delay: d + 30, dx: h * 0.42, dy: -h * 0.05, depth: fx.depthTop + 2 });
    cloudPuff(fx, p.x - h * 0.22, p.y - h * 0.18, h * 0.55, 540, { kind: 3, delay: d + 30, dx: -h * 0.42, dy: -h * 0.05, flip: true, depth: fx.depthTop + 2 });
    if (!fx.reduced) hairs(fx, p.x, p.y - h * 0.5, 2, h, { delay: d + 40, angle: -Math.PI / 2 + fromMid * 0.5, spread: 0.7, speed: 1.7 });
  });
}

/** Phân thân tan: hoá lại thành cụm mây và vài sợi lông. */
export function dismissPuff(fx: FightFx, x: number, y: number, h: number): void {
  cloudPuff(fx, x, y - h * 0.4, h * 0.95, 460, { dy: -h * 0.25, depth: y + 6 });
  hairs(fx, x, y - h * 0.5, 3, h, { angle: -Math.PI / 2, spread: 0.9, speed: 1.4, life: 700 });
}

function castClone(fx: FightFx, c: CastFx, h: number): void {
  const land = WUKONG_TUNING.phanthan.spawnAt, f = c.facing;
  dim(fx, 0x2a1008, 0.36, 760);
  // nhổ lông: chớp nhỏ ở mang tai, rồi thổi phù một luồng mây
  star(fx, c.x + f * h * 0.12, c.y - h * 0.86, h * 0.42, 200, 30);
  hairs(fx, c.x + f * h * 0.15, c.y - h * 0.86, 4, h, { delay: 60, angle: -Math.PI / 2, spread: 0.6, speed: 1.3, life: 420 });
  cloudPuff(fx, c.x + f * h * 0.5, c.y - h * 0.82, h * 0.6, 420, { kind: 3, delay: land - 320, dx: f * h * 0.7, dy: -h * 0.12, flip: f > 0, depth: fx.depthTop });
  blowHairs(fx, c, h, cloneSpots(c, WUKONG_TUNING.phanthan.count), land);
  groundWave(fx, c.x, c.y, h * 1.5, GOLD, 520, { delay: land, alpha: 0.6 });
}

// ------------------------------------------------------------------ Đại Náo Thiên Cung

/** Mây hai bên tràn vào phủ trời, đứng cuồn cuộn, rồi bị gậy đánh bạt ra. */
function skyClouds(fx: FightFx, tx: number, topY: number, h: number, hit: number): void {
  const v = fx.scene.cameras.main.worldView, half = Phaser.Math.Clamp(v.width * 0.56, h * 3, h * 6), per = fx.reduced ? 2 : v.width < h * 5 ? 4 : 6, life = hit + 620;
  for (const side of [-1, 1]) for (let i = 0; i < per; i++) {
    const k = i / per, w = h * rand(1.7, 2.4) * (1 - 0.2 * k), rest = tx + side * (h * 1.25 + (half - h) * k), out = tx + side * (half + w * 1.4), y = topY + h * (0.1 + 0.5 * k + rand(-0.22, 0.3)), ph = rand(0, 6);
    const start = 0.05 + (1 - k) * 0.1 + rand(0, 0.06);
    sprite(fx, texCloud(fx.scene, i % 2 ? 1 : 0), out, y, i % 3 === 2 ? 0xffd9b0 : WHITE, life, (im, u) => {
      const t = (u * life) / hit, come = easeOut(clamp01((t - start) / 0.6)), go = easeIn(clamp01((t - 1) / 0.45));
      const x = out + (rest - out) * come + side * go * half * 1.3;
      im.setPosition(x, y + Math.sin(u * 7 + ph) * h * 0.05 - go * h * 0.4).setScale(-side * (w / 512), (w / 512) * (1 + 0.03 * Math.sin(u * 16 + ph))).setAlpha(clamp01(come * 3) * (1 - go));
    }, { additive: false, depth: 0.7 + (1 - k) * 0.05 });
  }
}

/** Cửa trời: xoáy mây vàng nằm ngang mở trên đầu địch, rọi luồng sáng xuống báo chỗ gậy rơi. */
function skyGate(fx: FightFx, tx: number, ty: number, topY: number, h: number, open: number, hit: number, close: number, depth: number): void {
  const wheel = fx.scene.add.image(0, 0, texPortal(fx.scene));
  const box = fx.scene.add.container(tx, topY, [wheel]).setDepth(depth - 0.3);
  const total = close - open;
  fx.add([box], total, (u) => {
    const t = u * total, k = overshoot(clamp01(t / 380)) * (1 - easeIn(clamp01((t - total + 320) / 320)));
    const kick = 1 + 0.16 * envelope(clamp01((t + open - hit) / 240), 0.2, 0.8);
    wheel.setRotation(t * 0.0032);
    box.setScale((h * 2.7 * k * kick) / 768, (h * 0.86 * k * kick) / 768);
  }, open);
  // luồng sáng mềm mép, hẹp dần tới lúc gậy rơi
  const warm = hit - open - 160;
  for (const [wide, add, al] of [[1.9, false, 0.85], [0.9, true, 0.7]] as const) {
    sprite(fx, texShaft(fx.scene), tx, topY, WHITE, warm, (im, u) => {
      im.setDisplaySize(h * wide * easeOut(clamp01(u * 3)) * (1 - 0.45 * u), (ty - topY) * 1.04).setAlpha(al * envelope(u, 0.25, 0.2));
    }, { additive: add, delay: open + 160, depth: 0.8 }).setOrigin(0.5, 0);
  }
  // bóng gậy tụ lại dưới đất
  const sh = fx.img('fx-shadow', tx, ty, 0x000000, false, fx.depthGround + 1);
  fx.add([sh], hit - open - 60, (u) => sh.setDisplaySize(h * (3 - 1.7 * u), h * (1.1 - 0.6 * u)).setAlpha(0.75 * easeIn(u)), open + 60);
}

/** Gậy khổng lồ dài ra từ cửa trời, cắm đúng mốc trúng, rung, đứng một nhịp rồi thu nhỏ bay về tay. */
function giantStaff(fx: FightFx, c: CastFx, tx: number, ty: number, topY: number, h: number, hit: number, depth: number): void {
  const fall = 130, hold = 620, back = 300, total = fall + hold + back;
  // gậy đúng tỉ lệ, phần cao hơn cửa trời bị cắt khuất: nhìn như thò từ trên trời xuống
  const s = staffImage(fx, depth, texGiantStaff(fx.scene)), k = (h * 0.86) / 168;
  const cut = (topAt: number, footAt: number, sy: number) => s.setCrop(0, Math.max(0, s.height - (footAt - topAt) / sy), s.width, s.height);
  fx.add([s], total, (u) => {
    const t = u * total;
    if (t < fall) {
      const foot = topY + (ty - topY) * easeIn(t / fall);
      s.setPosition(tx, foot).setScale(k * 0.88, k * 1.1).setRotation(0);
      cut(topY, foot, k * 1.1);
    } else if (t < fall + hold) {
      const q = t - fall, ring = Math.exp(-q / 110), sy = k * (1 - 0.06 * ring);
      s.setPosition(tx + Math.sin(q / 9) * h * 0.05 * ring, ty).setScale(k * (1 + 0.14 * ring), sy).setRotation(Math.sin(q / 13) * 0.01 * ring);
      cut(topY, ty, sy);
    } else {
      const v = (t - fall - hold) / back, e = easeIn(v), ex = c.x + c.facing * h * 0.33, ey = c.y - h * 0.1, sz = 1 - 0.88 * easeOut(v);
      s.setPosition(tx + (ex - tx) * e, ty + (ey - ty) * e - Math.sin(v * Math.PI) * h * 1.1).setScale(k * sz).setRotation(-c.facing * TAU * 1.5 * easeOut(v)).setDepth(fx.depthTop - 5);
      cut(topY, ty + (easeOut(v) * h * 9), k);
    }
  }, hit - fall);
  at(fx, hit + hold + back - 10, () => star(fx, c.x + c.facing * h * 0.33, c.y - h * 0.5, h * 0.5, 200));
}

function gateSlam(fx: FightFx, x: number, y: number, h: number, depth: number): void {
  flash(fx, 0xffe6b0, 70);
  quake(fx, x, y, h * 2.9, h, 1900);
  quake(fx, x, y, h * 1.5, h, 1500);
  groundWave(fx, x, y, h * 3.3, INK, 620, { additive: false, alpha: 0.8 });
  groundWave(fx, x, y, h * 3, RED, 560, { additive: false, alpha: 0.95 });
  groundWave(fx, x, y, h * 2.3, GOLD, 680, { alpha: 0.9 });
  cloudRing(fx, x, y, h * 1.7, 11, h * 0.8, 900);
  cloudRing(fx, x, y, h * 3.1, 18, h * 0.95, 1150, 70);
  // mây vỡ dưới chân gậy, sau lưng địch
  for (const d of [-1, 1]) cloudPuff(fx, x + d * h * 0.5, y - h * 0.28, h * 1.5, 900, { kind: 1, dx: d * h * 0.85, dy: -h * 0.12, flip: d < 0, depth: depth + 0.2 });
  star(fx, x, y - h * 0.1, h * 2, 170, 0, depth + 0.3);
  hairs(fx, x, y - h, 10, h, { angle: -Math.PI / 2, spread: 1.4, speed: 3.6, life: 1300 });
  motes(fx, x, y, 14, h * 2.2, h * 1.6, [GOLD, 0xff8a3a], { delay: 260, life: 1500 });
}

function castHavoc(fx: FightFx, c: CastFx, h: number): void {
  const hit = WUKONG_TUNING.dainao.hitAt, v = fx.scene.cameras.main.worldView;
  const aimed = c.arena || c.aimed;
  const tx = aimed ? c.toX : c.x + c.facing * 260, ty = aimed ? c.toY : c.y;
  const topY = ty - Phaser.Math.Clamp(ty - v.y - h * 1.4, h * 2.6, h * 5), depth = ty - 0.6;
  dim(fx, 0x22080c, 0.7, 2500);
  skyClouds(fx, tx, topY, h, hit);
  skyGate(fx, tx, ty, topY, h, 260, hit, hit + 560, depth);
  // Phó tướng không gọi phân thân ở chiêu này nên không thổi lông.
  // Ngộ Không: vòng mây dưới chân lúc lấy đà, lông thổi thành phân thân
  cloudRing(fx, c.x, c.y, h * 1.1, 9, h * 0.5, 620, 60);
  if (!c.aimed) blowHairs(fx, c, h, cloneSpots(c, WUKONG_TUNING.dainao.count), WUKONG_TUNING.dainao.spawnAt);
  swing(fx, c.x, c.y - h * 0.7, c.facing, h * 1.1, 0.3, -1.7, h * 0.22, 300, { delay: stepStart(WUKONG_ANIMS.havoc, 2) });
  giantStaff(fx, c, tx, ty, topY, h, hit, depth);
  at(fx, hit, () => gateSlam(fx, tx, ty, h, depth));
}

// ------------------------------------------------------------------ trúng đòn

function strike(fx: FightFx, e: HitFx): boolean {
  const h = nonZero(e.h), heavy = e.kind === 'cloud' || e.kind === 'slam' || e.kind === 'strike' || e.crit, x = e.x - e.facing * e.targetH * 0.08;
  if (e.kind === 'havoc') {
    // cây gậy đã nói hết: chỉ thêm mảnh văng
    sparks(fx, e.x, e.y, 6, h * 5, [GOLD, RED], { angle: -Math.PI / 2, spread: 1.2, size: h / 110 });
    return true;
  }
  const size = h * (e.kind === 'spin' ? 0.5 : heavy ? 0.92 : 0.62), y = e.y + rand(-0.1, 0.1) * h;
  star(fx, x, y, size, heavy ? 190 : 140);
  sparks(fx, x, y, heavy ? 7 : 4, h * 4.2, [GOLD, 0xff6a2a, CREAM], { angle: e.facing > 0 ? 0 : Math.PI, spread: 0.9, size: h / 130, life: 320 });
  if (heavy) {
    cloudPuff(fx, x + e.facing * h * 0.2, y + h * 0.1, h * 0.55, 420, { kind: 3, dx: e.facing * h * 0.5, dy: -h * 0.2, flip: e.facing < 0, depth: fx.depthTop - 2 });
    hairs(fx, x, y, 2, h, { angle: e.facing > 0 ? -0.6 : Math.PI + 0.6, spread: 0.5, speed: 2.2, life: 520 });
  }
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const h = nonZero(c.h);
    if (c.action === 'staff') castStaff(fx, c, h);
    else if (c.action === 'cloud') castCloud(fx, c, h);
    else if (c.action === 'spin') castSpin(fx, c, h);
    else if (c.action === 'clone') castClone(fx, c, h);
    else if (c.action === 'havoc') castHavoc(fx, c, h);
    else return false;
    return true;
  },
  hit: strike,
};
