import { stride } from './heroMotion';
import { fightSettings } from './fightSettings';
import { hasOrQueued } from './loadGuard';
import { DIEPHAM_TUNING } from '../config/diepham';
import duongtienFrames from '../config/duongtienFrames.json';
import type Phaser from 'phaser';
import { artTierOf, oneLook, type OneLookId } from '../config/heroArt';
import type { HeroId } from '../config/heroes';
import sheetHeroMeta from '../config/sheetHeroes.json';

/**
 * Lữ Bố, Chú Cuội và Vân Long dùng lưới 4×3 cho di chuyển và một tấm riêng theo bậc cho chiêu.
 * Diệp Phàm và Megumi dùng lưới 4×2 cho cả di chuyển lẫn chiến đấu. Thánh Thể là tấm riêng.
 * Riêng Ảnh Vương dùng 12 tư thế (4×3).
 * Tướng một bộ tranh (`ONE_LOOK_IDS`) dùng `t1.webp` và `skills_t1.webp` (4×3) cho mọi bậc.
 * Pháp Tướng của Dương Tiễn có hai tấm riêng cùng kiểu lưới: `tf.webp` và `tf_skills.webp`.
 * - Các tấm VFX 4×4 (`256×256` mỗi ô) nền đen, vẽ bằng chế độ hoà trộn `ADD` / `SCREEN`.
 */

/** Hết pha lùi lấy đà của cú đấm thứ 3 (ms). */
const DIEPHAM_BACK_END = DIEPHAM_TUNING.basic.backEnd;

export type SheetHeroId = 'lubu' | 'chucuoi' | 'diepham' | 'vanlong' | 'megumi' | OneLookId;
/** saint1..3: bộ chiêu của dạng biến hình (Thánh Thể của Diệp Phàm, Pháp Tướng của Dương Tiễn). */
export type SheetHeroAnim = 'idle' | 'run' | 'basic' | 'skill1' | 'skill2' | 'skill3' | 'saint1' | 'saint2' | 'saint3';

interface SheetCellMeta {
  fw: number;
  fh: number;
  anchorX: number;
  anchorY: number;
  refHeight: number;
}

const META = sheetHeroMeta as Record<
  SheetHeroId,
  {
    tiers: Record<string, SheetCellMeta>;
    skills: SheetCellMeta;
    transform?: SheetCellMeta;
  }
>;

export function isSheetHero(id: HeroId): id is SheetHeroId {
  return id === 'lubu' || id === 'chucuoi' || id === 'diepham' || id === 'vanlong' || id === 'megumi' || oneLook(id);
}

export const heroTierSheetKey = (id: SheetHeroId, tier: number) => `sh-${id}-t${artTierOf(id, tier)}`;
export const heroSkillsSheetKey = (id: SheetHeroId, tier = 3) => {
  const t = artTierOf(id, tier);
  return t === 3 ? `sh-${id}-skills` : `sh-${id}-skills-t${t}`;
};

/** Tranh vẽ riêng cho chiêu, nằm cạnh hai tấm chính dưới tên `<tên>.webp`. Chỉ tải khi tướng đó ra trận. */
const SKILL_ART: Partial<Record<SheetHeroId, Record<string, { fw: number; fh: number }>>> = {
  duongtien: duongtienFrames.art,
  // Tấm `lua` gồm nhiều hình khác cỡ, chia khung ở heroes/nhatthuc/art.ts.
  nhatthuc: { lua: { fw: 1400, fh: 1238 }, no: { fw: 400, fh: 400 }, hoa: { fw: 768, fh: 768 }, hai: { fw: 720, fh: 293 }, an: { fw: 1200, fh: 1200 }, dat: { fw: 900, fh: 900 } },
};
/** Trong số đó, những tấm chỉ dạng Pháp Tướng dùng tới. */
const FORM_ART: ReadonlySet<string> = new Set(['thiencau', 'nui', 'xich', 'moc']);
export const skillArtKey = (id: SheetHeroId, name: string) => `sh-${id}-${name}`;

/** Tấm của dạng biến hình (Thánh Thể, Pháp Tướng), và tấm ra chiêu của Pháp Tướng. */
export const heroTransformSheetKey = (id: SheetHeroId) => `sh-${id}-tf`;
const heroFormSkillsKey = (id: SheetHeroId) => `sh-${id}-tf-skills`;

/** Màu hào quang và khiên của từng tướng. */
const HERO_TINT: Record<SheetHeroId, { aura: number; shield: number }> = {
  lubu: { aura: 0xe63b2e, shield: 0xff6238 },
  chucuoi: { aura: 0x4fd1c5, shield: 0x7ef4e6 },
  diepham: { aura: 0xffc23a, shield: 0xffe08a },
  vanlong: { aura: 0x3fd0c9, shield: 0xb69cff },
  megumi: { aura: 0x7a5cff, shield: 0xa48cff },
  nguumavuong: { aura: 0xc8843f, shield: 0xffc777 },
  nhaiti: { aura: 0x9be635, shield: 0xc8f56a },
  giacatluong: { aura: 0x5b86ff, shield: 0xffdf9a },
  hangnga: { aura: 0xff9ad5, shield: 0xffd3ee },
  nhatthuc: { aura: 0xff6622, shield: 0xffcc53 },
  thanhsuong: { aura: 0x9fc2ff, shield: 0xd9e8ff },
  duongtien: { aura: 0xc9b8ff, shield: 0xe4dcff },
};

export const HERO_VFX_KEYS = {
  chucuoiPillar: 'vfx-chucuoi-pillar',
  moonDomainBg: 'bg-moon-domain',
} as const;

// Một bộ tư thế duy nhất cho cả kết ấn lẫn di chuyển. Không tráo trang phục giữa chiêu.
const painted = (id: SheetHeroId, tier: number) => 'assets/hero-art/units/' + id + '-' + tier + '.webp';
/** Tấm hình đứng, chạy, đánh của một bậc: lưới 4 cột × 3 hàng, ô đầu là tư thế đứng chờ. */
export const sheetHeroUrl = (id: SheetHeroId, tier: number): string =>
  id === 'megumi' && tier === 5 ? 'assets/hero-art/shadow.webp' : id === 'megumi' || id === 'diepham' ? painted(id, tier) : `assets/heroes/${id}/t${artTierOf(id, tier)}.webp`;
const SHADOW_POSES: Partial<Record<SheetHeroAnim, readonly number[]>> = {
  basic: [2, 3, 9, 2],
  skill1: [2, 8, 11, 2],
  skill2: [3, 2, 9, 3],
  skill3: [2, 8, 10, 11],
};

/**
 * Xếp hàng tấm hình của các bậc cho trước; vào trận thì kèm tấm kỹ năng và hiệu ứng.
 * `giant`: Dương Tiễn đủ cấp hóa Pháp Tướng, tải thêm hai tấm và các tranh của dạng đó.
 */
export function preloadSheetHero(scene: Phaser.Scene, id: SheetHeroId, tiers: readonly number[], withCombatAssets = true, giant = false): void {
  const dir = `assets/heroes/${id}`;
  for (const rawTier of tiers) {
    const t = artTierOf(id, rawTier);
    const key = heroTierSheetKey(id, t);
    const m = META[id].tiers[String(t)];
    if (!hasOrQueued(scene, key)) {
      scene.load.spritesheet(key, sheetHeroUrl(id, t), { frameWidth: m.fw, frameHeight: m.fh });
    }
  }
  if (id === 'megumi' || !withCombatAssets) return;
  const tfm = META[id].transform;
  const forms = !tfm ? [] : id !== 'duongtien' ? [[heroTransformSheetKey(id), painted(id, 6)]] : giant ? [[heroTransformSheetKey(id), `${dir}/tf.webp`], [heroFormSkillsKey(id), `${dir}/tf_skills.webp`]] : [];
  for (const [key, file] of forms) {
    if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, file, { frameWidth: tfm!.fw, frameHeight: tfm!.fh });
  }

  if (id !== 'diepham') {
    const sm = META[id].skills;
    for (const rawTier of tiers) {
      const t = artTierOf(id, rawTier);
      const skKey = heroSkillsSheetKey(id, t);
      const skFile = t === 3 ? `${dir}/skills.webp` : `${dir}/skills_t${t}.webp`;
      if (!hasOrQueued(scene, skKey)) {
        scene.load.spritesheet(skKey, skFile, { frameWidth: sm.fw, frameHeight: sm.fh });
      }
    }
  }

  for (const [name, cell] of Object.entries(SKILL_ART[id] ?? {})) {
    if (!giant && FORM_ART.has(name)) continue;
    if (!hasOrQueued(scene, skillArtKey(id, name))) {
      scene.load.spritesheet(skillArtKey(id, name), `${dir}/${name}.webp`, { frameWidth: cell.fw, frameHeight: cell.fh });
    }
  }

  if (id === 'chucuoi') {
    if (!hasOrQueued(scene, HERO_VFX_KEYS.chucuoiPillar)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiPillar, `${dir}/vfx_pillar.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!hasOrQueued(scene, HERO_VFX_KEYS.moonDomainBg)) {
      scene.load.image(HERO_VFX_KEYS.moonDomainBg, 'assets/backgrounds/bg_moon_domain.webp');
    }
  }
}

export function sheetHeroCellMeta(id: SheetHeroId, tier: number, isSkill = false, saint = false): SheetCellMeta {
  if (isSkill) return META[id].skills;
  if (saint && META[id].transform) return META[id].transform!;
  return META[id].tiers[String(artTierOf(id, tier))] ?? META[id].tiers['1'];
}

/** Cùng bộ trang phục cho mọi động tác. Hai hàng lần lượt là bước chân và đòn tay. */
function paintedPose(id: 'megumi' | 'diepham', anim: SheetHeroAnim, ms: number, duration: number, step: number): number {
  const u = Math.min(1, ms / duration);
  if (anim === 'idle') return 0;
  if (anim === 'run') return 1 + Math.floor(ms / 148) % 2;
  if (id === 'megumi') {
    const seq = anim === 'skill3' ? [4, 6, 6, 7, 4] : anim === 'skill1' ? [3, 4, 7, 5, 4] : [3, 4, 5, 5, 4];
    return seq[Math.min(4, Math.floor(u * 5))];
  }
  switch (anim) {
    case 'basic':
      if (step === 2) return ms < DIEPHAM_BACK_END ? 6 : u < .9 ? 7 : 3;
      return u < .10 || u >= .8 ? 3 : step === 0 ? 4 : 5;
    case 'saint1': {
      const { jumpAt, landAt } = DIEPHAM_TUNING.thanhhu;
      return ms < jumpAt ? 6 : ms < (jumpAt + landAt) / 2 ? 2 : ms < landAt ? 7 : u < .92 ? 6 : 3;
    }
    case 'saint2': {
      const q = DIEPHAM_TUNING.quyenlam;
      const e = ms - (q.firstImpact - q.flyMs);
      if (e < 0) return 6;
      const i = Math.floor(e / q.interval);
      return i >= q.fists ? 0 : e % q.interval < q.interval * .72 ? 4 + i % 2 : 3;
    }
    case 'saint3': return u < .42 ? 6 : u < .75 ? 3 : 0;
    case 'skill1': return u < .2 ? 6 : u < .45 ? 2 : u < .82 ? 7 : 3;
    case 'skill2': return u < .6 ? 4 + Math.floor(ms / 150) % 2 : u < .7 ? 6 : u < .92 ? 7 : 3;
    default: return u < .24 ? 3 : u < .59 ? 6 : 0;
  }
}

type Strike = 'basic' | 'skill1' | 'skill2' | 'skill3';
/** Lúc đổi sang khung thứ hai, ba, tư của một động tác, tính theo phần của cả động tác: lấy đà, vung, trúng, thu thế. */
const BEATS: Record<Strike, readonly number[]> = { basic: [0.24, 0.5, 0.78], skill1: [0.18, 0.5, 0.8], skill2: [0.25, 0.48, 0.8], skill3: [0.26, 0.6, 0.82] };
/** Tướng có nhịp riêng: khung trúng đòn phải rơi đúng lúc sát thương nổ. */
const OWN_BEATS: Partial<Record<SheetHeroId, Record<Strike, readonly number[]>>> = {
  duongtien: { basic: [0.22, 0.38, 0.74], skill1: [0.15, 0.55, 0.69], skill2: [0.36, 0.425, 0.8], skill3: [0.18, 0.64, 0.86] },
  nhatthuc: { basic: [0.2, 0.42, 0.74], skill1: [0.11, 0.38, 0.6], skill2: [0.25, 0.48, 0.8], skill3: [0.14, 0.3, 0.42] },
};
/** Chiêu có dáng lặp lại: từ phần nào của động tác thì hiện khung nào. La Hầu xoay lưỡi hái hai vòng. */
const LOOP_POSES: Partial<Record<SheetHeroId, Partial<Record<Strike, readonly (readonly [from: number, frame: number])[]>>>> = {
  nhatthuc: { skill2: [[0, 0], [0.2, 1], [0.34, 2], [0.5, 1], [0.66, 2], [0.86, 3]] },
};

/** Vòng đứng thở của Lữ Bố và Chú Cuội: ba ô đầu, đi rồi về. */
const BREATH = [0, 1, 2, 1];

/**
 * Dáng ra chiêu của Pháp Tướng: từ phần nào của động tác thì hiện khung nào. `basic` và `chop` ở hàng cuối tấm `tf`, còn lại ở tấm `tf_skills`.
 * `skill3`: lúc vừa hóa xong mà động tác Khai Thiên Nhãn chưa hết, giơ đao gầm lên.
 */
const GIANT_POSES: Partial<Record<SheetHeroAnim | 'chop', readonly (readonly [from: number, frame: number])[]>> = {
  basic: [[0, 8], [0.29, 9], [0.4, 10], [0.7, 11]],
  chop: [[0, 11], [0.36, 10], [0.45, 9]],
  saint1: [[0, 0], [0.3, 1], [0.64, 2], [0.86, 3]],
  saint2: [[0, 4], [0.34, 5], [0.6, 6], [0.86, 7]],
  saint3: [[0, 8], [0.36, 9], [0.62, 10], [0.9, 11]],
  skill3: [[0, 8]],
};
/** Người to gấp đôi bước dài gấp đôi nên chân đổi chậm hơn (ms mỗi khung). */
const GIANT_STEP = 165;

function giantFrame(anim: SheetHeroAnim, ms: number, duration: number, chop: boolean): { texKey: string; frame: number; meta: SheetCellMeta } {
  const id = 'duongtien', meta = META[id].transform!, pose = GIANT_POSES[chop && anim === 'basic' ? 'chop' : anim];
  if (!pose) return { texKey: heroTransformSheetKey(id), frame: anim === 'run' ? 4 + (Math.floor(ms / GIANT_STEP) % 4) : BREATH[Math.floor(ms / 300) % BREATH.length], meta };
  const u = Math.min(1, ms / Math.max(1, duration));
  return { texKey: anim === 'basic' ? heroTransformSheetKey(id) : heroFormSkillsKey(id), frame: pose.reduce((f, [from, frame]) => (u >= from ? frame : f), pose[0][1]), meta };
}

/** Chọn khoá sheet và chỉ số khung (0..11) theo trạng thái động tác. */
export function pickSheetHeroFrame(
  id: SheetHeroId,
  tier: number,
  anim: SheetHeroAnim,
  elapsedMs: number,
  durationMs = 540,
  opts: { saint?: boolean; comboStep?: number } = {},
): { texKey: string; frame: number; meta: SheetCellMeta } {
  const t = Math.min(5, Math.max(1, tier));
  if (id === 'megumi' && t === 5) {
    const poses = SHADOW_POSES[anim];
    const elapsed = Math.max(0, elapsedMs);
    const u = Math.min(1, elapsed / Math.max(1, durationMs));
    const frame = anim === 'run' ? 4 + Math.floor(elapsed / 110) % 4
      : poses ? poses[u < 0.2 ? 0 : u < 0.47 ? 1 : u < 0.81 ? 2 : 3]
      : Math.floor(elapsed / 820) % 2;
    return { texKey: heroTierSheetKey(id, t), frame, meta: sheetHeroCellMeta(id, t) };
  }
  const saint = !!opts.saint && !!META[id].transform;
  if (saint && id === 'duongtien') return giantFrame(anim, Math.max(0, elapsedMs), durationMs, opts.comboStep === 2);
  const baseKey = saint ? heroTransformSheetKey(id) : heroTierSheetKey(id, t);
  const baseMeta = sheetHeroCellMeta(id, t, false, saint);
  if (id === 'megumi' || id === 'diepham') {
    const frame = paintedPose(id, anim, Math.max(0, elapsedMs), Math.max(1, durationMs), opts.comboStep ?? 0);
    return { texKey: baseKey, frame, meta: baseMeta };
  }
  if (anim === 'idle') {
    const ms = Math.max(0, elapsedMs);
    // Ô thứ tư của Lữ Bố và Chú Cuội là thế thủ khom người: cho vào vòng đứng thở thì tướng giật mỗi giây.
    const f = id === 'vanlong' ? Math.floor(ms / 165) % 4 : BREATH[Math.floor(ms / 230) % BREATH.length];
    return { texKey: baseKey, frame: f, meta: baseMeta };
  }
  if (anim === 'run') {
    const f = 4 + (Math.floor(Math.max(0, elapsedMs) / 95) % 4);
    return { texKey: baseKey, frame: f, meta: baseMeta };
  }
  // Đòn thường ở hàng cuối tấm chính, ba chiêu là ba hàng của tấm kỹ năng.
  const u = Math.max(0, Math.min(0.999, elapsedMs / Math.max(1, durationMs)));
  const move = anim as Strike;
  const loop = LOOP_POSES[id]?.[move];
  const sub = loop ? loop.reduce((f, [from, frame]) => (u >= from ? frame : f), 0) : (OWN_BEATS[id]?.[move] ?? BEATS[move]).filter((at) => u >= at).length;
  if (move === 'basic') return { texKey: heroTierSheetKey(id, t), frame: 8 + sub, meta: sheetHeroCellMeta(id, t, false) };
  return { texKey: heroSkillsSheetKey(id, t), frame: (Number(move.slice(-1)) - 1) * 4 + sub, meta: sheetHeroCellMeta(id, t, true) };
}

export interface HeroSheetUpdate {
  tier: number;
  anim: SheetHeroAnim;
  elapsedMs: number;
  durationMs?: number;
  x: number;
  y: number;
  facing: 1 | -1;
  scale: number;
  lift?: number;
  alpha?: number;
  hurt?: number;
  shield?: number;
  aura?: number;
  time: number;
  depthY?: number;
  /** Đang ở dạng biến hình (Thánh Thể, Pháp Tướng): dùng tấm tf. */
  saint?: boolean;
  /** Đòn thứ mấy trong chuỗi 3 đòn (0..2). */
  comboStep?: number;
}

/** Dựng một tướng chuẩn lưới 4×3 (Lữ Bố, Chú Cuội, Diệp Phàm) trên sân đấu hoặc màn bảo vệ thành. */
export class HeroSheetRig {
  private sprite: Phaser.GameObjects.Sprite;
  private flash: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private auraGlow: Phaser.GameObjects.Image;
  private shieldRing: Phaser.GameObjects.Image;
  /** Tỉ lệ của hình so với `scale` nhận vào: tranh Pháp Tướng vẽ ở cỡ khác tranh hình người. */
  private unit = 1;

  constructor(
    private scene: Phaser.Scene,
    readonly heroId: SheetHeroId,
  ) {
    const initKey = heroTierSheetKey(heroId, 1);
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.54);
    this.auraGlow = scene.add
      .image(0, 0, 'fx-glow')
      .setTint(HERO_TINT[heroId].aura)
      .setBlendMode('ADD')
      .setVisible(false);
    this.sprite = scene.add.sprite(0, 0, scene.textures.exists(initKey) ? initKey : '__DEFAULT', 0);
    this.flash = scene.add
      .sprite(0, 0, scene.textures.exists(initKey) ? initKey : '__DEFAULT', 0)
      .setTintFill(0xffffff)
      .setAlpha(0)
      .setVisible(false);
    this.shieldRing = scene.add
      .image(0, 0, 'fx-shock')
      .setTint(HERO_TINT[heroId].shield)
      .setBlendMode('ADD')
      .setVisible(false);
  }

  get body() { return this.sprite; }
  get drawnHeight() { return this.height(this.sprite.scaleY / this.unit); }

  height(scale: number): number {
    return sheetHeroCellMeta(this.heroId, 3, false).refHeight * scale;
  }

  setVisible(v: boolean): void {
    this.sprite.setVisible(v);
    this.shadow.setVisible(v);
    if (!v) {
      this.flash.setVisible(false);
      this.auraGlow.setVisible(false);
      this.shieldRing.setVisible(false);
    }
  }

  update(s: HeroSheetUpdate): void {
    const opts = { saint: s.saint, comboStep: s.comboStep };
    const picked = pickSheetHeroFrame(this.heroId, s.tier, s.anim, s.elapsedMs, s.durationMs, opts);
    let texKey = picked.texKey;
    if (!this.scene.textures.exists(texKey) && s.anim.startsWith('skill')) {
      const t3SkKey = heroSkillsSheetKey(this.heroId, 3);
      if (this.scene.textures.exists(t3SkKey)) texKey = t3SkKey;
    }
    if (!this.scene.textures.exists(texKey)) {
      // Tấm ra chiêu hoặc tấm biến hình chưa kịp tải thì lùi về khung đánh thường của bậc hiện tại
      const fallback = pickSheetHeroFrame(this.heroId, s.tier, /^(skill|saint)/.test(s.anim) ? 'basic' : s.anim, s.elapsedMs, s.durationMs, { comboStep: s.comboStep });
      texKey = fallback.texKey;
      if (!this.scene.textures.exists(texKey)) {
        this.setVisible(false);
        return;
      }
      picked.frame = fallback.frame;
      picked.meta = fallback.meta;
    }

    const alpha = s.alpha ?? 1;
    if (alpha <= 0.01) {
      this.setVisible(false);
      return;
    }

    this.scene.textures.get(texKey).setFilter(0 as Phaser.Textures.FilterMode);
    const { meta, frame } = picked;
    this.unit = this.heroId === 'duongtien' ? sheetHeroCellMeta(this.heroId, 1).refHeight / meta.refHeight : 1;
    const k = s.scale * this.unit;
    const motion = fightSettings().reducedFx ? null : stride(this.heroId, s.anim, s.elapsedMs, s.durationMs ?? 540, s.hurt);
    const size = this.height(s.scale);
    const px = s.x + (motion?.advance ?? 0) * size * s.facing;
    const lift = (s.lift ?? 0) + (motion?.rise ?? 0) * size;
    const py = s.y - lift;
    const depth = s.depthY ?? s.y;
    const ox = meta.anchorX / meta.fw;
    const oy = meta.anchorY / meta.fh;

    if (this.sprite.texture.key !== texKey) this.sprite.setTexture(texKey, frame);
    else if (String(this.sprite.frame.name) !== String(frame)) this.sprite.setFrame(frame);

    this.sprite
      .setOrigin(ox, oy)
      .setPosition(px, py)
      .setScale(k * s.facing, k)
      .setAlpha(alpha)
      .setDepth(depth)
      .setVisible(true);

    const hurt = Math.max(0, Math.min(1, s.hurt ?? 0));
    if (hurt > 0.02) {
      if (this.flash.texture.key !== texKey) this.flash.setTexture(texKey, frame);
      else this.flash.setFrame(frame);
      this.flash
        .setOrigin(ox, oy)
        .setPosition(px, py)
        .setScale(k * s.facing, k)
        .setAlpha(0.55 * hurt * alpha)
        .setDepth(depth + 0.02)
        .setVisible(true);
    } else {
      this.flash.setVisible(false);
    }

    const shadowScale = Math.max(0.42, 1 - Math.max(0, lift) / 220);
    this.shadow
      .setPosition(s.x, s.y + 2)
      .setScale(1.05 * s.scale * shadowScale, 0.82 * s.scale * shadowScale)
      .setAlpha(0.52 * alpha * shadowScale)
      .setDepth(s.y - 1)
      .setVisible(true);

    const auraAmt = Math.max(s.aura ?? 0, s.saint && this.heroId === 'diepham' ? 0.85 : this.heroId === 'megumi' && s.tier >= 4 ? 0.5 : s.tier >= 5 ? 0.35 : s.tier === 4 ? 0.18 : 0);
    if (auraAmt > 0.02) {
      const pulse = 0.88 + 0.14 * Math.sin(s.time * 0.008);
      this.auraGlow
        .setPosition(px, py - size * 0.52)
        .setScale(1.85 * s.scale * pulse, 2.05 * s.scale * pulse)
        .setAlpha(0.28 * auraAmt * alpha)
        .setDepth(depth - 0.1)
        .setVisible(true);
    } else {
      this.auraGlow.setVisible(false);
    }

    if ((s.shield ?? 0) > 0) {
      const pulse = 0.94 + 0.06 * Math.sin(s.time * 0.01);
      this.shieldRing
        .setPosition(px, py - size * 0.48)
        .setScale(0.95 * s.scale * pulse, 1.12 * s.scale * pulse)
        .setAlpha(0.46 * alpha)
        .setDepth(depth + 0.05)
        .setVisible(true);
    } else {
      this.shieldRing.setVisible(false);
    }
  }

  destroy(): void {
    this.sprite.destroy();
    this.flash.destroy();
    this.shadow.destroy();
    this.auraGlow.destroy();
    this.shieldRing.destroy();
  }
}
