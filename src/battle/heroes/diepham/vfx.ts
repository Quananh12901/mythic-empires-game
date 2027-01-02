/**
 * Hiệu ứng chiêu của Diệp Phàm: cổ kim nặng như núi. Mỗi khối đồng đóng xuống, dừng một nhịp rồi mới vỡ.
 * Hình khối vẽ ở `kim.ts` (đỉnh, luân bàn sáu cánh, bia, thánh nhân, nắm đấm, bàn chân); cộng sáng chỉ là điểm nhấn.
 */
import type Phaser from 'phaser';
import { DIEPHAM_TUNING, diephamStompLift } from '../../../config/diepham';
import type { FightFx } from '../../FightFx';
import { heroTransformSheetKey } from '../../HeroSheetRig';
import { at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, groundWave, implode, qty, rand, smoke, sprite, type LayerOpts } from '../../vfx/kit';
import type { CastFx, HeroVfx, HitFx } from '../heroVfx';
import { GLYPH_COUNT, texBlood, texDing, texFist, texFoot, texGlyph, texPetal, texPress, texPrint, texRim, texSaint, texSeal, texShard, texStele } from './kim';

const GOLD = 0xc8902a, PALE = 0xffe2a0, EARTH = 0x2a190c, BLOOD = 0x7a1410;
const WHITE = 0xffffff;
/** Đất nhìn nghiêng bị ép dẹt chừng này. */
const FLAT = 0.42;
/** Sân nhìn từ xa tướng nhỏ và nhiều nhà che: hai chiêu Thánh Thể phóng thêm chừng này. */
export const FAR = 1.4;
/** Tâm nắm đấm trong ảnh. */
const FIST_X = 0.68;

type Facing = 1 | -1;
type Image = Phaser.GameObjects.Image;
/** Đóng xuống: to hơn rồi khựng đúng cỡ, như ấn triện dập. */
const stamp = (u: number, over = 0.5) => 1 + over * (1 - clamp01(u)) ** 3;

/** Vật đồng vẽ đè, giữ nguyên màu tranh. */
const solid = (fx: FightFx, key: string, x: number, y: number, life: number, step: (im: Image, u: number) => void, o: LayerOpts = {}) =>
  sprite(fx, key, x, y, WHITE, life, step, { additive: false, ...o });

/** Đỉnh ba chân: tranh vẽ sẵn, chưa tải kịp thì dùng hình canvas. */
const dingKey = (S: Phaser.Scene) => (S.textures.exists('fxart-cauldron') ? 'fxart-cauldron' : texDing(S));

// ------------------------------------------------------------------ khối dùng chung

/** Mảnh đồng văng nặng rồi rơi, nằm lại một nhịp trên đất. */
function shards(fx: FightFx, x: number, y: number, groundY: number, n: number, speed: number, size: number, dir: Facing | 0 = 0, delay = 0): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const vx = (dir ? dir * rand(-0.15, 1) : rand(-1, 1)) * speed, vy = -rand(0.35, 1.1) * speed, spin = rand(-9, 9), k = (size * rand(0.5, 1.2)) / 72;
    const floor = groundY + rand(-0.06, 0.14) * speed * 0.5, g = speed * 4.2, l = rand(620, 980);
    solid(fx, texShard(fx.scene, i), x, y, l, (im, u) => {
      const t = (u * l) / 1000;
      const land = (-vy + Math.sqrt(vy * vy + 2 * g * Math.max(1, floor - y))) / g, tt = Math.min(t, land);
      im.setPosition(x + vx * tt, y + vy * tt + 0.5 * g * tt * tt).setRotation(spin * tt).setScale(k).setAlpha(clamp01((1 - u) * 4));
    }, { depth: groundY + 6, delay });
  }
}

/** Vòng nén khí bị nắm đấm ép về trước. */
function press(fx: FightFx, x: number, y: number, size: number, f: Facing, delay = 0, push = 0.5, life = 260): void {
  solid(fx, texPress(fx.scene), x, y, life, (im, u) => {
    const e = easeOut(u);
    im.setX(x + f * size * push * e).setScale((size / 512) * (0.35 + 0.75 * e) * (1 - 0.45 * e), (size / 512) * (0.35 + 0.75 * e)).setAlpha((1 - u) ** 0.8);
  }, { delay, depth: fx.depthTop + 2 });
}

/** Trận đồ dập xuống đất, xoay chậm từng nấc rồi mờ. */
function seal(fx: FightFx, x: number, y: number, radius: number, life: number, core = 6, delay = 0, turn = 0): void {
  const s = (radius * 2) / 512;
  const c = fx.scene.add.container(x, y).setDepth(fx.depthGround + 1);
  const im = fx.scene.add.image(0, 0, texSeal(fx.scene, core));
  c.add(im);
  fx.add([c], life, (u) => {
    const k = s * stamp(u * life / 130, 0.45);
    im.setRotation(turn * easeOut(clamp01(u * 1.4)));
    c.setScale(k, k * FLAT).setAlpha(clamp01(u * life / 60) * clamp01((1 - u) * 3));
  }, delay);
}

/** Cổ tự lớn bung ra tại một điểm: dập, dừng, tan. */
function rune(fx: FightFx, i: number, x: number, y: number, size: number, life = 420, delay = 0, depth?: number): void {
  solid(fx, texGlyph(fx.scene, i), x, y, life, (im, u) => {
    im.setScale((size / 128) * stamp((u * life) / 90, 0.9)).setAlpha(clamp01((u * life) / 40) * clamp01((1 - u) * 2.6));
  }, { delay, depth: depth ?? fx.depthTop + 6 });
}

/** Nắm đấm kim văn bay từ A tới B, đóng lại `hold` ms rồi vỡ. */
function bigFist(fx: FightFx, x0: number, y0: number, x1: number, y1: number, size: number, fly: number, hold: number, o: LayerOpts = {}): void {
  const rot = Math.atan2(y1 - y0, x1 - x0), left = Math.cos(rot) < 0, life = fly + hold + 170, k = size / 330;
  const im = solid(fx, texFist(fx.scene), x0, y0, life, (b, u) => {
    const t = u * life, e = easeIn(clamp01(t / fly)), end = clamp01((t - fly - hold) / 170), jolt = t > fly && t < fly + 70 ? Math.sin((t - fly) * 0.6) * size * 0.02 : 0;
    b.setPosition(x0 + (x1 - x0) * e + jolt, y0 + (y1 - y0) * e).setRotation(rot).setFlipY(left);
    b.setScale(k * (0.72 + 0.28 * clamp01(t / (fly * 0.6))) * (t > fly ? 1 - 0.06 * Math.exp(-(t - fly) / 40) : 1), k).setAlpha(clamp01(t / 50) * (1 - end));
  }, o);
  im.setOrigin(FIST_X + 0.18, 0.5);
}

/** Vết chấn trên đất: nứt, sóng tối viền vàng, khói đất. */
function quake(fx: FightFx, x: number, y: number, r: number, delay = 0, life = 1300): void {
  at(fx, delay, () => {
    crack(fx, x, y, r, GOLD, life);
    groundWave(fx, x, y, r * 1.12, EARTH, 460, { additive: false, alpha: 0.8 });
    groundWave(fx, x, y, r, PALE, 380);
    smoke(fx, x, y, 7, r * 0.75, EARTH, { spread: r * 0.75, rise: r * 0.35, alpha: 0.5, depth: y + 2, life: 800 });
  });
}

// ------------------------------------------------------------------ chiêu 1: Hành Tự Bí

function hanhTuBi(fx: FightFx, c: CastFx): void {
  const { dashStart, dashEnd, dashDist, hitAt } = DIEPHAM_TUNING.hanhtubi;
  const { x, y, h, facing: f } = c;
  const toX = c.arena ? x + f * dashDist : c.toX, toY = c.arena ? y + Math.max(-60, Math.min(60, c.toY - y)) : c.toY;
  dim(fx, 0x120a04, 0.3, 700);
  seal(fx, x, y, h * 0.55, 900, 6, 0, f * Math.PI * 0.25);
  rune(fx, 6, x, y - h * 1.22, h * 0.34, 420, 30);
  const body = c.body;
  const n = fx.reduced ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), px = x + (toX - x) * k, py = y + (toY - y) * k, born = dashStart + (dashEnd - dashStart) * k;
    // khung không gian gập: tấm cổng nghiêng mở ra rồi khép thành một đường
    const g = fx.scene.add.graphics().setDepth(py - 1.5 + k * 0.2);
    const w = h * 0.3, t = h * 1.12, lean = h * 0.13 * f;
    fx.add([g], 520 - k * 90, (u) => {
      const open = Math.min(easeOut(clamp01(u / 0.16)), 1 - easeIn(clamp01((u - 0.55) / 0.45)));
      const hw = Math.max(1, w * open);
      const pts = [{ x: px - hw + lean, y: py - t }, { x: px + hw + lean, y: py - t }, { x: px + hw - lean * 0.4, y: py }, { x: px - hw - lean * 0.4, y: py }];
      g.clear().fillStyle(0x1c1008, 0.42 * (1 - u)).fillPoints(pts, true);
      g.lineStyle(h * 0.034, 0x170c05, 0.85 * clamp01((1 - u) * 3)).strokePoints(pts, true, true);
      g.lineStyle(h * 0.014, 0xf1cd74, clamp01((1 - u) * 3)).strokePoints(pts, true, true);
    }, born);
    if (i === n - 1) break;
    // tàn ảnh đồng đứng khựng tại nấc đó
    at(fx, born, () => {
      if (!body?.scene) return;
      const frame = body.texture.has('7') ? (i % 2 ? '7' : '2') : body.frame.name;
      for (const add of [false, true]) {
        const im = fx.scene.add.image(px, py, body.texture.key, frame).setOrigin(body.originX, body.originY).setDepth(py - 1 + k * 0.2);
        // nhuộm đồng chứ không tô đặc: còn thấy nếp áo như tượng đúc
        im.setTint(i % 2 ? 0xb87a20 : 0xe0a63c);
        if (add) im.setBlendMode('ADD');
        const sx = body.scaleX, sy = body.scaleY;
        fx.add([im], 430, (u) => im.setScale(sx * (1 - easeIn(clamp01((u - 0.5) / 0.5))), sy).setAlpha((add ? 0.22 : 0.95) * clamp01((1 - u) * 3)));
      }
    });
  }
  // cú khựng cuối đường: dấu thứ hai dập xuống
  seal(fx, toX, toY, h * 0.46, 760, 6, dashEnd - 20, -f * Math.PI * 0.25);
  at(fx, dashEnd, () => shards(fx, toX, toY - h * 0.1, toY, 6, h * 1.3, h * 0.09, f));
  // vết cắt không gian mảnh, đúng lúc trúng
  const cut = fx.scene.add.graphics().setDepth(fx.depthTop);
  const cy = (y + toY) / 2 - h * 0.5;
  fx.add([cut], 260, (u) => {
    const half = h * 0.05 * (1 - u), a = clamp01((1 - u) * 2), x0 = x + (toX - x) * easeIn(u);
    cut.clear();
    for (const [m, col] of [[2, 0x170c05], [1, 0xf1cd74]] as const) cut.fillStyle(col, a).fillPoints([{ x: x0, y: cy }, { x: (x0 + toX) / 2, y: cy - half * m }, { x: toX + f * h * 0.2, y: cy }, { x: (x0 + toX) / 2, y: cy + half * m }], true);
  }, hitAt - 20);
}

// ------------------------------------------------------------------ chiêu 2: Lục Đạo Luân Hồi Quyền

function lucDao(fx: FightFx, c: CastFx): void {
  const { punchTimes, range } = DIEPHAM_TUNING.lucdao;
  const { x, y, h, facing: f } = c, S = fx.scene;
  const last = punchTimes.length - 1, fin = punchTimes[last], launch = fin - 170, grind = 150, end = fin + grind;
  const ahead = (c.toX - x) * f;
  const hitX = c.arena && ahead > 20 && ahead < range ? c.toX : x + f * range * 0.55;
  const homeX = x - f * h * 0.12, homeY = y - h * 0.72, size = h * 1.75, downY = y - h * 0.62;
  dim(fx, 0x120a04, 0.42, end + 250);

  const wheel = S.add.container(homeX, homeY).setDepth(y - 2);
  const dark = Array.from({ length: 6 }, (_, i) => S.add.image(0, 0, texPetal(S, i, false)).setRotation((i * Math.PI) / 3));
  const lit = Array.from({ length: 6 }, (_, i) => S.add.image(0, 0, texPetal(S, i, true)).setRotation((i * Math.PI) / 3).setAlpha(0));
  const hot = Array.from({ length: 6 }, (_, i) => S.add.image(0, 0, texPetal(S, i, true)).setRotation((i * Math.PI) / 3).setAlpha(0).setBlendMode('ADD'));
  wheel.add([...dark, ...lit, ...hot, S.add.image(0, 0, texRim(S))]);
  wheel.sendToBack(wheel.list[wheel.list.length - 1] as Image);
  // cánh thứ sáu sáng ngay trước lúc bánh lao đi
  const lightAt = [...punchTimes.slice(0, last), launch - 40];
  fx.add([wheel], end, (u) => {
    const t = u * end;
    let turns = 0;
    lightAt.forEach((l, i) => {
      const p = clamp01((t - l) / 60);
      lit[i].setAlpha(p);
      hot[i].setAlpha(t < l ? 0 : 0.7 * Math.exp(-(t - l) / 90));
      if (i < last) turns += easeOut(clamp01((t - l) / 110));
    });
    const go = clamp01((t - launch) / (fin - launch)), e = easeIn(go), near = go > 0 ? 1 + 0.2 * e : 1;
    const jolt = t > fin ? Math.sin(t * 0.7) * h * 0.02 : 0;
    // mỗi cú đấm bánh nhích đúng một nấc 60 độ rồi khựng; tới lúc lao mới quay tít
    wheel.setRotation(-f * turns * (Math.PI / 3) + f * (go * go * 5 + Math.max(0, t - fin) * 0.035));
    wheel.setPosition(homeX + (hitX - f * h * 0.28 - homeX) * e + jolt, homeY + (downY - homeY) * e - Math.sin(go * Math.PI) * h * 0.12);
    wheel.setScale((size / 512) * near * stamp(t / 150, 0.6)).setAlpha(clamp01(t / 70) * (t > fin ? 0.84 : 1)).setDepth(e > 0.35 ? fx.depthTop - 5 : y - 2);
  });

  punchTimes.slice(0, last).forEach((p, i) => {
    const hy = y - h * (i % 2 ? 0.5 : 0.62);
    press(fx, x + f * h * 0.5, hy, h * 0.62, f, p - 10, 0.55);
    bigFist(fx, x + f * h * 0.45, hy, x + f * Math.min(range, h * 1.9), hy, h * 0.42, 130, 20, { delay: p - 60, depth: fx.depthTop });
  });
  implode(fx, homeX, homeY, h * 0.9, 240, [PALE, GOLD], 14, { delay: launch - 230, depth: y - 1 });

  at(fx, fin, () => {
    flash(fx, 0x8a5a1c, 70);
    quake(fx, hitX, y, h * 1.05);
    press(fx, hitX, downY, h * 1.9, f, 0, 0.25, 320);
    shards(fx, hitX, y - h * 0.2, y, 8, h * 2, h * 0.12, f);
  });
  // cả luân bàn vỡ thành sáu cánh đồng văng ra sáu ngả
  at(fx, end, () => {
    const spin = f * (5 + grind * 0.035) - f * last * (Math.PI / 3);
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * Math.PI) / 3, dx = Math.sin(a), dy = -Math.cos(a), way = h * rand(0.8, 1.15), tw = rand(-2.4, 2.4);
      solid(fx, texPetal(S, i, true), hitX, downY, 520, (im, u) => {
        const e = easeOut(u);
        im.setPosition(hitX + dx * (h * 0.46 + way * e), downY + dy * (h * 0.46 + way * 0.7 * e) + h * 0.7 * u * u).setRotation(a + tw * e);
        im.setScale((size / 512) * 1.2 * (1 - 0.3 * u)).setAlpha(clamp01((1 - u) * 2.4));
      }, { depth: fx.depthTop - 2 }).setOrigin(0.5, 0.24);
    }
    shards(fx, hitX, downY, y, 12, h * 2.3, h * 0.13);
    smoke(fx, hitX, downY, 5, h * 0.9, EARTH, { alpha: 0.45, depth: fx.depthTop - 12, life: 700 });
  });
}

// ------------------------------------------------------------------ chiêu 3: Hiển Hoá

function hienHoa(fx: FightFx, c: CastFx): void {
  const { burstAt } = DIEPHAM_TUNING.hienhoa;
  const { x, y, h, facing: f } = c, S = fx.scene;
  dim(fx, 0x0e0703, 0.66, 1700);
  seal(fx, x, y, h * 1.25, burstAt + 120, 5, 0, f * Math.PI * 0.75);
  smoke(fx, x, y, 8, h * 1.1, EARTH, { spread: h * 1.1, rise: h * 0.4, alpha: 0.55, depth: y - 4, life: 1100 });

  // thánh nhân dựng lên từ đất, dừng uy nghiêm rồi thu vào thân
  const tall = h * 2.15, s = tall / 768, chest = y - h * 0.62;
  const saintLife = burstAt;
  const rise = (im: Image, u: number, a: number) => {
    const t = u * saintLife, up = easeOut(clamp01((t - 90) / 330)), into = easeIn(clamp01((t - burstAt + 130) / 130));
    im.setPosition(x, y + h * 0.16 + (1 - up) * h * 0.55 + (chest - y) * into).setScale(s * (0.94 + 0.06 * up) * (1 - 0.72 * into), s * (0.8 + 0.2 * up) * (1 - 0.72 * into));
    im.setAlpha(a * clamp01((t - 90) / 200));
  };
  solid(fx, texSaint(S), x, y, saintLife, (im, u) => rise(im, u, 0.96), { depth: y - 3 }).setOrigin(0.5, 1);
  sprite(fx, texSaint(S), x, y, GOLD, saintLife, (im, u) => rise(im, u, 0.32 * easeIn(clamp01((u - 0.5) * 2))), { depth: y - 2.9 }).setOrigin(0.5, 1);
  // mắt mở ra ngay trước lúc nhập thân
  for (const m of [-1, 1]) {
    sprite(fx, 'fx-glow', x + m * 34 * s, y + h * 0.16 - (768 - 220) * s, 0xffc870, 180, (im, u) => im.setScale(0.0052 * h * (0.4 + u), 0.0016 * h).setAlpha(envelope(u, 0.3, 0.25)), { delay: burstAt - 310, depth: y - 2.8 });
  }

  // sáu bia cổ tự trồi quanh vòng
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, sx = x + Math.cos(a) * h * 1.22, sy = y + Math.sin(a) * h * 1.22 * FLAT, born = 60 + i * 55, sh = h * 0.62;
    solid(fx, texStele(S, i), sx, sy, burstAt - born + 20, (im, u) => {
      const t = u * (burstAt - born + 20), up = easeOut(clamp01(t / 130));
      im.setCrop(0, 0, 160, 320 * up).setPosition(sx + (t < 130 ? rand(-1, 1) * h * 0.008 : 0), sy + sh * (1 - up)).setScale(sh / 320);
    }, { delay: born, depth: sy }).setOrigin(0.5, 1);
    smoke(fx, sx, sy, 1, h * 0.4, EARTH, { delay: born, alpha: 0.6, depth: sy + 1, life: 520 });
    at(fx, burstAt, () => shards(fx, sx, sy - sh * 0.5, sy, 4, h * 1.4, h * 0.13, Math.cos(a) < 0 ? -1 : 1));
  }

  // máu vàng chảy ngược từ đất lên, tụ vào ngực
  for (let i = qty(fx, 24); i > 0; i--) {
    const a = Math.random() * Math.PI * 2, r = h * rand(0.35, 1.1), bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r * FLAT, k = (h / 230) * rand(0.28, 0.58);
    const life = rand(300, 440), born = rand(0, burstAt - 440);
    let px = bx, py = by;
    solid(fx, texBlood(S), bx, by, life, (im, u) => {
      const e = easeIn(u), nx = bx + (x - bx) * e, ny = by + (chest - by) * (0.35 * u + 0.65 * e) - Math.sin(u * Math.PI) * h * 0.22;
      if (u > 0) im.setRotation(Math.atan2(ny - py, nx - px) + Math.PI / 2);
      px = nx; py = ny;
      im.setPosition(nx, ny).setScale(k * (1 - 0.4 * e), k * (0.4 + 0.9 * u)).setAlpha(clamp01(u * 6));
    }, { delay: born, depth: by > y ? y + 3 : y - 2 });
  }
  // cổ tự xoay quanh thân
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    const im = solid(fx, texGlyph(S, i), x, y, burstAt - 40, (b, u) => {
      const a = ph + f * u * 3.6, r = h * (0.98 - 0.72 * easeIn(clamp01((u - 0.72) / 0.28)));
      b.setPosition(x + Math.cos(a) * r, y - h * 0.62 + Math.sin(a) * r * 0.3).setScale((h * 0.2) / 128 * (1 + 0.25 * Math.sin(a))).setDepth(y + (Math.sin(a) > 0 ? 3 : -2.5)).setAlpha(clamp01(u * 5));
    }, { delay: 40 });
    im.setDepth(y - 2.5);
  }

  // cổ đỉnh giáng xuống trấn sau lưng đúng lúc bùng nổ, đứng nặng một nhịp rồi tan
  const fall = 150, stay = 820, life = fall + stay;
  solid(fx, dingKey(S), x, y, life, (im, u) => {
    const t = u * life, e = easeIn(clamp01(t / fall)), k = (h * 1.95) / im.height, sq = t > fall ? 0.13 * Math.exp(-(t - fall) / 50) : 0;
    im.setPosition(x, y + h * 0.12 - (1 - e) * h * 2.1).setScale(k * (1 + sq), k * (1 - sq)).setAlpha(clamp01(t / 60) * clamp01((life - t) / 260));
  }, { delay: burstAt - fall, depth: y - 2 }).setOrigin(0.5, 1);

  at(fx, burstAt, () => {
    flash(fx, 0xa87535, 80);
    quake(fx, x, y, h * 1.7, 0, 1700);
    groundWave(fx, x, y, h * 2.1, BLOOD, 620, { additive: false, alpha: 0.75 });
    seal(fx, x, y, h * 1.5, 900, 5, 0, -f * 0.5);
    shards(fx, x, y - h * 0.3, y, 14, h * 2.4, h * 0.13);
    // tám cổ tự bung ra ngoài, dừng khựng rồi tan
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, r = h * 1.5;
      solid(fx, texGlyph(S, i), x, chest, 620, (im, u) => {
        const e = easeOut(clamp01(u / 0.35));
        im.setPosition(x + Math.cos(a) * r * e, chest + Math.sin(a) * r * 0.62 * e).setScale(((h * 0.34) / 128) * (0.4 + 0.6 * e)).setAlpha(clamp01((1 - u) * 2.5));
      }, { depth: fx.depthTop - 4 });
    }
  });
}

/** Trở về hình người: trận đồ thu lại, cổ tự rời thân bay lên. */
function hoiHinh(fx: FightFx, c: CastFx): void {
  seal(fx, c.x, c.y, c.h * 0.7, 680, 7, 0, -Math.PI);
  for (let i = 0; i < 5; i++) {
    const gx = c.x + (i - 2) * c.h * 0.17;
    solid(fx, texGlyph(fx.scene, i), gx, c.y, 620, (im, u) => im.setY(c.y - c.h * (0.25 + 0.95 * easeOut(u))).setScale((c.h * 0.15) / 128 * (1 - 0.5 * u)).setAlpha(envelope(u, 0.15, 0.5)), { delay: i * 45, depth: c.y + 3 });
  }
}

// ------------------------------------------------------------------ dạng Thánh Thể

/** Bật lên giẫm từng bậc trời, rồi bàn chân đồng khổng lồ giáng theo. Hố do `stompCrater` vẽ đúng lúc chạm. */
function daoTroi(fx: FightFx, c: CastFx): void {
  c = c.arena ? c : { ...c, h: c.h * FAR };
  const { jumpAt, landAt } = DIEPHAM_TUNING.thanhhu;
  const { x, y, h, facing: f } = c;
  const toX = c.arena ? c.toX - Math.sign(c.toX - x || f) * 30 + f * 20 : c.toX, toY = c.toY;
  const lift = (t: number) => (diephamStompLift(t) / DIEPHAM_TUNING.thanhhu.leapPx) * h * 0.52;
  dim(fx, 0x120a04, 0.42, landAt + 420);
  seal(fx, x, y, h * 0.55, 420, 3);
  at(fx, jumpAt, () => { groundWave(fx, x, y, h * 0.75, EARTH, 360, { additive: false }); shards(fx, x, y, y, 6, h * 1.4, h * 0.09); });
  [250, 350, 450].forEach((t, i) => {
    const k = (t - jumpAt) / (landAt - jumpAt), sx = x + (toX - x) * k, sy = y + (toY - y) * k - lift(t);
    const plate = fx.scene.add.container(sx, sy).setDepth(y - 1);
    plate.add(fx.scene.add.image(0, 0, texSeal(fx.scene, 3)));
    fx.add([plate], 420, (u) => plate.setScale(((h * (0.62 + i * 0.12)) / 512) * stamp((u * 420) / 90, 0.5)).setAlpha(clamp01((1 - u) * 2.4)).setY(sy + h * 0.05 * easeOut(clamp01(u * 5))), t);
    plate.each((im: Image) => im.setScale(1, 0.34));
  });
  const fall = 190, hold = 170, life = fall + hold + 200, k = (h * 1.95) / 640;
  solid(fx, texFoot(fx.scene), toX, toY, life, (im, u) => {
    const t = u * life, e = easeIn(clamp01(t / fall)), sq = t > fall ? 0.1 * Math.exp(-(t - fall) / 45) : 0;
    im.setPosition(toX - f * h * (c.arena ? 0.1 : 0.3), toY + h * 0.1 - (1 - e) * h * 1.5).setScale(f * k * (1 + sq), k * (1 - sq)).setAlpha(0.96 * clamp01(t / 70) * clamp01((life - t) / 200));
  }, { delay: landAt - fall, depth: c.arena ? toY - 2 : fx.depthTop - 30 }).setOrigin(0.5, 0.985);
  // Phó tướng không báo lúc chạm đất: tự vẽ hố chân.
  if (c.aimed) at(fx, landAt, () => stompCrater(fx, toX, toY, h, f));
}

/** Dấu chân khổng lồ lún nứt đất. */
export function stompCrater(fx: FightFx, x: number, y: number, h: number, f: Facing): void {
  flash(fx, 0x8a5a1c, 70);
  quake(fx, x, y, h * 1.25, 0, 1900);
  const s = (h * 1.75) / 640;
  const c = fx.scene.add.container(x + f * h * 0.08, y).setDepth(fx.depthGround + 1.5);
  c.add(fx.scene.add.image(0, 0, texPrint(fx.scene)));
  fx.add([c], 1900, (u) => c.setScale(f * s * stamp((u * 1900) / 90, 0.12), s * 0.58).setAlpha(clamp01((1 - u) * 3)));
  shards(fx, x, y - h * 0.05, y, 16, h * 2.1, h * 0.14);
  for (const m of [-1, 1] as const) smoke(fx, x + m * h * 0.7, y, 4, h * 0.6, EARTH, { alpha: 0.6, depth: y + 3, drift: m * h * 0.5, life: 850 });
}

/** Gọi quyền: thân tụ khí, trận đồ dưới chân. */
function goiQuyen(fx: FightFx, c: CastFx): void {
  c = c.arena ? c : { ...c, h: c.h * FAR };
  const { firstImpact, interval, fists, flyMs } = DIEPHAM_TUNING.quyenlam;
  const all = firstImpact + fists * interval;
  dim(fx, 0x0e0703, 0.6, all + 300);
  seal(fx, c.x, c.y, c.h * 0.7, all, 2, 0, c.facing * Math.PI);
  implode(fx, c.x, c.y - c.h * 0.6, c.h * 0.8, 260, [PALE, GOLD], 14);
  // cổ đỉnh treo trên cao, mỗi nắm đấm phóng ra từ miệng đỉnh thì đỉnh giật lùi một cái
  const { x, y } = skyGate(c.x, c.y, c.h, c.facing), first = firstImpact - flyMs + 90, life = all - flyMs + 420;
  solid(fx, dingKey(fx.scene), x, y, life, (im, u) => {
    const t = u * life, beat = t < first ? 1e9 : (t - first) % interval, kick = t > first + fists * interval ? 0 : Math.exp(-beat / 55);
    const k = ((c.h * 0.8) / im.height) * stamp(t / 160, 0.6);
    im.setPosition(x - c.facing * c.h * 0.09 * kick, y - c.h * 0.05 * kick).setRotation(c.facing * (0.5 - 0.1 * kick)).setScale(k * (1 + 0.05 * kick), k).setAlpha(clamp01(t / 70) * clamp01((life - t) / 220));
  }, { depth: fx.depthTop - 13 }).setOrigin(0.5, 0.2);
}

/** Miệng cổ đỉnh: chỗ các nắm đấm phóng ra. */
const skyGate = (x: number, y: number, h: number, f: Facing) => ({ x: x - f * h * 0.75, y: y - h * 1.6 });

/** Một nắm đấm của Lục Đạo Thánh Quyền Lâm: vọt ra từ miệng đỉnh, xé mây giáng chéo xuống đúng `delay + flyMs`. */
export function skyFist(fx: FightFx, x: number, y: number, h: number, f: Facing, heroX: number, heroY: number, delay = 0, n = 0): void {
  const { flyMs } = DIEPHAM_TUNING.quyenlam;
  const gate = skyGate(heroX, heroY, h, f);
  const size = h * 0.58, sx = gate.x + (n % 3 - 1) * h * 0.08, sy = gate.y, rot = Math.atan2(y - sy, x - sx);
  smoke(fx, sx, sy, 3, h * 0.7, 0x1c120a, { delay, alpha: 0.7, spread: h * 0.25, rise: h * 0.1, life: 560, depth: fx.depthTop - 12 });
  bigFist(fx, sx, sy, x, y - h * 0.02, size, flyMs - 90, 90, { delay: delay + 90, depth: fx.depthTop - 8 });
  for (const k of [0.45, 0.72]) {
    solid(fx, texPress(fx.scene), sx + (x - sx) * k, sy + (y - sy) * k, 240, (im, u) => im.setRotation(rot).setScale((h / 512) * (0.5 + 0.5 * easeOut(u)) * 0.8, (h / 512) * (0.5 + 0.6 * easeOut(u))).setAlpha(1 - u), { delay: delay + 90 + (flyMs - 90) * Math.cbrt(k), depth: fx.depthTop - 9 });
  }
  at(fx, delay + flyMs, () => {
    quake(fx, x, y, h * 0.58, 0, 900);
    shards(fx, x, y - h * 0.1, y, 6, h * 1.7, h * 0.12, f);
  });
}

/** Thánh Quyền Băng Thiên: nắm đấm đồng ép không khí bay hết tầm. */
export function saintWave(fx: FightFx, x: number, y: number, toX: number, h: number, f: Facing): void {
  const ms = DIEPHAM_TUNING.bangthien.waveMs, cy = y - h * 0.5, size = h * 0.5;
  const im = solid(fx, texFist(fx.scene), x, cy, ms + 130, (b, u) => {
    const t = clamp01((u * (ms + 130)) / ms);
    b.setX(x + (toX - x) * easeOut(t)).setScale((f * size) / 330, size / 330).setAlpha(clamp01((1 - u) * 3.5));
  }, { depth: fx.depthTop - 3 });
  im.setOrigin(FIST_X, 0.5);
  for (let i = 0; i < 3; i++) press(fx, x + (toX - x) * [0.12, 0.45, 0.72][i], cy, h * (0.75 - i * 0.1), f, i * 45, 0.3, 240);
}

/** Thánh Thể tan ở sân nhìn từ xa. */
export function saintEnd(fx: FightFx, x: number, y: number, h: number): void {
  groundWave(fx, x, y, h * 0.8, EARTH, 420, { additive: false, alpha: 0.7 });
  shards(fx, x, y - h * 0.5, y, 6, h, h * 0.08);
}

// ------------------------------------------------------------------ trúng đòn

/** Cú ba: nắm đấm kim văn lớn đóng xuyên mục tiêu, dấu ấn bật ra sau lưng địch. */
function heavyPunch(fx: FightFx, t: HitFx): void {
  const { x, y, groundY, h, facing: f } = t;
  solid(fx, texSeal(fx.scene, 0), x + f * h * 0.34, y, 420, (im, u) => im.setScale(((h * 1.05) / 512) * 0.36 * stamp(u * 5, -0.6), ((h * 1.05) / 512) * stamp(u * 5, -0.6)).setAlpha(clamp01((1 - u) * 2.5)), { depth: groundY - 2 });
  bigFist(fx, x - f * h * 0.95, y, x + f * h * 0.12, y, h * 0.78, 55, 150, { depth: fx.depthTop });
  press(fx, x, y, h * 1.15, f, 50, 0.55, 300);
  press(fx, x + f * h * 0.25, y, h * 0.8, f, 95, 0.55, 280);
  at(fx, 55, () => { quake(fx, x, groundY, h * 0.62, 0, 850); shards(fx, x, y, groundY, 7, h * 1.7, h * 0.1, f); });
}

/** Đòn nhẹ: hai vòng khí nén nối nhau và vài mảnh đồng. */
function lightPunch(fx: FightFx, t: HitFx, k = 1): void {
  press(fx, t.x - t.facing * t.h * 0.12, t.y, t.h * 0.58 * k, t.facing, 0, 0.45, 220);
  press(fx, t.x + t.facing * t.h * 0.1, t.y, t.h * 0.36 * k, t.facing, 55, 0.6, 200);
  sprite(fx, 'fx-glow', t.x, t.y, 0xffb84a, 110, (im, u) => im.setScale((t.h / 128) * 0.5 * k * (1 - 0.4 * u)).setAlpha(0.7 * (1 - u)));
  shards(fx, t.x, t.y, t.groundY, t.crit ? 5 : 3, t.h * 1.15, t.h * 0.065, t.facing);
}

const CAST: Record<string, (fx: FightFx, c: CastFx) => void> = {
  diephamSkill1: hanhTuBi, skill1: hanhTuBi,
  diephamSkill2: lucDao, skill2: lucDao,
  diephamSkill3: hienHoa, skill3: hienHoa,
  diephamStomp: daoTroi, saint1: daoTroi,
  diephamFists: goiQuyen, saint2: goiQuyen,
  diephamRevert: hoiHinh, saint3: hoiHinh,
};

/** Đỉnh nhỏ lơ lửng sau vai của từng thân Thánh Thể, theo hình tướng đang vẽ. */
const orbiting = new WeakMap<object, Image>();
function followDing(fx: FightFx, body: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, h: number, t: number): void {
  const saint = body.texture.key === heroTransformSheetKey('diepham');
  let im = orbiting.get(body);
  if (!im?.scene) {
    if (!saint) return;
    const born = solid(fx, dingKey(fx.scene), body.x, body.y, 1e9, (o) => {
      if (!body.scene || !body.visible || body.texture.key !== heroTransformSheetKey('diepham')) o.setVisible(false);
    });
    orbiting.set(body, born);
    im = born.setPosition(body.x, body.y - h);
  }
  if (!saint) return;
  if (!im.visible) im.setPosition(body.x, body.y - h);
  // trễ nhẹ theo thân như vật nặng
  const f = body.scaleX < 0 ? -1 : 1, gx = body.x - f * h * 0.42, gy = body.y - h * (0.98 + 0.03 * Math.sin(t / 420));
  im.setPosition(im.x + (gx - im.x) * 0.14, im.y + (gy - im.y) * 0.14).setScale((h * 0.34) / im.height).setRotation(0.06 * Math.sin(t / 600)).setDepth(body.depth - 0.4).setAlpha(body.alpha);
}

let nextMote = 0;

export const vfx: HeroVfx = {
  cast(fx, c) {
    const draw = CAST[c.action];
    draw?.(fx, c);
    return !!draw;
  },
  hit(fx, t) {
    if (t.kind === 'diephamHeavy') heavyPunch(fx, t);
    else if (t.kind === 'diephamSkill1') { rune(fx, 6, t.x, t.y, t.h * 0.42, 380); lightPunch(fx, t, 0.9); }
    else if (t.kind === 'diephamSplash' || t.kind === 'diephamSkill2') lightPunch(fx, t, 0.7);
    // các chiêu còn lại đã có khối lớn lo phần chạm: chỉ thêm mảnh văng trên từng mục tiêu
    else if (t.kind === 'diephamFinal' || t.kind === 'diephamSkill3' || t.kind === 'diephamStomp' || t.kind === 'diephamFist') shards(fx, t.x, t.y, t.groundY, 3, t.h * 1.4, t.h * 0.08, t.facing);
    else lightPunch(fx, t, t.kind === 'strike' ? 0.85 : 0.75);
    return true;
  },
  // Phó tướng ở Thánh Thể gọi từng nắm đấm trời. Tướng đang cầm đi đường `heroFx`.
  cue(fx, c) {
    if (c.cue === 'fist') skyFist(fx, c.toX, c.toY, c.h * (c.arena ? 1 : FAR), c.toX >= c.x ? 1 : -1, c.x, c.y, 0, c.n);
  },
  // Thánh Thể: đỉnh nhỏ trấn sau vai, thỉnh thoảng một cổ tự rời thân bay lên.
  frame(fx, { body, groundY, h, t }) {
    followDing(fx, body, h, t);
    if (body.texture.key !== heroTransformSheetKey('diepham') || fx.reduced) return;
    if (t < nextMote && nextMote - t < 1000) return;
    nextMote = t + 330;
    const gx = body.x + rand(-0.45, 0.45) * h, gy = groundY - h * rand(0.05, 0.4), i = Math.floor(Math.random() * GLYPH_COUNT);
    solid(fx, texGlyph(fx.scene, i), gx, gy, 900, (im, u) => im.setY(gy - h * 0.6 * u).setScale((h * 0.085) / 128).setAlpha(0.8 * envelope(u, 0.2, 0.5)), { depth: body.depth - 0.4 });
  },
};
