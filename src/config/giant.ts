/**
 * Dạng khổng lồ có hạn giờ ở cấp 100: Pháp Tướng của Dương Tiễn và Toàn Thực của La Hầu.
 * Các trường nằm thẳng trên đơn vị (tướng chính, Phó tướng, tướng địch), mọi sân đấu hỏi qua các hàm ở đây.
 * Phần riêng của từng tướng (hút máu, trần sát thương, không gục) ở config/duongtien.ts và config/nhatthuc.ts.
 */
import { DUONGTIEN_TUNING } from './duongtien';
import { type BloodState, sleepDragon } from './kael';
import { SUN, type SunState } from './nhatthuc';

export type GiantId = 'duongtien' | 'nhatthuc';

/** Phần nhớ của nội tại ở tướng tự đánh. Cách dùng từng trường nằm trong config/soloTraits.ts. */
export interface SoloState {
  /** Vừa lướt được chừng này (px) khi bắt đầu chiêu đang ra, để đường lướt không dài hơn của thống lĩnh. */
  dashed: number;
  /** Tầng nội tại riêng của tướng: Huyết Mạch, Sát Thần, Long Châu, Bình Thiên, Kiếm Ý, Thấu Thị. */
  stacks: number;
  /** Số tầng vừa trút vào chiêu đang ra (Long Châu Sấm Dậy, Kiếm Triều). */
  charge: number;
  /** Dồn dần tỉ lệ chí mạng, đủ 1 thì cú đó chí mạng. */
  luck: number;
  /** Khiên tự bật được lần tới từ lúc này. */
  guardAt: number;
  /** Đòn đánh thường kế tiếp mạnh hơn, đi nhanh, không đòn nào chạm được, Thánh Thể của Diệp Phàm: còn tới các mốc này. */
  boldUntil: number;
  hasteUntil: number;
  safeUntil: number;
  saintUntil: number;
  /** Đèn Thất Tinh còn sáng. */
  lamps: number;
  /** Đã dùng lần đứng dậy duy nhất của trận. */
  risen: boolean;
}

export const freshSolo = (risen = false): SoloState => ({ dashed: 0, stacks: 0, charge: 0, luck: 0, guardAt: 0, boldUntil: 0, hasteUntil: 0, safeUntil: 0, saintUntil: 0, lamps: 0, risen });

export interface GiantForm extends SunState, BloodState {
  solo?: SoloState;
  /** Tướng nào đang mang dạng này. */
  giantOf?: GiantId;
  /** Bắt đầu lúc nào, còn tới lúc nào (thiếu là đang ở hình người), và vừa hết lúc nào. */
  giantFrom?: number;
  giantUntil?: number;
  giantOffAt?: number;
}

/** Thời gian giữ dạng, cỡ thân, đoạn lớn lên, tầm đánh và tốc đánh của từng dạng. */
export const GIANTS: Record<GiantId, { ms: number; size: number; growMs: number; reach: number; aspd: number }> = {
  duongtien: DUONGTIEN_TUNING.phaptuong,
  nhatthuc: SUN.form,
};

/** Kỹ năng mở dạng khổng lồ của từng tướng. */
export const GIANT_BY: Partial<Record<string, string>> = { duongtien: 'phaptuong', nhatthuc: 'toanthuc' } satisfies Record<GiantId, string>;

export const isGiant = (f: GiantForm): boolean => f.giantUntil !== undefined;

export function growGiant(f: GiantForm, of: GiantId, now: number): void {
  f.giantOf = of;
  f.giantFrom = now;
  f.giantUntil = now + GIANTS[of].ms;
  f.giantOffAt = undefined;
}

/** Về hình người. La Hầu thì mặt trời đã vỡ, phải ăn lại từ đầu. */
export function shrinkGiant(f: GiantForm, now: number): void {
  f.giantFrom = f.giantUntil = f.eaten = undefined;
  f.giantOffAt = now;
}

/** Tướng vừa gục: bỏ mọi dạng biến hình, kể cả dạng rồng và Long Huyết của Kael, nội tại đếm lại từ đầu. */
export function dropForms(f: GiantForm & { dragon?: boolean }): void {
  dropGiant(f);
  sleepDragon(f);
  f.solo = f.solo && freshSolo(f.solo.risen);
}

/** Bỏ dạng này ngay, không có đoạn thu nhỏ: lúc gục hoặc khi thân này đổi sang tướng khác. */
export function dropGiant(f: GiantForm): void {
  f.giantOf = undefined;
  f.giantFrom = f.giantUntil = f.giantOffAt = undefined;
  f.eaten = f.haloAt = f.shell = f.soaked = undefined;
}

/** Đổi tướng giữa chừng: dạng này và phần mặt trời đã ăn đi theo tướng sang thân mới. */
export function moveGiant(from: GiantForm, to: GiantForm): void {
  to.giantOf = from.giantOf;
  to.giantFrom = from.giantFrom;
  to.giantUntil = from.giantUntil;
  to.eaten = from.eaten;
  dropGiant(from);
}

/** Cỡ thân đang vẽ: lớn dần trong `growMs` đầu, thu về trong `growMs` sau khi hết dạng. */
export function giantSize(f: GiantForm, now: number): number {
  const c = GIANTS[f.giantOf ?? 'duongtien'];
  const since = f.giantUntil !== undefined ? now - (f.giantFrom ?? 0) : f.giantOffAt !== undefined ? c.growMs - (now - f.giantOffAt) : 0;
  const u = Math.max(0, Math.min(1, since / c.growMs));
  return 1 + (c.size - 1) * u * u * (3 - 2 * u);
}
