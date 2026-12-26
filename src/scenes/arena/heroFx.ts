/** Hiệu ứng chiêu của tướng ở Đấu trường: rồng của Kael, Thánh Thể của Diệp Phàm, Lãnh Địa Mặt Trăng và hiệu ứng lúc tung chiêu. */
import type { ArenaScene } from '../ArenaScene';
import Phaser from 'phaser';
import { ARENA, BattleSim, type BattleEvent } from '../../battle/BattleSim';
import { HERO_VFX_KEYS } from '../../battle/HeroSheetRig';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import * as megumiArenaFx from '../../battle/heroes/megumi/arenaFx';
import * as vanlongArenaFx from '../../battle/heroes/vanlong/arenaFx';
import * as diephamArenaFx from '../../battle/heroes/diepham/arenaFx';
import * as lubuArenaFx from '../../battle/heroes/lubu/arenaFx';
import { moonAmbient } from '../../battle/heroes/chucuoi/domain';
import * as chucuoiArenaFx from '../../battle/heroes/chucuoi/arenaFx';
import * as oneLookFx from '../../battle/heroes/oneLookFx';
import { oneLook } from '../../config/heroArt';
import type { HeroId } from '../../config/heroes';

export function playHeroSkillFx(scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
  playHeroSkillFxByHero(e.heroId)?.(scene, e);
}

export function resetMoonDomainImmediate(scene: ArenaScene): void {
  scene.moonAlpha = 0;
  scene.leafTimer = 0;
  if (scene.moonBg) scene.moonBg.setAlpha(0).setVisible(false);
  if (scene.moonFloorOverlay) scene.moonFloorOverlay.setAlpha(0).setVisible(false);
  if (scene.arenaFloorImg) scene.arenaFloorImg.clearTint();
  for (const t of scene.torchObjs) t.setVisible(true);
}

/** Mặt trống đồng nằm giữa sàn đấu trong lãnh địa. */
const MOON_COURT = { center: { x: ARENA.width / 2, y: (ARENA.floorTop + ARENA.floorBottom) / 2, r: 390 }, squash: 0.27, night: 0, drum: 0.34, depth: -8.1 };

/** Cross-fade mượt nền đấu trường sang Lãnh Địa Mặt Trăng trong suốt thời gian lãnh địa kèm lá đa vàng rơi nhẹ. */
export function updateMoonDomain(scene: ArenaScene, sim: BattleSim, realDt: number, dtVis: number): void {
  const active = scene.phase === 'fight' && (sim.isMoonDomainActive() || (!!sim.foe && sim.ctxRun('foe', () => sim.isMoonDomainActive())));
  const target = active ? 1 : 0;
  if (scene.moonAlpha === target && target === 0) {
    moonAmbient(scene, scene.fx, 0, 0, MOON_COURT);
    return;
  }
  const step = realDt / CHUCUOI_TUNING.caydalentrang.fadeMs;
  if (scene.moonAlpha < target) scene.moonAlpha = Math.min(target, scene.moonAlpha + step);
  else if (scene.moonAlpha > target) scene.moonAlpha = Math.max(target, scene.moonAlpha - step);

  if (scene.moonAlpha <= 0.005) {
    resetMoonDomainImmediate(scene);
    return;
  }

  if (scene.textures.exists(HERO_VFX_KEYS.moonDomainBg) && scene.moonBg.texture.key !== HERO_VFX_KEYS.moonDomainBg) {
    scene.moonBg.setTexture(HERO_VFX_KEYS.moonDomainBg);
    scene.textures.get(HERO_VFX_KEYS.moonDomainBg).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  const view = scene.cameras.main.worldView;
  const w = Math.max(ARENA.width + 260, view.width * 1.06);
  const h = Math.max(760, view.height * 1.06);
  const scale = Math.max(w / Math.max(1, scene.moonBg.width), h / Math.max(1, scene.moonBg.height));
  scene.moonBg
    .setPosition(view.centerX, view.centerY - 10)
    .setScale(scale)
    .setAlpha(scene.moonAlpha)
    .setVisible(true);

  scene.moonFloorOverlay.setAlpha(scene.moonAlpha * 0.72).setVisible(true);
  for (const t of scene.torchObjs) t.setVisible(scene.moonAlpha < 0.55);

  // Chuyển nhẹ sắc thái sàn đá sang đá bạc ánh trăng
  const k = scene.moonAlpha;
  const cr = Math.round(255 - 115 * k);
  const cg = Math.round(255 - 55 * k);
  const cb = 255;
  scene.arenaFloorImg.setTint((cr << 16) | (cg << 8) | cb);

  moonAmbient(scene, scene.fx, k, dtVis, MOON_COURT);
}

/** Hiệu ứng lúc tung chiêu riêng của từng tướng (battle/heroes/<tướng>/arenaFx.ts). */
function playHeroSkillFxByHero(id: HeroId): ((scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>) => void) | undefined {
  switch (id) {
    case 'megumi':
      return megumiArenaFx.playSkillFx;
    case 'vanlong':
      return vanlongArenaFx.playSkillFx;
    case 'diepham':
      return diephamArenaFx.playSkillFx;
    case 'lubu':
      return lubuArenaFx.playSkillFx;
    case 'chucuoi':
      return chucuoiArenaFx.playSkillFx;
    default:
      return oneLook(id) ? oneLookFx.arenaSkill(id) : undefined;
  }
}
