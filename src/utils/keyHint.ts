/**
 * Nhắc phím trên các nút trong trận. Điện thoại và máy tính bảng không có bàn phím,
 * nên ở đó ô chiêu ghi "Chiêu 1" và các nhãn khác bỏ phần nhắc phím.
 */
export const NO_KEYS = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** "Biến hình · Phím 3" trên máy có bàn phím, "Biến hình" trên máy chạm. */
export const withKey = (text: string, key: string): string => (NO_KEYS ? text : `${text} · ${key}`);

/** Nhãn của ô chiêu thứ `n` khi không có gì đặc biệt để ghi: tên phím, hoặc "Chiêu n" trên máy chạm. */
export const slotKey = (n: number, key = `Phím ${n}`): string => (NO_KEYS ? `Chiêu ${n}` : key);
