import { describe, expect, it } from 'vitest';

// Thiếu một dấu } làm trình duyệt bỏ qua cả phần CSS phía sau (bảng Đánh chiếm hiện to hết cỡ).
// Đọc file thẳng từ đĩa vì vitest trả chuỗi rỗng cho file .css.
describe('main.css', () => {
  it('mở và đóng ngoặc nhọn khớp nhau', async () => {
    const fsName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (p: URL, enc: string) => string };
    const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css.length).toBeGreaterThan(1000);
    let depth = 0;
    let min = 0;
    for (const ch of css) {
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      min = Math.min(min, depth);
    }
    expect(min).toBe(0);
    expect(depth).toBe(0);
  });
});
