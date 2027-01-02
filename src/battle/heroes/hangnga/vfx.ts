/**
 * Hiệu ứng của Hằng Nga: mềm và tròn. Dải lụa hai mặt vặn mình, sen nở dưới chân, hoa quế bay, trăng rằm rọi xuống, thỏ ngọc giã thuốc.
 * Mặt trăng và thỏ là tranh vẽ sẵn (`fxart-full_moon`, `fxart-rabbit_*`). Không có tia nhọn: chiêu của Hằng Nga cứu người trước, đánh sau.
 */
import { HANGNGA_TUNING as T } from '../../../config/hangnga';
import type { FightFx } from '../../FightFx';
import { bigArt, feetOf, firstHit, flat, hitSlot, live, onFloor, rim, sizeOf, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { at, clamp01, dim, easeIn, easeOut, envelope, flash, groundWave, motes, pillar, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import type { CastFx, CueFx, FrameFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { texBeam, texBloom, texDrop, texLotus, texPhases, texVeil } from './art';

const ROSE = 0xff9ad5;
const BLUSH = 0xffdcf1;
const MOON = 0xfff1c2;
const JADE = 0x8fe8cc;
const GOLD = 0xffd45e;
const PLUM = 0x8c3a74;

/** Chiêu đang ra: sân nhìn từ xa chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, 0 | 1 | 2 | 3>();

// ------------------------------------------------------------------ hình khối riêng

/** Dải lụa hai mặt chạy theo `path`: mặt hồng, lưng nhạt, vặn mình dọc đường đi, viền mận mảnh. */
function silk(fx: FightFx, path: (t: number) => Spot, width: number, life: number, o: { delay?: number; depth?: number; tail?: number; twist?: number } = {}): void {
  const { tail = 0.7, twist = 11 } = o, g = fx.scene.add.graphics().setDepth(o.depth ?? fx.depthTop - 2), N = 26;
  fx.add([g], life, (u) => {
    const head = Math.min(1, u * (1 + tail)), from = Math.max(0, u * (1 + tail) - tail);
    g.clear();
    if (head - from < 0.02) return;
    const pts = Array.from({ length: N + 1 }, (_, i) => path(from + ((head - from) * i) / N));
    const up: Spot[] = [], low: Spot[] = [], face: number[] = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(N, i + 1)], b = pts[Math.max(0, i - 1)], dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy) || 1, t = i / N;
      const turn = Math.cos(t * twist + u * 7), w = width * 0.5 * Math.min(1, t * 5) * Math.min(1, (1 - t) * 6 + 0.12) * (0.22 + 0.78 * Math.abs(turn));
      face.push(turn);
      up.push({ x: p.x - (dy / d) * w, y: p.y + (dx / d) * w });
      low.push({ x: p.x + (dy / d) * w, y: p.y - (dx / d) * w });
    });
    const a = clamp01((1 - u) * 4);
    for (let i = 0; i < N; i++) g.fillStyle(face[i] > 0 ? ROSE : BLUSH, 0.94 * a).fillPoints([up[i], up[i + 1], low[i + 1], low[i]], true);
    for (const edge of [up, low]) {
      g.lineStyle(1.8, PLUM, 0.75 * a).beginPath().moveTo(edge[0].x, edge[0].y);
      for (const p of edge) g.lineTo(p.x, p.y);
      g.strokePath();
    }
    g.lineStyle(1.6, WHITE, 0.85 * a).beginPath().moveTo((up[0].x * 2 + low[0].x) / 3, (up[0].y * 2 + low[0].y) / 3);
    for (let i = 1; i <= N; i++) g.lineTo((up[i].x * 2 + low[i].x) / 3, (up[i].y * 2 + low[i].y) / 3);
    g.strokePath();
  }, o.delay ?? 0);
}

/** Hoa quế: `fall` rơi lả tả, không thì tung lên rồi rơi. */
function blooms(fx: FightFx, x: number, y: number, n: number, spread: number, h: number, o: { fall?: number; delay?: number; life?: number; depth?: number } = {}): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * (o.fall ? spread : spread * 0.25), sy = y + rand(-0.2, 0.2) * h * 0.4, vx = o.fall ? rand(-0.2, 0.2) * h : (sx - x) * 3 + rand(-0.5, 0.5) * spread, ph = rand(0, 6), k = (h * rand(0.1, 0.17)) / 96;
    sprite(fx, texBloom(fx.scene), sx, sy, WHITE, (o.life ?? 900) * rand(0.75, 1.15), (im, u) => {
      const y1 = o.fall ? o.fall * u : -h * 0.75 * Math.sin(u * Math.PI * 0.72) + h * 0.5 * u * u;
      im.setPosition(sx + vx * easeOut(u) + Math.sin(u * 5 + ph) * h * 0.07, sy + y1).setRotation(ph + u * 4).setScale(k * (0.35 + 0.65 * Math.abs(Math.cos(u * 6 + ph))), k).setAlpha(envelope(u, 0.1, 0.35));
    }, { additive: false, delay: (o.delay ?? 0) + rand(0, 120), depth: o.depth });
  }
}

/** Sen nở trên đất. */
function lotus(fx: FightFx, x: number, y: number, radius: number, life: number, delay = 0, alpha = 0.92): void {
  flat(fx, texLotus(fx.scene), x, y, life, delay, fx.depthGround + 1.2, (disc, face, u) => {
    const open = 1 - (1 - clamp01(u * 3.2)) ** 3, s = ((radius * 2) / 490) * (0.25 + 0.75 * open + 0.06 * Math.sin(open * Math.PI));
    face.setRotation(0.7 * (1 - open));
    disc.setScale(s, s * 0.44).setAlpha(alpha * clamp01(u * 8) * clamp01((1 - u) * 2.6));
  });
}

// ------------------------------------------------------------------ Lụa Trăng (đòn thường)

/** Dải lụa uốn hình chữ S từ tay tới đích, chạm sau `ms`. */
function lash(fx: FightFx, a: Spot, b: Spot, h: number, ms: number, delay = 0): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y), bend = Math.min(h * 0.34, len * 0.2);
  silk(fx, (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + Math.sin(t * TAU * 1.05) * bend * (1 - 0.6 * t) }), h * 0.2, ms * 1.75, { delay, tail: 0.75 });
}

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f } = c;
  lash(fx, { x: x + f * h * 0.26, y: y - h * 0.58 }, { x: c.toX, y: c.toY - h * 0.45 }, h, 175, T.basic.hitAt - 175);
}

// ------------------------------------------------------------------ Ánh Trăng Rằm

function moonbeam(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), m = T.trangram, p = onFloor(c.arena, { x: c.toX, y: c.toY }), r = m.radius * (c.arena ? 1 : 0.95), top = p.y - h * 2.15;
  lotus(fx, c.x, c.y, h * 0.55, m.duration);
  silk(fx, (t) => {
    const a = -Math.PI / 2 + c.facing * t * 5.2, q = feetOf(c);
    return { x: q.x + Math.cos(a) * h * (0.3 + 0.2 * t), y: q.y - h * (0.3 + 0.75 * t) + Math.sin(a) * h * 0.1 };
  }, h * 0.15, 560, { tail: 0.8 });
  // trăng rằm mọc trên đầu con mồi
  bigArt(fx, 'full_moon', p.x, top, h * 1.25, m.duration + 180, (im, u, k) => {
    const t = u * (m.duration + 180), up = easeOut(clamp01(t / 320)), out = clamp01((t - m.hitAt - 260) / 300), flare = Math.exp(-Math.abs(t - m.hitAt) / 60);
    im.setPosition(p.x, top + h * 0.35 * (1 - up)).setScale(k * (0.45 + 0.55 * up + 0.08 * flare)).setAlpha(up * (1 - easeIn(out)));
  }, { depth: fx.depthTop - 18 });
  sprite(fx, 'fx-glow', p.x, top, MOON, m.duration, (im, u) => im.setScale((h * (0.9 + 0.5 * u)) / 64).setAlpha(0.42 * envelope(u, 0.4, 0.3)), { depth: fx.depthTop - 19 });
  groundWave(fx, p.x, p.y, r, ROSE, m.hitAt, { alpha: 0.35 });
  at(fx, m.hitAt - 12, () => {
    // Quạt sáng toả từ mặt trăng xuống đoá sen, mỏng đủ để vẫn thấy kẻ đứng bên trong.
    for (const [k, col, a] of [[1, ROSE, 0.5], [0.62, MOON, 0.7]] as const) {
      sprite(fx, texBeam(fx.scene), p.x, p.y, col, 620, (im, u) => {
        const w = u < 0.12 ? easeOut(u / 0.12) : 1 - 0.45 * easeIn((u - 0.12) / 0.88);
        im.setOrigin(0.5, 0.97).setScale((r * 2 * k * w) / 256, (p.y - top) / 372).setAlpha(a * clamp01((1 - u) * 2));
      }, { depth: p.y + 5 });
    }
    lotus(fx, p.x, p.y, r, 900);
    groundWave(fx, p.x, p.y, r * 1.3, MOON, 520);
    blooms(fx, p.x, top + h * 0.6, 9, r * 0.75, h, { fall: h * 1.5, life: 950 });
    motes(fx, p.x, p.y, 12, r * 0.85, h * 1.2, [MOON, BLUSH, WHITE], { life: 950, size: h / 90 });
  });
}

// ------------------------------------------------------------------ Thỏ Ngọc Giã Thuốc

function pounding(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = T.thongoc, f = c.facing, p = onFloor(c.arena, { x: c.x + f * h * 0.98, y: c.y + h * 0.06 }), tall = h * 1.02, born = 50, life = s.duration - born + 160;
  const mortar = { x: p.x + f * tall * 0.24, y: p.y - tall * 0.34 }, since = (ms: number) => s.pounds.map((t) => ms - t).filter((d) => d >= -16);
  lotus(fx, p.x, p.y, h * 0.72, life + born, 0);
  motes(fx, p.x, p.y - h * 0.2, 9, h * 0.45, h * 0.7, [MOON, BLUSH], { life: 520, size: h / 100 });
  // hai tư thế của thỏ: chày giơ lên và chày nện xuống
  for (const down of [false, true]) bigArt(fx, down ? 'rabbit_down' : 'rabbit_up', p.x, p.y, tall, life, (im, u, k) => {
    const ms = born + u * life, d = since(ms), last = d.length ? Math.min(...d) : Infinity, low = last < 105, up = easeOut(clamp01((ms - born) / 150)), out = clamp01((ms - s.duration + 40) / 190);
    const press = low ? 0.07 * Math.exp(-Math.max(0, last) / 45) : 0;
    im.setVisible(low === down).setOrigin(0.5, 0.98).setScale(f * k * (0.6 + 0.4 * up + press), k * (0.6 + 0.4 * up - press)).setAlpha(up * (1 - easeIn(out)));
  }, { delay: born, depth: p.y + 3 });
  s.pounds.forEach((t, i) => at(fx, t - 8, () => {
    const last = i === s.pounds.length - 1, tint = last ? GOLD : JADE, r = s.radius * (c.arena ? 1 : 0.95);
    groundWave(fx, c.x, c.y, r, tint, 460, { alpha: last ? 0.9 : 0.6 });
    groundWave(fx, p.x, p.y, h * 0.7, WHITE, 260);
    smoke(fx, mortar.x, mortar.y, last ? 6 : 4, h * 0.5, last ? 0xffe9b0 : 0xc4f5e4, { rise: h * 0.55, spread: h * 0.16, alpha: 0.55, life: 700, depth: p.y + 5 });
    sparks(fx, mortar.x, mortar.y, last ? 12 : 7, h * 3, [tint, WHITE, BLUSH], { angle: -Math.PI / 2, spread: 0.75, size: h / 150, life: 520, gravity: h * 5 });
    motes(fx, c.x, c.y, last ? 16 : 9, r * 0.8, h * 0.8, [tint, MOON], { life: 900, size: h / 105 });
    if (last) blooms(fx, mortar.x, mortar.y, 10, h * 1.4, h);
  }));
}

// ------------------------------------------------------------------ Linh Dược Trường Sinh

/** Bay lên trước vầng trăng lớn, rắc linh dược như mưa rồi thả vành pha trăng lan khắp sân. */
function elixir(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = T.linhduoc, { x, y } = c, r = s.waveRadius * (c.arena ? 1 : 0.95), life = s.duration + 120;
  // Sân làng có nhà cửa: vầng trăng nằm ngay sau lưng Hằng Nga, không chìm sau các công trình.
  const back = c.arena ? 0.84 : y - 1.5;
  dim(fx, 0x120a2e, 0.62, life);
  lotus(fx, x, y, h * 0.95, 1000);
  bigArt(fx, 'full_moon', x, y - h * 1.32, h * 2.95, life, (im, u, k) => {
    const t = u * life, up = easeOut(clamp01(t / 560)), out = clamp01((t - s.fallAt) / 380);
    im.setPosition(x, y - h * (0.75 + 0.57 * up)).setScale(k * (0.55 + 0.45 * up)).setAlpha((fx.soft ? 0.7 : c.arena ? 0.97 : 0.84) * up * (1 - easeIn(out)));
  }, { depth: back + 0.02 });
  sprite(fx, 'fx-glow', x, y - h * 1.32, MOON, life, (im, u) => im.setScale((h * 2.6) / 64).setAlpha(0.4 * envelope(u, 0.35, 0.3)), { depth: back });
  // hai dải lụa cuốn quanh thân suốt lúc bay
  for (let i = 0; i < 2; i++) {
    silk(fx, (t) => {
      const a = i * Math.PI + t * 8.5, q = feetOf(c);
      return { x: q.x + Math.cos(a) * h * (0.42 + 0.22 * t), y: q.y - h * (0.05 + 1.05 * t) + Math.sin(a) * h * 0.13 };
    }, h * 0.17, 1050, { delay: s.riseStart + i * 150, tail: 0.75, depth: y + 6 });
  }
  blooms(fx, x, y - h * 0.2, 12, h * 1.5, h, { delay: s.riseStart });
  // linh dược rơi khắp vùng, mỗi giọt nở một vành nhỏ
  const n = qty(fx, 15);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = onFloor(c.arena, rim(x, y, r * Math.sqrt((i + 0.6) / n) * 0.92, a)), delay = s.healAt - 210 + rand(0, 190), top = y - h * 2;
    sprite(fx, texDrop(fx.scene), x, top, WHITE, 270, (im, u) => im.setPosition(x + (q.x - x) * (0.55 + 0.45 * u), top + (q.y - top) * u * u).setScale((h * 0.17) / 112).setAlpha(clamp01(u * 6)), { additive: false, delay, depth: q.y + 6 });
    at(fx, delay + 262, () => {
      groundWave(fx, q.x, q.y, h * 0.34, JADE, 380);
      motes(fx, q.x, q.y, 2, h * 0.2, h * 0.7, [JADE, MOON], { life: 760, size: h / 100 });
    });
  }
  at(fx, s.waveAt - 10, () => {
    flash(fx, 0xffe9f6, 110);
    flat(fx, texPhases(fx.scene), x, y, 900, 0, fx.depthGround + 1.6, (disc, face, u) => {
      const e = easeOut(clamp01(u / 0.6)), k = ((r * 2) / 704) * (0.12 + 0.88 * e);
      face.setRotation(u * 0.9);
      disc.setScale(k, k * 0.44).setAlpha(clamp01(u * 12) * clamp01((1 - u) * 2.4));
    });
    groundWave(fx, x, y, r * 1.08, ROSE, 620);
    groundWave(fx, x, y, r * 0.8, MOON, 520, { delay: 90 });
    pillar(fx, x, y, h * 0.75, h * 2.7, ROSE, 520, { core: MOON, alpha: 0.7, depth: y - 1 });
    for (let i = 0; i < 6; i++) {
      const q = rim(x, y, r * 0.72, (i / 6) * TAU + 0.3);
      lotus(fx, q.x, q.y, h * 0.36, 760, 90 + i * 26);
    }
    blooms(fx, x, y - h * 0.5, 14, r * 0.9, h);
  });
  blooms(fx, x, y - h * 1.8, 12, h * 1.6, h, { fall: h * 1.7, delay: s.fallAt - 120, life: 1100 });
}

// ------------------------------------------------------------------ nhịp riêng, trúng đòn

function cue(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c);
  if (c.cue === 'mend') {
    // Chút ánh trăng bay về đồng đội; `n` = 1: gọi người đã gục đứng dậy.
    const a = { x: c.x, y: c.y - h * 0.5 }, b = { x: c.toX, y: c.toY - h * 0.45 }, back = c.n === 1, ms = back ? 420 : 340;
    sprite(fx, texDrop(fx.scene), a.x, a.y, WHITE, ms, (im, u) => {
      const e = u * u * (3 - 2 * u);
      im.setPosition(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e - Math.sin(u * Math.PI) * h * 0.6).setScale((h * (back ? 0.26 : 0.15)) / 112).setAlpha(clamp01(u * 6));
    }, { additive: false });
    at(fx, ms - 10, () => {
      motes(fx, b.x, c.toY, back ? 14 : 5, h * 0.35, h * 0.9, [JADE, MOON], { life: 800, size: h / 95 });
      if (!back) return;
      lotus(fx, b.x, c.toY, h * 0.85, 1100);
      pillar(fx, b.x, c.toY, h * 0.6, h * 2.2, MOON, 640, { alpha: 0.85 });
      blooms(fx, b.x, b.y, 10, h, h);
      fx.number(b.x, c.toY - h * 1.35, 'Đứng dậy!', 'shield', '#ffd9ef');
    });
  } else if (c.cue === 'veilWard') {
    // Khăn sa phủ xuống người được che.
    sprite(fx, texVeil(fx.scene), c.x, c.y, WHITE, 820, (im, u) => {
      const down = easeOut(clamp01(u / 0.3)), k = (h * 1.3) / 384;
      const p = c.follow?.() ?? c;
      im.setOrigin(0.5, 0.94).setPosition(p.x, p.y - h * 0.85 * (1 - down)).setDepth(p.y + 6).setScale(k * (0.62 + 0.38 * down) * (1 + 0.025 * Math.sin(u * 20)), k * (0.8 + 0.2 * down)).setAlpha(0.92 * down * clamp01((1 - u) * 2.3));
    }, { additive: false, depth: c.y + 6 });
    groundWave(fx, c.x, c.y, h * 0.55, ROSE, 420, { delay: 190 });
  }
}

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e, slot = hitSlot(kind, slots.get(fx));
  if (kind === 'hangngaDust' || slot === 2) {
    if (fx.load < 320) motes(fx, x, y + h * 0.1, 3, h * 0.25, h * 0.45, [JADE, GOLD], { life: 480, size: h / 110 });
    return true;
  }
  if (kind === 'hangngaSkill1' || slot === 1) {
    sparks(fx, x, y, 6, h * 2.6, [MOON, ROSE, WHITE], { angle: -Math.PI / 2, spread: 1.2, size: h / 160, life: 420 });
    return true;
  }
  if (kind === 'hangngaSkill3' || slot === 3) {
    lotus(fx, x, e.groundY, h * 0.4, 620);
    blooms(fx, x, y, 2, h * 0.6, h);
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên dải lụa vẽ ở đây.
  if (!e.arena && firstHit(slots, fx)) lash(fx, e.from ? { x: e.from.x + f * h * 0.26, y: e.from.y - h * 0.58 } : { x: x - f * h * 1.5, y: y - h * 0.1 }, { x, y }, h, 110);
  sprite(fx, texLotus(fx.scene), x, y, WHITE, 230, (im, u) => im.setScale(((h * 0.55) / 512) * (0.5 + 0.7 * easeOut(u))).setRotation(f * u * 0.8).setAlpha((1 - u) ** 1.2), { additive: false });
  sparks(fx, x, y, e.crit ? 7 : 4, h * 2.6, [ROSE, WHITE, MOON], { angle: f > 0 ? 0 : Math.PI, spread: 0.9, size: h / 170, life: 320 });
  blooms(fx, x, y, 2, h * 0.5, h, { life: 620 });
  return true;
}

/** Cụm mây dưới chân ra lần cuối lúc nào. */
const clouds = new WeakMap<HeroBody, number>();

/** Đang lướt đi: từng cụm mây hồng nhạt đỡ gót hài rồi tan lại phía sau. */
function rideCloud(fx: FightFx, f: FrameFx): void {
  const air = (f.groundY - f.body.y) / f.h, last = clouds.get(f.body) ?? 0;
  if (air < 0.03 || air > 0.18 || (f.t >= last && f.t - last < 95)) return;
  clouds.set(f.body, f.t);
  const side = f.body.scaleX < 0 ? -1 : 1;
  // Hai cụm một lượt, cụm trước đón sẵn chỗ sắp lướt tới nên mây không bị bỏ lại sau lưng.
  for (const [ahead, k] of [[0.2, 0.34], [0.02, 0.44]] as const) {
    smoke(fx, f.body.x + side * f.h * ahead, f.groundY - f.h * 0.03, 1, f.h * k, Math.random() < 0.4 ? BLUSH : WHITE, { spread: f.h * 0.1, rise: f.h * 0.04, life: 480, drift: -side * f.h * 0.1, alpha: 0.72, depth: f.body.depth + (Math.random() < 0.5 ? 0.2 : -0.2) });
  }
}

/** Thỉnh thoảng một bông quế rơi quanh mình. */
function frame(fx: FightFx, f: FrameFx): void {
  if (fx.reduced || fx.load > 200 || !live(f.body)) return;
  rideCloud(fx, f);
  if (Math.random() > f.dt / 900) return;
  blooms(fx, f.body.x, f.body.y - f.h * 1.05, 1, f.h * 0.5, f.h * 0.85, { fall: f.h * 0.95, life: 1300, depth: f.body.depth + (Math.random() < 0.5 ? 0.3 : -0.3) });
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    slots.set(fx, slot);
    if (slot === 1) moonbeam(fx, c);
    else if (slot === 2) pounding(fx, c);
    else if (slot === 3) elixir(fx, c);
    else basic(fx, c);
    return true;
  },
  hit,
  frame,
  cue,
};
