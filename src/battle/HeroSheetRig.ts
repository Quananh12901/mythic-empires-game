import type Phaser from 'phaser';
import type { HeroId } from '../config/heroes';
import sheetHeroMeta from '../config/sheetHeroes.json';

/**
 * Bộ nạp và dựng hình riêng cho các tướng chuẩn lưới 4×3 (Lữ Bố & Chú Cuội):
 * - 5 tấm theo bậc tiến hóa (`t1.webp`..`t5.webp`, 4 cột × 3 hàng, mỗi ô 300×300):
 *   - Hàng 0 (0..3): Đứng chờ (Idle)
 *   - Hàng 1 (4..7): Chạy (Run)
 *   - Hàng 2 (8..11): Đánh thường (Attack)
 * - 1 tấm kỹ năng (`skills.webp`, 4 cột × 3 hàng, mỗi ô 300×300):
 *   - Hàng 0 (0..3): Chiêu 1
 *   - Hàng 1 (4..7): Chiêu 2
 *   - Hàng 2 (8..11): Chiêu 3 (Tuyệt kỹ)
 * - Các tấm VFX 4×4 (`256×256` mỗi ô) nền đen, vẽ bằng chế độ hoà trộn `ADD` / `SCREEN`.
 */

export type SheetHeroId = 'lubu' | 'chucuoi';
export type SheetHeroAnim = 'idle' | 'run' | 'basic' | 'skill1' | 'skill2' | 'skill3';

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
  }
>;

export function isSheetHero(id: HeroId): id is SheetHeroId {
  return id === 'lubu' || id === 'chucuoi';
}

export const heroTierSheetKey = (id: SheetHeroId, tier: number) => `sh-${id}-t${Math.min(5, Math.max(1, tier))}`;
export const heroSkillsSheetKey = (id: SheetHeroId, tier = 3) => {
  const t = Math.min(5, Math.max(1, tier));
  return t === 3 ? `sh-${id}-skills` : `sh-${id}-skills-t${t}`;
};

export const HERO_VFX_KEYS = {
  lubuCrescent: 'vfx-lubu-crescent',
  lubuUltimate: 'vfx-lubu-ultimate',
  chucuoiCrescent: 'vfx-chucuoi-crescent',
  chucuoiAscension: 'vfx-chucuoi-ascension',
  chucuoiPillar: 'vfx-chucuoi-pillar',
  moonDomainBg: 'bg-moon-domain',
} as const;

/** Tải trước các tấm bậc tiến hóa, kỹ năng và VFX cần thiết cho cảnh. */
export function preloadSheetHero(
  scene: Phaser.Scene,
  id: SheetHeroId,
  tiers: readonly number[] = [1, 2, 3, 4, 5],
  withCombatAssets = true,
): void {
  const dir = `assets/heroes/${id}`;
  for (const rawTier of tiers) {
    const t = Math.min(5, Math.max(1, rawTier));
    const key = heroTierSheetKey(id, t);
    const m = META[id].tiers[String(t)];
    if (!scene.textures.exists(key)) {
      scene.load.spritesheet(key, `${dir}/t${t}.webp`, { frameWidth: m.fw, frameHeight: m.fh });
    }
  }
  if (!withCombatAssets) return;

  const sm = META[id].skills;
  for (const rawTier of tiers) {
    const t = Math.min(5, Math.max(1, rawTier));
    const skKey = heroSkillsSheetKey(id, t);
    const skFile = t === 3 ? `${dir}/skills.webp` : `${dir}/skills_t${t}.webp`;
    if (!scene.textures.exists(skKey)) {
      scene.load.spritesheet(skKey, skFile, { frameWidth: sm.fw, frameHeight: sm.fh });
    }
  }
  const fallbackSkKey = heroSkillsSheetKey(id, 3);
  if (!scene.textures.exists(fallbackSkKey)) {
    scene.load.spritesheet(fallbackSkKey, `${dir}/skills.webp`, { frameWidth: sm.fw, frameHeight: sm.fh });
  }

  if (id === 'lubu') {
    if (!scene.textures.exists(HERO_VFX_KEYS.lubuCrescent)) {
      scene.load.spritesheet(HERO_VFX_KEYS.lubuCrescent, `${dir}/vfx_crescent.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!scene.textures.exists(HERO_VFX_KEYS.lubuUltimate)) {
      scene.load.spritesheet(HERO_VFX_KEYS.lubuUltimate, `${dir}/vfx_ultimate.webp`, { frameWidth: 256, frameHeight: 256 });
    }
  } else {
    if (!scene.textures.exists(HERO_VFX_KEYS.chucuoiCrescent)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiCrescent, `${dir}/vfx_crescent.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!scene.textures.exists(HERO_VFX_KEYS.chucuoiAscension)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiAscension, `${dir}/vfx_ascension.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!scene.textures.exists(HERO_VFX_KEYS.chucuoiPillar)) {
      scene.load.spritesheet(HERO_VFX_KEYS.chucuoiPillar, `${dir}/vfx_pillar.webp`, { frameWidth: 256, frameHeight: 256 });
    }
    if (!scene.textures.exists(HERO_VFX_KEYS.moonDomainBg)) {
      scene.load.image(HERO_VFX_KEYS.moonDomainBg, 'assets/backgrounds/bg_moon_domain.webp');
    }
  }
}

export function sheetHeroCellMeta(id: SheetHeroId, tier: number, isSkill = false): SheetCellMeta {
  if (isSkill) return META[id].skills;
  return META[id].tiers[String(Math.min(5, Math.max(1, tier)))] ?? META[id].tiers['1'];
}

/** Chọn khoá sheet và chỉ số khung (0..11) theo trạng thái động tác. */
export function pickSheetHeroFrame(
  id: SheetHeroId,
  tier: number,
  anim: SheetHeroAnim,
  elapsedMs: number,
  durationMs = 540,
): { texKey: string; frame: number; meta: SheetCellMeta } {
  const t = Math.min(5, Math.max(1, tier));
  if (anim === 'idle') {
    const f = Math.floor(Math.max(0, elapsedMs) / 165) % 4;
    return { texKey: heroTierSheetKey(id, t), frame: f, meta: sheetHeroCellMeta(id, t, false) };
  }
  if (anim === 'run') {
    const f = 4 + (Math.floor(Math.max(0, elapsedMs) / 95) % 4);
    return { texKey: heroTierSheetKey(id, t), frame: f, meta: sheetHeroCellMeta(id, t, false) };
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
}

/** Dựng một nhân vật Lữ Bố hoặc Chú Cuội trên sân đấu hoặc màn bảo vệ thành. */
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
      .image(0, 0, 'fx-flare')
      .setTint(heroId === 'lubu' ? 0xe63b2e : 0x4fd1c5)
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
      .setTint(heroId === 'lubu' ? 0xff6238 : 0x7ef4e6)
      .setBlendMode('ADD')
      .setVisible(false);
  }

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
    const picked = pickSheetHeroFrame(this.heroId, s.tier, s.anim, s.elapsedMs, s.durationMs);
    let texKey = picked.texKey;
    if (!this.scene.textures.exists(texKey) && s.anim.startsWith('skill')) {
      const t3SkKey = heroSkillsSheetKey(this.heroId, 3);
      if (this.scene.textures.exists(t3SkKey)) texKey = t3SkKey;
    }
    if (!this.scene.textures.exists(texKey)) {
      // Nếu đang dùng skills mà chưa kịp tải thì lùi về khung đánh thường của bậc hiện tại
      const fallback = pickSheetHeroFrame(this.heroId, s.tier, s.anim.startsWith('skill') ? 'basic' : s.anim, s.elapsedMs, s.durationMs);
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
    const lift = s.lift ?? 0;
    const py = s.y - lift;
    const depth = s.depthY ?? s.y;
    const ox = meta.anchorX / meta.fw;
    const oy = meta.anchorY / meta.fh;

    if (this.sprite.texture.key !== texKey) this.sprite.setTexture(texKey, frame);
    else if (String(this.sprite.frame.name) !== String(frame)) this.sprite.setFrame(frame);

    this.sprite
      .setOrigin(ox, oy)
      .setPosition(s.x, py)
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
        .setPosition(s.x, py)
        .setScale(s.scale * s.facing, s.scale)
        .setAlpha(0.55 * hurt * alpha)
        .setDepth(depth + 0.02)
        .setVisible(true);
    } else {
      this.flash.setVisible(false);
    }

    const shadowScale = Math.max(0.42, 1 - lift / 220);
    this.shadow
      .setPosition(s.x, s.y + 2)
      .setScale(1.05 * s.scale * shadowScale, 0.82 * s.scale * shadowScale)
      .setAlpha(0.52 * alpha * shadowScale)
      .setDepth(s.y - 1)
      .setVisible(true);

    const auraAmt = Math.max(s.aura ?? 0, s.tier >= 5 ? 0.35 : s.tier === 4 ? 0.18 : 0);
    if (auraAmt > 0.02) {
      const pulse = 0.88 + 0.14 * Math.sin(s.time * 0.008);
      this.auraGlow
        .setPosition(s.x, py - this.height(s.scale) * 0.52)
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
        .setPosition(s.x, py - this.height(s.scale) * 0.48)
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
