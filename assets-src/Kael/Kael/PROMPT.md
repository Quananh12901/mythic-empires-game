# Mythic Empires · Giai đoạn 3 · Kael – Thái Cổ Long Quyền

Đọc dự án hiện tại, README và các ảnh bên cạnh file này. Sao lưu thay đổi hiện có. Lập kế hoạch ngắn rồi trực tiếp triển khai, chạy thử và sửa lỗi trong dự án Phaser 3 + TypeScript + Vite. Giữ nguyên chức năng giai đoạn 2, dữ liệu thật, bản lưu cũ và kho riêng ?dev. Chỉ tập trung Kael và đấu trường PvE. Toàn bộ giao diện tiếng Việt.

## 1. Chuẩn bị ảnh và màn hình thử chuyển động trước

Giữ ảnh nguồn. Viết script xuất PNG/WebP có alpha, kiểm tra viền trên nền sáng và tối. Xác định ranh giới bằng mắt hoặc nội dung ảnh vì các hàng có thể lệch. Không cắt mất sừng, đuôi hoặc hiệu ứng. Căn theo điểm giữa hai chân, giữ tỉ lệ nhân vật nhất quán. Tách hiệu ứng khỏi cơ thể khi cần. Không tải ảnh nguồn lớn khi chơi.

- portraits.png lấy 4 chân dung đầu. Bỏ hình đội vương miện. Dùng portrait5.png cho bậc V, không áo choàng. transform.png là tham chiếu dạng khổng lồ.
- forms.png có 3 cột, 2 hàng theo thứ tự I–V rồi Long Hóa.
- motion5.png và motionDragon.png có 4 cột, 3 hàng đứng chờ, chạy, đánh đơn. Bậc I–IV thiếu chuỗi chạy và đứng riêng. Giữ đúng trang phục, dùng chuyển động tạm nếu cần và ghi rõ phần thiếu.
- combo.png là mẫu combo chính, 6 hàng ứng với 5 bậc và Long Hóa. Bốn cột là tay trái, tay phải, tích lực, kết thúc. Đây là tư thế chính. Bổ sung tư thế thu tay, chuyển vai, hồi phục. Kiểm tra tính nhất quán hai tay, không lật cả người để giả đổi tay. Chỉ lật toàn bộ chuỗi khi đổi hướng di chuyển.
- skills.png có 3 cột, 2 hàng theo thứ tự kỹ năng bên dưới.

Trong ?dev tạo trình xem chọn hình thái, hướng, động tác, chạy chậm 0.25x, dừng và bước từng khung. Hiển thị số đòn, bên tay và mốc sát thương. Cho phép xem ngay cấp 100 và kích hoạt Long Hóa.

## 2. Combo đặc trưng cho cả sáu hình thái

Dùng đồng hồ mô phỏng, cấu hình thời điểm bằng dữ liệu. Một chuỗi 2,5 giây gồm đúng 13 đòn khi trúng đủ.
- 0–200 ms jab trái, 200–400 ms cross phải.
- 400–1400 ms liên hoàn 10 cú, trái phải xen kẽ 5 cặp. Phải thấy hai vai luân phiên và tay kia thu về. Không dùng nhiều bóng xuất phát cùng một vai. Mỗi cú một sự kiện riêng.
- 1400–1800 ms ngưng nhịp, ánh sáng tụ vào nắm tay.
- 1800–2100 ms tung một cú Long Quyền mạnh nhất. Đầu rồng vàng, sóng xung kích, bụi đất, âm trầm, rung nhẹ và giữ hình va chạm 80 ms nằm trong thời lượng này. Chỉ gây sát thương một lần. Cho phép tắt rung và giảm hiệu ứng.
- 2100–2500 ms dư chấn và trở về tư thế chờ.
Đồng bộ hình, âm và sát thương ở x1/x2 kể cả khi tụt FPS. Hủy các sự kiện còn lại khi trận kết thúc. Không để hiệu ứng che tay liên hoàn.

## 3. Tướng và kỹ năng

Một Kael khởi đầu miễn phí để thử. Tách dữ liệu để thêm tướng sau. Cấp 1–100, đổi bậc ở 21,41,61,81. Bậc I Bán Long, II Long Quyền, III Long Vương, IV Long Thần, V Thái Cổ Long Quyền. Kinh nghiệm từ học tập qua RewardService, chống cộng trùng. Không gắn giới hạn cấp tướng với MAX_LEVEL công trình.

1. Long Quyền cấp 1, đánh thường jab và cross.
2. Bách Liệt Quyền cấp 10, tự động dùng combo đầy đủ khi hết hồi chiêu.
3. Long Lân Hộ Thể cấp 21, tạo khiên.
4. Huyết Mạch Long Đế cấp 41, nội tại tích sức mạnh trong trận.
5. Thiên Long Phá Giới cấp 61, tuyệt kỹ chủ động rồng vàng.
6. Nguyên Thủy Long Hóa cấp 100, chủ động tiêu 100/100 năng lượng, kéo dài 15 giây mô phỏng. Tăng kích thước 1,8 lần, sát thương 70%, phòng thủ 50%, tốc đánh 30%, hồi máu bằng 15% sát thương thực gây ra. Đổi toàn bộ hoạt ảnh, thêm vảy sáng, bụi, vòng xung kích. Không cộng dồn. Hết giờ hoặc kết thúc trận phải hoàn nguyên, không lưu buff. Dạng này không phải bậc VI.

Đặt các chỉ số chưa chốt trong cấu hình và ghi rõ giả định cân bằng. Tránh cộng sát thương trùng khi chuyển trạng thái giữa combo.

## 4. Tích hợp

Mở Đại sảnh từ nút Tướng hoặc công trình. Có hồ sơ, XP, chỉ số, kỹ năng, điều kiện mở, xem trước bậc, nâng cấp, hiệu ứng thức tỉnh và đội hình tối đa 5 vị trí không trùng. Kael đi lại quanh làng, tránh công trình, có bóng và sắp lớp theo tọa độ chân. Không chặn thao tác xây dựng.

Tạo đấu trường PvE riêng, chọn vị trí thả tướng, đối thủ tập luyện, tự di chuyển và giao chiến, người chơi bấm tuyệt kỹ. Có máu, năng lượng, thời gian hồi, x1/x2, kết quả, chơi lại, về làng. Tách dữ liệu trận khỏi làng. Hỗ trợ chuột và cảm ứng. Chưa làm PvP.

## 5. Nghiệm thu

Chạy lại 35 test cũ, thêm test ranh giới cấp, thưởng trùng, combo 13 đòn đúng thứ tự, hủy giữa trận, thời gian biến hình và hoàn nguyên, tốc độ x2, cách ly lưu dev. Build production. Kiểm tra máy tính và khung điện thoại, xem chuyển động thực và chậm. Không ghi vào bản lưu thật khi thử. Cập nhật README, báo đường dẫn xem thử, kết quả thực tế, ảnh còn thiếu và phần chưa kiểm chứng. Không tuyên bố hoàn tất chuyển động nếu chỉ có tư thế tĩnh.
