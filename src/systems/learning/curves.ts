/** Hình học của đồ thị cung cầu trong bài học: đường thẳng trong khung 0..1, dịch ngang một đoạn. */
export interface CurveShape {
  k: string;
  d: 'down' | 'up' | 'vert';
}

export type Shifts = Record<string, number>;

/** Hệ số a·x + b·y = c của đường khi dịch ngang `s`. */
function line(d: CurveShape['d'], s: number): [number, number, number] {
  if (d === 'vert') return [1, 0, 0.5 + s];
  return d === 'down' ? [1, 1, 1 + s] : [-1, 1, -s];
}

/** Giao điểm của hai đường. Hai đường song song thì ném lỗi, vì đó là hình khai báo sai. */
export function crossing(p: CurveShape, q: CurveShape, shifts: Shifts): { x: number; y: number } {
  const [a1, b1, c1] = line(p.d, shifts[p.k] ?? 0);
  const [a2, b2, c2] = line(q.d, shifts[q.k] ?? 0);
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-9) throw new Error(`Hai đường ${p.k} và ${q.k} không cắt nhau`);
  return { x: (c1 * b2 - c2 * b1) / det, y: (a1 * c2 - a2 * c1) / det };
}
