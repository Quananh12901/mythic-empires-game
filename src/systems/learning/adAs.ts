import { crossing } from './curves';

export const AD = { k: 'AD', d: 'down' } as const;
export const SRAS = { k: 'SRAS', d: 'up' } as const;

/** Trên mỗi trục, khung 0..1 ứng với chỉ số 50..150, cân bằng ban đầu ở 100. */
export function equilibrium(ad: number, sras: number) {
  const { x, y } = crossing(AD, SRAS, { AD: ad / 100, SRAS: sras / 100 });
  return { x, y, gdp: Math.round(50 + 100 * x), price: Math.round(50 + 100 * y) };
}

/** Độ dịch của hai đường: [AD, SRAS]. */
export type Shift = readonly [ad: number, sras: number];

/**
 * Hai con đường đưa GDP về mức tự nhiên 100 khi LRAS đứng yên (hai độ dịch cộng lại bằng 0).
 * `wait`: để tự điều chỉnh, giá kỳ vọng đổi nên SRAS dịch. `policy`: chính sách đẩy AD.
 */
export const recovery = {
  wait: ([ad]: Shift): Shift => [ad, ad ? -ad : 0],
  policy: ([, sras]: Shift): Shift => [sras ? -sras : 0, sras],
};
