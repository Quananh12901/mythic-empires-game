# Bài học môn Kinh tế vĩ mô (MES303)

Ngày 13/12/2026. Người dùng duyệt hướng A ("như Tiền tệ") và giao một lần.

## Mục đích

Người chơi học môn Vĩ mô trong game như đang học môn Tiền tệ: đọc bài theo thứ tự, mỗi bài có kiểm tra ngắn, cuối chương có kiểm tra lớn, qua bài thì được thưởng. Bài viết lại từ giáo trình Mankiw (bản tiếng Việt) người dùng gửi, đủ để học thay giáo trình khi ôn thi MES303.

## Mục tiêu

- Thẻ Bài học hiện ra khi chọn môn Vĩ mô, giống hệt cách dùng của môn Tiền tệ.
- Khoảng 40–45 bài, 8 chương, mỗi bài 900–1.600 chữ, đúng quy tắc định dạng của bài Tiền tệ (`README.md` mục "Học theo bài").
- Mỗi bài có ít nhất 3 câu kiểm tra; mỗi chương có 15 câu kiểm tra cuối chương.
- Tiến độ, thưởng và mức thuộc của hai môn tách hẳn nhau.
- Sửa lỗi đang chạy: `Curriculum.prune` xoá `qbox` của câu Vĩ mô mỗi lần mở game.

## Không làm

- Không đổi nội dung, mã bài hay tiến độ của môn Tiền tệ.
- Không đưa PDF giáo trình vào repo, không chép nguyên đoạn: viết lại bằng lời riêng, ghi nguồn chương Mankiw.
- Không thêm bài cho chương Mankiw không có trong danh sách người dùng gửi.

## Điều làm hỏng việc dù code chạy

- Bản lưu cũ mất tiến độ bài Tiền tệ, hoặc nhận lại thưởng đã nhận.
- Bài sai kiến thức hoặc công thức so với giáo trình.
- Câu kiểm tra hỏi điều bài chưa dạy.

## Ghép chương

| Chương môn | Giáo trình Mankiw |
|---|---|
| 1 Giới thiệu kinh tế học vĩ mô | Chương 1 và 2 |
| 2 GDP và CPI | Chương 10, 11 |
| 3 Sản xuất và tăng trưởng | Chương 12 |
| 4 Hệ thống tiền tệ | Chương 16 |
| 5 Tổng cầu và tổng cung | Chương 20 |
| 6 Chính sách tiền tệ và tài khoá | Chương 21 |
| 7 Lạm phát và thất nghiệp | Chương 15, 17, 22 |
| 8 Kinh tế vĩ mô nền kinh tế mở | Chương 18, 19 |

Tiêu đề chương giữ như `vimo.json`. Bài chia theo mục lớn của giáo trình (mục cấp 1 hoặc cấp 2 khi mục cấp 1 quá dài), đặt tên theo giáo trình.

## Cách làm đã chọn

**Mỗi môn một lộ trình** (lựa chọn của Claude, phần kỹ thuật người dùng giao): thêm danh sách bài riêng cho Vĩ mô, dùng chung `Curriculum`, `LessonService` và giao diện, mã có tiền tố `vm`.

Các cách đã loại: viết hệ bài học thứ hai riêng cho Vĩ mô (lặp code); gộp chung mã bài với Tiền tệ (đụng tiến độ đã lưu `1.1`, `chapter:1`).

**Giao một lần** (người dùng chọn): viết đủ 8 chương rồi mới đăng.

## Thiết kế

### Dữ liệu

- `src/config/learning/vimoCurriculum.json`: cùng cấu trúc `CurriculumDef`. Mã bài `vm<chương>.<số>` (ví dụ `vm2.3`), file `vimo/ch<N>/<mã>.md`. Câu kiểm tra gán bằng `ids` (câu Vĩ mô không có `src` theo mục) và `extraChecks`.
- `src/config/learning/vimoExtra.json`: câu bổ sung mã `vmx<chương>q<số>`, 4 đáp án, có lời giải.
- `src/config/learning/vimoChapterTests.json`: 15 câu mỗi chương, mã `vmt<chương>q<số>`.
- Bài: `src/content/learning/vimo/ch<N>/vm<N>.<số>.md`.

### Mã trong bản lưu

- `learning.lessons` khoá theo mã bài: `vm…` không trùng mã Tiền tệ.
- `learning.tests` khoá theo chương: Vĩ mô dùng `vm<N>` (Tiền tệ giữ `1`..`6`).
- Mã thưởng: `lesson:vm2.3`, `chapter:vm2`. Không đổi mã Tiền tệ, nên không ai nhận lại thưởng cũ.
- `ChapterDef` thêm trường tuỳ chọn `key` (khoá trong `tests` và mã thưởng); thiếu thì dùng `String(id)` như cũ.

### Logic

- `SUBJECTS` thêm `curriculum` cho từng môn (`hasLessons` suy từ có lộ trình hay không).
- `GameContext` tạo hai `Curriculum` và hai `LessonService`; `ctx.lessons` trả dịch vụ của môn đang chọn (getter), các chỗ gọi hiện có không đổi.
- `recordAnswer` (ghi `qbox`) dùng chung, vì mã câu hai môn không trùng.
- `prune` chạy một lần với hợp của hai lộ trình và cả hai ngân hàng câu, để không xoá dữ liệu của môn kia. Thêm kiểm thử: mở bản lưu có `qbox` của câu `vm…` thì vẫn còn.
- Provider Vĩ mô nhận `lessonOf` và `learned` từ lộ trình Vĩ mô, nên mục Ôn tập "Bài đã học" có cho Vĩ mô.
- `LessonService.toItem` giữ thứ tự đáp án khi câu có `fixedOrder`.
- Dev "Mở khoá mọi bài" mở cả hai lộ trình.

### Giao diện

- Vĩ mô hiện thẻ Bài học. Đổi môn khi đang đọc bài thì về danh sách bài của môn mới.
- Thứ tự thẻ, cách đọc, kiểm tra, thưởng giống Tiền tệ.

### Nội dung

- Claude đọc giáo trình: chương 1–2 có lớp chữ; chương 10–22 là bản scan, chuyển trang thành ảnh để đọc.
- Mỗi bài theo quy tắc bài Tiền tệ: tiêu đề `# <mã> <tên>`, mục `##`, hộp `[!vidu]`, `[!luuy]`, đúng một hộp `[!nho]` 3–5 ý, dòng cuối `Nguồn: Mankiw, Kinh tế học vĩ mô (bản tiếng Việt), chương …`.
- Ví dụ trong giáo trình là số liệu Mỹ; giữ ví dụ đó khi cần cho công thức, thêm ví dụ Việt Nam khi chắc số liệu.
- Câu kiểm tra ưu tiên câu Vĩ mô có sẵn khớp nội dung bài; bài dưới 3 câu thì viết thêm.

### Kiểm thử

- `tests/lessonContent.test.ts` chạy cho cả hai lộ trình: tiêu đề, hộp ý cần nhớ, dòng nguồn, độ dài 800–2.000 chữ, câu hợp lệ, mỗi bài ít nhất 3 câu kiểm tra, mỗi chương 15 câu kiểm tra cuối chương.
- Kiểm thử mã không trùng giữa hai môn và mã thưởng mới.
- Kiểm thử prune giữ dữ liệu cả hai môn.

## Để người làm tự quyết

- Số bài cụ thể từng chương và tên bài (theo mục giáo trình).
- Câu nào của ngân hàng gán vào bài nào.
- `minutes` mỗi bài tính theo số chữ như bài Tiền tệ.
