/** Tranh riêng của boss Đấu trường: vật dựng trên sân, hiệu ứng chiêu, và số đo để vụ nổ khớp đúng vùng trên sàn. */
import Phaser from 'phaser';
import { isBossId, type BossId } from '../../config/bosses';
import type { ForestUnitId } from '../../config/forest';
import { hasOrQueued } from '../../battle/loadGuard';
import { sheetKey } from '../../battle/SheetRig';
import type { ArenaScene } from '../ArenaScene';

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
export function burst(scene: ArenaScene, id: BossFxId, x: number, y: number, r: number, o: BurstOpts = {}): boolean {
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
export function pillar(scene: ArenaScene, x: number, y: number, color: number, h: number, w: number, o: { delay?: number; life?: number; depth?: number; alpha?: number } = {}): void {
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
export function ice(scene: ArenaScene, x: number, y: number, r: number, delay = 0, rate = 1.6): void {
  burst(scene, 'iceWall', x, y, r, { from: 2, rate, delay });
}

/** Xích lửa quất từ `from` tới `to`, căng một nhịp rồi giật ngược về. `out` là thời gian bay tới nơi. */
export function throwChain(scene: ArenaScene, from: { x: number; y: number }, to: { x: number; y: number }, ground: number, out: number): void {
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
