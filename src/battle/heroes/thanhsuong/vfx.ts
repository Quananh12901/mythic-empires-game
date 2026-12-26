/**
 * Hiệu ứng của Thanh Sương: đường thẳng và sương giá. Phi kiếm bay thẳng tắp, ghim lại một nhịp rồi vỡ thành mảnh băng;
 * vết trên đất là những vạch sương thẳng, không có vòng sóng lửa hay cung chém tròn.
 * Phi kiếm và cự kiếm lấy từ tranh vẽ sẵn (`fxart-frost_sword`, `fxart-great_sword`).
 */
import type Phaser from 'phaser';
import { THANHSUONG_TUNING as T } from '../../../config/thanhsuong';
import type { FightFx } from '../../FightFx';
import { bigArt, feetOf, firstHit, flat, hitSlot, live, onFloor, rim, sizeOf, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { afterimages, at, clamp01, dim, easeIn, easeOut, flash, motes, qty, rand, smoke, sparks, speedLines, sprite } from '../../vfx/kit';
import type { CastFx, CueFx, FrameFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { texFrost, texIce, texRime, texSword } from './art';

const ICE = 0xbfd4ff;
const FROST = 0xdfeaff;

/** Chiêu đang ra: sân nhìn từ xa chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, 0 | 1 | 2 | 3>();

// ------------------------------------------------------------------ hình khối riêng

/** Băng vỡ văng ra. */
function shatter(fx: FightFx, x: number, y: number, n: number, h: number, o: { angle?: number; spread?: number; power?: number; size?: number; delay?: number } = {}): void {
  for (let i = qty(fx, n); i > 0; i--)
    sparks(fx, x, y, 1, h * 3.4 * (o.power ?? 1), [WHITE], { tex: texIce(fx.scene, i), tumble: true, additive: false, angle: o.angle ?? -Math.PI / 2, spread: o.spread ?? 1.5, gravity: h * 7, life: 560, size: (h * 0.17 * (o.size ?? 1)) / 128, delay: o.delay });
}

/** Vạch sương thẳng từ A tới B. `ground`: nằm trên đất. */
function rime(fx: FightFx, a: Spot, b: Spot, width: number, life: number, o: { delay?: number; ground?: boolean; draw?: number; depth?: number; alpha?: number } = {}): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y), rot = Math.atan2(b.y - a.y, b.x - a.x), draw = o.draw ?? 70;
  if (len < 4) return;
  sprite(fx, texRime(fx.scene), a.x, a.y, WHITE, life, (im, u) => {
    const go = easeOut(clamp01((u * life) / draw));
    im.setPosition(a.x + ((b.x - a.x) * go) / 2, a.y + ((b.y - a.y) * go) / 2).setRotation(rot).setScale((len * go) / 640, (width / 96) * (o.ground ? 0.6 : 1) * (1 - 0.55 * u)).setAlpha((o.alpha ?? 1) * clamp01((1 - u) * 2.2));
  }, { additive: false, delay: o.delay, depth: o.depth ?? (o.ground ? fx.depthGround + 1.4 : fx.depthTop - 1) });
}

/** Hoa sương nở trên đất. */
function frostbloom(fx: FightFx, x: number, y: number, radius: number, life: number, o: { delay?: number; grow?: number; alpha?: number } = {}): void {
  const rot = rand(0, 1);
  flat(fx, texFrost(fx.scene), x, y, life, o.delay ?? 0, fx.depthGround + 1.1, (disc, face, u) => {
    const s = ((radius * 2) / 610) * easeOut(clamp01((u * life) / (o.grow ?? 160)));
    face.setRotation(rot);
    disc.setScale(s, s * 0.44).setAlpha((o.alpha ?? 0.92) * clamp01((1 - u) * 2.4));
  });
}

/** Phi kiếm bay thẳng từ A tới B, tới nơi thì ghim lại `stick` ms rồi vỡ. */
function flySword(fx: FightFx, a: Spot, b: Spot, size: number, ms: number, o: { delay?: number; stick?: number; h?: number; trail?: boolean; depth?: number; shards?: number } = {}): void {
  const rot = Math.atan2(b.y - a.y, b.x - a.x), stick = o.stick ?? 0, life = ms + stick + 50, k = size / 256, h = o.h ?? size;
  sprite(fx, texSword(fx.scene), a.x, a.y, WHITE, life, (im, u) => {
    const t = u * life, go = clamp01(t / ms), e = go ** 1.25, held = t > ms, shake = held && !fx.reduced ? Math.sin(t * 0.5) * 0.05 * Math.exp(-(t - ms) / 40) : 0;
    im.setOrigin(0.94, 0.5).setPosition(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e).setRotation(rot + shake).setScale(k * (held ? 1 : 1.12), k * (held ? 1 : 0.88)).setAlpha(clamp01(go * 8) * clamp01((life - t) / 50));
  }, { additive: false, delay: o.delay, depth: o.depth ?? fx.depthTop });
  if (o.trail ?? true) rime(fx, a, b, h * 0.11, ms + 170, { delay: (o.delay ?? 0) + ms * 0.12, draw: ms, alpha: 0.85, depth: (o.depth ?? fx.depthTop) - 1 });
  if (o.shards) at(fx, (o.delay ?? 0) + ms + stick, () => shatter(fx, b.x, b.y, o.shards!, h, { angle: rot + Math.PI, spread: 1.1 }));
}

// ------------------------------------------------------------------ Phi Kiếm (đòn thường)

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f } = c, fly = 118, go = T.basic.hitAt - fly, from = { x: x - f * h * 0.26, y: y - h * 0.98 }, to = { x: c.toX, y: c.toY - h * 0.45 };
  const aimAt = Math.atan2(to.y - from.y, to.x - from.x);
  // kiếm rời vai, xoay mũi về phía địch rồi mới phóng
  sprite(fx, texSword(fx.scene), from.x, from.y, WHITE, go - 20, (im, u) => im.setPosition(from.x - f * h * 0.1 * u, from.y - h * 0.03 * u).setRotation(-Math.PI / 2 + (((aimAt + Math.PI / 2 + Math.PI * 3) % TAU) - Math.PI) * easeOut(u)).setScale((h * 0.6 * (0.6 + 0.4 * u)) / 256).setAlpha(clamp01(u * 4)), { additive: false, delay: 20 });
  flySword(fx, { x: from.x - f * h * 0.1, y: from.y - h * 0.03 }, to, h * 0.72, fly, { delay: go, stick: 50, h });
}

// ------------------------------------------------------------------ Ngự Kiếm Hồi Phong

function retreat(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.hoiphong, reach = s.reach * (c.arena ? 1 : 0.95), fly = 190;
  frostbloom(fx, x, y, h * 0.62, 760, { delay: s.dashStart, grow: 90 });
  shatter(fx, x, y - h * 0.05, 7, h, { angle: f > 0 ? -0.9 : Math.PI + 0.9, spread: 0.7, delay: s.dashStart });
  if (!c.aimed) at(fx, s.dashStart + 40, () => afterimages(fx, c.body, onFloor(c.arena, { x: x - f * s.backDist, y }).x, y, 3, ICE, 300, { alpha: 0.42, stagger: 50 }));
  // ba thanh kiếm xoè quạt trước mặt rồi phóng
  at(fx, s.hitAt - 130, () => {
    for (let i = -1; i <= 1; i++) sprite(fx, texSword(fx.scene), x, y, WHITE, 126, (im, u) => {
      const p = feetOf(c), a = Math.atan2(i * s.spreadY, reach) * 2.6 * easeOut(u);
      im.setOrigin(0.3, 0.5).setPosition(p.x + f * h * 0.34, p.y - h * 0.52 + i * h * 0.16 * u).setRotation(f > 0 ? a : Math.PI - a).setScale((h * 0.72 * easeOut(clamp01(u * 2))) / 256).setAlpha(clamp01(u * 5));
    }, { additive: false });
  });
  at(fx, s.hitAt - 6, () => {
    const p = feetOf(c), a = { x: p.x + f * h * 0.42, y: p.y - h * 0.5 };
    for (let i = -1; i <= 1; i++) {
      const end = { x: p.x + f * reach, y: p.y + i * s.spreadY };
      flySword(fx, { x: a.x, y: a.y + i * h * 0.16 }, { x: end.x, y: end.y - h * 0.3 }, h * 0.85, fly, { h, shards: 3 });
      rime(fx, { x: p.x + f * h * 0.4, y: p.y + i * h * 0.06 }, end, h * 0.34, 820, { ground: true, draw: fly, delay: 20 });
    }
    smoke(fx, p.x + f * h * 0.7, p.y - h * 0.3, 4, h * 0.6, FROST, { drift: f * h * 0.8, rise: h * 0.12, alpha: 0.4, life: 520 });
  });
}

// ------------------------------------------------------------------ Kiếm Triều

/** Đàn kiếm chảy thành dòng: gom sau lưng, tràn tới hết tầm, quay mũi rồi tràn về. */
function tide(fx: FightFx, a: Spot, b: Spot, n: number, h: number, body?: HeroBody): void {
  const s = T.kiemtrieu, f = b.x >= a.x ? 1 : -1, half = 115, life = s.backAt + half + 60, count = Math.max(3, fx.load > 320 ? Math.min(5, n) : n);
  const ease = (u: number) => u * u * (3 - 2 * u);
  speedLines(fx, f, 0xcfe0ff, 340, 10, s.outAt - half);
  for (let i = 0; i < count; i++) {
    const lane = count > 1 ? (i / (count - 1)) * 2 - 1 : 0, lag = Math.abs(lane) * 42 + (i % 2) * 14, oy = lane * s.halfY * 0.8, home = -Math.PI / 2 + lane * 0.95, k = (h * 0.66) / 256;
    const start = (): Spot => { const p = live(body) ? { x: body.x, y: body.y } : a; return { x: p.x + Math.cos(home) * h * 0.62 - f * h * 0.12, y: p.y - h * 0.62 + Math.sin(home) * h * 0.56 }; };
    const far = { x: b.x - f * lag * 0.35, y: b.y + oy - h * 0.36 };
    let prev: Spot | null = null;
    sprite(fx, texSword(fx.scene), a.x, a.y, WHITE, life, (im, u) => {
      const t = u * life - lag, o0 = s.outAt - half, o1 = s.outAt + half, b0 = s.backAt - half, b1 = s.backAt + half, dir = f > 0 ? 0 : Math.PI;
      const p0 = start();
      let x: number, y: number, r: number;
      if (t < o0) {
        const g = easeOut(clamp01(t / Math.max(1, o0 - 40)));
        x = p0.x; y = p0.y + h * 0.35 * (1 - g);
        r = home + (Math.atan2(Math.sin(dir - home), Math.cos(dir - home))) * ease(clamp01((t - o0 + 70) / 70));
        im.setAlpha(g);
      } else if (t < o1) {
        const g = ease((t - o0) / (o1 - o0));
        x = p0.x + (far.x - p0.x) * g; y = p0.y + (far.y - p0.y) * easeOut(g) + Math.sin(g * 9 + i) * h * 0.05;
        r = prev ? Math.atan2(y - prev.y, x - prev.x) : dir;
      } else if (t < b0) {
        const g = clamp01((t - o1) / (b0 - o1));
        x = far.x + f * h * 0.3 * Math.sin(g * Math.PI); y = far.y - lane * s.halfY * 1.6 * ease(g);
        r = dir + f * (lane >= 0 ? -1 : 1) * Math.PI * ease(g);
      } else {
        const g = ease(clamp01((t - b0) / (b1 - b0))), y0 = far.y - lane * s.halfY * 1.6;
        x = far.x + (p0.x - far.x) * g; y = y0 + (p0.y - y0) * easeIn(g) + Math.sin(g * 9 + i) * h * 0.05;
        r = prev && g > 0.02 ? Math.atan2(y - prev.y, x - prev.x) : dir + Math.PI;
        im.setAlpha(clamp01((life - lag - t) / 90));
      }
      prev = { x, y };
      im.setOrigin(0.6, 0.5).setPosition(x, y).setRotation(r).setScale(k);
    }, { additive: false, depth: fx.depthTop - 2 + i * 0.01 });
  }
  // hai lượt kiếm cày hai lớp vạch sương trên đất
  for (const [t, from, to] of [[s.outAt - 70, a, b], [s.backAt - 70, b, a]] as const) for (let i = -1; i <= 1; i++) {
    const y = b.y + i * s.halfY * 0.62;
    rime(fx, { x: from === a ? a.x + f * h * 0.35 : b.x, y: from === a ? a.y + i * h * 0.12 : y }, { x: to === a ? a.x + f * h * 0.35 : b.x, y: to === a ? a.y + i * h * 0.12 : y }, h * 0.3, 700, { ground: true, delay: t + Math.abs(i) * 24, draw: 190 });
  }
  for (const t of [s.outAt, s.backAt]) at(fx, t - 40, () => {
    for (let i = 1; i <= 4; i++) smoke(fx, a.x + ((b.x - a.x) * i) / 4.6, b.y, 1, h * 0.7, FROST, { spread: s.halfY * 0.7, rise: h * 0.14, alpha: 0.36, life: 560, depth: b.y - 1 });
  });
}

// ------------------------------------------------------------------ Vạn Kiếm Quy Tông

/** Vầng kiếm mở sau lưng, phóng hết lên trời, trút xuống như mưa và cắm đầy đất, rồi cự kiếm rơi làm tất cả cùng vỡ. */
function thousandSwords(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.vankiem, p = onFloor(c.arena, { x: c.toX, y: c.toY }), r = s.radius * (c.arena ? 1 : 0.95);
  dim(fx, 0x06122f, 0.66, s.duration + 260);
  frostbloom(fx, x, y, h * 0.75, 900);
  const wheel = Math.max(8, qty(fx, 16));
  for (let i = 0; i < wheel; i++) {
    const a0 = (i / wheel) * TAU, delay = i * 12, life = s.firstAt - delay, k = (h * 0.62) / 256;
    sprite(fx, texSword(fx.scene), x, y, WHITE, life, (im, u) => {
      const t = u * life + delay, q = feetOf(c), a = a0 + t * 0.0021 * f, open = easeOut(clamp01((t - delay) / 190)), up = easeIn(clamp01((t - s.firstAt + 110) / 110)), rad = h * (0.42 + 0.36 * open);
      const aim = a + Math.atan2(Math.sin(-Math.PI / 2 - a), Math.cos(-Math.PI / 2 - a)) * clamp01(up * 3);
      im.setOrigin(0.3, 0.5).setPosition(q.x + Math.cos(a) * rad, q.y - h * 0.72 + Math.sin(a) * rad - up * h * 6).setRotation(aim).setScale(k * open).setAlpha(clamp01(open * 1.6));
    }, { additive: false, delay, depth: (live(c.body) ? c.body.depth : y) - 0.5 });
  }
  // sương lan dần theo mưa kiếm
  sprite(fx, texFrost(fx.scene), p.x, p.y, WHITE, s.finalAt - s.firstAt + 80, (im, u) => im.setScale(((r * 2) / 610) * (0.35 + 0.65 * easeOut(u)), ((r * 2) / 610) * (0.35 + 0.65 * easeOut(u)) * 0.46).setAlpha(0.72 * clamp01(u * 5)), { additive: false, delay: s.firstAt, depth: fx.depthGround + 0.9 });

  const per = Math.max(1, qty(fx, fx.soft ? 2 : 4)), fall = 125;
  for (let w = 0; w < s.hits; w++) for (let i = 0; i < per; i++) {
    const q = onFloor(c.arena, rim(p.x, p.y, r * Math.sqrt(rand(0.02, 0.98)), rand(0, TAU), 0.46), 20), land = s.firstAt + w * s.every + rand(-24, 24), lean = Math.PI / 2 - f * rand(0.1, 0.34), size = h * rand(0.62, 0.86);
    const from = { x: q.x - Math.cos(lean) * h * 3.4, y: q.y - Math.sin(lean) * h * 3.4 }, stay = s.finalAt - land + Math.hypot(q.x - p.x, (q.y - p.y) * 2) * 0.35, life = fall + stay;
    sprite(fx, texSword(fx.scene), from.x, from.y, WHITE, life, (im, u) => {
      const t = u * life, go = clamp01(t / fall), hum = t > fall && !fx.reduced ? Math.sin(t * 0.09 + i) * 0.012 : 0;
      im.setOrigin(0.86, 0.5).setPosition(from.x + (q.x - from.x) * go, from.y + (q.y - from.y) * go).setRotation(lean + hum).setScale((size / 256) * (go < 1 ? 1.2 : 1), (size / 256) * (go < 1 ? 0.85 : 1)).setAlpha(clamp01(go * 5));
    }, { additive: false, delay: land - fall, depth: q.y + 1 });
    if (i === 0) rime(fx, { x: from.x + (q.x - from.x) * 0.45, y: from.y + (q.y - from.y) * 0.45 }, q, h * 0.09, 170, { delay: land - 60, draw: 60, depth: q.y + 0.6 });
    if (i < 2) shatter(fx, q.x, q.y, 1, h, { power: 0.55, size: 0.8, delay: land });
    // hết giờ thì vỡ
    if (i % 2 === 0) shatter(fx, q.x, q.y - size * 0.4, 2, h, { power: 0.8, delay: land - fall + life });
  }

  const drop = 190, stand = 330, tall = h * 4.1;
  bigArt(fx, 'great_sword', p.x, p.y, tall, drop + stand + 260, (im, u, k) => {
    const t = u * (drop + stand + 260), go = easeIn(clamp01(t / drop)), out = clamp01((t - drop - stand) / 260), shake = t > drop && !fx.reduced ? Math.sin(t * 0.22) * h * 0.02 * Math.exp(-(t - drop) / 70) : 0;
    im.setOrigin(0.5, 0.97).setPosition(p.x + shake, p.y + h * 0.1 - (1 - go) * h * 5.5).setScale(k * (1 - 0.25 * out), k).setAlpha(clamp01(t / 50) * (1 - easeIn(out)) * (fx.soft ? 0.85 : 1));
  }, { delay: s.finalAt - drop, depth: p.y + 8 });
  at(fx, s.finalAt - 8, () => {
    flash(fx, 0xdfeaff, 130);
    frostbloom(fx, p.x, p.y, s.finalRadius * 1.25, 1500, { grow: 110 });
    // vết nứt thẳng toả ra tám hướng
    for (let i = 0; i < 8; i++) {
      const q = rim(p.x, p.y, r * rand(0.95, 1.2), (i / 8) * TAU + 0.2);
      rime(fx, p, q, h * 0.42, 1250, { ground: true, draw: 120, delay: (i % 2) * 24 });
    }
    shatter(fx, p.x, p.y - h * 0.1, 18, h, { power: 1.6, size: 1.5, spread: 1.25 });
    smoke(fx, p.x, p.y, 10, h * 0.95, FROST, { spread: s.finalRadius * 0.8, rise: h * 0.3, alpha: 0.5, life: 950, depth: p.y + 2 });
    motes(fx, p.x, p.y, 16, r * 0.8, h * 1.6, [ICE, WHITE], { life: 1100, size: h / 95, delay: stand });
    shatter(fx, p.x, p.y - h * 1.8, 8, h, { power: 0.9, size: 1.2, spread: Math.PI, delay: stand + 60 });
  });
}

// ------------------------------------------------------------------ Kiếm Ý: kiếm nhỏ xoè sau lưng

interface Halo {
  box: Phaser.GameObjects.Container;
  swords: Phaser.GameObjects.Image[];
  n: number;
  h: number;
  seen: number;
}
const halos = new WeakMap<HeroBody, Halo>();

function frame(fx: FightFx, f: FrameFx): void {
  const n = Math.min(T.kiemy.max, Math.max(0, Math.floor(f.stacks ?? 0)));
  let s = halos.get(f.body);
  if (!s?.box.active) {
    if (!n) return;
    const { scene } = fx, box = scene.add.container(f.body.x, f.body.y);
    const swords = Array.from({ length: T.kiemy.max }, () => scene.add.image(0, 0, texSword(scene)).setOrigin(0.12, 0.5).setAlpha(0));
    const made: Halo = { box, swords, n, h: f.h, seen: f.t };
    s = made;
    box.add(swords);
    halos.set(f.body, made);
    fx.add([box], 3_600_000, (_u, now) => {
      const { body } = f;
      // Tướng đã rời sân hoặc gục thì kiếm ẩn theo.
      if (!live(body) || Math.abs(now - made.seen) > 160) return void box.setVisible(false);
      box.setPosition(body.x, body.y - made.h * 0.52).setDepth(body.depth - 0.28).setAlpha(body.alpha);
      swords.forEach((im, i) => {
        const on = i < made.n, side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * Math.ceil(i / 2) * 0.27, bob = Math.sin(now * 0.004 + i * 1.1) * made.h * 0.012, full = made.n >= T.kiemy.max;
        const d = made.h * 0.3 + bob;
        im.setPosition(Math.cos(a) * d, Math.sin(a) * d).setRotation(a).setScale((made.h * 0.5) / 256).setTint(full ? WHITE : 0xd5e2ff);
        im.setAlpha(im.alpha + ((on ? (full ? 1 : 0.86) : 0) - im.alpha) * 0.25);
      });
    });
  }
  s.n = n;
  s.h = f.h;
  s.seen = f.t;
}

// ------------------------------------------------------------------ nhịp riêng, trúng đòn

function cue(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c);
  if (c.cue === 'swarm') tide(fx, { x: c.x, y: c.y }, { x: c.toX, y: c.toY }, c.n, h, c.body);
  else if (c.cue === 'pierce') {
    const a = { x: c.x, y: c.y - h * 0.42 }, b = { x: c.toX, y: c.toY - h * 0.42 };
    flySword(fx, a, b, h * 0.95, 150, { h, shards: 3 });
    rime(fx, { x: c.x, y: c.y }, { x: c.toX, y: c.toY }, h * 0.24, 520, { ground: true, draw: 140 });
  }
}

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e, slot = hitSlot(kind, slots.get(fx)), back = f > 0 ? Math.PI : 0;
  if (kind === 'thanhsuongRain') {
    if (fx.load < 300) shatter(fx, x, y, 1, h, { power: 0.7 });
    return true;
  }
  if (kind === 'thanhsuongTwin') {
    flySword(fx, { x: x - f * h * 1.1, y: y - h * 1.5 }, { x, y }, h * 0.72, 45, { h, stick: 90, shards: 4 });
    return true;
  }
  if (kind === 'thanhsuongSkill3' || slot === 3) {
    if (fx.load < 340) shatter(fx, x, y, 2, h, { power: 0.9 });
    return true;
  }
  if (kind === 'thanhsuongSkill1' || kind === 'thanhsuongSkill2' || kind === 'thanhsuongPierce' || slot) {
    const a = rand(-0.22, 0.22), r = h * 0.85;
    rime(fx, { x: x - f * Math.cos(a) * r, y: y - Math.sin(a) * r }, { x: x + f * Math.cos(a) * r, y: y + Math.sin(a) * r }, h * 0.3, 260, { draw: 50 });
    shatter(fx, x, y, 4, h, { angle: f > 0 ? 0 : Math.PI, spread: 0.8 });
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên phi kiếm vẽ ở đây.
  if (!e.arena && firstHit(slots, fx)) {
    const a = e.from ? { x: e.from.x - f * h * 0.26, y: e.from.y - h * 0.98 } : { x: x - f * h * 1.9, y: y - h * 0.5 };
    flySword(fx, a, { x, y }, h * 0.85, 90, { h, stick: 40 });
  }
  // ba vạch thẳng giao nhau như hoa sương
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.26, r = h * (e.crit ? 0.5 : 0.34);
    rime(fx, { x: x - Math.cos(a) * r, y: y - Math.sin(a) * r }, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }, h * 0.13, 210, { draw: 40, delay: e.arena ? 0 : 60 });
  }
  shatter(fx, x, y, e.crit ? 6 : 4, h, { angle: back, spread: 1.2, delay: e.arena ? 0 : 60 });
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    slots.set(fx, slot);
    if (slot === 1) retreat(fx, c);
    else if (slot === 3) thousandSwords(fx, c);
    else if (slot === 0) basic(fx, c);
    // Kiếm Triều vẽ theo nhịp `swarm` vì số kiếm tuỳ số tầng Kiếm Ý; Phó tướng không báo nhịp nên vẽ ngay.
    else if (c.aimed) tide(fx, { x: c.x, y: c.y }, onFloor(c.arena, { x: c.x + c.facing * T.kiemtrieu.reach * 0.92, y: c.toY }), 5, sizeOf(c), c.body);
    return true;
  },
  hit,
  frame,
  cue,
};
