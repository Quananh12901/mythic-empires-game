/**
 * Hiệu ứng chiêu của Kael: võ thuật hoang dã, lực nén trong nắm đấm. Chỉ vẽ đẹp hơn, không đổi chiêu hay nhịp.
 * Đấu trường: đòn vẽ theo sự kiện trúng thật (HeroPerformer gọi `strike`, `finisher`, `skyDragon`).
 * Sân nhìn từ xa: không có sự kiện từng cú, nên `cast` hẹn giờ theo đúng bảng mốc của chiêu.
 */
import { SKILL_TUNING } from '../../../config/heroes';
import { COMBO, COMBO_CONFIG, type Hand, type HitKind } from '../../../heroes/combo';
import type { FightFx } from '../../FightFx';
import { afterimages, at, clamp01, dim, easeIn, easeOut, groundWave, implode, motes, rand, speedLines, sprite } from '../../vfx/kit';
import { texNeedle, texWave } from '../../vfx/textures';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { texScale } from './art';
import type { CastFx, HeroBody, HeroVfx } from '../heroVfx';
import { arm, armOf, bite, breath, cinders, claw, cone, eyeOf, fire, fistShot, heat, longBody, phantomFist, pop, rings, scorch, shards, slab, slabRing, soot, trench, EMBERS, type Facing, type Pt } from './forms';

const EMBER = 0xe8481a;

// ------------------------------------------------------------------ quyền

/** Một cú đấm: vệt tay, nón nén, vảy văng. Dạng rồng thêm một nắm đấm lửa phóng tới. */
export function strike(fx: FightFx, sh: Pt, fist: Pt, facing: Facing, h: number, hand: Hand, kind: Exclude<HitKind, 'finisher'>, index: number, dragon: boolean): void {
  const flurry = kind === 'flurry', power = flurry ? 0.62 + 0.03 * Math.min(10, index) : kind === 'cross' ? 1 : 0.82;
  arm(fx, sh, fist, hand, h, flurry ? 120 : 170);
  const tilt = flurry ? (hand === 'L' ? -0.2 : 0.16) * rand(0.6, 1.4) : 0;
  cone(fx, fist.x + facing * h * 0.05, fist.y, facing, h * 0.62 * power, { rot: tilt, life: flurry ? 150 : 230 });
  if (kind === 'cross') rings(fx, fist.x, fist.y, facing, h * 0.55, 2, h * 0.45, { life: 300 });
  if (flurry) {
    // Hai bóng quyền lệch cao thấp, trái ở trên, phải ở dưới: dồn dập nhưng từng cú vẫn tách nhau.
    const lane = hand === 'L' ? -1 : 1;
    phantomFist(fx, fist.x + facing * h * 0.05, fist.y + lane * h * rand(0.13, 0.3), facing, h, lane * -0.14);
    phantomFist(fx, fist.x - facing * h * 0.02, fist.y + lane * h * rand(-0.02, 0.1) - h * 0.16, facing, h * 0.8, lane * 0.1, 26);
    if (index % 3 === 0) shards(fx, fist.x, fist.y, facing, h * 0.85, 2);
  } else shards(fx, fist.x, fist.y, facing, h * 0.9, kind === 'cross' ? 4 : 2);
  if (dragon && !flurry) fistShot(fx, fist.x, fist.y, facing, h, { size: 0.42, reach: 0.45, life: 200 });
  cinders(fx, fist.x, fist.y, facing, h, flurry ? 2 : 5);
}

/** Long Quyền: đầu rồng ngoạm tới từ nắm đấm, phễu khí nén, đất trồi phiến. */
export function finisher(fx: FightFx, fist: Pt, facing: Facing, groundY: number, h: number): void {
  const { x, y } = fist;
  pop(fx, x, y, h * 1.1);
  bite(fx, x - facing * h * 0.1, y - h * 0.05, facing, h * 1.45, h * 0.62, { life: 560 });
  cone(fx, x + facing * h * 0.12, y, facing, h * 1.25, { life: 300, push: 0.5 });
  rings(fx, x + facing * h * 0.45, y, facing, h * 0.95, 3, h);
  scorch(fx, x + facing * h * 0.1, groundY, h * 0.85);
  trench(fx, x, x + facing * h * 1.2, groundY, h, 6, 130);
  shards(fx, x, y, facing, h, 7, 2, { speed: 4.4 });
  cinders(fx, x, y, facing, h, 14, { speed: 5.5 });
  soot(fx, x + facing * h * 0.3, groundY, h, 6, { drift: facing * h * 0.4 });
}

/** Tụ lực trước Long Quyền: than hút vào nắm đấm, vòng nén khép lại. */
function gatherFist(fx: FightFx, p: Pt, facing: Facing, h: number, ms: number): void {
  implode(fx, p.x, p.y, h * 0.55, ms, EMBERS, 14, { additive: false });
  for (let i = 0; i < 2; i++) closing(fx, p, facing, h * (0.9 - i * 0.2), ms * 0.5, i * ms * 0.42);
}
/** Vòng nén khép về một điểm: khí bị ép vào nắm đấm. */
function closing(fx: FightFx, p: Pt, facing: Facing, size: number, ms: number, delay = 0): void {
  sprite(fx, texWave(fx.scene), p.x, p.y, EMBER, ms, (im, u) => {
    const k = 1.05 - 0.95 * easeIn(u);
    im.setScale((facing * size * k * 0.5) / 512, (size * k) / 512).setAlpha(0.85 * clamp01(u * 5) * (1 - 0.3 * u));
  }, { delay, additive: false, depth: fx.depthTop - 6 });
}

// ------------------------------------------------------------------ Thiên Long Phá Giới

/** Rồng rướn từ đất sau lưng, vòng qua đầu Kael rồi chúi vào nắm đấm (đơn vị h, gốc ở nắm đấm, quay phải). */
const REAR: readonly (readonly [number, number])[] = [[-1.2, 0.62], [-1.42, 0.24], [-1.3, -0.22], [-0.92, -0.62], [-0.46, -0.66], [-0.16, -0.36], [0, 0]];
const REAR_PATH = (() => {
  const out: { x: number; y: number; s: number }[] = [];
  const g = (i: number) => REAR[Math.min(REAR.length - 1, Math.max(0, i))];
  for (let i = 0; i < REAR.length - 1; i++) for (let j = 0; j < 12; j++) {
    const t = j / 12, [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const f = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
    const x = f(0), y = f(1), q = out[out.length - 1];
    out.push({ x, y, s: q ? q.s + Math.hypot(x - q.x, y - q.y) : 0 });
  }
  const q = out[out.length - 1];
  out.push({ x: 0, y: 0, s: q.s + Math.hypot(q.x, q.y) });
  return out;
})();
/** Độ dài đoạn rướn (đơn vị h). */
const COIL = REAR_PATH[REAR_PATH.length - 1].s;
/** Đường rồng bay: s âm là đoạn rướn sau lưng, s dương lao thẳng và uốn lượn. */
function dragonPath(h: number, sway: number, wave: (s: number, u: number) => number) {
  return (s: number, u: number): Pt => {
    if (s >= 0) return { x: s, y: wave(s, u) };
    const want = Math.max(0, COIL + s / h);
    let i = 1;
    while (i < REAR_PATH.length - 1 && REAR_PATH[i].s < want) i++;
    const p = REAR_PATH[i - 1], q = REAR_PATH[i], k = clamp01((want - p.s) / (q.s - p.s || 1));
    const w = Math.sin(want * 4.5 - u * 11) * sway * Math.min(1, want) * clamp01((COIL - want) * 2);
    return { x: (p.x + (q.x - p.x) * k + w) * h, y: (p.y + (q.y - p.y) * k) * h };
  };
}

/** Lấy đà: rồng trồi từ đất sau lưng, rướn qua đầu Kael, thu cổ gầm một nhịp rồi chúi vào nắm đấm. */
function skyCoil(fx: FightFx, c: CastFx, ms: number): void {
  const { x, y, h, facing } = c, hole = x - facing * h * 0.86;
  dim(fx, 0x16040a, 0.5, ms + 500);
  scorch(fx, hole, y, h * 0.6, ms + 900);
  slabRing(fx, hole, y, h * 0.34, h * 0.32, 7, ms + 300);
  soot(fx, hole, y, h, 5, { life: 900 });
  scorch(fx, x, y, h * 0.55, ms + 500, 120);
  longBody(fx, x + facing * h * 0.34, y - h * 0.62, facing, ms + 20, (c.body?.depth ?? y) - 0.4, dragonPath(h, 0.05, () => 0), (u) => {
    // trồi lên tới trên đầu (0..0,6), thu cổ (0,6..0,85), chúi (0,85..1)
    const HOLD = -1.12, BACK = -1.34;
    const s = u < 0.6 ? -COIL + (COIL + HOLD) * easeOut(u / 0.6) : u < 0.82 ? HOLD + (BACK - HOLD) * Math.sin(((u - 0.6) / 0.22) * 1.57) : BACK * (1 - easeIn((u - 0.82) / 0.18)) - 0.02;
    return { head: s * h, start: -COIL * h, length: h * 3, thick: h * (0.4 + 0.18 * clamp01(u * 1.6)), open: clamp01((u - 0.45) * 4) * (0.8 + 0.2 * Math.sin(u * 60)), alpha: clamp01(u * 7) };
  });
  motes(fx, x, y, 12, h * 0.7, h * 1.2, EMBERS, { life: ms * 1.2, additive: false });
}

/**
 * Rồng đỏ vàng phóng khỏi nắm đấm: thân dài nối đốt uốn lượn qua hết dải đòn trong 0,98 giây, rồi ngóc lên tan thành vảy.
 */
export function skyDragon(fx: FightFx, fist: Pt, facing: Facing, length: number, groundY: number, h: number, depth: number): void {
  const LIFE = 1400, FLY = 0.7, len = length, { x, y } = fist;
  pop(fx, x, y, h * 1.3);
  cone(fx, x + facing * h * 0.25, y, facing, h * 1.15, { life: 240, push: 0.8 });
  rings(fx, x + facing * h * 0.65, y, facing, h * 0.95, 3, h * 1.3, { life: 330, gap: 50 });
  const amp = h * 0.26, size = Math.min(h * 0.72, length * 0.3), body = Math.min(h * 4.2, length * 0.95);
  const reachAt = (u: number) => len * easeOut(clamp01(u / FLY));
  const path = dragonPath(h, 0.05, (s, u) => {
    const lift = u > FLY ? easeIn(clamp01((u - FLY) / (1 - FLY))) : 0;
    const swing = Math.sin(s / (h * 0.62) - u * 13) * amp * clamp01(s / (h * 0.9));
    return swing - lift * h * 0.9 * clamp01((s - len * 0.45) / (len * 0.5)) ** 2 - h * 0.08 * clamp01(s / h);
  });
  longBody(fx, x, y, facing, LIFE, depth, path, (u) => ({
    head: reachAt(u) + h * 0.05, start: -COIL * h, length: body, thick: size * (0.75 + 0.25 * clamp01(u * 6)),
    open: u < FLY * 0.8 ? 0.75 + 0.25 * Math.sin(u * 30) : clamp01(1 - (u - FLY * 0.8) * 9) * 0.8 + 0.1,
    alpha: clamp01(u * 30) * clamp01((1 - u) * 4.2),
  }));
  // Đất trồi, than bắn dọc đường bay, đúng lúc đầu rồng lướt qua.
  const n = fx.reduced ? 3 : 8;
  for (let i = 1; i <= n; i++) {
    const k = i / n, px = x + facing * len * k * 0.96, ms = LIFE * FLY * (1 - Math.cbrt(1 - k * 0.98));
    at(fx, ms, () => {
      slab(fx, px, groundY + (i % 2 ? h * 0.12 : -h * 0.08), h * rand(0.26, 0.44), facing * rand(0.2, 0.5), 800);
      cinders(fx, px, groundY - h * 0.1, facing, h, 3, { angle: -1.2, spread: 0.6 });
      if (i % 2) fire(fx, px, groundY + 2, 2, h * 0.42, h * 0.2, 520);
      if (i % 3 === 1) soot(fx, px, groundY, h * 0.8, 2, { life: 800 });
    });
  }
  for (const k of [0.25, 0.6, 0.95]) scorch(fx, x + facing * len * k, groundY, h * 0.62, 1200, LIFE * FLY * (1 - Math.cbrt(1 - k)));
  at(fx, LIFE * 0.8, () => shards(fx, x + facing * (len - body * 0.35), y - h * 0.15, facing, h, 14, 2, { angle: -1.2, spread: 1.6, speed: 1.8, life: 800 }));
}

// ------------------------------------------------------------------ Long Hoá và chiêu dạng rồng

/** Nguyên Thuỷ Long Hoá: đất nứt dưới chân, vuốt xé toạc từ trong ra, đầu rồng gầm dựng lên. */
function dragonForm(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing } = c, half = SKILL_TUNING.longhoa.castTime / 2;
  dim(fx, 0x1a0408, 0.55, half + 700);
  scorch(fx, x, y, h * 1.05, 1700);
  implode(fx, x, y - h * 0.5, h * 0.95, half, EMBERS, 18, { additive: false });
  for (let i = 0; i < 2; i++) closing(fx, { x, y: y - h * 0.5 }, facing, h * 2.1, half * 0.65, i * half * 0.35);
}
export function dragonBurst(fx: FightFx, x: number, y: number, facing: Facing, h: number, depth: number): void {
  const mid = y - h * 0.6;
  pop(fx, x, mid, h * 1.5);
  bite(fx, x - facing * h * 0.25, y - h * 0.75, facing, h * 2.3, h * 0.6, { rot: -0.75, life: 950, depth: depth - 0.45, snap: 0.6 });
  claw(fx, x, mid, facing, h * 1.5, { life: 360 });
  claw(fx, x, mid, -facing as Facing, h * 1.3, { life: 360, delay: 70 });
  groundWave(fx, x, y, h * 1.5, EMBER, 460, { additive: false });
  slabRing(fx, x, y, h * 0.95, h * 0.46, 10, 1000);
  fire(fx, x, y + 2, 10, h * 0.85, h * 0.75, 700, { depth: depth - 0.3 });
  soot(fx, x, y, h * 1.4, 8, { spread: h });
  shards(fx, x, mid, 1, h * 1.2, 16, 5, { angle: -Math.PI / 2, spread: 1.7, speed: 3.6, life: 850 });
}

/**
 * Cuồng Long Loạn Vũ: gầm phun lửa, rồi mưa nắm đấm. Mỗi nhịp một quyền lớn, bốn quyền nhỏ nối đuôi lấp kín khoảng giữa hai nhịp.
 * Sau cú thứ chín thì lặng: than và khí hút về nắm đấm. Rồi cú cuối nổ một lần thật lớn.
 */
function rampage(fx: FightFx, c: CastFx): void {
  const t = SKILL_TUNING.cuonglong, { h, body } = c, u = h * 0.78, flurry = t.hits - 1, pause = t.firstAt + (flurry - 1) * t.gap + 130;
  scorch(fx, c.x, c.y, h * 0.85, t.duration);
  const eye = eyeOf(body, c.x, c.y, c.facing, h);
  breath(fx, eye.x + c.facing * h * 0.08, eye.y + h * 0.06, c.facing, u, 6, h * 0.55, { rot: 0.1 });
  const side = (): Facing => (body && body.scaleX < 0 ? -1 : 1);
  for (let i = 0; i < flurry; i++) {
    const hand: Hand = i % 2 ? 'R' : 'L';
    at(fx, t.firstAt + i * t.gap, () => {
      const a = armOf(body);
      if (!a || !body) return;
      const f = side(), { fist } = a, from = { x: body.x + f * h * 0.22, y: body.y - h * 0.5 };
      arm(fx, a.shoulder, fist, hand, u, 150);
      fistShot(fx, from.x, fist.y, f, h, { size: 0.42 + 0.03 * (i % 3), reach: 0.95, life: 210, tilt: hand === 'L' ? -0.08 : 0.1 });
      const small = fx.reduced ? 1 : i === flurry - 1 ? 2 : 4;
      for (let j = 0; j < small; j++) {
        const lane = (((i * 4 + j) * 0.618) % 1) - 0.5;
        fistShot(fx, from.x - f * h * 0.06, from.y + lane * h * 0.72, f, h, { size: rand(0.24, 0.34), reach: rand(0.72, 1.05), tilt: lane * 0.5, delay: ((j + 1) * t.gap) / (small + 1), life: 170 });
      }
      cone(fx, fist.x + f * h * 0.06, fist.y, f, h * 0.5, { life: 150, rot: hand === 'L' ? 0.18 : -0.12 });
      cinders(fx, fist.x, fist.y, f, u, 4);
      if (i % 3 === 2) {
        slabRing(fx, c.x + f * h * 0.25, body.y, h * 0.5, h * 0.22, 5, 480);
        soot(fx, c.x + f * h * 0.3, body.y, u, 2, { life: 600 });
      }
    });
  }
  at(fx, pause, () => {
    if (body?.active) gatherFist(fx, { x: body.x - side() * h * 0.2, y: body.y - h * 0.46 }, side(), h * 1.15, t.finalAt - pause - 40);
  });
  // Nắm đấm lớn rời tay sớm một chút để chạm đích đúng lúc địch mất máu.
  at(fx, t.finalAt - 50, () => {
    if (body?.active) fistShot(fx, body.x + side() * h * 0.2, body.y - h * 0.5, side(), h, { size: 0.95, reach: 1.15, life: 420 });
  });
  at(fx, t.finalAt, () => {
    if (!body?.active) return;
    const f = side(), y = body.y - h * 0.5, x = body.x + f * h * 0.95;
    heavy(fx, x, y, body.y, f, h * 1.25);
    trench(fx, body.x + f * h * 0.4, body.x + f * h * 1.9, body.y, h, 6, 140);
    groundWave(fx, x, body.y, h * 1.5, EMBER, 460, { additive: false, alpha: 0.8 });
    shakeScreen(fx.scene, fx.soft ? SHAKE_PX.medium : SHAKE_PX.heavy, 220);
  });
}

/** Cú đấm thẳng dồn cả thân: phễu nén, ba vòng khí, mảnh vỡ và phiến đất trồi quanh chỗ trúng. */
export function heavy(fx: FightFx, x: number, y: number, groundY: number, facing: Facing, h: number): void {
  pop(fx, x, y, h * 0.95);
  cone(fx, x + facing * h * 0.1, y, facing, h, { life: 300, push: 0.6 });
  rings(fx, x + facing * h * 0.2, y, facing, h * 0.75, 3, h * 0.85, { life: 360 });
  slabRing(fx, x, groundY, h * 0.42, h * 0.3, 5, 640);
  shards(fx, x, y, facing, h, 8, 2, { speed: 4.2 });
  cinders(fx, x, y, facing, h, 9, { speed: 5 });
  soot(fx, x, groundY, h * 0.8, 4);
}

// ------------------------------------------------------------------ Long Thần Nhất Quyền: năm nhịp

/** Tĩnh: gió ngừng, than hồng trôi ngược về nắm đấm, vòng nén khép chậm dần. */
export function godStill(fx: FightFx, x: number, y: number, facing: Facing, h: number): void {
  const ms = SKILL_TUNING.longthan.still + SKILL_TUNING.longthan.eyes, p = { x: x - facing * h * 0.1, y: y - h * 0.5 };
  implode(fx, p.x, p.y, h * 1.15, ms, EMBERS, 26);
  for (let i = 0; i < 3; i++) closing(fx, p, facing, h * (1.9 - 0.35 * i), ms * 0.42, i * ms * 0.26);
  scorch(fx, x, y, h * 0.7, ms + 900);
  // sỏi bật khỏi đất, lơ lửng
  for (let i = 0; i < (fx.reduced ? 3 : 9); i++) slab(fx, x + rand(-0.85, 0.85) * h, y + rand(-0.1, 0.16) * h, h * rand(0.06, 0.15), rand(-0.8, 0.8), ms + 500, rand(0, ms * 0.6));
}

/** Mở mắt: khe mắt rồng đỏ rực kéo vệt dài, tim đập một nhịp. */
export function godEyes(fx: FightFx, eye: Pt, facing: Facing, h: number): void {
  const d = fx.depthTop + 20;
  sprite(fx, texNeedle(fx.scene), eye.x, eye.y, 0xff2a14, 620, (im, u) => {
    const w = easeOut(clamp01(u / 0.18));
    im.setPosition(eye.x - facing * h * 0.02, eye.y - h * 0.02 * u).setScale(-facing * (h / 256) * (0.25 + 0.75 * w) * (1 - 0.4 * u), (h / 256) * 1.7 * (1 - 0.6 * u)).setAlpha(clamp01((1 - u) * 1.6)).setRotation(facing * 0.12);
  }, { depth: d }).setOrigin(0.93, 0.5);
  sprite(fx, 'fx-star', eye.x, eye.y, 0xffd0a0, 420, (im, u) => im.setDisplaySize(h * 0.34 * (1 - 0.5 * u), h * 0.12 * (1 - u))
    .setAlpha(1 - u), { depth: d + 1 });
  sprite(fx, 'fx-glow', eye.x, eye.y, 0xff1a0a, 620, (im, u) => im.setScale((h * 0.5) / 128).setAlpha(0.8 * (1 - u)), { depth: d - 1 });
  for (const k of [0, 130]) groundWave(fx, eye.x - facing * h * 0.2, eye.y + h * 0.75, h * (k ? 1 : 0.7), 0xc42412, 360, { delay: k, additive: false, depth: fx.depthTop - 40 });
  breath(fx, eye.x + facing * h * 0.08, eye.y + h * 0.05, facing, h * 0.42, 3, h * 0.24, { rot: 0.35, life: 300, delay: 90 });
}

/** Lướt: bóng rồng đỏ kéo dọc đường, đất xé hai bên. */
export function godDash(fx: FightFx, body: HeroBody | undefined, x: number, y: number, toX: number, toY: number, facing: Facing, h: number): void {
  const ms = SKILL_TUNING.longthan.dash, dir: Facing = toX === x ? facing : toX > x ? 1 : -1;
  speedLines(fx, dir, 0xff9a50, 360, 14);
  if (body) {
    const dx = toX - x, dy = toY - y;
    afterimages(fx, body, body.x + dx, body.y + dy, 5, 0x7a120c, 460, { solid: true, additive: false, stagger: ms / 6, alpha: 0.75, depth: fx.depthTop - 245 });
    afterimages(fx, body, body.x + dx, body.y + dy, 5, 0xff6a20, 300, { stagger: ms / 6, alpha: 0.5, depth: fx.depthTop - 244 });
  }
  trench(fx, x, toX, (y + toY) / 2, h, Math.min(10, 3 + Math.round(Math.abs(toX - x) / (h * 0.3))), ms * 0.9, { size: 0.24, life: 1100 });
  scorch(fx, (x + toX) / 2, (y + toY) / 2, Math.max(h * 0.5, Math.abs(toX - x) * 0.45), 1500, ms * 0.4);
  soot(fx, x, y, h, 5, { drift: -dir * h * 0.4 });
}

/** Gầm (đòn kết liễu, Cuồng Bạo): sóng đỏ loang trên đất, phiến đá bật quanh chân, hơi lửa phụt lên. */
export function roarBlast(fx: FightFx, body: HeroBody | undefined, x: number, y: number, facing: Facing, h: number): void {
  const m = eyeOf(body, x, y, facing, h);
  for (const k of [0, 90, 180]) groundWave(fx, x, y, h * (1 + k / 160), EMBER, 420, { delay: k, additive: false, alpha: 0.8 });
  slabRing(fx, x, y, h * 0.75, h * 0.28, 8, 700);
  scorch(fx, x, y, h * 0.9);
  breath(fx, m.x + facing * h * 0.08, m.y + h * 0.05, facing, h * 0.8, 9, h * 0.7, { rot: -0.45 });
  soot(fx, x, y, h, 5, { spread: h * 0.8 });
}

/** Ngưng: khí nén đứng im thành phễu trước nắm đấm, tàn than treo giữa không trung. */
export function godFreeze(fx: FightFx, fist: Pt, facing: Facing, h: number): void {
  const ms = SKILL_TUNING.longthan.freeze, { x, y } = fist;
  cone(fx, x + facing * h * 0.08, y, facing, h * 0.62, { life: 200, push: 0.12 });
  // Ba vòng nén mỏng khép về đầu nắm đấm, vòng sau hiện khi vòng trước đã siết xong.
  for (let i = 0; i < 3; i++) sprite(fx, texWave(fx.scene), x, y, i === 2 ? 0xffb050 : EMBER, ms - i * 110, (im, u) => {
    const k = (0.95 - 0.2 * i) * (1 - 0.62 * easeOut(u));
    im.setPosition(x + facing * h * (0.1 + 0.12 * i), y).setScale((h * k * 0.34) / 512, (h * k) / 512).setAlpha(0.9 * clamp01(u * 8) * clamp01((1 - u) * 12));
  }, { delay: i * 110, depth: fx.depthTop + 3 });
  for (let i = 0; i < (fx.reduced ? 5 : 18); i++) {
    const px = x + rand(-1.5, 1) * h, py = y + rand(-0.75, 0.55) * h, s = (h * rand(0.02, 0.055)) / 64;
    sprite(fx, i % 3 ? 'fx-dot' : texScale(fx.scene), px, py, i % 3 ? EMBERS[i % 4] : 0xffffff, ms, (im, u) => im.setPosition(px, py - h * 0.015 * u).setScale(s * (i % 3 ? 3 : 1.7)).setAlpha(clamp01(u * 9) * clamp01((1 - u) * 20)), { additive: i % 3 > 0, depth: fx.depthTop - 200 }).setRotation(i);
  }
  heat(fx, x, y, h * 0.55, ms, 0.55);
}

/** Bóng rồng nguyên thuỷ sau lưng, cùng tư thế: khối đỏ sẫm có viền than, lao theo cú đấm rồi tan. */
export function godSpirit(fx: FightFx, key: string, x: number, y: number, sx: number, sy: number, ox: number, oy: number, facing: Facing, depth: number): void {
  if (!fx.scene.textures.exists(key)) return;
  const hold = SKILL_TUNING.longthan.freeze, life = hold + 520, cut = hold / life;
  for (const [tint, add, k, a] of [[0x4a0c0c, false, 1.05, 0.55], [0xb5341a, false, 1, 0.62], [0xffa050, true, 1, 0.75]] as const) {
    sprite(fx, key, x, y, tint, life, (im, u) => {
      const v = u < cut ? 0 : (u - cut) / (1 - cut), e = easeOut(v), up = easeOut(clamp01(u / (cut * 0.5)));
      const breathe = 1 + 0.012 * Math.sin(u * 40);
      im.setPosition(x + facing * 170 * e, y).setScale(sx * k * (0.9 + 0.1 * up) * breathe * (1 + 0.18 * e), sy * k * (0.9 + 0.1 * up) * breathe * (1 + 0.05 * e)).setAlpha(a * up * (1 - v));
    }, { additive: add, depth: depth + (add ? 0.02 : k > 1 ? 0 : 0.01) }).setOrigin(ox, oy);
  }
}

/** Bùng: nền than loé đỏ một nhịp, đầu rồng khổng lồ gầm xuyên đích, phễu nén nổ dây chuyền, đất rẽ đôi. */
export function godBurst(fx: FightFx, fist: Pt, facing: Facing, length: number, groundY: number, h: number): void {
  const { x, y } = fist;
  if (!fx.reduced && !fx.soft) {
    // Nền đỏ gắt sau lưng Kael: dáng tướng thành bóng rõ trong đúng khoảnh khắc chạm.
    const v = fx.scene.cameras.main.worldView, bg = fx.scene.add.rectangle(v.centerX, v.centerY, v.width * 1.2, v.height * 1.2, 0xb52a0c).setDepth(4745);
    fx.add([bg], 130, (u) => bg.setAlpha(0.6 * (1 - u)));
  }
  pop(fx, x, y, h * 1.5);
  speedLines(fx, facing, 0xffa050, 420, 18);
  // Dừng trước mép khung nhìn để cả cái đầu còn trọn trên màn; màn dọc hẹp thì đầu nhỏ lại.
  const view = fx.scene.cameras.main.worldView, room = facing > 0 ? view.right - x : x - view.x;
  const size = Math.min(h * 1.75, Math.max(h * 1.1, room * 1.05));
  const reach = Math.max(h * 0.12, Math.min(length * 0.92 - h * 1.5, h * 1.3, room - size * 0.62));
  bite(fx, x + facing * h * 0.02, y - h * 0.06, facing, size, reach, { life: 900, snap: 0.55 });
  cone(fx, x + facing * h * 0.25, y, facing, h * 1.15, { life: 280, push: 0.9 });
  rings(fx, x + facing * h * 0.6, y, facing, h * 1.1, 5, length * 0.95, { life: 620, gap: 58 });
  trench(fx, x, x + facing * length, groundY, h, 16, 340, { size: 0.42, life: 1300 });
  for (let i = 0; i < 4; i++) scorch(fx, x + facing * length * (0.05 + 0.29 * i), groundY, h * (0.62 - 0.05 * i), 1900, i * 80);
  groundWave(fx, x, groundY, h * 1.6, EMBER, 520, { additive: false });
  for (let i = 0; i < 5; i++) {
    const px = x + facing * length * (0.12 + 0.2 * i);
    fire(fx, px, groundY + 2, 3, h * 0.55, h * 0.24, 760, { delay: 90 + i * 60 });
    soot(fx, px, groundY, h * 1.1, 3, { delay: 160 + i * 60, drift: facing * h * 0.35, life: 1300 });
  }
  shards(fx, x, y, facing, h * 1.1, 16, 5, { speed: 5, life: 900 });
  cinders(fx, x, y, facing, h, 26, { speed: 7, spread: 0.5 });
}

// ------------------------------------------------------------------ nối vào trận

let swing = 0;

export const vfx: HeroVfx = {
  cast(fx, c) {
    const { h, body, facing } = c;
    switch (c.action) {
      case 'combo':
        if (!c.arena) farCombo(fx, c);
        at(fx, COMBO_CONFIG.charge.from, () => {
          const m = body?.active ? { x: body.x - facing * h * 0.2, y: body.y - h * 0.5 } : null;
          if (m) gatherFist(fx, m, facing, h, COMBO_CONFIG.charge.to - COMBO_CONFIG.charge.from);
        });
        return true;
      case 'ultimate':
        skyCoil(fx, c, SKILL_TUNING.thienlong.hitAt);
        return true;
      case 'transform':
        dragonForm(fx, c);
        // Đấu trường có mốc transformBurst riêng (HeroPerformer).
        if (!c.arena) at(fx, SKILL_TUNING.longhoa.castTime / 2, () => dragonBurst(fx, c.x, c.y, facing, h * 1.4, body?.depth ?? c.y));
        return true;
      case 'dragonRampage':
      case 'rampage':
        rampage(fx, c);
        return true;
      case 'dragonGodFist':
      case 'godfist':
        return true; // năm nhịp vẽ theo sự kiện god* của trận
    }
    return false;
  },

  hit(fx, e) {
    const { x, y, groundY, facing, h } = e;
    if (e.arena) {
      if (e.kind === 'dragonUpper') heavy(fx, x, y, groundY, facing, h);
      else if (e.kind === 'ultimate' || e.kind === 'dragonGodFist' || e.kind === 'dragonGodWave') {
        // Phễu nén và đầu rồng đã chiếm chỗ: chỉ thêm mảnh vỡ ở đích.
        shards(fx, x, y, facing, h, 5, 1);
        cinders(fx, x, y, facing, h, 6);
      } else if (e.kind === 'dragonCounter') rings(fx, x, y, facing, h * 0.6, 2, h * 0.5);
      return true;
    }
    if (e.kind === 'basic' || e.kind === 'dragonBasic') {
      swing ^= 1;
      const u = Math.min(h, 130), fist = { x: x - facing * u * 0.14, y };
      strike(fx, { x: fist.x - facing * u * 0.42, y: y - u * 0.04 }, fist, facing, u, swing ? 'L' : 'R', swing ? 'jab' : 'cross', 0, e.kind === 'dragonBasic');
    } else {
      cinders(fx, x, y, facing, Math.min(h, 130), 4);
      if (e.crit) pop(fx, x, y, e.targetH * 0.7);
    }
    return true;
  },

  // Tàn than rơi quanh thân; dạng rồng thở ra hơi nóng theo nhịp.
  frame(fx, f) {
    const dragon = f.body.texture.key.startsWith('kael-dragon');
    if (fx.reduced || Math.random() > f.dt * (dragon ? 0.006 : 0.0022)) return;
    const { body, h } = f, side: Facing = body.scaleX < 0 ? -1 : 1;
    if (dragon && Math.random() < 0.18) {
      const e = eyeOf(body, body.x, body.y, side, h);
      soot(fx, e.x + side * h * 0.1, e.y + h * 0.08, h * 0.22, 1, { drift: side * h * 0.16, spread: 1, life: 620, alpha: 0.35, depth: body.depth + 0.1 });
      return;
    }
    motes(fx, body.x, f.groundY - h * rand(0, 0.5), 1, h * 0.32, h * 0.45, EMBERS, { additive: false, size: h / 170, life: 800, depth: body.depth - 0.1 });
  },
};

/** Bách Liệt Quyền ở sân nhìn từ xa: từng cú theo đúng bảng mốc của chuỗi. */
function farCombo(fx: FightFx, c: CastFx): void {
  for (const b of COMBO.hits) at(fx, b.at, () => {
    const a = armOf(c.body);
    if (!a || !c.body) return;
    const f: Facing = c.body.scaleX < 0 ? -1 : 1;
    if (b.kind === 'finisher') finisher(fx, a.fist, f, c.body.y, c.h);
    else strike(fx, a.shoulder, a.fist, f, c.h, b.hand, b.kind, b.index, false);
  });
}
