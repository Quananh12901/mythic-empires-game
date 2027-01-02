import { SKILL_TUNING } from '../config/heroes';
import { BASIC_DURATION, COMBO, COMBO_CONFIG, restPose, sampleBasic, sampleCombo, sampleTransform, sampleUltimate, type Hand, type HitKind, type Pose } from './combo';
import { KAEL } from '../config/kael';
import { sampleAvatar, sampleChase, sampleStorm } from './bloodMoves';
import { rampageBeats, sampleRampage, sampleUppercut } from './dragonMoves';

/**
 * Nối hành động của tướng với tư thế và các mốc hiển thị. Đấu trường và trình xem dùng chung,
 * nên những gì thấy trong trình xem đúng là những gì xảy ra trong trận.
 */

export type HeroActionKind = 'idle' | 'run' | 'basic' | 'combo' | 'ultimate' | 'transform' | 'upper' | 'rampage' | 'chase' | 'storm' | 'avatar';

export type CueType = 'whoosh' | 'hit' | 'charge' | 'impact' | 'aftershock' | 'roar' | 'transformBurst' | 'dragonDash';

export interface Cue {
  at: number;
  type: CueType;
  hand?: Hand;
  kind?: HitKind | 'ultimate';
  /** Số thứ tự đòn trong combo. */
  index?: number;
  mult?: number;
  /** Thời lượng (ms) cho âm tụ lực. */
  dur?: number;
  /** Tụ lực của tuyệt kỹ: hiện tên chiêu. */
  ultimate?: boolean;
}

export function actionDuration(kind: HeroActionKind): number {
  switch (kind) {
    case 'basic':
      return BASIC_DURATION;
    case 'combo':
      return COMBO.duration;
    case 'ultimate':
      return SKILL_TUNING.thienlong.castTime;
    case 'transform':
      return SKILL_TUNING.longhoa.castTime;
    case 'upper':
      return SKILL_TUNING.balongtrao.duration;
    case 'rampage':
      return SKILL_TUNING.cuonglong.duration;
    case 'chase':
      return KAEL.chase.duration;
    case 'storm':
      return KAEL.storm.duration;
    case 'avatar':
      return KAEL.avatar.duration;
    default:
      return 1200;
  }
}

export type ActionPose = Pose & { grow?: number; swapped?: boolean };

/** `fists`: số nắm đấm của Pháp Tướng Quyền, để Kael đấm cùng nhịp với pháp tướng. */
export function actionPose(kind: HeroActionKind, ms: number, hand: Hand = 'L', fists?: number): ActionPose {
  // Lúc vẽ, động tác vừa bắt đầu có thể còn thiếu vài ms nữa mới tới mốc 0 (xem battle/smoothView.ts).
  const t = Math.max(0, ms);
  switch (kind) {
    case 'basic':
      return sampleBasic(t, hand, hand === 'L' ? SKILL_TUNING.basic.jabHitAt : SKILL_TUNING.basic.crossHitAt);
    case 'combo':
      return sampleCombo(t);
    case 'ultimate':
      return sampleUltimate(t, SKILL_TUNING.thienlong.hitAt, SKILL_TUNING.thienlong.castTime);
    case 'transform':
      return sampleTransform(t, SKILL_TUNING.longhoa.castTime);
    case 'upper':
      return sampleUppercut(t);
    case 'rampage':
      return sampleRampage(t);
    case 'chase':
      return sampleChase(t);
    case 'storm':
      return sampleStorm(t);
    case 'avatar':
      return sampleAvatar(t, fists);
    default:
      return restPose();
  }
}

export function actionCues(kind: HeroActionKind, hand: Hand = 'L'): Cue[] {
  switch (kind) {
    case 'basic': {
      const at = hand === 'L' ? SKILL_TUNING.basic.jabHitAt : SKILL_TUNING.basic.crossHitAt;
      return [
        { at: 0, type: 'whoosh', hand },
        { at, type: 'hit', hand, kind: hand === 'L' ? 'jab' : 'cross', mult: hand === 'L' ? SKILL_TUNING.basic.jabMult : SKILL_TUNING.basic.crossMult },
      ];
    }
    case 'combo': {
      const cues: Cue[] = [];
      for (const h of COMBO.hits) {
        if (h.kind !== 'finisher') cues.push({ at: h.start, type: 'whoosh', hand: h.hand, index: h.index });
        cues.push({ at: h.at, type: 'hit', hand: h.hand, kind: h.kind, index: h.index, mult: h.mult });
      }
      cues.push({ at: COMBO_CONFIG.charge.from, type: 'charge', dur: COMBO_CONFIG.charge.to - COMBO_CONFIG.charge.from });
      cues.push({ at: COMBO_CONFIG.finisher.hitAt, type: 'impact' });
      cues.push({ at: COMBO_CONFIG.recover.from, type: 'aftershock' });
      cues.push({ at: COMBO_CONFIG.recover.from + 220, type: 'aftershock' });
      return cues.sort((a, b) => a.at - b.at);
    }
    case 'ultimate': {
      const t = SKILL_TUNING.thienlong;
      return [
        { at: 0, type: 'charge', dur: t.hitAt, ultimate: true },
        { at: t.hitAt, type: 'dragonDash' },
        { at: t.hitAt, type: 'hit', kind: 'ultimate', hand: 'R', mult: t.mult },
      ];
    }
    case 'transform': {
      const t = SKILL_TUNING.longhoa;
      return [
        { at: 0, type: 'roar' },
        { at: t.castTime / 2, type: 'transformBurst' },
      ];
    }
    // Chiêu dạng rồng: đòn trúng và các nhịp lớn do sự kiện của mô phỏng điều khiển; ở đây chỉ còn tiếng gió và tụ lực.
    case 'upper':
      return [{ at: SKILL_TUNING.balongtrao.hitAt - 70, type: 'whoosh', hand: 'R' }];
    case 'rampage': {
      const c = SKILL_TUNING.cuonglong;
      const cues: Cue[] = [{ at: 0, type: 'roar' }];
      rampageBeats().forEach((b, i) => cues.push({ at: b.at - 90, type: 'whoosh', hand: i % 2 === 0 ? 'L' : 'R' }));
      const pause = c.firstAt + (c.hits - 2) * c.gap + 130;
      cues.push({ at: pause, type: 'charge', dur: c.finalAt - pause });
      return cues.filter((q) => q.at >= 0);
    }
    default:
      return [];
  }
}

/** Các mốc nằm trong (from, to], dùng khi đồng hồ hiển thị tiến từ `from` đến `to`. */
export function cuesBetween(cues: Cue[], from: number, to: number): Cue[] {
  if (to <= from) return [];
  return cues.filter((c) => c.at > from && c.at <= to);
}
