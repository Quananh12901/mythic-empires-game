> Nhật ký cũ (05–10/12/2026), số liệu ở đây đã lỗi thời. Trạng thái hiện tại xem `CLAUDE.md`.

# Mythic-Empires · Quân đoàn (Ngộ Không & Kael)

## 1. Lệnh chạy & kiểm tra
- Chạy máy chủ phát triển: `npm run dev` (mở `http://localhost:5173/?dev` để thử an toàn trên khoá lưu riêng).
- Kiểm tra kiểu & kiểm thử: `npm run typecheck`, `npm test` (**102/102 kiểm thử đạt**, gồm 14 kiểm thử quân đoàn trong `tests/army.test.ts`), `npm run build` (`dist/` sạch lỗi).
- Sinh lại tấm hoạt ảnh 28 khung của 8 quân đoàn từ ảnh gốc `assets-src/army/0..7.png`: `npm run army` (`python tools/extract_army.py`).

## 2. Những việc đã hoàn thành (Tích hợp từ `Mythic-Source` & nâng cấp theo `PROMPT.md`)
- **Sao lưu trước khi sửa:** `../backup_before_army_2026-12-05/` (giữ nguyên toàn bộ thành luỹ, tiến hóa 25 cấp, ngân hàng 251 câu hỏi TTNH, Kael 6 hình thái và Ngộ Không 5 bậc).
- **Mô phỏng quân đoàn (`src/config/army.ts`, `src/battle/BattleSim.ts`):**
  - Mỗi phe có 4 đơn vị riêng, giới hạn tối đa `6` lính cùng lúc trong trận, hồi triệu hồi `2 giây` theo đồng hồ mô phỏng, miễn phí năng lượng.
  - **Phe Ngộ Không (`0..3`):**
    - `0` **Khiên Hầu:** Máu bằng `35%` máu tướng, chia sẻ `50%` sát thương tướng nhận, húc khiên cận chiến (`25%` công).
    - `1` **Chiến Hầu:** Cận chiến vung gậy tre sát thương cao (`48%` công).
    - `2` **Đào Hầu:** Tầm xa ném trái đào theo cung parabol (`38%` công).
    - `3` **Linh Hầu:** Hồi `4,5%` máu tối đa tướng cho **đúng đồng minh có tỉ lệ máu thấp nhất** (tướng hoặc lính bị thương), chu kỳ `2,4 giây`.
  - **Phe Kael (`4..7`):**
    - `4` **Long Vệ:** Máu `35%` máu tướng, chia sẻ `50%` sát thương tướng nhận, húc khiên hắc hoả (`25%` công).
    - `5` **Long Trảo:** Tốc kích song trảo cận chiến nhanh (`760 ms`/đòn, `31%` công).
    - `6` **Hỏa Long:** Bay trên không, phun lửa diện rộng bán kính `120 px` (`36%` công).
    - `7` **Long Pháp Sư:** Tầm xa khắc huyết ấn làm yếu địch còn `75%` sức tấn công trong `2,3 giây` (`32%` công).
- **Hoạt ảnh 28 khung riêng cho từng nhân vật (`tools/extract_army.py`, `public/assets/army/troop_0..7.webp`, `src/config/armyFrames.json`):**
  - Thay thế hoàn toàn kiểu nghiêng cứng một ảnh tĩnh bằng tấm sprite sheet `7×4` (`184×168 px`/ô, nền trong suốt, ghim điểm neo chân tại `(76, groundY)`):
    - **8 khung Đứng chờ (`0..7`):** Thở ngực/đầu, đuôi/khăn/áo choàng đung đưa lệch pha, vỗ cánh tại chỗ với Hỏa Long.
    - **8 khung Chạy / Bay (`8..15`):** Hai chân bước đối pha rõ rệt, nhún hông 2 nhịp/chu kỳ; Hỏa Long vỗ cánh 8 nhịp bay lướt.
    - **12 khung Hành động đặc trưng (`16..27`):** Khớp chính xác đỉnh va chạm tại khung thứ 7 (`frame 22` ở `340 ms` `windupMs`): gồng & húc khiên, vung cao & bổ gậy tre, ném đào (đã xoá sạch trái đào bay dính cứng trên ảnh gốc và tách thành `peach.webp`), dâng hồ lô ngọc, cào song trảo 2 nhịp, vươn cổ phun lửa (`fire.webp`, tắt lửa miệng khi nghỉ), nâng huyết tinh thể phóng ấn chú.
- **Hiệu ứng đồng bộ, đỡ đòn, trúng đòn, triệu hồi & tan biến riêng hai phe (`src/battle/ArmyRenderer.ts`):**
  - **Triệu hồi:** Khói vàng Cân Đẩu + vòng ngọc cho phe Ngộ Không; vòng lửa nham thạch + tia hắc hoả cho phe Kael.
  - **Đỡ đòn & trúng đòn:** Lính giật lùi nhẹ, loé sáng màu phe (không phủ trắng đặc); Khiên Hầu & Long Vệ bung vòm chắn sáng trước mặt khiên khi chia sẻ sát thương hộ tướng.
  - **Hồi máu & làm yếu:** Luồng ngọc lục bảo từ hồ lô của Linh Hầu bay tới đúng toạ độ đồng minh yếu nhất kèm vòng lục bảo & số `+HP`; kẻ địch bị Long Pháp Sư làm yếu có vòng huyết ấn tím đỏ xoay dưới chân suốt thời gian hiệu lực.
  - **Tan biến:** Khi lính cạn máu do đỡ đòn, bóng linh thể vươn lên và tan thành khói vàng (phe Ngộ Không) hoặc tàn lửa vảy rồng (phe Kael).
  - **Giao diện triệu hồi (`src/styles/main.css`):** Khung vàng đồng bộ giao diện game, phím tắt `3–6` trên máy tính, thu gọn gọn gàng ở góc trái dưới trên màn hình điện thoại dọc (`375×812`).
- **Đã kiểm chứng trực quan trên trình duyệt (`?dev`, 0 lỗi console):**
  - Đấu trường Kael (`1280×800`, tốc độ `x2`): triệu hồi đủ Long Vệ, Long Trảo, Hỏa Long (bay trên bóng đất, phun lửa) và Long Pháp Sư (vòng huyết ấn tím đỏ dưới chân địch).
  - Đấu trường Tôn Ngộ Không (`1280×800`, cấp 100): triệu hồi đủ Khiên Hầu, Chiến Hầu, Đào Hầu (đã sạch đào dính cứng), Linh Hầu (hồi máu hiện số xanh) chiến đấu cùng Phân Thân Thuật.
  - Khung điện thoại `375×812` & nút `Chơi lại`: bảng `Triệu hồi` mở/đóng mượt, không đè thẻ tướng phía trên hay 4 nút kỹ năng phía dưới; dữ liệu thật `mythicEmpires.save.v2` giữ nguyên.

## 3. Hạn chế còn lại & hướng mở rộng tiếp theo
- Các tấm 28 khung hiện được sinh tự động bằng biến dạng khớp bộ phận (mesh-part articulation) từ 8 tranh gốc đơn (`assets-src/army/0..7.png`). Nếu sau này có bộ tranh vẽ tay riêng từng góc xoay cho từng lính, chỉ cần thay vào `public/assets/army/troop_<k>.webp` và giữ nguyên cấu trúc `armyFrames.json` (`8 đứng + 8 chạy/bay + 12 hành động`).
- Đã làm (10/12): trong đấu trường, Khiên Hầu / Long Vệ kéo đối thủ thường đứng trong bán kính `230 px` (`TAUNT_RADIUS` trong `BattleSim.ts`) và gần nó hơn tướng; đối thủ đó đánh thẳng vào lính. Boss vẫn nhắm tướng. Đòn đánh vào tướng vẫn được lính chia sẻ như cũ (`50%` với Khiên Hầu / Long Vệ, `20%` với lính khác).
- Chưa tự xuất bản lên mạng (giữ nguyên theo yêu cầu).
