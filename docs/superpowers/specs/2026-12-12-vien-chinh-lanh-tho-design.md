# Viễn chinh lãnh thổ: thiết kế

Ngày 12/12/2026. Thay Viễn chinh 6 màn hiện tại (chuyển sang mục Luyện tập của Đấu trường) bằng chế độ chinh phạt lãnh thổ.

## Quyết định đã chốt với người dùng

- Chiếm ô đất thì ô sản xuất tài nguyên về thành.
- Địch phản công ô biên. Thua trận giữ ô hoặc để quá hạn thì **mất hẳn ô**, phải chiếm lại. Ô phía sau vẫn giữ (không mất dây chuyền).
- Địch gồm **các nền văn minh khác** (tướng và lính của phe đó) và quái ở vùng hoang.
- Tướng địch dùng **đầy đủ kỹ năng** như khi người chơi điều khiển. Đây cũng là nền cho đánh nhau giữa người chơi sau này (chưa làm, cần máy chủ).
- Độ khó cố định theo cấp đề xuất của ô (cân bằng hướng A), không quy theo công tướng người chơi.

## Thứ tự làm

1. **Cân bằng hướng A.** Quái tính chỉ số theo tướng mẫu ở cấp đề xuất của màn hoặc tầng, thay cho tướng người chơi. Hiện cấp đề xuất ở màn chuẩn bị trận. 6 trận Viễn chinh cũ vào mục Luyện tập.
2. **Bản đồ lãnh thổ.** Ô đất, kề nhau, sản xuất, phản công, lưu trữ.
3. **Phía địch trong `BattleSim`.** Lính địch, rồi tướng địch đủ kỹ năng.

## Bản đồ

- Một bản đồ thế giới (tranh Gemini bản web, cắt bằng `tools/*.py`). Vùng nhà của phe người chơi ở giữa.
- Mỗi nền văn minh còn lại giữ một vùng. Thêm vùng hoang của quái: Rừng bị nguyền rủa, Hang Nham Thạch.
- Mỗi vùng 8–10 ô và một thủ phủ (tướng phe đó, hoặc boss ở vùng hoang).
- Chỉ đánh được ô kề ô đã có. Ô có loại: thường, tinh anh, thủ phủ.
- Phe chưa chọn nền văn minh (`civ: null`, bản lưu cũ, chế độ dev): coi vùng nhà là một phe mặc định, cần chốt khi viết kế hoạch.

## Sản xuất

- Mỗi ô cho một loại tài nguyên: rừng (gỗ), mỏ (đá), làng (vàng), đền (tri thức).
- Tính bằng mốc thời gian tuyệt đối như công trình (`lastCollect`, có sức chứa). Không dùng bộ đếm `setInterval`.
- Chiếm thủ phủ cộng thêm sản lượng cho các ô của vùng đó.

## Phản công

- Định kỳ theo mốc thời gian tuyệt đối, một ô biên bị tấn công. Có hạn giữ ô (đề xuất 12 giờ).
- Trận giữ ô: Bảo vệ thành rút gọn (khoảng 3 đợt) bằng `DefenseSim`. Phản công của phe khác thì đợt quái là lính phe đó.
- Thua hoặc quá hạn: ô về tay địch, ngừng sản xuất, mở lại để đánh chiếm.
- Chưa chốt: tần suất phản công, số ô tối thiểu trước khi bị phản công, có giới hạn phản công khi người chơi vắng lâu hay không.

## Lưu trữ

- Trường mới trong `SaveData` (ví dụ `territory`): ô đã chiếm, `lastCollect` từng ô, phản công đang chờ (ô, mốc hết hạn).
- Sửa `sanitizeV2` và `migrateV1` kèm kiểm thử, để bản cũ không có trường này vẫn mở được.
- Thưởng lần đầu chiếm ô đi qua `RewardService` với mã riêng.

## Phía địch trong BattleSim

Hiện `BattleSim` giả định một tướng duy nhất ở phía người chơi (`this.hero`, khoảng 78 chỗ), kỹ năng viết riêng cho từng tướng và chỉ đọc `this.hero`. Quái chỉ đánh thường và tung kỹ năng boss.

Việc cần làm:
- **Lính địch:** lính có thêm phe; logic chọn mục tiêu và hồi máu chạy theo phe.
- **Tướng địch:** tách trạng thái và kỹ năng của tướng thành một bộ điều khiển theo từng tướng, nhận "người tung chiêu" làm tham số thay vì `this.hero`. Phía người chơi bấm nút, phía địch có AI quyết định khi nào tung chiêu (dựa trên năng lượng, hồi chiêu, khoảng cách, máu).
- Hiển thị: tướng địch dùng chung rig và tranh với tướng người chơi, lật hướng.
- Kiểm thử: hai tướng đối đầu chạy đủ kỹ năng không treo; kết quả xác định theo `seed`.

Đây là phần lớn và rủi ro nhất, nên làm trên nhánh riêng và có kiểm thử trước khi gắn vào bản đồ.
