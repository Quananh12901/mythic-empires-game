let counter = 0;

/** Mã định danh ngắn, chạy được cả khi trang mở qua http (không có crypto.randomUUID). */
export function makeId(prefix = 'b'): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.floor(Math.random() * 1e9).toString(36);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}
