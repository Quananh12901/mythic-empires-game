# Thi thử và môn Kinh tế vĩ mô

Ngày 13/12/2026.

## Mục đích

Người chơi là sinh viên HUB đang ôn thi cuối kỳ. Game hiện chỉ có môn Tiền tệ, Ngân hàng và Fintech (TTNH), và chỉ cho trả lời từng câu (Ôn tập) hoặc làm kiểm tra ngắn sau bài. Người chơi muốn:

1. **Thi thử:** làm một đề giống kỳ thi thật (nhiều câu, có giờ, không biết đáp án cho tới khi nộp), rồi xem điểm và chỗ sai.
2. **Thêm môn Kinh tế vĩ mô (MES303):** câu hỏi lấy từ trang "Ôn Kinh tế vĩ mô MES303" của người chơi trên claude.ai.

Thể thức thi thật của MES303 ghi trên trang đó: 40 câu trắc nghiệm, 60 phút, chiếm 50% điểm.

## Mục tiêu

- Bảng Học tập có nút chọn môn: Tiền tệ hoặc Vĩ mô.
- Môn Vĩ mô có thẻ Ôn tập và thẻ Thi thử. Không có thẻ Bài học (người chơi đã chọn: phần đọc bài vẫn để trên trang web).
- Môn TTNH giữ nguyên Bài học, Ôn tập, và có thêm Thi thử.
- Thi thử có hai cỡ:
  - **Thi thử cả môn:** 40 câu, 60 phút, chia đều cho các chương (Vĩ mô 8 chương × 5 câu; TTNH 6 chương: 7, 7, 7, 7, 6, 6). Chia đều chứ không theo số câu có sẵn, vì chương 2 và 3 Vĩ mô nhiều câu LMS hơn hẳn và sẽ lấn đề.
  - **Kiểm tra chương:** 10 câu, 15 phút, chỉ một chương.
- Trong lúc thi: không hiện đúng sai. Có thể đi lại giữa các câu, đánh dấu câu cần xem lại, thấy ô số câu đã làm. Hết giờ thì tự nộp.
- Nộp bài: điểm thang 10, số câu đúng theo từng chương, danh sách câu sai kèm đáp án đúng và lời giải. Câu sai đưa vào hộp Leitner (`qbox`) như Ôn tập, để Ôn tập hỏi lại nhiều hơn.
- Lưu lịch sử thi (điểm, ngày, cỡ đề) để thấy mình tiến bộ. Hiện điểm cao nhất và 5 lần gần nhất.

## Không làm

- Không viết bài đọc cho môn Vĩ mô.
- Không đưa flashcard, bài tập công thức, đồ thị của trang web vào game.
- Không đồng bộ tiến độ giữa trang web và game.
- Không có máy chủ chấm bài. Đề và đáp án nằm trên máy như ngân hàng TTNH hiện nay.

## Điều phải tránh

- Người chơi cày đề để lấy tài nguyên vô hạn. Thi thử phải thưởng ít hơn tổng thưởng nếu trả lời từng câu ở Ôn tập trong cùng thời gian, trừ phần thưởng mỗi ngày.
- Bản lưu cũ không mở được, hoặc mã câu Vĩ mô trùng mã câu TTNH trong `qbox`.
- Đóng trang hay đóng bảng giữa chừng làm mất tài nguyên hay hỏng bản lưu.

## Cách đã cân nhắc

| Cách | Được | Mất |
| --- | --- | --- |
| **A. Môn Vĩ mô chỉ có câu hỏi** (Ôn tập + Thi thử) | Nhanh. Không phải viết lại nội dung. Trang web vẫn giữ phần đồ thị và bài tập công thức | Trong game không có chỗ đọc lý thuyết Vĩ mô |
| B. Thêm Bài học cho Vĩ mô như TTNH | Đủ vòng học trong game | Phải viết lại 8 chương thành vài chục bài, tốn công gấp nhiều lần |

Người chơi chọn **A**.

## Nguồn câu hỏi Vĩ mô

Trang web (bản 1796895766-9b54) có:

| Bộ | Số câu | Dạng | Dùng ở |
| --- | --- | --- | --- |
| `qz` (Quiz) | 99, chia 8 chương (17, 17, 10, 10, 10, 10, 14, 11) | 4 đáp án, có lời giải | Ôn tập, Thi thử |
| Ôn tập LMS chương 1 | 25 | 4 đáp án, đáp án đã khớp LMS | Ôn tập, Thi thử |
| `tf` (Đúng/Sai) | 88 | 2 đáp án Đúng, Sai | Chỉ Ôn tập |
| `cards` (Flashcard) | 106 | thẻ | Không dùng |

Thêm câu chép từ LMS HUB (khoá MES303_2614_1_D07) ngày 13/12, từ trang xem lại bài người chơi đã nộp đạt 10/10:

| Bộ | Số câu | Ghi chú |
| --- | --- | --- |
| Ôn tập: Chương 2 | 104 | 4 đáp án, đáp án lấy từ dòng "The correct answer is" của LMS |
| Ôn tập: Chương 3 | 75 | như trên |

Dữ liệu thô nằm ở `data-src/vimo/lms_c2_c3.json` (`{ "2": [{ q, o, a }], "3": [...] }`). Không câu nào trùng nhau hay trùng quiz của trang web. Câu LMS không có lời giải: người làm viết lời giải ngắn (1 đến 3 câu, bằng lời riêng) cho cả 179 câu, kiểm tra lại đáp án câu tính toán khi viết. Một số câu LMS có đáp án nhắc tên đáp án khác ("Cả lựa chọn (a) và (b) đều đúng", "Tất cả các câu trên đều đúng") hoặc còn sót nhãn như "(c) ..." ở đầu đáp án. Script sửa nhãn sót, đổi "(a) và (b)" thành nội dung cụ thể khi được, và đánh dấu `fixedOrder: true` cho câu không được xáo đáp án (cả ở Ôn tập lẫn Thi thử; `QuestionBankProvider` cần tôn trọng cờ này). Chương 4 đến 8 trên LMS đã đóng và người chơi chưa làm lần nào, nên không xem lại được.

Đề thi thật là trắc nghiệm 4 đáp án, nên thi thử chỉ dùng câu 4 đáp án (303 câu). Câu Đúng/Sai chỉ có ở Ôn tập (quyết định của Claude).

Cách lấy dữ liệu: script `tools/import_macro.mjs`, cách dùng giống `tools/import_learning.mjs`. Script đọc trang đã tải về, tìm khối `const qz=`, `const tf=` và mảng `D` của phần LMS, chạy trong vùng cách ly. Script cũng đọc `data-src/vimo/lms_c2_c3.json` và tệp lời giải `data-src/vimo/lms_explain.json` (mã câu → lời giải), rồi ghi `src/config/learning/vimo.json` theo đúng cấu trúc `QuestionBank`. Tên chương lấy từ các khối `<section id="v-c<N>">` (thẻ `h1`). Mã câu có tiền tố riêng để không trùng TTNH: `vm<chương>q<số>`, `vm<chương>tf<số>`, `vm<chương>lms<số>`. Trường `src` ghi nguồn (`Quiz`, `Đúng/Sai`, `LMS`) để giao diện hiện nhãn "Câu LMS".

Câu Vĩ mô không có độ khó. Câu Đúng/Sai nhận độ khó 1, câu 4 đáp án nhận độ khó 2 (quyết định của Claude). Câu Đúng/Sai không xáo đáp án: "Đúng" luôn đứng trước.

## Thiết kế

### Môn học

- Thêm khái niệm môn (`SubjectId = 'ttnh' | 'vimo'`). Mỗi môn có: tên, ngân hàng câu, có Bài học hay không, thể thức thi.
- Mỗi môn có một `QuestionBankProvider` riêng (`bank-ttnh`, `bank-vimo`). `LearningService` đổi nguồn bằng `setProvider` có sẵn.
- Môn đang chọn lưu trong bản lưu (`learning.subject`), mặc định `ttnh`, để mở lại game vẫn đúng môn.
- `qbox` dùng chung, vì mã câu hai môn không trùng nhau.

### Thi thử (logic thuần, `src/systems/learning/ExamService.ts`)

- `start(subject, scope)` với `scope` là `'full'` hoặc số chương. Rút câu không lặp. Đề cả môn chia đều số câu cho các chương, phần dư dồn cho các chương đầu. Trong một chương, câu ít khi gặp (theo `qbox`) được ưu tiên rút trước để mỗi lần thi gặp câu mới. Xáo thứ tự câu và đáp án, trừ đáp án kiểu "Tất cả các câu trên đều đúng" hay "Cả (a) và (b)": câu nào có đáp án nhắc tới đáp án khác thì giữ nguyên thứ tự.
- Lưu mốc thời gian tuyệt đối `start` và `end`, không dùng bộ đếm. Giao diện chỉ đọc `Date.now()` để vẽ đồng hồ.
- Bài đang làm chỉ nằm trong bộ nhớ, không ghi vào bản lưu. Đóng bảng giữa chừng thì hỏi lại "Bỏ bài thi?". Đóng trang thì mất bài, không mất gì khác.
- `submit()` chấm điểm, cập nhật `qbox` cho mọi câu, ghi kết quả vào lịch sử, rồi cấp thưởng qua `RewardService`.
- Kiểm thử Vitest: chia câu theo chương, không trùng câu, chấm điểm đúng, hết giờ thì tự nộp, mã thưởng không cấp hai lần.

### Phần thưởng

- Thi thử cả môn: lần nộp đầu tiên trong ngày của mỗi môn được thưởng `số câu đúng × BASE_REWARD`, cộng thêm 10 lần `BASE_REWARD` nếu đạt từ 8 điểm. XP người chơi và XP tướng tính tương tự. Mã thưởng `exam:<môn>:full:<YYYY-MM-DD>`.
- Kiểm tra chương: lần đầu trong ngày của mỗi chương, `số câu đúng × BASE_REWARD`. Mã `exam:<môn>:ch<N>:<YYYY-MM-DD>`.
- Các lần nộp sau trong ngày vẫn có điểm, lịch sử và cập nhật `qbox`, nhưng không có thưởng. Màn bắt đầu thi nói rõ lần này có thưởng hay không.
- Không áp hệ số Học viện, chuỗi đúng hay độ khó cho thưởng thi thử, để thi thử không lấn Ôn tập (quyết định của Claude, chỉnh được sau).

### Bản lưu

- Thêm `learning.subject` và `learning.exams`: mảng tối đa 30 lần thi gần nhất `{ subject, scope, correct, total, at }`.
- `sanitizeV2`: thiếu thì nhận mặc định, môn lạ thì về `ttnh`, mục thi hỏng thì bỏ, cắt còn 30. `migrateV1` nhận mặc định. Có kiểm thử cho bản lưu cũ.
- Mốc ngày cho mã thưởng tính theo giờ máy của người chơi.

### Giao diện (`src/ui/panels/learning/`)

- Đầu bảng Học tập có công tắc môn: `Tiền tệ | Vĩ mô`. Phụ đề bảng đổi theo môn.
- Thẻ: TTNH có `Bài học | Ôn tập | Thi thử`, Vĩ mô có `Ôn tập | Thi thử`.
- Thẻ Thi thử, màn chọn:
  ```
  Thi thử cả môn       40 câu · 60 phút       [Bắt đầu]
                       Hôm nay còn thưởng
  Kiểm tra chương      [Ch.1] [Ch.2] ... [Ch.8]   10 câu · 15 phút
  Điểm cao nhất 8,25 · 5 lần gần nhất: 6,5  7,0  7,75  8,25  7,5
  ```
- Màn làm bài: thanh trên có đồng hồ đếm ngược (đỏ khi còn dưới 5 phút) và nút Nộp bài. Giữa màn là câu hỏi và 4 đáp án (phím 1 đến 4). Dưới là ô số câu (đã làm, đang xem, đánh dấu), các nút Câu trước, Câu sau, Đánh dấu. Nộp khi còn câu chưa làm thì hỏi lại.
- Màn kết quả: điểm lớn, số câu đúng trên tổng, phần thưởng (nếu có), cột đúng theo chương, rồi danh sách câu sai có đáp án đúng và lời giải. Nút Làm đề mới và Ôn câu sai (chuyển sang Ôn tập của chương yếu nhất).
- Giao diện phải dùng được trên điện thoại 375×812: ô số câu xuống dòng, nút đủ lớn để chạm.

### Tài liệu

- README, phần "Câu hỏi học tập": thêm mục Môn Vĩ mô (nguồn, cách chạy `import_macro.mjs`, số câu), mục Thi thử (thể thức, thưởng, bản lưu).
- `tests/learningBank.test.ts` hoặc tệp kiểm thử mới đếm đúng số câu Vĩ mô.

## Để người làm tự quyết

- Chia tệp và tên hàm trong `ExamService`, cách tách giao diện thành các tệp nhỏ.
- Kiểu dáng ô số câu và đồng hồ, giữ phong cách khung vàng hiện có của bảng Học tập.

## Còn chờ người chơi

- Thể thức thi cuối kỳ môn TTNH. Đang tạm đặt 40 câu, 60 phút, rút từ `ttnh.json`, `chapterTests.json` và `extraQuestions.json`. Đề thật khác thì chỉ cần sửa thông số của môn.
- Có đưa 179 câu LMS chương 2, 3 lên trang web ôn Vĩ mô không. Thiết kế này không làm việc đó.
