/**
 * Hiệu ứng khắc chế dùng chung. Hộ tướng, quái tinh anh, boss (và trang bị sau này) gắn các hiệu ứng này lên đơn vị,
 * hai trận (`BattleSim`, `DefenseSim`) đọc lại qua các hàm dưới đây. Không import gì để dùng được mọi nơi.
 *
 * - Trọng thương: giảm hồi máu (hút máu của Kael, hồi máu của Mahoraga, Trấn Bóng, Khí Huyết...).
 * - Trừ tà: thức thần bị đánh mạnh hơn, Thích Nghi của Mahoraga giảm một nửa tác dụng và không hồi máu.
 * - Choáng: dùng `stunnedUntil` sẵn có của mỗi trận (boss không bị choáng, như mọi chiêu khác).
 * - Hồi máu: hồi theo % máu tối đa, cũng bị Trọng thương giảm.
 */

export interface CounterMarks {
  /** Đang bị Trọng thương tới mốc này. */
  grievousUntil?: number;
  /** Đang bị Trừ tà tới mốc này. */
  exorciseUntil?: number;
}

export const COUNTERS = {
  grievous: {
    name: 'Trọng thương',
    /** Phần hồi máu bị cắt. */
    healCut: 0.5,
    desc: 'Giảm 50% mọi cách hồi máu, kể cả hút máu.',
  },
  exorcise: {
    name: 'Trừ tà',
    /** Thức thần bị Trừ tà nhận sát thương nhân chừng này. */
    shikiDamageMult: 2,
    /** Phần giảm sát thương của Thích Nghi còn giữ lại khi bị Trừ tà. */
    adaptKeep: 0.5,
    desc: 'Thức thần nhận gấp đôi sát thương, Thích Nghi của Mahoraga chỉ còn một nửa tác dụng và không hồi máu.',
  },
  stun: { name: 'Choáng', desc: 'Không di chuyển, không ra đòn.' },
  heal: { name: 'Hồi máu', desc: 'Hồi máu theo % máu tối đa.' },
} as const;

/**
 * Quái tinh anh và boss khắc chế tướng hút máu và thức thần: đòn của chúng gây Trọng thương ngắn,
 * và đánh thức thần mạnh hơn. Thức thần làm boss (Ải Thu Phục) không dùng phần này để giữ nguyên độ khó ải.
 * Đặt `enabled: false` để tắt.
 */
export const FOE_COUNTERS = {
  enabled: true,
  grievousMs: 3000,
  /** Boss và tinh anh đánh thức thần mạnh hơn chừng này (0,5 là +50%). */
  shikiBonus: 0.5,
} as const;

const active = (until: number | undefined, now: number) => until !== undefined && until > now;

export function isGrievous(u: CounterMarks, now: number): boolean {
  return active(u.grievousUntil, now);
}

export function isExorcised(u: CounterMarks, now: number): boolean {
  return active(u.exorciseUntil, now);
}

/** Hệ số nhân cho mọi lượng hồi máu của đơn vị. `shikiRegen`: hồi máu tự nhiên của thức thần (Trừ tà chặn hẳn). */
export function healFactor(u: CounterMarks, now: number, shikiRegen = false): number {
  if (shikiRegen && isExorcised(u, now)) return 0;
  return isGrievous(u, now) ? 1 - COUNTERS.grievous.healCut : 1;
}

/** Sát thương lên thức thần bị Trừ tà. */
export function exorciseDamageMult(u: CounterMarks, now: number, isShiki: boolean): number {
  return isShiki && isExorcised(u, now) ? COUNTERS.exorcise.shikiDamageMult : 1;
}

/**
 * Sát thương sau Thích Nghi: `raw` trước khi giảm, `adapted` sau khi giảm. Bị Trừ tà thì chỉ giữ một nửa phần giảm.
 */
export function adaptedDamage(u: CounterMarks, now: number, raw: number, adapted: number): number {
  if (!isExorcised(u, now)) return adapted;
  return Math.round(raw - (raw - adapted) * COUNTERS.exorcise.adaptKeep);
}

/** Gắn một hiệu ứng, giữ mốc xa hơn nếu đang có. */
export function applyMark(u: CounterMarks, kind: 'grievous' | 'exorcise', until: number): void {
  if (kind === 'grievous') u.grievousUntil = Math.max(u.grievousUntil ?? 0, until);
  else u.exorciseUntil = Math.max(u.exorciseUntil ?? 0, until);
}
