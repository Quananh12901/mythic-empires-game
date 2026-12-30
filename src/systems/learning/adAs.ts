import { crossing } from './curves';

export const AD = { k: 'AD', d: 'down' } as const;
export const SRAS = { k: 'SRAS', d: 'up' } as const;

/** Trên mỗi trục, khung 0..1 ứng với chỉ số 50..150, cân bằng ban đầu ở 100. */
export function equilibrium(ad: number, sras: number) {
  const { x, y } = crossing(AD, SRAS, { AD: ad / 100, SRAS: sras / 100 });
  return { x, y, gdp: Math.round(50 + 100 * x), price: Math.round(50 + 100 * y) };
}
