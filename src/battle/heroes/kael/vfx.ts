/**
 * Hiệu ứng chiêu của Kael: võ thuật hoang dã, lực nén trong nắm đấm. Chỉ vẽ đẹp hơn, không đổi chiêu hay nhịp.
 * Đấu trường: đòn vẽ theo sự kiện trúng thật (HeroPerformer gọi `strike`, `finisher`, `skyDragon`).
 * Sân nhìn từ xa: không có sự kiện từng cú, nên `cast` hẹn giờ theo đúng bảng mốc của chiêu.
 */
import { SKILL_TUNING } from '../../../config/heroes';
import { KAEL } from '../../../config/kael';
import { COMBO, COMBO_CONFIG, type Hand, type HitKind } from '../../../heroes/combo';
import type { FightFx } from '../../FightFx';
import { at, clamp01, dim, easeIn, easeOut, groundWave, implode, motes, rand, ribbon, speedLines, sprite } from '../../vfx/kit';
import { texWave } from '../../vfx/textures';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import * as form from './formVfx';
import type { CastFx, CueFx, HeroBody, HeroVfx } from '../heroVfx';
import { arm, armOf, bite, blaze, breath, cinders, cone, eyeOf, fireWave, fistShot, longBody, phantomFist, pop, rings, scorch, shards, slab, slabRing, soot, trench, EMBERS, type Facing, type Pt } from './forms';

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
  for (let i = 0; i < 2; i++) closing(fx, p, facing, h * (0.66 - i * 0.16), ms * 0.5, i * ms * 0.42);
}
/** Vòng nén khép về một điểm: khí bị ép vào nắm đấm. */
function closing(fx: FightFx, p: Pt, facing: Facing, size: number, ms: number, delay = 0): void {
  sprite(fx, texWave(fx.scene), p.x, p.y, EMBER, ms, (im, u) => {
    const k = 1.05 - 0.95 * easeIn(u);
    im.setScale((facing * size * k * 0.5) / 512, (size * k) / 512).setAlpha(0.85 * clamp01(u * 5) * (1 - 0.3 * u));
  }, { delay, additive: false, depth: fx.depthTop - 6 });
}

// ------------------------------------------------------------------ Thiên Long Phá Giới

type Rail = readonly { x: number; y: number; s: number }[];
/** Nối các điểm (đơn vị h, quay phải) thành một đường cong trơn, kèm quãng đường `s` tới từng điểm. */
function rail(pts: readonly (readonly [number, number])[]): Rail {
  const out: { x: number; y: number; s: number }[] = [], last = pts.length - 1;
  const g = (i: number) => pts[Math.min(last, Math.max(0, i))];
  const push = (x: number, y: number) => {
    const q = out[out.length - 1];
    out.push({ x, y, s: q ? q.s + Math.hypot(x - q.x, y - q.y) : 0 });
  };
  for (let i = 0; i < last; i++) for (let j = 0; j < 12; j++) {
    const t = j / 12, [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    const f = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
    push(f(0), f(1));
  }
  push(...(pts[last] as [number, number]));
  return out;
}
const sizeOfRail = (r: Rail): number => r[r.length - 1].s;
/** Điểm cách đầu đường `want` (đơn vị h). */
function onRail(r: Rail, want: number): Pt {
  let i = 1;
  while (i < r.length - 1 && r[i].s < want) i++;
  const p = r[i - 1], q = r[i], k = clamp01((want - p.s) / (q.s - p.s || 1));
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
}

/** Rồng rướn từ đất sau lưng, vòng qua đầu Kael rồi chúi vào nắm đấm (gốc ở nắm đấm). */
const REAR = rail([[-1.2, 0.62], [-1.42, 0.24], [-1.3, -0.22], [-0.92, -0.62], [-0.46, -0.66], [-0.16, -0.36], [0, 0]]);
const COIL = sizeOfRail(REAR);
/** Rồng dựng lên lúc Kael hóa rồng: trồi từ đất sau lưng, uốn hình chữ S rồi ngóc đầu qua vai (gốc ở chân Kael). */
const RISE = rail([[-0.3, 0.05], [-0.8, -0.14], [-1.06, -0.6], [-0.92, -1.12], [-0.64, -1.34], [-0.3, -1.42]]);

/** Đường rồng bay: s âm là đoạn rướn sau lưng, s dương lao thẳng và uốn lượn. */
function dragonPath(h: number, sway: number, wave: (s: number, u: number) => number) {
  return (s: number, u: number): Pt => {
    if (s >= 0) return { x: s, y: wave(s, u) };
    const want = Math.max(0, COIL + s / h), p = onRail(REAR, want);
    const w = Math.sin(want * 4.5 - u * 11) * sway * Math.min(1, want) * clamp01((COIL - want) * 2);
    return { x: (p.x + w) * h, y: p.y * h };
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
      if (i % 2) blaze(fx, px, groundY + 3, h * 0.5, 480, { single: true });
      if (i % 3 === 1) soot(fx, px, groundY, h * 0.8, 2, { life: 800 });
    });
  }
  for (const k of [0.25, 0.6, 0.95]) scorch(fx, x + facing * len * k, groundY, h * 0.62, 1200, LIFE * FLY * (1 - Math.cbrt(1 - k)));
  at(fx, LIFE * 0.8, () => shards(fx, x + facing * (len - body * 0.35), y - h * 0.15, facing, h, 14, 2, { angle: -1.2, spread: 1.6, speed: 1.8, life: 800 }));
}

// ------------------------------------------------------------------ Long Hoá và chiêu dạng rồng

/** Nguyên Thủy Long Hóa: đất nứt dưới chân, vòng lửa và than hút vào người. Nửa sau của động tác là `dragonBurst`. */
function dragonForm(fx: FightFx, c: CastFx): void {
  const { x, y, h } = c, half = SKILL_TUNING.longhoa.castTime / 2;
  dim(fx, 0x1a0408, 0.55, half + 700);
  scorch(fx, x, y, h * 1.05, 1700);
  implode(fx, x, y - h * 0.5, h * 0.95, half, EMBERS, 18, { additive: false });
  fireWave(fx, x, y, h * 1.9, h * 0.3, half, { alpha: 0.95 });
}
/** Kael vỡ ra thành rồng: lửa phụt khỏi đất, hồn rồng trồi lên sau lưng, uốn qua vai rồi gầm, sau đó tan thành vảy. */
export function dragonBurst(fx: FightFx, x: number, y: number, facing: Facing, h: number): void {
  // Xếp theo mặt đất, sau lưng Kael: độ sâu của thân Kael đổi theo kẻ đang đánh nên không dựa vào được.
  const mid = y - h * 0.6, LIFE = 1080, UP = 0.26, top = sizeOfRail(RISE), deep = y - 24;
  pop(fx, x, mid, h * 1.5);
  blaze(fx, x - facing * h * 0.2, y + 4, h * 1.25, 560, { depth: deep });
  fireWave(fx, x, y, h * 0.2, h * 0.95, 480);
  // Tiếng gầm lúc hóa rồng xong: vòng lửa chạy ra tới hết tầm làm choáng.
  fireWave(fx, x, y, h * 0.4, KAEL.roar.radius, 560, { delay: SKILL_TUNING.longhoa.castTime / 2 });
  slabRing(fx, x, y, h * 0.95, h * 0.4, 10, 1000);
  soot(fx, x, y, h * 1.4, 8, { spread: h });
  shards(fx, x, mid, 1, h * 1.2, 16, 5, { angle: -Math.PI / 2, spread: 1.7, speed: 3.6, life: 850 });
  longBody(fx, x, y, facing, LIFE, deep + 0.1, (s, u) => {
    const q = Math.max(0, s / h), p = onRail(RISE, q);
    return { x: (p.x + Math.sin(q * 3.6 - u * 10) * 0.045 * Math.min(1, q)) * h, y: p.y * h };
  }, (u) => ({
    head: h * top * easeOut(clamp01(u / UP)), start: 0, length: h * 3, thick: h * 0.58,
    // trồi lên thì ngậm miệng, tới nơi thì há ra gầm, rung theo tiếng gầm
    open: u < UP * 0.8 ? 0 : 0.85 + 0.15 * Math.sin(u * 90),
    alpha: clamp01(u * 16) * clamp01((1 - u) * 3.4),
  }));
  at(fx, LIFE * 0.7, () => shards(fx, x - facing * h * 0.4, y - h * 1.1, facing, h, 12, 2, { angle: -1.3, spread: 1.4, speed: 1.8, life: 800 }));
}

/**
 * Cuồng Long Loạn Vũ: gầm phun lửa, rồi mưa nắm đấm (`volley`, mỗi nhịp mô phỏng báo một lần).
 * Sau cú thứ chín thì lặng: than và khí hút về nắm đấm. Rồi cú cuối nổ một lần thật lớn.
 */
function rampage(fx: FightFx, c: CastFx): void {
  const t = SKILL_TUNING.cuonglong, { h, body } = c, pause = t.firstAt + (t.hits - 2) * t.gap + 130;
  const side = (): Facing => (body && body.scaleX < 0 ? -1 : 1);
  // Kael có thể còn đang trượt tới: chờ đứng yên rồi mới gầm.
  at(fx, KAEL.flurry.slideMs, () => {
    if (!body?.active) return;
    const f = side(), eye = eyeOf(body, body.x, body.y, f, h);
    scorch(fx, body.x, body.y, h * 0.85, t.duration);
    breath(fx, eye.x + f * h * 0.08, eye.y + h * 0.06, f, h * 0.78, 6, h * 0.55, { rot: 0.1 });
  });
  at(fx, pause, () => {
    if (body?.active) gatherFist(fx, { x: body.x - side() * h * 0.2, y: body.y - h * 0.46 }, side(), h * 1.15, t.finalAt - pause - 40);
  });
}

/** Báo nhịp xong thì chờ một khung hình, để thân đã quay về phía kẻ bị nhắm và tay đã vươn ra. */
const TURN = 12;
/**
 * Một nhịp mưa nắm đấm bay tới tận chỗ kẻ bị nhắm: một quyền lớn, bốn quyền nhỏ nối đuôi lấp kín khoảng giữa hai nhịp.
 * Nhịp cuối là một nắm đấm khổng lồ, đất trồi lên dọc đường bay. Địch đứng sát thì đấm thẳng ra trước mặt, không chúi xuống.
 */
function volley(fx: FightFx, c: CueFx): void {
  at(fx, TURN, () => {
    const t = SKILL_TUNING.cuonglong, { h, body, n } = c;
    if (!body?.active) return;
    const f: Facing = c.toX < body.x ? -1 : 1, hand: Hand = n % 2 ? 'R' : 'L', last = n === t.hits - 1, u = h * 0.78;
    const a = armOf(body), from = { x: body.x + f * h * 0.22, y: body.y - h * 0.5 };
    /** Đường tới đích: độ chếch, quãng bay (theo h), và `far` từ 0 (địch đứng sát) tới 1 (địch ở xa). */
    const aim = (y0: number) => {
      const dx = Math.max(h * 0.1, (c.toX - from.x) * f), dy = c.toY - h * 0.34 - (c.lift?.() ?? 0) - y0, span = Math.hypot(dx, dy) / h;
      const far = clamp01((span - 0.6) * 1.6);
      return { tilt: Math.atan2(dy, dx) * far, span, far };
    };
    const { tilt, span, far } = aim(from.y), tipX = from.x + f * Math.cos(tilt) * Math.max(0.75, span) * h;
    const foot = { x: body.x + (c.toX - body.x) * far, y: body.y + (c.toY - body.y) * far };
    if (last) {
      fistShot(fx, from.x, from.y, f, h, { size: 0.95, reach: Math.max(1.15, span), life: 420 - 130 * far, tilt });
      at(fx, c.ms - TURN, () => {
        heavy(fx, tipX, from.y + Math.sin(tilt) * Math.max(0.75, span) * h, foot.y, f, h * 1.25);
        trench(fx, body.x + f * h * 0.4, Math.max(h * 1.9, (tipX - body.x) * f + h * 0.6) * f + body.x, body.y, h, 6 + Math.round(4 * far), 140, { endY: foot.y });
        groundWave(fx, tipX, foot.y, h * 1.5, EMBER, 460, { additive: false, alpha: 0.8 });
        shakeScreen(fx.scene, fx.soft ? SHAKE_PX.medium : SHAKE_PX.heavy, 220);
      });
      return;
    }
    if (a) {
      arm(fx, a.shoulder, a.fist, hand, u, 150);
      cone(fx, a.fist.x + f * h * 0.06, a.fist.y, f, h * 0.5, { life: 150, rot: tilt + (hand === 'L' ? 0.18 : -0.12) });
      cinders(fx, a.fist.x, a.fist.y, f, u, 4);
    }
    const reach = Math.max(0.95, span + 0.08);
    fistShot(fx, from.x, a?.fist.y ?? from.y, f, h, { size: 0.42 + 0.03 * (n % 3) + 0.05 * far, reach, life: 210, tilt: tilt + (hand === 'L' ? -0.08 : 0.1) / reach });
    const small = fx.reduced ? 1 : n === t.hits - 2 ? 2 : 4;
    for (let j = 0; j < small; j++) {
      const lane = (((n * 4 + j) * 0.618) % 1) - 0.5, y = from.y + lane * h * 0.72, to = aim(y);
      fistShot(fx, from.x - f * h * 0.06, y, f, h, {
        size: rand(0.24, 0.34) + 0.04 * far, reach: Math.max(0.95, to.span) * rand(0.76, 1.1), tilt: to.tilt * 0.8 + (lane * 0.5) / reach,
        delay: c.ms - TURN + ((j + 1) * t.gap) / (small + 1), life: 170,
      });
    }
    if (n % 3 === 2) {
      slabRing(fx, foot.x + f * h * 0.25 * (1 - far), foot.y, h * 0.5, h * 0.22, 5, 480);
      soot(fx, foot.x + f * h * 0.3 * (1 - far), foot.y, u, 2, { life: 600 });
    }
  });
}

/** Mở chiêu 1 mà địch còn xa: Kael trượt sát đất tới cho vừa tầm đấm, kéo theo bóng đỏ. */
function surge(fx: FightFx, c: CueFx): void {
  const { h, ms } = c, dx = c.toX - c.x, dy = c.toY - c.y, f: Facing = dx < 0 ? -1 : 1;
  fx.dust(c.x, c.y, 5, h / 170, -f);
  form.streak(fx, c.body, ms, 3);
  ribbon(fx, (t) => ({ x: c.x + dx * t, y: c.y + dy * t - h * 0.46 }), h * 0.28, 0xff4a20, ms + 150, { tail: 0.9, core: 0xffd9a8, additive: false, alpha: 0.75, depth: fx.depthTop - 12 });
  if (Math.hypot(dx, dy) < h) return;
  speedLines(fx, f, 0xffb070, 220, 8);
  slabRing(fx, c.x, c.y, h * 0.3, h * 0.2, 5, 520);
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

/** Tiếng gầm lúc vào Cuồng Bạo: sóng đỏ loang trên đất, phiến đá bật quanh chân, hơi lửa phụt lên. */
export function roarBlast(fx: FightFx, body: HeroBody | undefined, x: number, y: number, facing: Facing, h: number): void {
  const m = eyeOf(body, x, y, facing, h);
  for (const k of [0, 90, 180]) groundWave(fx, x, y, h * (1 + k / 160), EMBER, 420, { delay: k, additive: false, alpha: 0.8 });
  slabRing(fx, x, y, h * 0.75, h * 0.28, 8, 700);
  scorch(fx, x, y, h * 0.9);
  breath(fx, m.x + facing * h * 0.08, m.y + h * 0.05, facing, h * 0.8, 9, h * 0.7, { rot: -0.45 });
  soot(fx, x, y, h, 5, { spread: h * 0.8 });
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
        if (!c.arena) at(fx, SKILL_TUNING.longhoa.castTime / 2, () => dragonBurst(fx, c.x, c.y, facing, h * 1.4));
        return true;
      case 'dragonRampage':
      case 'rampage':
        rampage(fx, c);
        return true;
      // Ba chiêu này vẽ theo nhịp báo ra (`cue`). Phó tướng không báo nhịp nên tự vẽ cả chiêu.
      case 'storm':
        if (c.aimed) form.stormAlone(fx, c);
        return true;
      case 'dragonChase':
      case 'chase':
        if (c.aimed) form.chaseAlone(fx, c);
        return true;
      case 'dragonAvatar':
      case 'avatar':
        if (c.aimed) form.avatarAlone(fx, c);
        return true;
    }
    return false;
  },

  hit(fx, e) {
    const { x, y, groundY, facing, h } = e;
    if (e.arena) {
      if (e.kind === 'dragonUpper') heavy(fx, x, y, groundY, facing, h);
      else if (e.kind === 'ultimate') {
        // Phễu nén và đầu rồng đã chiếm chỗ: chỉ thêm mảnh vỡ ở đích.
        shards(fx, x, y, facing, h, 5, 1);
        cinders(fx, x, y, facing, h, 6);
      } else if (e.kind === 'dragonCounter') rings(fx, x, y, facing, h * 0.6, 2, h * 0.5);
      else if (e.kind === 'storm' || e.kind === 'dragonChase' || e.kind === 'dragonMeteor') cinders(fx, x, y, facing, h * 0.8, 2);
      else if (e.kind === 'stormLast' || e.kind === 'dragonBurst' || e.kind === 'dragonAvatar') cinders(fx, x, y, facing, h, 5);
      return true;
    }
    if (e.kind === 'basic' || e.kind === 'dragonBasic') {
      swing ^= 1;
      const u = Math.min(h, 130), fist = { x: x - facing * u * 0.14, y };
      strike(fx, { x: fist.x - facing * u * 0.42, y: y - u * 0.04 }, fist, facing, u, swing ? 'L' : 'R', swing ? 'jab' : 'cross', 0, e.kind === 'dragonBasic');
    } else {
      // Ba chiêu đấm dồn đã có cú đấm vẽ riêng theo nhịp: ở mỗi người trúng chỉ thêm tàn lửa.
      const flurry = e.kind !== 'strike';
      cinders(fx, x, y, facing, Math.min(h, 130), flurry ? 2 : 4);
      if (e.crit && !flurry) pop(fx, x, y, e.targetH * 0.7);
    }
    return true;
  },

  cue(fx, c) {
    if (c.cue === 'fist') volley(fx, c);
    else if (c.cue === 'surge') surge(fx, c);
    else form.cue(fx, c);
  },
  resizes: true,
  bare: /^storm$|avatar|transform|ultimate|rampage|chase/i,

  // Tàn than rơi quanh thân, Long Huyết càng đầy càng dày; gần đầy thì người nóng rực lên theo nhịp tim. Dạng rồng thở ra hơi nóng.
  frame(fx, f) {
    if (fx.reduced) return;
    const dragon = f.body.texture.key.startsWith('kael-dragon'), blood = dragon ? 0 : f.blood ?? 0;
    if (blood >= 70 && Math.floor(f.t / 460) !== Math.floor((f.t - f.dt) / 460)) {
      const k = (blood - 70) / 30;
      sprite(fx, 'fx-glow', f.body.x, f.body.y - f.h * 0.5, 0xff3a14, 430, (im, u) => im.setPosition(f.body.x, f.body.y - f.h * 0.5).setScale((f.h * (0.8 + 0.5 * k) * (0.8 + 0.4 * easeOut(u))) / 128).setAlpha((0.35 + 0.35 * k) * (1 - u)), { depth: f.body.depth - 0.2 });
    }
    if (Math.random() > f.dt * (dragon ? 0.006 : 0.0022 + blood * 0.00009)) return;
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
