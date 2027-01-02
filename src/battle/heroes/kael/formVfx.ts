/**
 * Hình của ba chiêu chạy theo thanh Long Huyết của Kael, cùng nhịp với `arenaForm.ts` và `defenseForm.ts`.
 *
 * - Bão Quyền: mỗi lần lướt để lại một bóng Kael đang đấm. Đủ tám bóng đứng thành ngôi sao quanh đích thì lặng một nhịp,
 *   rồi cả tám bóng cùng Kael lao vào giữa trong một cú đấm.
 * - Long Thần Truy Kích: mỗi chặng chạy kéo một vệt bóng đỏ, tới nơi là đấm, kẻ ăn đấm hằn một vết nứt đỏ. Kael lao xuyên qua,
 *   đứng quay lưng lại, rồi mọi vết nứt cùng bung ra thành nắm đấm. Chiêu này là lực ép vào trong người địch nên không có lửa.
 * - Pháp Tướng Quyền: pháp tướng lửa nhô lên sau lưng, đấm luân phiên hai tay. Mỗi cú ném xuống sân một nắm đấm lửa.
 *   Sau đó nó chui vào người Kael, Kael rơi xuống trong nắm đấm khổng lồ và vảy rồng vỡ tung ra.
 *
 * Tướng chính và tướng đối thủ báo từng nhịp qua `cue`. Phó tướng không báo nhịp nên `storm`, `chase` và `avatar` bản `aimed` tự hẹn giờ cho đủ.
 */
import type Phaser from 'phaser';
import { avatarThrowAt, CHASE_LEGS, KAEL, meteorSpot } from '../../../config/kael';
import { sfx } from '../../../audio/Sfx';
import type { FightFx } from '../../FightFx';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { live, rim, TAU, type Spot } from '../../vfx/cast';
import { at, clamp01, dim, easeIn, easeOut, flash, groundWave, implode, motes, qty, rand, ribbon, speedLines, sprite, stroke } from '../../vfx/kit';
import { texCrack, texWave } from '../../vfx/textures';
import type { CastFx, CueFx, HeroBody } from '../heroVfx';
import { FIRE_FIST, fireGiant, GIANT } from './art';
import { arm, armOf, blaze, cinders, cone, EMBERS, type Facing, fireWave, phantomFist, pop, rings, scorch, shards, slabRing, soot, trench } from './forms';

const S = KAEL.storm;
const C = KAEL.chase;
const A = KAEL.avatar;
const EMBER = 0xe8481a;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sideOf = (b: HeroBody): Facing => (b.scaleX < 0 ? -1 : 1);
/** Một bản sao của khung hình đang vẽ, đứng yên tại chỗ, nằm sau thân `behind` nấc. */
const copyOf = (fx: FightFx, b: HeroBody, behind: number): Phaser.GameObjects.Image =>
  fx.scene.add.image(b.x, b.y, b.texture.key, b.frame.name).setOrigin(b.originX, b.originY).setScale(b.scaleX, b.scaleY).setRotation(b.rotation).setDepth(b.depth - behind);

// ------------------------------------------------------------------ Bão Quyền

/** Các bóng đang đứng quanh đích. `to`: chỗ sẽ cùng lao vào, `wait`: còn bao lâu thì tới nơi (tính từ lúc nhận lệnh), `hit`: mốc tới nơi. */
interface Echoes {
  to?: Spot;
  wait?: number;
  hit?: number;
}
const echoes = new WeakMap<HeroBody, Echoes>();
/** Các bóng nén người từ lúc nào, và lao trong bao lâu (ms trước cú đấm nổ). */
const LEAN = S.lastAt - S.coilAt;
const RUSH = 90;

/** Để lại bóng của tư thế đang đấm. Nó đứng yên tới nhịp cuối rồi lao vào giữa. */
function echo(fx: FightFx, body: HeroBody | undefined, h: number): void {
  if (fx.reduced || !live(body)) return;
  let mine = echoes.get(body);
  if (!mine) echoes.set(body, (mine = {}));
  const all = mine, f = sideOf(body), { x, y } = body, beat = Math.random() * 6;
  const solid = copyOf(fx, body, 0.05).setTint(0xffa468), glow = copyOf(fx, body, 0.04).setTint(0xff4a14).setBlendMode(fx.glow);
  fx.add([solid, glow], S.lastAt + 200, (u, now) => {
    if (all.wait !== undefined) {
      all.hit = now + all.wait;
      all.wait = undefined;
    }
    const left = all.hit === undefined ? Infinity : all.hit - now;
    const go = easeIn(clamp01(1 - left / RUSH)), back = Math.sin(clamp01((LEAN - left) / (LEAN - RUSH)) * Math.PI * 0.5) * (1 - go), to = all.to ?? { x, y };
    const px = lerp(x - f * h * 0.1 * back, to.x - f * h * 0.28, go), py = lerp(y, to.y + (y - to.y) * 0.25, go);
    const seen = left < -30 ? 0 : clamp01(u * 20) * clamp01((1 - u) * 6);
    solid.setPosition(px, py).setAlpha(0.66 * seen);
    glow.setPosition(px, py).setAlpha((0.24 + 0.1 * Math.sin(now / 42 + beat) + 0.3 * back + 0.3 * go) * seen);
  });
}

/** Một quãng lướt: dải gió cong từ chỗ cũ tới chỗ mới. `n`: 0 tới 7 là tám cú đấm, 8 là lùi ra lấy đà, 9 là cú cuối. */
function gust(fx: FightFx, c: CueFx): void {
  const { h, body, n, ms } = c, from = { x: c.x, y: c.y }, to = { x: c.toX, y: c.toY }, dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy), f: Facing = dx < 0 ? -1 : 1;
  if (n === 0) {
    if (body) echoes.set(body, {});
    speedLines(fx, f, 0xffe0b0, 260, 12);
    fx.dust(from.x, from.y, 7, h / 150, -f);
    slabRing(fx, from.x, from.y, h * 0.34, h * 0.2, 5, 520);
  } else if (n <= S.hits) echo(fx, body, h);
  if (n === S.hits) return fx.dust(from.x, from.y, 2, h / 190, -f);
  if (len > h * 0.2) {
    const bow = n && n < S.hits ? (n % 2 ? 1 : -1) * Math.min(len * 0.16, h * 0.24) : 0, last = n > S.hits;
    const path = (t: number) => ({ x: from.x + dx * t, y: from.y + dy * t - h * 0.48 - bow * Math.sin(Math.PI * t) });
    ribbon(fx, path, h * (last ? 0.5 : 0.3), 0xffddb0, ms + 170, { tail: 0.9, core: 0xffffff, additive: false, alpha: 0.5, depth: fx.depthTop - 12 });
    ribbon(fx, path, h * (last ? 0.26 : 0.13), 0xff6a1e, ms + 120, { tail: 0.8, core: 0xffe2a8, additive: false, alpha: 0.9, depth: fx.depthTop - 11 });
    fx.dust(from.x, from.y, 1, h / 200, -f);
  }
  if (n < S.hits) at(fx, ms + 14, () => jab(fx, body, n, h));
}

/** Tới nơi là đấm: vệt tay, nón khí, hai bóng quyền chen giữa. Trả false khi thân không ở tư thế đấm (chiêu đã dứt). */
function jab(fx: FightFx, body: HeroBody | undefined, i: number, h: number): boolean {
  const a = armOf(body);
  if (!a || !body) return false;
  const f = sideOf(body), { fist } = a, hand = i % 2 ? 'R' : 'L';
  arm(fx, a.shoulder, fist, hand, h, 130);
  cone(fx, fist.x + f * h * 0.1, fist.y, f, h * 0.58, { life: 160, rot: hand === 'L' ? 0.1 : -0.08 });
  for (let j = 0; j < (fx.reduced ? 0 : 2); j++) phantomFist(fx, fist.x - f * h * 0.02, fist.y + h * (j ? 0.15 : -0.16), f, h * 0.9, j ? 0.14 : -0.12, 14 + j * 22);
  cinders(fx, fist.x, fist.y, f, h * 0.9, 3);
  return true;
}

/** Lặng: gió quanh đích siết lại, bụi và tàn than hút về nắm đấm đang nén. */
function gather(fx: FightFx, c: CueFx): void {
  const { h, body, ms } = c, mine = body && echoes.get(body);
  if (mine) {
    mine.to = { x: c.x, y: c.y };
    mine.wait = ms;
  }
  for (let i = 0; i < 3; i++) sprite(fx, texWave(fx.scene), c.x, c.y, i === 1 ? 0xffe6c0 : 0xff7a2a, ms - i * 50, (im, u) => {
    const k = ((S.radius * 2.2) / 480) * (1 - 0.82 * easeIn(u));
    im.setScale(k, k * 0.46).setAlpha(0.85 * clamp01(u * 5) * clamp01((1 - u) * 9));
  }, { additive: false, delay: i * 50, depth: fx.depthGround + 3 });
  if (!live(body)) return;
  const f = sideOf(body), fist = { x: body.x - f * h * 0.2, y: body.y - h * 0.44 };
  implode(fx, fist.x, fist.y, h * 1.15, ms - 30, [0xffd9a0, ...EMBERS], 20, { additive: false });
  sprite(fx, 'fx-glow', fist.x, fist.y, 0xff6a1e, ms, (im, u) => im.setScale((h * (0.9 - 0.45 * u)) / 128).setAlpha(0.25 + 0.6 * u), { depth: body.depth + 0.05 });
}

/** Chín Kael đấm chung một chỗ: tám vệt đâm xuyên qua nhau thành ngôi sao, phễu nén, lửa phụt lên sau đích rồi lan thành vòng, đất bật tung. */
function stormBlast(fx: FightFx, x: number, y: number, f: Facing, h: number, radius: number): void {
  const mid = y - h * 0.48;
  flash(fx, 0xffb070, 90);
  pop(fx, x, mid, h * 2);
  for (let i = 0; i < 8; i++) {
    const a = ((22.5 + 45 * i) * Math.PI) / 180, p = rim(x, mid, radius * 1.12, a, 0.56), q = { x: x - (p.x - x) * 0.3, y: mid - (p.y - mid) * 0.3 };
    stroke(fx, q.x, q.y, p.x, p.y, h * (i % 2 ? 0.17 : 0.24), i % 2 ? 0xffe0a8 : 0xff7420, 300, { additive: false, depth: fx.depthTop - 6 });
  }
  cone(fx, x + f * h * 0.12, mid, f, h * 1.2, { life: 320, push: 0.75 });
  rings(fx, x + f * h * 0.24, mid, f, h * 0.95, 4, h * 1.25, { life: 430 });
  blaze(fx, x + f * h * 0.1, y + 2, h * 1.45, 620, { depth: y - 20 });
  fireWave(fx, x, y, h * 0.3, radius, 560);
  groundWave(fx, x, y, radius * 0.66, 0xffdcae, 330, { additive: false, delay: 40 });
  scorch(fx, x, y, radius * 0.62, 1500);
  slabRing(fx, x, y, radius * 0.5, h * 0.36, 9, 820);
  trench(fx, x + f * h * 0.2, x + f * radius * 1.05, y, h, 6, 130, { size: 0.36 });
  cinders(fx, x, mid, f, h, 18, { spread: 3.1, speed: 6 });
  soot(fx, x, y, h * 0.95, 5, { spread: radius * 0.5 });
}

// ------------------------------------------------------------------ Long Thần Truy Kích

/** Chặng bứt tốc từ xa và chặng lao xuyên qua đích: dài và nặng hơn các chặng đổi chỗ. */
const isLong = (n: number): boolean => n === 0 || n > C.hops;

/** Vệt người lướt: vài bóng đỏ của đúng tư thế đang vẽ, rơi lại dọc đường trong `ms` mà thân đang chạy. */
export function streak(fx: FightFx, body: HeroBody | undefined, ms: number, n: number): void {
  for (let i = 0; i < (fx.reduced ? 1 : n); i++) at(fx, (ms * (i + 0.4)) / n, () => {
    if (!live(body)) return;
    const dark = copyOf(fx, body, 0.08).setTintFill(0x9a1c0a), hot = copyOf(fx, body, 0.07).setTint(0xff6a20).setBlendMode(fx.glow);
    fx.add([dark, hot], 230, (u) => {
      dark.setAlpha(0.6 * (1 - u));
      hot.setAlpha(0.5 * (1 - u));
    });
  });
}

/** Một chặng chạy. `n`: 0 là bứt tốc từ xa, 1 tới 9 là đổi chỗ, 10 là trượt lùi lấy đà, 11 là lao xuyên qua đích. */
function leg(fx: FightFx, c: CueFx): void {
  const { h, body, n, ms } = c, dx = c.toX - c.x, dy = c.toY - c.y, len = Math.hypot(dx, dy), f: Facing = dx < 0 ? -1 : 1, long = isLong(n);
  fx.dust(c.x, c.y, long ? 6 : 2, h / 170, -f);
  if (n === C.hops) {
    if (live(body)) implode(fx, body.x - sideOf(body) * h * 0.1, c.toY - h * 0.46, h * 0.7, ms, EMBERS, 10, { additive: false });
    return;
  }
  streak(fx, body, ms, long ? 4 : 2);
  if (len > h * 0.15) {
    const bow = long ? 0 : (n % 2 ? 1 : -1) * Math.min(len * 0.14, h * 0.16);
    ribbon(fx, (t) => ({ x: c.x + dx * t, y: c.y + dy * t - h * 0.46 - bow * Math.sin(Math.PI * t) }), h * (long ? 0.34 : 0.2), 0xff4a20, ms + 150, { tail: 0.9, core: 0xffd9a8, additive: false, alpha: 0.75, depth: fx.depthTop - 12 });
  }
  if (long) {
    speedLines(fx, f, 0xffb070, 240, 10);
    slabRing(fx, c.x, c.y, h * 0.3, h * 0.2, 5, 520);
    groundWave(fx, c.x, c.y, h * 0.8, EMBER, 320, { additive: false });
  }
  if (n < C.hops) return at(fx, ms + 18, () => void jab(fx, body, n, h * 0.8));
  trench(fx, c.x, c.toX, (c.y + c.toY) / 2, h, 7, ms, { size: 0.26, life: 1000 });
  at(fx, C.lastAt - C.dashAt + 10, () => pierce(fx, body, h));
}

/** Cú đấm lao xuyên qua đích: nón khí lớn và chuỗi vòng nén phụt ra phía trước nắm đấm. */
function pierce(fx: FightFx, body: HeroBody | undefined, h: number): void {
  const a = armOf(body);
  if (!a || !body) return;
  const f = sideOf(body), { fist } = a;
  arm(fx, a.shoulder, fist, 'R', h, 180);
  pop(fx, fist.x, fist.y, h * 0.9);
  cone(fx, fist.x + f * h * 0.1, fist.y, f, h * 0.95, { life: 260, push: 0.6 });
  rings(fx, fist.x + f * h * 0.15, fist.y, f, h * 0.7, 3, h * 0.8, { life: 340 });
}

/** Ám kình gài vào người: vết nứt đỏ hằn lên chỗ vừa bị đấm, bám theo và thở theo nhịp tim, sắp nổ thì rực lên. */
function mark(fx: FightFx, c: CueFx): void {
  const { h, ms } = c, dx = rand(-0.12, 0.12) * h, dy = -rand(0.2, 0.42) * h, size = h * rand(0.3, 0.42), beat = rand(0, TAU);
  const stick = (im: Phaser.GameObjects.Image, seen: number): void => {
    const p = c.follow?.() ?? c;
    im.setPosition(p.x + dx, p.y + dy).setAlpha('alive' in p && p.alive === false ? 0 : seen);
  };
  sprite(fx, texCrack(fx.scene), c.x + dx, c.y + dy, 0xff4412, ms, (im, u) => {
    const t = u * ms, ripe = easeIn(clamp01((u - 0.6) / 0.4)), k = size * (1 + 0.9 * (1 - clamp01(t / 90)) + 0.18 * ripe);
    im.setDisplaySize(k, k * 0.92);
    stick(im, clamp01(t / 30) * (0.8 + 0.2 * Math.sin(t / 60 + beat)));
  }, { additive: false, depth: fx.depthTop - 14 }).setRotation(beat);
  if (fx.reduced) return;
  sprite(fx, 'fx-glow', c.x + dx, c.y + dy, 0xff3a10, ms, (im, u) => {
    im.setScale((size * (0.9 + 0.5 * easeIn(u))) / 128);
    stick(im, clamp01(u * 12) * (0.22 + 0.4 * easeIn(u)));
  }, { depth: fx.depthTop - 15 });
}

/**
 * Ám kình nổ: quyền kình dồn trong người đồng loạt xé ra mọi phía, mỗi vết một mũi, mũi dài xen mũi ngắn; đất dưới chân vỡ vòng tròn.
 * `n`: số vết. `i`: người thứ mấy, đông người thì vẽ gọn lại.
 */
function sunder(fx: FightFx, x: number, y: number, h: number, n: number, i: number): void {
  const mid = y - h * 0.27, k = Math.min(1.3, 0.78 + 0.055 * n), near = i < 3, jets = near ? Math.max(5, Math.min(i ? 6 : 11, n + 2)) : 4, turn = rand(0, TAU);
  if (!i) flash(fx, 0xff8a4a, 100);
  pop(fx, x, mid, h * 1.25 * k);
  for (let j = 0; j < jets; j++) {
    const a = turn + ((j + rand(-0.2, 0.2)) / jets) * TAU, cx = Math.cos(a), cy = Math.sin(a) * 0.8, far = h * k * (j % 2 ? rand(0.6, 0.74) : rand(0.95, 1.2));
    // Chớp nhọn đầu tiên, tắt ngay, rồi tới mũi kình đặc bay ra: vỏ đỏ sẫm, lõi sáng.
    cone(fx, x + cx * far * 0.2, mid + cy * far * 0.2, cx < 0 ? -1 : 1, far * 0.7, { rot: Math.atan2(cy, Math.abs(cx)), life: 110, push: 0.5, depth: fx.depthTop - 4 });
    const from = { x: x + cx * h * 0.1, y: mid + cy * h * 0.1 };
    stroke(fx, from.x, from.y, x + cx * far, mid + cy * far, h * 0.2 * k, 0xd8300c, 330, { additive: false, depth: fx.depthTop - 3.2 });
    stroke(fx, from.x, from.y, x + cx * far * 0.9, mid + cy * far * 0.9, h * 0.09 * k, 0xffc27a, 250, { additive: false, depth: fx.depthTop - 3 });
  }
  groundWave(fx, x, y, h * 0.85 * k, EMBER, 380, { additive: false });
  cinders(fx, x, mid, 1, h * 0.9, near ? 10 : 4, { angle: -Math.PI / 2, spread: 3, speed: 5 });
  if (!near) return;
  slabRing(fx, x, y, h * 0.36 * k, h * 0.24, 6, 660);
  scorch(fx, x, y, h * 0.5 * k, 1300);
  soot(fx, x, y, h * 0.8, 3, { spread: h * 0.4 });
}

// ------------------------------------------------------------------ Pháp Tướng Quyền

/** Pháp tướng đang hiện của một Kael. `h`: cỡ Kael lúc còn là rồng, vì cú nện cuối báo ra khi Kael đã về hình người. */
interface Giant {
  h: number;
  /** Chỗ thắt lưng đang vẽ, tỉ lệ ảnh, khung đang vẽ: để nắm đấm lửa rời đúng tay. */
  x: number;
  y: number;
  s: number;
  pose: 0 | 1 | 2 | 3;
  now: number;
  /** Cú vừa tung: thứ mấy, lúc nào. Khoảng cách giữa hai cú. */
  n: number;
  hitAt: number;
  gap: number;
  /** Bắt đầu nhập vào Kael lúc nào. */
  mergeAt?: number;
}
const giants = new WeakMap<HeroBody, Giant>();
/** Độ sâu của Kael lúc đang ở trên không: trước những cánh tay lửa đấm qua, sau nắm đấm bọc lấy mình lúc lao xuống. */
export const aloftDepth = (fx: FightFx): number => fx.depthTop - 7.5;
/** Pháp tướng cao từ thắt lưng lên bấy nhiêu lần Kael. Phó tướng thu nhỏ để không che sân của tướng chính. */
const TALL = 1.42;
const SMALL = 0.72;
/** Trong lúc nhập vào (từ `mergeAt` tới lúc lao xuống): quãng đầu kéo tay lấy đà, quãng sau thu về nắm đấm. */
const MERGE_MS = A.diveAt - A.mergeAt;

function summon(fx: FightFx, body: HeroBody, g: Giant, k: number, groundY: number): void {
  const { h } = g;
  const key = fireGiant(fx.scene);
  if (!key) return;
  const ox = GIANT.waistX / GIANT.w, oy = GIANT.waistY / GIANT.h, full = (h * TALL * k) / GIANT.waistY;
  // Tính theo mặt đất chứ không theo Kael: lúc ra đòn, độ sâu của Kael đổi liên tục theo kẻ địch đứng gần.
  const deep = groundY - 3;
  const solid = fx.scene.add.image(body.x, body.y, key, 'g0').setOrigin(ox, oy), glow = fx.scene.add.image(body.x, body.y, key, 'g0').setOrigin(ox, oy).setTint(0xff7a30).setBlendMode(fx.glow);
  let born = -1, puff = 0;
  fx.add([solid, glow], A.diveAt - 380, (_u, now) => {
    if (born < 0) born = now;
    g.now = now;
    if (!live(body)) {
      solid.setVisible(false);
      glow.setVisible(false);
      return;
    }
    const f = sideOf(body), since = now - g.hitAt, up = easeOut(clamp01((now - born) / 270));
    // Đủ chậm thì giữa hai cú có nhịp thu tay; đấm dồn thì đổi thẳng từ tay này sang tay kia.
    g.pose = g.mergeAt !== undefined ? 3 : since < (g.gap > 125 ? g.gap * 0.66 : g.gap + 50) ? (g.n % 2 ? 2 : 1) : 0;
    const kick = since < 110 ? Math.sin(Math.PI * clamp01(since / 110)) : 0;
    const m = g.mergeAt === undefined ? 0 : clamp01((now - g.mergeAt) / MERGE_MS), sink = easeIn(clamp01((m - 0.42) / 0.58)), coil = easeOut(clamp01(m / 0.4)) * (1 - sink);
    g.x = lerp(body.x - f * h * k * (0.46 - 0.12 * kick + 0.12 * coil), body.x, sink);
    g.y = lerp(body.y + h * 0.1 + h * 0.5 * (1 - up) + h * 0.012 * Math.sin(now / 120), body.y - h * 0.42, sink);
    g.s = full * (0.5 + 0.5 * up) * (1 + 0.05 * kick + 0.06 * coil) * (1 - 0.86 * sink);
    const seen = clamp01(up * 1.5) * (1 - sink ** 3) * body.alpha, lick = 1 + 0.014 * Math.sin(now / 47);
    for (const im of [solid, glow]) im.setFrame(`g${g.pose}`).setPosition(g.x, g.y).setRotation(f * (0.05 * kick - 0.05 * coil)).setScale(f * g.s, g.s * lick);
    solid.setAlpha(0.96 * seen);
    glow.setScale(f * g.s * 1.03, g.s * 1.03 * lick).setAlpha((0.16 + 0.07 * Math.sin(now / 60) + 0.3 * (1 - up) + 0.35 * m) * seen);
    if (now - puff > 85 && !fx.reduced && !sink) {
      puff = now;
      motes(fx, g.x - f * h * k * 0.1, g.y + h * k * 0.3, 2, h * k * 0.6, h * k * 1.3, EMBERS, { additive: false, size: (h * k) / 130, life: 900, depth: deep + 0.1 });
    }
  });
  solid.setDepth(deep);
  glow.setDepth(deep + 0.01);
  // Lửa dựng từ đất lên tới thân pháp tướng.
  const bx = body.x - sideOf(body) * h * k * 0.42;
  blaze(fx, bx, groundY + 4, h * 1.25 * k, 620, { depth: deep + 0.05 });
}

/** Nhún người, bật lên khỏi mặt đất, rồi pháp tướng nhô lên từ cột lửa sau lưng và gầm. */
function rise(fx: FightFx, c: CueFx, k: number): void {
  const { x, y, h, body } = c;
  if (body) giants.set(body, { h, x: body.x, y: body.y, s: 0, pose: 0, now: 0, n: -1, hitAt: -1e9, gap: A.rainMs / c.n });
  dim(fx, 0x1a0306, 0.58, A.blastAt + 260);
  scorch(fx, x, y, h * 0.8, 1700);
  implode(fx, x, y - h * 0.4, h * 1.1, A.leapAt, EMBERS, 16, { additive: false });
  at(fx, A.leapAt, () => {
    fireWave(fx, x, y, h * 0.2, h * 1.05, 460);
    slabRing(fx, x, y, h * 0.5, h * 0.3, 8, 760);
    soot(fx, x, y, h, 5, { spread: h * 0.6 });
    for (const q of [-1, 1]) ribbon(fx, (t) => ({ x: x + q * Math.sin(t * 7) * h * 0.26 * (1 - 0.4 * t), y: y - h * 1.25 * t }), h * 0.17, 0xff6a1e, 460, { core: 0xffe0a0, additive: false, alpha: 0.85, depth: (body?.depth ?? y) + (q > 0 ? 0.1 : -0.1) });
  });
  at(fx, 380, () => {
    const g = live(body) && giants.get(body);
    if (g) summon(fx, body!, g, k, y);
  });
  for (const d of [0, 110]) groundWave(fx, x, y, h * k * (1.5 + d / 130), EMBER, 420, { delay: 560 + d, additive: false, alpha: 0.6 });
}

/** Một cú đấm của pháp tướng: nắm đấm lửa rời đúng tay vừa vung, cắm xuống sân. Cánh tay kéo theo sau luôn chỉ về đúng bên vai đó. */
function meteor(fx: FightFx, c: CueFx, k: number): void {
  const { body, h, n, ms } = c, g = body && giants.get(body), f = body ? sideOf(body) : c.facing;
  let from: Spot = { x: c.x + f * h * 0.5, y: (body?.y ?? c.y) - h * 0.8 }, root: Spot = { x: c.x, y: from.y - h * 0.5 };
  if (g) {
    g.n = n;
    g.hitAt = g.now;
    const hand = n % 2 ? 2 : 1, [hx, hy] = GIANT.fists[hand], [sx, sy] = GIANT.shoulders[hand];
    if (g.s) {
      from = { x: g.x + f * hx * g.s, y: g.y + hy * g.s };
      root = { x: g.x + f * sx * g.s, y: g.y + sy * g.s };
    }
  }
  const to = { x: c.toX, y: c.toY - h * 0.1 }, rot = Math.atan2(to.y - root.y, to.x - root.x), left = to.x < root.x ? -1 : 1, size = (h * 0.72 * k) / FIRE_FIST.h;
  const art = fx.scene.textures.exists(FIRE_FIST.key);
  if (art) for (const tail of [true, false]) sprite(fx, FIRE_FIST.key, from.x, from.y, tail ? 0xff5a16 : 0xffffff, ms + 40, (im, u) => {
    const q = clamp01((u * (ms + 40)) / ms), e = q * q * 0.55 + q * 0.45, s = size * (1.25 - 0.25 * q);
    im.setPosition(lerp(from.x, to.x, e), lerp(from.y, to.y, e)).setScale(s * (tail ? 2.2 : 1.1), left * s * (tail ? 0.85 : 1)).setAlpha((tail ? 0.6 : 1) * clamp01(u * 12) * (q < 1 ? 1 : 0));
  }, { additive: false, depth: fx.depthTop - (tail ? 9 : 8) }).setOrigin(FIRE_FIST.tipX, 0.5).setRotation(rot);
  at(fx, ms * 0.72, () => stroke(fx, from.x + (to.x - from.x) * 0.25, from.y + (to.y - from.y) * 0.25, to.x, to.y, h * 0.22 * k, 0xff7a2a, 220, { additive: false, alpha: 0.7, depth: fx.depthTop - 10 }));
  at(fx, ms, () => {
    const { toX: x, toY: y } = c, r = A.fistRadius;
    pop(fx, x, y - h * 0.12, h * 0.95 * k);
    groundWave(fx, x, y, r * k, EMBER, 340, { additive: false });
    blaze(fx, x, y + 6, h * 0.7 * k, 380, { depth: y + 2, single: true });
    cinders(fx, x, y - h * 0.1, f, h * k, 5, { angle: -1.2, spread: 2, speed: 4.4 });
    if (n % 2 === 0) {
      scorch(fx, x, y, r * 0.66 * k, 1100);
      slabRing(fx, x, y, r * 0.42 * k, h * 0.22 * k, 5, 560);
    } else soot(fx, x, y, h * 0.6 * k, 2);
  });
}

/** Pháp tướng kéo tay lấy đà rồi chui vào nắm đấm của Kael, và Kael lao xuống trong nắm đấm khổng lồ. */
function merge(fx: FightFx, c: CueFx, k: number): void {
  const { body, h } = c, g = body && giants.get(body);
  if (g) g.mergeAt = g.now;
  if (!live(body)) return;
  // Kael treo nguyên chỗ này tới lúc lao, nên đường lao tính được ngay, và mọi nét hẹn giờ từ đây để tới đất đúng lúc nổ.
  const from = { x: body.x, y: body.y - h * 0.45 }, to = { x: c.toX, y: c.toY - h * 0.2 }, rot = Math.atan2(to.y - from.y, to.x - from.x), left = Math.cos(rot) < 0 ? -1 : 1, ms = A.blastAt - A.diveAt;
  const size = (h * 1.5 * k) / FIRE_FIST.h, ux = Math.cos(rot), uy = Math.sin(rot);
  implode(fx, from.x, from.y, h * 1.5 * k, MERGE_MS * 0.65, EMBERS, 24, { additive: false, delay: MERGE_MS * 0.35 });
  if (!fx.scene.textures.exists(FIRE_FIST.key)) return;
  // Chạm đất rồi nắm đấm còn cắm đó một nhịp, lún xuống, rồi tan trong bụi lửa.
  const stay = 120;
  for (const part of ['tail', 'fist', 'glow'] as const) {
    const tail = part === 'tail', big = part === 'glow' ? 1.06 : 1;
    sprite(fx, FIRE_FIST.key, from.x, from.y, tail ? 0xff5a16 : part === 'glow' ? 0xff7a30 : 0xffffff, ms + stay, (im, u) => {
      const t = u * (ms + stay), q = clamp01(t / 40), e = easeIn(clamp01(t / ms)), sunk = clamp01((t - ms) / stay);
      im.setPosition(lerp(from.x + ux * h * 0.5, to.x, e), lerp(from.y + uy * h * 0.5, to.y, e) + h * 0.06 * sunk);
      im.setScale(size * (0.7 + 0.35 * q) * big * (tail ? 2.1 - 0.9 * sunk : 1 - 0.16 * sunk), left * size * (0.7 + 0.3 * q) * big * (tail ? 0.86 : 1 + 0.08 * sunk));
      im.setAlpha((tail ? 0.55 : part === 'glow' ? 0.4 : 0.96) * q * (1 - sunk ** 2));
    }, { additive: part === 'glow', depth: fx.depthTop - (tail ? 7.1 : part === 'fist' ? 7 : 6.9), delay: MERGE_MS }).setOrigin(FIRE_FIST.tipX, 0.5).setRotation(rot);
  }
}

/** Nắm đấm khổng lồ cắm xuống: bụi lửa phụt lên, vòng lửa chạy ra tới `radius`, pháp tướng tan lên trời, vảy và sừng vỡ tung khỏi người Kael. */
function avatarBlast(fx: FightFx, x: number, y: number, f: Facing, h: number, radius: number, k: number): void {
  const r = radius * k, mid = y - h * 0.4;
  flash(fx, 0xff9a50, 150);
  pop(fx, x, mid, h * 2.2 * k);
  blaze(fx, x, y + h * 0.06, h * 1.9 * k, 820, { depth: y + 1.5 });
  fireWave(fx, x, y, r * 0.16, r, 680);
  fireWave(fx, x, y, r * 0.1, r * 0.64, 600, { delay: 140, alpha: 0.92 });
  groundWave(fx, x, y, r * 1.05, EMBER, 560, { additive: false });
  scorch(fx, x, y, r * 0.62, 2300);
  slabRing(fx, x, y, r * 0.42, h * 0.28 * k, 8, 1000);
  slabRing(fx, x, y, r * 0.66, h * 0.26 * k, 10, 900, 90);
  const ghost = fx.reduced ? null : fireGiant(fx.scene);
  if (ghost) {
    const s = (h * TALL * k) / GIANT.waistY;
    sprite(fx, ghost, x, y, 0xff7a30, 760, (im, u) => {
      const e = easeOut(u), z = s * (0.8 + 0.5 * e);
      im.setPosition(x - f * h * 0.12 * k, y - h * k * (0.3 + 0.9 * e)).setScale(f * z, z * (1 + 0.12 * u)).setAlpha(0.6 * clamp01(u * 7) * (1 - u) ** 1.3);
    }, { depth: y + 1.4, delay: 70 }).setFrame('g0').setOrigin(GIANT.waistX / GIANT.w, GIANT.waistY / GIANT.h);
  }
  shards(fx, x, mid, 1, h * 1.15 * k, 24, 7, { angle: -Math.PI / 2, spread: 2.6, speed: 4, life: 950 });
  cinders(fx, x, mid, f, h * k, 26, { angle: -Math.PI / 2, spread: 2.8, speed: 6.5 });
  soot(fx, x, y, h * 1.3 * k, 8, { spread: r * 0.5, life: 1300 });
  // Vài đốm lửa còn cháy trên đất nứt.
  for (let i = 0; i < qty(fx, 7); i++) {
    const p = rim(x, y, r * rand(0.2, 0.85), (i + rand(0, 0.8)) * 0.9);
    blaze(fx, p.x, p.y + 3, h * rand(0.2, 0.34) * k, 1100, { single: true, delay: 320 + i * 60 });
  }
}

// ------------------------------------------------------------------ nối vào trận

/** Các nhịp của tướng chính và tướng đối thủ. */
export function cue(fx: FightFx, c: CueFx): void {
  switch (c.cue) {
    case 'gust':
      return gust(fx, c);
    case 'gather':
      return gather(fx, c);
    case 'chase':
      return leg(fx, c);
    case 'brand':
      return mark(fx, c);
    case 'sunder':
      return sunder(fx, c.x, c.y, c.h, c.n, c.ms);
    case 'rise':
      return rise(fx, c, 1);
    case 'meteor':
      return meteor(fx, c, 1);
    case 'merge':
      return merge(fx, c, 1);
    case 'burst':
      // Bão Quyền nổ ở đích trước mặt Kael. Pháp Tướng Quyền nổ ngay chỗ Kael đáp xuống.
      if (c.x === c.toX && c.y === c.toY) return avatarBlast(fx, c.x, c.y, c.facing, (c.body && giants.get(c.body)?.h) ?? c.h, c.n, 1);
      return stormBlast(fx, c.x, c.y, c.facing, c.h, c.n);
  }
}

const nudge = (fx: FightFx, heavy: boolean) => shakeScreen(fx.scene, heavy ? SHAKE_PX.medium : SHAKE_PX.light, heavy ? 180 : 110);

/** Bão Quyền của Phó tướng: người vẽ đã cho thân lướt quanh đích (`stormPath`), ở đây để lại bóng, đấm và nổ. */
export function stormAlone(fx: FightFx, c: CastFx): void {
  const { h, body } = c, prey = { x: c.toX, y: c.toY }, base = { arena: c.arena, facing: c.facing, h, body };
  if (body) echoes.set(body, {});
  fx.dust(c.x, c.y, 5, h / 150, -c.facing);
  for (let i = 0; i < S.hits; i++) at(fx, S.from + i * S.gap + 20, () => {
    jab(fx, body, i, h);
    echo(fx, body, h);
    sfx.punch(i % 2 ? 'R' : 'L', 'flurry', i);
  });
  at(fx, S.coilAt, () => gather(fx, { ...base, cue: 'gather', x: prey.x, y: prey.y, toX: prey.x, toY: prey.y, n: S.hits, ms: LEAN }));
  at(fx, S.lastAt, () => {
    stormBlast(fx, prey.x, prey.y, body ? sideOf(body) : c.facing, h * 0.9, S.radius * 0.85);
    sfx.dragon('blast');
    nudge(fx, true);
  });
}

/** Long Thần Truy Kích của Phó tướng: người vẽ đã cho thân chạy đúng đường của mô phỏng, ở đây để lại vệt lướt và cú đấm của từng chặng. */
export function chaseAlone(fx: FightFx, c: CastFx): void {
  const { h, body } = c;
  CHASE_LEGS.forEach(({ at: start, ms }, n) => {
    if (n === C.hops) return;
    let from: Spot | undefined;
    at(fx, start, () => {
      if (!live(body)) return;
      from = { x: body.x, y: body.y };
      streak(fx, body, ms, isLong(n) ? 3 : 2);
      fx.dust(body.x, body.y, isLong(n) ? 4 : 1, h / 190, -sideOf(body));
    });
    at(fx, n > C.hops ? C.lastAt + 10 : start + ms + 18, () => {
      if (!live(body) || !armOf(body)) return;
      if (from && Math.hypot(body.x - from.x, body.y - from.y) > h * 0.15) stroke(fx, from.x, from.y - h * 0.46, body.x, body.y - h * 0.46, h * 0.17, 0xff4a20, 190, { additive: false, alpha: 0.7, depth: fx.depthTop - 12 });
      if (n > C.hops) return pierce(fx, body, h * 0.9);
      jab(fx, body, n, h * 0.8);
      sfx.punch(n % 2 ? 'R' : 'L', 'flurry', n);
    });
  });
}

/** Ám kình của Phó tướng nổ: `at` là chỗ đứng của từng kẻ dính. */
export function sunderAll(fx: FightFx, spots: readonly Spot[], h: number): void {
  const each = Math.max(2, Math.round(C.hops / spots.length));
  spots.forEach((p, i) => sunder(fx, p.x, p.y, h * 0.9, each, i));
  sfx.dragon('blast');
}

/** Pháp Tướng Quyền của Phó tướng, bản thu nhỏ. */
export function avatarAlone(fx: FightFx, c: CastFx): void {
  const { h, body, facing } = c, fists = c.n ?? A.base, prey = { x: c.toX, y: c.toY };
  const beat = (kind: CueFx['cue'], n: number, ms: number, to: Spot): CueFx => ({ cue: kind, arena: c.arena, x: c.x, y: c.y, toX: to.x, toY: to.y, n, ms, facing, h, body });
  rise(fx, beat('rise', fists, A.rainAt, prey), SMALL);
  for (let i = 0; i < fists; i++) at(fx, avatarThrowAt(i, fists), () => {
    meteor(fx, beat('meteor', i, A.fallMs, meteorSpot(prey, i)), SMALL);
    at(fx, A.fallMs, () => sfx.dragon('fist', i));
  });
  at(fx, A.mergeAt, () => merge(fx, beat('merge', fists, A.blastAt - A.mergeAt, prey), SMALL));
  at(fx, A.blastAt, () => {
    avatarBlast(fx, prey.x, prey.y, facing, h, A.radius * 0.8, SMALL);
    sfx.dragon('crash');
    nudge(fx, true);
  });
}
