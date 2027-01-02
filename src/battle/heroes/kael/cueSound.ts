/** Tiếng, rung và tên của chiêu Kael theo đúng nhịp mô phỏng báo ra. Dùng chung cho Đấu trường và các trận trên sân làng. */
import type Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import { SKILL_TUNING } from '../../../config/heroes';
import { KAEL } from '../../../config/kael';
import type { HeroCueKind } from '../../arena/types';
import type { FightFx } from '../../FightFx';
import { SHAKE_PX, shakeScreen } from '../../screenShake';
import { at } from '../../vfx/kit';

type Beat = { cue: HeroCueKind; n: number; ms: number; x: number; y: number; toX: number; toY: number };

export function cueSound(scene: Phaser.Scene & { fx: FightFx }, e: Beat, name: (title: string, sub?: string) => void): void {
  const shake = (px: number, ms: number) => shakeScreen(scene, px, ms);
  const later = (ms: number, fn: () => void) => at(scene.fx, ms, () => scene.sys.isActive() && fn());
  switch (e.cue) {
    case 'surge':
      sfx.dragon('step');
      break;
    case 'fist':
      // Cú cuối của mưa nắm đấm. Các cú trước đã có tiếng đấm lúc trúng.
      if (e.n === SKILL_TUNING.cuonglong.hits - 1) later(e.ms, () => sfx.boom());
      break;
    case 'gust':
      if (e.n === 0) {
        name('Bão Quyền');
        sfx.dragon('rush');
      } else if (e.n < 8) sfx.dragon('step', e.n);
      else if (e.n > 8) sfx.dragon('rush');
      break;
    case 'gather':
      sfx.dragon('coil');
      break;
    case 'chase': {
      const { hops } = KAEL.chase;
      if (e.n === 0) name('Long Thần Truy Kích');
      if (e.n === hops) sfx.dragon('coil');
      else if (e.n === 0 || e.n > hops) sfx.dragon('rush');
      else sfx.dragon('step', e.n);
      break;
    }
    case 'sunder':
      // Nhiều kẻ cùng nổ một lúc: một tiếng thôi.
      if (e.ms === 0) {
        sfx.dragon('blast');
        shake(SHAKE_PX.heavy, 240);
      }
      break;
    case 'rise':
      name('Pháp Tướng Quyền', `${e.n} nắm đấm`);
      sfx.dragon('rise');
      later(200, () => shake(SHAKE_PX.light, 120));
      later(590, () => {
        sfx.dragon('giant');
        shake(SHAKE_PX.medium, 320);
      });
      break;
    case 'meteor':
      later(e.ms, () => {
        sfx.dragon('fist', e.n);
        if (e.n % 2 === 0) shake(SHAKE_PX.light, 90);
      });
      break;
    case 'merge':
      sfx.dragon('merge');
      break;
    case 'burst': {
      const last = e.x === e.toX && e.y === e.toY;
      sfx.dragon(last ? 'crash' : 'blast');
      shake(SHAKE_PX.heavy, last ? 380 : 220);
      break;
    }
  }
}
