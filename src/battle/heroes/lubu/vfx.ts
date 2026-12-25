/**
 * Lữ Bố: mực đen và máu đỏ. Mỗi nhát là một nét cọ khổng lồ thẳng, gãy góc; không vòng tròn, không vàng kim.
 * Thân hình vẽ bằng lớp mực thường (ink.ts), cộng sáng chỉ là sợi than ở mép.
 */
import type Phaser from 'phaser';
import { LUBU_TUNING } from '../../../config/lubu';
import type { FightFx } from '../../FightFx';
import { ARENA } from '../../arena/types';
import { afterimages, at, clamp01, dim, easeIn, easeOut, pick, qty, rand, smoke, sparks, sprite } from '../../vfx/kit';
import type { CastFx, HeroBody, HeroVfx, HitFx } from '../heroVfx';
import { BLOOD, COAL, EMBER, texBurst, texCoal, texCut, texEdge, texEye, texHoof, texHorse, texMoon, texRift, texShard, texShatter, texSky, texSplat } from './ink';

const T = LUBU_TUNING;
const WHITE = 0xffffff;
/** Tranh vẽ dùng chung, nạp sẵn trong trận. */
const HORSE = 'fxart-horse', HALBERD = 'fxart-halberd';
const live = (b?: HeroBody): b is HeroBody => !!b?.active && b.visible;
/** Sân nhìn từ xa: tướng nhỏ trên màn nên chiêu vẽ lớn hơn một bậc. */
const sizeOf = (c: CastFx) => c.h * (c.arena ? 1 : 1.45);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// ------------------------------------------------------------------ nét mực

/** Một nhát cọ: mũi lao đi trước, dừng một nhịp, rồi đuôi rút về mũi. Không mờ dần nên luôn dứt khoát. */
function cut(fx: FightFx, x0: number, y0: number, x1: number, y1: number, width: number, life = 300, delay = 0, depth = fx.depthTop): void {
  const len = Math.hypot(x1 - x0, y1 - y0), rot = Math.atan2(y1 - y0, x1 - x0), side = x1 < x0 ? -1 : 1;
  const place = (im: Phaser.GameObjects.Image, u: number) => {
    const head = easeOut(clamp01(u / 0.22)), tail = easeIn(clamp01((u - 0.45) / 0.55));
    im.setCrop(768 * tail, 0, Math.max(1, 768 * (head - tail)), 192).setScale(len / 768, side * (width / 192) * (1 - 0.35 * tail));
  };
  sprite(fx, texCut(fx.scene), x0, y0, WHITE, life, place, { delay, depth, additive: false }).setOrigin(0, 0.52).setRotation(rot);
  sprite(fx, texEdge(fx.scene), x0, y0, EMBER, life * 0.8, (im, u) => { place(im, u); im.setAlpha(1 - u); }, { delay, depth: depth + 1 }).setOrigin(0, 0.52).setRotation(rot);
}

/** Nhát chém qua một điểm, `angle` tính khi quay mặt sang phải (dương là chém xuống). */
function cutAt(fx: FightFx, x: number, y: number, facing: number, angle: number, len: number, width: number, life = 300, delay = 0, depth?: number): void {
  const dx = Math.cos(angle) * len * 0.5 * facing, dy = Math.sin(angle) * len * 0.5;
  cut(fx, x - dx, y - dy, x + dx, y + dy, width, life, delay, depth);
}

/** Giọt mực và mảnh than văng theo hướng chém. */
function spatter(fx: FightFx, x: number, y: number, facing: number, h: number, n: number, angle = -0.35, spread = 0.7): void {
  const a = facing > 0 ? angle : Math.PI - angle;
  sparks(fx, x, y, n, h * 4.2, [WHITE], { tex: texShard(fx.scene, n), angle: a, spread, gravity: h * 9, life: 460, size: h / 420, tumble: true, additive: false });
  sparks(fx, x, y, Math.ceil(n * 0.7), h * 4.6, [BLOOD, EMBER], { angle: a, spread, gravity: h * 6, life: 380, size: h / 190, additive: false });
}

/** Chùm gai mực ở chỗ chạm. */
function burst(fx: FightFx, x: number, y: number, size: number, life = 210, depth = fx.depthTop + 2): void {
  const rot = rand(0, 6);
  sprite(fx, texBurst(fx.scene), x, y, WHITE, life, (im, u) => im.setRotation(rot).setScale((size / 480) * (0.5 + 0.6 * easeOut(u))).setAlpha(clamp01((1 - u) * 2.6)), { depth, additive: false });
}

/** Lửa than: vỏ đen ruột đỏ, nhỏ và giật cục. */
function coal(fx: FightFx, x: number, y: number, height: number, life: number, delay = 0, depth = y + 1): void {
  const ph = Math.random() * 9;
  sprite(fx, texCoal(fx.scene, Math.floor(ph)), x, y, WHITE, life, (im, u) => {
    const k = height / 214, flick = 1 + 0.16 * Math.sin(u * life * 0.031 + ph);
    im.setScale(k * (1 - 0.35 * u), k * easeOut(clamp01(u * 6)) * flick * (1 - 0.6 * u * u)).setAlpha(clamp01((1 - u) * 3));
  }, { delay, depth, additive: false }).setOrigin(0.5, 0.955);
}

/** Tàn đỏ lả tả rơi hoặc bốc lên (`rise` âm là rơi). Hoà thường nên thấy được cả trên cỏ. */
function ash(fx: FightFx, x: number, y: number, n: number, w: number, rise: number, life: number, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const sx = x + rand(-1, 1) * w, sy = y + rand(-0.4, 0.4) * Math.abs(rise), ph = Math.random() * 6, k = rand(0.05, 0.13);
    sprite(fx, texShard(fx.scene, i), sx, sy, pick([WHITE, 0xff5030, 0xff8050]), life * rand(0.6, 1.1), (im, u) => {
      im.setPosition(sx + Math.sin(u * 6 + ph) * w * 0.08, sy - rise * u).setRotation(ph + u * 7).setScale(k * Math.abs(Math.cos(u * 9 + ph)) + 0.02, k).setAlpha(clamp01(u * 8) * clamp01((1 - u) * 2.5));
    }, { delay: delay + rand(0, life * 0.35), additive: false });
  }
}

/** Rãnh cháy xé dọc đất từ A tới B trong `run` ms rồi nguội. */
function rift(fx: FightFx, x0: number, y0: number, x1: number, y1: number, width: number, run: number, life: number, delay = 0): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  sprite(fx, texRift(fx.scene), x0, y0, WHITE, life, (im, u) => {
    im.setCrop(0, 0, Math.max(1, 768 * clamp01((u * life) / run)), 128).setScale(len / 768, width / 128).setAlpha(clamp01((1 - u) * 2.4));
  }, { delay, depth: fx.depthGround + 1, additive: false }).setOrigin(0, 0.5).setRotation(Math.atan2(y1 - y0, x1 - x0));
}

// ------------------------------------------------------------------ chiêu

function basic(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing } = c;
  cutAt(fx, x + facing * h * 0.62, y - h * 0.5, facing, Math.random() < 0.5 ? 0.62 : -0.5, h * 1.55, h * 0.3, 270, T.basic.hitAt - 60);
}

/** Xích Thố Đột Kích: chiến mã mực phi cùng tướng, cuối đường lao tiếp rồi tan. */
function xichTho(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f, body } = c, h = sizeOf(c);
  const { dashStart, dashEnd, dashDist, hitAt } = T.xichtho;
  const toX = c.arena ? clamp(x + f * dashDist, 44, ARENA.width - 44) : c.toX;
  const toY = c.arena ? clamp(y + clamp(c.toY - y, -55, 55), ARENA.floorTop, ARENA.floorBottom) : c.toY;
  const run = dashEnd - dashStart, life = run + 330;

  // lấy đà: hai nét cọ ngắn giậm xuống đất phía sau
  cutAt(fx, x - f * h * 0.25, y - h * 0.12, f, 0.12, h * 1.5, h * 0.2, 260, 0, y - 1);

  // bóng mực phi trước nửa nhịp (hai thế chân), trên nó là chiến mã than lửa
  const art = fx.scene.textures.exists(HORSE);
  const ride = (key: (beat: number) => string, w: number, lag: number, feet: number) => {
    const s = (h * 2.5) / w;
    return (im: Phaser.GameObjects.Image, u: number) => {
      const ms = u * life, go = clamp01(ms / run), out = easeIn(clamp01((ms - run) / (life - run))), beat = Math.floor((ms + lag * 60) / 85);
      const dash = ms < run && live(body);
      const bx = dash ? body.x : x + (toX - x) * go, by = dash ? body.y : y + (toY - y) * go;
      im.setTexture(key(beat)).setPosition(bx + f * h * (0.38 - lag + 1.1 * easeOut(clamp01((ms - run) / (life - run)))), by + h * 0.06 - (beat % 2 ? h * 0.08 : 0));
      im.setRotation(f * 0.09 * Math.sin(ms * 0.037 - lag * 2)).setScale(f * s, s).setDepth(by - 0.6 - lag);
      // tan vào vệt mực: đuôi ngắn lại rồi cả thân mờ đi, không để sót đầu ngựa rời
      im.setCrop(im.width * 0.3 * out, 0, im.width * (1 - 0.3 * out), feet).setAlpha(clamp01(ms / 50) * clamp01((1 - out) * 1.6) * (lag ? 0.85 : 1));
    };
  };
  const o = { delay: dashStart - 40, additive: false };
  sprite(fx, texHorse(fx.scene, 0), x, y, WHITE, life, ride((b) => texHorse(fx.scene, b), 768, art ? 0.5 : 0, 512), o).setOrigin(0.5, 0.86);
  if (art) sprite(fx, HORSE, x, y, 0xc8857c, life, ride(() => HORSE, 640, 0, 480), o).setOrigin(0.5, 0.94);

  // vệt mực kéo dài dọc đường lướt, dưới chân ngựa
  cut(fx, x - f * h * 0.5, y - h * 0.34, toX + f * h * 1.35, toY - h * 0.42, h * 0.42, run + 330, dashStart, y - 2);
  at(fx, dashStart + 40, () => live(body) && afterimages(fx, body, x + (toX - x) * 0.7, y + (toY - y) * 0.7, 4, COAL, 330, { solid: true, alpha: 0.75, stagger: 45, depth: y - 1 }));

  const steps = fx.reduced ? 3 : 6;
  for (let i = 0; i < steps; i++) {
    const k = (i + 0.5) / steps, hx = x + (toX - x) * k * 1.08, hy = y + (toY - y) * k + (i % 2 ? h * 0.08 : -h * 0.03), t = dashStart + run * k;
    sprite(fx, texHoof(fx.scene), hx, hy, WHITE, 1000, (im, u) => im.setScale((f * h * 0.2) / 100, (h * 0.1) / 100).setAlpha(clamp01((1 - u) * 2)), { delay: t, depth: fx.depthGround + 1, additive: false });
    coal(fx, hx, hy + 2, h * rand(0.2, 0.32), 480, t + 20);
    at(fx, t, () => spatter(fx, hx, hy, -f, h, 2, -0.7, 0.5));
  }
  at(fx, hitAt, () => ash(fx, toX, toY - h * 0.3, 10, h * 0.8, h * 0.6, 620));
}

/** Bá Vương Trảm: hai nhát chéo rồi trăng khuyết mực xé đất. */
function baVuong(fx: FightFx, c: CastFx): void {
  const { x, y, facing: f } = c, h = sizeOf(c);
  const { slashAt, waveRange } = T.bavuong;
  const cx = x + f * h * 0.72, cy = y - h * 0.52;
  const endX = c.arena ? clamp(x + f * waveRange, 30, ARENA.width - 30) : x + f * waveRange;
  dim(fx, 0x4a0509, 0.62, 720);

  // lấy đà: mực rút vào lưỡi kích
  for (let i = qty(fx, 9); i > 0; i--) {
    const a = rand(0, 6.28), r = h * rand(0.8, 1.3), ox = Math.cos(a) * r, oy = Math.sin(a) * r * 0.7;
    sprite(fx, texCut(fx.scene), cx + ox, cy + oy, WHITE, 190, (im, u) => im.setPosition(cx + ox * (1 - easeIn(u)), cy + oy * (1 - easeIn(u))).setScale((h * 0.5 / 768) * (1 - 0.5 * u), h * 0.08 / 192).setAlpha(clamp01(u * 5)), { delay: rand(0, 60), additive: false }).setOrigin(1, 0.52).setRotation(Math.atan2(-oy, -ox));
  }

  cutAt(fx, cx, cy, f, 0.78, h * 2.0, h * 0.36, 330, slashAt - 130);
  cutAt(fx, cx, cy, f, -0.72, h * 2.2, h * 0.42, 330, slashAt - 55);

  // trăng khuyết
  const fly = 260, life = fly + 190, s = (h * 1.7) / 640, x0 = x + f * h * 0.6;
  const ride = (u: number) => clamp01((u * life) / fly) ** 0.85;
  const step = (lag: number, a: number) => (im: Phaser.GameObjects.Image, u: number) => {
    const e = clamp01((u * life) / fly), out = clamp01((u * life - fly) / (life - fly));
    im.setPosition(x0 + (endX - x0) * Math.max(0, ride(u) - lag), y - h * 0.62).setScale(f * s * (0.55 + 0.45 * easeOut(e)) * (1 - 0.5 * out), s * (0.7 + 0.3 * easeOut(e)));
    // tan: thân mỏng dần từ đuôi
    im.setCrop(420 * easeIn(out), 0, 512 - 420 * easeIn(out), 640).setAlpha(a * clamp01((1 - out) * 3));
  };
  if (!fx.reduced) for (const [lag, a] of [[0.2, 0.25], [0.1, 0.45]]) sprite(fx, texMoon(fx.scene), x0, y, 0x8a2020, life, step(lag, a), { delay: slashAt, additive: false, depth: fx.depthTop + 3 }).setOrigin(0.7, 0.5);
  sprite(fx, texMoon(fx.scene), x0, y, WHITE, life, step(0, 1), { delay: slashAt, additive: false, depth: fx.depthTop + 4 }).setOrigin(0.7, 0.5);

  rift(fx, x + f * h * 0.3, y + 3, endX + f * h * 0.2, y + 3, h * 0.42, fly, 1500, slashAt);
  const n = fx.reduced ? 4 : 9;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.7) / n, px = x0 + (endX - x0) * k, t = slashAt + fly * k ** 1.18;
    coal(fx, px, y + 4 + rand(-3, 5), h * rand(0.2, 0.42), rand(650, 1050), t);
    if (i % 2) at(fx, t, () => spatter(fx, px, y, f, h, 3, -1.1, 0.5));
  }
}

/** Vị trí mắt trong từng khung chiêu 3 (tỉ lệ theo ô hình), để Ma Thần nhìn đúng chỗ. */
const EYES: Record<number, [number, number]> = { 8: [0.535, 0.27], 9: [0.58, 0.29], 10: [0.545, 0.385], 11: [0.565, 0.35] };

/** Ma Thần Giáng Thế: bóng thần khổng lồ bắt chước tướng, kích mực cắm xuống đúng `slamAt`. */
function maThan(fx: FightFx, c: CastFx): void {
  const { x, y, h, facing: f, body } = c;
  const { chargeEnd, slamAt, maxLeapDist, radius, duration } = T.mathan;
  const toX = c.arena ? clamp(x + clamp(c.toX - f * 42 - x, -maxLeapDist, maxLeapDist), 48, ARENA.width - 48) : c.toX;
  const toY = c.arena ? clamp(c.toY, ARENA.floorTop, ARENA.floorBottom) : c.toY;

  // trời máu, rồi một khung giấy trắng lúc kích chạm đất
  // Đòn trúng làm trận khựng lại đúng slamAt: hình chạm phải lên trước vài khung để khung khựng là khung mạnh nhất.
  const impactAt = slamAt - 60;
  bloodSky(fx, c, toX, toY, impactAt);

  if (live(body)) shadowGod(fx, c, body, toX, toY);
  // chân bóng thần: mực loang và lửa than quanh tướng khi tụ lực
  sprite(fx, texSplat(fx.scene), x, y + 2, WHITE, chargeEnd + 260, (im, u) => im.setScale((h * 2.6 / 512) * easeOut(clamp01(u * 2.2)), (h * 1.0 / 512) * easeOut(clamp01(u * 2.2))).setAlpha(0.92 * clamp01((1 - u) * 3)), { depth: fx.depthGround + 1, additive: false });
  for (let i = qty(fx, 8); i > 0; i--) coal(fx, x + rand(-1, 1) * h, y + rand(-0.1, 0.12) * h, h * rand(0.3, 0.6), chargeEnd * 1.2, rand(0, 120));
  ash(fx, x, y - h * 0.4, 16, h * 1.6, h * 1.4, 620);

  // cây kích từ trời: lưỡi to vượt đầu cả hai bên để luôn thấy trọn
  const H = sizeOf(c), hx = toX + f * h * 0.34;
  if (fx.scene.textures.exists(HALBERD)) {
    const s = (H * 5) / 640, fall = 170, stay = duration - impactAt + 260, tilt = f * 0.07;
    const drop = (grow: number) => (im: Phaser.GameObjects.Image, u: number) => {
      const ms = u * (fall + stay), after = ms - fall, out = easeIn(clamp01((after - stay + 320) / 320)), lift = (1 - easeIn(clamp01(ms / fall))) * H * 5;
      const shake = after > 0 && after < 180 && !fx.reduced ? Math.sin(after * 0.11) * 0.02 * (1 - after / 180) : 0;
      // mũi ngập trong đất; lúc tan thì rút dần từ ngọn cán xuống
      const bottom = after < 0 ? 640 : 606;
      im.setPosition(hx + Math.sin(tilt) * lift, toY + h * 0.12 - lift).setRotation(tilt + shake).setScale(s * grow, s).setCrop(0, bottom * out, 297, Math.max(1, bottom * (1 - out)));
    };
    const o = { delay: impactAt - fall, additive: false };
    sprite(fx, HALBERD, hx, toY, COAL, fall + stay, drop(1.09), { ...o, depth: toY - 15 }).setTintFill(COAL).setOrigin(0.5, 0.985);
    sprite(fx, HALBERD, hx, toY, 0xffd2c8, fall + stay, drop(1), { ...o, depth: toY - 14 }).setOrigin(0.5, 0.985);
  }
  // nét cọ dựng đứng bổ theo cây kích
  cut(fx, hx - f * h * 0.1, toY - H * 5.4, hx, toY + h * 0.2, H * 1.05, 420, impactAt - 90, toY - 17);

  at(fx, impactAt, () => slam(fx, hx, toY, H, radius));
}

/** Trời máu: đỏ dày quanh tướng, đen ra rìa. Đúng lúc cắm kích loé một khung giấy trắng (mực đen trên giấy) rồi rút nhanh. */
function bloodSky(fx: FightFx, c: CastFx, toX: number, toY: number, hitAt: number): void {
  // Phó tướng ra chiêu: trời chỉ sẫm lại, không loé trắng, để còn thấy tướng đang cầm.
  const life = hitAt + 480, full = fx.reduced ? 0.55 : fx.soft ? 0.32 : 1, blink = !fx.reduced && !fx.soft;
  const sky = fx.scene.add.image(c.x, c.y, texSky(fx.scene)).setDepth(0.6);
  const paper = fx.scene.add.rectangle(c.x, c.y, 10, 10, 0xf1dccb).setDepth(0.65);
  fx.add([sky, paper], life, (u) => {
    const v = fx.scene.cameras.main.worldView, ms = u * life, after = ms - hitAt, go = easeOut(clamp01(ms / hitAt));
    const size = Math.max(v.width, v.height) * 1.75;
    sky.setPosition(c.x + (toX - c.x) * go, c.y + (toY - c.y) * go - c.h * 0.9).setDisplaySize(size, size * 0.9);
    sky.setAlpha(full * clamp01(ms / 130) * (1 - easeOut(clamp01((after - 60) / 420))));
    paper.setPosition(v.centerX, v.centerY).setSize(v.width * 1.3, v.height * 1.3).setOrigin(0.5).setAlpha(blink && after >= 0 && after < 34 ? 0.92 : 0);
  });
}

/** Bóng Ma Thần: khung hình hiện tại của tướng phóng lớn, tô đặc đen, viền máu, mắt đỏ. */
function shadowGod(fx: FightFx, c: CastFx, body: HeroBody, toX: number, toY: number): void {
  const { x, y, facing: f } = c;
  const { chargeEnd, slamAt } = T.mathan;
  const life = slamAt + 260, K = c.arena ? 2.4 : 3.5;
  const copies = ([[-4, EMBER], [4, BLOOD], [0, COAL]] as const).map(([off, color]) => ({
    off, im: fx.scene.add.image(x, y, body.texture.key, body.frame.name).setTintFill(color).setDepth(0.8 + (off ? 0 : 0.05)),
  }));
  const eye = fx.img(texEye(fx.scene), x, y, WHITE, false, 0.95);
  fx.add([...copies.map((o) => o.im), eye], life, (u) => {
    const ms = u * life;
    if (!live(body)) return copies.forEach((o) => o.im.setAlpha(0)), void eye.setAlpha(0);
    const go = clamp01((ms - chargeEnd) / (slamAt - chargeEnd)), rise = easeOut(clamp01(ms / 260)), after = clamp01((ms - slamAt) / 260);
    const gx = x + (toX - x) * go - f * c.h * 0.1 * K, gy = y + (toY - y) * go + c.h * 0.35 * (1 - rise);
    const sx = body.scaleX * K * (0.9 + 0.1 * rise), sy = body.scaleY * K * rise * (1 - 0.12 * easeOut(after));
    const a = clamp01(ms / 90) * (1 - after);
    for (const { im, off } of copies) {
      if (im.frame !== body.frame) im.setTexture(body.texture.key, body.frame.name);
      im.setOrigin(body.originX, body.originY).setFlip(body.flipX, body.flipY).setScale(sx, sy).setPosition(gx + off, gy - Math.abs(off) * 0.8).setAlpha(a);
    }
    const at0 = EYES[Number(body.frame.name)] ?? EYES[8], im = copies[2].im;
    const fxr = body.flipX ? 1 - at0[0] : at0[0], ox = body.flipX ? 1 - body.originX : body.originX;
    const flare = 1 + 1.6 * Math.max(0, 1 - Math.abs(ms - 190) / 90);
    eye.setPosition(gx + (fxr - ox) * im.width * sx, gy + (at0[1] - body.originY) * im.height * sy).setScale(f * (c.h * 0.17 * K / 128) * flare, (c.h * 0.17 * K / 128) * flare).setAlpha(a * clamp01((ms - 110) / 60));
  });
}

function slam(fx: FightFx, x: number, y: number, h: number, radius: number): void {
  // đất: mực loang rồi nứt đỏ đúng tầm trúng
  sprite(fx, texSplat(fx.scene), x, y + 2, WHITE, 1750, (im, u) => {
    const e = easeOut(clamp01(u / 0.16));
    im.setScale((radius * 2.15 * e) / 512, (radius * 0.92 * e) / 512).setAlpha(0.93 * clamp01((1 - u) * 2.6));
  }, { depth: fx.depthGround + 1, additive: false });
  sprite(fx, texShatter(fx.scene), x, y + 2, WHITE, 1900, (im, u) => {
    const e = easeOut(clamp01(u / 0.07));
    im.setScale((radius * 2.4 * e) / 640, (radius * 1.02 * e) / 640).setAlpha(clamp01((1 - u) * 2.2));
  }, { depth: fx.depthGround + 1.3, additive: false });

  // gai mực dựng lên quanh cây kích, hai bên ngả ra ngoài
  const spikes = [-1, -0.78, -0.56, 0.58, 0.8, 1];
  spikes.forEach((k, i) => {
    const px = x + k * radius * 0.62, back = i % 2 ? -1 : 1, py = y + back * h * 0.12, len = h * (1.75 - Math.abs(k) * 0.75) * rand(0.9, 1.1);
    cut(fx, px, py + h * 0.1, px + k * len * 0.62, py - len, h * 0.46, 520, Math.abs(k) * 70, py + (back > 0 ? 8 : -30));
    coal(fx, px, py, h * rand(0.45, 0.75), 900, 90 + Math.abs(k) * 90, py + 9);
  });
  burst(fx, x, y - h * 0.3, h * 3.6, 260, y - 16);
  for (const side of [1, -1]) spatter(fx, x, y - h * 0.1, side, h * 1.5, 11, -0.95, 0.55);
  sparks(fx, x, y - h * 0.1, 14, h * 7, [WHITE], { tex: texShard(fx.scene, 1), angle: -Math.PI / 2, spread: 0.95, gravity: h * 13, life: 900, size: h / 260, tumble: true, additive: false });
  smoke(fx, x, y, 7, h * 1.3, 0x140809, { spread: radius * 0.6, rise: h * 0.7, life: 1200, delay: 110, alpha: 0.5, depth: y - 40 });
  for (let i = qty(fx, 8); i > 0; i--) { const a = rand(0, 6.28); coal(fx, x + Math.cos(a) * radius * 0.8, y + Math.sin(a) * radius * 0.32, h * rand(0.18, 0.34), rand(900, 1400), 120); }
  ash(fx, x, y - h * 1.5, 26, radius * 1.1, -h * 1.5, 1300, 160);
}

// ------------------------------------------------------------------ trúng đòn

function hit(fx: FightFx, e: HitFx): boolean {
  const { x, y, h, facing: f, kind } = e;
  if (kind === 'lubuBurn') {
    for (const [dx, k] of [[-0.24, 0.8], [0.05, 1.15], [0.28, 0.7]]) coal(fx, x + dx * e.targetH * 0.7, e.groundY + 3, e.targetH * 0.34 * k, 520, Math.abs(dx) * 160, e.groundY + 3);
    ash(fx, x, y, 3, e.targetH * 0.22, e.targetH * 0.4, 520);
    return true;
  }
  if (kind === 'lubuSkill3') {
    spatter(fx, x, y, f, h, 5);
    return true;
  }
  if (kind === 'lubuSkill1' || kind === 'lubuSkill2' || kind === 'strike') {
    const heavy = h * 1.5;
    // Đấu trường đã có ngựa hoặc hai nhát chéo lúc này: chỉ thêm gai mực sau lưng địch.
    if (!e.arena) cutAt(fx, x, y, f, 0.5, heavy * 1.3, h * 0.24, 260);
    burst(fx, x, y, heavy * 1.15, 230, e.groundY - 1);
    spatter(fx, x, y, f, h, 6);
    return true;
  }
  if (kind !== 'lubuBasic' && kind !== 'basic') return false;
  // Sân nhìn từ xa không báo lúc vung đòn thường, nên nhát cọ vẽ ở đây.
  if (!e.arena) cutAt(fx, x, y, f, Math.random() < 0.5 ? 0.62 : -0.5, h * 1.25, h * 0.26, 260);
  burst(fx, x, y, h * (e.crit ? 1.2 : 0.85), 170, e.groundY - 1);
  spatter(fx, x, y, f, h, e.crit ? 6 : 3);
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    if (/basic$/i.test(c.action)) basic(fx, c);
    else if (/skill1$/i.test(c.action)) xichTho(fx, c);
    else if (/skill2$/i.test(c.action)) baVuong(fx, c);
    else if (/skill3$/i.test(c.action)) maThan(fx, c);
    else return false;
    return true;
  },
  hit,
  // Tàn than rời khỏi áo choàng, thưa: khoảng ba mảnh mỗi giây.
  frame(fx, { body, h, dt }) {
    if (fx.reduced || Math.random() > dt / 340) return;
    ash(fx, body.x - (body.flipX ? -1 : 1) * h * 0.18, body.y - h * 0.4, 1, h * 0.25, h * 0.45, 900);
  },
};
