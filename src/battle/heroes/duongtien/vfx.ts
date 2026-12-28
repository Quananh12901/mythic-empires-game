/**
 * Hiệu ứng của Dương Tiễn: đen và trắng. Bộ chiêu của Pháp Tướng ở `formVfx.ts`. Một vạch sáng mảnh hiện ra, đứng yên, rồi nứt thành khe đen mép trắng kèm sét đen.
 * Khai Thiên Nhãn: con mắt dựng mở trên trời, tia nhìn quét ngang sân, mắt khép lại thành một vạch, vạch ấy chém qua cả sân.
 */
import Phaser from 'phaser';
import { DUONGTIEN_TUNING as T } from '../../../config/duongtien';
import frames from '../../../config/duongtienFrames.json';
import { CINE_SPIRIT_DEPTH } from '../../../scenes/arena/shared';
import { ARENA } from '../../arena/types';
import type { FightFx } from '../../FightFx';
import { skillArtKey } from '../../HeroSheetRig';
import { feetOf, firstHit, hitSlot, live, onFloor, slotOf, TAU, WHITE, type Spot } from '../../vfx/cast';
import { at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, flatly, groundWave, impact, implode, motes, pillar, qty, rand, slash, smoke, sparks, speedLines, sprite } from '../../vfx/kit';
import { texRays, texWave } from '../../vfx/textures';
import type { CastFx, CueFx, FrameFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { EYE, texEyeBall, texEyeRing, texEyeShade, texIris, texLids, texLine, texPlate, texPupil, texRift, texThrust } from './art';
import * as form from './formVfx';
import { black, brow, casting, drawn, DUST, ease, EYE_GLOW, feathers, gash, INK, RIM, rubble, sized, sizeOf, streak } from './strokes';

const E = T.thiennhan;
/** Tròng mắt trời liếc tối đa chừng này (px của tấm mắt). */
const GAZE = 34;

/** Chiêu đang ra (4 tới 6: ba chiêu của Pháp Tướng): Phó tướng chỉ báo "trúng chiêu", không báo chiêu nào. */
const slots = new WeakMap<FightFx, number>();
/** Tuyệt kỹ đã tới nhát chém. Trước đó mọi đòn trúng là của tia nhìn. */
const cutting = new WeakSet<FightFx>();

// ------------------------------------------------------------------ Tam Tiêm Đao (đòn thường)

function thrust(fx: FightFx, x: number, y: number, f: number, h: number): void {
  const k = (h * 1.7) / 640;
  sprite(fx, texThrust(fx.scene), x, y, WHITE, 210, (im, u) => {
    const go = easeOut(clamp01(u / 0.32));
    im.setOrigin(0.1, 0.5).setPosition(x + f * h * 0.3 * go, y).setScale(f * k * (0.4 + 0.62 * go), k * (1.12 - 0.75 * easeIn(u))).setAlpha(clamp01((1 - u) * 2.6));
  }, { additive: false });
}

function basic(fx: FightFx, c: CastFx): void {
  const { h, facing: f } = c;
  at(fx, T.basic.hitAt - 42, () => {
    const p = feetOf(c);
    thrust(fx, p.x + f * h * 0.32, p.y - h * 0.63, f, h);
  });
}

// ------------------------------------------------------------------ Hóa Ưng

function hawk(fx: FightFx, c: CastFx): void {
  const { facing: f } = c, h = sizeOf(c), s = T.hoaung, life = s.hitAt - s.formAt + 30, k = (h * 2) / 430;
  const wing = (): Spot => { const p = feetOf(c); return { x: p.x, y: p.y - c.h * 0.5 }; };
  let top: Spot | null = null;
  implode(fx, c.x, c.y - c.h * 0.5, h * 0.8, s.riseAt, [RIM, WHITE], 12);
  at(fx, s.riseAt, () => {
    const p = feetOf(c);
    groundWave(fx, p.x, p.y, h * 0.8, RIM, 380);
    smoke(fx, p.x, p.y, 4, h * 0.55, DUST, { spread: h * 0.4, rise: h * 0.2, alpha: 0.5, life: 520, depth: p.y + 1 });
  });
  at(fx, s.formAt, () => {
    let prev = wing(), angle = -0.6, shade = 0;
    feathers(fx, prev.x, prev.y, 9, h);
    drawn(fx, 'ung', prev.x, prev.y, life, (im, u) => {
      const t = u * life, q = wing(), dx = (q.x - prev.x) * f, dy = q.y - prev.y, dive = clamp01((t - life * 0.5) / 60);
      if (Math.hypot(dx, dy) > 0.6) angle += (Math.max(-0.7, Math.min(0.55, Math.atan2(dy, Math.max(0.01, dx)))) - angle) * 0.4;
      prev = q;
      if (dive < 0.2) top = q;
      // vỗ cánh lúc vọt lên, giương vuốt lúc bổ nhào
      const pose = dive > 0.3 ? 2 : Math.sin(t * 0.042) < 0 ? 1 : 0, r = f * angle;
      im.setFrame(pose).setPosition(q.x, q.y).setRotation(r).setScale(f * k, k).setAlpha(clamp01(t / 40) * clamp01((life - t) / 30));
      if (t < shade || fx.reduced) return;
      shade = t + 34;
      drawn(fx, 'ung', q.x, q.y, 150, (g, v) => g.setRotation(r).setScale(f * k, k * (1 - 0.2 * v)).setAlpha(0.22 * (1 - v)), { glow: true, frame: pose, depth: fx.depthTop - 6 });
    }, { depth: fx.depthTop - 4 });
  });
  // tiếng thét trên đỉnh: một chớp sáng ở mắt chim
  at(fx, s.formAt + life * 0.42, () => {
    const q = wing();
    sprite(fx, texRays(fx.scene), q.x + f * h * 0.6, q.y, WHITE, 170, (im, u) => im.setRotation(u).setScale((h / 512) * (0.5 + 0.9 * easeOut(u))).setAlpha(1 - u));
    speedLines(fx, f, RIM, 240, 9, 40);
  });
  at(fx, s.hitAt - 6, () => {
    const p = feetOf(c), q = onFloor(c.arena, { x: p.x + f * c.h * 0.4, y: p.y });
    if (top) streak(fx, top, { x: q.x, y: q.y - h * 0.1 }, h * 0.36, 260, { draw: 24 });
    impact(fx, q.x, q.y - h * 0.1, h * 1.1, RIM);
    crack(fx, q.x, q.y, h * 0.95, RIM, 1300);
    groundWave(fx, q.x, q.y, s.radius * 1.15, RIM, 460);
    // hai cánh bung ra hai bên chỗ đáp rồi tan
    for (const side of [1, -1]) [0.95, 0.68, 0.42].forEach((a, i) => streak(fx, { x: q.x + side * h * 0.1, y: q.y - h * 0.12 }, { x: q.x + side * Math.cos(a) * h * (1.7 - i * 0.12), y: q.y - Math.sin(a) * h * (1.7 - i * 0.12) }, h * 0.26, 300, { draw: 70, delay: i * 18 }));
    for (const side of [1, -1]) black(fx, q, { x: q.x + side * h * rand(0.9, 1.3), y: q.y - h * rand(0.1, 0.5) }, h * 0.03);
    feathers(fx, q.x, q.y - h * 0.4, 9, h, { gravity: h * 1.1 });
    rubble(fx, q.x, q.y, 6, 0, h);
    smoke(fx, q.x, q.y, 5, h * 0.6, DUST, { spread: h * 0.7, rise: h * 0.22, alpha: 0.5, life: 620, depth: q.y + 1 });
  });
}

// ------------------------------------------------------------------ Phách Sơn

function cleave(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c), s = T.phachson, k = (h * 2.7) / frames.art.bua.fh, from = 50, life = s.hitAt + 170 - from;
  const end = onFloor(c.arena, { x: x + f * s.reach, y: y + Math.max(-70, Math.min(70, c.toY - y)) }, 6), root = { x: x + f * Math.min(h * 0.3, Math.abs(end.x - x) * 0.5), y };
  const along = (t: number): Spot => ({ x: root.x + (end.x - root.x) * t, y: root.y + (end.y - root.y) * t });
  /** Hai tay: giơ quá đầu, rồi hạ theo nhát bổ (`low` 0 tới 1). */
  const hands = (low: number): Spot => { const p = feetOf(c); return { x: p.x + f * c.h * 0.08 * low, y: p.y - c.h * (1.14 - 0.64 * low) }; };
  dim(fx, INK, 0.4, s.quakeAt + 260);
  implode(fx, x, y - c.h * 0.8 - h * 1.1, h, 240, [RIM, WHITE], 14);
  // búa tụ lại trên đầu, ngả ra sau rồi bổ xuống
  for (const glow of [true, false]) {
    const wide = glow ? 1.05 : 1;
    drawn(fx, 'bua', x, y, life, (im, u) => {
      const t = from + u * life, form = easeOut(clamp01((t - from) / 190)), fall = clamp01((t - 300) / (s.hitAt - 300)) ** 2.6, p = hands(fall);
      const turn = -0.42 * easeOut(clamp01((t - 110) / 190)) + 2.1 * fall;
      // Đang giơ thì cán nằm sau mặt, bổ xuống mới đè lên mọi người.
      im.setDepth(fall < 0.04 && live(c.body) ? c.body.depth - 0.2 : fx.depthTop - 2);
      im.setPosition(p.x, p.y).setRotation(f * turn).setScale(f * k * wide * (0.45 + 0.55 * form), k * wide * form).setAlpha((glow ? 0.45 : 1) * form * (1 - clamp01((t - s.hitAt - 40) / 130)));
    }, { glow, delay: from });
  }
  at(fx, s.hitAt - 105, () => { const p = hands(0.4); slash(fx, p.x, p.y, f, h * 4.5, RIM, { angle: -0.5, sweep: 1.5, life: 270 }); });
  at(fx, s.hitAt - 4, () => {
    const p = along(Math.min(0.42, (h * 1.2) / Math.max(1, Math.abs(end.x - root.x))));
    impact(fx, p.x, p.y - h * 0.12, h * 2.1, RIM);
    rubble(fx, p.x, p.y, 9, f, h);
    smoke(fx, p.x, p.y, 6, h * 0.7, DUST, { spread: h * 0.7, rise: h * 0.25, drift: f * h * 0.5, alpha: 0.55, life: 760, depth: p.y + 1 });
  });
  gash(fx, root, end, h * 0.62, s.quakeAt - s.hitAt, 1750, { delay: s.hitAt });
  for (let i = 1; i <= 5; i++) {
    const p = along(i / 5.4);
    sparks(fx, p.x, p.y, 3, h * 2.2, [WHITE, RIM], { angle: -Math.PI / 2 + f * 0.4, spread: 0.6, gravity: h * 5, life: 340, size: h / 150, delay: s.hitAt + ((s.quakeAt - s.hitAt) * i) / 6 });
  }
  // cả đường nứt bùng lên thành một hàng cột sáng, gần trước xa sau. Người càng to cột càng thưa, để cột nào ra cột đó.
  at(fx, s.quakeAt - 4, () => {
    const span = Math.abs(end.x - root.x), n = Math.max(4, Math.min(qty(fx, 8), Math.round(span / (h * 0.24)))), wide = Math.min(h * 0.3, (span / n) * 0.62);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = along(t), delay = i * 15, up = h * (2 - 0.8 * t) * rand(0.8, 1.15);
      pillar(fx, p.x, p.y, wide, up, RIM, 430, { delay, depth: p.y + 3 });
      if (i % 2 === 0) black(fx, p, { x: p.x + f * h * rand(-0.1, 0.5), y: p.y - up * 1.1 }, h * 0.034, { delay, depth: p.y + 4 });
      at(fx, delay, () => rubble(fx, p.x, p.y, 3, f, h));
    }
    const m = along(0.5);
    smoke(fx, m.x, m.y, 7, h * 0.7, DUST, { spread: span * 0.45, rise: h * 0.4, alpha: 0.42, life: 900, depth: m.y + 1 });
  });
}

// ------------------------------------------------------------------ Khai Thiên Nhãn

/** Sân mất màu lúc con ngươi giãn ra, âm bản một thoáng khi nhát chém nổ, rồi màu trở lại. Chỉ có trên WebGL. */
function drain(fx: FightFx): void {
  const cam = fx.scene.cameras.main, from = E.blackAt, back = 320, life = E.burstAt + back - from;
  if (fx.soft || fx.reduced || fx.scene.game.renderer.type !== Phaser.WEBGL) return;
  let tone: Phaser.FX.ColorMatrix | null = null;
  fx.add([], life, (u) => {
    tone ??= cam.postFX.addColorMatrix();
    const t = from + u * life, k = t < E.burstAt ? clamp01((t - from) / 120) : 1 - easeOut(clamp01((t - E.burstAt - 60) / (back - 60)));
    tone.reset();
    if (t >= E.burstAt && t < E.burstAt + 50) tone.negative();
    else tone.saturate(-k).contrast(0.4 * k, true).brightness(1 - 0.1 * k, true);
  }, from, () => {
    // Kiểu của Phaser không coi ColorMatrix là Controller, nhưng `remove` tìm theo chính đối tượng nên gỡ được.
    if (tone) cam.postFX?.remove(tone as unknown as Phaser.FX.Controller);
  });
}

function heavenEye(fx: FightFx, c: CastFx): void {
  const { scene } = fx, { facing: f, h } = c, big = !fx.soft, wide = sizeOf(c), cam = scene.cameras.main;
  const depth = big ? CINE_SPIRIT_DEPTH : fx.depthTop - 20;
  // Mắt treo theo khung nhìn. Phó tướng chỉ mở một con mắt nhỏ trên đầu mình.
  const sky = (): Spot & { k: number } => {
    if (!big) { const p = feetOf(c); return { x: p.x, y: p.y - h - wide * 1.1, k: (wide * 1.7) / EYE.h }; }
    const v = cam.worldView;
    return { x: v.centerX, y: v.y + v.height * 0.4, k: Math.min(v.height * 0.98, v.width * 1.3) / EYE.h };
  };
  /** Đường chém: vắt ngang cả khung nhìn, qua ngang thân tướng. Phó tướng chém ngang vùng quanh mình. */
  const line = () => {
    const v = cam.worldView;
    return big ? { x: v.centerX, y: c.y - h * 0.5, len: v.width * 1.4, thick: Math.max(h * 0.2, v.height * 0.03) } : { x: c.x, y: c.y - h * 0.5, len: reach * 2.2, thick: wide * 0.16 };
  };
  const tilt = -f * 0.06, reach = c.aimed ? 400 : E.radius;
  const [x0, x1] = c.arena && !c.aimed ? (f > 0 ? [0, ARENA.width] : [ARENA.width, 0]) : [c.x - f * reach, c.x + f * reach];
  const floor = c.y + h * 0.04, beamX = (t: number) => x0 + (x1 - x0) * clamp01((t - E.sweepAt) / E.sweepMs);
  /** Con ngươi liếc theo tia nhìn, -1 tới 1. */
  const glance = (t: number, x: number) => Math.max(-1, Math.min(1, ((beamX(t) - x) * 2) / Math.abs(x1 - x0))) * clamp01((t - E.stillAt) / 110) * (1 - clamp01((t - E.blackAt) / 90));

  cutting.delete(fx);
  at(fx, E.burstAt - 20, () => cutting.add(fx));
  if (!big) dim(fx, INK, 0.7, E.burstAt + 200);

  // vạch sáng nứt ra giữa trán rồi vọt lên trời
  const mark = brow(c, f, h);
  implode(fx, mark.x, mark.y, wide * 0.7, E.slitAt, [WHITE, RIM], 14);
  sprite(fx, texLine(scene), mark.x, mark.y, WHITE, E.cutAt - E.slitAt, (im, u) => {
    const p = brow(c, f, h);
    im.setPosition(p.x, p.y).setRotation(Math.PI / 2).setScale((h * 0.4 * easeOut(clamp01(u * 9))) / 1024, (h * 0.17) / 64).setAlpha(clamp01((1 - u) * 8));
  }, { additive: false, delay: E.slitAt, depth: fx.depthTop + 2 });
  at(fx, E.slitAt + 60, () => streak(fx, brow(c, f, h), sky(), wide * 0.2, 340, { draw: 100, depth: fx.depthTop + 1 }));

  // mắt mở
  const box = scene.add.container(0, 0).setDepth(depth), part = (key: string) => scene.add.image(0, 0, key), life = E.closeAt + 80 - E.openAt;
  const ball = part(texEyeBall(scene)), iris = part(texIris(scene)), ring = part(texEyeRing(scene)).setBlendMode(fx.glow), pupil = part(texPupil(scene));
  box.add([ball, iris, ring, pupil, part(texEyeShade(scene)), part(texLids(scene))]);
  fx.add([box], life, (u) => {
    const t = E.openAt + u * life, s = sky(), o = clamp01((t - E.openAt) / 230) - 1, look = glance(t, s.x);
    const open = Math.max(0.015, (1 + 2.4 * o ** 3 + 1.4 * o ** 2) * (1 - easeIn(clamp01((t - E.closeAt) / 80)))), full = ease(clamp01((t - E.blackAt) / (E.closeAt - E.blackAt - 30)));
    // ngươi co lại thành một khe khi nhìn, giãn ra nuốt cả mắt trước khi khép
    const slit = 0.3 - 0.17 * easeOut(clamp01((t - E.stillAt) / 100));
    box.setPosition(s.x, s.y).setScale(s.k * open, s.k * (1.05 - 0.05 * open));
    iris.setPosition(look * GAZE, 0);
    ring.setPosition(look * GAZE, 0).setRotation(f * t * 0.0012).setAlpha(0.85 * (1 - full));
    pupil.setPosition(look * GAZE * 1.25, 0).setScale(slit + (1 - slit) * full, 0.36 + 0.64 * full);
  }, E.openAt);
  for (const [key, size, tall, a] of [['fx-glow', 1.35, 128, 0.7], [texRays(scene), 1.7, 512, 0.26]] as const) {
    sprite(fx, key, 0, 0, RIM, life, (im, u) => {
      const s = sky(), k = (s.k * EYE.h * size) / tall;
      im.setPosition(s.x, s.y).setRotation(u * 0.5).setScale(k * (0.6 + 0.4 * easeOut(clamp01(u * 5))), k).setAlpha(a * envelope(u, 0.14, 0.12));
    }, { delay: E.openAt, depth: depth - 0.2 });
  }
  at(fx, E.openAt + 30, () => {
    const s = sky(), tall = EYE.h * s.k;
    sprite(fx, texWave(scene), s.x, s.y, WHITE, 460, (im, u) => im.setScale((tall / 512) * (0.4 + 1.9 * easeOut(u))).setAlpha(0.85 * (1 - u)), { depth: depth - 0.1 });
    for (const side of [-1, 1]) for (let i = big ? 2 : 1; i > 0; i--) {
      const p = { x: s.x + side * EYE.rx * 1.2 * s.k, y: s.y + rand(-0.26, 0.26) * tall };
      black(fx, p, { x: p.x + side * rand(0.4, 0.95) * tall, y: p.y + rand(-0.3, 0.3) * tall }, tall * 0.008, { delay: rand(0, 90), life: 300, forks: 3, depth: depth + 0.2 });
    }
    // mây mực cuộn quanh mắt, chỉ ở phần trời
    if (c.arena) for (const side of [-1, 1]) smoke(fx, s.x + side * tall * 0.34, s.y - tall * 0.2, 5, tall * 0.4, INK, { spread: tall * 0.3, rise: tall * 0.08, drift: side * tall * 0.12, alpha: 0.6, life: 1050, depth: depth - 0.3 });
  });

  // tia nhìn quét ngang sân, đất nứt theo sau
  const halo = scene.add.graphics().setDepth(fx.depthTop + 1).setBlendMode(fx.glow), beam = scene.add.graphics().setDepth(fx.depthTop + 2);
  fx.add([halo, beam], E.sweepMs + 110, (u) => {
    const t = E.sweepAt + u * (E.sweepMs + 110), s = sky(), gx = beamX(t), px = s.x + glance(t, s.x) * GAZE * 1.25 * s.k, w = wide * 0.36 * clamp01((t - E.sweepAt) / 40) * (1 - clamp01((t - E.sweepAt - E.sweepMs) / 110));
    halo.clear();
    beam.clear();
    if (w < 0.5) return;
    const cone = (g: Phaser.GameObjects.Graphics, color: number, a: number, n: number) => g.fillStyle(color, a).fillPoints([new Phaser.Math.Vector2(px - n * 0.08, s.y), new Phaser.Math.Vector2(px + n * 0.08, s.y), new Phaser.Math.Vector2(gx + n / 2, floor), new Phaser.Math.Vector2(gx - n / 2, floor)], true);
    cone(halo, RIM, 0.3, w * 3);
    cone(halo, RIM, 0.45, w * 1.8);
    halo.fillStyle(RIM, 0.6).fillEllipse(gx, floor, w * 5, w * 1.7);
    cone(beam, WHITE, 1, w);
    beam.fillStyle(WHITE, 1).fillEllipse(gx, floor, w * 2.6, w * 0.9);
    cone(beam, INK, 1, w * 0.34);
  }, E.sweepAt);
  gash(fx, { x: x0, y: floor }, { x: x1, y: floor }, wide * 0.6, E.sweepMs, E.burstAt - E.sweepAt + 520, { delay: E.sweepAt, depth: big ? depth + 1 : undefined, even: true });
  for (let i = 0, n = Math.max(4, qty(fx, big ? 11 : 6)); i < n; i++) {
    const p = (i + 0.5) / n, x = x0 + (x1 - x0) * p, delay = E.sweepAt + p * E.sweepMs + 30;
    if (Math.abs(x - c.x) < wide * 0.5) continue; // chừa chỗ tướng đứng
    pillar(fx, x, floor, wide * 0.24, wide * rand(0.8, 1.5), RIM, 360, { delay, depth: fx.depthTop });
    sparks(fx, x, floor, 3, wide * 2.4, [WHITE, RIM], { angle: -Math.PI / 2, spread: 0.7, gravity: wide * 5, life: 380, size: wide / 150, delay });
  }
  drain(fx);

  // mắt khép thành một vạch, vạch quay ngang rồi đứng im
  const shut = E.closeAt + 40, stay = E.burstAt + 40 - shut;
  [1, 0.4, 0.18].forEach((a, i) => sprite(fx, texLine(scene), 0, 0, WHITE, stay, (im, u) => {
    const t = shut + u * stay - i * 17, s = sky(), z = line(), q = ease(clamp01((t - E.cutAt) / 90)), tall = EYE.h * s.k * 1.08;
    im.setPosition(s.x + (z.x - s.x) * q, s.y + (z.y - s.y) * q).setRotation(Math.PI / 2 + f * (tilt * f - Math.PI / 2) * q);
    im.setScale((tall + (z.len - tall) * q) / 1024, z.thick / 64).setAlpha(i && (q <= 0 || q >= 1) ? 0 : a * clamp01(u * 12));
  }, { additive: false, delay: shut, depth: fx.depthTop + 6 - i * 0.1 }));

  // vạch nứt toạc
  at(fx, E.burstAt - 6, () => {
    const z = line(), tall = wide * (big ? 2.1 : 1.3), on = (t: number): Spot => ({ x: z.x + (t - 0.5) * z.len * Math.cos(tilt), y: z.y + (t - 0.5) * z.len * Math.sin(tilt) });
    sprite(fx, texRift(scene), z.x, z.y, WHITE, 480, (im, u) => {
      const gap = u < 0.1 ? easeOut(u / 0.1) : 1 - easeIn((u - 0.1) / 0.9);
      im.setRotation(tilt).setScale(z.len / 1024, (tall / 256) * (0.04 + 0.96 * gap)).setAlpha(clamp01((1 - u) * 4));
      // Tướng đứng trước khe nứt, mọi kẻ khác ở sau nó.
    }, { additive: false, depth: big ? depth + 5 : fx.depthTop - 1 });
    flash(fx, 0xe9e2ff, 130, 60);
    for (let i = 0, n = big ? Math.max(3, qty(fx, 7)) : 2; i < n; i++) {
      const p = on(0.12 + (0.76 * (i + rand(0.2, 0.8))) / n), up = i % 2 ? 1 : -1;
      black(fx, p, { x: p.x + rand(-0.6, 0.6) * wide, y: p.y + up * wide * rand(1, 2) }, wide * 0.04, { delay: i * 22, life: 330, forks: 3, depth: fx.depthTop + 8 });
      sparks(fx, p.x, p.y, 4, wide * 4, [WHITE, RIM], { angle: up * (Math.PI / 2), spread: 0.8, gravity: wide * 3, life: 520, size: wide / 100 });
    }
    motes(fx, z.x, c.y, big ? 18 : 6, z.len * 0.36, wide * 1.9, [WHITE, RIM], { life: 1300, size: wide / 110, delay: 160 });
  });
}

// ------------------------------------------------------------------ nhịp riêng

/** Lông rụng từ hai cánh. */
const moult = (fx: FightFx, p: Spot, tall: number, n: number, h: number): void => {
  for (const side of [-1, 1]) feathers(fx, p.x + side * tall * 0.34, p.y - tall * 0.72, n, h, { gravity: h * 0.9, life: 1300 });
};

/** Bóng sáng của chính tướng nở ra sau lưng rồi tan. */
function shades(fx: FightFx, body: HeroBody | undefined, sizes: readonly (readonly [number, number])[], alpha: number, life: number): void {
  if (live(body)) for (const [size, delay] of sizes) {
    const im = fx.scene.add.image(body.x, body.y, body.texture.key, body.frame.name).setBlendMode(fx.glow);
    fx.add([im], life, (u) => {
      if (!live(body)) return void im.setAlpha(0);
      const k = 1 + (size - 1) * easeOut(u);
      im.setTexture(body.texture.key, body.frame.name).setTintFill(RIM).setOrigin(body.originX, body.originY).setPosition(body.x, body.y).setScale(body.scaleX * k, body.scaleY * k).setDepth(body.depth - 0.4).setAlpha(alpha * (1 - u));
    }, delay);
  }
}

/** Hình người và Pháp Tướng là hai bộ tranh khác nhau: thân sáng trắng một thoáng để che lúc đổi. */
function veil(fx: FightFx, body?: HeroBody): void {
  if (!live(body)) return;
  const im = fx.scene.add.image(body.x, body.y, body.texture.key, body.frame.name);
  fx.add([im], 240, (u) => {
    if (!live(body)) return void im.setAlpha(0);
    im.setTexture(body.texture.key, body.frame.name).setTintFill(0xf1edff).setOrigin(body.originX, body.originY).setPosition(body.x, body.y).setScale(body.scaleX, body.scaleY).setRotation(body.rotation).setDepth(body.depth + 0.15).setAlpha(body.alpha * (1 - u) ** 1.4);
  });
}

/** Pháp Thiên Tượng Địa: bóng thần bung ra sau lưng, đất nứt dưới chân, lông đen lông trắng tung lên. */
function grow(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), p = feetOf(c), { body } = c;
  moult(fx, p, c.h, 7, h * 1.2);
  crack(fx, p.x, p.y, h * 1.5, RIM, 1700);
  groundWave(fx, p.x, p.y, h * 2, RIM, 560);
  groundWave(fx, p.x, p.y, h * 2.8, WHITE, 700, { delay: 110, alpha: 0.6 });
  rubble(fx, p.x, p.y, 10, 0, h * 1.3);
  smoke(fx, p.x, p.y, 7, h * 0.9, DUST, { spread: h, rise: h * 0.4, alpha: 0.5, life: 900, depth: p.y + 1 });
  motes(fx, p.x, p.y, 12, h * 0.9, h * 2.4, [WHITE, RIM], { life: 1000, size: h / 90 });
  shades(fx, body, [[1.5, 0], [2.1, 90]], 0.34, 620);
  veil(fx, body);
  for (const side of [-1, 1]) black(fx, { x: p.x + side * h * 0.4, y: p.y }, { x: p.x + side * h * rand(0.6, 1), y: p.y - h * rand(1.6, 2.2) }, h * 0.035, { delay: 60, life: 320, forks: 3 });
}

/** Bát Cửu Huyền Công: tám mảnh giáp bay vào, xoay quanh thân rồi khép lại thành khiên. */
function armour(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), n = 8, life = 1500, k = (h * 0.36) / 176, base = live(c.body) ? Math.abs(c.body.scaleY) : 1;
  groundWave(fx, c.x, c.y, h * 0.9, RIM, 460);
  for (let i = 0; i < n; i++) {
    sprite(fx, texPlate(fx.scene), c.x, c.y, WHITE, life, (im, u) => {
      const t = u * life, p = feetOf(c), big = live(c.body) ? Math.abs(c.body.scaleY) / base : 1, a = (i / n) * TAU + t * 0.0034, z = Math.sin(a);
      const come = easeOut(clamp01((t - i * 40) / 240)), shut = easeIn(clamp01((t - life + 220) / 220)), r = h * big * (0.66 + 1.2 * (1 - come) - 0.5 * shut);
      // tấm giáp quay mặt ra ngoài: ở hai bên hông chỉ còn thấy cạnh
      im.setPosition(p.x + Math.cos(a) * r, p.y - c.h * big * 0.5 + z * r * 0.24).setScale(k * big * (0.28 + 0.72 * Math.abs(z)), k * big * (0.94 + 0.08 * z));
      im.setDepth((live(c.body) ? c.body.depth : p.y) + (z > 0 ? 0.3 : -0.3)).setAlpha(come * (z > 0 ? 1 : 0.75) * (1 - shut));
    }, { additive: false });
  }
  at(fx, life - 40, () => { const p = feetOf(c); impact(fx, p.x, p.y - c.h * 0.5, h * 1.7, RIM); });
}

/** Thần Nhãn Thấu Thị: tia mắt thứ ba, một khe mắt dựng nứt ra trên mình kẻ trúng. */
function ray(fx: FightFx, c: CueFx): void {
  const h = sizeOf(c), a = brow(c, c.facing, c.h), b = { x: c.toX, y: c.toY - h * 0.45 }, r = h * 0.55;
  sprite(fx, texRays(fx.scene), a.x, a.y, WHITE, 220, (im, u) => im.setRotation(u * 0.6).setScale((h / 512) * (0.4 + 0.6 * easeOut(u))).setAlpha(1 - u), { depth: fx.depthTop + 3 });
  // Vươn quá lưng địch một đoạn: tia xuyên qua, không dừng ở giáp.
  const past = { x: b.x + (b.x - a.x) * 0.35, y: b.y + (b.y - a.y) * 0.35 };
  streak(fx, a, past, h * 0.34, 280, { draw: 0, depth: fx.depthTop + 2 });
  black(fx, a, b, h * 0.022, { life: 250, depth: fx.depthTop + 2.5 });
  streak(fx, { x: b.x, y: b.y + r }, { x: b.x, y: b.y - r }, h * 0.34, 340, { draw: 60, delay: 30, depth: fx.depthTop + 3 });
  sparks(fx, b.x, b.y, 5, h * 2.6, [WHITE, RIM], { angle: c.toX >= c.x ? 0 : Math.PI, spread: 0.7, gravity: h * 3, life: 320, size: h / 150, delay: 30 });
}

function cue(fx: FightFx, c: CueFx): void {
  if (c.cue === 'ray') ray(fx, c);
  else if (c.cue === 'mystic') armour(fx, c);
  else if (c.cue === 'chain') form.bind(fx, c);
  else if (c.cue === 'mountain') form.aimMountain(fx, c);
  else if (c.cue === 'enroll') form.enroll(fx, c);
  else if (c.cue === 'ward') form.ward(fx, c);
  else if (c.cue === 'giant' && c.n) grow(fx, c);
  else if (c.cue === 'giant') {
    veil(fx, c.body);
    smoke(fx, c.x, c.y - c.h * 0.35, 5, c.h * 0.5, DUST, { spread: c.h * 0.32, rise: c.h * 0.24, alpha: 0.42, life: 560 });
    moult(fx, c, c.h, 4, c.h * 0.8);
  }
}

// ------------------------------------------------------------------ Hao Thiên Khuyển

/** Chó săn theo hầu. Chỉ là hình: không đánh, không trúng đòn, không chắn ai. Nó to lên cùng chủ, và khuất đi lúc hóa chó trời nuốt mặt trời. */
interface Hound {
  im: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  f: 1 | -1;
  /** Đang chạy về chỗ sau lưng chủ. `gait`: nhịp chân, tính theo quãng đường. */
  run: boolean;
  gait: number;
  /** Chiều cao Dương Tiễn lúc cỡ thường, và chó đang to gấp mấy. */
  h: number;
  big: number;
  away: boolean;
  seen: number;
}
/** Chủ hóa Pháp Tướng thì chó to gấp chừng này. */
const HOUND_GROWTH = 1.7;
const hounds = new WeakMap<HeroBody, Hound>();

/** Đi theo sau lưng chủ: xa quá thì phi nước đại đuổi theo, tới nơi thì đứng, chủ ra chiêu thì thu mình thủ thế. */
function heel(fx: FightFx, { body, groundY, h, t, dt, giant }: FrameFx): void {
  const side = body.scaleX < 0 ? -1 : 1, view = fx.scene.cameras.main.worldView;
  let d = hounds.get(body);
  if (!d?.im.active) {
    const key = skillArtKey('duongtien', 'khuyen'), c = frames.art.khuyen;
    if (!fx.scene.textures.exists(key)) return;
    const made: Hound = { im: fx.scene.add.image(0, 0, key).setOrigin(c.ax / c.fw, c.ay / c.fh).setAlpha(0), shadow: fx.scene.add.image(0, 0, 'fx-shadow').setAlpha(0), x: body.x - side * h * 0.95, y: groundY, f: side, run: false, gait: 0, h: giant ? h / T.phaptuong.size : h, big: giant ? HOUND_GROWTH : 1, away: false, seen: t };
    d = made;
    hounds.set(body, made);
    fx.add([made.im, made.shadow], 3_600_000, (_u, now) => {
      const a = Math.max(0, Math.min(1, made.im.alpha + (live(body) && !made.away && Math.abs(now - made.seen) < 160 ? 0.12 : -0.12)));
      made.im.setAlpha(a);
      made.shadow.setAlpha(a * 0.45);
    });
  }
  d.seen = t;
  // Trong lúc hóa to hay thu nhỏ, `h` đang đổi dần nên không lấy làm cỡ thường.
  if (!giant && d.big < 1.02) d.h = h;
  d.big += ((giant ? HOUND_GROWTH : 1) - d.big) * Math.min(1, dt / 160);
  d.away = !!giant && form.eclipsing(body);
  const size = d.h * d.big, edge = size * 0.35, goal = { x: Math.max(view.x + edge, Math.min(view.right - edge, body.x - side * h * (giant ? 0.7 : 0.95))), y: groundY - d.h * 0.04 };
  const dx = goal.x - d.x, dy = goal.y - d.y, far = Math.hypot(dx, dy);
  if (far > size * 0.7) d.run = true;
  if (d.run) {
    const go = Math.min(far, (Math.max(size * 0.9, Math.min(size * 7, far * 5)) * dt) / 1000);
    d.x += (dx / Math.max(1, far)) * go;
    d.y += (dy / Math.max(1, far)) * go;
    d.gait += Math.min(go / (size * 0.2), dt / 55);
    if (Math.abs(dx) > 2) d.f = dx > 0 ? 1 : -1;
    if (far < size * 0.06) d.run = false;
  } else d.f = side;
  const k = (size * 0.52) / 145;
  d.im.setFrame(d.run ? 4 + (Math.floor(d.gait) % 4) : casting(body) ? 2 : Math.floor(t / 700) % 2).setPosition(d.x, d.y).setScale(d.f * k, k).setDepth(d.y);
  d.shadow.setPosition(d.x, d.y + 1).setScale(k * 1.5, k * 0.9).setDepth(d.y - 1);
}

// ------------------------------------------------------------------ mỗi khung hình: mắt thứ ba sáng dần

interface Brow {
  /** Khe sáng giữa mắt, quầng tím quanh mắt, tia ngang khi đã đủ đòn. */
  im: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  flare: Phaser.GameObjects.Image;
  n: number;
  h: number;
  seen: number;
}
const brows = new WeakMap<HeroBody, Brow>();

function frame(fx: FightFx, f: FrameFx): void {
  // Pháp Tướng không đếm đòn cho mắt thứ ba, nhưng mắt vẫn mở suốt.
  const { body } = f, n = f.giant ? 0.35 : clamp01((f.stacks ?? 0) / T.thauthi.every);
  heel(fx, f);
  form.halo(fx, f);
  let b = brows.get(body);
  if (!b?.im.active) {
    const image = (key: string) => fx.scene.add.image(body.x, body.y, key).setAlpha(0);
    const made: Brow = { im: image(texLine(fx.scene)).setRotation(Math.PI / 2), glow: image('fx-glow').setTint(EYE_GLOW), flare: image(texLine(fx.scene)).setBlendMode(Phaser.BlendModes.ADD), n, h: f.h, seen: f.t };
    b = made;
    brows.set(body, made);
    const all = [made.im, made.glow, made.flare];
    fx.add(all, 3_600_000, (_u, now) => {
      // Tướng đã rời sân hoặc gục thì ánh mắt và vành sáng ẩn theo.
      if (!live(body) || Math.abs(now - made.seen) > 160) {
        for (const im of all) im.setVisible(false);
        return;
      }
      const p = brow({ x: body.x, y: body.y, body }, body.scaleX < 0 ? -1 : 1, made.h), ready = made.n > 0.8, beat = ready ? 0.5 + 0.5 * Math.sin(now * 0.016) : 0, on = made.n * body.alpha;
      made.glow.setPosition(p.x, p.y).setDepth(body.depth + 0.2).setScale((made.h * (0.12 + 0.18 * made.n + 0.05 * beat)) / 128).setAlpha(on * 0.85);
      made.im.setPosition(p.x, p.y).setDepth(body.depth + 0.21).setScale((made.h * (0.06 + 0.08 * made.n + 0.03 * beat)) / 1024, (made.h * 0.04) / 64).setAlpha(on);
      made.flare.setPosition(p.x, p.y).setDepth(body.depth + 0.22).setScale((made.h * (0.2 + 0.2 * beat)) / 1024, (made.h * 0.024) / 64).setAlpha(ready ? on * (0.45 + 0.5 * beat) : 0);
    });
  }
  b.n = n;
  b.h = f.h;
  b.seen = f.t;
}

// ------------------------------------------------------------------ trúng đòn

/** Đòn của Pháp Tướng. `giantBasic`, `giantChop` và `saint1`…`saint3` là tên các sân nhìn từ xa gọi. */
const FORM_HITS: Partial<Record<string, form.FormHit>> = {
  duongtienGiantBasic: 'sweep',
  duongtienSweep: 'sweep',
  duongtienChop: 'chop',
  duongtienShock: 'shock',
  duongtienGiantSkill1: 'bind',
  duongtienYank: 'yank',
  duongtienGiantSkill2: 'crush',
  duongtienGiantSkill3: 'bite',
  duongtienDevour: 'devour',
  giantBasic: 'sweep',
  giantChop: 'chop',
  saint1: 'bind',
  saint2: 'crush',
  saint3: 'bite',
};

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, groundY, facing: f, kind } = e, h = sized(e.h, 120), last = slots.get(fx) ?? 0, ahead = f > 0 ? 0 : Math.PI, busy = fx.load > 340;
  const giant = FORM_HITS[kind === 'strike' && last > 3 ? `saint${last - 3}` : kind];
  if (giant) {
    form.hit(fx, e, giant, !e.arena && kind.startsWith('giant') && firstHit(slots, fx));
    return true;
  }
  const slot = hitSlot(kind, last);
  if (kind === 'duongtienRay') return true;
  if (kind === 'duongtienCut' || (slot === 3 && cutting.has(fx))) {
    const a = -f * 0.06 + rand(-0.3, 0.3), r = Math.max(h, e.targetH);
    streak(fx, { x: x - Math.cos(a) * r, y: y - Math.sin(a) * r }, { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }, h * 0.36, 360, { draw: 30, depth: fx.depthTop + 9 });
    if (!busy) impact(fx, x, y, h * 1.5, RIM);
    if (!busy) black(fx, { x: x - r * 0.2, y: groundY }, { x: x + r * rand(-0.2, 0.4), y: y - r * 0.9 }, h * 0.04, { life: 320, depth: fx.depthTop + 9 });
    return true;
  }
  if (kind === 'duongtienSkill3' || slot === 3) {
    if (busy) return true;
    sprite(fx, 'fx-glow', x, y, RIM, 200, (im, u) => im.setScale((h / 128) * (0.7 + 0.5 * u)).setAlpha(0.8 * (1 - u)));
    sparks(fx, x, y, 3, h * 2.4, [WHITE, RIM], { angle: -Math.PI / 2, spread: 0.9, gravity: h * 4, life: 300, size: h / 160 });
    return true;
  }
  if (kind === 'duongtienQuake') {
    pillar(fx, x, groundY, h * 0.4, h * 1.7, RIM, 380);
    if (!busy) black(fx, { x, y: groundY }, { x: x + rand(-0.3, 0.3) * h, y: y - h }, h * 0.03);
    return true;
  }
  if (kind === 'duongtienSkill1' || slot === 1) {
    if (!busy) impact(fx, x, y, h * 0.7, RIM);
    feathers(fx, x, y, 2, h);
    return true;
  }
  if (kind === 'duongtienSkill2' || slot === 2) {
    streak(fx, { x, y: groundY }, { x: x + f * h * 0.1, y: y - h * 0.9 }, h * 0.3, 280, { draw: 50 });
    sparks(fx, x, groundY, 4, h * 2.8, [WHITE, RIM], { angle: -Math.PI / 2 + f * 0.3, spread: 0.6, gravity: h * 5, life: 360, size: h / 140 });
    return true;
  }
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên mũi đao vẽ ở đây.
  if (!e.arena && firstHit(slots, fx)) thrust(fx, x - f * h * 1.2, y, f, h * 1.25);
  const a = rand(-0.3, 0.3), r = h * (e.crit ? 0.6 : 0.42);
  streak(fx, { x: x - f * Math.cos(a) * r * 0.5, y: y - Math.sin(a) * r * 0.5 }, { x: x + f * Math.cos(a) * r, y: y + Math.sin(a) * r }, h * 0.18, 200, { draw: 30 });
  sparks(fx, x, y, e.crit ? 6 : 3, h * 2.4, [WHITE, RIM], { angle: ahead, spread: 0.6, gravity: h * 3, life: 280, size: h / 170 });
  if (e.crit) black(fx, { x, y: y + h * 0.4 }, { x: x + f * h * 0.3, y: y - h * 0.6 }, h * 0.026, { life: 200 });
  return true;
}

function cast(fx: FightFx, c: CastFx): boolean {
  const giant = /^(?:duongtienGiantSkill|saint)([123])$/.exec(c.action), slot = giant ? 0 : slotOf(c.action);
  slots.set(fx, giant ? Number(giant[1]) + 3 : slot);
  if (giant) [form.net, form.mountain, form.eclipse][Number(giant[1]) - 1](fx, c);
  else if (c.action.startsWith('duongtienGiant')) form.swing(fx, c, c.action.endsWith('Chop'));
  else if (slot === 1) hawk(fx, c);
  else if (slot === 2) cleave(fx, c);
  else if (slot === 3) heavenEye(fx, c);
  else basic(fx, c);
  return true;
}

/** Trên sân cỏ, lớp sáng vẽ đè để màu trắng của anh giữ nguyên là trắng. */
const onGrass = <T, R>(draw: (fx: FightFx, e: T) => R) => (fx: FightFx, e: T): R => flatly(fx, fx.meadow, () => draw(fx, e));

export const vfx: HeroVfx = { cast: onGrass(cast), hit: onGrass(hit), frame: onGrass(frame), cue: onGrass(cue), resizes: true };
