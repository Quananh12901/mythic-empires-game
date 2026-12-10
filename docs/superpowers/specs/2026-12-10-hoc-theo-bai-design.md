# Thiết kế: Học theo bài trong bảng Học tập

Ngày: 10/12/2026. Trạng thái: chờ duyệt.

## 1. Mục đích

Người chơi (chủ dự án, sinh viên HUB) muốn **học hiểu từ đầu** môn "Tiền tệ, Ngân hàng và Công nghệ tài chính" ngay trong game, không chỉ trả lời trắc nghiệm để lấy tài nguyên. Hiện bảng Học tập chỉ hỏi 251 câu trắc nghiệm, không có bài để đọc, và quên mọi câu sai khi đóng trang.

Sau thay đổi: bảng Học tập có lộ trình bài học theo chương. Mỗi bài đọc được trọn trong game (8–10 phút), có kiểm tra ngắn, học xong được thưởng lớn một lần. Tiến độ và câu hay sai được lưu lại.

## 2. Mục tiêu, không làm, không được xảy ra

**Mục tiêu**
- Khoảng 55–65 bài đầy đủ cho 6 chương, đọc xong không cần mở giáo trình.
- Học theo thứ tự: bài trước mở bài sau.
- Học là tự nguyện. Học xong bài và qua bài kiểm tra cuối chương được thưởng lớn, chỉ nhận một lần.
- Lưu bài đã học, điểm, và mức thuộc từng câu trong bản lưu (cả bản trên tài khoản).
- Thẻ Ôn tập ưu tiên câu hay sai và câu của bài đã học.

**Không làm (lần này)**
- Chương 5 (Khủng hoảng ngân hàng) và chương 8 (Fintech và tương lai ngân hàng) của giáo trình: slide của môn không có.
- Hình vẽ trong giáo trình. Bảng thì dựng lại bằng bảng Markdown, hình thì diễn tả bằng lời.
- Câu tự luận, thi thử có giờ, lịch ôn theo ngày.
- Sửa bài ngay trong game, đồng bộ với web học tập bên ngoài.

**Không được xảy ra**
- Bài đọc như chép giáo trình đổi vài chữ.
- Khoá phần chơi (xây, tiến hóa, trận) sau việc học.
- Mất tiến độ học khi tải lại trang, đổi máy (có tài khoản) hoặc mở bản lưu cũ.
- Nhận thưởng bài học hai lần.

## 3. Ràng buộc

- **Bản quyền giáo trình.** Giáo trình của Trường ĐH Ngân hàng TP.HCM là tác phẩm có bản quyền, và game đang chạy trên Netlify. Bài học phải là bài giảng viết bằng lời của người soạn: giải thích khái niệm, ví dụ tự đặt, bảng so sánh tự dựng. Không chép đoạn văn. Chỉ trích nguyên văn định nghĩa ngắn (dưới 15 chữ) khi cần, có ghi nguồn. Tổng độ dài ngắn hơn rõ rệt so với giáo trình (khoảng 1.200–1.800 chữ mỗi bài, so với khoảng 2.500 chữ mỗi mục trong sách). Kiến thức, số liệu và cách phân loại vẫn theo giáo trình và slide, vì đề thi chấm theo đó.
- **Phạm vi theo slide.** Cách đánh số mục theo slide (cũng là cách ngân hàng câu hỏi ghi ở trường `src`), nội dung lấy từ giáo trình. Chương 5 và 6 của game là chương 6 và 7 của giáo trình. Chương 4 lệch số mục: slide và câu hỏi ghi "4.3 Lý thuyết…", sách ghi 4.4; slide ghi "4.2 Mô hình tạo tiền", sách ghi 4.3.
- **Kiến trúc dự án** (xem `CLAUDE.md`): logic thuần ở `src/systems/` có Vitest, giao diện DOM ở `src/ui/`, chỉ `SaveManager` chạm localStorage, đổi bản lưu thì sửa `sanitizeV2` và `migrateV1` kèm kiểm thử, chữ giao diện tiếng Việt có dấu, xem ở cả máy tính và 375×812.
- `rewardLog` chỉ giữ 200 lần nhận gần nhất (`LOG_LIMIT` trong `RewardService`). Vì vậy việc "đã nhận thưởng bài" phải ghi trong tiến độ học, không dựa vào `rewardLog`.
- Trước khi sửa: tạo nhánh `hoc-theo-bai` từ `main` (đang sạch, commit `85026fe`), commit theo từng bước, message tiếng Việt không dấu. Chỉ push khi người dùng đồng ý.

## 4. Các cách đã cân nhắc

**Soạn nội dung**
- **A. Viết lại từng bài từ chữ giáo trình đã tách theo mục, cùng slide (đã chọn).** Có bài dễ hiểu, giữ được bảng, có ý cần nhớ, hợp ràng buộc bản quyền. Tốn công soạn.
- B. Script chép nguyên văn giáo trình theo mục. Nhanh, nhưng văn dài, bảng vỡ, chữ dính và vướng bản quyền. Đã loại.
- C. Nhúng PDF vào game. Khó đọc trên điện thoại, không nối được với câu kiểm tra. Đã loại.

**Hiển thị:** thêm thẻ "Bài học" vào bảng Học tập đang có (phím H). Đây là cách hợp lý duy nhất, vì một màn riêng sẽ tách đôi chỗ học.

**Mức gắn với phần chơi:** người dùng chọn học tự nguyện, thưởng lớn, thay vì bắt buộc học mới mở được phần chơi.

## 5. Những gì người dùng đã quyết

- Học hiểu từ đầu, nguồn là giáo trình HUB cùng 6 file slide họ gửi.
- Bài đầy đủ, đọc trọn trong game.
- Cách A, và làm xong trọn chương 1 trước để người dùng đọc thử rồi mới làm chương 2–6.
- Học tự nguyện, thưởng lớn.

## 6. Thiết kế

### 6.1 Nguồn nội dung

- **Không** chép PDF giáo trình và slide vào repo, vì repo nằm trên GitHub. Chúng ở lại máy người dùng (`Downloads/`). *(Quyết định của người soạn.)*
- `tools/extract_textbook.py <đường dẫn PDF> <thư mục ra>` (PyMuPDF): tách chữ giáo trình theo khoảng trang của từng mục ra thư mục tạm ngoài repo, chỉ dùng khi soạn. Không đưa vào game.
- Khoảng trang lấy theo mục lục giáo trình (số trang in cộng phần trang đầu; phải dò độ lệch).

### 6.2 Danh sách bài

`src/config/learning/curriculum.json` khai báo chương, bài và các câu kiểm tra:

```json
{
  "chapters": [
    { "id": 1, "title": "Sự phát triển của tiền", "lessons": [
      { "id": "1.1", "title": "Khái niệm tiền", "file": "ch1/1.1.md", "minutes": 8,
        "srcs": ["1.1 Khái niệm tiền"], "extraChecks": [] }
    ] }
  ]
}
```

- `srcs`: các giá trị `src` của ngân hàng câu hỏi thuộc bài này. Mỗi câu trong `ttnh.json` thuộc đúng một bài, kiểm thử bắt buộc điều này.
- Chia bài theo mục slide. Mục dài thì tách làm hai (ví dụ 1.3.6 CBDC, 3.4.1 Hoạt động truyền thống), mục quá ngắn thì gộp (ví dụ 2.1.1–2.1.3). Mỗi bài khoảng 8–10 phút đọc.
- Mỗi bài cần ít nhất 3 câu kiểm tra. Thiếu thì người soạn viết thêm câu riêng vào `src/config/learning/extraQuestions.json` (cùng cấu trúc câu của `ttnh.json`, mã dạng `x1q01`, có lời giải thích) và ghi mã vào `extraChecks`.
- Danh sách bài dự kiến cho chương 1: 1.1 Khái niệm tiền · 1.2 Chức năng của tiền · 1.3.1 Hóa tệ · 1.3.2 Tiền pháp định · 1.3.3 Thanh toán bằng séc · 1.3.4–1.3.5 Thanh toán điện tử và tiền điện tử · 1.3.6 CBDC (2 bài) · 1.4 Phép đo tiền tệ. Người soạn chốt lại khi đọc giáo trình.

### 6.3 Định dạng bài

Mỗi bài là một file `src/content/learning/ch<N>/<mã>.md`, dùng một tập Markdown nhỏ:

- `##`, `###` làm tiêu đề; đoạn văn; `**đậm**`, `*nghiêng*`; danh sách `-` và `1.`; bảng `| a | b |`.
- Hộp đặc biệt: `> [!vidu] Tiêu đề` (ví dụ, hộp minh họa), `> [!luuy]` (dễ nhầm, hay ra thi), `> [!nho]` (ý cần nhớ, bắt buộc ở cuối bài, 3–5 ý).
- Dòng cuối ghi nguồn: "Theo giáo trình …, tr. x–y; slide chương N."

`src/ui/markdown.ts` dựng DOM từ tập này bằng `h()`, không dùng `innerHTML`, để chữ trong bài không thể chèn mã. Bài được tải lười bằng `import.meta.glob('…/*.md', { query: '?raw', import: 'default' })`, nên bài chỉ được tải khi mở.

### 6.4 Logic (src/systems/learning/)

- `Curriculum.ts` (thuần, có kiểm thử): đọc `curriculum.json`; trả trạng thái từng bài (`locked`, `open`, `done`) theo tiến độ; ánh xạ `sourceId` của câu sang bài; chọn câu kiểm tra cho một bài.
- **Mở khoá:** bài 1.1 mở sẵn. Học xong một bài thì mở bài kế tiếp trong chương. Học xong mọi bài của chương thì mở bài đầu chương sau và bài kiểm tra cuối chương đó. Bài kiểm tra cuối chương không bắt buộc để mở chương sau. Bài đang khoá không mở được.
- **Kiểm tra cuối bài:** tối đa 5 câu, ưu tiên câu chưa gặp. Đúng từ 70% trở lên (làm tròn lên: 2/3, 3/4, 4/5) là qua. Qua thì bài thành `done`, lưu điểm và nhận thưởng nếu chưa nhận. Không qua thì được đọc lại và làm lại, không bị trừ gì. Câu kiểm tra không cho thưởng từng câu.
- **Kiểm tra cuối chương:** 15 câu do người soạn viết mới cho chương (`src/config/learning/chapterTests.json`, mã dạng `t1q01`, có lời giải thích). Không chép 15 câu trắc nghiệm cuối chương của giáo trình. Đúng từ 10/15 là qua, nhận thưởng một lần. Lưu điểm cao nhất.
- **Phần thưởng** (hằng số trong `LearningService`, chỉnh được): học xong bài được 40 lần `BASE_REWARD` (4.000 vàng, 2.000 gỗ, 1.200 đá, 80 tri thức), 400 XP và 600 XP tướng. Qua kiểm tra cuối chương được 80 lần. Cả hai đều cộng thưởng Học viện và Kho vàng như câu thường. Đi qua `RewardService.grant` với mã `lesson:<id>` và `chapter:<id>`. Việc đã nhận được chặn bằng `learning.lessons[id]` và `learning.tests[id].passedAt`, không dựa vào `rewardLog`. (Mốc so sánh: một câu đúng cho 100 vàng, nên 10 phút trả lời liên tục được khoảng 3.000 vàng. Học một bài phải lợi hơn thế.)
- **Mức thuộc từng câu:** mỗi `sourceId` có hộp 0–4. Lần đầu gặp ở hộp 0. Đúng thì lên một hộp (tối đa 4), sai thì về 0. Áp dụng cho cả câu ôn tập, câu kiểm tra bài và câu kiểm tra chương.
- **Ôn tập** (`QuestionBankProvider` mở rộng): thêm lựa chọn "Bài đã học" và để làm mặc định khi đã học ít nhất một bài. Vẫn giữ "Tất cả" và các chương như cũ, để người chưa học vẫn ôn và nhận thưởng như bây giờ. Rút câu theo trọng số `5 − hộp`, nên câu hay sai ra nhiều hơn. Vẫn hỏi lại câu sai sau 6 câu, vẫn xáo đáp án. Thưởng từng câu giữ nguyên. Câu bổ sung (`extraQuestions.json`) của bài đã học cũng vào Ôn tập. Câu kiểm tra cuối chương thì không, để bài kiểm tra chương luôn là câu chưa gặp khi ôn. *(Quyết định của người soạn.)*
- **Thưởng bài và chương** chỉ nhân thưởng Học viện và Kho vàng, không nhân chuỗi đúng hay độ khó. *(Quyết định của người soạn.)*
- **Chế độ nhà phát triển:** thêm nút "Mở khoá mọi bài" vào `DevPanel` để thử giao diện. *(Quyết định của người soạn.)*

### 6.5 Bản lưu

Thêm vào `LearningStats` (`src/core/types.ts`):

```ts
lessons: Record<string, { at: number; score: number }>;   // bài đã học xong
tests: Record<string, { best: number; passedAt?: number }>; // kiểm tra cuối chương, khoá là số chương
qbox: Record<string, number>;                               // sourceId → hộp 0..4
```

- `sanitizeV2`: thiếu thì `{}`. Bỏ khoá không có trong `curriculum.json` hoặc ngân hàng câu hỏi. Kẹp `score`, `best`, hộp vào khoảng hợp lệ.
- `migrateV1`: rỗng.
- Kiểm thử: bản lưu cũ không có các trường này mở bình thường; dữ liệu hỏng bị làm sạch; học xong rồi lưu và tải lại vẫn giữ trạng thái `done`; nhận thưởng bài không trùng.

### 6.6 Giao diện (src/ui/panels/LearningPanel.ts và tệp mới)

- Bảng Học tập có hai thẻ: **Bài học** (mặc định) và **Ôn tập** (bảng câu hỏi hiện nay, giữ phím 1–4 và Enter).
- **Bài học:** đầu thẻ có nút "Tiếp tục: <bài đang mở>". Danh sách chương thu gọn được, mỗi chương ghi tiến độ "3/9". Mỗi bài có biểu tượng ✓ / ▶ / 🔒, số phút đọc và mức thưởng nếu chưa nhận. Cuối mỗi chương là dòng "Kiểm tra cuối chương".
- **Trang đọc:** thay nội dung bảng. Có nút "← Danh sách bài" và thanh tiến độ cuộn. Chữ cỡ 17px, giãn dòng 1,65, rộng tối đa 68 ký tự. Bảng rộng thì cuộn ngang. Hộp ví dụ, lưu ý và ý cần nhớ có màu riêng theo giao diện game. Cuối bài có nút "Làm bài kiểm tra". Trên 375×812, bảng chiếm toàn màn hình.
- **Kiểm tra:** dùng lại thẻ câu hỏi và nút đáp án của Ôn tập. Làm hết câu rồi mới hiện kết quả: điểm, từng câu đúng sai kèm lời giải thích, phần thưởng (nếu qua), và các nút "Bài tiếp theo", "Đọc lại", "Làm lại".
- Sự kiện mới (nếu cần) khai báo trong `src/core/EventBus.ts`.

### 6.7 Kiểm thử và kiểm tra

- Vitest: `Curriculum` (mở khoá, ánh xạ đủ 251 câu, mỗi bài ít nhất 3 câu, file bài tồn tại), chấm điểm và ngưỡng qua, thưởng một lần, hộp thuộc, rút câu theo trọng số (dùng `rng` cố định), bản lưu.
- Kiểm thử bài viết: mỗi file `.md` có khối `[!nho]` và dòng nguồn, không có thẻ HTML.
- `npm run typecheck`, `npm test`, rồi mở `http://localhost:5173/?dev` ở 1280×800 và 375×812: đọc một bài, làm kiểm tra qua và trượt, tải lại trang thấy tiến độ còn.
- README: cập nhật mục "Câu hỏi học tập", thêm cách viết và thêm bài.

### 6.8 Thứ tự làm

1. Tạo nhánh. Chép PDF và viết script tách chữ.
2. Hệ thống: `curriculum.json` (đủ 6 chương với danh sách bài và `srcs`, nhưng mới có file bài cho chương 1), `Curriculum`, bản lưu, thưởng, ôn tập có trọng số, kèm kiểm thử.
3. Giao diện: thẻ, trang đọc, kiểm tra, trình dựng Markdown.
4. Nội dung chương 1: các bài, câu bổ sung nếu thiếu, 15 câu kiểm tra cuối chương. **Dừng để người dùng đọc thử và góp ý.**
5. Sau khi duyệt: chương 2–6, mỗi chương xong thì chạy kiểm thử.

Bài chưa có file (chương 2–6 trong lúc chờ) hiện "Đang soạn" và không mở được. Chương sau vẫn mở theo luật bình thường.

## 7. Phần để người làm tự quyết

- Chia bài chính xác của từng chương (theo nguyên tắc ở 6.2).
- Màu, khoảng cách và biểu tượng cụ thể, theo `main.css` hiện có.
- Cách chọn câu khi bài có hơn 5 câu kiểm tra (ngoài quy tắc ưu tiên câu chưa gặp).
- Tên hàm và tệp ngoài những tên đã nêu.
