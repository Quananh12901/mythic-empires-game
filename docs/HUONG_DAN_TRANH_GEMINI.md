# Hướng dẫn tạo tranh bằng Gemini cho Mythic Empires

Gemini vẽ, Claude cắt khung và ghép vào game. File này gồm quy tắc chung, câu lệnh mẫu để dán cho Gemini, và cách gửi tranh cho Claude.

Câu lệnh mẫu viết bằng tiếng Anh vì Gemini làm đúng bố cục lưới tốt hơn với tiếng Anh. Chỉ cần thay phần trong ngoặc vuông `[...]`.

## 1. Quy trình

1. Mở Gemini, chọn chế độ tạo ảnh.
2. Đính kèm ảnh mẫu nếu có (xem từng mẫu bên dưới), rồi dán câu lệnh.
3. Tải ảnh về bằng nút tải xuống của Gemini. Không chụp màn hình, không dán ảnh vào chat với Claude: ảnh dán vào chat bị thu nhỏ còn khoảng 750 px và sẽ mờ.
4. Lưu vào thư mục chuyển tranh (mục 5), đặt tên theo quy ước.
5. Nhắn Claude: tranh ở đâu, là gì, dùng cho bậc hoặc nhân vật nào.

## 2. Quy tắc chung cho mọi tấm chuyển động

Đây là những lỗi đã gặp khi ghép tranh Kael, Ngộ Không và quái rừng. Kiểm tra từng điều trước khi gửi.

1. **Lưới đều.** Mọi ô cùng cỡ, ví dụ 4 cột × 6 hàng. Mỗi hàng là một động tác, đọc từ trái sang phải.
2. **Cỡ lớn.** Tối thiểu 1024 px chiều ngang. Tấm 4 × 6 nên là 1024 × 1536.
3. **Nằm gọn trong ô.** Nhân vật, tóc, gậy, áo choàng, mây đều cách mép ô ít nhất 10 px. Tranh vắt sang ô bên cạnh là lỗi gặp nhiều nhất: phần vắt sang bị cắt cụt.
4. **Cùng cỡ, cùng chỗ.** Nhân vật cao bằng nhau ở mọi khung, cùng góc nhìn, chân đứng trên cùng một đường mặt đất trong mỗi hàng. Nếu nhân vật to nhỏ khác nhau giữa các khung, trong game sẽ thấy phình ra co vào.
5. **Nhìn sang phải.** Game tự lật khi nhân vật quay sang trái.
6. **Nền.** Tốt nhất là nền trong suốt thật. Nếu Gemini không làm được thì dùng một màu trơn: đen cho tấm hiệu ứng, trắng hoặc xanh lá cho nhân vật. Không dùng nền ô caro xám trắng: đó là hình vẽ giả trong suốt, Claude không xoá sạch được.
7. **Dấu ngôi sao của Gemini.** Gemini đóng dấu ngôi sao ở góc dưới phải ảnh. Để ô cuối cùng là tư thế phụ (ví dụ trở về đứng chờ), và giữ góc dưới phải ô đó trống. Nếu dấu nằm trên nền trống, Claude xoá được.
8. **Hiệu ứng lớn trong ô của nó.** Mây, lửa, vệt chém, gậy khổng lồ vẽ trong ô của khung đó.
9. **Các bậc tiến hóa giữ nguyên tư thế.** Chỉ đổi trang phục và hào quang, giống 5 tấm Ngộ Không. Luôn đính kèm tấm đã có làm mẫu.

## 3. Câu lệnh mẫu

### 3.1. Tướng mới: tấm chuyển động 4 × 6

Dùng khi tạo một tướng chưa có trong game. Nếu đã có tranh chân dung của tướng, đính kèm để Gemini giữ đúng mặt và trang phục.

```text
Create a 2D game sprite sheet of [character description: e.g. a young fire mage girl with red robes and a short staff], chibi-heroic proportions, detailed hand-painted fantasy style.

Layout: one image, 1024 x 1536 pixels, an exact grid of 4 columns x 6 rows, every cell 256 x 256. Each row is one animation, frames read left to right:
Row 1: idle, 4 frames (breathing, small weight shift)
Row 2: run, 4 frames (full run cycle)
Row 3: [mobility skill, e.g. dash / jump / teleport], 4 frames (start, travel, travel, land)
Row 4: basic attack, 4 frames (wind-up, swing, impact, recover)
Row 5: [special skill], 4 frames
Row 6: [ultimate skill], 4 frames, last frame returns to idle pose

Rules:
- The character faces right in every frame, same camera angle, same size in every frame.
- Feet stand on the same ground line inside every row.
- Keep the whole character and all effects at least 10 px away from the cell borders. Nothing crosses into a neighbouring cell.
- Transparent background (real alpha). If transparency is not possible, use a flat pure white background. No checkerboard pattern.
- No text, no frame numbers, no grid lines.
- Keep the bottom-right corner of the last cell empty.
```

### 3.2. Bậc tiến hóa mới từ tấm mẫu

Đính kèm tấm bậc đã có, ví dụ `assets-src/heroes/wukong_tier3.png`. Câu lệnh này giữ nguyên tư thế, chỉ đổi trang phục.

```text
The attached image is a sprite sheet: 4 columns x 6 rows, 24 frames. Redraw the exact same sprite sheet with the exact same poses, positions, sizes, camera angle, grid and effects, frame by frame. Change only the character's outfit to: [new outfit, e.g. white and gold Buddhist robes, golden halo behind the head, golden circlet].

Keep the face, body proportions, tail, staff and animation identical. Output 1024 x 1536, transparent background (or flat pure white, never a checkerboard). Every frame stays inside its own cell with at least 10 px margin. No text, no grid lines.
```

### 3.3. Quái hoặc đối thủ: hai tấm 4 × 3

Theo đúng bố cục gói quái rừng đã có trong game (`assets-src/enemies/forest/`). Tạo tấm `base` trước, rồi đính kèm tấm `base` khi tạo tấm `extra` để giữ cùng một con.

Tấm base:

```text
Create a 2D game sprite sheet of an enemy: [enemy description, e.g. a cursed forest wolf with glowing green eyes and dark fur]. Detailed hand-painted fantasy style, side view, facing right.

Layout: 4 columns x 3 rows, all cells the same size, image at least 1200 pixels wide.
Row 1: idle, 4 frames
Row 2: run, 4 frames
Row 3: attack, 4 frames (wind-up, lunge, impact, recover)

Same size and same ground line in every frame. At least 10 px margin from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right corner of the last cell empty.
```

Tấm extra (đính kèm tấm base):

```text
Using the attached sprite sheet as the reference for this exact character, create a second sheet with the same cell size, scale, ground line and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (collapse, last frame lying on the ground)
Row 3: [extra move, e.g. howl / special attack], 4 frames
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

### 3.4. Lính: tấm 4 × 3

Đính kèm ảnh lính hiện có trong `assets-src/army/` (ví dụ `0.png`) để giữ đúng hình dạng.

```text
The attached image shows a soldier unit. Create a 2D sprite sheet of this exact soldier, same outfit, colours and weapon, side view, facing right.
Layout: 4 columns x 3 rows, all cells the same size, at least 1024 pixels wide.
Row 1: idle, 4 frames
Row 2: run, 4 frames (clear leg movement, full cycle)
Row 3: attack, 4 frames (wind-up, strike, impact, recover)
Same size and ground line in every frame, at least 10 px margin from cell borders, transparent background (or flat pure white, never a checkerboard). No text, no grid lines.
```

### 3.5. Công trình 5 bậc

Đính kèm `assets-src/townhall_tiers.webp` (5 bậc Nhà chính) làm mẫu bố cục, và `assets-src/buildings.png` làm mẫu phong cách.

```text
The first attached image shows one building drawn in 5 upgrade tiers side by side. The second shows the art style of the game. Create the same kind of image for a [building name, e.g. lumber mill]: 5 tiers in one row, left to right from tier 1 (small, wooden, simple) to tier 5 (large, stone and gold, decorated).

Isometric view exactly like the references, each building standing on a diamond-shaped grass base. All 5 buildings use the same camera angle and the same base size. Even spacing, no building touches another. Transparent background (or flat pure white, never a checkerboard). No text, no labels.
```

Công trình đang cần tranh: Nhà dân, Xưởng gỗ, Mỏ đá, Kho vàng, Nông trại, Học viện, Đại sảnh anh hùng, Tường thành, Giàn giáo.

### 3.6. Biểu tượng

```text
Create 4 game resource icons in one image, a 2 x 2 grid, 1024 x 1024 pixels, each icon centered in its own 512 x 512 cell: top-left gold coins, top-right wood logs, bottom-left stone blocks, bottom-right a glowing blue knowledge orb. Hand-painted fantasy mobile game style matching the attached image. Each icon at least 40 px from its cell borders. Transparent background (or flat pure white). No text.
```

### 3.7. Nền màn chơi

```text
Create a horizontal game background, 1600 x 900 pixels, side view of a fantasy [arena / castle courtyard / cursed forest clearing], hand-painted style matching the attached image. The lower 40% is a flat walkable ground area with no objects on it, because characters will stand there. Keep the center clear. No characters, no text.
```

Nền màn bảo vệ thành cần 1800 × 900, có đường đi từ phải sang trái.

### 3.8. Tấm hiệu ứng

```text
Create a 2D visual effect sprite sheet: [effect, e.g. a golden dragon head bursting forward]. 4 columns x 4 rows, 16 frames, all cells the same size, at least 1024 pixels wide. The effect grows, peaks and fades over the 16 frames. Effect only, no character. Flat pure black background. At least 10 px margin from cell borders. No text, no grid lines.
```

### 3.9. Vẽ lại một khung bị lỗi

Khi Claude báo một khung chưa đạt (ví dụ "`ultimate1` bị mép ô cắt mây"), đính kèm tấm gốc và dùng câu lệnh này.

```text
The attached image is a 4 x 6 sprite sheet. Redraw it identically, but fix row [row number], column [column number]: [problem, e.g. the clouds are cut off by the cell border]. Shrink or rearrange the effects in that frame so everything stays at least 10 px inside its cell. Do not change any other frame. Same size, same transparent background.
```

## 4. Tự kiểm tra trước khi gửi

Mở ảnh, phóng to và xem nhanh:

- [ ] Đếm đủ số cột và hàng, các ô đều nhau.
- [ ] Không có phần nào vắt qua đường chia ô.
- [ ] Nhân vật cao bằng nhau giữa các khung trong cùng hàng.
- [ ] Nhân vật nhìn sang phải.
- [ ] Nền trong suốt hoặc một màu trơn, không phải ô caro.
- [ ] Không có chữ, số khung, đường kẻ lưới.
- [ ] Dấu ngôi sao nằm trên nền trống, không đè lên nhân vật.
- [ ] Ảnh là file tải về, không phải ảnh chụp màn hình, chiều ngang từ 1024 px trở lên.

Nếu sai một hai khung, dùng mẫu 3.9 thay vì tạo lại cả tấm.

## 5. Gửi tranh cho Claude

**Chỗ để.** Dùng một trong hai:

- Thư mục Google Drive riêng cho tranh, ví dụ `Mythic-Tranh`, đồng bộ xuống máy bằng Google Drive cho máy tính (thường là `G:\My Drive\Mythic-Tranh`). Chỉ để tranh trong đó, không đưa thư mục mã nguồn lên Drive.
- Hoặc lưu thẳng vào `Mythic-Empires\assets-src\` theo loại: `heroes\`, `enemies\`, `army\`.

**Tên file.**

| Loại | Tên |
| --- | --- |
| Bậc tướng | `<tướng>_tier<bậc>.png`, ví dụ `wukong_tier2.png` |
| Tướng mới | `<tướng>_tier1.png` |
| Quái | `<quái>_base.png` và `<quái>_extra.png` |
| Lính | `army_<số>_sheet.png` |
| Công trình | `<công trình>_tiers.png`, ví dụ `lumbermill_tiers.png` |
| Nền | `bg_<màn>.png`, ví dụ `bg_arena.png` |
| Hiệu ứng | `fx_<tên>.png` |

**Tin nhắn mẫu cho Claude.**

```text
Tranh mới ở G:\My Drive\Mythic-Tranh\wukong_tier2.png: Ngộ Không bậc II, bản gốc 1024 x 1536, thay bản cũ đang bị mờ.
```

Claude sẽ cắt khung, kiểm tra trên nền tối và nền sáng, ghép vào game, thử trên máy tính và điện thoại, rồi báo lại khung nào cần Gemini vẽ lại.

## 6. Tranh đang cần

Danh sách đầy đủ và mức ưu tiên nằm trong `Mythic-Empires\README.md`, mục "Tài nguyên đồ hoạ còn thiếu". Các mục ưu tiên cao lúc viết file này:

- Tranh 5 bậc cho 7 công trình (mẫu 3.5).
- Tường thành và giàn giáo (mẫu 3.5).
- Hoạt ảnh cho 8 loại lính (mẫu 3.4).
- Quái màn bảo vệ thành: Bóng lính, Bóng tốc, Bóng khổng lồ (mẫu 3.3).
- Thành và cổng nhìn ngang cho màn bảo vệ thành.
- Biểu tượng tài nguyên (mẫu 3.6).
- Bản gốc 1024 × 1536 của Ngộ Không bậc II, IV, V.

## 7. Chân dung Hộ tướng

Bốn Hộ tướng đang mượn chân dung tướng khác và đổi màu. Mỗi người một cuộc trò chuyện mới, gửi đúng một câu lệnh. Lưu tên `support_<mã>.png` (mã: hacnha, phapminh, loicong, thanhlien).

```text
Vẽ chân dung nửa người một nhân vật game thần thoại phương Đông, phong cách tranh vẽ tay giống tướng trong game chiến thuật, nền trong suốt, khổ vuông 1024 x 1024. Nhân vật: Hắc Nha, sát thủ quạ đen, áo choàng lông quạ đen ánh tím, mặt nạ nửa mặt hình mỏ quạ, hai tay đeo móng vuốt thép tẩm độc tím, đôi mắt sáng tím, vài chiếc lông quạ bay quanh.
```

```text
Vẽ chân dung nửa người một nhân vật game thần thoại phương Đông, phong cách tranh vẽ tay giống tướng trong game chiến thuật, nền trong suốt, khổ vuông 1024 x 1024. Nhân vật: Pháp Minh, thiền sư trừ tà, áo cà sa vàng viền đỏ, tràng hạt lớn quanh cổ, một tay cầm chuông đồng, tay kia bắt ấn, sau lưng vầng hào quang vàng có chữ phạn, vẻ mặt điềm tĩnh.
```

```text
Vẽ chân dung nửa người một nhân vật game thần thoại phương Đông, phong cách tranh vẽ tay giống tướng trong game chiến thuật, nền trong suốt, khổ vuông 1024 x 1024. Nhân vật: Lôi Công, thần sấm, giáp bạc xanh lam, râu tóc trắng dựng lên vì điện, tay cầm búa sấm lớn tỏa tia sét xanh, mây giông phía sau.
```

```text
Vẽ chân dung nửa người một nhân vật game thần thoại phương Đông, phong cách tranh vẽ tay giống tướng trong game chiến thuật, nền trong suốt, khổ vuông 1024 x 1024. Nhân vật: Thanh Liên, tiên nữ sen xanh, áo lụa xanh ngọc nhạt, tóc búi cài hoa sen, tay nâng một bông sen có giọt cam lộ phát sáng xanh lá, ánh sáng dịu quanh người.
```
