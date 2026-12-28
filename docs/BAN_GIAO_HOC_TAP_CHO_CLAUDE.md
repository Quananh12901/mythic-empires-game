# Bàn giao cho Claude kiểm tra phần Học tập

Ngày 28/12/2026 · Mythic Empires 0.18.0 · Bản thử cục bộ sau mốc Git `ad7d07e`.

**Phạm vi chủ game giữ lại là Học tập.** Tính năng boss cộng đồng thử nghiệm đã được gỡ khỏi dự án, gồm giao diện, máy chủ, bảng dữ liệu, đồ họa và kiểm thử riêng. Các chế độ chiến đấu vốn có được giữ nguyên. Không cần chạy cập nhật cơ sở dữ liệu cho phần học. Chủ game muốn xem và duyệt trước khi commit, push hoặc phát hành.

## Những thay đổi cần xem

| Phần | Thay đổi | Tệp trong dự án |
| --- | --- | --- |
| Bảng Học tập | Màu và nền theo môn, tiến độ từng chương, thời gian đọc, nút Học tiếp và nhãn Tình huống | `src/main.ts`, `src/styles/study.css` (mới), `src/ui/panels/LearningPanel.ts`, `src/ui/panels/learning/LessonsTab.ts` |
| Đọc bài | Mục lục theo tiêu đề và hình, lối tắt tới hình, đồ thị, mô hình 3D hoặc hoạt động của bài. Dùng lại hình và mô hình có sẵn | `src/ui/panels/learning/LessonReader.ts`, `src/ui/panels/learning/Experiments.ts` (mới) |
| Triết học | Năm tình huống có hoạt ảnh, hai nhánh mỗi tình huống. Có thể so sánh hệ quả, thử lại, đọc giải thích và các giả định | `src/content/learning/scenarios.ts` (mới), `Experiments.ts`, `study.css` |
| Ngân hàng bài tính | Đăng ký 30 câu Tiền tệ và 6 câu Hiến pháp. Dùng luồng Tính toán có sẵn của Vĩ mô. Không thêm bài tính cho Vĩ mô hoặc Triết học | `src/config/learning/subjects.ts`, `src/config/learning/ttnhCalc.json` (mới), `src/config/learning/lhpCalc.json` (mới) |
| Làm bài | Bảng công thức gập sẵn, số bài nguồn, lời giải ba bước sau khi chọn, cuộn tới lời giải và nút tiếp trên màn hẹp. Chặn nhấn giữ phím và Enter khi mở công thức | `src/ui/panels/learning/DrillTab.ts`, `src/ui/panels/learning/AnswerSheet.ts` |
| Xem lại bài | Dùng bài và tiêu đề mục khai báo trong câu mới. Khi tạo lại liên kết, báo lỗi nếu không tìm thấy mục | `tools/link_questions.mjs`, `src/config/learning/lessonRefs.json` |
| Tiến độ | Đưa mã câu tính vào danh sách câu hợp lệ để không mất mức thuộc khi dọn dữ liệu lúc mở lại. Không đổi cấu trúc lưu, không trộn câu mới vào đề thi | `src/core/GameContext.ts`, `src/systems/learning/Curriculum.ts` |
| Kiểm thử và hướng dẫn | Đối chiếu phép tính, đơn vị, đáp án xáo trộn, liên kết, nhánh, mức thuộc và thưởng một lần | `tests/study.test.ts` (mới), `tests/drill.test.ts`, `src/config/guide.ts`, `README.md`, `PROJECT.md` |

Có 15 tệp sửa và 6 tệp mới cho phần học, chưa tính tệp bàn giao này. Dùng `git status --short` cùng `git diff` để thấy cả tệp chưa được Git theo dõi. Các thay đổi có từ trước ở `.impeccable/hook.cache.json`, `tests/__snapshots__/simGolden.test.ts.snap`, `.gitattributes`, `graphify-out/`, `src/.graphifyignore` và `src/graphify-out/` nằm ngoài phần học.

## Nội dung và ví dụ đối chiếu

- **Tiền tệ → Tính toán** có 6 chương. Số câu lần lượt là 6, 7, 4, 7, 3, 3. Nội dung gồm tài sản và các khối tiền, tín phiếu, trái phiếu, tỷ giá, thu chi lãi, tạo tiền, phương trình Fisher, ngân sách và tốc độ xử lý dữ liệu. Ví dụ chương 1, căn hộ 1,8 tỷ đồng cộng 240 triệu tiền gửi rồi trừ 650 triệu nợ cho kết quả 1.390 triệu đồng.
- **Hiến pháp → Tính toán** có 3 câu chương 5 và 3 câu chương 6. Kiểm tra đúng mẫu số, phân biệt quá nửa với ít nhất hai phần ba và làm tròn lên khi cần số người nguyên. Đây là bài tập theo tài liệu trong game.
- **Bài học → Thử thay số** ở Tiền tệ 1.1 và 1.4, Vĩ mô 1.1, Hiến pháp 6.1. Thử kéo nợ từ 800 lên 850 triệu, kiểm tra tài sản thuần từ 0 thành −50 triệu. Ở bài M1/M2, chuyển khoản sang tiền gửi kỳ hạn làm M1 giảm trong khi M2 vẫn là 500 triệu theo giả định của bài.
- **Triết học → Bài học → Thử tình huống** tại 1.1, 1.4, 2.7, 2.9, 3.1. Tình huống 1.4 giả định đường chở gỗ chỉ chuyển được hai kiện. Thêm thợ vẫn giao hai đơn, mở thêm đường có thể giao sáu đơn. Các nhánh minh họa theo điều kiện đã nêu. Chọn lại hay đặt lại cảnh không ghi điểm, phát thưởng hoặc trừ tài nguyên.

## Đề nghị kiểm tra độc lập

1. Đối chiếu các giả định, số ngày quy ước, phần trăm, đơn vị và cách làm tròn của 36 câu với bài gốc. Xem các lựa chọn có đúng một đáp án hợp lý, bảng công thức và hình có vô tình gợi đáp án trước khi chọn hay không.
2. Làm sai rồi mở **Xem lại bài**, kiểm tra nhảy đúng mục, trở lại đúng câu. Làm lại các câu sai đến hết chương, tải lại trang, làm lại từ đầu và kiểm tra không nhận thưởng lần hai. Giữ cách tính thưởng cũ theo môn và chương.
3. Thử hai nhánh và nút thử lại ở cả năm tình huống, kiểm tra hoạt ảnh khi giảm hiệu ứng. Kiểm tra cuộn, điều khiển bằng phím, chạm, xoay mô hình, bố cục lời giải và nút tiếp ở 1280×800 và 375×812.
4. Kiểm tra màn Ôn tập, Thi thử, kiểm tra cuối bài, tóm tắt chương và bản lưu cũ. Tệp `lessonRefs.json` là dữ liệu sinh ra. Nếu đổi tên mục hoặc sửa liên kết, chạy lại `node tools/link_questions.mjs` và kiểm tra phần chênh lệch.

## Cách chạy và kết quả

Đọc `AGENTS.md` và `docs/HUONG_DAN_KIEM_TRA.md`. Chạy lệnh trong thư mục có `package.json` ở `Mythic-Empires/`. Mở [bản thử tách khỏi bản chơi thật](http://localhost:5173/?dev) rồi vào **Học tập**. Nếu máy chủ chưa chạy, khởi động bằng `npm run dev`.

```powershell
npm run typecheck
npm test -- tests/study.test.ts tests/drill.test.ts tests/curriculum.test.ts tests/exam.test.ts tests/learningBank.test.ts tests/learningProgress.test.ts tests/lessonContent.test.ts tests/lessonFigures.test.ts tests/lessonMarkdown.test.ts tests/lessonRefs.test.ts tests/lessonService.test.ts tests/rewardLog.test.ts tests/vimoLessons.test.ts --maxWorkers=2
npm run build
```

- Kiểm tra kiểu dữ liệu và đóng gói thành công. Vite còn cảnh báo về gói JavaScript lớn hơn 2.000 kB. Bộ kiểm thử tập trung đạt 366/366 trong 13 tệp. Lần chạy rộng hơn đạt 1.427/1.427 trong 106 tệp, không chạy ba tệp ngoài phạm vi học tập là `gacha.test.ts`, `wishReveal.test.ts` và `newHeroes.test.ts`.
- Dữ liệu có 1.416 liên kết câu hỏi. Đã đối chiếu từng mã với bản trước khi sửa, 1.380 liên kết cũ giữ nguyên bài và mục, 36 liên kết mới khớp với 36 câu mới.
- Đã thử Chrome ở 1280×800 và 375×812 bằng hồ sơ riêng. Sau khi gỡ phần thử nghiệm, đã kiểm tra lại Viễn chinh, mở công thức, chọn sai, xem lại bài, sửa đúng, đổi môn, thử hai nhánh và đặt lại cả năm tình huống, kéo nhiệt độ và xoay mô hình nước. Không phát hiện yêu cầu mạng tới tính năng đã gỡ. Đã mở khóa bài trong phiên thử để tới các bài sau.
- Kiểm tra tự động không thay thế việc rà soát nội dung theo giáo trình của người học. Kích thước điện thoại được mô phỏng trong Chrome trên máy tính, chưa thử trên điện thoại vật lý.

Ảnh đối chiếu nằm trong `../shots/hoc-boss-20261228/` cạnh dự án. Tìm `kiem-tra-hoc-1280.png`, `kiem-tra-giai-375.png`, `kiem-tra-triet-3.1-1280.png` và `kiem-tra-vien-chinh-sau-go-375.png`. Bản trước khi nâng cấp học là `../backup_hoc_tap_20261228/`. Các bản sao lưu chỉ dùng để đọc và đối chiếu.
