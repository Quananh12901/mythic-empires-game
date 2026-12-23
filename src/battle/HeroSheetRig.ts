import { stride } from './heroMotion';
import { fightSettings } from './fightSettings';
import { hasOrQueued } from './loadGuard';
import { DIEPHAM_TUNING } from '../config/diepham';
import type Phaser from 'phaser';
import type { HeroId } from '../config/heroes';
import sheetHeroMeta from '../config/sheetHeroes.json';

/**
 * Lữ Bố, Chú Cuội và Vân Long dùng lưới 4×3 cho di chuyển và một tấm riêng theo bậc cho chiêu.
 * Diệp Phàm và Megumi dùng lưới 4×2 cho cả di chuyển lẫn chiến đấu. Thánh Thể là tấm riêng.
 * Riêng Ảnh Vương dùng 12 tư thế (4×3).
 * - Các tấm VFX 4×4 (`256×256` mỗi ô) nền đen, vẽ bằng chế độ hoà trộn `ADD` / `SCREEN`.
 */

/** Hết pha lùi lấy đà của cú đấm thứ 3 (ms). */
const DIEPHAM_BACK_END = DIEPHAM_TUNING.basic.backEnd;

export type SheetHeroId = 'lubu' | 'chucuoi' | 'diepham' | 'vanlong' | 'megumi';
/** saint1..3: bộ chiêu dạng Thánh Thể của Diệp Phàm. */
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
  return id === 'lubu' || id === 'chucuoi' || id === 'diepham' || id === 'vanlong' || id === 'megumi';
}

export const heroTierSheetKey = (id: SheetHeroId, tier: number) => `sh-${id}-t${Math.min(5, Math.max(1, tier))}`;
export const heroSkillsSheetKey = (id: SheetHeroId, tier = 3) => {
  const t = Math.min(5, Math.max(1, tier));
  return t === 3 ? `sh-${id}-skills` : `sh-${id}-skills-t${t}`;
};

/** Tấm dạng Thánh Thể của Diệp Phàm. */
export const heroTransformSheetKey = (id: SheetHeroId) => `sh-${id}-tf`;

/** Màu hào quang và khiên của từng tướng. */
const HERO_TINT: Record<SheetHeroId, { aura: number; shield: number }> = {
  lubu: { aura: 0xe63b2e, shield: 0xff6238 },
  chucuoi: { aura: 0x4fd1c5, shield: 0x7ef4e6 },
  diepham: { aura: 0xffc23a, shield: 0xffe08a },
  vanlong: { aura: 0x3fd0c9, shield: 0xb69cff },
  megumi: { aura: 0x7a5cff, shield: 0xa48cff },
};

export const HERO_VFX_KEYS = {
  lubuCrescent: 'vfx-lubu-crescent',
  lubuUltimate: 'vfx-lubu-ultimate',
  chucuoiCrescent: 'vfx-chucuoi-crescent',
  chucuoiAscension: 'vfx-chucuoi-ascension',
  chucuoiPillar: 'vfx-chucuoi-pillar',
  moonDomainBg: 'bg-moon-domain',
  diephamDash: 'vfx-diepham-dash',
  diephamWheel: 'vfx-diepham-wheel',
  diephamAwaken: 'vfx-diepham-awaken',
  diephamCrater: 'vfx-diepham-crater',
  diephamFist: 'vfx-diepham-fist',
  vanlongVortex: 'vfx-vanlong-vortex',
  vanlongLightning: 'vfx-vanlong-lightning',
  vanlongStorm: 'vfx-vanlong-storm',
} as const;

// Một bộ tư thế duy nhất cho cả kết ấn lẫn di chuyển. Không tráo trang phục giữa chiêu.
const painted = (id: SheetHeroId, tier: number) => 'assets/hero-art/units/' + id + '-' + tier + '.webp';
/** Tấm hình đứng, chạy, đánh của một bậc: lưới 4 cột × 3 hàng, ô đầu là tư thế đứng chờ. */
export const sheetHeroUrl = (id: SheetHeroId, tier: number): string =>
  id === 'megumi' && tier === 5 ? 'assets/hero-art/shadow.webp' : id === 'megumi' || id === 'diepham' ? painted(id, tier) : `assets/heroes/${id}/t${tier}.webp`;
const SHADOW_POSES: Partial<Record<SheetHeroAnim, readonly number[]>> = {
  basic: [2, 3, 9, 2],
  skill1: [2, 8, 11, 2],
  skill2: [3, 2, 9, 3],
  skill3: [2, 8, 10, 11],
};

/** Xếp hàng tấm hình của các bậc cho trước; vào trận thì kèm tấm kỹ năng và hiệu ứng. */
export function preloadSheetHero(scene: Phaser.Scene, id: SheetHeroId, tiers: readonly number[], withCombatAssets = true): void {
  const dir = `assets/heroes/${id}`;
  for (const rawTier of tiers) {
    const t = Math.min(5, Math.max(1, rawTier));
    const key = heroTierSheetKey(id, t);
    const m = META[id].tiers[String(t)];
    if (!hasOrQueued(scene, key)) {
      scene.load.spritesheet(key, sheetHeroUrl(id, t), { frameWidth: m.fw, frameHeight: m.fh });
    }
  }
  if (id === 'megumi' || !withCombatAssets) return;
  const tfm = META[id].transform;
  if (tfm && !hasOrQueued(scene, heroTransformSheetKey(id))) {
    scene.load.spritesheet(heroTransformSheetKey(id), painted(id, 6), { frameWidth: tfm.fw, frameHeight: tfm.fh });
  }

  if (id !== 'diepham') {
    const sm = META[id].skills;
    for (const rawTier of tiers) {
      const t = Math.min(5, Math.max(1, rawTier));
      const skKey = heroSkillsSheetKey(id, t);
      const skFile = t === 3 ? `${dir}/skills.webp` : `${dir}/skills_t${t}.webp`;
      if (!hasOrQueued(scene, skKey)) {
        scene.load.spritesheet(skKey, skFile, { frameWidth: sm.fw, frameHeight: sm.fh });
      }
    }
  }

  if (id === 'diepham') {
    const sheets: [string, string][] = [
      [HERO_VFX_KEYS.diephamDash, 'vfx_dash.webp'],
      [HERO_VFX_KEYS.diephamWheel, 'vfx_wheel.webp'],
      [HERO_VFX_KEYS.diephamAwaken, 'vfx_awaken.webp'],
      [HERO_VFX_KEYS.diephamCrater, 'vfx_crater.webp'],
      [HERO_VFX_KEYS.diephamFist, 'vfx_fist.webp'],
    ];
    for (const [key, file] of sheets) {
      if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, `${dir}/${file}`, { frameWidth: 256, frameHeight: 256 });
    }
  } else if (id === 'vanlong') {
    const sheets: [string, string][] = [
      [HERO_VFX_KEYS.vanlongVortex, 'vfx_vortex.webp'],
      [HERO_VFX_KEYS.vanlongLightning, 'vfx_lightning.webp'],
      [HERO_VFX_KEYS.vanlongStorm, 'vfx_storm.webp'],
    ];
    for (const [key, file] of sheets) {
      if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, `${dir}/${file}`, { frameWidth: 256, frameHeight: 256 });
    }
  } else if (id === 'lubu') {
    if (!hasOrQueued(scene, HERO_VFX_KEYS.lubuCrescent)) {
      scene.load.spritesheet(HERO_VFX_KEYS.lubuCrescent, `${dir}/vfx_crescent.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!hasOrQueued(scene, HERO_VFX_KEYS.lubuUltimate)) {
      scene.load.spritesheet(HERO_VFX_KEYS.lubuUltimate, `${dir}/vfx_ultimate.webp`, { frameWidth: 256, frameHeight: 256 });
    }
  } else if (id === 'chucuoi') {
    if (!hasOrQueued(scene, HERO_VFX_KEYS.chucuoiCrescent)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiCrescent, `${dir}/vfx_crescent.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!hasOrQueued(scene, HERO_VFX_KEYS.chucuoiAscension)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiAscension, `${dir}/vfx_ascension.webp`, { frameWidth: 256, frameHeight: 256 });
    }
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
  return META[id].tiers[String(Math.min(5, Math.max(1, tier)))] ?? META[id].tiers['1'];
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

/** Vòng đứng thở của Lữ Bố và Chú Cuội: ba ô đầu, đi rồi về. */
const BREATH = [0, 1, 2, 1];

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
  if (anim === 'basic') {
    const u = Math.max(0, Math.min(0.999, elapsedMs / Math.max(1, durationMs)));
    // Trọng số 4 khung đánh: lấy đà (0.24), lao kích/rìu (0.26), bung đòn (0.28), thu thế (0.22)
    const sub = u < 0.24 ? 0 : u < 0.5 ? 1 : u < 0.78 ? 2 : 3;
    return { texKey: heroTierSheetKey(id, t), frame: 8 + sub, meta: sheetHeroCellMeta(id, t, false) };
  }
  const skKey = heroSkillsSheetKey(id, t);
  const meta = sheetHeroCellMeta(id, t, true);
  const u = Math.max(0, Math.min(0.999, elapsedMs / Math.max(1, durationMs)));
  if (anim === 'skill1') {
    const sub = u < 0.18 ? 0 : u < 0.5 ? 1 : u < 0.8 ? 2 : 3;
    return { texKey: skKey, frame: sub, meta };
  }
  if (anim === 'skill2') {
    const sub = u < 0.25 ? 0 : u < 0.48 ? 1 : u < 0.8 ? 2 : 3;
    return { texKey: skKey, frame: 4 + sub, meta };
  }
  // skill3 (Tuyệt kỹ): tụ khí (0.26) -> nhảy cao / bay lên (0.34) -> giáng đòn / khai mở trăng (0.22) -> dư chấn (0.18)
  const sub = u < 0.26 ? 0 : u < 0.6 ? 1 : u < 0.82 ? 2 : 3;
  return { texKey: skKey, frame: 8 + sub, meta };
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
  /** Diệp Phàm đang ở dạng Thánh Thể: dùng tấm tf. */
  saint?: boolean;
  /** Đòn thứ mấy trong chuỗi 3 đấm (0..2). */
  comboStep?: number;
}

/** Dựng một tướng chuẩn lưới 4×3 (Lữ Bố, Chú Cuội, Diệp Phàm) trên sân đấu hoặc màn bảo vệ thành. */
export class HeroSheetRig {
  private sprite: Phaser.GameObjects.Sprite;
  private flash: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private auraGlow: Phaser.GameObjects.Image;
  private shieldRing: Phaser.GameObjects.Image;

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
  get drawnHeight() { return this.height(this.sprite.scaleY); }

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
      // Nếu đang dùng skills mà chưa kịp tải thì lùi về khung đánh thường của bậc hiện tại
      const fallback = pickSheetHeroFrame(this.heroId, s.tier, s.anim.startsWith('skill') ? 'basic' : s.anim, s.elapsedMs, s.durationMs, { comboStep: s.comboStep });
      texKey = fallback.texKey;
      if (!this.scene.textures.exists(texKey)) {
        this.setVisible(false);
        return;
      }
      picked.frame = fallback.frame;
    }

    const alpha = s.alpha ?? 1;
    if (alpha <= 0.01) {
      this.setVisible(false);
      return;
    }

    this.scene.textures.get(texKey).setFilter(0 as Phaser.Textures.FilterMode);
    const { meta, frame } = picked;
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
      .setScale(s.scale * s.facing, s.scale)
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
        .setScale(s.scale * s.facing, s.scale)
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

    const auraAmt = Math.max(s.aura ?? 0, s.saint ? 0.85 : this.heroId === 'megumi' && s.tier >= 4 ? 0.5 : s.tier >= 5 ? 0.35 : s.tier === 4 ? 0.18 : 0);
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
