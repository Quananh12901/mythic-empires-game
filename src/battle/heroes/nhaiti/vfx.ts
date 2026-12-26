/**
 * Hiệu ứng của Nhai Tí: nhanh, mảnh, tối. Một đường kẻ mỏng hiện trước, một nhịp sau mới nứt ra. Bóng mực tan rồi tụ, mắt rồng loé trong tối.
 * Đầu sói rồng cắn xuống là tranh vẽ sẵn (`fxart-wolf_*`). Không có vòng sóng tròn hay cột sáng: mọi thứ là đường và vết cắt.
 */
import { NHAITI_TUNING as T } from '../../../config/nhaiti';
import type { FightFx } from '../../FightFx';
import { bigArt, feetOf, hitSlot, live, onFloor, rim, sizeOf, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { afterimages, at, clamp01, dim, easeIn, easeOut, envelope, flash, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import type { CastFx, CueFx, HeroVfx, HitFx } from '../heroVfx';
import { SHADE_PX, texEye, texFang, texShade, texSlit } from './art';

const LIME = 0xa8f03c;
const PALE = 0xecffc0;
const INK = 0x0d1410;

/** Chiêu đang ra: sân nhìn từ xa chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, 0 | 1 | 2 | 3>();

// ------------------------------------------------------------------ hình khối riêng

/** Lưỡi nanh vút qua một điểm: đi rất nhanh, dừng một khung rồi mảnh dần. `angle` khi quay mặt sang phải. */
function fang(fx: FightFx, x: number, y: number, f: number, len: number, angle: number, delay = 0, life = 210, flip = 1): void {
  const s = len / 512;
  sprite(fx, texFang(fx.scene), x, y, WHITE, life, (im, u) => {
    const go = easeOut(clamp01(u / 0.3)), thin = 1 - easeIn(clamp01((u - 0.35) / 0.65));
    const along = (go - 0.75) * len * 0.42;
    im.setPosition(x + f * Math.cos(angle) * along, y + Math.sin(angle) * along).setRotation(f * angle);
    im.setScale(f * s * (0.55 + 0.5 * go), flip * s * (0.35 + 0.8 * thin)).setAlpha(clamp01((1 - u) * 3));
  }, { additive: false, delay });
}

/** Đường kẻ mảnh hiện tức thì giữa hai điểm, đứng yên `hold` ms rồi nứt thành khe đen mép lục. */
function cut(fx: FightFx, a: Spot, b: Spot, h: number, hold: number, o: { delay?: number; wide?: number; open?: number } = {}): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y), rot = Math.atan2(b.y - a.y, b.x - a.x), open = o.open ?? 260, life = hold + open, delay = o.delay ?? 0;
  if (len < 4) return;
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, wide = ((o.wide ?? h * 0.13) / 72) * 1.1;
  sprite(fx, texSlit(fx.scene), cx, cy, WHITE, life, (im, u) => {
    const ms = u * life, draw = clamp01(ms / 45), gap = clamp01((ms - hold) / 60), out = clamp01((ms - hold - 60) / (open - 60));
    im.setPosition(a.x + (cx - a.x) * draw, a.y + (cy - a.y) * draw).setRotation(rot);
    im.setScale((len / 512) * draw * (1 + 0.14 * gap), 0.05 + wide * easeOut(gap) * (1 - easeIn(out))).setAlpha(clamp01((1 - out) * 3));
  }, { additive: false, delay, depth: fx.depthTop + 4 });
  // chớp trắng đúng lúc khe nứt ra
  sprite(fx, texSlit(fx.scene), cx, cy, WHITE, 90, (im, u) => im.setRotation(rot).setScale((len / 512) * 1.2, wide * 0.7 * (1 - u)).setAlpha(1 - u), { delay: delay + hold, depth: fx.depthTop + 5 });
  at(fx, delay + hold, () => {
    for (let i = 0; i < 3; i++) {
      const t = rand(0.2, 0.8);
      sparks(fx, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2, h * 2.8, [LIME, PALE], { angle: rot + (i % 2 ? 1 : -1) * 1.5, spread: 0.5, size: h / 200, life: 300, gravity: h * 3 });
    }
  });
}

/** Khói mực bung ra (hoặc tụ lại khi `gather`) quanh thân. `dir`: chỉ phụt về một phía. */
function shade(fx: FightFx, x: number, y: number, h: number, n: number, o: { gather?: boolean; delay?: number; dir?: number; life?: number; depth?: number } = {}): void {
  const count = Math.max(3, qty(fx, n));
  for (let i = 0; i < count; i++) {
    const a = o.dir === undefined ? (i / count) * TAU + rand(-0.3, 0.3) : (o.dir > 0 ? 0 : Math.PI) + rand(-0.75, 0.75);
    const k = (h * rand(0.5, 0.85)) / SHADE_PX, far = h * (i % 3 ? rand(0.25, 0.6) : rand(0, 0.18)), oy = rand(-0.5, 0.25) * h * 0.5;
    const rot = rand(0, TAU), spin = rand(0.5, 1.2);
    sprite(fx, texShade(fx.scene, i), x, y, WHITE, (o.life ?? 420) * rand(0.8, 1.15), (im, u) => {
      const e = o.gather ? 1 - easeIn(u) : easeOut(u), d = far * e;
      im.setPosition(x + Math.cos(a) * d, y + oy + Math.sin(a) * d * 0.6 - (o.gather ? 0 : h * 0.2 * u)).setRotation(rot + spin * u);
      im.setScale(k * (o.gather ? 1.1 - 0.75 * u : 0.5 + 0.65 * e)).setAlpha(o.gather ? envelope(u, 0.3, 0.15) : envelope(u, 0.06, 0.62));
    }, { additive: false, delay: (o.delay ?? 0) + i * 6, depth: o.depth ?? fx.depthTop - 4 });
  }
  smoke(fx, x, y + h * 0.2, Math.ceil(n * 0.6), h * 0.55, INK, { alpha: 0.6, spread: h * 0.25, rise: h * 0.3, life: 560, delay: o.delay });
}

/** Mắt rồng mở trong tối. `open` ms để mở, cả đời `life` ms. */
function eye(fx: FightFx, x: number, y: number, f: number, wide: number, life: number, delay = 0, o: { depth?: number; alpha?: number; open?: number } = {}): void {
  const k = wide / 512, open = o.open ?? 90;
  sprite(fx, texEye(fx.scene), x, y, WHITE, life, (im, u) => {
    const ms = u * life, lid = easeOut(clamp01(ms / open)) * clamp01((life - ms) / 110);
    im.setScale(f * k, k * Math.max(0.03, lid)).setAlpha((o.alpha ?? 1) * clamp01(ms / 40) * clamp01((life - ms) / 60));
  }, { additive: false, delay, depth: o.depth ?? fx.depthTop + 2 });
}

/** Bóng lướt sát đất từ A tới B: nền mực, một sợi lục chạy giữa. */
function dart(fx: FightFx, a: Spot, b: Spot, h: number, ms: number, delay = 0): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < h * 0.2) return;
  const rot = Math.atan2(b.y - a.y, b.x - a.x), n = Math.max(3, qty(fx, Math.min(9, len / h * 3)));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    sprite(fx, texShade(fx.scene, i), a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - h * 0.3, WHITE, 330, (im, u) => {
      im.setRotation(rot).setScale(((h * 0.85) / SHADE_PX) * (1 + 0.5 * u), ((h * 0.4) / SHADE_PX) * (1 - 0.6 * u)).setAlpha(0.9 * envelope(u, 0.08, 0.6));
    }, { additive: false, delay: delay + t * ms, depth: b.y - 1 });
  }
  cut(fx, { x: a.x, y: a.y - h * 0.34 }, { x: b.x, y: b.y - h * 0.34 }, h, 30, { delay: delay + ms * 0.5, wide: h * 0.05, open: 170 });
}

// ------------------------------------------------------------------ Song Nhận (đòn thường)

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f } = c, hit = T.basic.hitAt;
  const cx = x + f * h * 0.62, cy = y - h * 0.42;
  fang(fx, cx, cy, f, h * 1.25, 0.62, hit - 95, 200);
  fang(fx, cx + f * h * 0.06, cy, f, h * 1.35, -0.55, hit - 25, 210, -1);
}

// ------------------------------------------------------------------ Ảnh Tập

function ambush(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.anhtap, from = { x, y }, to = onFloor(c.arena, { x: c.toX, y: c.toY });
  // tan ra tại chỗ
  shade(fx, x, y - h * 0.45, h, 9, { delay: s.vanishAt - 50 });
  afterimages(fx, c.body, x + f * h * 0.3, y, 2, INK, 260, { solid: true, delay: s.vanishAt - 20, alpha: 0.8 });
  dart(fx, from, to, h, s.appearAt - s.vanishAt - 30, s.vanishAt);
  // tụ lại sau lưng con mồi: khói co vào, một con mắt loé
  at(fx, s.appearAt - 120, () => {
    const p = live(c.body) && !c.aimed ? onFloor(c.arena, { x: c.toX, y: c.toY }) : to;
    shade(fx, p.x, p.y - h * 0.45, h, 7, { gather: true, life: 190 });
  });
  at(fx, s.appearAt - 10, () => {
    const p = feetOf(c);
    eye(fx, p.x, p.y - h * 1.12, live(c.body) && c.body.scaleX < 0 ? -1 : 1, h * 0.62, 260);
  });
}

/** Nhát chém của Ảnh Tập: đường kẻ dài cắt ngang con mồi, 90 ms sau mới nứt. */
function backstab(fx: FightFx, x: number, y: number, f: number, h: number): void {
  const dx = Math.cos(0.42) * h * 0.95, dy = Math.sin(0.42) * h * 0.95;
  fang(fx, x, y, f, h * 1.7, 0.42, 0, 200);
  cut(fx, { x: x - f * dx, y: y - dy }, { x: x + f * dx, y: y + dy }, h, 90, { wide: h * 0.2, open: 300 });
}

// ------------------------------------------------------------------ Liên Ảnh Trảm

/** Mỗi lần lướt để lại một đường kẻ đứng yên. Hết nhát cuối, mọi đường cùng nứt một lúc. */
function hopLine(fx: FightFx, a: Spot, b: Spot, h: number, bloomIn: number, i: number): void {
  const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, over = h * 0.5;
  const lift = h * (0.34 + (i % 3) * 0.13);
  cut(fx, { x: a.x - ux * over, y: a.y - uy * over - lift }, { x: b.x + ux * over, y: b.y + uy * over - lift * 0.8 }, h, Math.max(60, bloomIn), { wide: h * 0.17, open: 320 });
}

const BLOOM_AT = T.lienanh.firstAt + T.lienanh.hops * T.lienanh.gap + 20;

function flurry(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.lienanh;
  dim(fx, 0x040805, 0.55, BLOOM_AT + 260);
  shade(fx, x, y - h * 0.45, h, 8, { delay: 30 });
  eye(fx, x + f * h * 0.1, y - h * 1.15, f, h * 0.55, 230, 20);
  // Phó tướng không báo từng nhát: tự kẻ năm đường giao nhau ở chỗ con mồi.
  if (c.aimed) {
    for (let i = 0; i < s.hops; i++) {
      const a = (i * 2.2 + 0.5) % TAU, r = h * rand(0.75, 1);
      at(fx, s.firstAt + i * s.gap, () => {
        const p = { x: c.toX + Math.cos(a) * r, y: c.toY + Math.sin(a) * r * 0.35 }, q = { x: c.toX - Math.cos(a) * r, y: c.toY - Math.sin(a) * r * 0.35 };
        hopLine(fx, p, q, h, BLOOM_AT - s.firstAt - i * s.gap, i);
      });
    }
  }
  at(fx, BLOOM_AT, () => {
    const p = feetOf(c);
    flash(fx, 0xd8ff8a, 60);
    shade(fx, p.x, p.y - h * 0.45, h, 6, { life: 360 });
  });
}

// ------------------------------------------------------------------ Nhai Tí Tất Báo

/** Mắt rồng mở trong tối phía trên con mồi, rồi đầu sói rồng lao ra cắn sập xuống. */
function devour(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.tatbao, tall = h * 2.35;
  dim(fx, 0x030604, 0.78, s.duration + 160);
  shade(fx, x, y - h * 0.4, h, 8, { gather: true, life: s.leapStart + 60 });
  const land = onFloor(c.arena, { x: c.aimed ? c.toX : c.toX - f * (s.gap + 10), y: c.toY });
  dart(fx, { x, y }, land, h, s.leapEnd - s.leapStart, s.leapStart);
  at(fx, s.leapStart + 10, () => afterimages(fx, c.body, land.x, land.y, 3, INK, 280, { solid: true, stagger: 60, alpha: 0.75 }));
  // Con mồi: chỗ chiêu nhắm tới. Phó tướng dừng cách con mồi một khoảng `gap`.
  const prey = c.aimed ? { x: c.toX + f * s.gap, y: c.toY } : { x: c.toX, y: c.toY };
  const bx = prey.x, by = prey.y - h * 0.45;
  eye(fx, bx - f * h * 0.75, by - h * 0.95, f, h * 1.5, 420, 40, { open: 170, depth: 0.9 });

  const born = s.leapStart + 90, snap = s.hitAt - 22;
  bigArt(fx, 'wolf_open', bx, by, tall, snap - born, (im, u, k) => {
    // thu lại lấy đà rồi vồ tới
    const back = Math.sin(clamp01(u / 0.72) * Math.PI) * 0.34, lunge = easeIn(clamp01((u - 0.7) / 0.3));
    im.setOrigin(0.74, 0.5).setPosition(bx - f * h * (back + 0.5 * (1 - easeOut(clamp01(u * 1.6)))) + f * h * 0.1 * lunge, by - h * 0.1 * back);
    im.setScale(f * k * (0.72 + 0.2 * easeOut(clamp01(u * 2)) + 0.14 * lunge), k * (0.72 + 0.2 * easeOut(clamp01(u * 2)) + 0.14 * lunge)).setAlpha(easeOut(clamp01(u * 3)) * (fx.soft ? 0.8 : 0.98));
  }, { delay: born, depth: fx.depthTop - 12 });
  // khói mực nuôi cái đầu
  for (let i = 0; i < 3; i++) shade(fx, bx - f * h * 1.05, by - h * 0.1, h * 1.5, 5, { delay: born + i * 70, life: 420, depth: fx.depthTop - 14 });

  const hold = 110, fade = 330;
  bigArt(fx, 'wolf_shut', bx, by, tall, hold + fade, (im, u, k) => {
    const ms = u * (hold + fade), out = clamp01((ms - hold) / fade), jolt = fx.reduced ? 0 : Math.sin(ms * 0.16) * h * 0.02 * clamp01(1 - ms / 160);
    im.setOrigin(0.75, 0.62).setPosition(bx + f * h * (0.12 - 0.4 * easeIn(out)) + jolt, by + h * 0.08 + jolt).setScale(f * k * (1.08 - 0.1 * out), k * (1.08 - 0.1 * out)).setAlpha((fx.soft ? 0.8 : 1) * (1 - easeIn(out)));
  }, { delay: snap, depth: fx.depthTop - 12 });
  at(fx, snap + 14, () => bite(fx, bx, by, prey.y, f, h));
}

/** Hai hàm khép: nanh từ trên và dưới giao nhau, một nhát nứt dọc, khói mực phụt ra. */
function bite(fx: FightFx, x: number, y: number, groundY: number, f: number, h: number): void {
  flash(fx, 0xecffc0, 80);
  for (const [oy, a, flip] of [[-0.32, 1.15, 1], [0.26, -1.05, -1], [-0.2, 0.75, 1], [0.18, -0.7, -1]] as const) fang(fx, x + f * h * rand(-0.18, 0.22), y + h * oy, f, h * 1.15, a, rand(0, 24), 260, flip);
  cut(fx, { x: x - f * h * 1.25, y: y + h * 0.16 }, { x: x + f * h * 1.35, y: y - h * 0.12 }, h, 50, { wide: h * 0.3, open: 380 });
  cut(fx, { x: x - f * h * 0.2, y: y - h * 0.95 }, { x: x + f * h * 0.25, y: y + h * 0.75 }, h, 80, { wide: h * 0.16, open: 340 });
  sparks(fx, x, y, 16, h * 4.4, [LIME, PALE, WHITE], { size: h / 110, life: 460, gravity: h * 4 });
  shade(fx, x, y, h * 1.25, 9, { life: 520, delay: 40 });
  smoke(fx, x, groundY, 6, h * 0.8, INK, { spread: h * 0.7, rise: h * 0.2, alpha: 0.55, life: 900, depth: groundY - 1 });
}

// ------------------------------------------------------------------ nhịp riêng

function cue(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c);
  if (c.cue === 'hop') {
    hopLine(fx, { x: c.x, y: c.y }, { x: c.toX, y: c.toY }, h, BLOOM_AT - T.lienanh.firstAt - c.n * T.lienanh.gap, c.n);
    afterimages(fx, c.body, c.toX, c.toY, 2, INK, 230, { solid: true, stagger: 24, alpha: 0.8 });
  } else if (c.cue === 'veil') {
    // Ẩn Nanh: khói mực cuộn quanh thân suốt lúc ẩn mình, mắt loé một lần.
    shade(fx, c.x, c.y - h * 0.45, h * 1.1, 10, { life: 520 });
    eye(fx, c.x, c.y - h * 1.2, c.facing, h * 0.7, 420, 60);
    const n = Math.max(3, qty(fx, 6));
    for (let i = 0; i < n; i++) sprite(fx, texShade(fx.scene, i), c.x, c.y, WHITE, c.ms, (im, u) => {
      if (!live(c.body)) return void im.setVisible(false);
      const a = (i / n) * TAU + u * c.ms * 0.006, z = Math.sin(a), r = h * (0.3 + 0.12 * Math.sin(u * 14 + i));
      im.setPosition(c.body.x + Math.cos(a) * r, c.body.y - h * (0.18 + 0.12 * (i % 5)) + z * h * 0.08).setRotation(i + u * 5);
      im.setScale((h * 0.44) / SHADE_PX).setDepth(c.body.depth + (z > 0 ? 0.3 : -0.3)).setAlpha(0.8 * envelope(u, 0.08, 0.25));
    }, { additive: false });
  } else if (c.cue === 'grudge') {
    // Thù Ấn: con mắt ghi thù mở trên đầu kẻ vừa đánh.
    if (fx.load > 380) return;
    const y = c.y - h * 1.3;
    eye(fx, c.x, y, c.facing, h * 0.5, 1300, 0, { open: 160 });
    cut(fx, { x: c.x - h * 0.4, y: y + h * 0.2 }, { x: c.x + h * 0.4, y: y + h * 0.16 }, h, 160, { wide: h * 0.05 });
  }
}

// ------------------------------------------------------------------ trúng đòn

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e, slot = hitSlot(kind, slots.get(fx));
  if (kind === 'nhaitiSkill1' || slot === 1) {
    backstab(fx, x, y, f, e.arena ? h : h * 1.35);
    return true;
  }
  if (kind === 'nhaitiSkill2' || slot === 2) {
    const a = rim(0, 0, 1, rand(0, TAU), 1), r = h * 0.45;
    cut(fx, { x: x - a.x * r, y: y - a.y * r }, { x: x + a.x * r, y: y + a.y * r }, h, 40, { wide: h * 0.09, open: 170 });
    return true;
  }
  if (kind === 'nhaitiSkill3' || slot === 3) {
    sparks(fx, x, y, 6, h * 3.2, [LIME, PALE], { angle: f > 0 ? 0 : Math.PI, spread: 1, size: h / 140, life: 380 });
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên hai lưỡi nanh vẽ ở đây.
  if (!e.arena) {
    fang(fx, x, y, f, h * 1.3, 0.6, 0, 190);
    fang(fx, x, y, f, h * 1.3, -0.55, 45, 190, -1);
  }
  const a = rand(-0.5, 0.5) + (Math.random() < 0.5 ? 0.6 : -0.6), r = h * (e.crit ? 0.72 : 0.34);
  cut(fx, { x: x - f * Math.cos(a) * r, y: y - Math.sin(a) * r }, { x: x + f * Math.cos(a) * r, y: y + Math.sin(a) * r }, h, e.crit ? 70 : 25, { wide: h * (e.crit ? 0.15 : 0.06), open: e.crit ? 260 : 150 });
  sparks(fx, x, y, e.crit ? 8 : 4, h * 3, [LIME, PALE], { angle: f > 0 ? 0 : Math.PI, spread: 0.8, size: h / 170, life: 300 });
  if (e.crit) shade(fx, x, y, h * 0.6, 4, { dir: f, life: 300 });
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    slots.set(fx, slot);
    if (slot === 1) ambush(fx, c);
    else if (slot === 2) flurry(fx, c);
    else if (slot === 3) devour(fx, c);
    else basic(fx, c);
    return true;
  },
  hit,
  cue,
};
