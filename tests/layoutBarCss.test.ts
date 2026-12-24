import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// `#hud > *` ở main.css bật nhận chạm cho mọi con của HUD. Khung Sửa làng phủ kín màn hình,
// nên thiếu luật mạnh hơn thì cả sân không bấm được (lỗi ở bản 0.11.0).
it('khung Sửa làng cho chạm lọt xuống sân', () => {
  const css = readFileSync('src/styles/layout.css', 'utf8');
  expect(css).toMatch(/#hud > \.le \{[^}]*pointer-events: none/);
});
