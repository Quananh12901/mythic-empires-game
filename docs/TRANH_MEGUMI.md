# Tranh cho tướng Megumi và Ải Thu Phục

Bộ câu lệnh để tạo bằng Gemini bản web. Quy tắc chung (lưới đều, cách mép ô 10 px, nhìn sang phải, không nền ô caro, chừa góc dưới phải cho dấu ngôi sao) xem `docs/HUONG_DAN_TRANH_GEMINI.md` mục 2.

Mẹo:

- Câu lệnh tả ngoại hình chứ không ghi tên nhân vật hay tên truyện. Gemini hay từ chối khi gặp tên nhân vật có bản quyền.
- Gemini từ chối thì đổi "Cấp độ tư duy": "Trung bình" trước, rồi mới lên "Cao".
- Mỗi ảnh một cuộc trò chuyện mới. Tấm nào ghi "đính kèm" thì tải ảnh đó lên trước khi dán câu lệnh.
- Lưu tất cả vào `assets-src/megumi/` đúng tên file ghi ở từng mục.

Định dạng khớp với Lữ Bố và Chú Cuội: tấm nhân vật 1200 × 900, lưới 4 cột × 3 hàng, mỗi ô 300 × 300.

## Thứ tự làm

| # | File | Nội dung | Đính kèm |
|---|---|---|---|
| 1 | `t1.png` | Megumi skin 1 (bậc 1–3): đứng, chạy, đánh thường | Không |
| 2 | `skills.png` | Megumi: 3 động tác triệu hồi | `t1.png` |
| 3 | `t2.png` | Skin 2 (bậc 4–5) | `t1.png` |
| 4 | `portraits.png` | 2 chân dung theo skin | `t1.png`, `t2.png` |
| 5 | `dogs_base.png`, `dogs_extra.png` | Ngọc Khuyển | (extra đính kèm base) |
| 6 | `toad_base.png`, `toad_extra.png` | Cóc | như trên |
| 7 | `nue_base.png`, `nue_extra.png` | Nue | như trên |
| 8 | `elephant_base.png`, `elephant_extra.png` | Mãn Tượng | như trên |
| 9 | `deer_base.png`, `deer_extra.png` | Viên Lộc | như trên |
| 10 | `mahoraga_base.png`, `mahoraga_extra.png` | Mahoraga | như trên |
| 11 | `icons.png` | 6 biểu tượng thức thần | Các tấm base |
| 12 | `fx_*.png` | 7 tấm hiệu ứng | Không |
| 13 | `bg_taming_arena.png` | Nền trận Ải Thu Phục | Không |
| 14 | `bg_taming_map.png` | Bản đồ chọn ải | Không |

Hiệu ứng thức thần trồi lên từ bóng, bị thu về, cộng tầng Kế Thừa và đổi ánh sáng theo từng boss sẽ làm bằng code, không cần tranh.

---

## 1. Megumi skin 1 — `t1.png`

```text
Create a 2D game sprite sheet of a slim teenage boy shadow summoner: spiky messy black hair sticking upward, calm sharp dark eyes, wearing a dark navy high-collared school uniform jacket with small gold buttons and dark trousers, black shoes. Cool and quiet expression. Detailed anime-inspired hand-painted fantasy game style, chibi-heroic proportions.

Layout: one image, 1200 x 900 pixels, an exact grid of 4 columns x 3 rows, every cell 300 x 300. Each row is one animation, frames read left to right:
Row 1: idle, 4 frames (calm breathing, hands relaxed, a faint dark shadow at his feet)
Row 2: run, 4 frames (full run cycle, jacket moving)
Row 3: basic attack, 4 frames (raises one hand, forms a small dark shadow orb, flicks it forward, recovers). The orb stays inside the cell.

Rules:
- He faces right in every frame, same camera angle, same size in every frame.
- Feet stand on the same ground line inside every row.
- Keep the whole character and all effects at least 10 px away from the cell borders. Nothing crosses into a neighbouring cell.
- Transparent background (real alpha). If transparency is not possible, use a flat pure white background. No checkerboard pattern.
- No text, no frame numbers, no grid lines.
- Keep the bottom-right corner of the last cell empty.
```

## 2. Megumi động tác triệu hồi — `skills.png` (đính kèm `t1.png`)

```text
The attached image is a sprite sheet of this exact character. Using him as the reference (same face, hair, outfit, size, style and ground line), create a second sprite sheet.

Layout: 1200 x 900 pixels, 4 columns x 3 rows, every cell 300 x 300.
Row 1: summon, 4 frames. He puts both hands together into an animal shadow-puppet hand sign (like a dog head shape), a pool of inky black shadow with a dark blue-violet rim spreads on the ground in front of him.
Row 2: command, 4 frames. He points forward with one arm, the shadow at his feet ripples outward.
Row 3: grand summon, 4 frames. He holds a serious two-handed sign in front of his chest, a large dark shadow pool and swirling shadow wisps rise around him. Last frame returns to the calm idle pose.

Facing right, same size in every frame, at least 10 px margin from every cell border, transparent background (or flat pure white, never a checkerboard). No text, no grid lines. Keep the bottom-right corner of the last cell empty.
```

## 3. Skin thứ hai — `t2.png` (đính kèm `t1.png`)

Megumi chỉ có 2 skin. Skin 1 (`t1.png`) dùng cho bậc 1–3. Skin 2 (`t2.png`) dùng cho bậc 4–5, cùng lúc mở ô thức thần thứ 3.

```text
The attached image is a sprite sheet: 4 columns x 3 rows, 12 frames, 1200 x 900. Redraw the exact same sprite sheet with the exact same poses, positions, sizes, camera angle, grid and effects, frame by frame. Change only his look to: a long black coat with deep indigo lining and glowing violet edges, dark gloves, faint blue-violet glow in his eyes, and inky shadow tendrils rising from the ground around his feet.

Keep the face, hair, body proportions and animation identical. Output 1200 x 900, transparent background (or flat pure white, never a checkerboard). Every frame stays inside its own cell with at least 10 px margin. No text, no grid lines.
```

Tấm chiêu cho skin 2 — `skills_t2.png`: dùng lại câu lệnh trên nhưng đính kèm `skills.png` thay cho `t1.png`. Tấm này làm sau cũng được; chưa có thì skin 2 tạm dùng `skills.png`.

## 4. Chân dung — `portraits.png` (đính kèm `t1.png` và `t2.png`)

```text
The attached images show the same character in two outfits. Create 2 bust portraits of him side by side in one image, 1536 x 768 pixels, 2 cells of 768 x 768:
Left: navy high-collared school uniform, calm face.
Right: long black coat with indigo lining and glowing violet edges, faint blue-violet glowing eyes, dark shadow wisps around him.

Head and shoulders, three-quarter view facing right, centered in each cell with at least 60 px margin, keep the bottom-right corner empty. Detailed anime-inspired hand-painted style. Dark blue-grey plain background inside each portrait. No text.
```

---

## 5–10. Thức thần

Mỗi thức thần làm hai tấm: tấm `base` trước, rồi tấm `extra` có đính kèm tấm `base`. Cùng một con dùng cho cả trận chính lẫn boss trong Ải Thu Phục (boss được phóng to và đổi ánh sáng bằng code).

### Câu lệnh tấm base

```text
Create a 2D game sprite sheet of a summoned shadow creature: [CREATURE]. Detailed anime-inspired hand-painted fantasy game style, side view, facing right.

Layout: one image, 1200 x 900 pixels, 4 columns x 3 rows, every cell 300 x 300.
Row 1: idle, 4 frames
Row 2: [MOVE ROW], 4 frames
Row 3: attack, 4 frames: [ATTACK]

Same size and same ground line in every frame. The whole creature and its effects stay at least 10 px away from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right corner of the last cell empty.
```

### Câu lệnh tấm extra (đính kèm tấm base)

```text
Using the attached sprite sheet as the reference for this exact creature, create a second sheet with the same cell size, scale, ground line and style.
Layout: 1200 x 900 pixels, 4 columns x 3 rows, every cell 300 x 300.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (collapses and melts into a puddle of black shadow, last frame is only a small shadow puddle)
Row 3: [SPECIAL], 4 frames
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines. Keep the bottom-right corner of the last cell empty.
```

### Bảng điền

| File | [CREATURE] | [MOVE ROW] | [ATTACK] | [SPECIAL] |
|---|---|---|---|---|
| `dogs_*` | a pair of large wolf-like dogs standing side by side, one pure white in front and one pure black slightly behind, both with sharp ears and swirling ink-black shadow markings on their faces and legs | run (both dogs running together) | both dogs lunge and bite with crimson claw-slash streaks | howl together, shadow rising from their paws |
| `toad_*` | a big round toad with dark green-black skin, ink shadow patterns on its back and large calm yellow eyes | hop forward | shoots out a long tongue straight forward, wraps it, pulls back | puffs up its body and lets out a dark shadow shockwave ring |
| `nue_*` | a large dark owl-like shadow bird with a smooth white mask-like face plate, huge feathered wings, long taloned legs and crackling blue-white lightning on its feathers | fly forward with wings beating (it is always airborne, same height in every frame) | spreads its wings and fires a bolt of blue-white lightning forward | dives forward with its whole body wrapped in lightning |
| `elephant_*` | a huge sturdy elephant made of dark shadow with deep blue water-like patterns on its skin, thick legs and a long trunk (it fills most of its cell but keeps the 10 px margin) | slow heavy walk | raises its front legs and stomps the ground, a ring of splashing water bursts out | raises its trunk and blasts a powerful stream of water forward |
| `deer_*` | a gentle shadow deer with a round plump body, soft dark fur, and a glowing pale-green ring-shaped halo of antlers on its head | graceful trot | lowers its head and sends a soft beam of pale-green healing light forward | its halo glows brightly and releases a wide wave of green and white sparkles around it |
| `mahoraga_*` | a towering muscular pale grey humanoid guardian with four small wing-like fins on its head, a golden eight-spoked wheel floating above its head, huge bare fists and no weapon (it fills most of its cell but keeps the 10 px margin) | heavy stride | throws a heavy wild punch forward, a shockwave bursting from its fist | the golden wheel above its head turns one notch and glows brightly while it stands firm, a golden pulse around its body |

Hàng `[SPECIAL]` của Mahoraga là hoạt ảnh **thích nghi** (bánh xe xoay một nấc). Các con còn lại dùng hàng này cho chiêu riêng: Ngọc Khuyển tru gọi bóng, Cóc chấn sóng khống chế, Nue lao sét, Mãn Tượng phun nước đẩy lùi, Viên Lộc hồi máu diện rộng.

---

## 11. Biểu tượng thức thần — `icons.png` (đính kèm vài tấm base để giữ đúng hình)

```text
Create 6 round game skill icons in one image, 1536 x 1024 pixels, a grid of 3 columns x 2 rows, each icon centered in its own 512 x 512 cell. Each icon shows the head of a shadow creature from the attached images, inside a dark circular frame with a glowing blue-violet rim:
Top-left: the white and black wolf-like dogs, side by side.
Top-middle: the round dark green toad.
Top-right: the masked owl-like bird with lightning.
Bottom-left: the shadow elephant with water patterns.
Bottom-middle: the deer with the glowing green ring halo.
Bottom-right: the golden eight-spoked wheel above the grey guardian's finned head.
Each icon at least 40 px from its cell borders. Detailed hand-painted style. Flat pure black background. No text.
```

## 12. Hiệu ứng — các tấm `fx_*.png`

Cùng một câu lệnh, thay phần ngoặc vuông:

```text
Create a 2D visual effect sprite sheet: [EFFECT]. 1024 x 1024 pixels, 4 columns x 4 rows, 16 frames, every cell 256 x 256. The effect grows, peaks and fades over the 16 frames. Effect only, no character. Flat pure black background. At least 10 px margin from cell borders. No text, no grid lines.
```

| File | [EFFECT] |
|---|---|
| `fx_shadow_pool.png` | a pool of liquid black shadow with a glowing blue-violet rim spreading on the ground, seen from the side at a low angle, wisps rising from it |
| `fx_shadow_bolt.png` | a small dark shadow orb with a blue-violet glow flying to the right and bursting into dark sparks |
| `fx_claw_slash.png` | three crimson and black claw slash streaks cutting diagonally |
| `fx_chain_lightning.png` | a jagged blue-white lightning bolt crackling horizontally from left to right, branching |
| `fx_water_wave.png` | a curling wave of deep blue water crashing forward to the right with white splash |
| `fx_heal_bloom.png` | soft pale-green and white healing light rising upward with small leaf-like sparkles |
| `fx_adapt_wheel.png` | a golden eight-spoked wheel seen from the front, turning one notch with a bright golden flash and glow rings |

## 13. Nền trận Ải Thu Phục — `bg_taming_arena.png`

Một nền dùng chung cho cả 6 ải. Game sẽ đổi màu ánh sáng theo từng boss, nên nền nên tối và trung tính.

```text
Create a horizontal game background, 1600 x 900 pixels, side view of a mysterious dark ritual ground in a realm of shadows: a wide flat floor of black stone with faint engraved circles, low broken stone pillars far in the background, dark mist, a pale moon behind thin clouds. Mostly dark blue-grey and black colours, low contrast, calm. Hand-painted anime-inspired fantasy style.
The lower 40% is a flat walkable ground area with no objects on it, because characters will stand there. Keep the center clear. No characters, no creatures, no text.
```

## 14. Bản đồ chọn ải — `bg_taming_map.png`

Màn chọn ải: 6 điểm đặt trên tranh này, mình sẽ gắn nút bằng giao diện.

```text
Create a horizontal game map illustration, 1600 x 900 pixels, top-down slightly tilted view of a dark shadow realm: a winding stone path through black mist that connects 6 small round stone ritual altars, going from bottom-left to top-right. The last altar at the top-right is larger with a faint golden glow. Dark blue-grey and violet colours, hand-painted fantasy style. Altars are empty and evenly spaced along the path. No characters, no creatures, no text, no numbers.
```

---

## Gửi lại cho Claude

Lưu tranh vào `assets-src/megumi/` rồi nhắn, ví dụ:

```text
Tranh Megumi đã có ở assets-src/megumi/: t1, skills, dogs_base, dogs_extra, bg_taming_arena.
```

Không cần đợi đủ mọi tấm. Có `t1.png`, `skills.png` và Ngọc Khuyển là mình bắt đầu ghép được.

---

## Câu lệnh điền sẵn cho 5 thức thần còn lại

Ngọc Khuyển đã xong. Các câu lệnh dưới đây chép nguyên văn là dùng được, không cần sửa.

Cách làm cho mỗi con:

1. **Tấm base:** mở cuộc trò chuyện mới, đính kèm `dogs_base.webp` để Gemini vẽ cùng nét với Ngọc Khuyển, rồi dán câu lệnh base.
2. **Tấm extra:** mở cuộc trò chuyện mới, đính kèm tấm base vừa tải về, rồi dán câu lệnh extra.
3. Lưu thành `assets-src/megumi/<tên>_base` và `<tên>_extra` (đuôi `.png` hay `.webp` đều được).

### Cóc — `toad_base`, `toad_extra`

```text
The attached sprite sheet shows the art style to follow. Using the same style, line work, shading, cell size and ground line, create a new 2D game sprite sheet of a different summoned shadow creature: a big round toad with dark green-black skin, swirling ink-black shadow patterns on its back and large calm yellow eyes. Side view, facing right.

Layout: one image, 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: idle, 4 frames (sitting, throat gently puffing)
Row 2: hop forward, 4 frames
Row 3: attack, 3 frames (opens its mouth, shoots out a long tongue straight forward, pulls it back), the 4th cell stays empty

Same size and same ground line in every frame. The whole creature and its effects stay at least 10 px away from every cell border, the tongue too. Flat pure black background. No text, no grid lines. Keep the bottom-right cell empty.
```

```text
Using the attached sprite sheet as the reference for this exact toad, create a second sheet with the same cell size, scale, ground line and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (collapses and melts into a puddle of black shadow, last frame is only a small shadow puddle)
Row 3: special, 3 frames (puffs up its body and lets out a ring-shaped dark shadow shockwave around itself), the 4th cell stays empty
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

### Nue — `nue_base`, `nue_extra`

```text
The attached sprite sheet shows the art style to follow. Using the same style, line work, shading, cell size and scale, create a new 2D game sprite sheet of a different summoned shadow creature: a large dark owl-like bird with a smooth white mask-like face plate, huge dark feathered wings, long taloned legs, and crackling blue-white lightning along its feathers. Side view, facing right. It is always flying, at the same height in every frame, never standing on the ground.

Layout: one image, 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: hover, 4 frames (wings beating slowly)
Row 2: fly forward, 4 frames (strong wing beats)
Row 3: attack, 3 frames (spreads its wings, fires a short bolt of blue-white lightning forward, recovers), the 4th cell stays empty

Same size in every frame. Wing tips, lightning and all effects stay at least 10 px away from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right cell empty.
```

```text
Using the attached sprite sheet as the reference for this exact bird, create a second sheet with the same cell size, scale, flying height and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (knocked back in the air and recovers)
Row 2: defeat, 4 frames (falls down and melts into a puddle of black shadow on the ground, last frame is only a small shadow puddle)
Row 3: special, 3 frames (folds its wings and dives forward with its whole body wrapped in lightning), the 4th cell stays empty
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

### Mãn Tượng — `elephant_base`, `elephant_extra`

```text
The attached sprite sheet shows the art style to follow. Using the same style, line work, shading and cell size, create a new 2D game sprite sheet of a different summoned shadow creature: a huge sturdy elephant made of dark shadow, deep blue flowing water-like patterns on its skin, thick legs, small tusks and a long trunk. Side view, facing right. It is big and fills most of its cell, but still keeps the 10 px margin.

Layout: one image, 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: idle, 4 frames (slow breathing, trunk swaying)
Row 2: heavy walk, 4 frames
Row 3: attack, 3 frames (rears up on its hind legs, stomps down, a ring of splashing water bursts out around its feet), the 4th cell stays empty

Same size and same ground line in every frame. The whole elephant and the water splash stay at least 10 px away from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right cell empty.
```

```text
Using the attached sprite sheet as the reference for this exact elephant, create a second sheet with the same cell size, scale, ground line and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (sinks down and melts into a puddle of black shadow, last frame is only a shadow puddle)
Row 3: special, 3 frames (raises its trunk and blasts a strong stream of water forward), the 4th cell stays empty. The water stream stays inside its cell.
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

### Viên Lộc — `deer_base`, `deer_extra`

```text
The attached sprite sheet shows the art style to follow. Using the same style, line work, shading, cell size and scale, create a new 2D game sprite sheet of a different summoned shadow creature: a gentle shadow deer with a round plump body, soft dark grey fur with ink-black shadow markings, kind eyes, and a glowing pale-green ring-shaped halo above its head in place of antlers. Side view, facing right.

Layout: one image, 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: idle, 4 frames (calm, halo softly glowing)
Row 2: graceful trot, 4 frames
Row 3: action, 3 frames (lowers its head and sends a soft beam of pale-green healing light forward), the 4th cell stays empty

Same size and same ground line in every frame. The whole deer, the halo and the light stay at least 10 px away from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right cell empty.
```

```text
Using the attached sprite sheet as the reference for this exact deer, create a second sheet with the same cell size, scale, ground line and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (lies down and melts into a puddle of black shadow, last frame is only a small shadow puddle)
Row 3: special, 3 frames (its halo glows brightly and releases a wide soft wave of green and white sparkles around it), the 4th cell stays empty
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

### Mahoraga — `mahoraga_base`, `mahoraga_extra`

```text
The attached sprite sheet shows the art style to follow. Using the same style, line work, shading and cell size, create a new 2D game sprite sheet of a different summoned creature: a towering muscular pale grey humanoid guardian with a calm blank face, four small white wing-like fins on its head, a golden eight-spoked wheel floating above its head, huge bare fists and no weapon. Side view, facing right. It is tall and fills most of its cell, but the wheel and fins still keep the 10 px margin from the top.

Layout: one image, 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: idle, 4 frames (standing firm, wheel slowly floating)
Row 2: heavy stride, 4 frames
Row 3: attack, 3 frames (winds up like a wild beast, throws a heavy punch forward, a white shockwave bursts from its fist), the 4th cell stays empty

Same size and same ground line in every frame. The whole figure, the wheel and the shockwave stay at least 10 px away from every cell border. Flat pure black background. No text, no grid lines. Keep the bottom-right cell empty.
```

```text
Using the attached sprite sheet as the reference for this exact guardian, create a second sheet with the same cell size, scale, ground line and style.
Layout: 4 columns x 3 rows.
Row 1: hurt, 4 frames (recoil and recover)
Row 2: defeat, 4 frames (drops to one knee and melts into a puddle of black shadow, the golden wheel fades last, last frame is only a shadow puddle)
Row 3: special, 3 frames (stands firm while the golden wheel above its head turns one notch and glows brightly, a golden pulse around its body), the 4th cell stays empty
Facing right, flat pure black background, at least 10 px margin from cell borders, no text, no grid lines.
```

Mahoraga không cầm vũ khí, đánh tay không như quái thú.

---

## Mahoraga: bộ chiêu riêng

Mahoraga có bộ chiêu riêng như một tướng, nên cần thêm một tấm chiêu và hai tấm hiệu ứng. Làm sau khi đã có `mahoraga_base`.

### Tấm chiêu — `mahoraga_skills` (đính kèm `mahoraga_base`)

```text
Using the attached sprite sheet as the reference for this exact guardian (same face, fins, golden wheel, bare fists, size, style and ground line), create a skill sprite sheet.
Layout: 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: charging rush, 4 frames (drops low like a beast, charges ahead shoulder first, smashes forward with a big uppercut, recovers)
Row 2: ground slam, 4 frames (crouches, leaps up, lands with both fists on the ground, cracked rocks and dust burst around it)
Row 3: wheel judgement, 3 frames (the golden wheel above its head spins fast and blazes with light, it pulls back its fist, then throws one enormous punch that releases a huge golden-white shockwave), the 4th cell stays empty
Facing right, flat pure black background. The figure, wheel, shockwaves and debris stay at least 10 px away from every cell border. No text, no grid lines.
```

### Hiệu ứng

Dùng câu lệnh hiệu ứng ở mục 12, thay phần ngoặc vuông:

| File | [EFFECT] |
|---|---|
| `fx_mahoraga_punch.png` | a huge golden-white shockwave blast bursting forward to the right from a single point, expanding rings of air and glowing sparks |
| `fx_ground_crack.png` | the ground cracking open in a wide ring seen from the side at a low angle, rocks and dust bursting upward, golden light in the cracks |

### Chuỗi đánh thường 3 đòn — `mahoraga_combo` (đính kèm `mahoraga_base`)

Đánh thường của Mahoraga là chuỗi 3 đòn: đòn 1 gồng tay phải ra sau rồi đấm, đòn 2 tương tự bằng tay trái, đòn 3 đấm liên hoàn hai tay. Tấm này thay cho hàng 3 của `mahoraga_base` khi ra đòn.

```text
Using the attached sprite sheet as the reference for this exact guardian (same face, fins, golden wheel, bare fists, size, style and ground line), create an attack combo sprite sheet.
Layout: 4 columns x 3 rows, all cells the same size, the same overall size as the attached image.
Row 1: first punch, 4 frames (pulls its right arm far back and twists its body to wind up, throws a heavy right straight punch forward, impact with a white shockwave at the fist, recovers to a fighting stance)
Row 2: second punch, 4 frames (the same motion with the left arm: pulls the left arm far back, throws a heavy left straight punch, impact with a white shockwave, recovers)
Row 3: punch flurry, 3 frames (plants its feet and throws rapid alternating punches with both fists, motion blur and many small white impact bursts in front of it, each frame shows different fist positions), the 4th cell stays empty
Facing right, same size and ground line in every frame, flat pure black background. The figure, wheel and shockwaves stay at least 10 px away from every cell border. No text, no grid lines.
```
