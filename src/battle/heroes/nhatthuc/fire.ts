/**
 * Nét vẽ riêng của La Hầu: vết chém đen viền nhật hoa, vụ nổ mặt trời, cột lửa, sao băng, đất cháy sém.
 * Chạy theo đồng hồ của FightFx như mọi hiệu ứng khác. Tranh lửa đã có nền trong nên vẽ đè lên cỏ vẫn đúng màu;
 * lớp cộng sáng chỉ thêm quầng.
 */
import Phaser from 'phaser';
import type { FightFx } from '../../FightFx';
import { clamp01, easeIn, easeOut, envelope, flatly, groundWave, qty, rand, sprite, type LayerOpts } from '../../vfx/kit';
import { texSlash } from '../../vfx/textures';
import { BLAST_KEY, CORONA, CORONA_KEY, FIRE_H, FIRE_KEY, FIRE_R, fireFrame, FIST, FIST_KEY, FIST_TALL, HUE, PATCH, PATCH_KEY, SHARDS, SOL, SUN_KEY, SUN_R, texMoon, texScorch, texShard, type FireShape, type SunFace } from './art';

export interface PaintOpts {
  delay?: number;
  depth?: number;
  alpha?: number;
  /** Độ sáng của quầng cộng thêm, 0 là bỏ quầng. */
  glow?: number;
  life?: number;
}

type Img = Phaser.GameObjects.Image;
const ADD = Phaser.BlendModes.ADD;
/** Mặt đất nhìn nghiêng trên sân làng dẹt chừng này. */
export const GROUND = 0.5625;

/** Sân đã đông hoặc bật Giảm hiệu ứng thì bỏ quầng. */
const halo = (fx: FightFx, k: number) => (fx.reduced || fx.load > 340 ? 0 : k);

/** Lửa nửa trong trên cỏ ngả xanh nhợt, nhuộm màu này thì ra lại màu lửa. */
export const ON_GRASS = 0xff9c4c;

/** Vòng sóng lửa loang trên đất. Trên cỏ thì vẽ đè: cộng sáng vào màu cỏ ra xanh chanh. */
export function wave(fx: FightFx, x: number, y: number, radius: number, tint: number, life: number, o: LayerOpts & { squash?: number } = {}): void {
  flatly(fx, fx.flat || fx.meadow, () => groundWave(fx, x, y, radius, fx.meadow && tint !== HUE.fire ? ON_GRASS : tint, life, o));
}

/** Vẽ một khung tranh kèm lớp quầng cộng sáng. `step` tự đặt chỗ, cỡ, độ mờ, khung. */
export function layered(fx: FightFx, key: string, frame: string | number, x: number, y: number, origin: readonly [number, number], step: (im: Img, u: number) => void, o: PaintOpts = {}): void {
  if (!fx.scene.textures.exists(key)) return;
  const glow = halo(fx, o.glow ?? 0.4);
  const depth = o.depth ?? fx.depthTop;
  const list: Img[] = [];
  for (let i = 0; i < (glow > 0 ? 2 : 1); i++) {
    const im = fx.scene.add.image(x, y, key, frame).setOrigin(...origin).setDepth(depth + i * 0.05);
    if (i) im.setBlendMode(ADD);
    list.push(im);
  }
  fx.add(list, o.life ?? 480, (u) => list.forEach((im, i) => {
    step(im, u);
    im.setAlpha(im.alpha * (o.alpha ?? 1) * (i ? glow : 1));
  }), o.delay ?? 0);
}

/** Một hình trong tấm lửa. */
export function paint(fx: FightFx, name: FireShape, x: number, y: number, step: (im: Img, u: number) => void, o: PaintOpts = {}): void {
  const f = fireFrame(fx.scene, name);
  if (f) layered(fx, FIRE_KEY, f.frame, x, y, [f.ox, f.oy], step, o);
}

/** Một mặt trời vẽ tay. `step` đặt bán kính đĩa bằng `im.setScale(r / SUN_R)`. */
export function disc(fx: FightFx, face: SunFace, x: number, y: number, step: (im: Img, u: number) => void, o: PaintOpts = {}): void {
  layered(fx, SUN_KEY, SOL[face], x, y, [0.5, 0.5], step, { glow: 0.35, ...o });
}

/**
 * Nhật thực giữa vụ nổ: đĩa đen viền lửa bật ra, treo một nhịp rồi sập vào một điểm. Đừng cho nó mờ đi: đĩa đen nửa trong trông như bong bóng.
 * `from`: cỡ lúc đầu, để nối tiếp một mặt trời đang có sẵn ở đó.
 */
export function eclipse(fx: FightFx, x: number, y: number, r: number, o: PaintOpts & { from?: number; spin?: number } = {}): void {
  const { from = 0, spin = 1.2, life = 520 } = o;
  disc(fx, 'black', x, y, (im, u) => {
    const open = from + (1 - from) * easeOut(clamp01(u * 5)), hold = clamp01(u / 0.66), shut = easeIn(clamp01((u - 0.66) / 0.34));
    im.setRotation(u * spin).setScale((r / SUN_R) * open * (1 + 0.14 * Math.sin(Math.PI * hold)) * (1 - shut)).setAlpha(1);
  }, { ...o, life });
}

/** Một nắm đấm lửa, đốt tay nằm đúng chỗ `step` đặt. Lửa quanh tay đổi hai khung qua lại. `night`: tay đen. */
export function knuckles(fx: FightFx, night: boolean, x: number, y: number, step: (im: Img, u: number) => void, o: PaintOpts = {}): void {
  const life = o.life ?? 480, first = night ? 2 : 0;
  layered(fx, FIST_KEY, first, x, y, [FIST.x, FIST.y], (im, u) => step(im.setFrame(first + (Math.floor((u * life) / 52) % 2)), u), { glow: 0.3, ...o });
}

/** Quay nắm đấm về hướng `turn` (radian), bề cao nắm tay `tall` px. Quay sang trái thì lật lại để ngón tay không lộn ngược. */
export const aimFist = (im: Img, turn: number, tall: number, stretch = 1): Img => im.setRotation(turn).setScale((tall / FIST_TALL) * stretch, (tall / FIST_TALL) * (Math.cos(turn) < -0.01 ? -1 : 1));

export interface CutOpts extends PaintOpts {
  /** Ép dẹt theo mặt đất; 1 là lưỡi chém dựng đứng trước mặt người xem. */
  flat?: number;
  /** Quét thêm bao nhiêu radian trước khi dừng ở `angle`. */
  sweep?: number;
}

/**
 * Vết chém nhật thực quanh tâm (x, y): lõi đen, rìa là lửa. `angle` là hướng trên mặt đất chưa ép dẹt, `side` là chiều quét.
 * Lưỡi mở dần theo chiều quét rồi tan từ gốc ra mũi.
 */
export function cut(fx: FightFx, x: number, y: number, r: number, angle: number, side: 1 | -1, o: CutOpts = {}): void {
  const f = fireFrame(fx.scene, 'crescent');
  if (!f) return;
  const { flat = GROUND, sweep = 1.25, life = 330 } = o;
  const plane = fx.scene.add.container(x, y).setScale(1, flat).setDepth(o.depth ?? y + Math.sin(angle) * r * flat * 0.6 + 6);
  const dark = fx.scene.add.image(0, 0, texSlash(fx.scene)).setTint(HUE.dark);
  const fire = fx.scene.add.image(0, 0, FIRE_KEY, f.frame).setOrigin(f.ox, f.oy);
  const glow = halo(fx, o.glow ?? 0.55);
  const parts: Img[] = [dark, fire];
  if (glow) parts.push(fx.scene.add.image(0, 0, FIRE_KEY, f.frame).setOrigin(f.ox, f.oy).setBlendMode(ADD));
  plane.add(parts);
  fx.add([plane], life, (u) => {
    const e = easeOut(clamp01(u / 0.5));
    const fade = 1 - easeIn(clamp01((u - 0.42) / 0.58));
    const turn = angle - side * sweep * (1 - e);
    const grow = 0.88 + 0.16 * easeOut(u);
    dark.setRotation(turn).setScale((r / 234) * grow * 0.97, side * (r / 234) * grow * (0.5 + 0.62 * e)).setAlpha(0.86 * fade * (o.alpha ?? 1));
    for (const im of parts.slice(1)) im.setRotation(turn).setScale((r / FIRE_R.crescent) * grow, side * (r / FIRE_R.crescent) * grow * (0.36 + 0.62 * e)).setAlpha(fade * (o.alpha ?? 1) * (im === fire ? 1 : glow));
  }, o.delay ?? 0);
}

/** Vết cháy cong để lại trên cỏ sau nhát chém. `depth`: lớp đất của sân (boss trên sân làng dùng mặc định). */
export function scar(fx: FightFx, x: number, y: number, r: number, angle: number, life = 2400, delay = 0, depth = 1.32): void {
  const plane = fx.scene.add.container(x, y).setScale(1, GROUND).setDepth(depth);
  const key = texSlash(fx.scene);
  const burnt = fx.scene.add.image(0, 0, key).setTint(0x0d0508).setRotation(angle).setScale((r / 234) * 0.98, (r / 234) * 1.1);
  const ember = fx.scene.add.image(0, 0, key).setTint(HUE.fire).setRotation(angle).setScale(r / 234, (r / 234) * 1.1).setBlendMode(ADD);
  plane.add([burnt, ember]);
  fx.add([plane], life, (u) => {
    burnt.setAlpha(0.62 * clamp01((1 - u) / 0.5));
    ember.setAlpha(0.8 * clamp01(1 - u * 2.6));
  }, delay);
}

/** Đất cháy sém tròn. */
export function scorch(fx: FightFx, x: number, y: number, r: number, life = 2600, delay = 0, depth = 1.3): void {
  const im = fx.scene.add.image(x, y, texScorch(fx.scene)).setTint(0x0d0508).setDepth(depth).setScale(r / 150, (r / 150) * GROUND);
  fx.add([im], life, (u) => im.setAlpha(0.66 * clamp01((1 - u) / 0.45)), delay);
}

/** Mặt đất vỡ ra tới bán kính `r` px: đá bật lên, dung nham sáng rực trong khe rồi nguội dần. */
export function crater(fx: FightFx, x: number, y: number, r: number, life = 2600, delay = 0, depth = 1.34): void {
  if (!fx.scene.textures.exists(PATCH_KEY)) return;
  const k = r / PATCH.r;
  const turn = Math.random() * 6;
  const [rock, lava] = [0, 1].map(() => fx.scene.add.image(0, 0, PATCH_KEY).setRotation(turn));
  lava.setBlendMode(ADD);
  const plane = fx.scene.add.container(x, y, [rock, lava]).setScale(1, GROUND).setDepth(depth);
  fx.add([plane], life, (u) => {
    const t = (u * life) / 1000;
    const s = k * (0.55 + 0.45 * easeOut(clamp01(t / 0.13)));
    // Nguội dần: đá và khe cùng sẫm lại trước khi tan vào cỏ.
    const cool = Math.round(255 - 150 * clamp01((u - 0.25) / 0.6));
    rock.setScale(s).setAlpha(clamp01((1 - u) / 0.4)).setTint((cool << 16) | (Math.round(cool * 0.9) << 8) | Math.round(cool * 0.86));
    lava.setScale(s).setAlpha(0.95 * clamp01(1 - t / 1.5) * clamp01((1 - u) / 0.4));
  }, delay);
}

/** Vụ nổ mặt trời tám khung, rộng `size` px. */
export function blast(fx: FightFx, x: number, y: number, size: number, o: PaintOpts & { from?: number } = {}): void {
  if (!fx.scene.textures.exists(BLAST_KEY)) return;
  const { from = 0, life = 640 } = o;
  const glow = halo(fx, o.glow ?? 0.5);
  const list: Img[] = [];
  const turn = rand(-0.5, 0.5);
  for (let i = 0; i < (glow ? 2 : 1); i++) {
    const im = fx.scene.add.image(x, y, BLAST_KEY, from).setDepth((o.depth ?? fx.depthTop + 6) + i * 0.05).setRotation(turn);
    if (i) im.setBlendMode(ADD);
    list.push(im);
  }
  fx.add(list, life, (u) => {
    // Khung nổ sáng nhất chỉ đứng một nhịp ngắn, phần tàn lâu hơn.
    const n = Math.min(7, from + Math.floor((8 - from) * (u < 0.35 ? u * 1.3 : 0.455 + (u - 0.35) * 0.838)));
    list.forEach((im, i) => im.setFrame(n).setScale((size / 400) * (0.86 + 0.34 * easeOut(u))).setAlpha((o.alpha ?? 1) * (i ? glow * (1 - u) : clamp01((1 - u) * 3))));
  }, o.delay ?? 0);
}

/** Cột lửa phun lên từ đất, cao `tall` px. */
export function geyser(fx: FightFx, x: number, y: number, tall: number, o: PaintOpts = {}): void {
  const k = tall / FIRE_H.pillar;
  const flip = Math.random() < 0.5 ? -1 : 1;
  const wide = rand(0.8, 1.15);
  const ph = Math.random() * 6;
  paint(fx, 'pillar', x, y, (im, u) => {
    const up = easeOut(clamp01(u / 0.24));
    im.setScale(flip * k * wide * (0.6 + 0.4 * up) * (1 - 0.35 * easeIn(u)), k * up * (1 + 0.05 * Math.sin(u * 24 + ph)));
    im.setRotation(0.03 * Math.sin(u * 13 + ph)).setAlpha(clamp01((1 - u) * 2.6));
  }, { life: 620, depth: y + 3, ...o });
}

/** Vòng lửa lan trên đất tới bán kính `r` px. */
export function blaze(fx: FightFx, x: number, y: number, r: number, o: PaintOpts & { from?: number; thin?: boolean } = {}): void {
  const flip = Math.random() < 0.5 ? -1 : 1;
  paint(fx, o.thin ? 'halo' : 'ring', x, y, (im, u) => {
    const k = (r / FIRE_R.ring) * ((o.from ?? 0.22) + (1 - (o.from ?? 0.22)) * easeOut(u));
    im.setScale(flip * k, k).setAlpha(envelope(u, 0.06, 0.6));
  }, { life: 520, depth: 1.6, ...o });
}

/** Sao băng rơi xiên xuống (x, y) đúng lúc hết `ms`. */
export function meteor(fx: FightFx, x: number, y: number, size: number, ms: number, delay = 0): void {
  const slant = rand(-0.34, 0.34);
  const far = 760;
  paint(fx, 'meteor', x, y, (im, u) => {
    const left = (1 - easeIn(u) * 0.55 - u * 0.45) * far;
    im.setPosition(x + Math.sin(slant) * left, y - Math.cos(slant) * left).setRotation(slant).setScale(size / 200).setAlpha(clamp01(u * 5));
  }, { life: ms, delay, depth: y + 60 });
}

/** Sao chổi lửa bay từ A tới B trong `ms` rồi tàn: thân đang lướt hoá thành đầu sao chổi, cái đuôi kéo phía sau. */
export function comet(fx: FightFx, from: { x: number; y: number }, to: { x: number; y: number }, size: number, ms: number, o: PaintOpts = {}): void {
  const turn = Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2;
  const life = ms + 260;
  paint(fx, 'meteor', from.x, from.y, (im, u) => {
    const k = clamp01((u * life) / ms);
    const left = clamp01((1 - u) / (260 / life));
    im.setPosition(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k).setRotation(turn);
    im.setScale((size / 200) * (0.7 + 0.3 * left), (size / 200) * (0.5 + 0.7 * easeOut(clamp01(u * 5))) * (0.55 + 0.45 * left)).setAlpha(clamp01(u * 9) * left);
  }, { life, ...o });
}

/** Tia chớp sao tám cánh lúc trúng đòn. */
export function spike(fx: FightFx, x: number, y: number, size: number, o: PaintOpts = {}): void {
  const turn = rand(-0.4, 0.4);
  paint(fx, 'star', x, y, (im, u) => im.setRotation(turn + 0.25 * u).setScale((size / 495) * (0.5 + 0.7 * easeOut(clamp01(u * 1.6)))).setAlpha((1 - u) ** 1.3), { life: 300, glow: 0.6, ...o });
}

/** Nhật hoa bung ra rồi tắt: dùng cho cú kết của tuyệt kỹ. `moon`: có đĩa đen ở giữa, thành một nhật thực nhỏ. */
export function corona(fx: FightFx, x: number, y: number, r: number, o: PaintOpts & { spin?: number; moon?: boolean } = {}): void {
  if (!fx.scene.textures.exists(CORONA_KEY)) return;
  const k = r / (CORONA.disc * CORONA.size);
  const turn = Math.random() * 6;
  const depth = o.depth ?? fx.depthTop + 2;
  const im = fx.scene.add.image(x, y, CORONA_KEY).setOrigin(CORONA.x, CORONA.y).setDepth(depth);
  const moon = o.moon ? fx.scene.add.image(x, y, texMoon(fx.scene)).setDepth(depth - 0.01) : null;
  fx.add(moon ? [im, moon] : [im], o.life ?? 700, (u) => {
    const grow = 0.5 + 0.75 * easeOut(u);
    if (moon) {
      // Nhật thực nhỏ thì bật ra rồi co lại, không mờ đi: đĩa đen nửa trong trông như bong bóng.
      const size = r * easeOut(clamp01(u * 6)) * (1 - easeIn(clamp01((u - 0.68) / 0.32)));
      im.setRotation(turn + (o.spin ?? 0.7) * u).setScale((size / r) * k).setAlpha(o.alpha ?? 1);
      moon.setDisplaySize(size * 2.1, size * 2.1);
      return;
    }
    im.setRotation(turn + (o.spin ?? 0.7) * u).setScale(k * grow).setAlpha((o.alpha ?? 1) * envelope(u, 0.08, 0.7));
  }, o.delay ?? 0);
}

/** Vỏ khiên bán kính `r` vỡ tung: mảnh bật ra từ mặt vỏ, bay theo hướng của nó rồi rơi xuống. */
export function shards(fx: FightFx, x: number, y: number, n: number, speed: number, r: number): void {
  for (let i = qty(fx, n); i > 0; i--) {
    const a = rand(0, Math.PI * 2), v = speed * rand(0.35, 1.15), vx = Math.cos(a) * v, vy = Math.sin(a) * v - speed * 0.35;
    const [ox, oy] = [x + Math.cos(a) * r * rand(0.55, 1), y + Math.sin(a) * r * rand(0.55, 1)];
    const spin = rand(-7, 7), k = rand(0.35, 1.15), first = a + Math.PI / 2;
    sprite(fx, texShard(fx.scene, i % SHARDS), ox, oy, 0xffffff, rand(700, 1200), (im, u) => {
      const t = u * 1.05;
      // Miếng kính lật trong không khí: bề ngang co giãn theo góc lật.
      im.setPosition(ox + vx * t, oy + vy * t + 560 * t * t).setRotation(first + spin * t * 0.6).setScale(k, k * (0.25 + 0.75 * Math.abs(Math.cos(spin * t * 1.2)))).setAlpha(clamp01((1 - u) * 2.2));
    }, { additive: false });
  }
}
