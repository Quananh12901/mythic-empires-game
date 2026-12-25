/** Phần tính toán của các mô hình tương tác trong bài học. Thuần số, có kiểm thử. */

/** Tiền gửi mới ở ngân hàng thứ 1..count khi gửi `first` và mỗi ngân hàng giữ lại tỷ lệ `rr`. */
export function depositRounds(first: number, rr: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => first * (1 - rr) ** i);
}

export const moneyMultiplier = (rr: number) => 1 / rr;

export type WaterPhase = 'ice' | 'water' | 'steam';

export function waterPhase(celsius: number): WaterPhase {
  return celsius < 0 ? 'ice' : celsius < 100 ? 'water' : 'steam';
}

export interface ChainBlock {
  data: string;
  /** Mã băm khối trước mà khối này đã ghi lại lúc được tạo. */
  prev: string;
  hash: string;
}

/** Hàm băm minh họa (FNV-1a), không dùng cho bảo mật. */
export function toyHash(text: string): string {
  let v = 0x811c9dc5;
  for (const ch of text) {
    v ^= ch.codePointAt(0)!;
    v = Math.imul(v, 0x01000193);
  }
  return (v >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

export function buildChain(data: string[]): ChainBlock[] {
  const out: ChainBlock[] = [];
  for (const d of data) {
    const prev = out.at(-1)?.hash ?? '000000';
    out.push({ data: d, prev, hash: toyHash(prev + d) });
  }
  return out;
}

/** Khối còn hợp lệ hay không khi dữ liệu thành `data`: khối bị sửa và mọi khối sau nó đều hỏng. */
export function chainValidity(chain: ChainBlock[], data: string[]): { hash: string; ok: boolean }[] {
  let prev = '000000';
  let broken = false;
  return chain.map((b, i) => {
    const hash = toyHash(prev + data[i]);
    broken ||= hash !== b.hash;
    prev = hash;
    return { hash, ok: !broken };
  });
}
