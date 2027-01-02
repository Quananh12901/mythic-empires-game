# Quy chuẩn đồ hoạ Mythic Empires

Mọi tranh mới (tướng, lính, quái, công trình, hiệu ứng) theo bộ này để đồng bộ. Lấy bản đồ `public/assets/map.jpg` và công trình trong `public/assets/buildings/` làm chuẩn, vì chúng đang đồng bộ nhất.

## Chỗ đang lệch

Mỗi nhóm nhân vật đang theo một kiểu: Ngộ Không là chibi vẽ tay nhỏ, lính là chibi viền đậm, Mahoraga là anime mảng phẳng, Kael gần tỉ lệ người thật.

## Quy chuẩn

| Mục | Chuẩn |
|---|---|
| Phong cách | Fantasy chiến thuật vui tươi, tô khối mềm như dựng 3D, không tô phẳng kiểu anime |
| Ánh sáng | Một nguồn từ trên bên trái, ấm; bóng đổ phía dưới bên phải |
| Màu | Tươi, bão hoà cao: xanh cỏ, xanh lam mái nhà, vàng kim, đỏ tươi |
| Viền | Viền mảnh màu nâu sẫm, không viền đen dày |
| Tỉ lệ người | Cao khoảng 2,5 đầu; tay, vũ khí to vừa để đọc được khi thu nhỏ |
| Góc nhìn | Nghiêng 3/4, hơi từ trên xuống, nhìn sang phải |
| Nền | Trong suốt thật; không chữ, không kẻ lưới, không ô caro |

## Đoạn chèn vào mọi câu lệnh vẽ (tiếng Anh)

```text
Art style: bright fantasy strategy game, soft volumetric shading like a stylised 3D render, not flat anime cel shading. One warm light from the upper left. Saturated colours. Thin dark-brown outline, no heavy black outline. About 2.5 heads tall. 3/4 view slightly from above, facing right. Real transparent background, no text, no grid lines, no checkerboard.
```

## Phân việc

| Việc | Ai làm |
|---|---|
| Soạn câu lệnh, cắt khung, gắn vào game, viết code | Claude |
| Vẽ tranh và khung hoạt cảnh (mô hình mạnh nhất, mức suy nghĩ tối đa) | ChatGPT Plus |
| Chơi thử trên bản đã đưa lên mạng và nhận xét | ChatGPT |
| Duyệt tranh và quyết định | Người dùng |

## Mẫu thử: Ngộ Không bậc III, đánh thường 8 khung

Đính kèm `assets-src/heroes/wukong_tier3.png`.

```text
The attached image is my current sprite sheet of Sun Wukong (4 columns x 6 rows). Keep exactly the same character: face, golden armour, red scarf, long feathers, tail and staff. Row 4 is his basic staff attack with only 4 frames. Draw a new, smoother version of that attack with 8 frames.

Layout: one landscape image 1536 x 1024, an exact grid of 4 columns x 2 rows, every cell 384 x 512, frames read left to right then top to bottom: 1 ready stance, 2 wind-up begins, 3 full wind-up, 4 swing starts, 5 impact with the staff fully extended to the right, 6 follow-through, 7 recovering, 8 back to the ready stance.

Same character size in every frame. Feet on the same ground line. Nothing crosses a cell border; keep at least 16 px margin. No slash effects, the game adds them.

Art style: bright fantasy strategy game, soft volumetric shading like a stylised 3D render, not flat anime cel shading. One warm light from the upper left. Saturated colours. Thin dark-brown outline. About 2.5 heads tall. 3/4 view slightly from above, facing right. Real transparent background, no text, no grid lines, no checkerboard.
```

## Vẽ lại công trình theo tấm 2x2

Mỗi lượt vẽ xin một ảnh chứa 4 công trình để đỡ tốn lượt.

1. Ghép 4 sprite cũ thành một tấm 2x2 nền trong suốt, kèm một công trình đã vẽ lại (ví dụ `academy_t3.webp`) làm mẫu phong cách.
2. Lưu ảnh ChatGPT trả về vào `assets-src/buildings/chatgpt/`. Góc nào để trống thì xem kỹ: `sheet9.png` có một mảng sáng thừa ở góc dưới phải, `sheet9_clean.png` là bản đã xoá và là bản dùng để cắt.
3. Cắt và căn: `python tools/fit_building_sheet.py <tấm.png>:<tên trên trái>,<trên phải>,<dưới trái>,<dưới phải> [tấm khác:...]`. Lệnh ghi ảnh vào `public/assets/buildings/` và sửa khung, điểm neo trong `spriteMeta.json`. Ghi `-` thay cho tên để bỏ qua một ô.

Khuôn cũ có nền cỏ rộng hơn 500 px (Lò rèn) thì lệnh thu ảnh còn một nửa. Mọi nhà hiện cùng cỡ trên bản đồ nên ảnh to hơn chỉ tốn dung lượng.

Đã vẽ lại đủ 5 bậc: Học viện, Nhà dân, Nông trại, Xưởng gỗ, Mỏ đá, Kho vàng, Lò rèn, Đại sảnh anh hùng. Tường thành cũng đủ 5 bậc, cắt theo cách riêng ở mục dưới. Chưa vẽ lại: Nhà chính Hoang Cổ, Nguyệt Tộc, Tam Quốc.
Chạy `npm run buildings` sẽ ghi đè các ảnh này bằng tranh cũ.

## Tấm nhiều vật vẽ bằng Gemini

Từ bản 0.9.0, đồ vật nhỏ được vẽ chung một tấm lưới rồi cắt bằng `python tools/cut_sheets.py <tên>`. Không kèm tên thì cắt mọi tấm.

| Tên | Tấm gốc trong `assets-src/` | Nội dung |
|---|---|---|
| `modes` | `campaign/modes_sheet.png`, `campaign/mode_{assault,hold,tide,pvp}.png` | 7 thẻ chế độ, lưới 3×3 ngăn bằng vạch đen. Bốn thẻ Đánh làng, Giữ làng, Thú triều, Đấu người chơi mỗi thẻ một tấm |
| `vominh` | `campaign/vominh_sheet.png` | Boss Vô Minh của Trí Chiến, 4×2 nền đen |
| `icons`, `hud`, `chests` | `result/` | Huy hiệu thắng thua và kỷ nguyên, nút của làng, 4 rương đóng và mở |
| `treasures`, `xp` | `items/` | 8 trang bị, thẻ XP tướng |
| `folk`, `props`, `ages` | `village/` | Dân làng, đồ trang trí và thú, đồ trưng của 5 kỷ nguyên |
| `maps` | `village/map_*.png` | Nền làng của 5 nền văn minh, 2508×1412 |
| `heroes` | `heroes/full/*.png` | Tranh toàn thân ở Đại sảnh tướng |
| `troops` | `army/sheets/` | 7 loại lính và 6 loại quân công thành (20 đến 25), 12 tư thế mỗi loại, ghi `armyFrames.json`. `troops:20,21` chỉ cắt hai loại đó |
| `defense` | `buildings/defense/*_tiers.png` | Sáu tháp, Bẫy Chông và Doanh trại, mỗi tấm 5 bậc, ghi `spriteMeta.json` |
| `rubble` | `buildings/defense/rubble_sheet.png` | Năm đống đổ nát thay chỗ công trình đã sập khi đánh làng |
| `walls` | `buildings/walls_sheet.png` | Tường 5 bậc: tháp, trụ, đoạn tường, ghi `wallFrames.json` |
| `fortress` | `lane/castle_ally_night.png` | Thành ta dưới trăng đỏ, vẽ cho chế độ Tử thủ đã bỏ |

Quy ước khi xin tranh:

- Nền hồng trơn cho vật rời. Nền đen cho vật có khói hoặc quầng phép. Vạch đen giữa các ô cho tranh có khung cảnh.
- Để trống ô cuối, vì Gemini đóng dấu ngôi sao ở góc dưới phải. Vật không được lấn sang ô đó.
- Mỗi vật cách vật bên cạnh một khoảng nền trống. Công cụ chia ô theo tâm của từng mảng hình, hai vật dính nhau sẽ bị coi là một.
- Tấm nền hồng có quầng sáng thì bật `glow`. Tấm có vật màu hồng thật (hoa) thì không bật, vì hoa sẽ bị mờ.

## Vẽ lại tướng theo tấm 4x6

Lữ Bố, Chú Cuội và Vân Long mỗi bậc có 24 tư thế. Một lượt vẽ xin một tấm 1024x1536, 4 cột x 6 hàng.

1. Ghép tấm mẫu nền đen: 3 hàng đầu là `t<bậc>.webp`, 3 hàng sau là `skills_t<bậc>.webp` (bậc III là `skills.webp`). Kèm `assets-src/heroes/chatgpt/lubu_t3.png` làm mẫu phong cách.
2. Dặn rõ: cả 24 ô mặc đúng trang phục của 3 hàng đầu. Tranh chiêu cũ của Lữ Bố và Chú Cuội dùng chung giáp bậc III cho mọi bậc.
3. Lưu vào `assets-src/heroes/chatgpt/<tướng>_t<bậc>.png` rồi chạy `python tools/fit_hero_sheet.py <tướng>:<bậc> ...`.

Đã vẽ lại đủ 5 bậc của ba tướng này. Vân Long và Ngộ Không bậc I đến IV sau đó thay bằng tranh Gemini (mục dưới). Kael, Diệp Phàm, Megumi, quái (`hero-art/units`) và lính đã sạch viền nên giữ nguyên.
Chạy `npm run civpacks` hoặc `npm run vanlong` sẽ ghi đè tranh mới bằng tranh cũ.

## Đồng bộ tướng với chân dung bằng Gemini

Ngộ Không (bậc I đến IV) và Vân Long (đủ 5 bậc) vẽ theo cách này. Tranh gốc ở `assets-src/heroes/gemini/`.

1. Chọn một tấm tư thế làm gốc cho mọi bậc. Mỗi bậc gửi Gemini đúng tấm đó kèm chân dung của bậc, dặn giữ nguyên tư thế, vị trí, cỡ hình và chỉ đổi trang phục theo chân dung.
2. Xin nền đen thuần, chừa trống lề phải và lề dưới để dấu ngôi sao của Gemini không đè lên hình. Vân Long: 24 tư thế nằm trong 90% bề ngang và 92% bề cao.
3. Lưu thành `<tướng>_t<bậc>.png` rồi chạy `python tools/cut_gemini_heroes.py <tướng>:<bậc>` (không tham số thì cắt hết, khoảng 40 giây). Công cụ tách nền đen, giữ quầng phép trong mờ và căn chân.

Ngộ Không giữ dáng đứng ngầu của `celestial.webp`, không dùng dáng ngồi xổm. Vân Long vẽ cùng cỡ ở mọi bậc, game tự phóng to dần bằng `growByTier`.

## Nền trận, bản đồ làng và biểu tượng Ân Điển

Ảnh gốc ở `assets-src/scenes/`, xuất sang `public/` bằng `python tools/apply_scenes.py`. Kèm tên tệp (không có đuôi) thì chỉ xuất ảnh đó, ví dụ `python tools/apply_scenes.py shadow-court`:

- `<vùng>-court.png`: nền Đấu trường, vùng lấy theo `src/config/terrain.ts`.
- `<tên>-field.png`: nền của Thủ thành và Công thành đã gỡ; `<tên>-lanes-field` còn dùng để cắt nền thẻ lính.
- `village-<nền văn minh>.png`: bản đồ làng cũ, 1672x941. Từ bản 0.9.0 game dùng bản nét hơn ở `assets-src/village/map_<nền văn minh>.png`, xuất bằng `python tools/cut_sheets.py maps`. Có bản đó thì `apply_scenes.py` bỏ qua bản cũ. Bãi cỏ giữa phải khớp `meadow.webp`, vì lưới xây dựng phủ đúng khung ảnh (game kéo ảnh ra 2280x1283).
- `blessings.png`: 10 biểu tượng, tấm 5x2 nền hồng.

Bảy nền sân trống (Vượt ải, Tháp, Lãnh thổ, Thử trận) để riêng ở `assets-src/battlefields/`, xuất bằng `python tools/cut_battlefields.py`. Câu lệnh vẽ và cách thêm vùng mới ở `docs/TRANH_CHIEN_TRUONG.md`.
