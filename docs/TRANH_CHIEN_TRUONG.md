# Tranh chiến trường và biểu tượng Xung phong

Bảy nền sân của các trận trên sân trống (Vượt ải, Tháp, đánh chiếm ô Lãnh thổ, Thử trận) và một biểu tượng nút, vẽ bằng Gemini bản web ngày 01 và 02/01/2027. File này ghi lại câu lệnh đã dùng, để vẽ thêm vùng mới mà vẫn cùng góc nhìn và cùng nét. Quy tắc chung ở `docs/HUONG_DAN_TRANH_GEMINI.md`.

## Quy định chung

- Cỡ 16:9, 2K, ra ảnh 2720×1530. Mỗi tấm một cuộc trò chuyện mới, mô hình Neon, mức suy nghĩ Trung bình.
- Đính kèm `public/assets/landing/village-tamquoc.webp` để lấy góc nhìn và nét vẽ.
- Khoảng ba phần tư giữa tranh là bãi trống, phẳng, đều màu. Cây, đá, nhà chỉ nằm ở bốn mép và bốn góc. Có vật cao ở giữa thì tướng đi xuyên qua nó.
- Đất có độ sáng vừa. Đất quá sáng làm chìm quái trắng và chiêu trắng, nên hai tấm `frost` và `desert` được hạ sáng lúc cắt.
- Ô Lãnh thổ của một nền văn minh không cần tranh riêng. Trận ở đó dùng nền làng của nền văn minh đó.

## Các tấm tranh

Ảnh gốc ở `assets-src/battlefields/<mã>.png`, ảnh dùng trong game ở `public/assets/battlefields/<mã>.webp`.

| Mã | Dùng ở | Hạt bay trên sân |
| --- | --- | --- |
| `forest` | Chương 1 Vượt ải, Tháp, ô rừng | Đom đóm, lá bay |
| `shadow` | Chương 2 Vượt ải | Đốm sáng tím, sương |
| `inferno` | Chương 3 Vượt ải, Tháp | Tàn lửa bay lên, tro |
| `sky` | Chương 4 Vượt ải, Tháp | Cánh hoa, mây trôi |
| `frost` | Chương 5 Vượt ải, Tháp | Tuyết rơi |
| `desert` | Chương 6 Vượt ải, Tháp | Bụi cát, vệt gió |
| `mine` | Tháp, ô mỏ | Ánh tinh thể, bụi |

## Câu lệnh

Phần chung, thay ba chỗ trong ngoặc nhọn bằng lời tả của từng vùng ở dưới:

```text
Use the attached picture only as a guide for the camera angle and the painting style. Paint a brand new battlefield background in the same style: a wide empty open field seen from high above at the same slight tilt, for a bright fantasy strategy game. Place: <place>. The middle of the picture, about 75 percent of the width and 75 percent of the height, is flat open ground of <ground>. The ground is even in tone, calm and uncluttered, with nothing tall on it. All scenery stays along the four edges and the four corners like a natural frame: <scenery>. Soft volumetric shading, rich saturated colours, one warm light from the upper left, crisp fine detail. No people, no animals, no buildings in the middle, no text, no border lines, no logo.
```

### `forest`

- Place: a clearing in an ancient spirit forest
- Ground: deep green short grass mixed with brown trampled earth, medium tone and not bright yellow, with a few fallen leaves, tiny flowers and small stones
- Scenery: giant old trees with thick roots and hanging vines, a clear stream with a small waterfall and stepping stones, mossy stone statues, glowing green and blue mushrooms, ferns, a broken wooden cart, moss covered stone lanterns, soft rays of sun through the leaves

### `mine`

- Place: a huge open crystal mine
- Ground: packed slate blue-grey rock and brown gravel, medium dark tone, with a few small blue crystal chips, old wheel tracks and small stones
- Scenery: giant glowing blue and cyan crystals growing from rock walls, wooden mine entrances held by beams, rails with a mine cart full of crystals, stacks of wooden crates and barrels, a wooden crane, ladders, warm hanging lanterns, an underground stream with glowing water

### `frost`

- Place: a frozen land of snow and ice
- Ground: soft blue-grey packed snow, medium tone and not pure white, with a few patches of smooth pale blue ice, faint wind ripples and small frosty pebbles
- Scenery: snow covered pine trees, tall clusters of glowing turquoise ice crystals, a frozen waterfall, a small frozen lake with cracked ice, snowy rocks, old stone lanterns with warm light

### `desert`

- Place: an ancient desert
- Ground: warm ochre brown sand, medium tone and not too bright, with soft wind ripples, a few worn stone tiles almost covered by sand and small pebbles
- Scenery: broken sandstone columns, a giant stone statue head half buried in sand, a ruined temple gate with turquoise and gold carvings, sand dunes, cactus and dry bushes, a small oasis with palm trees and clear blue water, clay jars, golden brazier bowls with fire

### `sky`

- Place: the flat top of a sacred mountain high above a sea of clouds
- Ground: worn grey-blue stone slabs mixed with short jade green grass, medium tone, with faint carved cloud patterns almost worn away and small pebbles
- Scenery: cliff edges with white and golden clouds drifting below, small floating rocks with waterfalls, pink blossom trees, ancient pine trees bent by the wind, a big bronze bell on a wooden stand, white stone railings and stone lanterns, a winding stairway going down into the clouds

### `shadow`

Thay "one warm light from the upper left" bằng "silver moonlight from the upper left".

- Place: a moonlit land of shadow magic
- Ground: dusky violet-grey earth with short dark teal grass tufts, a few faint purple cracks and soft patches of low mist
- Scenery: twisted bare old trees, broken dark stone pillars with faint purple runes, clusters of glowing violet crystals, a small dark pond with moon reflection, stone lanterns with pale blue light, drifting purple mist

### `inferno`

- Place: a volcanic land
- Ground: dark warm brown-grey volcanic earth with a few thin glowing orange cracks, small pebbles and soft patches of ash
- Scenery: rivers of bright orange lava, black basalt columns, small smoking craters, sharp obsidian rocks, a broken stone bridge, old dragon bones half buried in ash

## Cắt và gắn vào game

1. Lưu ảnh tải về vào `assets-src/battlefields/<mã>.png`.
2. Chạy `python tools/cut_battlefields.py <mã>`. Lệnh gỡ dấu ngôi sao của Gemini ở góc dưới phải, hạ sáng hai tấm đã nói ở trên rồi ghi webp. Không kèm mã thì làm cả bảy tấm.
3. Vùng mới: thêm mã vào `TerrainId` (`src/config/terrain.ts`), màu bụi vào `DUST` và đất tối vào `DARK` (`src/config/battlefields.ts`), hạt bay vào `src/scenes/assault/ambience.ts`.

Đất tối (`inferno`, `shadow`, `mine`) vẽ hiệu ứng kiểu cộng sáng như Đấu trường. Đất sáng vẽ đè, không thì lửa và ánh vàng ngả xanh chanh.

## Biểu tượng Xung phong

Ảnh gốc `assets-src/ui/charge.png`, cỡ 1:1. Đính kèm một biểu tượng chiêu có sẵn để lấy nét vẽ. Cắt bằng `python tools/cut_skill_art.py charge`, ra `public/assets/ui/charge.webp`.

```text
Use the attached picture only as a guide for the painting style: a glossy painted skill icon for a fantasy game, deep dark red background with glowing fire streaks. Paint a brand new square icon in the same style. Subject: one big curved war horn made of polished dark horn with ornate golden rings and a small golden dragon head at its mouthpiece, a short red silk ribbon tied to it, shown diagonally and filling most of the picture. Three bright golden sound waves burst out of the wide end of the horn toward the upper right, with sparks and embers flying. Strong contrast, warm gold light, crisp edges, the horn must stay easy to recognise when the icon is very small. The picture fills the whole square with no frame, no border, no text, no letters, no people.
```
