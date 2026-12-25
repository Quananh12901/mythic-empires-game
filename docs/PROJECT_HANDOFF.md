# PROJECT HANDOFF — MYTHIC EMPIRES

> **Cập nhật lần cuối:** `2026-12-05` (Giai đoạn 3 — Hệ thống tướng Kael & hoàn thiện hoạt ảnh chiến đấu)
> **Thư mục mã nguồn:** `Mythic-Empires/` (mọi lệnh `npm` chạy tại đây)
> **Bản sao lưu an toàn:**
> - `backup_v1_2026-12-05/` (Bản gốc v1)
> - `backup_phase2_2026-12-05/` (Xong Giai đoạn 2 — Tiến hóa công trình 25 cấp)
> - `backup_phase3-kael_2026-12-05/` (Bản chụp ngay khi tiếp quản từ Claude Code trước khi chỉnh sửa hoạt ảnh Kael)

---

## 1. Trạng thái dự án hiện tại

- **Git:** Dự án **chưa khởi tạo Git** (`.git` không tồn tại). Quản lý phiên bản thông qua các thư mục bản chụp cố định `backup_*` đặt ngang hàng thư mục `Mythic-Empires/`.
- **Kiểm tra kỹ thuật:**
  - `npm run typecheck` (`tsc --noEmit`): **Pass (0 lỗi)**.
  - `npm test` (`vitest run`): **Pass 62/62 bài kiểm thử** (4 bộ test: `systems`, `evolution`, `village`, `heroes`).
  - `npm run build` (`vite build`): **Pass** (`dist/` đóng gói sạch).
- **Máy chủ phát triển:** Cấu hình tại `.claude/launch.json` chạy cổng `5173`:
  - Bản chơi thường: http://localhost:5173/ (lưu vào `localStorage['mythicEmpires.save.v2']`, bảo toàn dữ liệu thật).
  - Chế độ nhà phát triển: http://localhost:5173/?dev (cách ly hoàn toàn vào `localStorage['mythicEmpires.save.v2.dev']`).
  - Trình xem & kiểm thử hoạt ảnh Kael: http://localhost:5173/?dev&lab (`AnimLabScene`).

---

## 2. Những việc đã hoàn thành

### Giai đoạn 1 & 2 (Nền tảng vương quốc & Tiến hóa)
- Bản đồ Isometric `60×60` (`2280×1283 px`, trước bản 0.13.0 là 44×44), kéo thả camera có quán tính, zoom con lăn & chụm hai ngón, sắc nét theo `dpr`.
- Xây dựng, di chuyển công trình, kéo tường liên tiếp, thu hoạch tài nguyên theo mốc thời gian thực (`lastCollect`, `task.start/end`).
- Hệ thống câu hỏi học tập (`LearningProvider`, `LocalQuizProvider`, khung chờ `ApiLearningProvider`) và `RewardService` chống nhận thưởng trùng theo mã `id`.
- Tiến hóa công trình 25 cấp (5 bậc I–V), điều kiện nâng cấp theo Nhà chính / cấp người chơi / số câu đúng, hiệu ứng cột sáng tiến hóa và `DevPanel`.

### Giai đoạn 3 (Tướng Kael & Đấu trường PvE — tiếp quản từ Claude Code & hoàn thiện bước đầu)
- **Hệ thống tướng Kael (`src/config/heroes.ts`, `src/heroes/HeroManager.ts`):**
  - Cấp `1–100` (độc lập với `MAX_LEVEL = 25` của công trình), thức tỉnh đổi bậc ở cấp `21, 41, 61, 81` (Bậc I–V), tích hợp nhận XP qua `RewardService`, đội hình tối đa 5 ô mở theo bậc Đại sảnh.
  - Đủ 6 kỹ năng: *Long Quyền* (cấp 1), *Bách Liệt Quyền* (cấp 10 — combo 13 đòn / 2,5 giây), *Long Lân Hộ Thể* (cấp 21 — khiên), *Huyết Mạch Long Đế* (cấp 41 — nội tại cộng dồn), *Thiên Long Phá Giới* (cấp 61 — tuyệt kỹ chủ động), *Nguyên Thủy Long Hóa* (cấp 100 — biến hình 15 giây mô phỏng, phóng đại `1.8×`, +70% công, +50% thủ, +30% tốc đánh, hút máu 15%, tự hoàn nguyên khi hết giờ hoặc rời trận).
- **Làng & Đấu trường PvE (`VillageHero.ts`, `BattleSim.ts`, `ArenaScene.ts`, `AnimLabScene.ts`):**
  - Kael đi dạo quanh đường làng tránh công trình (`villagePath.ts`).
  - Mô phỏng trận đấu tách rời hiển thị (`BattleSim.ts`), đồng bộ hình – âm – sát thương ở cả `x1` và `x2`, huỷ sạch hàng đợi sự kiện khi kết thúc hoặc chuyển trạng thái.
- **Sửa lỗi hoạt ảnh Kael ngay trong kiến trúc hiện tại (không phá vỡ cấu trúc cũ):**
  1. **Thống nhất 100% ngoại hình & tỷ lệ cơ thể cho Bậc V (`t5`) và Long Hóa (`dragon`):**
     - Nguyên nhân gốc trước đây: lúc đứng chờ/chạy dùng `motion5.png` và `motionDragon.png`, nhưng lúc đấm/combo lại nhảy sang `combo.png` (khác hoàn toàn khuôn mặt — mất mõm rồng ở dạng Long Hóa, lệch 20–23% chiều cao, rách quần khác kiểu và dính cứng hiệu ứng rồng vàng/đá vụn bị cắt vuông góc).
     - Giải pháp đã áp dụng: định tuyến toàn bộ tư thế chiến đấu của `t5` và `dragon` về cùng bộ tấm `motion5.png` / `motionDragon.png` (`idle0..3`, `run0..3`, `punch0` tụ lực, `punch1` đấm thẳng tay trái, `punch3` thu tay chuyển vai, và khung mới `t5_crossRm` / `dragon_crossRm` xoay lưng đấm thẳng tay phải 180°).
  2. **Đấm luân phiên hai tay thẳng lực như mẫu thiết kế:**
     - Tay trái (`jabL` → `_punch1`): mở ngực về phía trước, tay phải thu sát hông, tay trái duỗi thẳng ngang vai.
     - Tay phải (`crossR` & `finisher` → `_crossRm`): xoay vai & lưng rộng về phía camera, tay trái rút gọn trước ngực, tay phải đấm thẳng ngang vai và tự căn `reachAlign` trùng khít điểm chạm mục tiêu của tay trái.
     - Giữa hai cú đấm bước qua khung trung gian `_punch3` thay vì trộn mờ alpha hai thân.
  3. **Xoá bỏ hiện tượng bóng ma hai đầu / bốn chân (`KaelRig.ts`):**
     - Bỏ cơ chế crossfade hai sprite bán trong suốt chồng lên nhau; nhân vật luôn hiển thị đặc (`alpha = 1`), sạch viền trên cả nền tối lẫn nền sáng.
  4. **Tách sạch hiệu ứng kỹ năng khỏi sprite nhân vật ở Bậc V & Long Hóa:**
     - Khung nhân vật không còn dính vệt quyền vàng, xoáy tụ lực hay đầu rồng bị cắt mép; toàn bộ hiệu ứng vệt quyền trái/phải, cầu tụ lực ở nắm tay sau (`glowX/glowY`), đầu rồng vàng *Long Quyền*, sóng xung kích và đất đá đều vẽ trên lớp `FightFx` độc lập.
  5. **Đảm bảo nhân vật luôn nhìn về phía đối thủ (`BattleSim.ts`):**
     - Tự động xoay mặt về mục tiêu khi bắt đầu đòn thường, combo, tuyệt kỹ, biến hình Long Hóa và ngay khi mục tiêu đầu gục giữa chuỗi combo mà mục tiêu kế tiếp nằm phía sau lưng.
  6. **Sửa lỗi giao diện `AnimLabScene` (`?dev&lab`):**
     - Sửa lỗi CSS `.lab-timeline` bị co về `0px` trong khung cuộn flex (`flex-shrink: 0`), cho phép bấm trực tiếp vào từng dòng đòn `1..13` để tua chính xác tới mili-giây va chạm, và xoá trạng thái nháy trắngค้าง trên hình nhân khi đổi hình thái.

---

## 3. Những việc đang làm dở & Lỗi chưa giải quyết triệt để (Do thiếu tài nguyên gốc)

1. **Bậc I – IV (`t1`..`t4`) chưa có tấm chuyển động góc nhìn ngang chuẩn Bậc V (`motion1..4.png`):**
   - **Đứng chờ & Chạy (`t1_stand`..`t4_stand` từ `forms.png`):** Được vẽ từ góc camera isometric nhìn từ trên xuống (~30°), khiến đầu nhân vật hơi cúi và mắt nhìn chếch xuống đất thay vì nhìn ngang thẳng vào đối thủ như Bậc V (`motion5.png`). Chưa có 4 khung đứng thở và 4 khung chạy riêng (hiện dùng nhịp nhún/nghiêng tạm thời).
   - **Chiến đấu Bậc I – IV (`t1..t4` từ `combo.png`):** Khác nét vẽ mặt/sừng so với `forms.png` và vẫn còn hiệu ứng vàng/đầu rồng/đất đá vẽ dính vào tranh gốc (vì chưa có `motion1..4.png` sạch hiệu ứng để thay thế như đã làm cho Bậc V & Long Hóa).
2. **Đối thủ tập luyện trong Đấu trường (`EnemyRig.ts`):**
   - Đang dùng tạm bóng tím của Kael (`t5` và `dragon`). Chưa có sprite quái/đối thủ riêng.
3. **Tài nguyên công trình Giai đoạn 2 còn giữ chỗ:**
   - Tường thành 5 bậc (đang vẽ khối đá bằng code), giàn giáo xây dựng, icon tài nguyên rời 256×256, tranh 5 bậc cho các công trình ngoài Nhà chính, âm thanh MP3/OGG (hiện dùng WebAudio tổng hợp trong `Sfx.ts`).

---

## 4. Đánh giá phương án kiến trúc hoạt ảnh dài hạn (Chờ chủ dự án chốt trước khi đổi kiến trúc)

Hiện tại dự án dùng **Frame-by-Frame Sprite + Kinematic Pivot Rig nhẹ (`KaelRig.ts`)**. Để đạt chất lượng chuyển động mượt nhất và tái sử dụng cho hàng chục tướng tiếp theo mà không gặp lỗi "AI vẽ mỗi khung một mặt khác nhau", có 3 phương án:

### Phương án A — 2D Skeletal Animation (Spine 2D / DragonBones) ⭐ *Khuyên dùng nếu giữ phong cách vẽ 2D minh hoạ chi tiết hiện tại*
- **Cách làm:** Mỗi hình thái chỉ cần **1 bộ phận tách lớp duy nhất (Cutout PSD/PNG)** ở góc nhìn ngang chuẩn Ảnh 2: `Đầu + Sừng`, `Tóc/Bờm` (tách lọn để bay), `Thân trên (ngực & lưng xoay)`, `Vai + Bắp tay + Cẳng tay/Nắm tay trái`, `Vai + Bắp tay + Cẳng tay/Nắm tay phải`, `Đai lưng/Tà vải`, `Đùi + Cẳng chân + Bàn chân trái/phải`, `Đuôi rồng`. Gắn xương + Mesh Deformation một lần và dùng chung toàn bộ bộ động tác (`idle`, `run`, `jabL`, `crossR`, `combo 13 đòn`, `charge`, `finisher`, `hurt`, `victory`) cho cả Bậc I–V và các tướng võ thuật sau này (chỉ cần thay skin trang phục!).
- **Ưu điểm:**
  - **Không bao giờ biến dạng mặt, sừng hay tỷ lệ cơ thể** vì mọi khung đều dùng chính 1 khuôn mặt & bộ phận gốc.
  - Mượt 60 FPS thật sự, chuyển giao giữa đứng → chạy → đấm liên hoàn không gãy nhịp, dung lượng tải rất nhẹ (~200–400 KB/tướng thay vì hàng chục ảnh rời).
  - Tách 100% nhân vật khỏi hiệu ứng hạt/ánh sáng.
- **Nhược điểm / Chi phí:** Với góc xoay vai 180° (như từ mở ngực ở `jabL` sang xoay lưng ở `crossR`), cần 2 biến thể thân trên (`torso_front34` và `torso_back34`) đổi slot trong khung xương, cộng thêm plugin Spine cho Phaser 3 (`@esotericsoftware/spine-phaser`).

### Phương án B — Dựng mô hình 3D có khung xương bằng Blender → Kết xuất Sprite Sheet 2.5D (Pre-rendered 3D-to-2D, chuẩn *Clash of Clans* / *Hades* / *Dead Cells*) ⭐ *Khuyên dùng nhất nếu mở rộng nhiều tướng & cần nhiều góc nhìn Isometric*
- **Cách làm:** Dựng mô hình 3D Kael (base mesh người + biến thể giáp Bậc I–V + mô hình Long Hóa) trong Blender, gắn một bộ xương chuẩn (`Rigify` / `Mixamo`-compatible), thiết lập Toon/Hand-painted Shader + Outline, đặt camera cố định đúng góc chuẩn (góc ngang Đấu trường & góc Isometric 8 hướng trên bản đồ làng), rồi chạy script Python Blender tự động kết xuất ra Atlas WebP + JSON điểm neo (`fistX`, `shoulderX`, `anchorX`).
- **Ưu điểm:**
  - **Giải quyết triệt để 100% mọi vấn đề cùng lúc:** Khuôn mặt, sừng, vảy rồng, tỷ lệ cơ thể chính xác tuyệt đối về hình học ở mọi góc xoay vai, chạy, nhảy, đấm liên hoàn 2 tay!
  - **Tái sử dụng cực cao cho các tướng sau:** Cùng một bộ xương chuẩn (Humanoid Rig) và thư viện animation `.blend` có thể áp cho mọi tướng mới; đồng thời kết xuất được cả 4–8 hướng đi bộ Isometric trên bản đồ làng `44×44` giống hệt *Clash of Clans*!
  - **Không cần đổi kiến trúc Phaser 3!** Đầu ra vẫn là WebP sprite atlas nhẹ chạy trực tiếp trên Phaser 2D hiện tại (không gánh nặng WebGL 3D trên điện thoại yếu).
- **Nhược điểm / Chi phí:** Cần khâu dựng/điêu khắc 3D ban đầu cho Kael & Long Hóa (có thể khởi tạo nhanh mesh từ ảnh tham chiếu Ảnh 1 & Ảnh 2 bằng công cụ Image-to-3D như Tripo/Meshy/Rodin rồi retopo + rig sạch trong Blender).

### Phương án C — Giữ Sprite Sheet 2D hiện tại, chỉ bổ sung tranh sạch còn thiếu cho Bậc I–IV *(Nhanh nhất trong ngắn hạn)*
- **Cách làm:** Giữ nguyên kiến trúc `extract_kael.py` + `KaelRig.ts` (vốn đã chạy tốt cho Bậc V và Long Hóa sau bản sửa hôm nay), chỉ cung cấp thêm 4 tấm `motion1.png`..`motion4.png` vẽ đúng góc nhìn ngang của Ảnh 2 và không dính hiệu ứng.
- **Nhược điểm:** Mỗi tướng mới sau này lại phải vẽ hàng chục khung hình và dễ lặp lại lỗi lệch mặt giữa các tấm nếu sinh bằng AI.

---

## 5. Danh sách tài nguyên cần cung cấp (Nếu tiếp tục hoàn thiện bộ tranh 2D cho Kael Bậc I–IV)

Nếu chọn hoàn thiện ngay Kael Bậc I–IV trước khi chuyển sang 2D Spine hoặc Blender 3D, cần cung cấp **4 tấm PNG nền trong suốt (hoặc nền trắng sạch)**:
1. `motion1.png` (Kael Bậc I — Bán Long: áo võ không tay đen viền vàng, đai đỏ, giày vải, sừng nhỏ)
2. `motion2.png` (Kael Bậc II — Long Quyền: áo choàng đỏ lệch vai, vảy rồng tay phải, đai đỏ)
3. `motion3.png` (Kael Bậc III — Long Vương: giáp vảy đen viền vàng, hai cánh rồng đỏ sau lưng)
4. `motion4.png` (Kael Bậc IV — Long Thần: ngực trần vảy rồng phát sáng hai vai, quần giáp đen, **không vẽ rồng vàng bay quanh người vào chung sprite** để tách thành lớp hào quang riêng)

**Quy cách chuẩn cho mỗi tấm `motion1..4.png` (giống `motion5.png` + ảnh mẫu trụ đá):**
- Kích thước đề xuất: `1448 × 1086 px`, chia lưới **4 cột × 3 hàng**, **tuyệt đối không vẽ dính hiệu ứng tia sáng/bụi đất/trụ đá vào nhân vật**:
  - **Hàng 1 (Đứng chờ — 4 cột):** Góc nhìn ngang 3/4 nhìn thẳng sang phải (chuẩn Ảnh 2), nhịp thở & nhấp tay thủ thế.
  - **Hàng 2 (Chạy — 4 cột):** Chu kỳ chạy 4 bước nhìn thẳng sang phải, cùng chiều cao đầu và khuôn mặt với Hàng 1.
  - **Hàng 3 (Đấm luân phiên 2 tay — 4 cột, theo đúng ảnh mẫu trụ đá):**
    - Cột 1: Thủ thế tấn thấp tụ lực ở nắm tay phải bên hông (`charge`).
    - Cột 2: **Đấm thẳng tay trái (`jabL`)** — ngực mở về phía người xem, tay phải thu sát hông, tay trái duỗi thẳng ngang vai 180°.
    - Cột 3: **Đấm thẳng tay phải (`crossR`)** — xoay vai & lưng về phía người xem, tay trái rút trước ngực, tay phải duỗi thẳng ngang vai 180°.
    - Cột 4: Thu tay về thế thủ trung gian (`guard` / `recover`).

---

## 6. Quyết định thiết kế & Bất biến kỹ thuật cần tôn trọng

- **Không sửa hệ trục Isometric (`src/systems/iso.ts`)** để bảo toàn vị trí công trình trong mọi bản lưu cũ.
- **Không chạm `localStorage['mythicEmpires.save.v2']` khi thử nghiệm:** Luôn kiểm thử qua `?dev` hoặc `?dev&lab`.
- **Đồng hồ mô phỏng (`BattleSim.ts`) tách biệt tốc độ khung hình:** Combo 13 đòn (`COMBO_CONFIG` 2500 ms) và Long Hóa (`15000 ms`, `scale 1.8`) chạy theo mili-giây mô phỏng, không phụ thuộc `setInterval` hay FPS màn hình.
- **Một lớp thân đặc duy nhất trong `KaelRig.ts`:** Không trộn mờ alpha hai tư thế toàn thân chồng nhau để tránh bóng ma.

---

## 7. Các bước tiếp theo đề xuất

1. **Chủ dự án xác nhận lựa chọn phương án hoạt ảnh dài hạn:**
   - **(A)** Spine/DragonBones 2D Skeletal, **(B)** Blender 3D Rig → kết xuất Sprite 2.5D, hay **(C)** Bổ sung `motion1..4.png` trước.
2. Nếu chọn **(C)** ngắn hạn: cung cấp `motion1.png`..`motion4.png` theo mục 5 → khai báo vào `tools/extract_kael.py` và bật `hasMotion` cho `t1..t4` (chỉ mất ~5 phút tích hợp vì pipeline đã sẵn sàng).
3. Nếu chọn **(A)** hoặc **(B)**: dựng nguyên mẫu chuẩn trên nhân vật Kael Bậc V + Long Hóa trước, nghiệm thu chuyển động trong `?dev&lab`, sau đó nhân bản cho Bậc I–IV và tướng thứ hai.
4. Bổ sung sprite đối thủ PvE riêng thay cho bóng tím trong `EnemyRig.ts` và cập nhật phần hướng dẫn Tướng/Đấu trường vào `Mythic-Empires/README.md`.

---

## 8. Cập nhật 2026-12-05 tối (Claude Code, sau bản bàn giao trên)

- Kiểm tra: `typecheck` qua, `npm test` 63/63, `build` qua.
- Đại sảnh tướng (`src/ui/panels/HeroPanel.ts`) xong: hồ sơ, XP, chỉ số, 6 kỹ năng, 5 bậc, nâng cấp, thức tỉnh có hiệu ứng toàn màn hình, đội hình 5 ô. Mở từ nút Tướng hoặc nút trong bảng Đại sảnh anh hùng.
- Đấu trường, sửa sau khi xem ảnh chụp từng mốc combo:
  - đối thủ giữ khoảng cách 58 đơn vị, không đứng đè hay đi xuyên Kael (`BattleSim.separate`);
  - khi Kael ra đòn, Kael được vẽ trên đối thủ đứng sát, thân đối thủ đã gục lùi ra sau;
  - nháy trúng đòn là lớp sáng mờ, không phủ trắng đặc;
  - đòn liên hoàn gom vào bảng đếm "n đòn + tổng sát thương", chỉ Long Quyền và tuyệt kỹ bung số lớn;
  - bảng tùy chọn trong trận ẩn đúng khi chưa bấm;
  - màn hẹp: camera thấy 640 đơn vị và đi theo trận.
- Hộp thoại: lưới nền giới hạn `minmax(0, 1fr)` cả hàng lẫn cột, nên hộp thoại cao hoặc rộng không bị đẩy lệch hay tràn khỏi màn hình.
- README có mục "Tướng Kael và đấu trường" với kết quả kiểm tra thật và phần chưa kiểm tra được.
- Thêm lệnh `npm run kael` (chạy `tools/extract_kael.py`).

## 9. Cập nhật 2026-12-05 khuya: phương án (C) đã làm xong

- Người dùng gửi `motion1.png` đến `motion4.png`, đã chép vào `Mythic-Empires/assets-src/Kael/Kael/`. Bản chụp trước khi làm: `backup_before_motion1-4_2026-12-05/`.
- `tools/extract_kael.py`: cắt motion1..4 theo lưới riêng (hàng 0/368/726/1086, cột 0/340/730/1100/1448), dùng chung tỉ lệ `motion5.png`, tạo `crossRm` cho mọi hình thái có `punch2`, vai bậc I đến IV suy ra từ bậc V. Tổng 114 khung.
- `hasMotion` giờ đúng cho cả 6 hình thái, nên đứng chờ, chạy, đánh ở bậc I đến IV dùng tranh thật, không còn nhún nghiêng tạm. `villageFrames()` nạp khung chạy và đứng chờ của mọi bậc.
- Kiểm tra: `typecheck` qua, `npm test` 64/64 (thêm kiểm thử khung bậc I đến IV), `build` qua. Đã xem trình xem chuyển động (4 bậc × 4 mốc combo, cỡ máy tính và 375×812), trận ở cấp 21 và 41, Kael đi dạo trong làng ở bậc I và IV.
- Chưa làm: tranh đối thủ riêng, phương án (A)/(B) dài hạn. Mục 5 và bước 2 ở mục 7 đã xong.

## 10. Cập nhật 2026-12-05: thêm tướng Tôn Ngộ Không

- Bản chụp trước khi làm: `backup_before_wukong_2026-12-05/`.
- Tranh: `Mythic-Empires/assets-src/heroes/wukong_tier3.png` (4 cột × 6 hàng, 24 khung). `npm run wukong` cắt ra `public/assets/heroes/wukong/` và `src/config/wukongFrames.json`. Chi tiết cách neo và các khung chưa đạt nằm trong README, mục "Tướng Tôn Ngộ Không".
- Tệp mới:
  - `src/config/wukong.ts`: thời gian từng khung (`WUKONG_ANIMS`) và thông số kỹ năng (`WUKONG_TUNING`);
  - `src/heroes/wukongArt.ts`: chọn khung theo trạng thái, kế hoạch Cân Đẩu Vân;
  - `src/battle/WukongRig.ts`, `src/battle/WukongPerformer.ts`: vẽ nhân vật và hiệu ứng trên lớp riêng;
  - `src/scenes/WukongLabScene.ts`: trình xem Ngộ Không;
  - `tests/wukong.test.ts`: 17 kiểm thử.
- Tệp đã sửa:
  - `BattleSim`: phân thân (không bị nhắm tới, có hạn giờ, sát thương tính cho chủ), né đòn khi xoay gậy, chí mạng chỉ rút số ngẫu nhiên trong nhánh Ngộ Không nên trận của Kael vẫn tất định như cũ;
  - `ArenaScene`, `ArenaHud`: 4 nút kỹ năng của Ngộ Không;
  - `HeroPanel`: chọn tướng, nhãn độ hiếm, vai trò, phe, nút dẫn đầu;
  - `VillageHero`, `WorldScene`: mỗi tướng trong đội hình đi dạo trong làng;
  - `DevPanel`: mục Ngộ Không;
  - `SaveManager`: bản lưu cũ có thêm Ngộ Không cấp 1, cấu trúc bản lưu không đổi.
- Kiểm tra: `typecheck` qua, `npm test` 81/81, `build` qua. Đã thử trên trình duyệt ở 1366×800 và 375×812. Kết quả và phần chưa thử nằm trong README.
- Còn thiếu: tranh bậc I, II, IV, V, ảnh đại diện và biểu tượng kỹ năng vẽ riêng. Đã ghi vào bảng tài nguyên còn thiếu.

## 11. Cập nhật 2026-12-05: Ngộ Không đủ 5 bậc

- Người dùng gửi 4 tấm còn lại. Đã chép vào `Mythic-Empires/assets-src/heroes/`: `wukong_tier1.png` (bản gốc 1024 × 1536 lấy từ thư mục Downloads), `wukong_tier2.webp`, `wukong_tier4.webp`, `wukong_tier5.webp` (bản 750 × 1125 gửi qua chat, chưa có bản gốc). Bản chụp trước khi làm: `backup_before_wukong_tiers_2026-12-05/`.
- `tools/extract_wukong.py` cắt mọi bậc song song, phóng tấm nhỏ lên cỡ chuẩn, ghi khung vào `public/assets/heroes/wukong/t<bậc>/`. `wukongFrames.json` đổi sang dạng `{cell, tiers: {"1": {source, frames}, ...}}`.
- Sửa cách chia mảnh vắt qua đường biên cột: chỉ tách sang ô bên cạnh khi phần đó từ 3.000 điểm ảnh trở lên (`SPLIT_MIN_PX`). Trước đây mảnh nhỏ (vạt áo, đầu vệt gậy) bị tách ra thành mảnh rời ở mép khung bên cạnh. Bậc III cũng được cắt lại theo cách này, mây khung tuyệt kỹ không còn bị cụt.
- Mã: `wukongTexKey`, `wukongFrameMeta`, `hasWukongFrame` nhận thêm bậc; `wukongArtTier` chọn bậc có tranh gần nhất. `WukongRig` có trường `tier`. Đấu trường (theo cấp trận), làng (theo cấp Ngộ Không), trình xem (theo nút bậc) và ảnh đại diện Đại sảnh đều theo bậc.
- Kiểm tra: `typecheck` qua, `npm test` 88/88 (gồm 6 kiểm thử ngân hàng câu hỏi của phiên khác), `build` qua. Thử trên trình duyệt ghi trong README.
- Còn thiếu: bản gốc 1024 × 1536 của bậc II, IV, V. Có thì chép đè vào `assets-src/heroes/` rồi chạy `npm run wukong -- 2 4 5`.

## 12. Cập nhật 2026-12-05 đêm: tích hợp Quân đoàn Ngộ Không & Kael từ `Mythic-Source` và hoàn thiện hoạt ảnh 28 khung

- Bản chụp trước khi làm: `backup_before_army_2026-12-05/`.
- Giữ nguyên 100% tính năng gốc của `Mythic-Empires` (làng 44×44, tiến hóa 25 cấp, 251 câu hỏi TTNH, Kael 6 hình thái, Ngộ Không 5 bậc, cách ly bản lưu `?dev`).
- Tích hợp từ `Mythic-Source` và nâng cấp theo `PROMPT.md` / `HANDOFF.md`:
  - **Ảnh gốc & công cụ xuất khung:** Chép 8 PNG gốc vào `Mythic-Empires/assets-src/army/0..7.png` và `public/army/0..7.png`. Thêm `tools/extract_army.py` (`npm run army`) tách đạo cụ bay dính cứng (`peach.webp` của Đào Hầu, `fire.webp` của Hỏa Long) và xuất 8 tấm sprite sheet 28 khung (`public/assets/army/troop_0..7.webp` + `src/config/armyFrames.json`: 8 khung đứng, 8 khung chạy/bay vỗ cánh, 12 khung hành động đặc trưng khớp mốc tác động ở khung 22).
  - **Mô phỏng (`src/config/army.ts`, `src/battle/BattleSim.ts`):** Triệu hồi tối đa 6 lính, hồi 2 giây, miễn phí. Phe Ngộ Không: *Khiên Hầu* (đỡ 50% sát thương), *Chiến Hầu* (bổ gậy), *Đào Hầu* (ném đào), *Linh Hầu* (sửa lỗi mục tiêu: hồi máu và dẫn hiệu ứng tới **đúng đồng minh có tỉ lệ máu thấp nhất**). Phe Kael: *Long Vệ* (đỡ 50% sát thương), *Long Trảo* (tốc kích 760 ms), *Hỏa Long* (bay phun lửa lan 120 px), *Long Pháp Sư* (làm yếu 25% công địch trong 2,3 giây). Hàng đợi sự kiện hiển thị của quân đoàn (`consumeTroopEvents`) tách riêng khỏi `BattleSim.log` để giữ nguyên tính tất định x1/x2 của Kael và Ngộ Không.
  - **Hiển thị & giao diện (`src/battle/ArmyRenderer.ts`, `src/scenes/ArenaScene.ts`, `src/styles/main.css`):** Triệu hồi, đỡ đòn (vòm chắn khiên), trúng đòn và tan biến riêng cho hai phe (khói vàng Hoa Quả Sơn vs tàn lửa Long Tộc), vòng huyết ấn dưới chân địch bị làm yếu, bảng nút Triệu hồi khung vàng hỗ trợ phím `3–6` và bố cục gọn trên điện thoại `375×812`.
- Tài liệu bàn giao chi tiết quân đoàn đặt tại `Mythic-Empires/HANDOFF.md`.
- Kiểm tra kỹ thuật: `npm run typecheck` qua, `npm test` **102/102** (thêm 14 kiểm thử trong `tests/army.test.ts`), `npm run build` qua.
- Kiểm tra trình duyệt (`http://localhost:5173/?dev`): đã kiểm chứng cả hai phe (Kael + 4 quân rồng, Ngộ Không cấp 100 + Phân Thân + 4 quân khỉ), tốc độ `x2`, `Chơi lại`, đổi tướng và khung điện thoại `375×812` (0 lỗi console, khoá lưu thật không bị chạm).

## 13. Cập nhật 2026-12-06: lính có chỉ số riêng và màn bảo vệ thành

Người dùng chốt: quân đoàn dành cho chế độ PvE bảo vệ thành ở màn chơi riêng; lính ra từ thành; mỗi lính có máu và sát thương riêng, có cấp nâng bằng tài nguyên; gọi lính tốn tài nguyên học tập; đấu trường vẫn giữ lính nhưng dùng chỉ số riêng.

- `src/config/army.ts`: bỏ `hpRatio`, `atkMult`, `healRatio` (tỉ lệ theo tướng). Thêm `id` ổn định, chỉ số gốc `base`, giá gọi `summon`, `taunt`; hàm `troopStats`, `troopSummonCost`, `troopUpgradeCost`. Cấp tối đa 30.
- Bản lưu: trường mới `army: { levels, bestStage }`, có `defaultArmy` và `sanitizeArmy` trong `SaveManager`. Bản cũ và bản v1 tự nhận mặc định.
- `src/systems/TroopManager.ts` (`game().troops`): cấp, giá, nâng cấp, trả giá gọi, ghi màn đã qua. Sự kiện mới `army:changed`, `ui:openArmy`, `ui:enterDefense`.
- Đấu trường: `BattleConfig.troopLevels`, `BattleSim.canSummon`; cảnh trừ tài nguyên trước khi gọi. Lính đỡ đòn giảm phần gánh theo phòng thủ riêng.
- Bảng nút gọi lính chuyển từ `ArmyRenderer` sang `src/ui/army/SummonMenu.ts` (DOM, có cấp và giá, dùng chung hai chế độ). `ArmyRenderer.update` nhận giao diện `ArmySource` nên vẽ được lính của cả hai mô phỏng. Biểu tượng nhỏ `public/assets/army/icon_*.webp` do `tools/army_icons.py` tạo; giao diện không còn tải `public/army/*.png`.
- Màn bảo vệ thành: `src/config/defense.ts`, `src/battle/DefenseSim.ts`, `src/scenes/DefenseScene.ts`, `src/ui/defense/DefenseHud.ts`. Bảng Quân đoàn: `src/ui/panels/ArmyPanel.ts`, nút ở thanh bên của làng.
- Kiểm thử mới: `tests/troops.test.ts`, `tests/defense.test.ts`.
- Bản chụp trước khi sửa: `backup_before_troop_stats_2026-12-06/`.

## 14. Cập nhật 2026-12-06: giao diện, cảm giác đánh và sprite sheet chương rừng

Bản chụp trước khi sửa: `backup_before_arena_polish_2026-12-06/`.

- **Huy hiệu cấp** (`BuildingView.ts`): điểm neo dọc tính từ chiều cao thật của chữ số (`digitOriginY`), nên số luôn nằm giữa vòng tròn kể cả khi phông dự phòng được dùng.
- **Chân dung tướng** (`src/ui/preloadImages.ts`): tải và giải mã sẵn chân dung 5 bậc và biểu tượng kỹ năng trong lúc màn hình tải còn hiện. Màn hình tải chờ tối đa 6 giây.
- **Hộp thoại**: nền tối hiện đủ độ đậm ngay khung đầu, chỉ khung hộp thoại có hiệu ứng hiện ra.
- **Đấu trường**:
  - Thanh kỹ năng nằm giữa đáy màn hình, cách mép 28 px (24 px trên điện thoại), trên dải nền tối.
  - Ngoài vùng vẽ là đá tối thay cho màu xanh rêu của canvas. Có sương che dải cỏ sáng phía xa và lớp tối viền đi theo camera.
- **Cảm giác đánh**:
  - Đối thủ có chỗ đứng riêng quanh mục tiêu (`slotFor` trong BattleSim).
  - Trúng đòn thì nháy trắng 80 ms và lùi 8 px.
  - Rung màn hình chuẩn hoá về 2 đến 4 px (`screenShake.ts`).
  - Nhịp x1 nhân `X1_TEMPO = 1.15`.
- **Dùng thử toàn bộ kỹ năng**: ô ở bảng chuẩn bị. Bật cờ `unlockAllSkills`, đầy năng lượng, hồi năng lượng ×6, gọi lính miễn phí.
- **Chương Khu rừng bị nguyền rủa**:
  - Cấu hình nằm ở `src/config/forest.ts`, bộ nạp ở `src/battle/SheetRig.ts`, phần xử lý điểm ảnh có kiểm thử ở `src/systems/sprites/sheetPixels.ts`.
  - Thả PNG vào `public/assets/enemies/forest/<mã quái>/` là chạy. Chưa có tranh nào, nên hiện dùng hình tạm.
  - Boss Cổ Thụ Ma Thần có 4 kỹ năng, phát qua các sự kiện `enemySkill` và `enemySkillHit`.
- **Sửa kèm**: `ArenaHud.build` không còn xoá bảng Triệu hồi khi dựng lại (trước đây đổi cấp thử trong `?dev` cũng làm mất bảng).
- **Kiểm tra**: typecheck, 133 kiểm thử và build đều qua. Đã xem trên trình duyệt ở 1280×760 và 375×812, dùng tranh thử nền đen (đã xoá sau khi xem).
- **Tranh chương rừng đã có** (cập nhật cùng ngày):
  - Gói gốc nằm trong `assets-src/enemies/forest/`. `npm run forest` tạo 14 tấm WebP (4,3 MB) trong `public/assets/enemies/forest/`: tách nền, xoá dấu ngôi sao ở ô cuối, đặt lại vào lưới đều 300 × 299.
  - Nhịp khung lấy theo `manifest.json`, đòn chạm ở khung số 6 khi đếm từ 0.
  - Tranh chỉ tải khi chọn đội hình rừng (`ensureForestSheets`). Bộ dò ưu tiên `.webp`, sau đó mới tới `.png`.
  - Boss đứng cách mép sân thêm 90 px. Tranh quái nháy trắng 60%.

## 15. Cập nhật 2026-12-06 chiều: nền văn minh, tướng thống lĩnh, Kael mạnh hơn

Bản chụp trước khi sửa: `backup_before_civ_commander_2026-12-06/`.

- **Kael**:
  - Bách Liệt Quyền hồi chiêu 5 giây (trước là 8). Sửa ở `SKILL_TUNING.bachliet.cooldown`.
  - Long Hóa thành công tắc: bấm để hóa rồng, bấm lại để trở về. Không tốn năng lượng, không hết giờ, chờ 1,5 giây giữa hai lần bấm (`longhoa.toggleCooldown`). Vẫn mở ở cấp 100.
  - Trường `dragonUntil` đã bỏ khỏi `BattleHero`. Thêm `cooldowns.dragon`. `canTransform()` cho bấm cả khi đang là rồng. Hết trận vẫn tự trở về.
  - HUD đấu trường: nút ghi "Hóa rồng" hoặc "Trở về người", nhãn trạng thái "Long Hóa đang bật". Trình xem chuyển động có nút bật hoặc tắt.
- **Nền văn minh** (`src/config/civilizations.ts`):
  - Hoa Quả Sơn gồm Tôn Ngộ Không và Hầu binh. Long Tộc gồm Kael và Long binh.
  - `HeroDef.civ` thay cho `faction` (Ngộ Không không còn ghi "Thiên Đình"). `TroopDef.civ` thay cho `TroopDef.faction`. Thêm `heroesOfCiv`, `civTroops`. `factionTroops(heroId)` giữ tên cũ, giờ lọc theo nền văn minh.
  - Đại sảnh nhóm tướng theo nền văn minh. Bảng Quân đoàn đặt tên nhóm theo nền văn minh, tô màu riêng.
- **Tướng thống lĩnh trong màn bảo vệ thành**:
  - `DefenseConfig.commander` nhận tướng dẫn đầu đội hình và cấp. `DefenseSim.commander` là đơn vị phe ta với `kind = COMMANDER_KIND (-2)` và `hero` khác null.
  - `allies()` gồm cả tướng. `troops()` chỉ lính, dùng cho giới hạn 10 lính và hình lính.
  - Tướng đánh thường theo nhịp hoạt ảnh, đòn thứ 5 đánh lan. Hào quang tăng 15% công cho lính trong bán kính 240. Gục thì hồi sinh ở cổng sau 12 giây (sự kiện `commander`).
  - DefenseScene vẽ tướng bằng `KaelRig` hoặc `WukongRig` theo bậc thật. DefenseHud có thẻ thống lĩnh với thanh máu và đếm ngược hồi sinh.
- **Kiểm thử mới**: `tests/civilizations.test.ts`, `tests/defenseCommander.test.ts`, thêm 3 ca Long Hóa và Bách Liệt trong `tests/heroes.test.ts`. Tổng 147 kiểm thử qua, typecheck và build qua.
- **Đã xem trên trình duyệt**: Đại sảnh, Quân đoàn, màn bảo vệ thành có Kael cấp 100 (máy tính) và Ngộ Không cấp 100 (375×812), đấu trường Kael cấp 100 bật, tắt, bật lại Long Hóa.
- **Sửa thêm cùng ngày**:
  - Tướng thống lĩnh không đuổi quái quá `commanderLeashX()`: tối đa `gateX + COMMANDER.leash` (560), hoặc `COMMANDER.aheadOfTroops` (220) trước lính đi đầu.
  - Lúc rảnh tướng đứng ở `commanderIdleX()`, ngay sau lính đi đầu. Trước đây tướng chạy về cổng rồi lại chạy lên, bỏ lính ở xa.
  - Camera DefenseScene luôn giữ tướng trong khung, đặt tuyến giao tranh lệch phải giữa màn, và được đi quá điểm quái xuất hiện 100 px.
  - Thẻ thống lĩnh xếp tên và cấp thành hai dòng để không bị cắt ở bề ngang 800 px.
  - Thêm 2 kiểm thử, tổng 149 kiểm thử qua.

## 16. Cập nhật 2026-12-06 tối: tài khoản và chọn nền văn minh

Người dùng muốn vào game phải đăng ký, đăng nhập để có tài khoản riêng, rồi chọn một nền văn minh cố định. Đã chốt: tài khoản lưu trên máy chủ Netlify, chỉ có tướng và lính của phe đã chọn.

- Máy chủ: `server/accounts.ts` (code thuần, nhận một kho khoá-giá trị) và `netlify/functions/api.mts` (nối với Netlify Blobs, kho `mythic-accounts`, đường dẫn `/api/*`). Mật khẩu băm scrypt, kho chỉ giữ sha256 của mã phiên, phiên 30 ngày, khoá đăng nhập 10 phút sau 8 lần sai, `PUT /api/save` từ chối bản cũ hơn (409).
- `tsconfig.server.json` kiểm tra kiểu phần máy chủ với `@types/node`; `npm run typecheck` chạy cả hai cấu hình. `tests/accounts.test.ts` thuộc cấu hình máy chủ nên bị loại khỏi `tsconfig.json`.
- Trình duyệt: `src/account/` gồm `api.ts`, `AccountScreen.ts` (đăng nhập, đăng ký, chọn phe, vẽ trên lớp `#loading`), `CloudSync.ts` (gửi bản lưu sau 4 giây, `keepalive` khi rời trang, ngừng khi gặp 409 hoặc 401), `session.ts` (tài khoản hiện tại, đăng xuất). CSS riêng ở `src/styles/account.css`.
- `SaveManager.ts`: thêm `civ` vào `SaveData`, `createDefaultSave(now, civ)`, `defaultHeroes(civ)`, `sanitizeHeroes(raw, civ)`, `sanitizeCiv`, `applyCiv`; giữ nguyên `army`. Phiên đăng nhập, khoá lưu theo tài khoản `mythicEmpires.save.v2.u.<tên>`, và việc đọc vương quốc cũ trên máy (`readDeviceSave`, `claimDeviceSave`) cũng nằm ở đây để giữ quy tắc chỉ SaveManager chạm localStorage.
- `HeroManager.leader()` thay cho các chỗ mặc định `'kael'` (main.ts, WorldScene, HeroPanel). ArmyPanel chỉ hiện nhóm lính của phe đã chọn.
- `?dev` không cần đăng nhập, vẫn dùng khoá `mythicEmpires.save.v2.dev`; `?dev&auth` để thử đăng nhập.
- `netlify dev` trên máy này không nạp hàm `/api` (CLI 27.23). Đã thử bằng một máy chủ Node nhỏ chạy `server/accounts.ts` với kho trong bộ nhớ và bản build: đăng ký, sai mật khẩu, chọn từng phe, đăng nhập lại sau khi xoá dữ liệu trình duyệt, đăng xuất, mang vương quốc cũ theo, cỡ máy tính và 375×812.
- 166 kiểm thử qua.
- Tam Quốc và Lữ Bố (commit 9e7a968, b8404eb, b2a8541) đã bị `git reset` bỏ lúc 17:41. Người dùng chê: kỹ năng y hệt Ngộ Không, hiệu ứng rối, khung hình dính viền trắng. Các commit vẫn còn trong reflog nếu cần tham khảo. Khung Lữ Bố cũ không có tranh gốc trong `assets-src/`, 5 chân dung là một ảnh giống nhau, khung bậc V có quầng trắng và có khung dính mảnh khung bên cạnh.
- Việc còn dở khi tạm dừng (06/12): trang Netlify vẫn chạy bản đăng lúc khoảng 17:30, còn Lữ Bố cũ; cần đăng lại (`npx netlify-cli deploy --prod` trong `Mythic-Empires/`) để gỡ. Các sửa gắn lại sau lần reset (README phần Tài khoản, `AccountScreen.ts`, `account.css`, `tests/civChoice.test.ts`) chưa commit. Chưa tạo tài khoản thử nào trên trang thật, nên phần ghi vào Netlify Blobs chưa được kiểm chứng ở đó. Làm lại Lữ Bố cần người dùng gửi sprite gốc sạch nền.

## 12/12/2026 · Bước 2: Viễn chinh lãnh thổ (bản đồ chiếm ô)

- Thiết kế: `docs/superpowers/specs/2026-12-12-vien-chinh-lanh-tho-design.md`. Nhánh `vien-chinh-lanh-tho`, chồng lên `can-bang-huong-a`.
- `src/config/territory.ts`: bản đồ sinh bằng code theo nền văn minh (7 vùng × 9 ô = 63 ô), hằng số phản công/sản xuất, thưởng, đội quái của ô (tạm dùng quái Tháp thử thách; `tile.faction` ghi phe giữ ô để bước 3 thay bằng quân phe đó).
- `src/systems/TerritoryManager.ts`: logic thuần (chiếm, sản xuất có sức chứa, phản công bằng mốc tuyệt đối có hạt giống, mất ô). `SaveData.territory` mới, có `sanitizeTerritory`; bản cũ mở ra là trống.
- Trận chiếm ô dùng ArenaScene (`tile`), trận giữ ô dùng DefenseScene với `DefenseSim` 3 đợt (`cfg.waves`). Rút lui giữa trận giữ ô tính là thua.
- Giao diện: tab "Lãnh thổ" trong `CampaignPanel`, bản đồ SVG trong `src/ui/territory/TerritoryView.ts`. Tranh bản đồ thật còn thiếu (xem bảng trong README).

## 13/12/2026 · Chuyển từ Netlify sang Cloudflare Pages + D1

- Trang thật: https://mythic-empires.pages.dev. Máy chủ tài khoản là `functions/api/[[path]].ts`, kho D1 `mythic-db` (bảng `kv`). Đã bỏ `netlify/`, `netlify.toml` và `@netlify/blobs`.
- Chuyển hai tài khoản `Quananh12901` và `mint` bằng `tools/migrate_to_d1.ts`; nhận bằng mã dùng một lần. Chi tiết trong README, mục Tài khoản.
