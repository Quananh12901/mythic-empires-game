# Tướng và lính địch trong Viễn chinh

Ngày 13/12/2026. Đây là bước 3 của [Viễn chinh lãnh thổ](2026-12-12-vien-chinh-lanh-tho-design.md). Phần "Phía địch trong BattleSim" của tài liệu đó vẫn giữ nguyên giá trị.

## Vì sao

Người chơi đánh các vùng của nền văn minh khác mà chỉ gặp quái của Tháp thử thách. Họ muốn gặp tướng của phe đó cầm quân, đúng như những gì bản đồ đang hứa. Tướng địch dùng đủ kỹ năng để sau này có nền làm PvP.

## Đã quyết

- Ô của nền văn minh khác (`tile.faction` khác `'wild'`): đội địch gồm một tướng của phe đó (trong `heroesOfCiv`) và lính của phe đó (trong `civTroops`). Sức mạnh tăng theo cấp ô. Ô tinh nhuệ và thủ phủ có tướng mạnh hơn và nhiều lính hơn.
- Ô quái hoang (Rừng, Hang Nham Thạch, vùng nhà) giữ quái như hiện tại.
- Tướng địch dùng đủ kỹ năng như khi người chơi điều khiển, kể cả tuyệt kỹ và biến hình. Một AI quyết định khi nào tung chiêu.
- Thứ tự làm: lính địch trước, tướng địch sau.
- Bản lưu không đổi. Đội địch được tính từ ô đất, không lưu.

## Cách làm (đã chọn)

Cho `BattleSim` hai phe ngang nhau, không viết bản thứ hai chỉ cho tướng địch:
- Lính có thêm phe. Việc chọn mục tiêu, khiêu khích và hồi máu đều chạy theo phe.
- Trạng thái và kỹ năng của tướng nhận "người tung chiêu" làm tham số, không đọc thẳng `this.hero`.

Hướng bị loại: viết tướng địch bản gọn (vài chiêu đơn giản). Người dùng đã chọn đủ kỹ năng.

## Không làm

PvP, máy chủ, tranh mới. Tướng và lính địch dùng lại tranh có sẵn, lật hướng.

## Để người làm tự quyết

Hệ số sức mạnh theo cấp ô. Số lính theo loại ô. Chọn tướng nào khi phe có nhiều tướng (theo mã ô, để cố định). Ngưỡng cụ thể của AI.

## Kiểm thử

- Hai tướng đối đầu, chạy đủ kỹ năng mà không treo. Cùng `seed` thì cùng kết quả.
- Lính địch đánh lính và tướng của người chơi, và ngược lại.
- Trận cũ (Tháp, Luyện tập, vùng quái) vẫn cho kết quả như trước với cùng `seed`.
