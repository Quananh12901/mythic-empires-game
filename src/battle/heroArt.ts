import type Phaser from 'phaser';
import { GIANT_BY } from '../config/giant';
import { formKey, hasSkill, HEROES, heroTierOf, type HeroId } from '../config/heroes';
import { fightFrames, preloadKaelFrames } from '../heroes/kaelArt';
import { preloadWukongSheets } from '../heroes/wukongArt';
import { isSheetHero, preloadSheetHero } from './HeroSheetRig';
import { warmHeroArt } from './heroes/warmArt';

/**
 * Xếp hàng tranh trận của các tướng ra sân, mỗi tướng chỉ lấy đúng bậc của mình. Dùng chung cho tướng dẫn đầu,
 * Phó tướng, tướng địch và tướng trấn thủ. Một tướng đủ 5 bậc nặng tới 5 MB nên không nạp cả bộ.
 */
export function preloadFighters(scene: Phaser.Scene, squad: readonly { heroId: HeroId; level: number }[]): void {
  warmHeroArt(scene, squad.map((h) => h.heroId));
  for (const { heroId, level } of squad) {
    const tier = heroTierOf(level, HEROES[heroId]);
    if (heroId === 'kael') preloadKaelFrames(scene, fightFrames(formKey(tier)));
    else if (heroId === 'wukong') preloadWukongSheets(scene, [tier]);
    else if (isSheetHero(heroId)) preloadSheetHero(scene, heroId, [tier], true, !!GIANT_BY[heroId] && hasSkill(heroId, level, GIANT_BY[heroId]));
  }
}
