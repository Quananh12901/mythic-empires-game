/** Tranh riêng của boss Đấu trường: vật dựng trên sân, hiệu ứng chiêu, và số đo để vụ nổ khớp đúng vùng trên sàn. */
import Phaser from 'phaser';
import { isBossId, type BossId, type BossSkillId } from '../../config/bosses';
import type { ForestUnitId } from '../../config/forest';
import { hasOrQueued } from '../../battle/loadGuard';
import { sheetKey } from '../../battle/SheetRig';
import type { FightFx } from '../../battle/FightFx';

/** Cảnh nào có bộ hiệu ứng trận thì vẽ được các hình ở đây: Đấu trường và sân làng. */
export type ArtScene = Phaser.Scene & { fx: FightFx };

/** Tấm vật dựng trên sân, 8 ô 340×420 cắt bằng `tools/extract_bosses.py`. */
export const BOSS_PROPS = 'boss-props';
export const PROP_FRAME = { heart: 0, heartCrack: 1, jar: 2, jarCrack: 3, cocoon: 4, cocoonCrack: 5, soul: 6 } as const;
/** Chiều cao hình trong ô, và khoảng từ đáy hình tới đáy ô. */
export const PROP_ART = { cellW: 340, cellH: 420, foot: 4, heart: 300, jar: 330, cocoon: 408, soul: 190 } as const;
/** Chiều cao vật dựng trên sân (px thế giới). */
export const PROP_HEIGHT = { heart: 104, jar: 100 } as const;

const QUAKE = 'boss-vfx-quake';
const HOLE = 'boss-vfx-hole';
const MIND = 'boss-vfx-mind';
const WRATH = 'boss-vfx-wrath';
const STORM = 'boss-vfx-storm';
/** Vũng dung nham nhìn chéo, tỉ lệ 2:1 như vòng tròn trên sàn; 2 khung để đổi qua lại cho đá trôi. */
export const LAVA_POOL = 'boss-lava-pool';
/** Dây xích lửa nằm ngang, nối đuôi nhau được. */
const FIRE_CHAIN = 'boss-fire-chain';
/** Mũi băng chúc xuống. */
export const ICICLE = 'boss-icicle';
const CHAIN_ART = { w: 512, h: 84, mid: 0.68 } as const;
const DIR = 'assets/enemies/props/';

const FILES: Record<string, { url: string; w: number; h: number }> = {
  [BOSS_PROPS]: { url: `${DIR}boss_props.webp`, w: PROP_ART.cellW, h: PROP_ART.cellH },
  [QUAKE]: { url: `${DIR}vfx_dark_quake.webp`, w: 256, h: 256 },
  [HOLE]: { url: `${DIR}vfx_black_hole.webp`, w: 256, h: 256 },
  [MIND]: { url: `${DIR}vfx_mind_burst.webp`, w: 256, h: 256 },
  [WRATH]: { url: `${DIR}vfx_wrath.webp`, w: 256, h: 256 },
  [STORM]: { url: `${DIR}vfx_storm.webp`, w: 256, h: 256 },
  [LAVA_POOL]: { url: `${DIR}lava_pool.webp`, w: 440, h: 220 },
  [FIRE_CHAIN]: { url: `${DIR}fire_chain.webp`, w: CHAIN_ART.w, h: CHAIN_ART.h },
  [ICICLE]: { url: `${DIR}icicle.webp`, w: 84, h: 300 },
};

const NEEDS: Record<BossId, readonly string[]> = {
  treantBoss: [BOSS_PROPS, WRATH],
  shadowLord: [BOSS_PROPS, QUAKE, HOLE],
  infernoLord: [LAVA_POOL, FIRE_CHAIN],
  frostQueen: [BOSS_PROPS, STORM, ICICLE],
  pharaoh: [BOSS_PROPS],
  voMinh: [MIND],
};

/** Xếp hàng tải tranh riêng của các boss trong trận. Tranh nhân vật và hiệu ứng cũ do SheetRig tải. */
export function queueBossArt(scene: Phaser.Scene, units: readonly ForestUnitId[]): void {
  for (const u of units) {
    if (!isBossId(u)) continue;
    for (const key of NEEDS[u]) {
      const f = FILES[key];
      if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, f.url, { frameWidth: f.w, frameHeight: f.h });
    }
  }
}

export type BossFxId =
  | 'rootBurst'
  | 'spore'
  | 'cage'
  | 'wrath'
  | 'magma'
  | 'chains'
  | 'meteor'
  | 'frostStar'
  | 'iceWall'
  | 'blizzard'
  | 'sandGrasp'
  | 'sunfall'
  | 'scarab'
  | 'quake'
  | 'hole'
  | 'mind';

export interface BossFxSheet {
  key: string;
  /** Số khung còn hình (khung trống cuối tấm thì bỏ). */
  frames: number;
  fps: number;
  /** Khung bắt đầu khi nổ: bỏ các khung nhen nhóm để hình bùng đúng lúc trúng đòn. */
  from: number;
  /** Hàng của mặt sàn trong khung, 0 trên cùng tới 1 dưới cùng. */
  floor: number;
  /** Phần bề ngang khung mà vòng nổ chiếm. */
  span: number;
  /** Tranh vẽ nhìn từ trên xuống thì ép dẹt cho nằm trên sàn. */
  squash?: number;
}

/** Số đo lấy từ chính các tấm tranh (bề rộng vòng nổ và hàng của mặt sàn ở các khung giữa). */
export const BOSS_FX: Record<BossFxId, BossFxSheet> = {
  rootBurst: { key: sheetKey('treantBoss', 'vfx_ancient_root_slam'), frames: 15, fps: 15, from: 3, floor: 0.71, span: 0.85 },
  spore: { key: sheetKey('treantBoss', 'vfx_cursed_spore_bloom'), frames: 15, fps: 14, from: 3, floor: 0.64, span: 0.9 },
  cage: { key: sheetKey('treantBoss', 'vfx_root_prison'), frames: 15, fps: 10, from: 3, floor: 0.68, span: 0.82 },
  wrath: { key: WRATH, frames: 15, fps: 14, from: 2, floor: 0.68, span: 0.84 },
  magma: { key: sheetKey('infernoLord', 'vfx_magma_slam'), frames: 14, fps: 15, from: 3, floor: 0.78, span: 0.78 },
  chains: { key: sheetKey('infernoLord', 'vfx_flame_chains'), frames: 15, fps: 15, from: 2, floor: 0.76, span: 0.62 },
  meteor: { key: sheetKey('infernoLord', 'vfx_meteor_rain'), frames: 15, fps: 15, from: 5, floor: 0.76, span: 0.86 },
  frostStar: { key: sheetKey('frostQueen', 'vfx_frost_nova'), frames: 15, fps: 15, from: 3, floor: 0.5, span: 0.86, squash: 0.55 },
  iceWall: { key: sheetKey('frostQueen', 'vfx_ice_wall'), frames: 16, fps: 15, from: 3, floor: 0.84, span: 0.86 },
  blizzard: { key: STORM, frames: 15, fps: 12, from: 3, floor: 0.7, span: 0.88 },
  sandGrasp: { key: sheetKey('pharaoh', 'vfx_sand_grasp'), frames: 16, fps: 14, from: 3, floor: 0.78, span: 0.84 },
  sunfall: { key: sheetKey('pharaoh', 'vfx_sun_curse'), frames: 14, fps: 15, from: 4, floor: 0.87, span: 0.84 },
  scarab: { key: sheetKey('pharaoh', 'vfx_scarab_call'), frames: 16, fps: 15, from: 3, floor: 0.83, span: 0.82 },
  quake: { key: QUAKE, frames: 15, fps: 17, from: 3, floor: 0.74, span: 0.86 },
  hole: { key: HOLE, frames: 15, fps: 13, from: 2, floor: 0.52, span: 0.79 },
  mind: { key: MIND, frames: 14, fps: 16, from: 4, floor: 0.66, span: 0.86 },
};

export const hasFx = (scene: Phaser.Scene, id: BossFxId): boolean => scene.textures.exists(BOSS_FX[id].key);

export interface BurstOpts {
  from?: number;
  delay?: number;
  depth?: number;
  alpha?: number;
  flipX?: boolean;
  /** Nhân tốc độ phát. */
  rate?: number;
}

/** Phát một tấm hiệu ứng sao cho vòng nổ phủ đúng bán kính `r` quanh (x, y) trên sàn. */
export function burst(scene: ArtScene, id: BossFxId, x: number, y: number, r: number, o: BurstOpts = {}): boolean {
  const s = BOSS_FX[id];
  if (!scene.textures.exists(s.key)) return false;
  scene.fx.sheetBurst(s.key, s.frames, s.fps * (o.rate ?? 1), x, y, (2 * r) / s.span, {
    from: o.from ?? s.from,
    originY: s.floor,
    squash: s.squash,
    depth: o.depth ?? y + 3,
    delay: o.delay,
    alpha: o.alpha,
    flipX: o.flipX,
  });
  return true;
}

/** Tia sáng từ trời: các lớp từ ngoài vào trong, mỗi lớp là (hệ số bề rộng, độ trộn trắng, độ sáng). */
const BEAM_LAYERS = [
  [1, 0, 0.85],
  [0.52, 0.35, 0.8],
  [0.22, 0.85, 0.85],
] as const;

/** Cột sáng dâng lên từ chân (x, y) rồi tan, cao `h`, rộng `w`. */
export function pillar(scene: ArtScene, x: number, y: number, color: number, h: number, w: number, o: { delay?: number; life?: number; depth?: number; alpha?: number } = {}): void {
  const ims = BEAM_LAYERS.map(([, mix]) => scene.fx.img('fx-beam', x, y + 5, blend(color, 0xffffff, mix), true, o.depth ?? y + 3).setOrigin(0.5, 1));
  const a = (o.alpha ?? 1) * (scene.fx.reduced ? 0.6 : 1);
  scene.fx.add(
    ims,
    o.life ?? 520,
    (u) => {
      const up = u < 0.22 ? 1 - (1 - u / 0.22) ** 3 : 1;
      const thin = u < 0.3 ? 1 : 1 - 0.8 * ((u - 0.3) / 0.7);
      const seen = u < 0.35 ? 1 : (1 - u) / 0.65;
      ims.forEach((im, i) => im.setDisplaySize(2.6 * w * BEAM_LAYERS[i][0] * thin, 1.35 * h * up).setAlpha(BEAM_LAYERS[i][2] * seen * a));
    },
    o.delay ?? 0,
  );
}

/** Cụm tinh thể băng đâm lên từ sàn rồi vỡ. */
export function ice(scene: ArtScene, x: number, y: number, r: number, delay = 0, rate = 1.6): void {
  burst(scene, 'iceWall', x, y, r, { from: 2, rate, delay });
}

/** Xích lửa quất từ `from` tới `to`, căng một nhịp rồi giật ngược về. `out` là thời gian bay tới nơi. */
export function throwChain(scene: ArtScene, from: { x: number; y: number }, to: { x: number; y: number }, ground: number, out: number): void {
  if (!scene.textures.exists(FIRE_CHAIN)) return;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const k = 0.5;
  const seg = CHAIN_ART.w * k;
  scene.textures.get(FIRE_CHAIN).setFilter(Phaser.Textures.FilterMode.LINEAR);
  const glow = scene.fx.img('fx-glow', from.x, from.y, 0xff6a1e, true, ground + 4).setOrigin(0, 0.5).setRotation(angle);
  const links = Array.from({ length: Math.ceil(len / seg) }, (_, i) =>
    scene.add
      .image(from.x + (dx / len) * seg * i, from.y + (dy / len) * seg * i, FIRE_CHAIN, 0)
      // Ném sang trái là xoay nửa vòng: lật lại để lửa vẫn cháy lên trên.
      .setOrigin(0, CHAIN_ART.mid)
      .setScale(k, dx < 0 ? -k : k)
      .setRotation(angle)
      .setDepth(ground + 5),
  );
  const life = out + 470;
  scene.fx.add([glow, ...links], life, (u) => {
    const ms = u * life;
    const back = Math.max(0, Math.min(1, (ms - out - 90) / 330));
    const reach = len * (ms < out ? ms / out : 1 - 0.86 * back * back * (3 - 2 * back));
    const a = Math.min(1, (life - ms) / 110);
    links.forEach((im, i) => im.setCrop(0, 0, Math.max(0, Math.min(1, (reach - seg * i) / seg)) * CHAIN_ART.w, CHAIN_ART.h).setAlpha(a));
    glow.setDisplaySize(Math.max(1, reach), 90).setAlpha(0.6 * a);
  });
}

/** Đặt một ảnh theo khung của tấm hiệu ứng, cho các hình lặp (vũng, hố đen, cầu mê). */
export function placeFx(im: Phaser.GameObjects.Image, id: BossFxId, frame: number, x: number, y: number, r: number): void {
  const s = BOSS_FX[id];
  if (im.texture.key !== s.key) im.setTexture(s.key, frame);
  else if (String(im.frame.name) !== String(frame)) im.setFrame(frame);
  const k = (2 * r) / s.span / Math.max(1, im.frame.width);
  im.setOrigin(0.5, s.floor).setPosition(x, y).setScale(k, k * (s.squash ?? 1));
}

/** Đặt một vật trong tấm vật dựng: chân vật chạm đúng (x, y), cao `height` px. */
export function placeProp(im: Phaser.GameObjects.Image, frame: number, artH: number, x: number, y: number, height: number, squeeze = 1): void {
  if (String(im.frame.name) !== String(frame)) im.setFrame(frame);
  const k = height / artH;
  im.setOrigin(0.5, 1 - PROP_ART.foot / PROP_ART.cellH).setPosition(x, y).setScale(k / squeeze, k * squeeze);
}

/** Trộn hai màu theo tỉ lệ k (0: màu a, 1: màu b). */
export function blend(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// ------------------------------------------------------------ hình dùng chung cho Đấu trường và sân làng

export const easeOut = (u: number) => 1 - (1 - u) ** 3;
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = (scene: ArtScene, full: number, light: number) => (scene.fx.reduced ? light : full);
/** Cỡ của vòng `fx-ring` để mép vòng chạm đúng bán kính `r`. */
export const ringOf = (r: number) => r / 113;

/** Đốm sáng (hoặc ngọn lửa hồn) bay cong từ chỗ này tới chỗ kia. */
export function orb(scene: ArtScene, from: { x: number; y: number }, to: { x: number; y: number }, tint: number, o: { delay?: number; ms?: number; size?: number; lift?: number; soul?: boolean; fade?: boolean } = {}): void {
  const { fx } = scene;
  const size = o.size ?? 1;
  const lift = o.lift ?? 60 + Math.abs(to.x - from.x) * 0.18;
  const soul = o.soul && scene.textures.exists(BOSS_PROPS);
  const core = soul ? scene.add.image(from.x, from.y, BOSS_PROPS, PROP_FRAME.soul).setDepth(4980) : fx.img('fx-dot', from.x, from.y, 0xffffff, true, 4980);
  const glow = fx.img('fx-glow', from.x, from.y, tint, true, 4979);
  const k = soul ? (44 * size) / PROP_ART.soul : 0.5 * size;
  fx.add(
    [glow, core],
    o.ms ?? 560,
    (u) => {
      const e = u * u * (3 - 2 * u);
      const x = from.x + (to.x - from.x) * e;
      const y = from.y + (to.y - from.y) * e - lift * Math.sin(u * Math.PI);
      const a = o.fade ? 1 - u : Math.min(1, u * 8, (1 - u) * 10);
      core.setPosition(x, y).setScale(k).setAlpha(a);
      glow.setPosition(x, y).setScale(0.62 * size).setAlpha(0.75 * a);
    },
    o.delay ?? 0,
  );
}

/** Khói màu bốc lên quanh một điểm. */
export function smoke(scene: ArtScene, x: number, y: number, tint: number, n: number, size = 1): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const r = rnd(8, 40) * size;
    const [sx, sy] = [x + Math.cos(a) * r, y - rnd(6, 90) * size];
    const d = scene.fx.img('fx-dust', sx, sy, tint, false, y + 4);
    scene.fx.add([d], rnd(520, 860), (u) => {
      const e = easeOut(u);
      d.setPosition(sx + Math.cos(a) * 34 * size * e, sy - 38 * size * e).setScale((0.8 + 1.1 * e) * size).setAlpha(0.85 * (1 - u));
    });
  }
}

/** Mảnh vỡ bắn ra từ một điểm. */
export function shatter(scene: ArtScene, x: number, y: number, ground: number, tints: readonly number[], n: number, power = 1): void {
  for (let i = 0; i < n; i++) {
    const s = scene.fx.img('fx-splinter', x, y, tints[i % tints.length], false, ground + 6);
    const vx = rnd(-300, 300) * power;
    const vy = rnd(-460, -110) * power;
    const spin = rnd(-11, 11);
    const [turn, tilt] = [rnd(9, 20), rnd(0, 6)];
    // Vài mảnh lớn lẫn trong nhiều mảnh vụn.
    const size = (i % 5 === 0 ? rnd(0.95, 1.3) : rnd(0.3, 0.75)) * power;
    const lean = rnd(0.45, 0.85);
    scene.fx.add([s], 760, (u) => {
      const t = u * 0.76;
      s.setPosition(x + vx * t, Math.min(ground + 6, y + vy * t + 900 * t * t))
        .setRotation(tilt + spin * t)
        .setScale(size * lean * Math.cos(tilt + turn * t), size)
        .setAlpha(u > 0.72 ? (1 - u) / 0.28 : 1);
    });
  }
}

// ------------------------------------------------------------ hình của từng chiêu

export interface Blow {
  fx: BossFxId;
  /** Nhân bán kính hình so với vùng. */
  k?: number;
  rate?: number;
  /** Mức rung: 0 không, 1 vừa, 2 mạnh. */
  shake: 0 | 1 | 2;
  rocks?: number;
  dust?: number;
}

/** Chiêu chỉ cần một tấm hiệu ứng phủ đúng vùng. */
export const BLOWS: Partial<Record<BossSkillId, Blow>> = {
  rootSlam: { fx: 'rootBurst', k: 1.05, shake: 2, rocks: 8, dust: 6 },
  rootCage: { fx: 'cage', k: 1.05, shake: 1, dust: 4 },
  sporeField: { fx: 'spore', shake: 0, dust: 3 },
  rootSpear: { fx: 'rootBurst', k: 1.45, rate: 1.5, shake: 0, rocks: 2 },
  shadowStep: { fx: 'quake', k: 1.1, shake: 2, rocks: 6 },
  nightHunt: { fx: 'quake', k: 1.1, shake: 1, rocks: 5 },
  lavaHammer: { fx: 'magma', k: 1.05, shake: 2, rocks: 9, dust: 5 },
  eruption: { fx: 'magma', k: 1.12, shake: 1, rocks: 2 },
  iceWall: { fx: 'iceWall', shake: 1, dust: 4 },
  iceBloom: { fx: 'frostStar', k: 1.1, shake: 1 },
  scarabCall: { fx: 'scarab', shake: 1, dust: 6 },
  quicksand: { fx: 'sandGrasp', shake: 1, dust: 6 },
  sunMark: { fx: 'sunfall', k: 1.08, shake: 2, rocks: 6 },
  raBeam: { fx: 'sunfall', k: 1.15, shake: 1 },
  mindOrbs: { fx: 'mind', k: 1.08, shake: 1 },
};

/** Màu loé của cú nổ theo boss. */
export const FLASH: Record<BossId, number> = {
  treantBoss: 0xffd27a,
  shadowLord: 0xb48cff,
  infernoLord: 0xff8a3a,
  frostQueen: 0xbfeaff,
  pharaoh: 0xffd86a,
  voMinh: 0xa994ff,
};

// ------------------------------------------------------------ khoảnh khắc lớn

/** Loé cả khung hình một nhịp. */
export function flashCam(scene: ArtScene, color: number, ms: number): void {
  if (!scene.fx.reduced) scene.cameras.main.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255);
}

/** Boss gầm lúc sang giai đoạn: ba vòng sóng tới bán kính `r`, cột sáng quanh người cao `h`, đất đá bắn lên. */
export function roarArt(scene: ArtScene, x: number, y: number, h: number, r: number, color: number): void {
  const { fx } = scene;
  flashCam(scene, color, 420);
  for (const [i, k] of [0.6, 1, 1.4].entries()) fx.groundRing(x, y + 2, ringOf(r * k), i % 2 ? 0xffffff : color, i * 120, 0.95);
  // Cột sáng để lọt bóng boss đang gầm bên trong.
  pillar(scene, x, y, color, h * 2.8, h * 0.8, { life: 900, alpha: 0.8 });
  fx.dust(x, y, pick(scene, 14, 4), 1.9);
  fx.rocks(x, y, pick(scene, 12, 3), 0, 1.4);
}

/** Boss gục: vòng sáng dồn dập, cột sáng, mảnh vỡ và các đốm sáng bay lên trời. */
export function fallArt(scene: ArtScene, x: number, y: number, h: number, color: number): void {
  const { fx } = scene;
  flashCam(scene, 0xffffff, 320);
  for (const [i, k] of [1, 1.7, 2.5].entries()) fx.groundRing(x, y + 2, ringOf(130 * k), i % 2 ? 0xffffff : color, i * 230, 0.95);
  for (const [i, dx] of [0, -58, 62, -26].entries()) pillar(scene, x + dx, y + (i % 2) * 6, i ? color : 0xffffff, h * (3 - i * 0.35), 60, { delay: 260 + i * 210, life: 760 });
  shatter(scene, x, y - h * 0.5, y, [color, 0xffffff, blend(color, 0x000000, 0.4)], pick(scene, 22, 7), 1.25);
  const n = pick(scene, 18, 6);
  for (let i = 0; i < n; i++) {
    const at = x + rnd(-70, 70);
    orb(scene, { x: at, y: y - rnd(10, h) }, { x: at + rnd(-60, 60), y: y - h - rnd(120, 280) }, color, { delay: 300 + i * 55, ms: 1100, size: rnd(0.5, 1), lift: 20, fade: true });
  }
}
