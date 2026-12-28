/**
 * Hiệu ứng của Pháp Tướng, dạng Dương Tiễn hóa ra ở cấp 100. Vẫn đen và trắng, nhưng mọi thứ là vật khổng lồ:
 * lưỡi đao quét thành vành trăng ruột đen, xích trời giật cả đám về, ngọn núi bị nhổ khỏi đất rồi úp xuống,
 * chó trời nuốt mặt trời và hai hàm răng khép lại trong bóng tối. Sau đầu là mặt trời ở pha Dương, nhật thực ở pha Âm.
 */
import type Phaser from 'phaser';
import { DUONGTIEN_TUNING as T } from '../../../config/duongtien';
import frames from '../../../config/duongtienFrames.json';
import { CINE_SPIRIT_DEPTH } from '../../../scenes/arena/shared';
import type { FightFx } from '../../FightFx';
import { skillArtKey } from '../../HeroSheetRig';
import { feetOf, flat, live, onFloor, WHITE, type Spot } from '../../vfx/cast';
import { at, clamp01, crack, dim, easeIn, easeOut, envelope, flash, groundWave, impact, implode, motes, qty, rand, ribbon, smoke, sparks, speedLines, sprite } from '../../vfx/kit';
import { texRays, texWave } from '../../vfx/textures';
import type { CastFx, CueFx, FrameFx, HeroBody, HitFx } from '../heroVfx';
import { texEyeRing, texLine, texRift } from './art';
import { DISC, MAW, texBoulder, texEclipse, texFangs, texMaw, texScroll, texShard, texStare, texSun, texSweep } from './formArt';
import { black, brow, drawn, DUST, ease, EYE_GLOW, feathers, gash, INK, RIM, rubble, streak } from './strokes';

type Image = Phaser.GameObjects.Image;
type Facing = 1 | -1;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Mỗi Pháp Tướng một khoá: hình tướng nếu có, không thì cả sân. */
const keyOf = (fx: FightFx, c: { body?: HeroBody }): object => c.body ?? fx;

// ------------------------------------------------------------------ Hoành Tảo Thiên Quân

/** Lưỡi đao vẽ thành vành trăng. `low`: quét ngang quanh thân, ép dẹt theo góc nhìn sân. Không thì bổ dọc từ trên đầu xuống trước mặt. */
function crescent(fx: FightFx, x: number, y: number, f: Facing, r: number, low: boolean, life = 300): void {
  const from = low ? 1.75 : -2.1, to = low ? -0.7 : 0.62;
  for (const glow of [true, false]) {
    const face = fx.scene.add.image(0, 0, texSweep(fx.scene)), disc = fx.scene.add.container(x, y, [face]).setDepth(fx.depthTop - (glow ? 3 : 2.9));
    if (glow) face.setTintFill(RIM).setBlendMode(fx.glow);
    fx.add([disc], life, (u) => {
      const go = easeOut(clamp01(u / 0.62)), k = (r / 236) * (glow ? 1.05 : 1) * (0.9 + 0.1 * go);
      disc.setScale(f * k, k * (low ? 0.5 : 1)).setRotation(low ? -f * 0.14 : 0);
      face.setScale(1, low ? 1 : -1).setRotation(lerp(from, to, go)).setAlpha((glow ? 0.45 : 1) * clamp01(u * 12) * clamp01((1 - u) * 2.6));
    });
  }
}

/** Một nhát quét ngang. `p`: chân tướng. */
function sweep(fx: FightFx, p: Spot, f: Facing, h: number): void {
  crescent(fx, p.x + f * h * 0.06, p.y - h * 0.34, f, h * 0.96, true);
  smoke(fx, p.x + f * h * 0.6, p.y, 3, h * 0.3, DUST, { spread: h * 0.4, rise: h * 0.08, drift: f * h * 0.4, alpha: 0.35, life: 520, depth: p.y + 1 });
}

/** Cú bổ: lưỡi đao cắm xuống `q`, đất nứt và sóng nện ra quanh đó. */
function chop(fx: FightFx, p: Spot, q: Spot, f: Facing, h: number, wait: number): void {
  const { radius } = T.hoanhtao.chop;
  crescent(fx, p.x + f * h * 0.12, p.y - h * 0.6, f, h * 0.92, false, 270);
  at(fx, wait, () => {
    impact(fx, q.x, q.y - h * 0.08, h * 0.6, RIM);
    crack(fx, q.x, q.y, radius * 0.72, RIM, 1100);
    groundWave(fx, q.x, q.y, radius, RIM, 420);
    gash(fx, { x: q.x - f * h * 0.2, y: q.y }, { x: q.x + f * h * 0.5, y: q.y }, h * 0.26, 90, 1100);
    rubble(fx, q.x, q.y, 7, f, h * 0.8);
    smoke(fx, q.x, q.y, 4, h * 0.34, DUST, { spread: h * 0.45, rise: h * 0.14, alpha: 0.45, life: 620, depth: q.y + 1 });
  });
}

/** Vung đao ở Đấu trường, nơi biết trước lúc lưỡi đao tới. */
export function swing(fx: FightFx, c: CastFx, down: boolean): void {
  const { facing: f, h } = c, { hitAt } = down ? T.hoanhtao.chop : T.hoanhtao, early = down ? 115 : 95;
  at(fx, hitAt - early, () => {
    const p = feetOf(c);
    if (!down) return sweep(fx, p, f, h);
    const ahead = Math.max(h * 0.5, Math.min(h * 1.05, (c.toX - p.x) * f)), side = Math.max(-60, Math.min(60, c.toY - p.y));
    chop(fx, p, onFloor(c.arena, { x: p.x + f * ahead, y: p.y + side }), f, h, early);
  });
}

// ------------------------------------------------------------------ Thiên La Địa Võng

const CHAIN = frames.art.xich, SPEAR = frames.art.moc;
/** Kéo dây xích thẳng từ A tới B. Cắt theo độ dài chứ không kéo giãn, nên mắt xích chạy theo đầu dây. */
function pull(im: Image, a: Spot, b: Spot, thick: number): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y), k = Math.max(thick / CHAIN.fh, len / CHAIN.fw), need = Math.min(CHAIN.fw, len / k);
  im.setOrigin(1, 0.5).setCrop(CHAIN.fw - need, 0, need, CHAIN.fh).setPosition(b.x, b.y).setRotation(Math.atan2(b.y - a.y, b.x - a.x)).setScale(k, thick / CHAIN.fh);
}
const chainKey = skillArtKey('duongtien', 'xich'), spearKey = skillArtKey('duongtien', 'moc');

/** Bàn tay ném xích của Pháp Tướng: duỗi thẳng ra trước, giật về ngang ngực. */
const hand = (p: Spot, f: Facing, h: number, back: boolean): Spot => ({ x: p.x + f * h * (back ? 0.28 : 0.48), y: p.y - h * (back ? 0.69 : 0.83) });

/** Các khe đen mở quanh vai, xích phóng ra đan chéo nhau xuống đất trước mặt, tới lúc giật thì cả chùm thu về. */
export function net(fx: FightFx, c: CastFx): void {
  const { scene } = fx, { facing: f, h } = c, s = T.thienla, p = feetOf(c), n = Math.max(3, qty(fx, fx.soft ? 4 : 6)), thick = h * 0.085;
  const reach = c.aimed ? Math.max(h, Math.abs(c.toX - p.x) * 1.15) : s.range, mid = c.aimed ? c.toY : p.y, end = s.landAt + 110;
  const home = { x: p.x + f * (s.gap + h * 0.2), y: p.y - h * 0.3 };
  yanking.delete(fx);
  at(fx, s.yankAt, () => yanking.add(fx));
  dim(fx, INK, 0.36, end + 60);
  if (!scene.textures.exists(chainKey)) return;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = -2.75 + 2.05 * t, open = 100 + i * 24, fire = open + 80;
    const gate = { x: p.x + f * Math.cos(a) * h * 0.84, y: p.y - h * 0.55 + Math.sin(a) * h * 0.82 };
    // khe phía sau phóng xa nhất, nên các dây đan thành lưới
    const tip = onFloor(c.arena, { x: p.x + f * reach * (1 - 0.6 * t), y: mid + (i % 2 ? 1 : -1) * s.halfY * rand(0.3, 0.75) }, 20), turn = Math.atan2(tip.y - gate.y, tip.x - gate.x) + Math.PI / 2;
    sprite(fx, texRift(scene), gate.x, gate.y, WHITE, end - open, (im, u) => {
      const now = open + u * (end - open), go = easeOut(clamp01((now - open) / 110)) * (1 - easeIn(clamp01((now - s.landAt) / 110)));
      im.setRotation(turn).setScale((h * 0.44) / 1024, ((h * 0.2) / 256) * go).setAlpha(clamp01(go * 2));
    }, { additive: false, delay: open, depth: fx.depthTop - 12 });
    const link = scene.add.image(gate.x, gate.y, chainKey).setDepth(fx.depthTop - 11), head = scene.add.image(gate.x, gate.y, spearKey).setOrigin(SPEAR.ax / SPEAR.fw, SPEAR.ay / SPEAR.fh).setDepth(fx.depthTop - 10.9);
    fx.add([link, head], end - fire, (u) => {
      const now = fire + u * (end - fire), out = easeIn(clamp01((now - fire) / (s.bindAt - fire))), back = easeIn(clamp01((now - s.yankAt) / (s.landAt - s.yankAt)));
      const b = { x: lerp(lerp(gate.x, tip.x, out), home.x, back), y: lerp(lerp(gate.y, tip.y, out), home.y, back) }, fade = clamp01((end - now) / 110);
      pull(link, gate, b, thick);
      link.setAlpha(fade);
      head.setPosition(b.x, b.y).setRotation(link.rotation).setScale((thick * 2.4) / SPEAR.fh).setAlpha(fade);
    }, fire);
    at(fx, s.bindAt, () => {
      crack(fx, tip.x, tip.y, h * 0.2, RIM, 620);
      sparks(fx, tip.x, tip.y, 3, h * 1.5, [WHITE, RIM], { angle: -Math.PI / 2, spread: 0.9, gravity: h * 3, life: 320, size: h / 220 });
    });
  }
  at(fx, s.yankAt, () => {
    const q = hand(feetOf(c), f, h, true);
    sprite(fx, texRays(scene), q.x, q.y, WHITE, 200, (im, u) => im.setRotation(u * 0.7).setScale((h / 512) * (0.35 + 0.35 * easeOut(u))).setAlpha(1 - u));
    speedLines(fx, f > 0 ? -1 : 1, RIM, 220, 12);
  });
  at(fx, s.landAt, () => groundWave(fx, home.x, p.y, h * 0.7, RIM, 380));
}

/** Một kẻ vừa dính xích: dây chính nối tới tay Pháp Tướng, hai dây ngắn quấn chéo qua thân. Tất cả đi theo kẻ đó. */
export function bind(fx: FightFx, c: CueFx): void {
  const { scene } = fx, { facing: f, h } = c, s = T.thienla, life = c.ms + s.stunMs * 0.75, tall = h * 0.44, thick = h * 0.056;
  if (!scene.textures.exists(chainKey)) return;
  const link = (): Image => scene.add.image(c.toX, c.toY, chainKey), main = link(), wraps = [link(), link()];
  let q: Spot = { x: c.toX, y: c.toY }, lost = 0;
  fx.add([main, ...wraps], life, (u) => {
    const t = u * life, seen = c.follow?.();
    if (seen) q = { x: seen.x, y: seen.y };
    else lost ||= t;
    const m = { x: q.x, y: q.y - tall * 0.52 }, tight = easeOut(clamp01(t / 90)), fade = clamp01((1 - u) * 5) * (lost ? clamp01(1 - (t - lost) / 120) : 1);
    pull(main, hand(feetOf(c), f, h, t > s.yankAt - s.bindAt), m, thick * 1.3);
    main.setDepth(fx.depthTop - 10).setAlpha(clamp01((c.ms + 70 - t) / 70) * fade);
    wraps.forEach((im, i) => {
      const dx = (i ? 1 : -1) * tall * 0.44 * (1.7 - 0.7 * tight), dy = tall * 0.32;
      pull(im, { x: m.x - dx, y: m.y - dy }, { x: m.x + dx, y: m.y + dy }, thick);
      im.setDepth(q.y + 1.5).setAlpha(tight * fade);
    });
  });
}

// ------------------------------------------------------------------ Di Sơn Trấn Yêu

const PEAK = frames.art.nui;
/** Vành chân núi trên tranh (px, tính từ điểm neo): nửa bề ngang, chỗ hai mép, giữa vành thấp hơn mép bao nhiêu. Khớp `ROOTS` trong tools/cut_duongtien.py. */
const ROOTS = { half: 277, rim: -45, drop: 74 };
/** Chỗ núi sẽ rơi, báo tới khi đích đã chốt (nhịp `mountain`). */
const flights = new WeakMap<object, { land?: Spot }>();
export const aimMountain = (fx: FightFx, c: CueFx): void => {
  const flight = flights.get(keyOf(fx, c));
  if (flight) flight.land = { x: c.toX, y: c.toY };
};

/** Núi trồi lên sau lưng, nhấc quá đầu, bay tới chỗ địch rồi cắm xuống. */
export function mountain(fx: FightFx, c: CastFx): void {
  const { scene } = fx, { facing: f, h } = c, s = T.dison, p = feetOf(c), full = (s.radius * 2.1) / PEAK.fw, held = full * 0.78, end = s.hitAt + 640;
  const flight: { land?: Spot } = { land: c.aimed ? { x: c.toX, y: c.toY } : undefined };
  const rip = { x: p.x + f * h * 0.04, y: p.y - 8 }, over = { x: p.x + f * h * 0.05, y: p.y - h * 1.04 - (PEAK.fh - PEAK.ay) * held * 0.55 };
  flights.set(keyOf(fx, c), flight);
  dim(fx, INK, 0.36, s.hitAt + 260);
  at(fx, 60, () => {
    crack(fx, rip.x, rip.y, h * 0.8, RIM, 900);
    smoke(fx, rip.x, rip.y, 5, h * 0.36, DUST, { spread: h * 0.6, rise: h * 0.16, alpha: 0.45, life: 720, depth: p.y + 1 });
  });
  at(fx, s.ripAt, () => {
    rubble(fx, rip.x, rip.y, 8, 0, h * 0.8);
    groundWave(fx, rip.x, rip.y, h * 0.9, RIM, 420);
  });
  for (const ms of [s.liftAt - 90, s.liftAt + 20]) at(fx, ms, () => rubble(fx, over.x, p.y - h * 0.8, 4, 0, h * 0.6));

  drawn(fx, 'nui', rip.x, rip.y, end - s.ripAt, (im, u) => {
    const t = s.ripAt + u * (end - s.ripAt), rise = ease(clamp01((t - s.ripAt) / (s.liftAt - s.ripAt))), { land } = flight;
    const body = live(c.body) ? c.body.depth : p.y;
    im.setAlpha(1).setRotation(0);
    if (t < s.lockAt || !land) {
      // nhổ khỏi đất: chỉ thấy phần đã nhô lên khỏi mặt đất
      const y = lerp(rip.y + PEAK.ay * held, over.y, rise), seen = rise < 1 ? Math.min(PEAK.fh, (rip.y - y) / held + PEAK.ay) : PEAK.fh;
      im.setCrop(0, 0, PEAK.fw, Math.max(0, seen)).setScale(held).setPosition(lerp(rip.x, over.x, rise) + Math.sin(t * 0.11) * 2, y).setDepth(body - 0.3);
      if (t > s.lockAt) im.setAlpha(clamp01(1 - (t - s.lockAt) / 200));
      return;
    }
    const go = clamp01((t - s.lockAt) / (s.hitAt - s.lockAt)), after = Math.max(0, t - s.hitAt);
    im.setPosition(lerp(over.x, land.x, go ** 1.15), lerp(over.y, land.y, go ** 2) - Math.sin(go * Math.PI) * h * 0.14).setScale(lerp(held, full, go)).setRotation(f * 0.22 * Math.sin(go * Math.PI));
    // khung 1: phần chân đã khuất dưới đất
    im.setCrop().setFrame(go < 1 ? 0 : 1).setDepth(go < 1 ? fx.depthTop - 4 : land.y + s.radius * 0.3);
    if (after) im.setPosition(land.x + Math.sin(after * 0.12) * 5 * clamp01(1 - after / 220), land.y + 4).setAlpha(clamp01((end - t) / 260));
  }, { delay: s.ripAt });

  // bóng núi đổ xuống chỗ sắp rơi
  sprite(fx, 'fx-glow', p.x, p.y, INK, s.hitAt - s.lockAt + 30, (im, u) => {
    const { land } = flight;
    im.setAlpha(land ? 0.85 * easeOut(u) : 0);
    if (land) im.setPosition(land.x, land.y).setScale((s.radius * 2.4 * (0.45 + 0.55 * u)) / 128, (s.radius * (0.45 + 0.55 * u)) / 128);
  }, { additive: false, delay: s.lockAt, depth: fx.depthGround + 1 });

  at(fx, s.hitAt - 4, () => {
    const { land } = flight, r = s.radius;
    if (!land) return;
    sprite(fx, texRays(scene), land.x, land.y, WHITE, 280, (im, u) => im.setScale(((r * 3.4) / 512) * (0.5 + 0.5 * easeOut(u)), ((r * 1.7) / 512) * (0.5 + 0.5 * easeOut(u))).setAlpha((1 - u) ** 1.3));
    groundWave(fx, land.x, land.y, r * 1.5, WHITE, 460);
    groundWave(fx, land.x, land.y, r * 2, RIM, 680, { delay: 70, alpha: 0.7 });
    boulders(fx, land, full, end - s.hitAt);
    crack(fx, land.x, land.y, r * 1.05, RIM, 1700);
    // vòng bát quái đóng xuống đất, trấn cả vùng
    const { glow } = fx;
    flat(fx, texEyeRing(scene), land.x, land.y, 1500, 40, fx.depthGround + 2.2, (disc, face, u) => {
      disc.setScale(((r * 2.1) / 296) * (1.25 - 0.25 * easeOut(clamp01(u * 7))), ((r * 0.9) / 296) * (1.25 - 0.25 * easeOut(clamp01(u * 7))));
      face.setBlendMode(glow).setTint(RIM).setRotation(u * 0.7).setAlpha(0.9 * envelope(u, 0.06, 0.5));
    });
    for (const side of [-1, 1] as const) {
      rubble(fx, land.x + side * r * 0.45, land.y, 7, side, h * 0.9);
      black(fx, { x: land.x + side * r * 0.8, y: land.y }, { x: land.x + side * r * rand(0.9, 1.3), y: land.y - h * rand(0.6, 0.95) }, h * 0.022, { life: 300, forks: 3 });
    }
    for (const side of [-1, 1]) smoke(fx, land.x + side * r * 0.75, land.y + 6, 5, r * 0.7, DUST, { spread: r * 0.45, rise: r * 0.3, drift: side * r * 0.5, alpha: 0.75, life: 900, depth: land.y + r * 0.42 });
  });
  // núi tan thành đá vụn
  at(fx, s.hitAt + 400, () => {
    const { land } = flight;
    if (!land) return;
    rubble(fx, land.x, land.y - h * 0.3, 12, 0, h * 0.9);
    smoke(fx, land.x, land.y - h * 0.16, 7, s.radius * 0.6, DUST, { spread: s.radius * 0.6, rise: h * 0.2, alpha: 0.5, life: 760, depth: land.y + s.radius * 0.42 });
  });
}

/** Đá bật lên dọc vành chân núi, nghiêng ra ngoài. `k`: tỉ lệ đang vẽ của ngọn núi. */
function boulders(fx: FightFx, land: Spot, k: number, life: number): void {
  const n = 9, depth = land.y + T.dison.radius * 0.3 + 0.2;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.02 + (0.96 * (i + rand(0.3, 0.7))) / n), out = Math.cos(a), low = Math.sin(a), size = (k * rand(44, 92)) / 112;
    sprite(fx, texBoulder(fx.scene), land.x + out * ROOTS.half * k * 1.02, land.y + 8 + (ROOTS.rim + ROOTS.drop * low) * k, WHITE, life, (im, u) => {
      const up = easeOut(clamp01((u * life) / 90));
      im.setOrigin(0.5, 1).setRotation(out * 0.55 + (i % 2 ? 0.12 : -0.12)).setScale(size * (i % 3 ? 1 : -1), size * up).setAlpha(clamp01((1 - u) * 2.6));
    }, { additive: false, depth: depth + low * 0.1 });
  }
}

// ------------------------------------------------------------------ Thiên Cẩu Thực Nhật

/** Bề cao khoảng hở giữa hai hàm của tranh chó trời (px). */
const GAPE = 100;
/** Màn đêm phủ lên mọi người và cả thanh máu (4800), dưới hiệu ứng (`depthTop`). */
const NIGHT = 4820;
/** Bán kính đĩa sáng sau đầu, tính theo chiều cao tướng. */
const HALO = 0.33;
/** Pháp Tướng đang gọi chó trời: đĩa sáng sau đầu đã bay lên làm mặt trời, chó săn đã hóa chó trời. */
const callers = new WeakSet<HeroBody>();
export const eclipsing = (b: HeroBody): boolean => callers.has(b);

/**
 * Mặt trời trắng mọc, chó trời phóng lên ngoạm mất, trời tối đen chỉ còn những con mắt, rồi hai hàm răng khép ngang cả màn hình.
 * Phó tướng vẽ bản nhỏ: không phủ tối cả sân, chó trời ở Đấu trường chạy sau lưng mọi người, và chỉ có hàm răng trên từng kẻ địch.
 */
export function eclipse(fx: FightFx, c: CastFx): void {
  const { scene } = fx, { facing: f, h } = c, s = T.thucnhat, big = !fx.soft, cam = scene.cameras.main, over = big ? NIGHT + 1 : fx.depthTop - 18;
  const depth = big ? CINE_SPIRIT_DEPTH : fx.meadow ? fx.depthTop - 20 : 1;
  /** Chỗ treo mặt trời và bán kính của nó. */
  const sky = (): Spot & { r: number } => {
    const v = cam.worldView;
    if (!big) {
      // treo trên đầu; hết chỗ phía trên thì treo trước mặt, để lúc nào cũng nằm trong màn hình
      const p = feetOf(c), r = Math.min(h * 0.18, v.height * 0.07), y = p.y - h * 1.4, top = v.y + v.height * (v.height > v.width * 1.2 ? 0.34 : 0.19) + r, low = clamp01((top - y) / (h * 0.4));
      return { x: p.x + f * h * lerp(0.12, 0.8, low), y: Math.max(y, top), r };
    }
    // điện thoại cầm dọc: các bảng che gần nửa trên màn hình, nên treo thấp hơn và lệch về phía địch
    if (v.height > v.width * 1.2) return { x: v.centerX + f * v.width * 0.16, y: v.y + v.height * 0.47, r: v.width * 0.17 };
    return { x: v.centerX + f * v.width * 0.06, y: v.y + v.height * 0.31, r: Math.min(v.height * 0.14, v.width * 0.12) };
  };
  /** Chỗ hai hàm gặp nhau, bề ngang và bề cao một hàm. */
  const bite = () => {
    const v = cam.worldView, y = c.y - h * 0.3;
    return big ? { x: v.centerX, y: Math.max(v.y + v.height * 0.42, Math.min(v.y + v.height * 0.66, y)), w: v.width * 1.25, tall: v.height * 0.6 } : { x: c.toX, y: c.toY - h * 0.2, w: 520, tall: 0 };
  };

  const { body } = c;
  if (body) {
    callers.add(body);
    // Trận bị xoá giữa chừng (Chơi lại) thì dấu này cũng mất theo.
    fx.add([], s.burstAt + 180, () => {}, 0, () => callers.delete(body));
  }
  if (big) {
    // trời tối: một lớp sau lưng tướng, một lớp phủ cả tướng khi mặt trời đã mất
    for (const [d, dark, from] of [[depth - 0.5, 0.96, s.biteAt], [NIGHT, 0.9, s.darkAt - 40]] as const) {
      const night = scene.add.rectangle(0, 0, 10, 10, INK).setDepth(d), life = s.burstAt + 110 - from, top = fx.reduced ? dark * 0.8 : dark;
      fx.add([night], life, (u) => {
        const v = cam.worldView, t = from + u * life;
        night.setPosition(v.centerX, v.centerY).setSize(v.width * 1.2, v.height * 1.2).setOrigin(0.5).setAlpha(top * clamp01((t - from) / 90) * clamp01((s.burstAt + 110 - t) / 110));
      }, from);
    }
  } else dim(fx, INK, 0.8, s.burstAt + 200);

  // đĩa sáng sau đầu rời lưng bay lên theo mũi đao, thành mặt trời
  const p0 = feetOf(c);
  implode(fx, p0.x + f * h * 0.3, p0.y - h * 1.25, h * 0.4, s.sunAt, [WHITE, RIM], 12);
  at(fx, s.sunAt - 60, () => streak(fx, { x: p0.x + f * h * 0.36, y: p0.y - h * 1.3 }, sky(), h * 0.16, 300, { draw: 90, depth: depth + 0.4 }));
  const shine = s.biteAt + 20;
  for (const [key, size, a, spin] of [[texRays(scene), 5.4, 0.34, 0.5], [texSun(scene), 512 / (2 * DISC), 1, 0]] as const) {
    sprite(fx, key, 0, 0, WHITE, shine, (im, u) => {
      const t = u * shine, q = sky(), back = brow(c, f, h), up = ease(clamp01((t - s.sunAt) / (s.leapAt - s.sunAt - 60))), gulp = easeIn(clamp01((t - s.biteAt + 90) / 90));
      const k = ((lerp(h * HALO, q.r, up) * 2 * size) / 512) * (1 + 0.02 * Math.sin(t * 0.03)) * (1 - 0.6 * gulp);
      im.setPosition(lerp(back.x, q.x, up), lerp(back.y, q.y, up) - Math.sin(up * Math.PI) * q.r * 0.5).setScale(k).setRotation(spin * u).setAlpha(a * clamp01(t / (spin ? 300 : 50)));
    }, { additive: !!spin, depth: depth + (spin ? 0.05 : 0.1) });
  }

  // chó trời: phóng từ sau lưng chủ, lớn dần tới lúc cả cái đầu trùm lấy mặt trời
  const leap = s.biteAt - s.leapAt, gone = s.darkAt + 110 - s.leapAt, from = { x: p0.x - f * h * 0.7, y: p0.y - h * 0.2 };
  const pose = (t: number) => {
    const u = clamp01(t / leap), e = u ** 1.5, q = sky(), k1 = (q.r * (big ? 2.7 : 2.2)) / GAPE, bend = { x: lerp(from.x, q.x, 0.3), y: Math.min(from.y, q.y) - q.r * 0.6 };
    return { x: lerp(lerp(from.x, bend.x, e), lerp(bend.x, q.x, e), e), y: lerp(lerp(from.y, bend.y, e), lerp(bend.y, q.y, e), e), k: lerp((h * 0.5) / 512, k1, e), a: f * lerp(-0.85, -0.06, e) };
  };
  let trail = 0;
  drawn(fx, 'thiencau', from.x, from.y, gone, (im, u) => {
    const t = u * gone, q = pose(t), shut = t >= leap, chomp = shut ? 1 + 0.07 * (1 - clamp01((t - leap) / 90)) : 1, lit = shut ? 1 - clamp01((t - leap - 30) / (s.darkAt - s.biteAt)) : 1, g = Math.round(40 + 215 * lit);
    im.setFrame(shut ? 1 : 0).setPosition(q.x, q.y).setRotation(q.a).setScale(f * q.k * chomp, q.k / chomp).setTint((g << 16) | (g << 8) | g).setAlpha(clamp01(t / 50) * clamp01((gone - t) / 90));
    if (t < trail || shut || fx.reduced) return;
    trail = t + 40;
    drawn(fx, 'thiencau', q.x, q.y, 170, (g2, v) => g2.setRotation(q.a).setScale(f * q.k, q.k).setAlpha(0.2 * (1 - v)), { glow: true, depth: depth + 0.15 });
  }, { delay: s.leapAt, depth: depth + 0.2 });
  at(fx, s.leapAt, () => {
    groundWave(fx, from.x, p0.y, h * 0.8, RIM, 420, { depth: depth - 0.2 });
    smoke(fx, from.x, p0.y, 5, h * 0.4, INK, { spread: h * 0.4, rise: h * 0.5, alpha: 0.8, life: 620, depth: depth + 0.1 });
  });
  at(fx, s.biteAt, () => {
    const q = sky();
    sprite(fx, texWave(scene), q.x, q.y, WHITE, 420, (im, u) => im.setScale(((q.r * 2) / 512) * (0.8 + 4 * easeOut(u))).setAlpha(0.9 * (1 - u)), { depth: over });
    for (let i = 0; i < (big ? 5 : 3); i++) {
      const a = rand(0, Math.PI * 2);
      streak(fx, { x: q.x + Math.cos(a) * q.r * 0.4, y: q.y + Math.sin(a) * q.r * 0.4 }, { x: q.x + Math.cos(a) * q.r * rand(2, 3.4), y: q.y + Math.sin(a) * q.r * rand(2, 3.4) }, q.r * 0.34, 240, { draw: 50, depth: over });
    }
  });

  // vành nhật thực treo giữa trời đen
  const hang = s.burstAt + 620 - s.darkAt;
  sprite(fx, texEclipse(scene), 0, 0, WHITE, hang, (im, u) => {
    const t = u * hang, q = sky();
    im.setPosition(q.x, q.y).setScale((q.r / DISC) * (1.25 - 0.25 * easeOut(clamp01(t / 140)) + 0.015 * Math.sin(t * 0.02))).setAlpha(clamp01(t / 70) * clamp01((hang - t) / 380));
  }, { additive: false, delay: s.darkAt, depth: over });
  if (big) stares(fx, c, sky(), over + 0.2);

  // hai hàm răng khép lại
  const close = s.burstAt + 230 - s.jawAt;
  if (big) for (const side of [1, -1] as const) {
    const im = scene.add.image(0, 0, texFangs(scene)).setOrigin(0.5, side > 0 ? 0 : 1).setFlipY(side < 0).setDepth(fx.depthTop + (side > 0 ? 6.1 : 6));
    fx.add([im], close, (u) => {
      const t = u * close, z = bite(), shut = s.burstAt - s.jawAt, away = clamp01((t - shut) / (close - shut));
      const gap = t < shut ? z.tall * lerp(0.6, 0, clamp01((t - 30) / (shut - 50)) ** 2.6) : z.tall * 0.6 * easeIn(away), wide = (z.w / 1024) * 1.32;
      // hàm dưới lệch hai răng để răng nanh cài vào nhau
      im.setPosition(z.x + (side < 0 ? (wide * 1024 * 2) / 13 : 0), z.y - side * (z.tall * 0.7 + gap)).setScale(wide, z.tall / 384).setAlpha(clamp01(t / 40) * (1 - away));
    }, s.jawAt);
  }

  at(fx, s.burstAt - 4, () => {
    const z = bite(), v = cam.worldView, unit = big ? v.height : h * 1.5, ground = big ? c.y : c.toY;
    flash(fx, 0xf2eeff, 140, 40);
    streak(fx, { x: z.x - z.w * 0.55, y: z.y }, { x: z.x + z.w * 0.55, y: z.y }, unit * 0.13, 460, { draw: 0, depth: fx.depthTop + 7 });
    for (const [key, k, a] of [[texRays(scene), 2.6, 1], [texWave(scene), 2, 0.9]] as const) sprite(fx, key, z.x, z.y, WHITE, 420, (im, u) => im.setScale((unit / 512) * k * (0.35 + 0.65 * easeOut(u)), (unit / 512) * k * 0.62 * (0.35 + 0.65 * easeOut(u))).setAlpha(a * (1 - u) ** 1.3), { depth: fx.depthTop + 6.5 });
    // màn đêm vỡ thành mảnh
    for (const up of [-1, 1]) for (const side of [-0.3, 0, 0.3]) sparks(fx, z.x + side * z.w, z.y, big ? 7 : 3, unit * 1.7, [WHITE], { tex: texShard(scene), tumble: true, additive: false, angle: up * (Math.PI / 2), spread: 1.1, gravity: unit * 1.2, life: 700, size: unit / 1700, depth: fx.depthTop + 6.8 });
    smoke(fx, z.x, z.y, 7, unit * 0.24, INK, { spread: z.w * 0.4, rise: unit * 0.22, alpha: 0.6, life: 760, depth: fx.depthTop + 5 });
    motes(fx, z.x, ground, big ? 18 : 6, z.w * 0.4, unit * 0.3, [WHITE, RIM], { life: 1300, size: unit / 620, delay: 140 });
    groundWave(fx, z.x, ground, big ? s.radius : 420, RIM, 620);
  });
}

/** Trong bóng tối: những cặp mắt thú mở ra rải rác, và con mắt thứ ba của chủ. */
function stares(fx: FightFx, c: CastFx, sun: Spot & { r: number }, depth: number): void {
  const { scene } = fx, v = scene.cameras.main.worldView, s = T.thucnhat, life = s.jawAt + 30 - s.eyesAt, me = feetOf(c), placed: Spot[] = [{ x: sun.x, y: sun.y }, { x: me.x, y: me.y - c.h * 0.8 }];
  const n = Math.max(3, qty(fx, 9));
  for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
    const q = { x: v.x + v.width * rand(0.07, 0.93), y: v.y + v.height * rand(0.16, 0.84) }, far = sun.r * 1.9;
    if (placed.some((o) => Math.hypot(o.x - q.x, (o.y - q.y) * 1.5) < far)) continue;
    placed.push(q);
    const k = ((v.height * rand(0.14, 0.32)) / 256) * (i ? 1 : 1.5), wait = i * 24, tilt = rand(-0.12, 0.12);
    sprite(fx, texStare(scene), q.x, q.y, WHITE, life - wait, (im, u) => {
      const t = u * (life - wait);
      im.setRotation(tilt).setScale(k, k * easeOut(clamp01(t / 80)) * clamp01((life - wait - t) / 40)).setAlpha(1);
    }, { additive: false, delay: s.eyesAt + wait, depth });
    i++;
  }
  const from = s.darkAt + 60, all = s.burstAt - from;
  for (const [key, w, tall, tint] of [['fx-glow', 0.5, 0, EYE_GLOW], [texLine(scene), 0.2, 0.05, WHITE]] as const) sprite(fx, key, me.x, me.y, tint, all, (im, u) => {
    const q = brow(c, c.facing, c.h), k = 1 + 0.1 * Math.sin(u * 30);
    im.setPosition(q.x, q.y).setAlpha(clamp01(u * 8) * clamp01((1 - u) * 8));
    if (tall) im.setRotation(Math.PI / 2).setScale((c.h * w * k) / 1024, (c.h * tall) / 64);
    else im.setScale((c.h * w * k) / 128);
  }, { additive: !tall, delay: from, depth: depth + 0.1 });
}

// ------------------------------------------------------------------ Vạn Pháp Bất Xâm

const warding = new WeakSet<object>();
/** Đòn quá nặng bị chặn bớt: vòng bát quái loé trước ngực. */
export function ward(fx: FightFx, c: CueFx): void {
  const key = keyOf(fx, c);
  if (warding.has(key)) return;
  warding.add(key);
  at(fx, 420, () => warding.delete(key));
  sprite(fx, texEyeRing(fx.scene), c.x, c.y, WHITE, 420, (im, u) => {
    const p = feetOf(c);
    im.setPosition(p.x, p.y - c.h * 0.55).setRotation(u * 0.8).setScale(((c.h * 0.9) / 320) * (0.6 + 0.4 * easeOut(u))).setAlpha(0.95 * (1 - u) ** 1.2);
  });
}

// ------------------------------------------------------------------ Phong Thần Bảng

/** Cuộn bảng bên vai: `until` là lúc cuộn lại, `wrote` là lúc vừa ghi thêm một tên. */
interface Board { im: Image; glow: Image; h: number; now: number; until: number; wrote: number }
const boards = new WeakMap<object, Board>();

/** Kẻ vừa gục hoá thành một dải sáng bay về bảng. Bảng mở ra, ghi tên, một lúc sau thì cuộn lại. */
export function enroll(fx: FightFx, c: CueFx): void {
  const key = keyOf(fx, c), { h } = c, side = (): Facing => (live(c.body) && c.body.scaleX < 0 ? -1 : 1);
  const place = (): Spot => { const p = feetOf({ x: c.toX, y: c.toY, body: c.body }); return { x: p.x - side() * h * 0.6, y: p.y - h * 1.08 }; };
  let b = boards.get(key);
  if (!b?.im.active) {
    const made: Board = { im: fx.scene.add.image(0, 0, texScroll(fx.scene)), glow: fx.scene.add.image(0, 0, 'fx-glow').setTint(RIM).setBlendMode(fx.glow), h, now: 0, until: -1, wrote: -1e9 };
    let open = 0;
    b = made;
    boards.set(key, made);
    fx.add([made.im, made.glow], 3_600_000, (_u, now) => {
      if (made.until < 0) made.until = now + 1500;
      made.now = now;
      open += ((now < made.until && (!c.body || live(c.body)) ? 1 : 0) - open) * 0.16;
      const q = place(), k = (made.h * 0.34) / 256, lit = clamp01(1 - (now - made.wrote) / 360), depth = (live(c.body) ? c.body.depth : q.y) + 0.3;
      made.im.setVisible(open > 0.03).setPosition(q.x, q.y + Math.sin(now * 0.004) * 3).setScale(k, k * open).setDepth(depth);
      made.glow.setVisible(lit > 0 && open > 0.03).setPosition(q.x, q.y).setScale((made.h * 0.6) / 128).setAlpha(0.9 * lit).setDepth(depth + 0.1);
    });
  }
  b.h = h;
  if (b.until > 0) b.until = b.now + 1500;
  const board = b, from = { x: c.x, y: c.y - h * 0.2 };
  // Tướng vẫn đi, nên dải sáng nhắm theo chỗ cuộn bảng đang treo.
  if (fx.load < 340) ribbon(fx, (t) => {
    const to = place(), bend = { x: lerp(from.x, to.x, 0.4), y: Math.min(from.y, to.y) - h * 0.35 };
    return { x: lerp(lerp(from.x, bend.x, t), lerp(bend.x, to.x, t), t), y: lerp(lerp(from.y, bend.y, t), lerp(bend.y, to.y, t), t) };
  }, h * 0.055, RIM, 480, { tail: 0.4 });
  at(fx, 330, () => { board.wrote = board.now; });
}

// ------------------------------------------------------------------ Âm Dương Luân Chuyển

/** Đĩa sáng sau đầu: mặt trời ở pha Dương, nhật thực ở pha Âm. `pop` nảy lên mỗi lần đổi pha. */
interface Disc { im: Image; glow: Image; yang: boolean; giant: boolean; grown: number; pop: number; h: number; seen: number }
const discs = new WeakMap<HeroBody, Disc>();

export function halo(fx: FightFx, { body, h, t, giant = false, yang = false }: FrameFx): void {
  let d = discs.get(body);
  if (!d?.im.active) {
    if (!giant) return;
    const made: Disc = { im: fx.scene.add.image(body.x, body.y, texSun(fx.scene)).setAlpha(0), glow: fx.scene.add.image(body.x, body.y, 'fx-glow').setTint(RIM).setBlendMode(fx.glow).setAlpha(0), yang, giant, grown: 0, pop: 0, h, seen: t };
    texEclipse(fx.scene);
    d = made;
    discs.set(body, made);
    fx.add([made.im, made.glow], 3_600_000, (_u, now) => {
      // lúc gọi chó trời, đĩa sáng đã bay lên làm mặt trời
      const on = live(body) && Math.abs(now - made.seen) < 160, up = on && eclipsing(body);
      made.grown = up ? 0 : made.grown + ((on && made.giant ? 1 : 0) - made.grown) * 0.1;
      made.pop *= 0.9;
      const g = on && made.grown > 0.02 ? made.grown * body.alpha : 0;
      made.im.setVisible(g > 0);
      made.glow.setVisible(g > 0);
      if (!g) return;
      const q = brow({ x: body.x, y: body.y, body }, body.scaleX < 0 ? -1 : 1, made.h), k = ((made.h * HALO) / DISC) * (0.4 + 0.6 * made.grown) * (1 + 0.4 * made.pop + 0.015 * Math.sin(now * 0.005));
      made.im.setPosition(q.x, q.y).setDepth(body.depth - 0.5).setScale(k).setRotation(now * 0.00025).setAlpha(0.96 * g);
      made.glow.setPosition(q.x, q.y).setDepth(body.depth - 0.52).setScale((made.h * (made.yang ? 1.7 : 1.1)) / 128).setAlpha((made.yang ? 0.6 : 0.3) * g);
    });
  }
  if (giant && (d.yang !== yang || !d.giant)) {
    d.im.setTexture((yang ? texSun : texEclipse)(fx.scene));
    if (d.giant) turn(fx, body, h);
    d.pop = 1;
  }
  if (giant) d.yang = yang;
  d.giant = giant;
  d.h = h;
  d.seen = t;
}

/** Vừa đổi pha: một vòng sáng bung ra sau lưng, vài chiếc lông rơi. */
function turn(fx: FightFx, body: HeroBody, h: number): void {
  const q = brow({ x: body.x, y: body.y, body }, body.scaleX < 0 ? -1 : 1, h);
  sprite(fx, texWave(fx.scene), q.x, q.y, WHITE, 520, (im, u) => im.setScale((h / 512) * (0.5 + 1.3 * easeOut(u))).setAlpha(0.75 * (1 - u)), { depth: body.depth - 0.45 });
  if (!fx.reduced) feathers(fx, q.x, q.y + h * 0.2, 4, h * 0.6, { depth: body.depth + 0.3 });
}

// ------------------------------------------------------------------ trúng đòn

/** Loại đòn vừa trúng, chung cho Đấu trường và các sân nhìn từ xa. */
export type FormHit = 'sweep' | 'chop' | 'shock' | 'bind' | 'yank' | 'crush' | 'bite' | 'devour';

/** Chiêu 1 đã tới lúc giật xích về; và chỗ đòn nuốt vừa trúng ở khung hình này. */
const yanking = new WeakSet<FightFx>();
const bitten = new WeakMap<FightFx, string>();

/** `swung`: sân nhìn từ xa không báo lúc vung đao, nên nhát đầu trúng phải tự vẽ lưỡi đao. */
export function hit(fx: FightFx, e: HitFx, kind: FormHit, swung = false): void {
  const { x, y, groundY, facing: f, h } = e, r = Math.min(h * 0.45, e.targetH * 0.9), busy = fx.load > 340;
  let move = kind;
  if (!e.arena) {
    // Ở đó mỗi chiêu chỉ có một tên đòn: lần trúng sau của xích là cú giật, trúng hai lần cùng lúc là bị nuốt.
    const spot = `${fx.scene.game.loop.frame}:${Math.round(x)}:${Math.round(y)}`;
    if (move === 'bind' && yanking.has(fx)) move = 'yank';
    else if (move === 'bite' && bitten.get(fx) === spot) move = 'devour';
    else if (move === 'chop' && !swung) move = 'shock';
    if (move === 'bite') bitten.set(fx, spot);
  }
  if (swung && e.from) {
    if (move === 'chop') chop(fx, e.from, { x, y: groundY }, f, h, 0);
    else sweep(fx, e.from, f, h);
  }
  if (move === 'bite') return void clamp(fx, x, y, r * 2.1, busy);
  if (move === 'devour') return swallow(fx, x, y, h);
  if (move === 'crush') {
    if (!busy) rubble(fx, x, groundY, 4, f, h * 0.7);
    sparks(fx, x, groundY, 3, h * 1.6, [WHITE, RIM], { angle: -Math.PI / 2, spread: 0.9, gravity: h * 3, life: 360, size: h / 200 });
    return;
  }
  if (move === 'bind') {
    sprite(fx, texRays(fx.scene), x, y, WHITE, 200, (im, u) => im.setRotation(u).setScale((r / 256) * (1 - 0.5 * easeOut(u))).setAlpha(0.9 * (1 - u)));
    sparks(fx, x, y, 4, h * 1.3, [WHITE, RIM], { angle: 0, spread: Math.PI, gravity: h * 2, life: 260, size: h / 240 });
    return;
  }
  if (move === 'yank') {
    impact(fx, x, y, r, RIM);
    if (!busy) black(fx, { x: x + f * r * 0.5, y: groundY }, { x: x - f * r * 0.4, y: y - r * 0.9 }, h * 0.018, { life: 260 });
    return;
  }
  if (move === 'shock') {
    streak(fx, { x, y: groundY }, { x: x + f * r * 0.1, y: y - r * 0.7 }, h * 0.12, 260, { draw: 40 });
    if (!busy) rubble(fx, x, groundY, 2, f, h * 0.6);
    return;
  }
  // quét và bổ: một vệt dài theo hướng lưỡi đao
  const a = move === 'chop' ? 1.15 : -0.22 + rand(-0.12, 0.12), k = r * (e.crit ? 1.5 : 1.15);
  streak(fx, { x: x - f * Math.cos(a) * k, y: y - Math.sin(a) * k }, { x: x + f * Math.cos(a) * k, y: y + Math.sin(a) * k }, h * 0.12, 230, { draw: 34 });
  sparks(fx, x, y, e.crit ? 6 : 3, h * 1.5, [WHITE, RIM], { angle: f > 0 ? 0 : Math.PI, spread: 0.6, gravity: h * 2, life: 300, size: h / 240 });
  if (e.crit && !busy) black(fx, { x, y: y + r * 0.6 }, { x: x + f * r * 0.5, y: y - r }, h * 0.016, { life: 220 });
}

/** Hàm răng Thiên Cẩu ngoạm lên từng kẻ. */
function clamp(fx: FightFx, x: number, y: number, wide: number, busy: boolean): void {
  const k = wide / MAW.w;
  if (!busy) at(fx, 60, () => impact(fx, x, y, wide * 0.9, RIM, { depth: fx.depthTop + 8 }));
  for (const side of [1, -1] as const) sprite(fx, texMaw(fx.scene), x, y, WHITE, 480, (im, u) => {
    const gap = 60 * (1 - easeOut(clamp01(u * 7))) + 70 * easeIn(clamp01((u - 0.5) / 0.5));
    // hàm dưới hẹp hơn để răng nanh hai hàm không đè lên nhau
    im.setOrigin(0.5, side > 0 ? MAW.seam / MAW.h : 1 - MAW.seam / MAW.h).setFlipY(side < 0).setScale(k * (side > 0 ? 1 : 0.72), k).setPosition(x, y - side * gap * k).setAlpha(clamp01((1 - u) * 2.6));
  }, { additive: false, depth: fx.depthTop + 8.5 + side * 0.1 });
}

/** Bị nuốt: thân tan thành mảnh đen, hút ngược lên trời. */
function swallow(fx: FightFx, x: number, y: number, h: number): void {
  implode(fx, x, y, h * 0.4, 220, [WHITE, RIM], 12, { depth: fx.depthTop + 8 });
  sparks(fx, x, y, 7, h * 2.2, [WHITE], { tex: texShard(fx.scene), tumble: true, additive: false, angle: -Math.PI / 2, spread: 0.5, gravity: -h * 1.2, life: 760, size: h / 420, depth: fx.depthTop + 8 });
  smoke(fx, x, y, 5, h * 0.3, INK, { spread: h * 0.16, rise: h * 1.1, alpha: 0.85, life: 820, depth: fx.depthTop + 7.5 });
}
