/**
 * Hiệu ứng của Ngưu Ma Vương: sức nặng. Mọi thứ là sắt, đồng và đá: vệt côn dày, đất nứt, tảng đá bật lên, vòng âm như vành trống đồng.
 * Trâu trắng pháp tướng là tranh vẽ sẵn (`fxart-bull_*`). Khối đặc có viền sẫm, cộng sáng chỉ để nhấn.
 */
import { NGUU_TUNING as T } from '../../../config/nguumavuong';
import type { FightFx } from '../../FightFx';
import { bigArt, feetOf, firstHit, hitSlot, live, onFloor, rim, sizeOf, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { afterimages, at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, groundWave, implode, motes, pillar, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import type { CastFx, HeroVfx, HitFx } from '../heroVfx';
import { texGong, texHoof, texHorns, texPlate, texSlab, texSweep } from './art';

const BRONZE = 0xc8843f;
const HOT = 0xffc878;
const PALE = 0xffeccb;
const DUST = 0x9a8266;
const EARTH = 0x5d4a36;
/** Màu lớp sáng phủ lên con trâu. */
const EMBERS = 0xff8a3c;

/** Chiêu đang ra: sân nhìn từ xa chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, 0 | 1 | 2 | 3>();
const overshoot = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;

// ------------------------------------------------------------------ hình khối riêng

/** Vệt côn quét nặng tay: tới nhanh, khựng ở cuối đường. `from`, `to`: góc khi quay mặt sang phải. */
function sweep(fx: FightFx, x: number, y: number, f: number, size: number, from: number, to: number, life = 300, delay = 0, squash = 0.7): void {
  const s = size / 512;
  sprite(fx, texSweep(fx.scene), x, y, WHITE, life, (im, u) => {
    const e = easeOut(clamp01(u / 0.45));
    im.setRotation(f * (from + (to - from) * e)).setScale(f * s * (0.86 + 0.18 * e), s * squash * (0.86 + 0.18 * e)).setAlpha(clamp01(u * 9) * clamp01((1 - u) * 2.6));
  }, { additive: false, delay });
}

/** Tảng đá bật khỏi đất quanh một vòng, đứng một lúc rồi chìm xuống. */
function slabs(fx: FightFx, x: number, y: number, radius: number, n: number, tall: number, delay = 0, life = 900): void {
  const count = Math.max(3, qty(fx, n)), turn = rand(0, 1);
  for (let i = 0; i < count; i++) {
    const a = ((i + turn) / count) * TAU, p = rim(x, y, radius * rand(0.9, 1.08), a), k = (tall / 236) * rand(0.7, 1.15), lean = Math.cos(a) * 0.5 + rand(-0.12, 0.12);
    sprite(fx, texSlab(fx.scene, i), p.x, p.y, WHITE, life * rand(0.85, 1.1), (im, u) => {
      const up = u < 0.14 ? overshoot(u / 0.14) : 1 - easeIn(clamp01((u - 0.62) / 0.38));
      im.setScale(k * (0.75 + 0.25 * up) * (i % 2 ? -1 : 1), k * Math.max(0.01, up)).setRotation(lean);
    }, { additive: false, delay: delay + rand(0, 36), depth: p.y + 1 }).setOrigin(0.5, 0.97);
  }
}

/** Mảnh đá văng lên rồi rơi lại. */
function chips(fx: FightFx, x: number, y: number, n: number, h: number, power = 1, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--)
    sparks(fx, x + rand(-0.2, 0.2) * h, y, 1, h * 4.2 * power, [WHITE], { tex: texSlab(fx.scene, i), tumble: true, additive: false, angle: -Math.PI / 2, spread: 0.85, gravity: h * 9.5, life: 760, size: (h * 0.17) / 236, delay });
}

const dust = (fx: FightFx, x: number, y: number, n: number, size: number, spread: number, delay = 0, drift = 0) =>
  smoke(fx, x, y, n, size, DUST, { spread, rise: size * 0.34, life: 820, alpha: 0.5, delay, drift, depth: y - 0.6 });

/** Vòng âm đồng lan sát đất. */
function gong(fx: FightFx, x: number, y: number, radius: number, life: number, delay = 0, alpha = 1): void {
  sprite(fx, texGong(fx.scene), x, y, WHITE, life, (im, u) => {
    const e = easeOut(u), s = (radius * 2) / 620;
    im.setScale(s * (0.16 + 0.84 * e), s * (0.16 + 0.84 * e) * 0.42).setAlpha(alpha * clamp01(u * 10) * (1 - easeIn(u)));
  }, { additive: false, delay, depth: fx.depthGround + 2 });
}

/** Vật nặng chạm đất: nứt, đá bật, bụi lan. */
function thud(fx: FightFx, x: number, y: number, radius: number, h: number, o: { slabs?: number; tall?: number; delay?: number } = {}): void {
  const d = o.delay ?? 0;
  crack(fx, x, y, radius, HOT, 1200, { delay: d, alpha: 0.75 });
  groundWave(fx, x, y, radius * 1.25, EARTH, 420, { delay: d, additive: false, alpha: 0.7 });
  if (o.slabs) slabs(fx, x, y, radius * 0.7, o.slabs, o.tall ?? h * 0.4, d);
  chips(fx, x, y, Math.ceil(radius / h * 5), h, 0.8, d);
  dust(fx, x, y, 5, h * 0.6, radius * 0.8, d);
}

// ------------------------------------------------------------------ Hỗn Thiết Côn (đòn thường)

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f } = c, hit = T.basic.hitAt;
  sweep(fx, x + f * h * 0.16, y - h * 0.44, f, h * 2, -1.05, 0.5, 320, hit - 110);
  thud(fx, x + f * h * 0.8, y + h * 0.04, h * 0.46, h, { slabs: 3, tall: h * 0.26, delay: hit - 10 });
}

// ------------------------------------------------------------------ Man Ngưu Xung Trận

/** Bò mộng bằng linh khí chạy trùm lên tướng; hết đường thì hất sừng rồi tan. */
function charge(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f, body } = c, h = sizeOf(c), m = T.manngu;
  const end = c.arena ? onFloor(true, { x: x + f * m.dashDist, y }) : { x: c.toX, y: c.toY };
  const run = m.dashEnd - m.dashStart, from = m.dashStart - 70, life = run + 70 + 300;
  const where = (ms: number): Spot => {
    if (live(body)) return { x: body.x, y: body.y };
    const go = clamp01((ms - 70) / run);
    return { x: x + (end.x - x) * go, y: y + (end.y - y) * go };
  };

  // lấy đà: cào móng, bụi hất ra sau
  for (const t of [0, 60, 120]) dust(fx, x - f * h * 0.35, y + 2, 2, h * 0.45, h * 0.2, t, -f * h * 0.7);
  implode(fx, x, y - h * 0.5, h * 0.9, m.dashStart + 40, [HOT, PALE], 12);

  let gone: Spot | null = null;
  const pose = (a: number, big: number) => (im: Phaser.GameObjects.Image, u: number, k: number) => {
    const ms = u * life, out = clamp01((ms - run - 70) / 300), beat = Math.sin(ms * 0.045);
    const p = gone ?? where(ms);
    if (out > 0 && !gone) gone = p;
    const toss = easeOut(clamp01(out * 2.2));
    im.setPosition(p.x + f * h * (0.16 + 0.35 * easeOut(out)), p.y + h * 0.08 - Math.abs(beat) * h * 0.05 * (1 - out)).setOrigin(0.42, 0.94);
    im.setScale(f * k * big, k * big).setRotation(f * (0.05 * beat * (1 - out) - 0.42 * toss)).setAlpha(a * clamp01(ms / 70) * (1 - easeIn(out)));
  };
  const back = { delay: from, depth: (live(body) ? body.depth : y) - 0.5 };
  bigArt(fx, 'bull_charge', x, y, h * 1.72, life, pose(0.94, 1), back);
  // Lớp sáng nhuộm cam và mờ: cộng thẳng màu trắng của tranh thì trên sân ban ngày trâu cháy sáng, mất nét vẽ.
  bigArt(fx, 'bull_charge', x, y, h * 1.72, life, pose(0.18, 1.02), { delay: from, depth: fx.depthTop - 20, additive: true, tint: EMBERS });
  at(fx, m.dashStart + 20, () => afterimages(fx, body, end.x, end.y, 3, BRONZE, 260, { alpha: 0.4, stagger: 60 }));

  // vó nện dọc đường: dấu móng, đá, bụi
  const steps = fx.reduced ? 3 : 6;
  for (let i = 0; i < steps; i++) {
    const t = m.dashStart + (run * (i + 0.4)) / steps;
    at(fx, t, () => {
      const p = where(t - from), hy = p.y + (i % 2 ? h * 0.07 : -h * 0.05);
      sprite(fx, texHoof(fx.scene), p.x, hy, WHITE, 1300, (im, u) => im.setScale((f * h * 0.3) / 192, (h * 0.16) / 128).setAlpha(clamp01((1 - u) * 2)), { additive: false, depth: fx.depthGround + 1 }).setRotation(0);
      chips(fx, p.x - f * h * 0.3, hy, 2, h, 0.55);
      dust(fx, p.x - f * h * 0.4, hy, 2, h * 0.55, h * 0.25, 0, -f * h * 0.5);
    });
  }
  // hất sừng: hai vệt cong đi lên như cặp sừng
  at(fx, m.dashEnd - 20, () => {
    const p = where(run + 70), tx = p.x + f * h * 0.85;
    for (const [dx, sz, d] of [[0, 1.5, 0], [0.3, 1.15, 50]] as const) sweep(fx, tx + f * h * dx, p.y - h * 0.5, f, h * sz, 0.75, -0.95, 330, d, 0.9);
    thud(fx, tx, p.y, h * 0.75, h, { slabs: 6, tall: h * 0.5 });
  });
}

// ------------------------------------------------------------------ Bình Thiên Hống

/** Đầu bò mộng bằng linh khí hiện sau lưng rồi gầm: ba vòng âm đồng, đất rung, và ba tấm giáp đồng xoay quanh thân. */
function roar(fx: FightFx, c: CastFx): void {
  const { x, y, body } = c, h = sizeOf(c), r = T.binhthienhong, tall = h * 1.9;
  implode(fx, x, y - h * 0.7, h * 1.3, r.hitAt - 30, [HOT, BRONZE], 20);
  dust(fx, x, y, 4, h * 0.5, h * 0.8);
  bigArt(fx, 'bull_roar', x, y - h * 1.05, tall, r.hitAt + 520, (im, u, k) => {
    const ms = u * (r.hitAt + 520), up = easeOut(clamp01(ms / r.hitAt)), after = clamp01((ms - r.hitAt) / 520), hit = ms >= r.hitAt;
    const shake = hit && !fx.reduced ? Math.sin(ms * 0.13) * h * 0.03 * (1 - after) : 0;
    const s = k * (0.55 + 0.35 * up + (hit ? 0.28 * overshoot(clamp01(after * 5)) : 0));
    im.setPosition(x + shake, y - h * (0.9 + 0.25 * up)).setScale(s).setAlpha((hit ? 1 - easeIn(after) : 0.75 * up) * (fx.soft ? 0.8 : 1));
  }, { depth: (live(body) ? body.depth : y) - 0.6 });
  at(fx, r.hitAt, () => {
    const p = feetOf(c), ground = c.y;
    const radius = c.arena ? r.radius : r.radius * 0.92;
    for (const [d, k] of [[0, 1], [110, 0.86], [220, 0.7]] as const) gong(fx, p.x, ground, radius * k, 620, d, 1 - d / 600);
    crack(fx, p.x, ground, h * 0.95, HOT, 1100, { alpha: 0.7 });
    slabs(fx, p.x, ground, h * 1.05, 7, h * 0.34);
    dust(fx, p.x, ground, 9, h * 0.75, radius * 0.7);
    chips(fx, p.x, ground, 6, h);
    guard(fx, c, h);
  });
}

/** Ba tấm giáp đồng bay quanh thân suốt lúc giảm sát thương. */
function guard(fx: FightFx, c: CastFx, h: number): void {
  const life = T.binhthienhong.guardMs, tall = h * 0.36;
  for (let i = 0; i < 3; i++) {
    sprite(fx, texPlate(fx.scene), c.x, c.y, WHITE, life, (im, u) => {
      if (!live(c.body)) return void im.setVisible(false);
      const a = (i / 3) * TAU + u * life * 0.0021, r = h * 0.56 * overshoot(clamp01(u * 12)), z = Math.sin(a);
      const s = (tall / 188) * (0.85 + 0.15 * z) * clamp01((1 - u) * 14);
      im.setPosition(c.body.x + Math.cos(a) * r, c.body.y - h * 0.44 + z * h * 0.1).setScale(s * (0.35 + 0.65 * Math.abs(z)), s);
      im.setDepth(c.body.depth + (z > 0 ? 0.35 : -0.35)).setTint(z > 0 ? WHITE : 0xa98a70).setAlpha(0.95);
    }, { additive: false });
  }
}

// ------------------------------------------------------------------ Bạch Ngưu Pháp Tướng

const LEAP = 150;

/** Trâu trắng khổng lồ đứng sau lưng, chồm lên rồi giáng hai móng trước xuống ba lần. */
function whiteBull(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), b = T.bachnguu;
  const last = b.stomps[b.stomps.length - 1], life = last.at + 560, tall = h * 3.05;
  const px = x - f * h * 1.42;
  // Sân làng có nhà cửa: trâu và vầng đồng đứng ngay sau lưng tướng, không chìm sau các công trình.
  const back = c.arena ? 0.8 : y - 1.5;
  dim(fx, 0x1d0f05, 0.62, life + 120);
  implode(fx, x, y - h * 0.6, h * 1.7, 420, [HOT, PALE, BRONZE], 30);
  // chân tượng: vầng đồng tròn sau lưng trâu
  sprite(fx, texGong(fx.scene), x, y, WHITE, life, (im, u) => {
    const ms = u * life, s = (h * 3.1) / 620 * easeOut(clamp01(ms / 420));
    im.setPosition(x - f * h * 0.55, y - h * 1.5).setScale(s).setRotation(f * ms * 0.0003).setAlpha(0.42 * clamp01((life - ms) / 380));
  }, { additive: false, depth: back });
  /** Góc chúi về trước: chồm lên giữa hai nhịp, giáng xuống đúng lúc dậm. */
  const lean = (ms: number): number => {
    let r = -0.1;
    for (const s of b.stomps) {
      const d = ms - s.at;
      if (d >= -LEAP && d < 0) r = -0.1 + 0.62 * easeIn((d + LEAP) / LEAP);
      else if (d >= 0) r = s === last ? 0.52 : 0.52 - 0.62 * easeOut(clamp01((d - 90) / 190));
    }
    return r;
  };
  const pose = (a: number) => (im: Phaser.GameObjects.Image, u: number, k: number) => {
    const ms = u * life, rise = easeOut(clamp01(ms / 430)), out = clamp01((ms - last.at - 160) / 400);
    im.setOrigin(0.23, 0.965).setPosition(px, y + h * 0.1 + h * 0.9 * (1 - rise)).setRotation(f * lean(ms)).setScale(f * k * (0.82 + 0.18 * rise), k * (0.82 + 0.18 * rise)).setAlpha(a * rise * (1 - easeIn(out)));
  };
  bigArt(fx, 'bull_rear', px, y, tall, life, pose(fx.soft ? 0.7 : c.arena ? 0.97 : 0.86), { depth: back + 0.1 });
  bigArt(fx, 'bull_rear', px, y, tall, life, pose(0.16), { depth: back + 0.15, additive: true, tint: EMBERS });
  dust(fx, px, y, 6, h * 0.9, h * 0.8, 60);

  b.stomps.forEach((s, i) => at(fx, s.at - 12, () => stomp(fx, onFloor(c.arena, feetOf(c)).x, y, s.radius, h, f, i)));
  motes(fx, x, y - h * 0.3, 14, h * 1.6, h * 1.5, [PALE, HOT], { delay: last.at + 160, life: 900, size: h / 90 });
}

function stomp(fx: FightFx, x: number, y: number, radius: number, h: number, f: number, i: number): void {
  const big = i === 2;
  // hai móng trước in xuống ngay trước mặt
  for (const side of [-1, 1]) sprite(fx, texHoof(fx.scene), x + f * h * 0.62, y + side * h * 0.16, WHITE, 1500, (im, u) => im.setScale((f * h * 0.62) / 192, (h * 0.3) / 128).setAlpha(clamp01((1 - u) * 2.2)), { additive: false, depth: fx.depthGround + 1.4 });
  gong(fx, x, y, radius * 1.04, big ? 760 : 560);
  crack(fx, x, y, radius * (big ? 1 : 0.8), HOT, big ? 1900 : 1100, { alpha: 0.9 });
  slabs(fx, x, y, radius * 0.86, big ? 14 : 8 + i * 2, h * (big ? 0.72 : 0.4 + 0.1 * i), 40, big ? 1250 : 700);
  if (big) slabs(fx, x, y, radius * 0.48, 7, h * 0.5, 0, 1100);
  dust(fx, x, y, big ? 14 : 8, h * (big ? 1.05 : 0.75), radius * 0.8);
  chips(fx, x, y, big ? 14 : 6, h, big ? 1.35 : 0.9);
  if (!big) return;
  flash(fx, 0xffdba6, 130);
  pillar(fx, x, y, h * 0.9, h * 3.2, BRONZE, 560, { core: PALE, alpha: 0.85, depth: y - 2 });
}

// ------------------------------------------------------------------ trúng đòn và nhịp riêng

/** Đôi sừng bật lên trên đầu kẻ vừa bị kéo về đánh Ngưu Ma Vương. */
function taunted(fx: FightFx, e: HitFx): void {
  if (fx.load > 320) return;
  const y = e.groundY - e.targetH - e.h * 0.16;
  sprite(fx, texHorns(fx.scene), e.x, y, WHITE, 1150, (im, u) => {
    const s = ((e.h * 0.4) / 192) * overshoot(clamp01(u * 7));
    im.setScale(s).setPosition(e.x + (u < 0.35 ? Math.sin(u * 90) * e.h * 0.015 : 0), y - e.h * 0.06 * u).setAlpha(clamp01((1 - u) * 4));
  }, { additive: false });
}

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e, slot = hitSlot(kind, slots.get(fx));
  if (kind === 'nguumavuongSkill2' || slot === 2) {
    if (!e.struct) taunted(fx, e);
    chips(fx, x, e.groundY, 2, h, 0.6);
    return true;
  }
  if (kind === 'nguumavuongThorn') {
    // Đòn dội: một tấm giáp loé lên trước mặt kẻ vừa đánh.
    sprite(fx, texPlate(fx.scene), x, y, WHITE, 240, (im, u) => im.setPosition(x - f * h * 0.3 * (1 - easeOut(u)), y).setScale((h * 0.42 / 188) * (1.1 - 0.3 * u)).setAlpha(envelope(u, 0.12, 0.5)), { additive: false });
    sparks(fx, x, y, 4, h * 2.6, [HOT, PALE], { angle: f > 0 ? 0 : Math.PI, spread: 0.8, size: h / 160, life: 300 });
    return true;
  }
  if (kind === 'nguumavuongSkill1' || slot === 1) {
    sparks(fx, x, y, 7, h * 3.4, [HOT, PALE, BRONZE], { angle: f > 0 ? -0.7 : Math.PI + 0.7, spread: 0.6, size: h / 130, life: 420 });
    chips(fx, x, e.groundY, 4, h);
    dust(fx, x, e.groundY, 3, h * 0.5, h * 0.3);
    return true;
  }
  if (kind === 'nguumavuongSkill3' || slot === 3) {
    chips(fx, x, e.groundY, 3, h, 0.9);
    return true;
  }
  if (kind === 'nguumavuongCleave' || kind === 'nguumavuongQuake') {
    sparks(fx, x, y, 4, h * 2.6, [HOT, BRONZE], { angle: f > 0 ? -0.3 : Math.PI + 0.3, spread: 0.7, size: h / 150, life: 340 });
    chips(fx, x, e.groundY, 2, h, 0.6);
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên vệt côn vẽ ở đây.
  if (!e.arena && firstHit(slots, fx)) sweep(fx, x - f * h * 0.55, e.groundY - h * 0.45, f, h * 1.8, -0.8, 0.5, 280);
  sparks(fx, x, y, e.crit ? 9 : 6, h * 3, [HOT, PALE, BRONZE], { angle: f > 0 ? 0.1 : Math.PI - 0.1, spread: 0.75, size: h / 135, life: 380 });
  if (!e.arena) dust(fx, x, e.groundY, 3, h * 0.45, h * 0.3);
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    slots.set(fx, slot);
    if (slot === 1) charge(fx, c);
    else if (slot === 2) roar(fx, c);
    else if (slot === 3) whiteBull(fx, c);
    else basic(fx, c);
    return true;
  },
  hit,
  // Bình Thiên Đại Thánh: cú côn nện nứt đất.
  cue(fx, c) {
    if (c.cue !== 'quake') return;
    const h = sizeOf(c);
    flash(fx, 0xffdba6, 70);
    gong(fx, c.x, c.y, c.n, 620);
    thud(fx, c.x, c.y, c.n * 0.78, h, { slabs: 9, tall: h * 0.55 });
    slabs(fx, c.x, c.y, c.n * 0.9, 9, h * 0.32, 60, 700);
    pillar(fx, c.x, c.y, h * 0.42, h * 1.7, BRONZE, 380, { core: PALE, alpha: 0.7, depth: c.y - 2 });
  },
};
