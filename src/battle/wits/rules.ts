/** Luật của Trí Chiến: một câu trả lời đổi thành đòn đánh thế nào. Hàm thuần, không biết gì về trận hay giao diện. */
import { WITS, type WitsTraitId } from '../../config/wits';

export interface WitsScore {
  right: number;
  wrong: number;
  /** Số câu đúng liên tiếp đang giữ và dài nhất trong trận. */
  streak: number;
  best: number;
  /** Đang có Khiên Tri Thức: câu sai kế tiếp không mất máu. */
  shield: boolean;
}

export const freshScore = (): WitsScore => ({ right: 0, wrong: 0, streak: 0, best: 0, shield: false });

/** Bậc chiêu của tướng theo chuỗi đúng: chiêu đầu, chiêu thứ hai, rồi tuyệt kỹ. */
export type WitsTier = 1 | 2 | 3;
export const tierOf = (streak: number): WitsTier => (streak >= 3 ? 3 : streak === 2 ? 2 : 1);

export interface WitsTurn {
  side: 'hero' | 'foe';
  /** Phần máu tối đa mà bên kia mất, 0..1. */
  amount: number;
  tier: WitsTier;
  /** Vừa nhận Khiên Tri Thức. */
  shieldGained: boolean;
  /** Khiên vừa đỡ thay câu sai này. */
  shieldUsed: boolean;
  /** Phần máu boss hồi lại. */
  heal: number;
  /** Giáp của boss còn nguyên nên đòn này bị chặn bớt. */
  armored: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Sức đánh theo cấp tướng so với cấp đề xuất. */
export const levelPower = (gap: number): number => clamp(1 + gap * WITS.level.hit, WITS.level.min, WITS.level.max);
/** Mức chịu đòn theo cấp tướng: tướng cấp cao mất ít máu hơn. */
export const levelHurt = (gap: number): number => clamp(1 - gap * WITS.level.hurt, WITS.level.hurtMin, WITS.level.hurtMax);

/** Phần máu boss mất ở một câu đúng. `streak` đã tính cả câu này, `speed` là phần thanh tốc độ còn lại (0..1). */
export function witsDamage(streak: number, speed: number, gap: number, trait: WitsTraitId | null = null): number {
  const chain = 1 + WITS.streakStep * clamp(streak - 1, 0, WITS.streakCap);
  const quick = 1 + WITS.speedBonus * clamp(speed, 0, 1);
  const armor = trait === 'armor' && streak < WITS.armor.breakAt ? 1 - WITS.armor.cut : 1;
  return WITS.hit * chain * quick * armor * levelPower(gap);
}

/** Tính kết quả một câu trả lời. Không đổi `score` cũ, trả bản mới. */
export function resolveAnswer(
  score: WitsScore,
  answer: { correct: boolean; speed: number },
  /** `gap`: tướng hơn cấp đề xuất bao nhiêu (âm là kém). `bite`: phần máu mất khi sai ở cấp đề xuất. */
  fight: { gap: number; trait: WitsTraitId | null; bite: number },
): { score: WitsScore; turn: WitsTurn } {
  if (answer.correct) {
    const streak = score.streak + 1;
    const shieldGained = !score.shield && streak % WITS.shieldEvery === 0;
    return {
      score: { ...score, right: score.right + 1, streak, best: Math.max(score.best, streak), shield: score.shield || shieldGained },
      turn: {
        side: 'hero',
        amount: witsDamage(streak, answer.speed, fight.gap, fight.trait),
        tier: tierOf(streak),
        shieldGained,
        shieldUsed: false,
        heal: 0,
        armored: fight.trait === 'armor' && streak < WITS.armor.breakAt,
      },
    };
  }
  const saved = score.shield;
  const heal = saved ? 0 : fight.trait === 'regen' ? WITS.regen : fight.trait === 'void' ? WITS.voidRegen : 0;
  return {
    score: { ...score, wrong: score.wrong + 1, streak: 0, shield: false },
    turn: { side: 'foe', amount: saved ? 0 : fight.bite * levelHurt(fight.gap), tier: 1, shieldGained: false, shieldUsed: saved, heal, armored: false },
  };
}

/** Thời gian của thanh tốc độ: câu càng dài thì thanh cạn càng chậm. */
export function barMs(prompt: string, choices: readonly string[], trait: WitsTraitId | null = null): number {
  const chars = prompt.length + choices.reduce((n, c) => n + c.length, 0);
  const ms = clamp(WITS.bar.base + chars * WITS.bar.perChar, WITS.bar.min, WITS.bar.max);
  return trait === 'quick' ? ms / 2 : ms;
}

/** Đáp án bị che bao lâu lúc câu hỏi vừa hiện. */
export const veilMs = (trait: WitsTraitId | null): number => (trait === 'frost' || trait === 'void' ? WITS.veilMs : 0);
