# Vân Long: tướng rồng phương Đông của Long Tộc

Ngày: 13/12/2026. Đã được người dùng duyệt ("Giữ nguyên, làm đi").

## Vì sao

Người dùng muốn Kael là tướng độc quyền, chỉ tài khoản của họ dùng được. Hiện mỗi nền văn minh chỉ có một tướng và Kael là tướng duy nhất của Long Tộc, nên người chơi Long Tộc khác cần một tướng mới. Đây là dự án 1 trong 3 (2: khoá Kael theo tài khoản, 3: chế độ quân đoàn sâu hơn).

## Mục tiêu

- Tướng mới **Vân Long**, phe `longtoc`, là một con rồng phương Đông thật (không phải người).
- 5 bậc lớn dần từ rồng non đến trưởng thành: Ấu Long → Tiểu Long → Thủy Long → Lôi Long → Thần Long.
- Ngoại hình: thân dài uốn lượn như rắn, không cánh, bay trên mây, sừng hươu, râu dài, móng ôm ngọc. Bậc nhỏ thân ngắn mập, sừng mới nhú; bậc lớn dài, nhiều vòng, mây sấm quanh mình.
- Đánh từ xa bằng nước; càng lớn càng gọi sấm. Khác hẳn Kael (tay không, áp sát).
- Có mặt ở: Đại sảnh tướng, làng (VillageHero), Đấu trường, Bảo vệ thành (tướng thống lĩnh, đứng sau hàng lính, phun qua đầu lính).

## Ngoài phạm vi

- Khoá Kael theo tài khoản (dự án 2).
- Chiêu chủ động trong chế độ quân đoàn (dự án 3). Ở dự án này Vân Long làm thống lĩnh giống các tướng khác: đánh thường tầm xa, hào quang, đòn đánh lan.

## Bộ chiêu

Theo khuôn các tướng tranh ghép (Lữ Bố, Chú Cuội, Diệp Phàm): 3 nút chiêu trong Đấu trường, khiên và nội tại tự kích.

| Cấp | Loại | Tên | Tác dụng |
|----|----|----|----|
| 1 | đánh thường | Thủy Tức | Phun tia nước tầm xa. |
| 10 | chiêu 1 | Thủy Long Quyển | Vòi nước xoáy trước mặt, sát thương liên tục, kéo đối thủ lại gần. |
| 21 | chiêu 2 | Long Châu Lôi Kích | Mỗi đòn trúng nạp sấm vào ngọc. Bấm để ngọc phóng sét lan sang các đối thủ gần; ngọc càng đầy sét càng mạnh. |
| 41 | khiên | Vân Long Hộ Thể | Máu thấp thì cuộn mây che thân, chặn sát thương. |
| 61 | chiêu 3, tuyệt kỹ | Cửu Thiên Lôi Vũ | Mưa sấm trút xuống cả chiến trường. |
| 81 | nội tại | Thần Long Chi Uy | Đòn nước làm đối thủ ướt; sét đánh trúng đối thủ ướt gây thêm sát thương. |

**Quyết định của Claude (người dùng chưa duyệt riêng):** bản đề xuất đã duyệt đặt Thủy Long Quyển là chiêu tự dùng và Long Châu là nội tại cấp 41. Để dùng chung khung 3 nút của các tướng tranh ghép, Thủy Long Quyển thành nút chiêu 1, Long Châu thành nút chiêu 2 (vẫn nạp sấm theo đòn trúng), khiên chuyển sang cấp 41, thêm nội tại cấp 81 như Diệp Phàm.

## Cách làm

Theo đúng đường ống của Diệp Phàm:

- Tranh Gemini (bản web trên Chrome của người dùng) đặt trong `assets-src/longtoc/gemini/`, chuẩn hoá bằng `tools/apply_redrawn_heroes.py vanlong`, cắt bằng `tools/extract_vanlong.py` (`npm run vanlong`).
- Bộ tranh: `vanlong_tier1..5_base_4x3` (đứng/bay chờ, lướt, phun nước), `vanlong_skills_4x3` (3 chiêu), `vanlong_portraits_3x2`, `vanlong_skill_icons_3x2`, VFX 4×4 nền đen: vòi nước xoáy, sét lan, mưa sấm.
- Code: `src/config/vanlong.ts` (thông số), mục `vanlong` trong `HEROES`, `HeroSheetRig` (thêm `vanlong` vào `SheetHeroId`), `BattleSim` (3 chiêu), `DefenseSim` (thống lĩnh tầm xa), `ArenaScene`/`ArenaHud`, `VillageHero`, `HeroPanel`, `DevPanel`, `BootScene`.
- Bản lưu: `heroesOfCiv('longtoc')` sẽ có 2 tướng. Bản lưu cũ Long Tộc tự có thêm Vân Long cấp 1 (qua `defaultHeroes` trong `sanitizeHeroes`). Kiểm thử cho việc này.
- Cân bằng: chỉ số gốc đặt gần các tướng khác, thêm vào `tests/towerBalance.test.ts` nếu bài kiểm thử đó liệt kê tướng.

## Để người làm tự quyết

Số khung, nhịp ms, hệ số sát thương, cỡ vẽ; mô tả chữ trong game; màu hào quang (gợi ý xanh ngọc và tím sấm).
