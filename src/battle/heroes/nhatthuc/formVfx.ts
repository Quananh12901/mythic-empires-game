/**
 * Hiệu ứng của Toàn Thực, dạng La Hầu hóa ra ở cấp 100: bỏ lưỡi hái, đánh bằng hai nắm đấm lửa. Tay vàng là lửa mặt trời, tay đen là lửa nhật thực,
 * luôn đấm luân phiên. Hai màu gặp nhau ở đâu thì ở đó hiện một mặt trời đen viền lửa.
 */
import { SUN } from '../../../config/nhatthuc';
import type { FightFx } from '../../FightFx';
import { feetOf, live, onFloor, rim, type Spot } from '../../vfx/cast';
import { at, clamp01, crack, dim, easeIn, easeOut, flash, implode, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import { texRays } from '../../vfx/textures';
import type { CastFx, CueFx, HeroBody } from '../heroVfx';
import { HOT, HUE, SCYTHE_KEY, SUN_R } from './art';
import { aimFist, blast, blaze, corona, crater, disc, eclipse, geyser, knuckles, paint, scar, scorch, shards, spike, wave } from './fire';

type Facing = 1 | -1;
/** 0 tay vàng, 1 tay đen. */
type Hand = 0 | 1;
/** Ai đang đấm: chân, hướng quay mặt, chiều cao, và hình đang vẽ. */
interface Fighter { x: number; y: number; facing: Facing; h: number; body?: HeroBody }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const flatOf = (arena: boolean) => (arena ? 0.42 : 0.5625);
const soil = (fx: FightFx, k = 0.3) => fx.depthGround + k;
const behind = (c: { y: number; body?: HeroBody }, k = 0.5) => (live(c.body) ? c.body.depth : c.y) - k;
/** Hai nắm tay lúc đứng thủ và lúc đấm thẳng (phần chiều cao, tính từ chân, mặt quay phải). */
const GUARD = [{ x: -0.19, y: 0.49 }, { x: 0.235, y: 0.64 }] as const;
const JAB = [{ x: 0.47, y: 0.6 }, { x: 0.45, y: 0.67 }] as const;
const CHEST = 0.67;
const DARK_SMOKE = 0x1c0d10;

/** Cột lửa mọc quanh một vành. */
function fence(fx: FightFx, x: number, y: number, r: number, n: number, tall: number, low: number, delay = 0, turn = 0): void {
  for (let i = 0, m = qty(fx, n); i < m; i++) {
    const q = rim(x, y, r, ((i + rand(-0.15, 0.15)) / m) * Math.PI * 2 + turn, low);
    geyser(fx, q.x, q.y, tall * rand(0.85, 1.15), { delay: delay + i * 9, glow: 0.3 });
  }
}

// ------------------------------------------------------------------ Song Hỏa Quyền

/** Một nắm đấm lửa bay từ tay La Hầu tới `to` (mặt đất) trong `ms`, xuyên qua mọi người rồi cháy tan. */
export function throwFist(fx: FightFx, c: Fighter & { toX: number; toY: number }, hand: Hand, ms: number, delay = 0): void {
  const { h, facing: f } = c, p = feetOf(c), night = hand === 1, tall = h * 0.34, life = ms * 1.1 + 150;
  const a = { x: p.x + f * h * JAB[hand].x, y: p.y - h * JAB[hand].y }, b = { x: c.toX, y: c.toY - h * (night ? 0.42 : 0.2) }; // tay đen ở phía xa nên bay cao hơn tay vàng
  const turn = Math.atan2(b.y - a.y, b.x - a.x);
  const ghosts = fx.reduced || fx.load > 260 ? [0] : [0, 32, 64];
  for (const late of ghosts) {
    knuckles(fx, night, a.x, a.y, (im, u) => {
      const t = u * life - late, k = Math.max(0, Math.min(1.1, t / ms)), out = clamp01((t - ms) / 150);
      im.setPosition(lerp(a.x, b.x, k), lerp(a.y, b.y, k));
      aimFist(im, turn, tall * (0.5 + 0.5 * easeOut(clamp01(t / 60))) * (1 + 0.3 * out), 1 + 0.16 * clamp01(k * 2) - 0.2 * out);
      im.setAlpha(clamp01((t + 18) / 36) * (1 - out) * (late ? 0.42 - late / 250 : 1));
    }, { life, delay, glow: late ? 0 : 0.3, depth: fx.depthTop - 2 - late / 100 });
  }
  at(fx, delay, () => {
    spike(fx, a.x, a.y, h * 0.52, { life: 190, glow: night ? 0.2 : 0.5 });
    if (night && !fx.reduced) smoke(fx, a.x + f * h * 0.1, a.y + h * 0.03, 2, h * 0.3, DARK_SMOKE, { spread: h * 0.1, rise: h * 0.12, drift: f * h * 0.35, alpha: 0.5, life: 420, depth: fx.depthTop - 4 });
    sparks(fx, a.x, a.y, qty(fx, 5), h * 1.9, night ? [HUE.blood, HUE.fire] : HOT, { angle: turn, spread: 0.5, life: 300, size: h / 210 });
  });
  scar(fx, lerp(p.x, b.x, 0.62), c.toY, Math.abs(b.x - p.x) * 0.34, turn, 700, delay + ms * 0.5, soil(fx));
  at(fx, delay + ms, () => spike(fx, b.x, b.y, h * 0.42, { life: 220 }));
}

/** Phó tướng chỉ báo lúc trúng đòn: vẽ cả hai tay từ đó, tay vàng trước tay đen sau, rồi hai ấn gặp nhau thì nổ. */
export function oneTwo(fx: FightFx, e: { x: number; groundY: number; facing: Facing; h: number }, from: Spot): void {
  const { hits, ms, reach } = SUN.songhoa, gap = hits[1] - hits[0], d = Math.hypot(e.x - from.x, e.groundY - from.y) || 1;
  const c = { ...from, facing: e.facing, h: e.h, toX: from.x + ((e.x - from.x) / d) * reach, toY: from.y + ((e.groundY - from.y) / d) * reach };
  throwFist(fx, c, 0, ms);
  throwFist(fx, c, 1, ms, gap);
  at(fx, gap + SUN.giaothuc.delay, () => erupt(fx, e.x, e.groundY, SUN.giaothuc.radius * 0.8, false));
}

/** Giao Thực: hai ấn gặp nhau trên một người. Mặt trời đen viền lửa bật ra ngay trên người đó rồi nổ sang hai bên. `r`: bán kính lan. */
export function erupt(fx: FightFx, x: number, y: number, r: number, arena: boolean): void {
  const mid = y - 52, busy = fx.load > 300;
  eclipse(fx, x, mid, r * 0.27, { life: 300, depth: fx.depthTop + 1, glow: busy ? 0 : 0.45 });
  blaze(fx, x, y, r, { life: 420, thin: busy, delay: 60, glow: busy ? 0 : 0.35, depth: soil(fx, 1.6) });
  if (busy) return;
  blast(fx, x, mid, r * 1.5, { delay: 90, life: 430, depth: fx.depthTop });
  wave(fx, x, y, r * 1.1, HUE.gold, 360, { delay: 60, squash: flatOf(arena) });
  for (const side of [-1, 1]) geyser(fx, x + side * r * 0.6, y + rand(-8, 8), r * 0.75, { delay: 80, life: 420, glow: 0 });
  sparks(fx, x, mid, qty(fx, 6), r * 4, HOT, { life: 340, size: r / 110 });
}

// ------------------------------------------------------------------ Hợp Nhật Quyền

/** Hai nắm đấm khổng lồ hiện ở hai bên, lao vào nhau, đập đúng giữa đám địch thành một nhật thực. */
export function clash(fx: FightFx, c: CastFx): void {
  const s = SUN.hopnhat, { h } = c, low = flatOf(c.arena), r = s.radius, p = onFloor(c.arena, { x: c.toX, y: c.toY });
  const tall = r * (fx.soft ? 0.62 : 0.86), y = p.y - tall * 0.52, far = r * 2.1, life = s.hitAt + 230;
  dim(fx, HUE.dark, 0.45, s.hitAt + 380);
  for (const hand of [0, 1] as const) {
    const side = hand ? 1 : -1, night = hand === 1, x0 = p.x + side * far;
    implode(fx, x0, y, tall * 1.1, s.from - 60, night ? [HUE.blood, HUE.fire] : HOT, 12);
    const spot = (t: number): number => {
      // Lùi lấy đà một nhịp rồi lao vào, chạm nhau thì bật ra một chút.
      const back = Math.sin(Math.PI * clamp01((t - 150) / (s.from - 90))) * 0.16, go = easeIn(clamp01((t - s.from + 30) / (s.hitAt - s.from + 30)));
      return p.x + side * (far * (1 + back) * (1 - go) + 3 + tall * 0.16 * easeOut(clamp01((t - s.hitAt) / 120)));
    };
    for (const late of fx.reduced || fx.load > 260 ? [0] : [0, 36, 72]) {
      knuckles(fx, night, x0, y, (im, u) => {
        const t = u * life, v = t - late, squash = 1 - 0.2 * Math.sin(Math.PI * clamp01((t - s.hitAt) / 110)), out = clamp01((t - s.hitAt - 70) / 160);
        im.setPosition(spot(v), y + Math.sin(v / 34) * 2);
        aimFist(im, hand ? Math.PI : 0, tall * easeOut(clamp01((v - 60) / 190)) * (1 + 0.15 * out), squash);
        im.setAlpha(clamp01((v - 50) / 90) * (1 - out) * (late ? (v > s.from ? 0.34 - late / 400 : 0) : 1));
      }, { life, glow: late ? 0 : 0.35, depth: fx.depthTop - 2 - late / 100 });
    }
    // Đất cháy thành hai rãnh dọc đường nắm đấm lướt qua.
    for (let i = 0, n = qty(fx, 5); i < n; i++) {
      const k = (i + 0.5) / n;
      geyser(fx, p.x + side * far * (1 - k) * 0.95, p.y + rand(-10, 16), tall * rand(0.55, 0.8), { delay: s.from + (s.hitAt - s.from) * k ** 0.45, life: 480, glow: 0.25 });
    }
    scar(fx, p.x + side * far * 0.52, p.y, far * 0.4, hand ? 0 : Math.PI, 1400, s.hitAt - 60, soil(fx));
  }
  at(fx, s.hitAt - 8, () => {
    flash(fx, HUE.gold, 150);
    blast(fx, p.x, y, r * 2.5, { life: 620 });
    spike(fx, p.x, y, r * 2.7);
    // Hai mặt trời gặp nhau: nhật thực toàn phần treo lại một nhịp giữa vụ nổ.
    eclipse(fx, p.x, y, r * 0.52, { life: 620, delay: 50, depth: fx.depthTop + 7 });
    blaze(fx, p.x, p.y, r * 1.1, { life: 600, depth: soil(fx, 1.6) });
    wave(fx, p.x, p.y, r * 1.4, HUE.gold, 520, { squash: low });
    crater(fx, p.x, p.y, r * 0.72, 2300, 0, soil(fx, 0.34));
    crack(fx, p.x, p.y, r * 1.05, HUE.fire, 1100);
    fence(fx, p.x, p.y, r * 0.95, 9, h * 0.62, low, 40);
    sparks(fx, p.x, y, 16, r * 4.2, HOT, { life: 560, size: r / 130 });
  });
}

// ------------------------------------------------------------------ Cửu Nhật Quyền

/** Thứ tự tám mặt trời ra đòn: cú sau đến từ phía gần như đối diện cú trước. */
const ORDER = [0, 5, 2, 7, 4, 1, 6, 3];

/**
 * Tám mặt trời đen mở quanh đám địch. La Hầu đấm luân phiên vào mặt trời thứ chín trước mặt, nắm đấm chui ra từ tám mặt trời kia.
 * Rồi cả tám nhập làm một trên cao, hai nắm đấm ấn nó xuống đất.
 */
export function nine(fx: FightFx, c: CastFx): void {
  const s = SUN.cuunhat, { h, facing: f } = c, low = flatOf(c.arena), p = onFloor(c.arena, { x: c.toX, y: c.toY });
  const wide = s.radius * 1.16, size = s.radius * 0.2, lift = 62, tall = s.radius * (fx.soft ? 0.34 : 0.44);
  const heart = { x: p.x, y: p.y - lift * 0.85 }, high = { x: p.x, y: p.y - s.radius * 1.55 };
  const done = s.from + (s.fists - 1) * s.gap, join = done + 60, fused = s.lastAt - 95;
  dim(fx, HUE.dark, 0.55, s.lastAt + 320);
  const gates = Array.from({ length: s.fists }, (_, i) => {
    const a = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / s.fists;
    return { ...rim(p.x, p.y - lift, wide, a, low), ground: p.y + Math.sin(a) * wide * low, turn: ORDER.indexOf(i) };
  });
  for (const [i, g] of gates.entries()) {
    const open = s.openAt - 90 + i * 20, life = fused - open, mine = s.from + g.turn * s.gap;
    disc(fx, 'black', g.x, g.y, (im, u) => {
      const t = open + u * life, go = easeIn(clamp01((t - join) / (fused - join))), kick = Math.max(0, 1 - Math.abs(t - mine + 40) / 90);
      im.setPosition(lerp(g.x, high.x, go), lerp(g.y, high.y, go) + Math.sin(t / 210 + i) * 3 * (1 - go)).setRotation(t / 500);
      im.setScale((size / SUN_R) * easeOut(clamp01((t - open) / 150)) * (1 + 0.45 * kick)).setAlpha(1);
      im.setDepth(go > 0 ? fx.depthTop - 3 : g.ground);
    }, { delay: open, life, depth: g.ground });
    at(fx, open, () => scorch(fx, g.x, g.ground, size * 0.9, 1500, 0, soil(fx)));
  }

  // Mặt trời thứ chín trước mặt La Hầu: nắm đấm đi vào đây.
  const gate = (): Spot => { const q = feetOf(c); return { x: q.x + f * h * 0.5, y: q.y - h * 0.65 }; }, gateLife = join - 230 + 90;
  disc(fx, 'black', c.x + f * h * 0.5, c.y - h * 0.65, (im, u) => {
    const t = 230 + u * gateLife, q = gate(), beat = 1 - clamp01((((t - s.from + s.gap) % s.gap) + s.gap) % s.gap / 70), on = t > s.from - 20 && t < done + 40;
    im.setPosition(q.x, q.y).setRotation(t / 300).setScale(((h * 0.17) / SUN_R) * easeOut(clamp01((t - 230) / 120)) * (1 + (on ? 0.3 * beat : 0)) * (1 - easeIn(clamp01((t - join + 20) / 90)))).setAlpha(1);
    im.setDepth((live(c.body) ? c.body.depth : c.y) + 0.5);
  }, { delay: 230, life: gateLife });

  for (let i = 0; i < s.fists; i++) {
    const g = gates[ORDER[i]], night = i % 2 === 1, hit = s.from + i * s.gap, fly = 85;
    const end = { x: heart.x + rand(-16, 16), y: heart.y + rand(-14, 10) }, turn = Math.atan2(end.y - g.y, end.x - g.x), life = fly + 130;
    knuckles(fx, night, g.x, g.y, (im, u) => {
      const t = u * life, k = easeOut(clamp01(t / fly)), out = clamp01((t - fly) / 130);
      im.setPosition(lerp(g.x, end.x, k), lerp(g.y, end.y, k));
      aimFist(im, turn, tall * (0.45 + 0.55 * k) * (1 + 0.2 * out), 1 + 0.1 * k).setAlpha(clamp01(t / 20) * (1 - out));
    }, { delay: hit - fly + 10, life, depth: fx.depthTop - 2 + i * 0.01, glow: 0.3 });
    at(fx, hit, () => {
      spike(fx, end.x, end.y, s.radius * 0.62, { life: 210, glow: night ? 0.25 : 0.5 });
      if (i % 2) wave(fx, p.x, p.y, s.radius * 0.8, night ? HUE.fire : HUE.gold, 300, { squash: low, alpha: 0.7 });
      sparks(fx, end.x, end.y, 4, s.radius * 2.6, night ? [HUE.blood, HUE.fire] : HOT, { angle: turn, spread: 0.7, life: 320, size: 0.9 });
      // Tay trước mặt La Hầu cũng nháy theo đúng nhịp đấm.
      const q = gate();
      spike(fx, q.x, q.y, h * 0.4, { life: 150, glow: 0.3, depth: (live(c.body) ? c.body.depth : c.y) + 0.6 });
    });
  }

  // Cú thứ chín: mặt trời lớn hợp lại trên cao, hai nắm đấm ấn xuống.
  const big = s.radius * 0.5, drop = { x: p.x, y: p.y - big * 0.55 }, from = join + 20, life = s.lastAt + 40 - from;
  const fall = (t: number) => easeIn(clamp01((t - fused + 10) / (s.lastAt - fused - 10)));
  implode(fx, high.x, high.y, s.radius * 0.9, fused - join + 60, HOT, 16, { delay: join });
  disc(fx, 'black', high.x, high.y, (im, u) => {
    const t = from + u * life, k = fall(t);
    im.setPosition(lerp(high.x, drop.x, k), lerp(high.y, drop.y, k)).setRotation(t / 400).setScale((big / SUN_R) * easeOut(clamp01((t - from) / 150))).setAlpha(1);
  }, { delay: from, life, depth: fx.depthTop - 1 });
  for (const hand of [0, 1] as const) {
    const side = hand ? 1 : -1, start = fused - 120;
    knuckles(fx, hand === 1, high.x, high.y, (im, u) => {
      const t = start + u * (s.lastAt + 130 - start), k = fall(t), out = clamp01((t - s.lastAt) / 130), rise = easeOut(clamp01((t - start) / 100));
      im.setPosition(lerp(high.x, drop.x, k) + side * big * 0.52, lerp(high.y, drop.y, k) - big * (0.55 + 0.5 * (1 - rise)));
      aimFist(im, Math.PI / 2 + side * 0.16, big * 1.02, 1).setAlpha(rise * (1 - out));
    }, { delay: start, life: s.lastAt + 130 - start, depth: fx.depthTop - 0.5 });
  }
  at(fx, s.lastAt - 6, () => {
    const { radius: r } = s;
    flash(fx, HUE.gold, 170);
    eclipse(fx, drop.x, drop.y, big * 1.2, { from: 0.83, life: 460, depth: fx.depthTop + 7 });
    blast(fx, drop.x, drop.y, r * 3.1, { life: 680 });
    spike(fx, drop.x, drop.y, r * 3);
    blaze(fx, p.x, p.y, r * 1.2, { life: 640, depth: soil(fx, 1.6) });
    blaze(fx, p.x, p.y, r * 0.8, { life: 520, delay: 90, thin: true, depth: soil(fx, 1.5) });
    wave(fx, p.x, p.y, r * 1.5, HUE.gold, 560, { squash: low });
    wave(fx, p.x, p.y, r * 1.9, HUE.fire, 720, { delay: 80, squash: low, alpha: 0.7 });
    crater(fx, p.x, p.y, r * 0.8, 2600, 0, soil(fx, 0.34));
    crack(fx, p.x, p.y, r * 1.2, HUE.fire, 1300);
    fence(fx, p.x, p.y, r * 1.02, 12, h * 0.7, low, 30);
    sparks(fx, drop.x, drop.y, 20, r * 4.6, HOT, { life: 640, size: r / 120 });
  });
}

// ------------------------------------------------------------------ Toái Nhật Quyền

/** Moi mặt trời trong ngực ra, nâng lên quá đầu cho nó nứt dần, rồi đập nát bằng cả hai nắm đấm. */
export function shatter(fx: FightFx, c: CastFx): void {
  const s = SUN.toainhat, { h, facing: f } = c, low = flatOf(c.arena), out = 500, top = 760, { scene } = fx;
  const big = h * (fx.soft ? 0.34 : 0.44), first = h * 0.13;
  const chest = (): Spot => { const q = feetOf(c); return { x: q.x, y: q.y - h * CHEST }; };
  const over = (): Spot => { const q = feetOf(c); return { x: q.x - f * h * 0.01, y: q.y - h * 0.97 - big }; };
  const down = (): Spot => { const q = feetOf(c); return { x: q.x + f * h * 0.06, y: q.y - h * 0.26 }; };
  dim(fx, HUE.dark, 0.72, s.at + 420);
  const q0 = chest();
  // Ngực mở ra: ánh sáng tràn từ trong, rồi mặt trời chui ra.
  sprite(fx, texRays(scene), q0.x, q0.y, HUE.core, out + 120, (im, u) => { const q = chest(); im.setPosition(q.x, q.y).setRotation(u * 1.1).setScale((h / 512) * (0.5 + 0.75 * u)).setAlpha(0.8 * clamp01(u * 5) * clamp01((1 - u) * 4)); }, { depth: fx.depthTop - 2 });
  implode(fx, q0.x, q0.y, h * 0.8, out, HOT, 18);

  /** Chỗ và bán kính của mặt trời ở mốc `t`. */
  const where = (t: number): Spot & { r: number } => {
    const a = chest(), b = over(), d = down(), up = easeOut(clamp01((t - out + 60) / (top - out + 60))), low1 = easeIn(clamp01((t - s.at + 75) / 75));
    const shake = t > top ? clamp01((t - top) / 400) * 2.6 : 0;
    return {
      x: lerp(lerp(a.x, b.x, up), d.x, low1) + Math.sin(t / 13) * shake,
      y: lerp(lerp(a.y, b.y, up), d.y, low1) + Math.cos(t / 11) * shake,
      r: lerp(first * easeOut(clamp01((t - 90) / 300)), big, up) * (1 + 0.1 * clamp01((t - top) / 480)),
    };
  };
  const cracked = top + 130, broken = s.at - 190;
  for (const [face, from, to] of [['whole', 90, cracked], ['cracked', cracked, broken], ['bursting', broken, s.at]] as const) {
    disc(fx, face, q0.x, q0.y, (im, u) => {
      const t = from + u * (to - from), w = where(t), pop = from > 90 ? 0.16 * (1 - easeOut(clamp01((t - from) / 120))) : 0;
      im.setPosition(w.x, w.y).setRotation(t / 2200).setScale((w.r / SUN_R) * (1 + pop)).setAlpha(1);
    }, { delay: from, life: to - from, depth: fx.depthTop - 1, glow: 0.45 });
    if (from > 90) at(fx, from, () => {
      const w = where(from);
      spike(fx, w.x, w.y, w.r * 3.4, { life: 240 });
      sparks(fx, w.x, w.y, 9, h * 2.4, HOT, { life: 420, size: h / 190 });
    });
  }
  // Ánh sáng rọi qua kẽ nứt, mỗi lúc một gắt.
  sprite(fx, texRays(scene), q0.x, q0.y, HUE.gold, s.at - cracked, (im, u) => { const w = where(cracked + u * (s.at - cracked)); im.setPosition(w.x, w.y).setRotation(-u * 0.9).setScale((w.r * (3.4 + 2.6 * u)) / 512).setAlpha(0.35 + 0.5 * u); }, { delay: cracked, depth: fx.depthTop - 1.5 });

  at(fx, s.at - 6, () => {
    const d = down(), { x, y } = { x: d.x, y: c.y }, r = s.radius, big2 = !fx.soft;
    flash(fx, HUE.core, 230);
    disc(fx, 'bursting', d.x, d.y, (im, u) => im.setRotation(u * 0.5).setScale((h * (0.5 + 1.5 * easeOut(u))) / SUN_R).setAlpha((1 - u) ** 1.2), { life: 560, depth: fx.depthTop + 7 });
    blast(fx, d.x, d.y, h * 3.3, { life: 760 });
    spike(fx, d.x, d.y, h * 3.2);
    shards(fx, d.x, d.y, big2 ? 24 : 12, h * 5.5, h * 0.4);
    sparks(fx, d.x, d.y, 24, h * 5, HOT, { life: 760, size: h / 140 });
    crater(fx, x, y, h * 0.95, 3000, 0, soil(fx, 0.34));
    crack(fx, x, y, r * 0.62, HUE.fire, 1500);
    scorch(fx, x, y, r * 0.5, 2600, 0, soil(fx));
    // Ba vành lửa lan tới hết vùng đòn, cột lửa mọc theo sóng.
    for (const [k, wait] of [[0.38, 0], [0.7, 95], [1, 190]] as const) {
      blaze(fx, x, y, r * k, { delay: wait, life: 640, from: 0.5, depth: soil(fx, 1.6) });
      fence(fx, x, y, r * k * 0.92, big2 ? 5 + k * 8 : 4 + k * 4, h * (0.95 - 0.35 * k), low, wait + 40, k * 2);
    }
    wave(fx, x, y, r * 1.1, HUE.core, 620, { squash: low });
    wave(fx, x, y, r * 1.35, HUE.fire, 820, { delay: 110, squash: low, alpha: 0.75 });
  });
}

// ------------------------------------------------------------------ hóa dạng và trở về

/**
 * Lưỡi hái gãy đôi: nửa lưỡi cháy vàng nhập vào tay vàng, nửa cán cháy đen nhập vào tay đen. `mend`: chạy ngược lại, hai nửa từ hai ngọn lửa ghép liền.
 * `small` và `tall`: chiều cao hình người và chiều cao dạng khổng lồ.
 */
function halves(fx: FightFx, c: Fighter, small: number, tall: number, mend: boolean): void {
  const { scene } = fx, { facing: f } = c;
  if (!scene.textures.exists(SCYTHE_KEY)) return;
  const life = mend ? 480 : 620, k0 = (small * 1.45) / 720;
  for (const hand of [0, 1] as const) {
    const make = () => scene.add.image(c.x, c.y, SCYTHE_KEY).setOrigin(0.5, 89 / 293).setCrop(hand ? 0 : 360, 0, 360, 293).setDepth(fx.depthTop - 1);
    const im = make(), lit = make().setBlendMode('ADD').setTint(hand ? HUE.fire : HUE.gold);
    fx.add([im, lit], life, (u) => {
      const t = mend ? 1 - u : u, go = clamp01((t - 0.24) / 0.76), q = feetOf(c), g = GUARD[hand];
      const a = { x: q.x + f * small * 0.05, y: q.y - small * 0.66 }, b = { x: q.x + f * tall * g.x, y: q.y - tall * g.y };
      const k = k0 * (1.12 - 0.72 * go), turn = f * (-0.3 + (hand ? -1 : 1) * 3.4 * go * go);
      for (const part of [im, lit]) part.setPosition(lerp(a.x, b.x, easeIn(go)), lerp(a.y, b.y, easeIn(go)) - Math.sin(Math.PI * go) * small * 0.5).setRotation(turn).setScale(f * k, k);
      im.setAlpha(clamp01(t * 12) * (1 - clamp01((go - 0.7) / 0.3)));
      lit.setAlpha((0.25 + 0.75 * go) * clamp01(t * 12) * (1 - clamp01((go - 0.86) / 0.14)));
    });
  }
}

/** Hóa Toàn Thực: lưỡi hái vỡ thành hai ngọn lửa quấn vào hai nắm tay, nhật thực lớn mọc sau lưng trong lúc người lớn lên. */
export function become(fx: FightFx, c: CueFx): void {
  const { h, facing: f } = c, tall = h * SUN.form.size, low = flatOf(c.arena), { x, y } = c, back = behind(c, 0.6), life = 1250;
  const heart = (): Spot => { const q = feetOf(c); return { x: q.x, y: q.y - tall * 0.6 }; };
  dim(fx, HUE.dark, 0.6, life);
  const q0 = heart();
  // Nhật thực mọc ra sau lưng, rồi thu hết vào mặt trời đen trên ngực.
  disc(fx, 'black', q0.x, q0.y, (im, u) => {
    const q = heart(), shut = easeIn(clamp01((u - 0.68) / 0.32));
    im.setPosition(q.x, q.y).setRotation(u * 0.9).setScale(((tall * 0.5) / SUN_R) * easeOut(clamp01(u * 3.5)) * (1 - shut)).setAlpha(1);
  }, { life, depth: back, glow: 0.5 });
  corona(fx, q0.x, q0.y, tall * 0.42, { life, spin: 1, moon: true, depth: back - 0.1 });
  halves(fx, { x, y, facing: f, h, body: c.body }, h, tall, false);
  wave(fx, x, y, tall * 1.1, HUE.gold, 620, { squash: low });
  wave(fx, x, y, tall * 1.5, HUE.fire, 800, { delay: 120, squash: low, alpha: 0.7 });
  crack(fx, x, y, tall * 0.8, HUE.fire, 1300);
  fence(fx, x, y, tall * 0.62, 10, tall * 0.5, low, 120);
  // Lửa bén vào hai nắm tay.
  at(fx, 540, () => {
    const q = feetOf(c);
    for (const hand of [0, 1] as const) {
      const g = GUARD[hand], a = { x: q.x + f * tall * g.x, y: q.y - tall * g.y };
      blast(fx, a.x, a.y, tall * 0.62, { life: 480, alpha: hand ? 0.85 : 1 });
      spike(fx, a.x, a.y, tall * 0.75);
      sparks(fx, a.x, a.y, 8, tall * 1.9, hand ? [HUE.blood, HUE.fire] : HOT, { life: 460, size: tall / 190 });
      if (hand) smoke(fx, a.x, a.y, 3, tall * 0.26, DARK_SMOKE, { spread: tall * 0.06, rise: tall * 0.3, alpha: 0.6, life: 700, depth: fx.depthTop - 2 });
    }
    flash(fx, HUE.fire, 130);
  });
}

/** Trở về hình người: lửa rời hai nắm tay, ghép lại thành lưỡi hái. */
export function revert(fx: FightFx, c: CueFx): void {
  const { h } = c, small = h / SUN.form.size;
  halves(fx, { x: c.x, y: c.y, facing: c.facing, h, body: c.body }, small, h, true);
  at(fx, 440, () => {
    const q = feetOf(c);
    spike(fx, q.x + c.facing * small * 0.05, q.y - small * 0.62, small * 1.3);
    sparks(fx, q.x, q.y - small * 0.6, 7, small * 3, HOT, { life: 380, size: small / 120 });
  });
  wave(fx, c.x, c.y, h * 0.7, HUE.fire, 460, { squash: flatOf(c.arena) });
}

const spared = new WeakSet<object>();
/** Cam Lộ: đòn đáng lẽ hạ được La Hầu chỉ lấy bớt thời gian. Một vành vàng loé quanh ngực, lửa vàng bốc lên. */
export function nectar(fx: FightFx, c: CueFx): void {
  const key = c.body ?? fx;
  if (spared.has(key)) return;
  spared.add(key);
  at(fx, 420, () => spared.delete(key));
  const q = feetOf(c), mid = q.y - c.h * CHEST;
  corona(fx, q.x, mid, c.h * 0.22, { life: 520, spin: 1.4, depth: fx.depthTop - 2 });
  sprite(fx, 'fx-glow', q.x, mid, HUE.gold, 380, (im, u) => im.setScale((c.h * (0.9 + 0.8 * u)) / 128).setAlpha(0.7 * (1 - u)), { depth: behind(c, 0.3) });
  paint(fx, 'halo', q.x, c.y, (im, u) => im.setScale((c.h * 0.42 * (0.7 + 0.5 * easeOut(u))) / 215).setAlpha(1 - u), { life: 420, depth: soil(fx, 1.8) });
}
