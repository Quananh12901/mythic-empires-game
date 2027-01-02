/**
 * Hiệu ứng dùng chung. Trang bị, quái tinh anh và boss gắn các hiệu ứng này lên đơn vị,
 * hai trận (`BattleSim`, `DefenseSim`) đọc lại qua các hàm dưới đây. Không import gì để dùng được mọi nơi.
 *
 * - Trọng thương: giảm hồi máu (hút máu của Kael, hồi máu của Mahoraga, Trấn Bóng, Khí Huyết...).
 * - Trừ tà: thức thần bị đánh mạnh hơn, Thích Nghi của Mahoraga giảm một nửa tác dụng và không hồi máu.
 * - Choáng: dùng `stunnedUntil` sẵn có của mỗi trận (boss không bị choáng, như mọi chiêu khác).
 * - Hồi máu: hồi theo % máu tối đa, cũng bị Trọng thương giảm.
 * - Phá giáp: giảm phòng thủ. Câm lặng: không dùng được chiêu, không biến hình.
 * - Chiến ý (tăng sức): gây thêm sát thương, đánh nhanh hơn. Khiên: chặn một lượng sát thương.
 * - Mờ mắt (Phệ Quang của La Hầu): đánh hay trượt, không gạt được đòn, và một phần máu hồi được chảy sang La Hầu.
 */

export interface CounterMarks {
  /** Đang bị Trọng thương tới mốc này. */
  grievousUntil?: number;
  /** Đang bị Trừ tà tới mốc này. */
  exorciseUntil?: number;
  /** Đang bị Phá giáp tới mốc này. */
  sunderUntil?: number;
  /** Đang bị Câm lặng tới mốc này. */
  silenceUntil?: number;
  /** Được Chiến ý (tăng công, tốc đánh) tới mốc này. */
  rallyUntil?: number;
  /** Khiên trang bị: lượng còn lại và mốc hết. */
  wardHp?: number;
  wardUntil?: number;
  /** Trụ Băng (công sự): đi chậm lại tới mốc này. */
  chillUntil?: number;
  /** Khiêu khích (Bình Thiên Hống): bị kéo về đánh người có mã `tauntBy` tới mốc này. */
  tauntUntil?: number;
  tauntBy?: number;
  /** Thù Ấn của Nhai Tí: chịu thêm sát thương từ Nhai Tí tới mốc này. */
  grudgeUntil?: number;
  /** Thế thủ của Bình Thiên Hống: giảm sát thương nhận vào và dội đòn tới mốc này. */
  braceUntil?: number;
  /** Bát Trận Đồ ở Đấu trường: quái đứng yên tới mốc này, vẫn ra đòn được. Trận khác dùng `rootedUntil`. */
  snareUntil?: number;
  /** Phệ Quang của La Hầu: mờ mắt tới mốc này. `dimOwed`: máu La Hầu đã nuốt của người này, lấy về ở đòn trúng kế tiếp. */
  dimUntil?: number;
  dimOwed?: number;
  /** Giao Thực của La Hầu: ấn mặt trời (tay vàng) và ấn đêm (tay đen) còn tới mốc nào, và từ mốc nào thì nổ tiếp được. */
  sunBrandUntil?: number;
  nightBrandUntil?: number;
  eruptAgainAt?: number;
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
  slow: { name: 'Làm chậm', desc: 'Chạy chậm hơn, ở Đấu trường còn đánh chậm hơn.' },
  sunder: { name: 'Phá giáp', defCut: 0.3, desc: 'Mất 30% phòng thủ.' },
  silence: { name: 'Câm lặng', desc: 'Không dùng được chiêu, không biến hình (Kael không hóa rồng).' },
  rally: { name: 'Chiến ý', dmg: 0.25, aspd: 0.2, desc: 'Gây thêm 25% sát thương, đánh nhanh hơn 20%.' },
  ward: { name: 'Khiên', desc: 'Chặn sát thương tới khi vỡ hoặc hết giờ.' },
  revive: { name: 'Hồi sinh', desc: 'Đồng đội vừa gục đứng dậy.' },
  /** `miss`: phần đòn đánh trượt. `steal`: phần máu hồi được chảy sang La Hầu. */
  dim: { name: 'Mờ mắt', ms: 3000, miss: 0.2, steal: 0.3, desc: 'Đánh trượt 20% số đòn, không gạt được đòn, 30% lượng máu hồi chảy sang La Hầu.' },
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
  return (isGrievous(u, now) ? 1 - COUNTERS.grievous.healCut : 1) * (active(u.dimUntil, now) ? 1 - COUNTERS.dim.steal : 1);
}

/** Hồi máu cho một người, đã tính Trọng thương và Mờ mắt. Trả về lượng thật sự hồi được. */
export function mend(u: CounterMarks & { hp: number; maxHp: number }, amount: number, now: number): number {
  const gain = Math.max(0, Math.min(u.maxHp - u.hp, Math.round(amount * healFactor(u, now))));
  u.hp += gain;
  if (gain > 0 && active(u.dimUntil, now)) u.dimOwed = (u.dimOwed ?? 0) + (gain * COUNTERS.dim.steal) / (1 - COUNTERS.dim.steal);
  return gain;
}

/** Phệ Quang: làm `foe` mờ mắt và lấy về phần máu đã nuốt của nó. */
export function dim(foe: CounterMarks, now: number): number {
  const owed = foe.dimOwed ?? 0;
  foe.dimOwed = 0;
  foe.dimUntil = now + COUNTERS.dim.ms;
  return owed;
}

/** Đang mờ mắt: không gạt được đòn nào. */
export const isDimmed = (u: CounterMarks, now: number): boolean => active(u.dimUntil, now);

/** Kẻ đang mờ mắt đánh trượt đòn này. Chỉ gọi `roll` khi đang mờ mắt, để trận không có La Hầu giữ nguyên chuỗi ngẫu nhiên. */
export const blinded = (u: CounterMarks | undefined, now: number, roll: () => number): boolean => !!u && active(u.dimUntil, now) && roll() < COUNTERS.dim.miss;

/** Khiên trang bị còn lại. */
export const wardLeft = (u: CounterMarks, now: number): number => (active(u.wardUntil, now) ? (u.wardHp ?? 0) : 0);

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

export type MarkKind = 'grievous' | 'exorcise' | 'sunder' | 'silence' | 'rally';

const MARK_FIELD = {
  grievous: 'grievousUntil',
  exorcise: 'exorciseUntil',
  sunder: 'sunderUntil',
  silence: 'silenceUntil',
  rally: 'rallyUntil',
} as const satisfies Record<MarkKind, keyof CounterMarks>;

/** Gắn một hiệu ứng, giữ mốc xa hơn nếu đang có. */
export function applyMark(u: CounterMarks, kind: MarkKind, until: number): void {
  const f = MARK_FIELD[kind];
  u[f] = Math.max(u[f] ?? 0, until);
}

export function isSilenced(u: CounterMarks, now: number): boolean {
  return active(u.silenceUntil, now);
}

/** Hệ số phòng thủ (Phá giáp). */
export function defFactor(u: CounterMarks, now: number): number {
  return active(u.sunderUntil, now) ? 1 - COUNTERS.sunder.defCut : 1;
}

/** Hệ số sát thương của kẻ đánh (Chiến ý). */
export function rallyDamage(u: CounterMarks | undefined, now: number): number {
  return u && active(u.rallyUntil, now) ? 1 + COUNTERS.rally.dmg : 1;
}

/** Hệ số tốc đánh (Chiến ý): nhân vào số đòn mỗi giây, tức chia khoảng nghỉ giữa hai đòn. */
export function rallyAspd(u: CounterMarks | undefined, now: number): number {
  return u && active(u.rallyUntil, now) ? 1 + COUNTERS.rally.aspd : 1;
}

/** Thêm khiên (lấy lượng lớn hơn nếu đang có khiên còn hạn). */
export function addWard(u: CounterMarks, amount: number, until: number, now: number): void {
  u.wardHp = Math.max(wardLeft(u, now), Math.round(amount));
  u.wardUntil = until;
}

/** Khiên chặn trước: trả về sát thương còn lại sau khi trừ vào khiên. */
export function absorbWard(u: CounterMarks, dmg: number, now: number): number {
  if (dmg <= 0 || !active(u.wardUntil, now) || !u.wardHp) return dmg;
  const take = Math.min(u.wardHp, dmg);
  u.wardHp -= take;
  return dmg - take;
}
