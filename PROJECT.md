# Mythic Empires · Hồ sơ tiếp nối dự án

## Mở phiên làm việc mới

Có thể dùng câu này cho phần hướng dẫn của dự án hoặc gửi ở đầu cuộc trò chuyện.

> Tiếp tục Mythic Empires. Đọc AGENTS.md và PROJECT.md, kiểm tra phiên bản cùng các thay đổi đang có trước khi sửa. Dùng bản mới nhất mình cung cấp, giữ nguyên những quyết định đã chốt nếu mình chưa đổi ý. Làm việc trong workspace, kiểm tra trong game và cập nhật PROJECT.md sau mỗi mốc. Trao đổi bằng tiếng Việt.

Hồ sơ giúp tiếp nối công việc. Mã nguồn là bản để sửa. Nếu phiên mới không truy cập được thư mục cũ, hãy đính kèm gói **source.zip** mới nhất có hai tệp này. Gói **play.zip** dành cho người chơi. Liên kết xem thử có thể hết hạn. Tệp lưu nhân vật và làng thuộc trình duyệt hoặc tài khoản của người chơi, không nằm trong các gói tải.

## Bản hiện tại

- 01 và 02/01/2027 · Đã gộp vào `main` và đăng lên trang thật ngày 02/01/2027 (`5e24df9`). Chủ game thấy trận trên sân làng chưa đã và cho toàn quyền chỉnh. Đã thêm: bầy địch theo số Phó tướng, Khí thế và Xung phong (phím R), bảy nền sân, máy quay tới gần chỗ đánh, khoảnh khắc lớn, viện binh và làng vỡ ở Đánh làng, nhịp đợt nhanh hơn ở Giữ làng và Thú triều, bắt đầu Thú triều từ chặng đã qua. Kael đổi sang Long Huyết với ba chiêu mới, đủ Long Huyết thì người chơi bấm vào Kael để hóa rồng. La Hầu vẽ lại và đổi trọn bộ chiêu, có dạng Toàn Thực hai nắm đấm lửa. Phó tướng mạnh như thống lĩnh. Ba tướng chạy đổi hai chân. Xem README mục "Trận đánh và tướng làm lại, 01 và 02/01/2027".
  - Đã qua `npm run typecheck` và 1.728 kiểm thử. Đã xem trong trình duyệt ở 1280×800, 375×812, 667×375 và 1024×768, có số đo ở mục "Kết quả đợt 01 và 02/01/2027".
  - Bản sao trước khi làm lại La Hầu: `backup_truoc_lam_lai_la_hau_20261228` cạnh thư mục dự án.

- 31/12/2026 · Nhánh `san-trong-sandbox` sau 0.20.0, đã gộp vào `main`. Vượt ải, Tháp và đánh chiếm ô Lãnh thổ chuyển sang sân làng trống, thêm chế độ **Thử trận** tự xếp cả hai phe. Đã qua kiểm tra kiểu, toàn bộ kiểm thử và bản dựng. Hình trận đã xem qua bản dựng Canvas không có trình duyệt. Chủ game đã chạy thử trên máy và báo ổn. Chưa kiểm tra giao diện trên điện thoại. Xem README mục "Đánh trên sân trống và Thử trận".

- 30/12/2026 · Cập nhật trên nhánh `main` sau 0.20.0, **Flashcard và luyện từng mục**. Bốn môn, 134 bài, 623 mục chính và 176 mục nhỏ. Bộ thẻ dùng 1.591 câu đã liên kết với bài và 283 câu điền khuyết mới. Trong bài có thể luyện lại từng mục, xem lời giải và quay lại chỗ đang đọc. Thẻ Flashcard cho chọn chương và bài, ghim thẻ, ôn theo lịch và làm riêng các câu còn sai. Xem `src/config/learning/{recallDeck.ts,sectionCards.json}`, `src/systems/learning/recall.ts`, `LessonService.ts`, `LearningPanel.ts`, `Flashcards.ts`, `PracticeRound.ts` và `flashcards.css`. Lưu `learning.cards` theo mã câu. Bản v2 chưa có thẻ nhận câu sai từ hộp 0. Bản v1 bắt đầu với lịch trống. Tự luyện không phát thưởng hoặc mở bài. Không đổi máy chủ. Chủ game yêu cầu đẩy GitHub và đăng lên Cloudflare Pages.
  - Đã qua `npm run typecheck`, `npm test -- --maxWorkers=2` (1.521 kiểm thử) và `npm run build`. Lần chạy mặc định có một kiểm thử Thú triều vượt 30 giây. Chạy lại hai tiến trình đã qua, không thay giới hạn. Vite cảnh báo gói JS chính khoảng 2,95 MB trước khi nén.
  - Kiểm tra Chrome ở `/?dev` trong hồ sơ tạm với khung 1280×800, 1024×768, 375×812 và 667×375. Đã thử lật và ghim thẻ, lọc bài và chương, đánh giá, chấm đúng và sai, làm lại, về đúng mục nhỏ, nhắc ôn, lưu rồi tải lại. Đã thử Ôn tập, xem lại bài, tóm tắt chương, bỏ thi, mô hình Triết học 2.7 và Hướng dẫn ở 1280×800 và 375×812. Kiểm tra nhanh hai cỡ không tràn ngang, cả sáu màn chuẩn bị trận hoạt động. Kiểm thử đối chiếu tiêu đề và đáp án toàn bộ bộ thẻ với dữ liệu, không đánh giá độc lập độ chính xác học thuật của từng câu. Chưa thử trên điện thoại thật hoặc với tài khoản thật.

- 30/12/2026 · Vĩ mô chương 5, nhánh `mo-phong-adas-chuong-5`. Bấm **Thử đồ thị** trong bài 5.1 hoặc 5.4 để chọn ví dụ hoặc kéo AD và SRAS độc lập, chỉ số gốc 100, LRAS cố định. Bài 5.1 chỉ xét ngắn hạn với hai ví dụ. Bài 5.4 có bốn cú sốc (người dân bi quan, tăng chi tiêu chính phủ, giá dầu tăng, giá dầu giảm) và hai nút **Sau cú sốc**: để tự điều chỉnh hoặc dùng chính sách, số khớp bảng tóm tắt cuối bài. Bài 5.3 thêm hình ba lý thuyết vì sao SRAS dốc lên. Bài 5.2 giữ nguyên. Không đổi tiến độ hoặc thưởng. Xem `figures/vimo.ts`, `adAsFigure.ts`, `systems/learning/adAs.ts`, `curves.ts` và `tests/adAs.test.ts`. Đã qua kiểm tra kiểu, 1.514 kiểm thử, build production, bấm thử mọi nút bằng DOM giả lập và xem đồ thị ở chín trạng thái. Bản đầu (hai ví dụ) từng được xem trên Chrome 1280×800 và 375×812; phần thêm sau chưa xem trên trình duyệt thật hay điện thoại.

- 30/12/2026 · Cập nhật nội dung sau 0.20.0, nhánh `lms-vi-mo-chuong-4-5`. Học tập → Vĩ mô → Đề LMS có thêm chương 4 (99 câu từ trang xem lại LMS HUB) và chương 5 (76 câu từ phiên làm bài đạt điểm tối đa). Đã giữ nguyên 391 câu cũ. Hai tệp `data-src/vimo/lms_c4.json` và `lms_c5.json` lưu đề trước khi biên tập. Lời giải, các chỗ hiệu chỉnh và cách chạy `tools/import_macro.mjs --lms-only` xem README. Chủ game yêu cầu gộp vào `main` và đăng lên Cloudflare Pages.

- 28/12/2026 · Chủ game chỉ giữ phần Học tập của đợt này. Đã gỡ bản thử boss cộng đồng khỏi dự án, không cần thay đổi máy chủ hoặc cơ sở dữ liệu. Xem [bản bàn giao kiểm tra Học tập](docs/BAN_GIAO_HOC_TAP_CHO_CLAUDE.md) để đối chiếu mã, dữ liệu và kết quả kiểm tra. Phát hành trong bản 0.19.0.

- Mốc thử cục bộ sau 0.18.0 (28/12/2026), Học tập. Bốn môn có mục lục, truy cập nhanh hình, bốn mô phỏng kéo số. Năm tình huống có hai nhánh ở Triết học. Thêm 30 bài tính Tiền tệ và 6 bài tính Hiến pháp có ba bước giải, dùng tiến độ và thưởng cũ. Xem `Experiments.ts`, `scenarios.ts`, `study.css`, `ttnhCalc.json`, `lhpCalc.json` và `tests/study.test.ts`. Giữ mức thuộc cả câu riêng của Tính toán khi tải lại. Đã kiểm tra kiểu, kiểm thử phép tính, liên kết, làm lại và thưởng. Chrome 1280×800 và 375×812 đã thử đủ nhánh, thanh kéo, xoay mô hình, ôn đúng/sai, xem lại bài, kiểm tra cuối bài, mở tóm tắt, bỏ thi và tải lại. Phát hành trong bản 0.19.0.

- Phiên bản **0.20.0** (29/12/2026, nhánh `boss-la-hau-2`, đã gộp vào `main`): chế độ Săn boss La Hầu, Thần Nhật Thực (`src/battle/assault/hunt*.ts`, `src/config/hunt.ts`, `src/scenes/assault/hunt/`, `src/systems/huntReward.ts`, kiểm thử `tests/hunt.test.ts`). Trận 6 phút, 1% chiêu mộ mỗi trận thắng. La Hầu làm tướng phe mình đấu tay đôi ngang Kael và Dương Tiễn (hệ số đòn trong `src/config/nhatthuc.ts`), quái và quân địch không tăng theo vì chủ game chọn vậy. Chủ game yêu cầu gộp vào `main` và đẩy GitHub cùng ngày.
- Sau bản 0.20.0 (29/12/2026, nhánh `go-thu-thanh-cong-thanh`): gỡ Thủ thành và Công thành theo yêu cầu của chủ game. Kỷ lục cũ còn trong bản lưu. Chưa xem trên trình duyệt. Xem README mục "DefenseSim sau khi gỡ Thủ thành và Công thành".
- Phiên bản 0.19.0 (28/12/2026): phần Học tập ở mốc trên, gỡ mã và ảnh của chế độ Tử thủ cũ (nhánh `go-tu-thu-cu`). Chủ game yêu cầu đẩy GitHub và đăng lên Cloudflare cùng ngày.
- Phiên bản 0.18.0 (28/12/2026, nhánh `tuong-than-thoai`, đã gộp vào `main`): Dương Tiễn, tướng Thần thoại ngang sức Kael ở cấp 100, chỉ ra từ Rương Vàng. Ở cấp 100 tướng hóa Pháp Tướng, đổi sang bộ chiêu và nội tại riêng. Năm tướng của bản 0.17.0 phải quay mới có.
- Phiên bản 0.17.0 (26/12/2026, nhánh `tuong-moi`): năm tướng mới, mỗi nền văn minh một tướng, độ hiếm cố định theo sức mạnh. Chuyển động trong trận đều hơn, vào trận bớt giật, game tự giảm độ nét khi máy yếu.
- Phiên bản 0.16.0 (25/12/2026): hình và mô hình 3D trong bài học, tướng dùng chỉ số thật ở mọi trận, công trình nhiều máu hơn.
- Phiên bản 0.15.0 (25/12/2026): tóm tắt chương trong Học tập, hoàn thành nhanh hàng loạt bằng tri thức, Mahoraga mưa nắm đấm (nhánh `tom-tat-chuong`).
- Phiên bản 0.14.0 (25/12/2026): nâng cấp hàng loạt công trình, Phó tướng và tướng gác dùng hiệu ứng ở `heroes/<tướng>/vfx.ts` (nhánh `nang-cap-hang-loat`, xem `SubHeroRenderer.ts`).
- Phiên bản 0.13.0 (25/12/2026): làm lại hiệu ứng chiêu của bảy tướng và sáu thức thần (nhánh `chieu-dac-sac`), làng rộng 60×60 ô (nhánh `lang-rong`, bản lưu cũ dời bằng `src/systems/widerVillage.ts`).
- Phiên bản 0.12.0 (24/12/2026): Thú triều thay Tử thủ, quái và boss tràn từng đợt vào làng của người chơi. Cùng ngày có bản 0.11.0 (chế độ Sửa làng) và 0.11.1 (vá lỗi khung Sửa làng chặn mọi cú chạm xuống sân). Bản 0.10.0 cùng ngày gồm lối đánh làng (nhánh `danh-lang`) và sáu boss Đấu trường làm lại (nhánh `boss-moi`). Kho gốc của chủ game là [Quananh12901/mythic-empires-game](https://github.com/Quananh12901/mythic-empires-game). Ngày 24/12/2026 chủ game yêu cầu gộp vào `main`, đẩy GitHub và đăng lên Cloudflare.
- Danh sách thay đổi viết cho người đọc nằm ở mục "Có gì mới trong bản 0.20.0" của README.md. Bản 0.9.0 phát hành ngày 23/12/2026.
- Mã dùng TypeScript, Phaser 3, Vite. Node.js từ 22.19. Từ thư mục có `package.json`, chạy `npm ci` khi cần cài thư viện, sau đó `npm run dev`. Mở [Thử chiêu](http://localhost:5173/?dev&heroes).
- Hồ sơ này ghi các thay đổi tiếp sau nhật ký cũ. Khi phiên bản hoặc nhánh đã đổi, xem `git status -sb`, `git log -5 --oneline`, `package.json` và nội dung tệp thực tế trước khi tiếp tục.

## Quyết định của chủ game

1. Ưu tiên tranh fantasy giàu chi tiết, ánh sáng có chiều sâu, sắc độ hòa với sân và nhà. Cần giữ dáng nhận diện, vũ khí, trang phục của cùng bậc xuyên suốt động tác. Hạn chế bề mặt nhựa, kéo giãn cơ thể và che vòng báo đòn.
2. **Mahoraga** (còn gọi là Mahuraga) phải bám bộ hình của chính game, thân đá trắng xám, đầu có cánh, miệng cười, bánh xe vàng tám hạt, tay quấn băng, quần đen. Chủ game đã bỏ phương án hiệp sĩ. Không thêm mũ, giáp vai, áo choàng hay giày giáp. Giữ nguyên đấm luân phiên và chuỗi quyền tăng tốc.
3. **Kael** (Keo) đánh boxing trái, phải rồi liên quyền. Giữ nhịp ra đòn và thu tay. Dùng sân thử để xem tướng, giữ nguyên quyền sở hữu tướng của tài khoản.
4. **Megumi** cần rõ tư thế kết ấn, sáu thức thần dễ phân biệt và không che chủ tướng. **Diệp Phàm** dùng phong cách tu tiên, quyền cước và Thánh Thể ánh kim. Ngộ Không phải giữ tỉ lệ khi dùng chiêu.
5. Giữ tiến trình cũ, các mốc mở kỹ năng, sát thương và hồi chiêu khi sửa hình ảnh. Ưu tiên điện thoại và chế độ Giảm hiệu ứng. Chưa đưa bản thử lên GitHub hay thay game đang phát hành.
6. Bản 0.9.0 (22/12/2026): chủ game muốn người mới vào chơi là thấy ngay game đã khác, và giao Claude rà cả game rồi xử lý hết. Gemini bản web vẽ tranh. Claude viết mã, cắt và ghép tranh, kiểm tra trong game.
7. Boss (23/12/2026): chủ game thấy boss chỉ khác quái thường ở lượng máu, muốn mỗi boss có nội tại và chiêu riêng, mạnh hơn hẳn, và giao toàn quyền chỉnh.
8. Từ 24/12/2026, các chế độ đánh làng là lối chơi chính: Đánh làng, Giữ làng, Đấu người chơi. Mỗi làng có tướng lĩnh và đội quân riêng, người chơi tự xếp quân giữ làng mình, và Đấu người chơi đánh thẳng vào làng của đối thủ. Ngày 29/12/2026 chủ game yêu cầu gỡ Thủ thành và Công thành ba ngả, nên mục Lối chơi cũ không còn.
9. Ngày 24/12/2026: chủ game muốn thay Tử thủ bằng kiểu thú triều, quái lẫn boss xông vào tấn công làng.
10. Ngày 26/12/2026: chủ game muốn thêm cho mỗi nền văn minh một tướng, giao toàn quyền thiết kế. Tướng mới chỉ cần một bộ hình, độ hiếm theo sức mạnh. Sau đó chủ game muốn game chạy mượt hơn.
11. Ngày 27/12/2026: chủ game muốn một tướng thật ngầu, mạnh ngang Kael cấp 100, tỷ lệ 0,001%, quay bằng vàng, "PT 5.000" (hiểu là bảo hiểm 5.000 lượt). Năm tướng của năm nền văn minh phải quay mới có, không tặng khi chọn phe. Chủ game chê bản đầu mượn tranh Lữ Bố và muốn tướng này nhìn độc quyền, khác hẳn mọi tướng còn lại.
12. Ngày 28/12/2026: chủ game muốn Dương Tiễn lúc biến hình có bộ chiêu mới và bộ nội tại mới, giống Kael khi Long Hóa. Bộ chiêu do Claude chọn, gọi là Pháp Tướng.
13. Ngày 28/12/2026 và 01/01/2027: **La Hầu** chỉ có hai tay. Khi bay vẫn thấy đủ hai chân. Hình người cầm lưỡi hái. Biến hình thì bỏ lưỡi hái, đánh bằng hai nắm đấm lửa luân phiên hai tay và đổi cả bộ chiêu. Tỷ lệ nhận 1% mỗi trận thắng Săn boss.
14. Ngày 01/01/2027: tướng mới hoặc tướng làm lại phải có nội tại và chiêu độc quyền, không lặp chiêu cũ bằng hình khác, không mạnh nhờ bơm chỉ số. Tướng chạy phải đổi hai chân, hoặc bay.
15. Ngày 01 và 02/01/2027: **Kael** đánh để tích Long Huyết, đủ rồi thì người chơi bấm vào Kael để hóa rồng hoặc để dành. Chiêu 2 khi là rồng hồi 8 giây. Nút thứ ba ở hình người là Bão Quyền, khi là rồng là Pháp Tướng Quyền, tung xong thì về hình người. Chiêu 2 khi là rồng phải đấm một cú rồi đổi chỗ đấm tiếp, không đứng yên. Giữ nguyên sức mạnh của Kael.
16. Ngày 01/01/2027: một tướng làm Phó tướng mạnh như lúc làm thống lĩnh.
17. Ngày 01/01/2027: trận trên sân làng phải đánh đã hơn. Claude được tùy ý quyết định cách làm, cả phần nền sân.
18. Ngày 02/01/2027: chiêu 1 của Kael lúc là rồng bấm là ra, không cần áp sát. Dạng rồng giữ tới khi người chơi bấm chiêu cuối, không có giới hạn giờ. Không nâng sức Dương Tiễn và La Hầu cho ngang Kael.

## Các mốc đã làm

| Bản | Nội dung |
| --- | --- |
| Nhánh `lms-vi-mo-chuong-4-5`, 30/12/2026 | Bổ sung 175 câu LMS Vĩ mô, có giải thích và liên kết bài học. Cập nhật dữ liệu lộ trình, `tools/link_overrides.json` và kiểm thử trong `drill.test.ts`, `learningBank.test.ts`, `subjects.test.ts`. |
| 0.3–0.4 | Cảnh làng, học tập, mở đầu, cảnh báo đòn, đỡ và phản công |
| 0.5–0.6 | Chân dung, nhịp đánh, dấu hiệu tuyệt kỹ, sửa tỉ lệ Ngộ Không, sân thử tướng |
| 0.7 | Thiên Long, Liên Nguyệt, Phượng Hoàng, cảnh Bảo vệ thành và hiệu ứng môi trường |
| 0.8 | 35 chân dung theo bậc, làm lại bộ tranh Diệp Phàm và bốn bậc đầu Megumi, cập nhật sáu thức thần, chín loại quái và biểu tượng chiêu. Thêm Ảnh Điện, Hỏa Ngục, chọn bậc và đối thủ khi thử |
| 0.8, sau khi gộp `main` | Sân ba ngả, công sự và ba điểm tranh chấp. Chương Băng Nguyên và Lăng Mộ. Đồng bộ bản lưu. Ngộ Không và Vân Long vẽ lại đủ bậc |
| 0.9 | Hành trình 44 mục tiêu, phim mở đầu, lên cấp, Kỷ Nguyên. Làng có dân, thú nuôi, tường tự nối. Bản đồ Vượt ải có sao và rương. Chế độ Trí Chiến. Làm lại Đại sảnh tướng, Giếng Ước, Học tập, Quân đoàn, thẻ trước và sau trận. Lính và trang bị vẽ mới. Mọi màn dùng được khi điện thoại nằm ngang. Tải nhẹ và vẽ nhanh hơn |
| Nhánh `boss-moi`, 24/12/2026, đã gộp vào `danh-lang` | Sáu boss Đấu trường có nội tại, ba giai đoạn, bộ chiêu riêng, thanh Thế và vùng báo đòn. Chúa Tể Hắc Ám giữ ải 10, Vô Minh giữ đỉnh Tháp và ra câu đố |
| Nhánh `danh-lang`, 24/12/2026 | Sân làng 44×44 ô. 25 làng địch, ba đợt địch ở Giữ làng, xếp quân canh, Đánh thử. Tám công trình phòng thủ và quân sự, sáu loại quân công thành. Đấu người chơi và trận giữ ô chuyển sang sân làng. Thủ thành và Công thành vào mục Lối chơi cũ. Hành trình thành 50 mục tiêu |
| Nhánh `sua-lang`, 24/12/2026, bản 0.11.0 | Chế độ Sửa làng: xếp trên bản nháp, khay công trình, dời và xoay cả dải tường, tầm bắn, Đánh thử bản nháp, ba mẫu bố cục (trường `layouts` trong bản lưu). |
| Nhánh `thu-trieu`, 24/12/2026, bản 0.12.0 | Thú triều thay Tử thủ: 13 loài quái và sáu boss tràn từng đợt vào làng của người chơi, vùng báo chiêu trên sân làng, Ân Điển, thưởng từng đợt, kỷ lục mới (`army.assault.tide`). |
| Nhánh `tuong-moi`, 26/12/2026, bản 0.17.0 | Năm tướng một bộ hình: Ngưu Ma Vương, Nhai Tí, Gia Cát Lượng, Hằng Nga, Thanh Sương. Độ hiếm cố định, số mảnh để mở theo độ hiếm. Vẽ giữa hai bước mô phỏng, giải nén tranh ngoài luồng chính, bảng trận chỉ ghi khi số đổi, tìm đường nhanh gấp tám, tự giảm độ nét. |
| Nhánh `tuong-than-thoai`, 27/12/2026, bản 0.18.0 | Dương Tiễn với bảy chiêu, bộ tranh riêng và Hao Thiên Khuyển chạy theo. Dạng Pháp Tướng có bảy chiêu và bộ tranh khác. Bấm trước chiêu kế (`queues`). Bậc Thần thoại ở Rương Vàng, bảo hiểm 5.000 lượt, màn mở rương có con mắt mở ra. `mustWish`: năm tướng một bộ hình không còn được tặng khi chọn phe. |
| 01 và 02/01/2027 | Trận trên sân làng: bầy địch, Khí thế và Xung phong, bảy nền sân, máy quay, khoảnh khắc lớn, viện binh, làng vỡ, nhịp đợt, Thú triều bắt đầu từ chặng sau. Kael: Long Huyết, Bão Quyền, Long Thần Truy Kích, Pháp Tướng Quyền. La Hầu: 24 tấm tranh, bộ chiêu mới, dạng Toàn Thực. Phó tướng đủ sức. Hàng chạy của ba tướng. |

## Bản đồ mã nguồn

| Phần cần sửa | Nơi xem trước |
| --- | --- |
| Bậc, chân dung, ảnh tướng | `src/config/heroes.ts`, `src/config/heroArt.ts`, `public/assets/hero-art/` |
| Tư thế và chiêu | `src/battle/HeroSheetRig.ts`, `KaelRig.ts`, `HeroSignature.ts`, `FightFx.ts` |
| Thức thần và Mahoraga | `src/battle/ShikigamiRenderer.ts`, `spiritPose.ts`, `guardianLight.ts`, `mahoragaFlurry.ts`, `src/config/megumiFrames.json` |
| Năm tướng một bộ hình | `src/config/heroArt.ts` (`ONE_LOOK_IDS`), `src/config/{nguumavuong,nhaiti,giacatluong,hangnga,thanhsuong}.ts`, `src/battle/heroes/<mã tướng>/`, `src/battle/heroes/oneLookFx.ts`, `src/battle/vfx/cast.ts`, `tests/newHeroes.test.ts` |
| Dương Tiễn | `src/config/duongtien.ts`, `src/battle/heroes/duongtien/`, `src/config/allyKit.ts` (Phó tướng ở dạng Pháp Tướng), `src/ui/battle/oneLookBar.ts` (nút và chân dung đổi theo dạng), `tests/duongtien.test.ts`. Tranh: `tools/cut_duongtien.py`, `src/config/duongtienFrames.json`, `docs/TRANH_DUONG_TIEN.md` |
| Kael | `src/config/kael.ts`, `SKILL_TUNING` trong `src/config/heroes.ts`, `src/battle/heroes/kael/`, `src/heroes/{bloodMoves,dragonMoves}.ts`, `src/ui/battle/bloodBar.ts`, `tests/kaelBlood.test.ts`, `tests/kaelDragon.test.ts` |
| La Hầu (tướng) | `src/config/nhatthuc.ts`, `src/config/giant.ts`, `src/battle/heroes/nhatthuc/`, `tests/nhatthuc.test.ts`. Tranh: `tools/cut_nhatthuc.py`, `src/config/nhatthucFrames.json`, `docs/TRANH_LA_HAU_VA_KAEL.md` |
| Phó tướng và tướng địch tự đánh | `src/config/{allyKit,soloTraits}.ts`, `src/battle/arena/allies.ts`, `src/battle/defense/solo.ts`, `tests/soloHeroes.test.ts` |
| Giếng Ước, ai được tặng tướng nào | `src/config/gacha.ts`, `src/systems/GachaManager.ts`, `mustWish` trong `src/config/heroes.ts`, `heroesFor` và `sanitizeHeroes` trong `src/systems/SaveManager.ts`, `src/ui/wish/`, `tests/gacha.test.ts` |
| Quái và đòn đánh | `src/config/forest.ts`, `src/battle/SheetRig.ts` |
| Boss Đấu trường | `src/config/bosses.ts`, `src/battle/arena/bosses/`, `src/scenes/arena/boss*.ts`, `src/ui/arena/BossBar.ts`, `tests/bosses.test.ts` |
| Sân và Thử chiêu | `src/config/courts.ts`, `src/scenes/arena/stage.ts`, `src/battle/BattleSky.ts`, `src/ui/dev/HeroTrial.ts` |
| Phim mở đầu, Hành trình, Kỷ Nguyên, lên cấp | `src/config/introFilm.ts`, `journey.ts`, `ages.ts`, `playerLevels.ts`, `src/systems/journey.ts`, `src/ui/story/` |
| Bản đồ Vượt ải, sao, rương, trang chế độ | `src/config/campaignMap.ts`, `campaignStars.ts`, `src/ui/campaign/` |
| Trí Chiến | `src/config/wits.ts`, `src/battle/wits/`, `src/scenes/arena/wits.ts`, `src/ui/arena/WitsPanel.ts` |
| Thú triều | `src/config/tide.ts`, `src/battle/assault/{tide,beasts,tideBoss,zones}.ts`, `src/scenes/assault/{beastView,bossZones,tideEvents}.ts`, `src/ui/assault/TideHud.ts`, `src/ui/campaign/tidePage.ts`, `tests/tide.test.ts`, `tests/tideBalance.test.ts` |
| Săn boss | `src/config/hunt.ts`, `src/battle/assault/{hunt,huntMoves,huntTypes}.ts`, `src/scenes/assault/hunt/`, `src/systems/{huntPass,huntReward}.ts`, `src/ui/assault/HuntHud.ts`, `src/ui/campaign/huntPage.ts`, `tests/hunt.test.ts` |
| Trận trên sân trống, Thử trận | `src/config/{field,battlefields}.ts`, `src/battle/assault/{field,fieldSides,horde,bodies}.ts`, `src/scenes/assault/{fieldView,sandboxBoard}.ts`, `src/systems/fieldStore.ts`, `tools/cut_battlefields.py`, `tests/field.test.ts` |
| Khí thế, viện binh, khoảnh khắc lớn, máy quay | `src/battle/assault/{charge,relief}.ts`, `src/scenes/assault/{drama,fling,warFlag,hotSpot,ambience}.ts`, `src/ui/assault/{BigTitle,ChargeButton}.ts`, `tests/charge.test.ts`, `tests/relief.test.ts` |
| Đánh làng, Giữ làng, trận giữ ô | `src/config/assault.ts`, `hold.ts`, `towers.ts`, `siegeTroops.ts`, `src/battle/assault/`, `src/scenes/AssaultScene.ts`, `src/scenes/assault/`, `src/ui/assault/`, `src/systems/garrison.ts`, `villageGen.ts` |
| Đấu người chơi | `src/config/pvp.ts`, `src/systems/pvpVillage.ts`, `server/pvp.ts`, `src/account/pvp.ts`, `src/ui/panels/PvpPanel.ts` |
| Mô phỏng và phần vẽ đội tướng trên sân rộng | `src/battle/DefenseSim.ts`, `src/battle/defense/`, `src/scenes/defense/`, `src/ui/defense/` |
| Thẻ chuẩn bị, rèm chờ, thẻ kết quả | `src/ui/battle/` |
| Dân làng, đồ trưng, tường | `src/world/VillageLife.ts`, `VillageDecor.ts`, `WallArt.ts`, `src/config/villagers.ts`, `src/systems/wallShape.ts` |
| Tranh nào tải lúc nào | `src/systems/villageArt.ts`, `src/battle/heroArt.ts`, `src/battle/loadGuard.ts` |
| Bố cục điện thoại đứng và nằm ngang | `src/styles/`, điều kiện màn hình ghi ở `docs/HUONG_DAN_KIEM_TRA.md` |
| Bản lưu | `src/systems/SaveManager.ts`, `src/account/` |
| Tốc độ khung hình | `src/battle/smoothView.ts`, `src/ui/battle/write.ts`, `src/world/offThreadImages.ts`, `src/world/lightArcs.ts`, `src/systems/sharpness.ts`, `src/battle/assault/grid.ts`, mục "Tải tranh và tốc độ vẽ" của README |
| Gói chơi riêng | `tools/portable/` và thư mục `dist/` sau khi chạy `npm run build` |

Bốn tấm Mahoraga gốc ở `public/assets/heroes/megumi/shiki/mahoraga_*.webp`. Mỗi tấm 4×3, ô 300 px, điểm neo (150, 286). Ánh sáng xử lý khi nạp, giữ kênh trong suốt và không sửa tệp gốc. Tọa độ ánh sáng bánh xe theo từng tư thế nằm trong `spiritPose.ts`. Năm thức thần khác dùng tranh 4×2. Với Diệp Phàm, tấm số 6 là dạng biến hình, nhân vật vẫn có năm bậc.

## Kiểm tra lại

- `npm run build` kiểm tra kiểu và đóng gói. Các bài kiểm tra trọng tâm có thể chạy bằng `npm test -- tests/spiritArt.test.ts tests/heroArt.test.ts tests/sheetPixels.test.ts tests/hoangco.test.ts`.
- [Megumi và Mahoraga](http://localhost:5173/?dev&heroes=megumi&tier=5&court=shrine&foe=infernoLord) · chọn **Vào trận**, chọn ô Mahoraga ở cuối hàng sáu thức thần, rồi **E** hoặc **Điều khiển**. Xem chuỗi đấm, sau đó thử **1**, **2**, **3**. Bấm **E** để trở lại Megumi.
- [Diệp Phàm](http://localhost:5173/?dev&heroes=diepham&tier=5&court=inferno&foe=treantBoss) · bấm **3** rồi **2**. [Kael](http://localhost:5173/?dev&heroes=kael&tier=5&court=phoenix&foe=alphaWolf) · xem đánh thường, thử **1** rồi **3** và **2**.
- Xem lại với màn hình điện thoại dọc, ngang và khi bật Giảm hiệu ứng. So sánh thanh máu, vòng báo đòn, độ rõ của nút điều khiển. Kiểm tra bản lưu khách ở cùng địa chỉ và cùng hồ sơ trình duyệt. Sân thử dùng dữ liệu riêng.

- Đánh làng: mở `?dev`, vào Viễn chinh, chọn **Đánh làng**. Thả quân bằng tay ít nhất một trận, rồi bấm **Tự đánh**. Giữ làng: bấm **Xếp quân**, dời vài lính, tải lại trang xem còn nguyên không, rồi giữ một màn. Đấu người chơi: thử ở cổng 8788 (`npm run cf:dev`), không đăng nhập ở cổng 5173 vì máy chủ Vite chuyển `/api` tới trang thật.

### Kết quả đợt 01 và 02/01/2027

- `npm run typecheck` sạch, 1.728 kiểm thử qua. Chia ba phần chạy cùng lúc bằng `npx vitest run --shard=1/3 --maxWorkers=2` (rồi 2/3, 3/3). Bản ghi vàng đã ghi lại vì cố ý đổi lối đánh.
- Thời gian trận, năm tướng đúng cấp: Vượt ải và Tháp 30 đến 60 giây (trước chưa tới 20), ải có boss 47 đến 65 giây. Đánh làng 3, 8, 13, 18, 24: 34, 41, 82, 110, 92 giây, đều ba sao. Giữ làng màn 8, 15, 24: 40, 45, 28 giây (màn 15 trước đó 210 giây).
- Thú triều: đội mạnh đứng chờ 24 đến 32% thời gian, trước là 37 đến 47%.
- Săn boss 820.000 máu: năm tướng cấp 80 khoảng 200 giây, cấp 100 khoảng 100 giây.
- Đấu tay đôi cấp 100, 60 trận mỗi cặp, máy tự ra chiêu: Kael thắng hết. La Hầu thắng hết mười tướng, thắng Diệp Phàm 88%, Dương Tiễn 70%, Kael 2%. Dương Tiễn thắng hết mười một tướng, thua La Hầu 75%, thua Kael 100%.
- Tốc độ vẽ cảnh làng cháy ở 667×375: trung bình 3,9 ms mỗi khung, 95% số khung dưới 7,7 ms.
- Đã xem trên trình duyệt ngày 02/01/2027: La Hầu làm thống lĩnh trên sân trống, phân thân của Ngộ Không phe địch, chiêu 1 của Kael đánh nhiều địch, boss La Hầu nhảy và lao. Mọi bảng và tám loại trận mở được, không lỗi. Chưa thử trên điện thoại thật.
- Boss La Hầu luôn vẽ đặc, tướng đứng sau lưng thì bị che. Chủ game chốt ngày 02/01/2027 vì làm mờ nhìn xấu.

### Kết quả nhập đề LMS Vĩ mô (30/12/2026)

- `npm run typecheck` đạt. Lần đầu `npm test` có một bài Thú triều quá 30 giây. Chạy lại `npm test -- --maxWorkers=3 --testTimeout=120000` đạt 1.496/1.496 bài trong 110 tệp.
- Đối chiếu 175 câu với dữ liệu nguồn và mục bài học, kiểm tra chuỗi 76 đáp án chương 5. Không đổi mã, nội dung hay liên kết bài học của các câu cũ.
- Trên Chrome `/?dev` ở 1280×609 và 375×812, thử hai câu đầu mỗi chương, chấm đúng và sai, xem lời giải, mở bài 4.2 và 5.2 rồi quay lại. Đã thấy tiến độ chương 4 sau khi tải lại. Bảng không tràn ngang, không thấy lỗi console trong lượt thử cuối. Chưa làm trọn cả hai đề bằng tay.

### Kết quả của nhánh `tuong-than-thoai` (28/12/2026)

- 1488 bài kiểm thử qua trong 108 tệp, `npm run typecheck` và `npm run build` sạch. Bản ghi vàng của bảy tướng cũ không đổi.
- Sức mạnh đo bằng mô phỏng ở cấp 100, bảng số ở README mục "Dương Tiễn". Ở cấp 30, 60, 80, 90 và 99, mỗi cấp 60 trận, Dương Tiễn thắng Kael mọi trận, vì phần ngang sức chỉ chỉnh ở cấp 100.
- Đã xem đòn thường và ba chiêu của cả hình người lẫn Pháp Tướng ở Đấu trường và sân làng, với vai tướng chính, Phó tướng và tướng địch, có và không có Giảm hiệu ứng. Bấm chiêu bằng chuột ở 1366×768 và 375×812, xem thêm 667×375.
- Mười hai tướng còn lại: xem chiêu trên sân làng và một trận ở Đấu trường sau khi sửa phần hiệu ứng dùng chung. Không lỗi.
- Lần lượt cho cả 13 tướng làm tướng địch ở Đấu trường, thêm ba trận hai bên cùng một tướng (Kael, Diệp Phàm, Dương Tiễn): không lỗi, lớp hình của tướng địch vẽ đúng.
- Đã quay ra Dương Tiễn bằng bảo hiểm (đặt bộ đếm ở 4.999) và xem trọn màn mở rương, màn gia nhập, Đại sảnh tướng.
- Đoạn **Kiểm tra nhanh** chạy ở 1280×800 và 375×812: không lỗi, không tràn ngang, tám loại trận đều mở được.
- Chưa đo trên điện thoại thật, Safari và Firefox.

### Kết quả của nhánh `tuong-moi` (26/12/2026)

- 1453 bài kiểm thử qua trong 107 tệp, `npm run typecheck` và `npm run build` sạch, bản ghi vàng `simGolden` không đổi.
- Năm tướng mới: đã xem đòn thường và ba chiêu của từng tướng ở Đấu trường và trên sân làng. Sức mạnh đo bằng mô phỏng, bảng số ở README mục "Năm tướng một bộ hình".
- Đoạn **Kiểm tra nhanh** chạy ở 1280×800 và 375×812: không lỗi, không tràn ngang, tám loại trận mở trong 1,4 đến 1,5 giây.
- Tướng chạy ngang sân không khựng khung hình nào ở Đấu trường, sân làng và Công thành. Số đo trước và sau ở README mục "Tải tranh và tốc độ vẽ".
- Nhịp khung hình sau khi sửa, cửa sổ 1280×800: Thú triều 107 quân, Thủ thành, Công thành và Đấu trường đều giữ 60 hình mỗi giây. Phần JavaScript trung bình 2,5 đến 3,8 ms mỗi khung hình.
- Độ nét tự giảm: thử bằng cách bắt card đồ hoạ tô thêm 700 lớp. Làng 25 từ 45,8 ms còn 20,7 ms mỗi khung hình. Máy quay đứng yên lúc độ nét đổi, bấm chuột vẫn trúng công trình.
- Bản đóng gói (`vite preview`) đã đánh xong làng 1 và ải 1 bằng chuột và phím, không có lỗi trên console.
- Sửa thêm: bảng vàng che nút Viên Lộc và Mahoraga trên điện thoại cầm đứng, chữ Khoá bị cắt, bảng dưới đè lên lời giới thiệu boss.
- Đấu người chơi ở cổng 8788 với hai tài khoản thử: bên công có Hằng Nga, bên thủ có Ngưu Ma Vương đứng gác. Bên công thắng ba sao và được cộng 20 điểm hạng. Người chơi mới chọn Nguyệt Tộc có ngay Chú Cuội và Hằng Nga ở cấp 1.
- Chưa đo trên điện thoại thật, Safari và Firefox.

### Kết quả của nhánh `thu-trieu` (24/12/2026)

- 1366 bài kiểm thử qua, `npm run typecheck` và `npm run build` sạch, bản ghi vàng `simGolden` không đổi.
- Số đợt quét sạch khi máy tự chơi và có người lái giả né vùng đỏ: làng cỡ làng 1 được 4 đợt, làng 5 được 8, làng 9 được 14 tới 17, làng 16 được 23, làng 20 được 25 tới 29. Trong một trận ở làng 25, năm boss đầu đều dùng đủ bộ chiêu.
- Đã chơi bằng chuột và phím ở 1280×800 và 375×812: xếp quân, bắt đầu, điều khiển tướng, chọn Ân Điển, dừng trận, xem kết quả. Đã xem giao diện trận ở 990×601, 844×390 và 667×375. Chưa thử bằng ngón tay trên điện thoại thật.
- Phần vẽ boss của Đấu trường tách ra dùng chung với sân làng. Đã mở lại sáu boss Đấu trường và đánh trọn một trận Đánh làng, không có lỗi JavaScript.

### Kết quả của nhánh `sua-lang` (24/12/2026)

- 1323 bài kiểm thử qua, `npm run typecheck` sạch, bản ghi vàng `simGolden` không đổi. Chạy ba phần song song cùng lúc với trình duyệt thì ba bài nặng quá 30 giây, chạy riêng lại thì qua.
- Đã thử trên trình duyệt ở 1280×800, 375×812 và 667×375: dời nhà, dời và xoay dải tường, cất hết, đặt lại, vẽ dải tường, hoàn tác, mẫu, đánh thử rồi quay lại, huỷ, lưu và tải lại trang. Chưa thử bằng ngón tay trên điện thoại thật.

### Kết quả sau khi gộp `boss-moi` vào `danh-lang` (24/12/2026)

- Kiểm tra kiểu cho game và máy chủ không báo lỗi. Có 1314 bài đạt trong 93 tệp kiểm tra.
- Đã mở ải 10, ải 30, tầng 60, làng 1 và màn 1 Giữ làng ở 1280×800, xem lại ải 10 và làng 1 ở 375×812. Không có lỗi JavaScript. Chưa đánh hết trận boss nào sau khi gộp.

### Kết quả của nhánh `danh-lang` (24/12/2026), trước khi gộp

- Kiểm tra kiểu cho game và máy chủ không báo lỗi. Có 1242 bài đạt trong 92 tệp kiểm tra. 56 trận mẫu trong `tests/simGolden.test.ts` vẫn đạt.
- Đã đóng gói và chạy chính bản đóng gói với máy chủ và kho D1 trên máy. Hai tài khoản thử đánh nhau đủ vòng: tìm đối thủ, xem làng, đánh, cướp, nhận nhật ký ở phía người thủ.
- Đoạn **Kiểm tra nhanh** trong `docs/HUONG_DAN_KIEM_TRA.md` chạy ở 1280×800 và 375×812: không lỗi, không tràn ngang, tám loại trận đều mở được.
- Đã xem các trang và trận trên sân làng ở 1280×800, 1366×625, 990×601, 812×375, 667×375 và 375×812.
- Cân bằng thử bằng mô phỏng. Tướng đúng cấp đề xuất: 25 làng đều thắng, làng 1 đến 11 được ba sao, làng 12 đến 16 được hai hoặc ba sao, làng 17 đến 25 được hai sao. Giữ làng từ màn 4 đến 25 giữ được, còn 34% đến 82% làng. Tài khoản mới của mọi nền văn minh thắng được làng 1 đến 5.
- Trận làng 25 có 114 quân tốn 4,2 ms JavaScript mỗi khung hình, làng nhà lúc đó tốn 4,6 ms. Máy đang bận khi đo nên chỉ dùng để so hai cảnh. Chưa đo trên điện thoại thật.
- Bản lưu thêm trường `army.assault`. Bản lưu cũ mở được, có kiểm thử. Kho D1 không cần migration mới.

### Kết quả ở nhánh `boss-moi` (24/12/2026)

- `npm run typecheck` cho game và máy chủ không báo lỗi. Có 1235 bài đạt trong 88 tệp kiểm tra, riêng `tests/bosses.test.ts` có 68 bài. 56 trận mẫu trong `tests/simGolden.test.ts` giữ nguyên kết quả.
- Đã xem trong trình duyệt: mọi chiêu, lúc chuyển giai đoạn, lúc vỡ thế và lúc gục của cả sáu boss ở cỡ máy tính. Thẻ trước trận, lời giới thiệu, thanh boss, bảng Tạm dừng, thẻ thắng và thẻ thua xem ở máy tính, điện thoại đứng và điện thoại nằm ngang. Đã thử chế độ Giảm hiệu ứng.
- Trận thật, tướng tự ra chiêu, lính cấp 1, không trang bị:
  - Ải 10, Kael cấp 50: thua sau 1 phút 20 giây, boss còn 19% máu.
  - Ải 15, Lữ Bố cấp 78, không lính: thua sau 52 giây, boss còn 24% máu.
  - Ải 30, Vân Long và Lữ Bố cấp 100: thua sau 1 phút 7 giây, Pharaoh đã hồi sinh và còn 10% máu.
  - Trận mở đầu, Kael không bấm chiêu nào: thắng sau 37 giây.
- Các trận thật ở trên chơi trước khi bỏ tự né của tướng dẫn đầu. Chủ game chọn: chỉ Phó tướng tự né, tướng dẫn đầu thì người chơi phải lái.
- Tỉ lệ thắng đo bằng mô phỏng sau khi đổi luật: tướng đúng cấp đề xuất, tự ra chiêu, không bấm Đỡ, lính có cấp bằng một phần ba cấp tướng. Bảy tướng, mỗi tướng một trận. Cột "Có lái" dùng người chơi giả né sau 0,42 giây và giải đúng câu đố. Hàng không ghi gì là hai tướng và lính.

| Trận | Có lái | Không lái |
| --- | --- | --- |
| Ải 5, một tướng | 7/7 | 1/7 |
| Ải 10, một tướng | 2/7 | 0/7 |
| Tầng 5, một tướng | 6/7 | 1/7 |
| Tầng 10, một tướng | 3/7 | 0/7 |
| Ải 10 | 7/7 | 2/7 |
| Ải 15 | 7/7 | 1/7 |
| Ải 18 | 6/7 | 4/7 |
| Ải 20 | 5/7 | 2/7 |
| Ải 25 | 7/7 | 6/7 |
| Ải 30 | 7/7 | 5/7 |
| Tầng 25 | 5/7 | 0/7 |
| Tầng 40 | 7/7 | 4/7 |
| Tầng 45 | 4/7 | 3/7 |
| Tầng 50 | 6/7 | 0/7 |
| Tầng 60 | 6/7 | 2/7 |

### Kết quả ở bản 0.9.0 (23/12/2026)

- `npx tsc --noEmit` cho game và máy chủ không báo lỗi. Có 1163 bài đạt trong 87 tệp kiểm tra. Bản `main` trước đó có 1076 bài trong 78 tệp.
- Đã đóng gói thử và mở chính bản đóng gói: màn tiêu đề, phim, chọn nền văn minh, gặp tướng, vào làng, đánh trận mở đầu. Không có lỗi JavaScript, không có ảnh nào thiếu.
- Đã xem trong trình duyệt ở 1280×800, 375×812, 667×375, 844×390 và 640×340: làng, mọi bảng, từng loại trận, khung đăng nhập. Ở 360×640 và 640×320 đã đo bằng đoạn lệnh trong trang: các trang chế độ, Tướng, Quân đoàn, Xây dựng, Giếng Ước không tràn ngang, nút trong Đấu trường, Thủ thành và Công thành không đè nhau. Trang Đấu người chơi xem bằng dữ liệu giả trong trang và nút Đánh thử. Chưa đăng nhập bằng tài khoản thật trên bản này.
- Khách mới tải 0,7 MB cho màn tiêu đề, 1,2 MB cho phim và chọn nền văn minh, 3,4 MB để vào làng, 1,6 MB cho trận đầu. Trước đây riêng làng đã hơn 8 MB.
- Thời gian JavaScript mỗi khung hình, trước và sau: làng 1,42 và 0,96 ms, Đấu trường có lính 4,17 và 1,84 ms, Công thành 26 quân 8,27 và 2,53 ms, Tử thủ 5,57 và 1,35 ms. Đo trên máy tính, chưa đo trên điện thoại thật.
- 56 trận mẫu trong `tests/simGolden.test.ts` giữ nguyên kết quả, trừ hai trận đổi vì đã sửa lỗi lướt của Chú Cuội và Lữ Bố.
- Bản lưu chỉ thêm trường `campaignStars`. Bản lưu cũ mở được, có kiểm thử.

### Kết quả ở bản 0.8.0

- Đóng gói TypeScript và Vite thành công. Có 974 bài đạt trong 71 tệp kiểm tra đã chạy. Không chạy hai tệp kiểm tra Giếng Ước và trang bị.
- Đã thử 35 tổ hợp tướng và bậc trong Chromium, đổi giữa năm sân và sáu đội hình đối thủ, xem cả sáu thức thần và điều khiển Mahoraga. Đã kiểm tra Canvas, WebGL phần mềm, màn hình dọc 390×844 và ngang 844×390.
- Đã mở lại bản lưu khách mẫu từ 0.7.0 trên 0.8.0. Nền văn minh, tướng, người chơi, nhà, tài nguyên và cờ trận mở đầu khớp trước và sau khi chuyển bản. Thao tác thử tướng bằng cảm ứng mô phỏng không làm đổi bản lưu chơi chính.

## Việc còn lại

- Chủ game chơi thử đợt 01 và 02/01/2027, rồi quyết định commit, đẩy GitHub và đăng lên Cloudflare.
- LMS cho xem lại trực tiếp chương 5 từ 23:59 ngày 31/12/2026. Có thể đối chiếu thêm câu 17 và 64 với trang xem lại khi mở. Bản ôn tập đã giải thích hai lỗi diễn đạt và giữ vị trí đáp án của lượt làm.

- Dương Tiễn: chủ game xem tranh và chơi thử, xác nhận "PT 5.000" đúng là bảo hiểm 5.000 lượt.
- Chủ game chơi thử Thú triều, các chế độ làng và sáu boss trên trang thật, cho biết chỗ cần chỉnh.
- Đấu người chơi chưa có xem lại trận, trả thù và bảng xếp hạng.
- Chơi thử trên điện thoại thật, nhất là trận đông quân và lúc nhiều thức thần cùng tung chiêu. Trình duyệt mô phỏng không đo được hiệu năng thiết bị thật.
- Phản hồi của chủ game về Mahoraga: độ sáng của bánh xe và vệt quyền.
- Mười ba ảnh PNG cũ trong `public/assets/buildings/` không còn được dùng (`townhall_t1` đến `townhall_t5` và tám ảnh không đánh số bậc), nặng khoảng 2,6 MB. Chỉ xoá khi chủ game đồng ý.
- Tranh còn thiếu xem bảng "Tài nguyên đồ hoạ còn thiếu" trong README.md.

Khi kết thúc một mốc mới, thay phần bản hiện tại và việc còn lại, bổ sung một dòng vào bảng các mốc và ghi rõ kiểm tra nào đã chạy.
