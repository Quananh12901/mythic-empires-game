# Mythic Empires

Game xây vương quốc 2.5D isometric. Người chơi trả lời câu hỏi học tập để nhận tài nguyên, rồi dùng tài nguyên xây và nâng cấp công trình.

## Tiếp tục dự án

Đọc [hồ sơ dự án](PROJECT.md) để nắm bản đang làm, quyết định về tạo hình, cách chạy thử và phần cần kiểm tra tiếp. [AGENTS.md](AGENTS.md) hướng dẫn phiên lập trình sau cập nhật hồ sơ.

## Sau bản 0.20.0

Nhánh `san-trong-sandbox`, gộp vào `main` ngày 31/12/2026.

- **Đánh trên sân làng trống:** Vượt ải, Tháp và đánh chiếm ô ở Lãnh thổ rời sân ngang của Đấu trường sang sân làng như Săn boss, không có công trình. Bạn đặt tướng và lính ở vùng xanh, địch đứng sẵn ở vùng đỏ, bấm Bắt đầu thì hai bên lao vào nhau. Ải, tầng, sao, rương và phần thưởng đã có giữ nguyên.
- **Thử trận:** chế độ mới trong Viễn chinh. Tự xếp cả hai phe bằng tướng và lính đang có rồi cho đánh nhau. Không có thưởng.

Cách code ghi ở mục [Đánh trên sân trống và Thử trận](#đánh-trên-sân-trống-và-thử-trận).

### Trận đánh và tướng làm lại, 01 và 02/01/2027

Chủ game thấy trận trên sân làng chưa đã và cho toàn quyền chỉnh.

- **Địch ra theo bầy:** mang càng nhiều Phó tướng thì địch càng đông và chia nhiều đợt. Trận của năm tướng ở Vượt ải, Tháp và Lãnh thổ dài 30 đến 60 giây, trước đó chưa tới 20 giây.
- **Khí thế và Xung phong:** hạ địch để đầy thanh Khí thế rồi bấm Xung phong, hoặc phím R. Xem mục [Khí thế và Xung phong](#khí-thế-và-xung-phong).
- **Bảy nền sân mới** cho Vượt ải, Tháp, Lãnh thổ và Thử trận. Mỗi vùng một tranh, có tuyết, lá, tàn lửa hoặc bụi cát bay.
- **Khoảnh khắc lớn:** kẻ gục văng đi và lăn trên đất, có bộ đếm hạ liên tiếp, quay chậm khi boss gục và khi người cuối cùng ngã.
- **Máy quay** tự tới gần chỗ đang đánh nhau ở Đánh làng, Giữ làng và Thú triều.
- **Đánh làng:** làng bên kéo quân tới cứu. Khi hết người giữ, cả làng bốc cháy.
- **Giữ làng và Thú triều:** dọn nhanh một đợt thì đợt sau tới sớm hơn. Thú triều được bắt đầu từ một chặng đã qua.
- **Kael:** đánh để tích Long Huyết rồi bấm vào Kael để hóa rồng. Ba chiêu mới là Bão Quyền, Long Thần Truy Kích và Pháp Tướng Quyền. Xem mục [Dạng rồng](#dạng-rồng).
- **La Hầu:** vẽ lại với hai tay, bộ chiêu mới, dạng Toàn Thực đánh bằng hai nắm đấm lửa. Xem mục [La Hầu](#la-hầu).
- **Phó tướng** đánh đủ sức như lúc làm thống lĩnh. Xem mục [Phó tướng](#phó-tướng).
- **Chạy và bay:** Ngưu Ma Vương, Nhai Tí và Thanh Sương chạy đổi hai chân. Gia Cát Lượng, Hằng Nga và La Hầu lướt trên không.

### Bảng Cài đặt chung

Mở bằng bánh răng ở góc làng hoặc bánh răng trong trận. Mọi mục chỉ đổi phần nhìn và phần nghe, không đổi kết quả trận, và được nhớ trên trình duyệt đó (khoá `mythicEmpires.fightSettings`).

- **Đồ họa:** độ nét hình (Tự động như trước nay, Nét nhất, Vừa, Nhẹ máy), giảm hiệu ứng, rung màn hình, làng ban đêm.
- **Ẩn bớt trong trận:** số sát thương, số hồi máu và khiên, chỉ số, thanh máu trên sân, huy hiệu tướng, tên chiêu và chữ lớn, đồng hồ và khung điểm, lời nhắc.
- **Ẩn bớt trong làng:** ô việc cần làm, nút phóng to thu nhỏ, dân làng cùng thú và mây.
- **Âm thanh** chuyển từ bảng Hồ sơ sang đây.

Thêm một mục ẩn mới: thêm khoá vào `HIDE_KEYS` (`src/battle/fightSettings.ts`), chữ vào `src/config/hideOptions.ts`, rồi ẩn bằng lớp trên body trong `src/styles/options.css` hoặc hỏi `fightSettings()` ở chỗ vẽ. `tests/options.test.ts` bắt mục thiếu chữ hoặc chưa có chỗ dùng.

## Có gì mới trong bản 0.20.0

Phát hành ngày 29/12/2026. Máu của boss, sức và bộ chiêu của La Hầu đã đổi sau đó, xem [đợt 01 và 02/01/2027](#trận-đánh-và-tướng-làm-lại-01-và-02012027).

- **Săn boss La Hầu:** chế độ mới, cả đội hạ La Hầu · Thần Nhật Thực (780.000 máu, ba giai đoạn nhật thực) trong 6 phút trên sân làng trống. Mỗi chiến thắng nhận tài nguyên và có 1% chiêu mộ La Hầu.
- **Bộ chiêu lưỡi hái:** La Hầu chém vòng, ném lưỡi hái, lao tới, giáng từ trời, gọi mưa nhật hoa, mặt trời đen và Toàn Thực khi sang pha.
- **Tướng La Hầu:** chiêu mộ được thì dùng như tướng phe mình, sức ngang Kael và Dương Tiễn, hiệu ứng lửa vẽ tay giống lúc làm boss.
- **Bỏ Lối chơi cũ:** gỡ Thủ thành và Công thành khỏi Viễn chinh, cùng giao diện, cảnh trận và tranh riêng của chúng. Kỷ lục và phần thưởng đã nhận vẫn còn trong bản lưu.

## Có gì mới trong bản 0.19.0

Phát hành ngày 28/12/2026.

- **Bài học có mục lục:** mở mục lục để tới thẳng phần cần đọc, hình và mô hình.
- **Kéo thanh số:** bốn mô phỏng trong bài học cho kéo số liệu và xem kết quả đổi theo.
- **Tình huống Triết học:** năm tình huống, mỗi tình huống có hai cách xử lý để so sánh kết quả.
- **Bài tính mới:** thêm 30 bài tính Tiền tệ và 6 bài tính Hiến pháp, mỗi bài có lời giải ba bước.
- **Dọn mã cũ:** gỡ mã và bốn ảnh của chế độ Tử thủ đã được Thú triều thay từ bản 0.12.0. Kỷ lục Tử thủ vẫn còn trong bản lưu.

## Có gì mới trong bản 0.18.0

Phát hành ngày 28/12/2026.

- **Dương Tiễn:** tướng đầu tiên có độ hiếm Thần thoại ngay từ cấp 1. Nửa người đen, nửa người trắng bạc, một cánh đen, một cánh trắng, có Hao Thiên Khuyển chạy theo. Nhị Lang Thần cầm đao ba mũi, hóa chim ưng bổ xuống, bổ nứt núi, rồi mở con mắt thứ ba chém ngang cả sân. Ở cấp 100, Dương Tiễn đấu với Kael thì mỗi bên thắng khoảng một nửa. Bộ chiêu ghi ở mục [Dương Tiễn](#dương-tiễn).
- **Pháp Tướng:** ở cấp 100, dùng xong Khai Thiên Nhãn thì Dương Tiễn hóa khổng lồ sáu cánh trong 20 giây và đổi sang bộ chiêu, bộ nội tại khác hẳn, như Kael khi Long Hóa. Hình trên sân, chân dung và ba nút chiêu cũng đổi theo. Đại sảnh tướng có nút "Xem Pháp Tướng" để xem tranh dạng này. Bảy chiêu ghi ở mục [Pháp Tướng](#pháp-tướng).
- **Rương Vàng:** Dương Tiễn chỉ ra từ rương này, tỷ lệ 0,001% mỗi lượt. Quay đủ 5.000 lượt thì chắc chắn ra. Megumi giữ tỷ lệ 0,01% và bảo hiểm 300 lượt.
- **Năm tướng của bản 0.17.0 phải quay mới có:** chọn nền văn minh không còn được tặng Ngưu Ma Vương, Nhai Tí, Gia Cát Lượng, Hằng Nga hay Thanh Sương. Bản lưu cũ giữ lại tướng đã lên cấp hoặc đã có XP.
- **Tướng địch ở Đấu trường:** hình đi theo tướng giờ hiện cả ở phe địch, ví dụ số kiếm Thanh Sương đang giữ quanh người.

## Có gì mới trong bản 0.17.0

Phát hành ngày 26/12/2026.

- **Năm tướng mới:** mỗi nền văn minh thêm một tướng. Ngưu Ma Vương đỡ đòn cho Hoa Quả Sơn, Nhai Tí ám sát cho Long Tộc, Gia Cát Lượng khống chế cho Tam Quốc, Hằng Nga hồi máu cho Nguyệt Tộc, Thanh Sương bắn xa cho Thánh Địa Hoang Cổ. Bộ chiêu ghi ở mục [Năm tướng một bộ hình](#năm-tướng-một-bộ-hình).
- **Nhận tướng:** tướng mới của phe mình vào đội ngay ở cấp 1, kể cả bản lưu cũ. Tướng của phe khác mở bằng mảnh ở Giếng Ước. Từ bản 0.18.0, tướng mới của phe mình cũng phải quay.
- **Độ hiếm theo sức mạnh:** năm tướng này có độ hiếm cố định, không lên theo bậc tiến hóa. Tướng Hiếm cần 30 mảnh, Sử thi 50 mảnh, Huyền thoại 80 mảnh. Bảy tướng cũ vẫn cần 50 mảnh.
- **Chuyển động đều hơn:** tướng, quân và máy quay đi đều ở từng khung hình. Trước đây tướng đang chạy bị khựng khoảng 5 lần mỗi giây ở Đấu trường.
- **Vào trận bớt giật:** khung hình lâu nhất lúc vào ải 30 còn 33 ms, trước đây là 133 ms. Các số đo khác ở mục [Tải tranh và tốc độ vẽ](#tải-tranh-và-tốc-độ-vẽ).
- **Tự giảm độ nét khi máy yếu:** máy vẽ không kịp thì game giảm độ nét của cảnh cho tới khi kịp. Chữ và nút trên giao diện giữ nguyên độ nét.
- **Sửa hiển thị trong trận:** thanh máu ở dải đội hình có lại màu xanh. Trên điện thoại cầm đứng, bảng vàng không còn che nút Viên Lộc và Mahoraga của Megumi.

## Có gì mới trong bản 0.16.0

Phát hành ngày 25/12/2026.

- **Hình trong bài học:** cả 134 bài có hình minh họa, trong đó có sáu mô hình 3D xoay được.
- **Tướng dùng chỉ số thật:** máu, tấn công và phòng thủ của tướng giữ nguyên ở mọi loại trận. Độ khó đổi bằng máu công trình.
- **Công trình nhiều máu hơn** ở các trận trên sân làng.

## Có gì mới trong bản 0.15.0

Phát hành ngày 25/12/2026.

- **Tóm tắt chương:** học xong mọi bài của một chương thì mở bản tóm tắt các ý cần nhớ của chương đó, có ở cả bốn môn. Môn Vĩ mô kèm bảng công thức.
- **Hoàn thành nhanh:** trong bảng Nâng hàng loạt, trả tri thức để mọi công trình cùng loại đang thi công xong ngay. Không đủ cho tất cả thì xong trước những cái rẻ nhất.
- **Mahoraga:** chuỗi đấm hai tay có thêm mưa nắm đấm, cú cuối là một nắm đấm lớn. Sát thương và nhịp đánh giữ nguyên.

## Có gì mới trong bản 0.14.0

Phát hành ngày 25/12/2026.

- **Nâng cấp hàng loạt:** chọn một loại công trình rồi nâng nhiều cái cùng lúc, hợp nhất với tường thành. Nút nằm trong bảng Xây dựng và trong bảng của từng công trình.
- **Phó tướng dùng chiêu mới:** Phó tướng và tướng gác vẽ chiêu bằng đúng hiệu ứng của tướng chính. Trước đây họ còn vẽ hiệu ứng cũ. Thời gian ra chiêu của Phó tướng đổi theo hình, nên lúc hình chạm đích là lúc địch mất máu.
- **Kael làm Phó tướng:** từ cấp 100 Kael tự hóa rồng, rồi đánh Cuồng Long Loạn Vũ và Long Thần Nhất Quyền. Bản cũ vẽ hai chiêu này giống chiêu dạng người.
- **Cuồng Long Loạn Vũ:** Kael rồng đấm chín cú thành mưa nắm đấm, khựng lại nửa giây rồi tung một cú cuối nặng gấp 3,5 lần. Tổng sát thương giữ nguyên. Vết cào cũ đã bỏ.
- **Bá Long Trảo Quyền:** đòn thường thứ 4 của Kael rồng là cú đấm thẳng làm địch choáng, thay cho cú móc.
- **Tắt tự chiêu:** nút Tự động có hai công tắc, Tự chiêu tướng và Tự chiêu Phó tướng. Tắt thì tướng chỉ đánh thường, kể cả khi bạn không cầm tướng. Trước đây tướng vẫn tự tung chiêu lúc bạn không cầm.
- **Dọn tranh cũ:** xoá 24 khung đấm cũ của Kael và 12 tấm hiệu ứng cũ của Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long. Ảnh gốc còn trong `assets-src/`.

## Có gì mới trong bản 0.13.0

Phát hành ngày 25/12/2026.

- **Chiêu tướng làm lại hình:** cả bảy tướng có hiệu ứng mới, mỗi tướng một lối vẽ. Kael giữ nguyên chiêu và động tác. Số liệu trận không đổi. Cách code ghi ở mục [Hiệu ứng chiêu tướng](#hiệu-ứng-chiêu-tướng).
- **Sáu thức thần của Megumi** có hiệu ứng riêng khi hiện ra, đánh và gục.
- **Làng rộng hơn:** đất xây tăng từ 44×44 lên 60×60 ô, thêm 8 ô trống ở cả bốn phía. Làng đang có đứng yên ở giữa. Làng địch, Giữ làng, Thú triều và Đấu người chơi dùng cùng cỡ sân.

## Có gì mới trong bản 0.12.0

Phát hành ngày 24/12/2026. Cách chơi và cách code ghi ở mục [Thú triều](#thú-triều).

- **Thú triều:** chế độ mới thay cho Tử thủ. Quái và boss tràn từng đợt vào chính làng của bạn. Bạn xếp lính và tướng đứng gác, rồi giữ Nhà chính qua càng nhiều đợt càng tốt.
- **Sáu boss xông vào làng:** cứ 5 đợt có một boss. Mỗi boss có ba giai đoạn và bộ chiêu riêng, đánh cả người lẫn nhà. Vùng đỏ trên đất hiện ra trước khi nổ.
- **Mười ba loài quái:** con nhanh chạy tới kho và mỏ, con to tìm tháp canh, con bắn xa làm tháp bắn thưa hơn.
- **Ân Điển:** quét sạch 2 đợt thì được chọn 1 trong 3 thẻ, dùng tới hết trận.
- **Thưởng:** mỗi đợt quét sạch lần đầu có thưởng riêng. Trận nào cũng có của nhặt được, kể cả khi bạn bấm Dừng.

## Có gì mới trong bản 0.11.0

Phát hành ngày 24/12/2026. Cách dùng ghi ở mục [Sửa làng](#sửa-làng).

- **Sửa làng:** cất công trình vào khay rồi xếp lại, dời hoặc xoay cả dải tường, xem tầm bắn, đánh thử trước khi lưu, cất ba mẫu bố cục.
- **Bản vá 0.11.1:** sửa lỗi bấm và kéo trên sân không ăn khi đang Sửa làng.

## Có gì mới trong bản 0.10.0

Phát hành ngày 24/12/2026. Cách chơi và cách code ghi ở mục [Đánh làng và Giữ làng](#đánh-làng-và-giữ-làng).

- **Đánh làng:** 25 làng địch, làng nào cũng có tướng lĩnh, quân canh, tường và tháp riêng. Bạn thả quân quanh làng rồi phá công trình trong 3 phút để lấy sao và của cải. Tướng dùng đủ chiêu như ở các chế độ khác.
- **Giữ làng:** bạn xếp lính và tướng đứng gác quanh làng mình, rồi giữ Nhà chính trước ba đợt địch đổ bộ.
- **Đấu người chơi:** bạn đánh thẳng vào làng thật của người khác. Quân và tướng họ đã xếp sẽ tự giữ làng.
- **Công trình mới:** Doanh trại, Tháp Tên, Hỏa Pháo, Máy Ném Đá, Trụ Băng, Nỏ Thần, Tháp Sấm và Bẫy Chông. Mỗi loại có tranh đủ 5 bậc.
- **Quân công thành:** sáu loại lính mới, mở dần theo cấp Doanh trại.
- **Lối chơi cũ:** Thủ thành và Công thành chuyển vào mục này trong Viễn chinh. Tiến độ và phần thưởng cũ còn nguyên.
- **Hành trình:** có thêm các mốc đánh làng và giữ làng, tổng cộng 50 mục tiêu.

## Boss làm lại (24/12/2026)

Sáu boss ở Vượt ải, Tháp, Lãnh thổ và Phòng thử chiêu có nội tại, ba giai đoạn và bộ chiêu riêng. Trước đó boss chỉ khác quái thường ở lượng máu. Luật đầy đủ ở mục [Boss Đấu trường](#boss-đấu-trường).

- **Cổ Thụ Ma Thần** mọc Tâm Rễ để hồi máu. Còn Tâm Rễ thì vỏ nó mọc gai.
- **Chúa Tể Hắc Ám** là boss mới. Người gục trên sân làm nó mạnh thêm. Nó tan vào bóng tối rồi đánh sau lưng tướng.
- **Viêm Ma Vương** nóng dần rồi phun dung nham khắp sân. Phun xong nó nguội đá và nhận thêm sát thương.
- **Nữ Hoàng Băng** bọc mình trong kén. Không phá kén kịp thì cả sân bị đóng băng.
- **Pharaoh Bất Tử** cất mạng sống vào ba bình. Bình nào còn nguyên thì lúc hồi sinh Pharaoh được thêm máu.
- **Vô Minh** từ Trí Chiến sang giữ tầng 60 của Tháp. Nó ra phép tính, chỉ vòng có đáp án đúng là an toàn.

Boss ở Thủ thành và Công thành chưa đổi. Trí Chiến giữ luật cũ. Từ bản 0.12.0, sáu boss này cũng tấn công làng ở [Thú triều](#thú-triều).

## Có gì mới trong bản 0.9.0

Chạy `npm run dev`, mở http://localhost:5173 và chọn **Chơi ngay**. Vương quốc mới đi qua đủ phần mở đầu: phim ngắn, chọn nền văn minh, gặp tướng đầu tiên, vào làng rồi đánh trận đầu.

- **Hành trình:** thẻ mục tiêu dưới thẻ người chơi chỉ việc nên làm tiếp. Có 44 mục tiêu chia 5 chương, mỗi mục một phần quà. Lên cấp người chơi có màn chúc mừng và quà riêng.
- **Làng sống:** dân làng, thú nuôi và tướng đi lại, chạm vào thì họ nói chuyện hoặc mở hồ sơ. Nhà chính sang bậc mới là vương quốc sang **Kỷ Nguyên** mới, có đồ trưng riêng. Các ô tường cạnh nhau tự nối thành dải, chỗ gấp khúc thành tháp.
- **Viễn chinh:** sảnh mới có tranh cho từng chế độ. Vượt ải là bản đồ sáu vùng đất, mỗi ải ba sao, mỗi chương ba rương. Tháp, Thủ thành, Công thành và Tử thủ có trang riêng cùng nút **Tự đánh**.
- **Trí Chiến:** chế độ mới, sáu boss chỉ thua câu trả lời đúng. Xem mục [Trí Chiến](#trí-chiến).
- **Phế Thành:** sân đấu mới của Chương 2, có địa thế Vũng bóng.
- **Trước và sau trận:** màn chờ kéo rèm có tên trận và mẹo, thẻ chuẩn bị chừa chỗ để thấy sân, thẻ kết quả ghi đủ phần thưởng.
- **Các bảng làm lại:** Đại sảnh tướng có tranh toàn thân, Giếng Ước có màn mở rương, Học tập có thẻ câu hỏi lớn và chuỗi đúng, Quân đoàn, sân bày trận Đấu người chơi.
- **Tranh mới:** 7 loại lính có dáng chạy và đánh riêng, 8 trang bị, rương, thẻ chế độ, tường 5 bậc, đồ trưng và dân làng.
- **Điện thoại:** nút trong trận ghi "Chiêu 1" thay cho "Phím 1", nút chính của mỗi trang bám đáy màn hình. Cầm ngang máy thì từng bảng và từng trận có bố cục riêng, từ 640×320 trở lên.
- **Nhẹ hơn:** làng mới tải khoảng 3,4 MB trước khi chơi được (trước đây hơn 8 MB). Xem mục [Tải tranh và tốc độ vẽ](#tải-tranh-và-tốc-độ-vẽ).

## Tướng, thức thần và quái trong bản 0.8.0

- Trong `/?dev&heroes`, hãy chọn tướng, bậc I đến V, đối thủ và sân. Sân thử dùng cấp cao nhất của bậc đã chọn. Chọn **Rời** để đổi. Bản lưu chơi chính được giữ riêng.
- Mở `/?dev&heroes=megumi&tier=5&court=shrine&foe=infernoLord` để gặp Viêm Ma Vương ở Ảnh Điện. Chọn **Vào trận**, bấm ảnh Mahoraga rồi bấm **E** hoặc **Điều khiển**. Dùng **1**, **2**, **3** cho Lao Húc, Dậm Đất và Phán Xét.
- Diệp Phàm có bộ tranh mới cho từng bậc và dạng Thánh Thể. Megumi có năm bậc và sáu thức thần. Mahoraga dùng đúng bộ chuyển động cũ với ánh sáng mới. Mỗi tướng có chân dung theo bậc khi chọn tướng, thức tỉnh và đánh trận.
- Chín loại quái dùng tranh mới. Hai sân Ảnh Điện và Hỏa Ngục dành cho ải Thu Phục và vùng dung nham, cũng có sẵn trong Thử chiêu.

## Phong cảnh chiến đấu bản 0.7.0

- Trong `/?dev&heroes`, chọn tướng rồi chọn một trong mười một sân. Đổi tướng sẽ giữ nguyên sân đã chọn thủ công. Liên kết `/?dev&heroes=megumi&court=lotus` mở Liên Nguyệt. Dùng `phoenix` cho Phượng Hoàng hoặc `dragon` cho Thiên Long.
- Đấu trường chọn cảnh theo chủ tướng đầu trận. Ải dung nham, Thu Phục và Lãnh Địa Mặt Trăng giữ cảnh riêng. Bảo vệ thành có tranh thung lũng mới.
- Thêm bóng phản chiếu, cánh hoa, tàn lửa và ánh sáng trên sân. Chế độ **Giảm hiệu ứng** bỏ lớp chuyển động này. Số hạt trên máy cảm ứng giảm và bóng phản chiếu được tắt.

## Sân thử và đồ họa giao chiến bản 0.6.0

- Mở `/?dev&heroes` trên máy thử để đấu Cổ Thụ Ma Thần bằng một tướng cấp 100. Nhấn **Rời** để đổi tướng. Có thể chọn sẵn bằng `/?dev&heroes=kael` hoặc `/?dev&heroes=megumi`. Sân thử dùng bản lưu nhà phát triển riêng, không cấp tướng vào tài khoản.
- Ngộ Không giữ nguyên tỉ lệ cơ thể khi gọi gậy và cưỡi mây. Bậc V có bộ tư thế mới. Megumi dùng chung áo choàng lúc di chuyển và kết ấn, với quạ và cổng bóng tối khi triệu hồi. Kael có chân dung riêng lúc Long Hóa.
- Cả bảy chủ tướng có hiệu ứng mới ở Đấu trường và Bảo vệ thành. Bật **Giảm hiệu ứng** để tắt lớp này. Không thay đổi sát thương, hồi chiêu và định dạng bản lưu.

## Hình ảnh tướng trong bản 0.5.0

- Sáu chân dung mới xuất hiện khi chọn nền văn minh, trong Đại sảnh tướng và trên giao diện trận đấu. Megumi dùng tranh bậc II của game. Mục Thức tỉnh giữ tranh riêng của từng bậc.
- Tướng lấy đà và thu thế theo nhịp chiêu. Chủ tướng có hoa văn ánh sáng và vệt đòn riêng trong Đấu trường và Bảo vệ thành. Thanh máu di chuyển theo tướng khi bật nhảy.
- Trong Đấu trường, bảng tên tuyệt kỹ có chân dung. Các đợt sét liên tiếp, đòn xoay gậy và chuỗi quyền hiện tổng sát thương riêng trên từng mục tiêu. Vòng báo đòn dưới chân vẫn dùng đỏ và vàng.
- Để thử ngay, vào **Hồ sơ → Trận mở đầu**. Nhấn **2** cho Đại Náo Thiên Cung của Ngộ Không hoặc **3** cho tuyệt kỹ của Vân Long, Lữ Bố, Chú Cuội và dạng Thánh Thể của Diệp Phàm. Trên điện thoại, chạm biểu tượng chiêu tương ứng.
- Trong trận, mở bánh răng và chọn **Giảm hiệu ứng** để tắt lớp ánh sáng mới, nhịp chuyển động phụ và hiệu ứng trượt của chân dung. Thiết bị cảm ứng tự giảm số tia sáng.
- Dùng lại địa chỉ và hồ sơ trình duyệt trước đây để tiếp tục bản lưu trên máy. Phiên bản này giữ nguyên khóa lưu và luật chiến đấu.

## Chiến đấu trong bản 0.4.0

Chọn **Trận mở đầu** trong làng để thử tướng cấp 100. Nếu đã chơi, vào **Hồ sơ → Trận mở đầu** để đánh lại. Bạn cũng có thể chọn **Viễn chinh → Vượt ải** để chiến đấu bằng đội hình thật.

- Chế độ dùng thử mở đủ kỹ năng riêng của từng tướng. Boss mở đầu là Cổ Thụ Ma Thần với bộ chiêu mới, chỉ mang sức cấp 13. Cấp này chỉ dùng cho trận giới thiệu. Ở trang Thử chiêu (`/?dev&heroes`), đối thủ mang 60% cấp của tướng.
- Xem máu đối thủ ở giữa phía trên. Vòng dưới chân báo một đòn đánh của quái hoặc chiêu của boss rừng và hang nham thạch đang hướng vào chủ tướng. Chiêu nhắm theo mục tiêu có thể đổi vị trí đến khi chạm. Vùng chiêu của boss khoá chỗ ngay khi hiện ra, trừ Lời Nguyền Mặt Trời và Thần Phạt Của Ra của Pharaoh.
- Bấm **F** hoặc chạm **Đỡ** để chặn một đòn trực tiếp trong 0,8 giây. Nếu đòn chạm trong 0,4 giây đầu của thế đỡ, tướng tự phản công với hệ số công 1,4. Vòng vàng báo thời điểm này. Kỹ năng vẫn dùng được khi tướng tự đánh.
- Khiên hồi sau 4,5 giây kể từ lúc bấm. Đổi tướng sẽ hạ khiên và giữ nguyên thời gian hồi. Sát thương cháy, chảy máu và các đợt độc còn lại trên sân không tiêu hao thế đỡ.
- Đánh trúng liên tiếp trong khoảng cách tối đa 2 giây để nối chuỗi. Xem kỷ lục liên kích, số lần đỡ và phản công trong kết quả trận hoặc nhấn **P** để tạm dừng.
- Các mốc thời gian tính theo đồng hồ trận. Ở tốc độ ×1, game chậm lại trong khoảnh khắc boss tung chiêu nguy hiểm khi Đỡ sẵn sàng. Đánh liên tiếp tự động bỏ qua hiệu ứng này.

Thay đổi trên áp dụng cho các trận dùng Đấu trường, gồm Trận mở đầu, Vượt ải, Tháp, Đối luyện và các trận Đấu trường ở Lãnh thổ. Bảo vệ thành, Công thành và PvP giữ bộ điều khiển riêng.

## Có gì mới trong bản 0.3.0

- Chọn **Chơi ngay** để dựng làng trên trình duyệt, hoặc **Đăng nhập** nếu muốn dùng cùng một tài khoản trên nhiều thiết bị. Hai chế độ lưu tiến trình riêng.
- Làng mới có đường nối các công trình, cây cối, thác nước và ánh đèn ban đêm. Bản lưu cũ giữ nguyên vị trí công trình. Chạm biểu tượng mặt trăng hoặc mặt trời để đổi ánh sáng.
- Chọn một trong năm nền văn minh. Từ làng, bấm nhiệm vụ **Khởi đầu** để mở ngay hoạt động tiếp theo. Có thể bỏ qua lời mời đánh trận đầu rồi chơi lại trong Hồ sơ.
- Sau mỗi lượt ôn 5 câu, xem đáp án cho câu sai và tổng tài nguyên, kinh nghiệm vừa nhận.

## Chạy dự án

Dùng Node.js 22.19 trở lên. Bản này đã được chạy thử với Node.js 24.

```powershell
npm ci
npm run dev
```

Mở http://localhost:5173 và chọn **Chơi ngay**. Dòng `Network` trong cửa sổ lệnh là địa chỉ để mở bằng điện thoại cùng mạng Wi-Fi. Vite chuyển tiếp yêu cầu tài khoản tới máy chủ đang phát hành. Để thử tài khoản riêng trên máy, xem phần **Chạy thử trên máy** bên dưới.

Thư mục `public/` đã có đủ hình ảnh cho game. Nếu muốn chạy lại các công cụ cắt ảnh gốc, dùng thêm thư mục `assets-src/` của kho GitHub. Để tạo bản chơi không cần mạng, chạy `npm run build`, chép thư mục `dist/` và ba tệp trong `tools/portable/` vào cùng một thư mục rồi chạy `node choi.mjs` tại đó.

| Lệnh | Việc làm |
| --- | --- |
| `npm run dev` | Chạy máy chủ phát triển, tự tải lại khi sửa code |
| `npm run build` | Kiểm tra kiểu TypeScript rồi đóng gói vào `dist/` |
| `npm run preview` | Chạy thử bản đã đóng gói |
| `npm run typecheck` | Chỉ kiểm tra kiểu TypeScript, cả trò chơi (`tsconfig.json`) lẫn máy chủ tài khoản (`tsconfig.server.json`) |
| `npm test` | Chạy kiểm thử các hệ thống: lưới, công trình, lưu trữ, học tập, ranh giới bậc tiến hóa, chế độ nhà phát triển, tướng, combo, trận đấu, đường đi trong làng, tài khoản, chọn nền văn minh |
| `npm run sprites` | Cắt lại sprite từ `assets-src/buildings.png` và ảnh 5 bậc Nhà chính (cần Python, Pillow, NumPy) |
| `npm run buildings` | Tách nền đen và cắt tranh 5 bậc của 7 công trình, 5 giai đoạn giàn giáo, cắt 4 biểu tượng tài nguyên từ `assets-src/buildings/` và `assets-src/ui/` |
| `npm run kael` | Cắt lại khung hình, chân dung và biểu tượng kỹ năng Kael từ `assets-src/Kael/Kael/`, ghi `src/config/kaelFrames.json` |
| `npm run civpacks` | Tách nền và xuất WebP cho Tam Quốc (Lữ Bố, Nhà chính 5 bậc, lính) và Nguyệt Tộc (Chú Cuội, Nhà chính 5 bậc, 4 lính, VFX, nền Mặt Trăng) |
| `npm run scenery` | Xuất nền đấu trường, nền sân bảo vệ thành (xoá dấu ngôi sao), thành có cổng (tách nền đen) và tấm lính vẽ tay `assets-src/army/sheets/army_<k>_sheet.png` (4×3 nền trắng) thành 28 khung. `npm run army` tự chạy lệnh này sau cùng để không đè mất tấm vẽ tay |
| `npm run diepham` | Chuẩn hoá tranh Gemini của Diệp Phàm (`assets-src/hoangco/gemini/`, mọi bậc chung một tỉ lệ), rồi cắt tướng, dạng Hiển Hóa, tấm kỹ năng, tấm chiêu Thánh Thể, chân dung, 9 biểu tượng, 5 VFX, Nhà chính 5 bậc và 4 lính tu sĩ (`tools/extract_diepham.py`, có thể chỉ chạy `hero`, `townhall` hoặc `troops`) |
| `npm run vanlong` | Chuẩn hoá tranh Gemini của Vân Long (`assets-src/longtoc/gemini/`), rồi cắt 5 tấm bậc, 5 tấm chiêu theo bậc, chân dung, 6 biểu tượng và 3 VFX (`tools/extract_vanlong.py`) |
| `npm run apply-redrawn` | Chuẩn hoá tranh Gemini của Lữ Bố, Chú Cuội trong `assets-src/<phe>/gemini/` (nền đen tuyệt đối, chân trên đường `y = 286`) rồi cắt lại tướng như `civpacks` |

## Cách chơi

| Thao tác | Máy tính | Điện thoại |
| --- | --- | --- |
| Xem bản đồ | Kéo chuột | Kéo một ngón |
| Phóng to, thu nhỏ | Con lăn chuột hoặc phím + và − | Chụm hoặc mở hai ngón, hoặc nút + và − |
| Về Nhà chính | Phím Home hoặc nút ngôi nhà | Nút ngôi nhà |
| Đổi ngày và đêm | Nút mặt trăng hoặc mặt trời | Nút mặt trăng hoặc mặt trời |
| Chọn công trình | Nhấp | Chạm |
| Di chuyển công trình | Chọn rồi kéo | Chọn rồi kéo |
| Xây mới | Nút Xây dựng hoặc phím B | Nút Xây dựng |
| Học tập | Nút Học tập hoặc phím H, trả lời bằng phím 1 đến 4 | Nút Học tập |
| Huỷ | Esc | Nút Huỷ |
| Hướng dẫn chơi | Nút ? hoặc phím ? | Nút ? |

Khi đặt công trình, lưới hiện ra. Ô xanh là đặt được, ô đỏ là trùng công trình khác. Tường thành: kéo từ bóng tường để vẽ một đoạn thẳng, bấm Đặt tường, bóng tự chuyển sang ô kế tiếp để đặt tiếp. Hình mỗi ô suy ra từ các ô tường kề bên (`src/systems/wallShape.ts`), không lưu trong bản lưu.

Công trình sản xuất (Nhà dân, Xưởng gỗ, Mỏ đá, Nông trại, Học viện) tích tài nguyên theo thời gian, kể cả khi đóng trang. Khi có bong bóng trên công trình, chạm để thu hoạch. Tri thức dùng để hoàn thành ngay công trình đang xây.

## Tiến hóa công trình

Mỗi công trình có 25 cấp, chia thành 5 bậc. Cứ 5 cấp, công trình đổi ngoại hình một lần:

| Bậc | Cấp | Màu huy hiệu |
| --- | --- | --- |
| I | 1 đến 5 | Đồng |
| II | 6 đến 10 | Bạc |
| III | 11 đến 15 | Vàng |
| IV | 16 đến 20 | Lam ngọc |
| V | 21 đến 25 | Tử tinh |

Vùng chiếm chỗ trên lưới không đổi khi tiến hóa. Tranh mỗi bậc được co sao cho nền đá khớp đúng vùng đó.

Mỗi lần nâng cấp tăng chỉ số: sản lượng, sức chứa, phần trăm thưởng học tập, số ô tướng, độ bền. Chi phí và thời gian tăng theo cấp và tăng mạnh hơn ở mỗi lần tiến hóa. Nâng cấp cần vàng, gỗ, đá và tri thức.

Nâng hàng loạt: nút trong bảng Xây dựng, hoặc trong bảng của công trình có từ hai cái trở lên (tiện nhất cho tường). Công trình cùng loại, cùng cấp gộp thành một dòng, chọn số lượng rồi nâng chung, mỗi cái lên một cấp. Nút **Hoàn thành nhanh** ở đầu mỗi loại trả tri thức để mọi công trình loại đó đang thi công xong ngay. Giá bằng tổng giá hoàn thành từng cái, giảm dần theo thời gian còn lại. Không đủ cho tất cả thì xong những cái rẻ nhất trước. Code ở `BuildingManager.upgradeGroups()`, `startUpgrades()`, `finishPlan()`, `finishAll()` và `ui/panels/BulkUpgradePanel.ts`.

Điều kiện nâng cấp:

- Công trình khác không vượt cấp Nhà chính.
- Nhà chính lên bậc mới cần cấp người chơi và số câu trả lời đúng khác nhau (làm lại câu cũ không cộng thêm, danh sách ở `learning.correctIds`): bậc II cần cấp 2 và 10 câu, bậc III cần cấp 4 và 30 câu, bậc IV cần cấp 7 và 80 câu, bậc V cần cấp 10 và 150 câu.

Bảng thông tin công trình hiện cấp và bậc, thanh 5 ô đến bậc sau, ảnh xem trước bậc sau, bảng so sánh chỉ số trước và sau, danh sách điều kiện. Nút Xem tiến hóa mở toàn bộ các bậc. Khi tiến hóa xong, công trình sáng lên, có cột sáng màu bậc mới, vòng sáng trên mặt đất, camera rung nhẹ và băng rôn Tiến hóa thành công.

### Chỉnh hoặc mở rộng tiến hóa

- `src/config/evolution.ts`: số cấp mỗi bậc, cấp tối đa (`MAX_LEVEL`), màu và tên bậc, các đường tăng chi phí, thời gian, độ bền.
- `src/config/buildings.ts`: mỗi công trình có `baseCost`, `baseSeconds`, `bonuses(level)`, `evolution(tier)` (điều kiện riêng) và `tiers` (tên tranh theo bậc).
- Mọi công trình trừ tường đã có tranh riêng cho cả 5 bậc. Nhà chính cắt bằng `npm run sprites`, 7 công trình còn lại bằng `npm run buildings`.
- Thay tranh bậc: chép đè tấm mới vào `assets-src/buildings/<tên>_tiers.png` (5 hình trên nền đen, 3 hình hàng trên, 2 hình hàng dưới), rồi chạy `npm run buildings`. Muốn cắt riêng một tấm thì thêm id, ví dụ `npm run buildings -- house`. Script tự tách nền, tự tìm 5 hình, bỏ dấu ngôi sao ở góc, và ghi điểm neo vào `spriteMeta.json` mà không xoá mục khác.
- Tranh mới lưu dạng WebP; tên tệp ghi ở trường `file` trong `spriteMeta.json`, và `buildingImageUrl()` đọc trường này.
- Khi đang xây mới, công trình hiện giàn giáo theo tiến độ: 5 giai đoạn từ bãi đất trống tới gần xong (`scaffoldFor()` trong `config/buildings.ts`). Khi nâng cấp, công trình vẫn hiện tranh của mình kèm tia sáng.
- Lên 50 cấp: đổi `MAX_LEVEL` thành 50. Tên bậc VI đến X và màu đã có sẵn. Điều kiện Nhà chính từ bậc VI tự tính theo công thức trong `evolution(tier)`.

### Kỷ Nguyên

Bậc Nhà chính cũng là kỷ nguyên của vương quốc: Sơ Khai, Bộ Lạc, Vương Quốc, Đế Chế, Thần Thoại (`src/config/ages.ts`). Sang kỷ nguyên mới thì làng đổi đồ trưng (`src/config/villageDecor.ts`), đông dân hơn (`src/config/villagers.ts`) và có một phần quà với mã `age:<số>`. Mở bảng bằng huy hiệu tròn cạnh thẻ người chơi.

### Hành trình

Danh sách mục tiêu ở `src/config/journey.ts`, logic ở `src/systems/journey.ts`, giao diện ở `src/ui/story/Journey.ts`. Tiến độ đọc từ trạng thái game nên không có trường lưu riêng; quà dùng mã `journey:<mã mục tiêu>`. Bảy mục tiêu đầu lấy từ `STARTER_STEPS` của bảng Hướng dẫn. Quà lên cấp người chơi ở `src/config/playerLevels.ts`, mã `level:<cấp>`.

## Tài khoản

**Chơi ngay** lưu vương quốc vào `mythicEmpires.guest.v2` trên trình duyệt hiện tại. Chọn **Tiếp tục** để mở lại. Bản lưu này tách riêng với tài khoản và có thể mất nếu bạn xóa dữ liệu trang.

Để chơi trên nhiều thiết bị, chọn **Đăng nhập** ngay từ đầu. Lần đầu bấm Đăng ký để tạo tài khoản, sau đó chọn một nền văn minh. Tiến trình lưu theo tài khoản, đăng nhập ở máy khác vẫn chơi tiếp được.

- Tên đăng nhập dài 3 đến 20 ký tự, gồm chữ không dấu, số, dấu chấm hoặc gạch dưới, không phân biệt hoa thường. Mật khẩu từ 6 ký tự.
- Sai mật khẩu 8 lần liền từ cùng một địa chỉ mạng thì địa chỉ đó bị khoá đăng nhập tài khoản này 10 phút. Người ở địa chỉ khác vẫn đăng nhập bình thường.
- Phiên đăng nhập giữ 30 ngày trên trình duyệt. Nút Đăng xuất nằm trong Hồ sơ.
- Chọn nền văn minh một lần, gắn với tài khoản và không đổi được. Chỉ có tướng và lính của phe đã chọn. Bắt đầu lại vẫn giữ phe cũ.
- Máy đã có vương quốc chơi từ trước khi có tài khoản thì màn chọn phe hỏi có mang theo không. Chỉ tài khoản đầu tiên trên máy được mang theo. Tướng phe kia không theo sang, công trình, tài nguyên và cấp lính giữ nguyên.

### Máy chủ

Máy chủ là một Cloudflare Pages Function: `functions/api/[[path]].ts` nhận mọi đường dẫn `/api/*` và lưu vào kho D1 tên `mythic-db` (id `45135da2-c04b-452f-a300-4dc91de257a3`). Kho có một bảng `kv(key, value)`, lược đồ ở `migrations/0001_kv.sql`. Các khoá là `user/<tên>`, `session/<sha256>`, `save/<tên>` và `fail/<tên>/<băm địa chỉ mạng>` (đếm lần sai mật khẩu, không lưu địa chỉ gốc). Phần xử lý nằm trong `server/accounts.ts`, viết không phụ thuộc nền tảng để kiểm thử được (`tests/accounts.test.ts`, `tests/d1kv.test.ts`).

Trang thật: https://mythic-empires.pages.dev (dự án Pages `mythic-empires`, nhánh production `main`).

| Đường dẫn | Việc làm |
| --- | --- |
| `POST /api/register` | Tạo tài khoản, trả mã phiên |
| `POST /api/login` | Đăng nhập, trả mã phiên |
| `POST /api/logout` | Huỷ phiên |
| `GET /api/me` | Kiểm tra phiên còn hạn |
| `GET /api/save`, `PUT /api/save` | Đọc, ghi bản lưu của tài khoản |

Mật khẩu băm bằng PBKDF2-SHA256, 10.000 vòng (`PBKDF2_ITER` trong `server/accounts.ts`), kèm muối riêng. Mỗi tài khoản lưu số vòng của chính nó (`iter`). Đo trên Workers ngày 13/12/2026 cho 2 đến 5 ms CPU, dưới trần 10 ms của gói miễn phí. Kho chỉ giữ mã băm sha256 của mã phiên, mã gốc chỉ trình duyệt giữ. Mỗi lần ghi, trình duyệt gửi kèm `base` là thời điểm của bản nó đã tải từ máy chủ. Nếu bản trên máy chủ đã khác mốc đó (thiết bị khác vừa lưu), lần ghi bị từ chối (409) để một thẻ trình duyệt mở từ lâu không ghi đè tiến trình mới. Bản gửi không kèm `base` thì so theo giờ như trước.

Trình duyệt giữ một bản sao ở khoá `mythicEmpires.save.v2.u.<tên>` để vào nhanh và chơi tiếp khi mất mạng. Khi đăng nhập, nếu bản trên máy chủ vẫn là bản máy này đã đồng bộ thì dùng bản trên máy; nếu thiết bị khác đã lưu sau đó thì dùng bản trên máy chủ, trừ khi máy này còn phần chơi chưa gửi: lúc đó trò chơi hỏi giữ bản nào, bản kia nằm ở khoá `<khoá lưu>.bak`. Khoá `<khoá lưu>.sent` ghi mốc các bản đã gửi, để phản hồi bị rớt không bị hiểu nhầm là thiết bị khác vừa lưu. Bản lưu lớn hơn 60 KB được nén gzip khi rời trang, vì trình duyệt giới hạn 64 KB cho lần gửi đó. Lần đầu chưa có mốc thì bản nào mới hơn được dùng. Thay đổi được gửi lên sau khoảng 4 giây, và gửi ngay khi rời trang.

### Tài khoản chuyển từ Netlify

Ngày 13/12/2026 hai tài khoản `Quananh12901` (cấp 12) và `mint` (cấp 5) được chép từ Netlify Blobs sang D1. Các tài khoản còn lại (dưới cấp 5 hoặc tài khoản thử) không được chuyển. Tài khoản đã chuyển đăng nhập một lần ở tab "Tài khoản cũ" bằng mã nhận dùng một lần, hạn 30 ngày. Kho chỉ giữ mã băm sha256 của mã nhận. Nhập mã xong, người chơi đặt mật khẩu mới.

`tools/migrate_to_d1.ts` là script chạy một lần để chuyển dữ liệu. Không chạy lại trên kho thật, vì nó đặt lại các tài khoản đã nhận. Trang Netlify cũ không bị xoá, nhưng không còn dùng.

**Cấp lại mã nhận khi mã hết hạn.** Sinh mã và mã băm của nó (in ra hai dòng: mã gửi cho người chơi, rồi mã băm):

```powershell
npx tsx -e "import {makeClaimCode,hashClaimCode} from './server/accounts.ts'; const c=makeClaimCode(); hashClaimCode(c).then(h=>console.log(c+'\n'+h))"
```

Rồi ghi mã băm (không ghi mã gốc) vào bản ghi người chơi. `<hạn>` là mốc mili giây, ví dụ `Date.now() + 30*24*3600*1000`:

```powershell
npx wrangler d1 execute mythic-db --remote --command "UPDATE kv SET value = json_set(value, '$.reset', json_object('codeHash', '<mã băm>', 'exp', <hạn>)) WHERE key = 'user/<tên viết thường>'"
```

Đã thử câu SQL này trên D1 cục bộ (`--local`). Không lưu mã gốc vào file nào.

### Chạy thử trên máy

Để thử đăng nhập với cơ sở dữ liệu D1 riêng trong `.wrangler/`, chạy lệnh tạo bảng ở lần đầu, sau đó khởi động máy chủ cục bộ.

```powershell
npx wrangler d1 migrations apply mythic-db --local
npm run cf:dev
```

Lệnh `npm run cf:dev` đóng gói game rồi chạy `wrangler pages dev` ở http://localhost:8788. Tài khoản trên trang đang phát hành không có trong cơ sở dữ liệu cục bộ.

`?dev&auth` bật đăng nhập trong chế độ nhà phát triển.

### Đăng lên Cloudflare

```powershell
npm run cf:deploy -- --project-name mythic-empires --branch main
```

Chạy trong thư mục gốc repo, sau khi đăng nhập một lần bằng `npx wrangler login`. Lệnh build rồi đăng cả thư mục `dist` và hàm `/api`. Dịch vụ miễn phí, không tốn tín dụng.

### Tướng độc quyền

Kael chỉ thuộc tài khoản `Quananh12901`. Danh sách nằm ở `src/config/exclusive.ts` (`HERO_OWNERS`, tên viết thường).

- **Máy chủ** (`server/accounts.ts`) là chỗ chặn thật. Bản lưu của tài khoản khác bị gỡ Kael cả khi gửi lên (`PUT /save`) lẫn khi tải về (`GET /save`). Vì vậy sửa bản lưu trong trình duyệt cũng không giữ được Kael.
- **Trò chơi** chỉ lọc để giao diện khớp với máy chủ. `setHeroViewer(tên)` được gọi ngay sau khi đăng nhập. Người chơi Long Tộc khác bắt đầu với Vân Long dẫn đầu.
- `?dev` không đăng nhập vẫn xem đủ tướng, vì bản lưu đó chỉ nằm trên máy.
- Luật phía máy chủ chỉ có hiệu lực sau khi đăng lại trang lên Cloudflare.

## Chế độ nhà phát triển

Mở http://localhost:5173/?dev. Chế độ này không cần đăng nhập và có đủ tướng của mọi phe. Một thanh cam ghi Chế độ nhà phát triển hiện ở phía trên màn hình máy tính, hoặc ở góc dưới bên phải trên điện thoại. Bấm vào thanh để mở bảng công cụ.

Lần đầu vào, game chép bản lưu thật sang khoá `mythicEmpires.save.v2.dev`. Từ đó mọi thay đổi chỉ ghi vào khoá này. Khoá `mythicEmpires.save.v2` của bản chơi thật không bị ghi.

Bảng công cụ có:

- Chọn công trình, kéo thanh cấp từ 1 đến 25, nút −1 và +1, nút I đến V để nhảy tới cấp đầu mỗi bậc.
- +1 có hiệu ứng: lên một cấp và chạy hiệu ứng tiến hóa nếu sang bậc mới. Ranh giới bậc tới đặt công trình ở cấp cuối của bậc hiện tại.
- Xem hiệu ứng: chạy lại hiệu ứng tiến hóa của bậc hiện tại.
- Đặt mọi công trình cùng một cấp, thêm tài nguyên, hoàn thành mọi việc, tua 1 giờ, thêm cấp người chơi, thêm câu đúng.
- Mục Tướng Kael: mở trình xem chuyển động, vào đấu trường, đặt cấp tướng 1, 10, 21, 41, 61, 81, 100, thêm 1.000 XP tướng.
- Mục của mỗi tướng khác: đặt cấp, cho dẫn đầu, rồi vào thẳng Đấu trường, Giữ làng hoặc Thú triều với tướng đó.
- Chép lại từ bản chơi thật, và Thoát để quay về chơi thường.

Phím `[` và `]` giảm, tăng cấp công trình đang chọn.

## Tướng Kael và đấu trường

### Đường dẫn chơi thử

| Địa chỉ | Dùng để |
| --- | --- |
| http://localhost:5173/ | Chơi thật, ghi vào bản lưu thật |
| http://localhost:5173/?dev | Chế độ nhà phát triển, ghi vào khoá riêng `mythicEmpires.save.v2.dev` |
| http://localhost:5173/?dev&lab | Mở thẳng trình xem chuyển động Kael |

### Cách chơi

- Kael có sẵn từ đầu, cấp 1, đứng ô đầu đội hình. Trả lời đúng một câu học tập cho 15 XP tướng (thêm 25% mỗi mức khó). XP đi qua `RewardService`, nên mã thưởng trùng không cộng hai lần.
- Nút Tướng, hoặc nút Mở Đại sảnh tướng trong bảng Đại sảnh anh hùng, mở Đại sảnh tướng. Bảng có chân dung theo bậc, cấp, XP, chỉ số, 8 kỹ năng kèm cấp mở, 5 bậc thức tỉnh, nút nâng cấp và đội hình 5 ô.
- Cấp tướng từ 1 đến 100, không liên quan cấp tối đa của công trình. Lên cấp tốn XP và vàng. Cấp 21, 41, 61, 81 là thức tỉnh: tốn thêm tri thức, cần Đại sảnh anh hùng đủ bậc, đổi chân dung và có hiệu ứng toàn màn hình. Năm bậc là Bán Long, Long Quyền, Long Vương, Long Thần, Thái Cổ Long Quyền.
- Mỗi bậc Đại sảnh anh hùng mở một ô đội hình. Một tướng chỉ đứng một ô. Đưa vào ô mới thì tướng rời ô cũ.
- Trong làng, tướng dẫn đầu đi dạo quanh Đại sảnh anh hùng (hoặc Nhà chính). Tướng đi vòng qua công trình, có bóng, vẽ trước hay sau công trình theo vị trí chân, không nhận chạm và không chiếm ô, nên không cản việc xây.
- Vào đấu trường bằng nút Vào đấu trường. Chạm vào vùng sáng bên trái để chọn chỗ thả, bấm Bắt đầu. Kael tự chạy tới và tự đánh thường. Người chơi bấm Bách Liệt Quyền (phím 1), Thiên Long Phá Giới (phím 2) và Bão Quyền (phím 3). Ở các trận trên sân làng là Q, W, E. Có thanh máu, năng lượng, hồi chiêu, x1 hoặc x2, bảng kết quả, Chơi lại và Về làng. Trận tập luyện không đổi dữ liệu vương quốc.

### Kỹ năng

| Cấp mở | Kỹ năng | Cách dùng |
| --- | --- | --- |
| 1 | Long Quyền | Đánh thường, thọc tay trái và đấm thẳng tay phải xen kẽ |
| 1 | Bách Liệt Quyền | Bấm để dùng (phím 1 ở Đấu trường, Q ở sân làng), hồi chiêu 5 giây, 13 đòn trong 2,5 giây. Địch còn cách một quãng thì Kael trượt tới ngay |
| 21 | Long Lân Hộ Thể | Tự bật khiên khi máu dưới 70% |
| 41 | Huyết Mạch Long Đế | Nội tại, mỗi đòn trúng thêm 2% sát thương, tối đa 15 tầng (đầy sau khoảng 5 giây). Quầng huyết khí và số sát thương đỏ dần theo tầng. Đủ tầng thì Long Huyết bùng phát: sóng đỏ, chữ "Huyết Mạch Thức Tỉnh", từ đó cú Long Quyền kết combo luôn chí mạng ×1,5 |
| 31 | Thiên Long Phá Giới | Bấm khi có 50 năng lượng, rồng vàng lao qua mọi đối thủ phía trước |
| 61 | Bão Quyền | Phím 3 (E ở sân làng), hồi chiêu 9 giây. Lao tới một kẻ địch, lướt quanh nó và đấm 8 cú từ 8 phía, lùi lại lấy đà rồi tung cú đấm nổ làm choáng 0,9 giây. Trong lúc lướt không trúng đòn |
| 81 | Long Mạch Tuần Hoàn | Nội tại. Mỗi đòn trúng giảm 0,2 giây hồi chiêu của Bách Liệt Quyền và Thiên Long Phá Giới (khi là rồng thì của Cuồng Long Loạn Vũ và Long Thần Truy Kích). Đòn của các chuỗi đấm và của Bão Quyền không tính. Huyết Mạch vừa đủ 15 tầng thì Bách Liệt Quyền hồi xong ngay (`SKILL_TUNING.longmach`) |
| 100 | Nguyên Thủy Long Hóa | Nội tại. Đánh trúng, bị đánh và hạ địch đều tích Long Huyết, đủ 100% thì bấm vào Kael để hóa [rồng](#dạng-rồng) |

### Dạng rồng

Kael phải đánh đủ 100% Long Huyết mới hóa rồng được. Khi đủ, người chơi chọn lúc hóa rồng (yêu cầu ngày 02/01/2027): chạm vào Kael trên sân, bấm nhãn "Bấm để hóa rồng" trên khung tướng, hoặc phím T. Không bấm thì Kael vẫn là người, kể cả khi bật Tự chiêu. Kael làm Phó tướng, Kael của máy và Kael ở Trí Chiến thì đủ là tự hóa. Huy hiệu Long Huyết trên khung tướng ghi đã tích bao nhiêu phần trăm. Một lần Bão Quyền trúng đủ tích được 52%. Khi là rồng, Kael to gấp 1,8 lần, thêm 70% sát thương, 50% phòng thủ, 45% tốc đánh, chạy nhanh hơn 25% và hồi máu bằng 5% sát thương gây ra. Cả bộ chiêu đổi theo:

| Thay cho | Chiêu | Cách dùng | Tác dụng |
| --- | --- | --- | --- |
| Long Quyền | Bá Long Trảo Quyền | Đánh thường | Hai tay đấm xen kẽ. Cú thứ 4 là cú đấm thẳng nặng, làm choáng |
| Bách Liệt Quyền | Cuồng Long Loạn Vũ | Phím 1, hồi 5 giây | Bấm là ra đòn ngay, địch ở xa cũng được. Chín cú đấm bay tới kẻ bị nhắm, khựng lại, rồi cú thứ mười nặng gấp 3,5 lần |
| Long Lân Hộ Thể | Long Bộ Tá Lực | Nội tại | 60% cơ hội gạt mỗi đòn đánh tới, mỗi lần gạt phản ngay một cú đấm |
| Huyết Mạch Long Đế | Dã Long Huyết | Nội tại | Máu càng thấp đánh càng nhanh. Dưới 30% máu thì không bị khống chế và hút máu 15% |
| Thiên Long Phá Giới | Long Thần Truy Kích | Phím 2, 50 năng lượng, hồi 8 giây | Bứt tốc tới đấm một cú rồi đổi chỗ, tất cả 10 cú. Mỗi cú gài một vết ám kình, cuối chiêu mọi vết nổ cùng lúc, luôn chí mạng, choáng 2 giây |
| Bão Quyền | Pháp Tướng Quyền | Phím 3 | Kael khổng lồ bằng lửa hiện ra, đấm luân phiên hai tay từ 8 tới 16 cú xuống khắp sân, rồi nhập vào Kael lao xuống nổ một vòng lửa. Xong chiêu thì Kael trở về hình người |

- **Không có giới hạn giờ** (chủ game yêu cầu ngày 02/01/2027). Kael là rồng cho tới khi người chơi bấm Pháp Tướng Quyền, khi gục hoặc khi hết trận. Bật Tự chiêu thì máy cũng không bấm chiêu này thay người chơi.
- Kael làm Phó tướng chỉ tung Pháp Tướng Quyền khi đòn đó hạ được kẻ địch cuối cùng của trận.
- Hóa rồng xong phải chờ 2,5 giây mới bấm được Pháp Tướng Quyền, để người đang bấm dồn Bão Quyền không mất luôn dạng rồng. Về hình người thì Bão Quyền chờ 4 giây.
- Lúc là rồng đánh trúng càng nhiều thì Pháp Tướng Quyền càng nhiều cú đấm.
- Trí Chiến chỉ có vài lượt nên tích Long Huyết nhanh gấp đôi.
- Long Hóa không phải bậc tiến hóa thứ sáu. Sức của Kael được chủ game duyệt ngày 01/01/2027: đừng hạ xuống.
- Số liệu ở `src/config/kael.ts` (`KAEL`) và `SKILL_TUNING` trong `heroes.ts`. Chiêu ở `src/battle/heroes/kael/{arenaForm,defenseForm}.ts`, hình ở `formVfx.ts`, tiếng ở `cueSound.ts`. Tư thế của dạng rồng ở `src/heroes/dragonMoves.ts`, của Bão Quyền ở `src/heroes/bloodMoves.ts`. Huy hiệu Long Huyết ở `src/ui/battle/bloodBar.ts`.
- Kiểm thử ở `tests/kaelBlood.test.ts` và `tests/kaelDragon.test.ts`. Biểu tượng cắt bằng `npm run kael-dragon` và `python tools/cut_skill_art.py`.

Thông số cân bằng nằm trong `src/config/heroes.ts` (`SKILL_TUNING`, tăng trưởng chỉ số, chi phí cấp) và `src/heroes/combo.ts` (`COMBO_CONFIG`). Đây là giả định ban đầu, chưa cân bằng qua chơi thật.

Chỉ số gốc của Kael (13/12/2026): công 72, nhịp đánh 0,72 giây, tốc chạy 175, tầm đánh 84. Trước đó nhịp 0,9 giây, tốc chạy 150, tầm 74 làm Kael chậm nhất và yếu nhất ở cấp 1 đến 9. Công hạ từ 80 xuống 72, còn hệ số đòn thường tăng lên 1,05 (thọc trái) và 1,2 (đấm phải). Nhờ vậy cấp 1 đạt khoảng 99 sát thương mỗi giây, ngang nhóm giữa. Từ cấp 10 trở lên sát thương gần như không đổi, vì Bách Liệt Quyền giữ nguyên.

### Nhịp combo Bách Liệt Quyền

Mốc tính bằng ms mô phỏng, đọc từ `COMBO_CONFIG`.

| Thời điểm | Pha | Nội dung |
| --- | --- | --- |
| 0 đến 200 | Thọc trái | Đòn 1 trúng ở 110 ms |
| 200 đến 400 | Đấm thẳng phải | Đòn 2 trúng ở 320 ms |
| 400 đến 1400 | Liên hoàn | 10 đòn trái phải xen kẽ, mỗi nhịp ngắn dần từ 130 ms xuống 80 ms |
| 1400 đến 1800 | Tụ lực | Quầng sáng lớn dần ở nắm tay sau |
| 1800 đến 2100 | Long Quyền | Đòn 13 trúng ở 1880 ms, khựng 80 ms, đầu rồng, xung kích, bụi đá, âm trầm, rung nhẹ |
| 2100 đến 2500 | Dư chấn | Vòng đất lan ra, thu thế |

Mỗi đòn là một sự kiện riêng trong `BattleSim`, sát thương tính đúng một lần. Mô phỏng chạy bước cố định 10 ms nên x1 và x2 cho cùng kết quả khi khung hình rơi. Rời trận hoặc hết trận thì mọi đòn còn chờ bị huỷ. Tùy chọn trong trận (nút bánh răng) tắt âm thanh, tắt rung, giảm hiệu ứng. Máy đặt chế độ giảm chuyển động thì hiệu ứng tự giảm.

Trong trận, các đòn liên hoàn cộng dồn vào bảng đếm trên đầu Kael (số đòn và tổng sát thương). Chỉ cú Long Quyền và tuyệt kỹ bung số lớn riêng.

### Trình xem chuyển động (chỉ ?dev)

Mở bằng `?dev&lab`, hoặc nút Trình xem chuyển động trong bảng nhà phát triển. Có chọn hình thái I đến V và Long Hóa, hướng, tốc độ 0,25x đến 2x, dừng, lùi và tới từng khung, thanh thời gian kéo được, số đòn, tay đánh, mốc sát thương, Xem ngay cấp 100 và Bật hoặc tắt Long Hóa (bấm lần nữa để trở về). Phím cách để dừng, mũi tên trái phải để bước khung.

### Khung hình

`tools/extract_kael.py` cắt tranh trong `assets-src/Kael/Kael/` thành WebP nền trong suốt trong `public/assets/heroes/kael/`, neo ở điểm giữa hai chân, cùng tỉ lệ cho mọi tấm.

- Mỗi hình thái có tấm chuyển động riêng: `motion1.png` đến `motion5.png` cho bậc I đến V, `motionDragon.png` cho Long Hóa. Mỗi tấm 4 cột × 3 hàng: đứng chờ, chạy, đánh (tụ lực, thọc trái, đấm thẳng phải, thủ thế). Mọi tấm dùng chung tỉ lệ của `motion5.png`, nên các bậc cao bằng nhau và chân đứng cùng một mặt đất.
- Đấm thẳng phải (`crossRm`) lấy từ khung thứ ba của hàng đánh. Vai của bậc I đến IV suy ra từ bậc V, vì các tấm cùng bố cục.
- Giữa hai cú đấm có khung thủ thế trung gian. Nhân vật luôn là một lớp hình đặc, không trộn mờ hai thân.
- `forms.png` chỉ còn dùng cho ảnh đứng ở Đại sảnh. Từ `combo.png` trận đấu chỉ còn dùng đầu rồng (`dragonfx`) cho Long Quyền và Thiên Long Phá Giới. Bốn tư thế đánh cũ vẫn được cắt ra để dự phòng.
- Hiệu ứng vệt tay, tụ lực, đầu rồng, xung kích và đá vụn vẽ trên lớp riêng (`FightFx`).

### Kết quả kiểm tra thật (05/12/2026)

- `npm run typecheck`, `npm test` (64 kiểm thử), `npm run build` đều qua.
- Trên Chrome 1280×800 ở `?dev`: chụp combo ở 330, 700, 1100, 1620, 1890, 1960, 2250 ms. Tay phải xoay vai và tay trái thọc thẳng thay nhau, tụ lực có quầng sáng, Long Quyền nổ đúng 1880 ms. Đo x1 được 1,00 và x2 được 2,00 lần đồng hồ game ở 60 khung mỗi giây.
- Long Hóa: to gấp 1,8 lần, đếm 15 giây, hồi máu hiện số xanh. Thiên Long Phá Giới trúng cả 3 đối thủ. Trận thắng, bảng kết quả, Về làng hoạt động. Khoá `mythicEmpires.save.v2` không đổi sau cả buổi thử.
- Đại sảnh: nâng cấp, thức tỉnh cấp 21, 41, 61 có hiệu ứng, đội hình hiển thị đúng.
- Kael đi dạo quanh Nhà chính, đứng trước bậc thang đúng thứ tự vẽ.
- Tấm chuyển động bậc I đến IV (cùng ngày, bản sau): cắt ra 114 khung, nền tối và nền sáng đều sạch viền, chân cùng mặt đất. Trình xem ở 330, 700, 1620, 1890 ms chọn đúng đấm thẳng phải, thọc trái, tụ lực, Long Quyền cho cả 4 bậc. Trận ở cấp 21 và 41 dùng đủ khung đứng chờ, chạy, đánh của bậc II và III. Kael đi dạo trong làng dùng khung chạy thật của bậc I và IV.
- Cỡ điện thoại 375×812: Đại sảnh vừa màn hình, đấu trường thu hẹp tầm nhìn còn 640 đơn vị và camera đi theo trận, chọn chỗ thả bằng chạm hoạt động, trình xem chuyển động mở được.

### Chưa kiểm tra được

- Điện thoại thật, cảm ứng nhiều ngón và hiệu năng trên máy yếu. Đã thử bằng trình duyệt máy tính giả lập cỡ màn hình.
- Âm thanh: chỉ kiểm tra là không lỗi, chưa nghe thử chất lượng tiếng.
- Cân bằng: chưa chơi đủ để chốt XP, chi phí và sức mạnh đối thủ.
- Bậc I đến IV với tấm chuyển động mới: đã xem khung tĩnh trong trình xem và trận thật ở cấp 21, 41. Chưa xem kỹ ở 0,25x cho từng bậc.

## Tướng Tôn Ngộ Không

Tề Thiên Đại Thánh. Độ hiếm Thần Thoại, vai trò đấu sĩ cơ động, nền văn minh Hoa Quả Sơn. Tính cách ngông cuồng, tinh nghịch, nhanh nhẹn. Cấp tối đa 100.

| Cấp | Bậc |
| --- | --- |
| 1 đến 20 | I. Thạch Hầu |
| 21 đến 40 | II. Mỹ Hầu Vương |
| 41 đến 60 | III. Tề Thiên Đại Thánh |
| 61 đến 80 | IV. Đại Thánh Náo Thiên Cung |
| 81 đến 100 | V. Đấu Chiến Thắng Phật |

Cả 5 bậc đều có tranh chuyển động riêng: Thạch Hầu mình trần quấn da báo, Mỹ Hầu Vương áo nâu khăn đỏ, Tề Thiên Đại Thánh giáp vàng, Đại Thánh Náo Thiên Cung giáp đỏ áo choàng, Đấu Chiến Thắng Phật áo trắng vàng có hào quang. Đấu trường, làng, Đại sảnh và trình xem đổi tranh theo cấp hiện tại.

### Kỹ năng

Thông số nằm trong `src/config/wukong.ts` (`WUKONG_TUNING`). Mô tả và cấp mở nằm trong `src/config/heroes.ts`.

| Cấp mở | Kỹ năng | Loại | Cách hoạt động |
| --- | --- | --- | --- |
| 1 | Thần Hầu | Đánh thường | Vụt gậy Như Ý, trúng ở khung thứ ba của hàng đánh |
| 10 | Cân Đẩu Vân | Di chuyển, tự động | Đối thủ xa hơn 210 đơn vị thì cưỡi mây lao tới, đáp xuống đánh 1,3 lần. Hồi 6 giây |
| 21 | Hỏa Nhãn Kim Tinh | Nội tại | Thêm 20% sát thương lên đối thủ bóng, 15% cơ hội chí mạng gấp 1,8 |
| 41 | Thất Thập Nhị Biến | Tự động | Xoay gậy 4 nhịp quanh mình rồi nện đất. Né mọi đòn trong lúc xoay. Hồi 9 giây |
| 1 | Phân Thân Thuật | Chủ động, 50 năng lượng | Gọi 5 phân thân đánh cùng trong 8 giây. Hồi 14 giây |
| 100 | Đại Náo Thiên Cung | Tuyệt kỹ, 100 năng lượng | Mây vàng, chữ tuyệt kỹ, 3 phân thân trong 12 giây, gậy khổng lồ giáng lên mọi đối thủ (gấp 3 lần) |

Phân thân không bị nhắm tới, đánh bằng 50% tấn công của Ngộ Không, có hào quang vàng và tan thành khói vàng khi hết giờ. Sát thương của phân thân tính cho Ngộ Không, nhưng không cộng năng lượng.

### Khung hình

Mỗi bậc một tấm 12 tư thế (4 cột × 3 hàng, ô 320×320): bậc I đến IV là `public/assets/heroes/wukong/sheet_t<bậc>.webp`, bậc V là `public/assets/hero-art/celestial.webp`. Hàng 1 đứng chờ, hàng 2 chạy, hàng 3 là giơ gậy, đâm, chỉ tay, giáng gậy. Mọi bậc cùng tư thế, cùng cỡ xương, cùng điểm đặt chân (144, 275), chỉ khác trang phục. `POSES` trong `src/heroes/wukongArt.ts` nối từng khung động tác với một tư thế.

Bậc I đến IV cắt từ `assets-src/heroes/gemini/wukong_t<bậc>.png` bằng `python tools/cut_gemini_heroes.py`. `npm run wukong` vẫn cắt ảnh đại diện và biểu tượng kỹ năng từ tấm cũ; 24 khung lẻ trong `t<bậc>/` và `wukongFrames.json` do lệnh này ghi ra thì game không còn dùng.

- Thời gian từng khung đặt trong `WUKONG_ANIMS`. Đứng chờ và chạy bắt đầu lại từ khung 0 mỗi lần đổi trạng thái.
- Nhân vật là một lớp hình đặc, không trộn hai khung. Hiệu ứng (khói, vệt mây, lốc vàng, mây vàng, chữ tuyệt kỹ) vẽ trên lớp riêng (`FightFx`, `WukongPerformer`).

### Trình xem (chỉ ?dev)

Nút Trình xem Ngộ Không trong bảng nhà phát triển, hoặc nút Ngộ Không trong mục Tướng của trình xem Kael. Có chọn bậc I đến V, hướng, tốc độ 0,25x đến 2x, 7 động tác, lùi và tới từng khung, ±1/60 giây, thanh thời gian chia theo khung và mốc sát thương.

### Khung chưa đạt

Do tranh gốc, không sửa được bằng cách cắt:

- Bậc III `cloud1`: mũi giày chạm mép trên ô trong tranh gốc, nên mũi giày bị mờ nhẹ.
- Bậc II `ultimate1`, `ultimate2`: mây của hai khung chạm nhau ở đường biên cột, nên phải chia theo đường biên. Đã làm mờ dần chỗ chia, nhưng mây vẫn hết hơi sớm ở mép.
- Mọi bậc, `ultimate2`: đây là khung bay, đáy mây thấp hơn mặt đất của hàng khoảng 20 px.
- Bậc II, IV, V: phóng từ bản 750 × 1125, nên hơi mờ hơn bậc I và III khi xem to trong trình xem. Ở đấu trường và làng khó nhận ra.
- Ảnh đại diện và biểu tượng kỹ năng được cắt từ tấm chuyển động, chưa phải tranh vẽ riêng.

### Kết quả kiểm tra thật (05/12/2026)

- `npm run typecheck`, `npm test` (88 kiểm thử, 18 cho Ngộ Không), `npm run build` đều qua.
- 5 bậc (bản sau, cùng ngày): ảnh kiểm tra nền tối và nền sáng của cả 120 khung sạch viền, không còn mảnh của khung bên cạnh ở mép ô. Trình xem tua từng 1/60 giây qua 7 động tác × 2 hướng × 3 tốc độ cho từng bậc: đúng bộ tranh, tỉ lệ 0,84 cho mọi bậc, chân không trượt ngang. Ảnh chụp đánh gậy và Cân Đẩu Vân của 5 bậc cùng cỡ, cùng mặt đất. Đấu trường cấp 21 dùng bậc II, cấp 61 dùng bậc IV. Làng và Đại sảnh đổi tranh theo cấp. Đại sảnh và trình xem bậc I ở 375×812 hiển thị đúng.
- Trình xem: tua từng 1/60 giây qua cả 7 động tác, 2 hướng, 3 tốc độ 0,25x, 1x, 2x. Thứ tự khung đúng, tỉ lệ không đổi (0,84), lật hướng đúng, chân không trượt ngang. Độ cao mây đổi tối đa 5 px mỗi khung ở 1x.
- Đấu trường cấp 100 ở 1366×800 và 375×812: Cân Đẩu Vân, đánh gậy, xoay gậy có chữ Né, Đại Náo Thiên Cung gọi 3 phân thân 12 giây, gậy khổng lồ hạ một đối thủ, chữ chí mạng hiện.
- Đại sảnh: chọn Kael hoặc Ngộ Không, thẻ độ hiếm, vai trò, phe, tính cách, nút dẫn đầu.
- Làng: tướng dẫn đầu đi dạo. Ngộ Không dùng khung đứng chờ và chạy thật.
- Kael: trận, trình xem và đại sảnh vẫn chạy như trước. Bản lưu cũ có thêm Ngộ Không cấp 1, cấp và đội hình của Kael giữ nguyên. Khoá `mythicEmpires.save.v2` không đổi sau buổi thử.
- Sửa sau khi xem ảnh chụp: chữ chí mạng bị cắt ở mép màn hình, nhãn nút nhỏ ở điện thoại xuống dòng và bị số hồi chiêu đè, màn thức tỉnh ghi "ngoại hình mới" khi bậc chưa có tranh, đại sảnh luôn mở ở Kael.

### Chưa kiểm tra được

- Trên trình duyệt đã vào trận ở cấp 21, 61 và 100. Cấp 10 và 41 mới có kiểm thử Vitest.
- Bậc I và V trong trận thật: đã xem trong trình xem, chưa đánh một trận ở cấp 1 đến 20 hoặc 81 đến 99.
- Đội hình nhiều tướng: hiện mới mở 1 ô, nên chưa thấy hai tướng cùng đi dạo trong làng.
- Điện thoại thật và âm thanh, giống Kael.

## Tướng Diệp Phàm (Thánh Địa Hoang Cổ)

Tu sĩ luyện Hoang Cổ Thánh Thể, đánh tay không. Thiết kế gốc, không sao chép nhân vật phim. Cấu hình ở `src/config/diepham.ts`, logic trận ở `BattleSim.ts` (`startDiepham*`), khung hình ở `HeroSheetRig.ts`, hiệu ứng ở `ArenaScene.ts`. Kiểm thử ở `tests/hoangco.test.ts`.

| Bậc | Cấp | Tên |
| --- | --- | --- |
| I | 1 | Phàm Thể |
| II | 21 | Khổ Hải |
| III | 41 | Thánh Thể Tiểu Thành |
| IV | 61 | Thánh Thể Đại Thành |
| V | 81 | Hoang Cổ Thánh Thể (cởi trần, gân vàng) |

### Kỹ năng

| Cấp | Kỹ năng | Phím | Tác dụng |
| --- | --- | --- | --- |
| 1 | Thánh Thể Quyền | đánh thường | Chuỗi 3 đòn: tay trái, tay phải, đòn thứ 3 lùi lấy đà, bật lên lao tới đấm mạnh và đẩy lùi |
| 1 | Hành Tự Bí | 1 | Lướt xuyên hàng địch, đánh mọi kẻ trên đường đi. Bấm lại trong 2 giây sau khi lướt để lướt thêm lần nữa, rồi mới hồi chiêu 5 giây (tính từ lần lướt đầu) |
| 21 | Khí Huyết Như Long | nội tại | Dưới 50% máu thì hút máu theo sát thương gây ra |
| 31 | Lục Đạo Luân Hồi Quyền | 2 | 6 cú đấm kèm xoáy nhỏ, cú cuối thành luân bàn lớn hất tung và làm choáng 1,5 giây. Hồi 6,5 giây |
| 61 | Kim Huyết Bất Diệt | nội tại | Mỗi trận hồi sinh một lần với 30% máu |
| 81 | Hoang Cổ Thánh Thể Hiển Hóa | 3 (công tắc) | Đứng lặng khoảng 1 giây, bóng thánh nhân hiện ra, rồi biến hình: to ×1.4, +60% sát thương, +40% phòng thủ. Tốn 2 năng lượng mỗi 3 giây; trong lúc biến hình không hồi năng lượng (cả tự hồi, đánh trúng, trúng đòn lẫn chiêu). Hết năng lượng thì tự trở về, dưới 1 năng lượng thì không bật được. Bấm phím 3 lần nữa để trở về (chờ 1,5 giây giữa hai lần bấm). Hết trận tự trở về |

Khi đang ở dạng Thánh Thể, thanh kỹ năng đổi sang bộ chiêu riêng (tấm `saint_skills.webp`):

| Phím | Chiêu | Mô tả |
|---|---|---|
| đánh thường | Thánh Quyền Băng Thiên | Mỗi cú đấm phóng sóng vàng bay về trước, trúng mọi địch trên đường |
| 1 | Thánh Hư Đạp Bộ | Bật cao rồi dậm xuống chỗ đông địch nhất, hố vàng gây sát thương và choáng 1,2 giây |
| 2 | Lục Đạo Thánh Quyền Lâm | Gọi 7 nắm đấm vàng khổng lồ lần lượt rơi xuống phía địch, mỗi nắm gây sát thương vùng |
| 3 | Trở về hình người | Hào quang tan, trở lại hình người |

### Tranh

Tất cả tranh vẽ bằng Gemini bản web, gốc ở `assets-src/hoangco/` (`gemini/`, `ui/`, `vfx/`, `buildings/`, `troops/`). Chạy `npm run diepham` để cắt lại. Hàng đánh của 5 tấm bậc: khung 8 đấm trái, 9 đấm phải, 10 lùi lấy đà, 11 bật lên lao tới đấm.

## Tướng Vân Long (Long Tộc)

Rồng phương Đông thứ hai của Long Tộc, lớn dần qua 5 bậc: Ấu Long, Tiểu Long, Thủy Long, Lôi Long, Thần Long. Đánh tầm xa bằng tia nước. Cấu hình ở `src/config/vanlong.ts`, logic trận ở `BattleSim.ts` (`startVanlong*`), hiệu ứng ở `ArenaScene.ts` (`vanlongHitFx`, `playHeroSkillFx`). Kiểm thử ở `tests/vanlong.test.ts`.

| Cấp mở | Chiêu | Loại | Tác dụng |
| --- | --- | --- | --- |
| 1 | Thủy Tức | Đánh thường | Phun tia nước tầm xa (tầm 300) |
| 1 | Thủy Long Quyển | Phím 1 | Vòi rồng nước dựng trước mặt, 6 nhịp sát thương, kéo đối thủ về phía rồng nhưng không sát hơn 90 px |
| 21 | Long Châu Lôi Kích | Phím 2 | Mỗi đòn trúng nạp một tầng ngọc (tối đa 10). Phóng sét nảy qua tối đa 6 đối thủ, mạnh theo số ngọc, bắn xong ngọc về 0 |
| 41 | Vân Long Hộ Thể | Tự động | Máu dưới 60% thì mây bọc thân thành khiên 20% máu tối đa |
| 61 | Cửu Thiên Lôi Vũ | Phím 3, 50 năng lượng | 7 đợt sấm trút xuống mọi đối thủ trên sân, đợt cuối làm choáng 1 giây |
| 81 | Thần Long Chi Uy | Nội tại | Đòn nước làm đối thủ ướt 4 giây; sét đánh vào đối thủ ướt mạnh thêm 30% |

Tranh mọi bậc vẽ cùng cỡ, nên code nhân thêm hệ số lớn dần `VANLONG_TUNING.growByTier` (0,62 tới 1,42) ở đấu trường, làng và Bảo vệ thành. Độ rộng thân khi va chạm dùng số riêng `bodyByTier`. Trong Bảo vệ thành, Vân Long làm tướng thống lĩnh như các tướng khác và mở trận bằng tia nước từ xa.

## Năm tướng một bộ hình

Bản 0.17.0 thêm cho mỗi nền văn minh một tướng. Mỗi tướng chỉ có một bộ hình, dùng cho cả năm bậc tiến hóa. Lên bậc vẫn tăng chỉ số và mở chiêu.

Chọn nền văn minh không được tặng tướng nào trong năm tướng này. Người chơi gom mảnh hoặc quay trúng ở [Giếng Ước](#giếng-ước-và-chợ-đổi).

| Tướng | Nền văn minh | Vai trò | Độ hiếm | Mảnh để mở |
| --- | --- | --- | --- | --- |
| Ngưu Ma Vương | Hoa Quả Sơn | Đỡ đòn | Sử thi | 50 |
| Nhai Tí | Long Tộc | Sát thủ | Huyền thoại | 80 |
| Gia Cát Lượng | Tam Quốc | Quân sư khống chế | Huyền thoại | 80 |
| Hằng Nga | Nguyệt Tộc | Hồi máu, hỗ trợ | Sử thi | 50 |
| Thanh Sương | Thánh Địa Hoang Cổ | Xạ thủ ngự kiếm | Hiếm | 30 |

Mốc mở chiêu giống nhau: đánh thường và chiêu 1 có từ cấp 1, chiêu 2 ở cấp 21, khiên tự bật ở cấp 41, tuyệt kỹ ở cấp 61, nội tại ở cấp 81 và 100.

| | Ngưu Ma Vương | Nhai Tí | Gia Cát Lượng | Hằng Nga | Thanh Sương |
| --- | --- | --- | --- | --- | --- |
| Đánh thường | Hỗn Thiết Côn: quét côn, trúng cả kẻ đứng sát mục tiêu | Song Nhận: chém hai dao, 22% chí mạng | Vũ Phiến: bắn lưỡi gió từ xa | Lụa Trăng: quất lụa từ xa, hồi 1% máu cho đồng đội yếu nhất | Phi Kiếm: phóng kiếm từ xa, gom Kiếm Ý để đánh nhanh hơn |
| Phím 1 | Man Ngưu Xung Trận: húc và đẩy kẻ địch đi theo, choáng 0,7 giây | Ảnh Tập: hiện ra sau lưng, luôn chí mạng; hạ gục thì hồi máu và dùng lại ngay | Mượn Gió Đông: thổi lùi và làm chậm | Ánh Trăng Rằm: sát thương một vùng, cả đội hồi 4,5% máu | Ngự Kiếm Hồi Phong: nhảy lùi, phóng 3 kiếm làm chậm |
| Phím 2 | Bình Thiên Hống: ép kẻ địch quay sang đánh mình, giảm 35% sát thương nhận vào | Liên Ảnh Trảm: lướt 5 lần giữa đám địch, không trúng đòn lúc lướt | Bát Trận Đồ: trói chân 1,6 giây, sát thương theo nhịp trong 4 giây | Thỏ Ngọc Giã Thuốc: hồi máu 3 nhịp, phủ khiên và tăng 25% sát thương cả đội | Kiếm Triều: dòng kiếm bay đi rồi bay về, tiêu hết Kiếm Ý |
| Tự bật khi máu thấp | Thiết Ngưu Giáp: khiên 24% máu | Ẩn Nanh: tàng hình 1,4 giây, khiên 20% máu | Không Thành Kế: khiên 24% máu, kẻ đứng gần ngừng đánh 1,8 giây | Nghê Thường Vũ Y: khiên 20% máu | Kiếm Cương Hộ Thể: khiên 20% máu |
| Phím 3, 50 năng lượng | Bạch Ngưu Pháp Tướng: trâu trắng dậm đất ba lần | Nhai Tí Tất Báo: cắn một mục tiêu, nặng gấp đôi khi mục tiêu cạn máu | Thất Tinh Đăng: bảy ngọn đèn gọi sao rơi và chặn đòn chí tử | Linh Dược Trường Sinh: hồi 14% máu cả đội, gọi một Phó tướng đứng dậy | Vạn Kiếm Quy Tông: 12 đợt mưa kiếm, kết bằng một cự kiếm |
| Nội tại cấp 81 | Mình Đồng Da Trâu: càng bị vây càng ít đau | Thù Ấn: thêm 25% sát thương lên kẻ đã đánh trúng mình | Liên Hoàn Kế: thêm 25% sát thương lên kẻ bị khống chế | Hương Quế Cung Hằng: hồi thêm 30% cho người dưới nửa máu | Song Kiếm Hợp Bích: cứ 3 đòn thường thêm một kiếm |
| Nội tại cấp 100 | Bình Thiên Đại Thánh: trúng 10 đòn thì dậm nứt đất | Khát Máu: thêm 12% chí mạng, chí mạng thì hồi máu | Cẩm Nang Diệu Kế: dùng một chiêu thì các chiêu khác hồi nhanh hơn 1 giây | Trăng Tròn Viên Mãn: máu hồi thừa thành khiên | Kiếm Tâm Thông Minh: Kiếm Ý đầy thì kiếm xuyên qua hàng địch |

**Sức mạnh đo bằng mô phỏng ngày 26/12/2026**, trước khi Tháp chuyển sang sân trống và Phó tướng đánh đủ sức. Đấu tay đôi với bảy tướng cũ ở cấp 35, 55, 75, 100, máy tự ra chiêu. Tháp thử thách: số tầng qua được trong 40 tầng thử, đi một mình và đi làm Phó tướng.

| Tướng | Thắng tay đôi | Tháp, một mình | Tháp, làm Phó tướng |
| --- | --- | --- | --- |
| Nhai Tí | 71% | 19 | 11 |
| Ngưu Ma Vương | 61% | 17 | 12 |
| Gia Cát Lượng | 61% | 15 | 20 |
| Hằng Nga | 43% | 26 | 25 |
| Thanh Sương | 14% | 17 | 13 |

Hằng Nga đánh tay đôi yếu nhưng đi tháp xa nhất nhờ hồi máu. Thanh Sương thua khi bị áp sát, nên xếp cùng một tướng đỡ đòn.

- Số liệu ở `src/config/{nguumavuong,nhaiti,giacatluong,hangnga,thanhsuong}.ts`. Mô tả chiêu trong `heroes.ts` đọc số từ các tệp này, nên sửa số là chữ đổi theo.
- Chiêu ở `src/battle/heroes/<mã tướng>/{arena,defense}.ts`. Bước chung khi tung chiêu (ngắm, choáng, làm chậm, trói chân, khiên) ở `arenaCast.ts` và `defenseCast.ts`. Hồi máu, hồi sinh, đẩy lùi và ép đánh mình ở `src/battle/{arena,defense}/aid.ts`.
- Tranh gốc ở `assets-src/heroes/{gemini,full,icons}/`. Cắt bằng `python tools/cut_gemini_heroes.py`, `python tools/cut_hero_icons.py` và `python tools/cut_sheets.py heroes`.
- Kiểm thử ở `tests/newHeroes.test.ts`.

**Thêm một tướng một bộ hình:** thêm mã vào `ONE_LOOK_IDS` trong `src/config/heroArt.ts` và ghi `rank` (độ hiếm từ 1 tới 5) trong `src/config/heroes.ts`. Số mảnh, nhãn độ hiếm và thẻ Thức tỉnh tự theo hai chỗ này. Thêm `wishOnly` thì tướng phải quay ở Giếng Ước, rương nào cũng có mảnh. Thêm `gachaOnly` thì tướng không có mảnh, chỉ ra trọn ở Rương Vàng.

## Dương Tiễn

Nhị Lang Thần, độ hiếm cố định Thần thoại (`rank: 5`). Tướng này không thuộc nền văn minh nào: `civ: 'hoangco'` chỉ để xếp nhóm ở Đại sảnh và chọn loại lính đi theo. Muốn có Dương Tiễn thì phải quay Rương Vàng ở [Giếng Ước](#giếng-ước-và-chợ-đổi). Tướng dùng một bộ hình cho cả năm bậc.

**Ngoại hình.** Chủ game muốn tướng này không giống tướng nào khác. Tóc, giáp và mũ chia đôi theo chiều dọc, nửa đen nửa trắng bạc, thêm một cánh đen và một cánh trắng. Hao Thiên Khuyển chạy theo sau ở mọi trận. Con chó không trúng đòn, ẩn đi khi bật Giảm hiệu ứng, và chỉ ra đòn trong tuyệt kỹ của Pháp Tướng.

| Cấp | Chiêu | Cách dùng | Tác dụng |
| --- | --- | --- | --- |
| 1 | Tam Tiêm Đao | Đánh thường | Đâm xuyên, kẻ đứng sau chịu 50% sát thương |
| 1 | Hóa Ưng | Phím 1, hồi 6 giây | Hóa chim ưng bay lên rồi bổ xuống cả một vùng, làm choáng 0,8 giây. Đang bay thì không trúng đòn |
| 21 | Phách Sơn | Phím 2, hồi 8 giây | Búa bổ nứt đất thành một đường dài, đường nứt bùng lên lần nữa. Choáng 0,9 giây, làm chậm 2,5 giây |
| 41 | Bát Cửu Huyền Công | Tự bật khi máu dưới 60% | Gỡ khống chế, hồi 6% máu, khiên 22% máu trong 6 giây |
| 61 | Khai Thiên Nhãn | Phím 3, 50 năng lượng | Trận dừng hình. Con mắt thứ ba mở ra trên trời, quét tia sáng qua mọi kẻ địch rồi khép lại thành một nhát chém ngang sân. Choáng 1,3 giây, không né và không gạt được |
| 81 | Thần Nhãn Thấu Thị | Nội tại | Cứ 6 đòn trúng thì mắt phóng một tia xuyên 60% phòng thủ. Địch không gạt được Hóa Ưng và Phách Sơn nữa |
| 100 | Pháp Thiên Tượng Địa | Nội tại | Dùng xong Khai Thiên Nhãn thì hóa [Pháp Tướng](#pháp-tướng) trong 20 giây: to gấp 2, đánh xa hơn 45%, nhanh hơn 20%, thêm 35% sát thương, đổi sang bộ chiêu và nội tại riêng |

**Sức ở cấp 100**, đo bằng 60 trận tay đôi ở Đấu trường với mỗi tướng, máy tự ra chiêu (02/01/2027):

| | Thắng Kael | Thắng La Hầu | Thắng Dương Tiễn | Thắng Diệp Phàm | Mười tướng còn lại |
| --- | --- | --- | --- | --- | --- |
| Kael | | 100% | 100% | 100% | 100% |
| La Hầu | 2% | | 70% | 88% | 100% |
| Dương Tiễn | 0% | 25% | | 100% | 100% |

Bản 0.18.0 cân Dương Tiễn ngang Kael. Ngày 01/01/2027 Kael đổi sang bộ chiêu mới và mạnh hơn hẳn. Ngày 02/01/2027 chủ game chốt giữ nguyên sức của cả ba tướng.

### Pháp Tướng

Dạng biến hình của Dương Tiễn, làm giống Long Hóa của Kael: tranh, chân dung, ba nút chiêu, đánh thường và nội tại đều đổi. Khổng lồ này có sáu cánh, đeo mặt nạ nanh và cao gấp 2 hình người.

| Thay cho | Chiêu | Cách dùng | Tác dụng |
| --- | --- | --- | --- |
| Tam Tiêm Đao | Hoành Tảo Thiên Quân | Đánh thường | Quét đao trúng mọi kẻ địch trước mặt. Cú thứ ba bổ từ trên xuống, nện sóng quanh mục tiêu |
| Hóa Ưng | Thiên La Địa Võng | Phím 1, hồi 6,5 giây | Xích khóa mọi kẻ địch phía trước rồi giật cả đám về, choáng 1,1 giây. Boss trúng đòn nhưng không bị kéo |
| Phách Sơn | Di Sơn Trấn Yêu | Phím 2, hồi 9 giây | Nhổ một ngọn núi úp lên đám địch. Choáng 1,3 giây, làm chậm 2,5 giây |
| Khai Thiên Nhãn | Thiên Cẩu Thực Nhật | Phím 3, 50 năng lượng | Trận dừng hình. Hao Thiên Khuyển hóa khổng lồ nuốt mặt trời, trời tối đen, rồi hai hàm răng khép ngang sân. Choáng 1,5 giây, không né và không gạt được. Quái còn dưới 15% máu thì bị nuốt luôn |
| Bát Cửu Huyền Công | Vạn Pháp Bất Xâm | Nội tại | Không bị choáng, trói chân hay làm chậm. Chịu ít hơn 30% sát thương, một đòn không lấy quá 8% máu tối đa |
| Thần Nhãn Thấu Thị | Âm Dương Luân Chuyển | Nội tại | Cứ 4 giây đổi giữa Dương và Âm. Dương gây thêm 25% sát thương, Âm hồi máu bằng 12% sát thương gây ra |
| Pháp Thiên Tượng Địa | Phong Thần Bảng | Nội tại | Hạ một kẻ địch thì dạng này kéo dài thêm 2 giây và hồi 10 năng lượng. Giờ còn lại không vượt quá 20 giây |

- Vừa hóa hình thì chiêu 1 và 2 dùng được ngay, chiêu 3 chờ 6 giây. Trở lại hình người thì Khai Thiên Nhãn chờ ít nhất 6 giây.
- Đĩa tròn sau đầu báo pha: trắng là Dương, đen là Âm. Bảng tướng ghi pha đó và số giây còn lại.
- Bấm chiêu kế lúc chiêu trước chưa xong thì chiêu đó ra ngay khi chiêu trước dứt, và nút hiện chữ "Kế tiếp". Bấm 1 rồi 2 liền tay là giật cả đám về rồi úp núi. Hình người cũng bấm trước được như vậy.
- Gục, hết trận, hoặc trả lời sai trong Trí Chiến thì dạng này tắt. Đổi Dương Tiễn sang Phó tướng thì dạng này vẫn giữ.
- Phó tướng và tướng địch cũng hóa Pháp Tướng với cùng bộ chiêu.

### Code của Dương Tiễn

- Số liệu ở `src/config/duongtien.ts`. Chiêu của hình người ở `src/battle/heroes/duongtien/{arena,defense}.ts`, chiêu của Pháp Tướng ở `{arenaForm,defenseForm}.ts`.
- Hình chiêu ở `vfx.ts` (hình người) và `formVfx.ts` (Pháp Tướng). Vệt đao, vệt sáng và vết nứt dùng chung ở `strokes.ts`. Chim ưng, búa, chó săn, chó trời, núi và xích là tranh vẽ (`skillArtKey` trong `HeroSheetRig.ts`). Con mắt, mặt trời, hàm răng và cuộn bảng vẽ bằng canvas ở `art.ts` và `formArt.ts`.
- Chỗ con mắt thứ ba của 48 khung đọc từ `src/config/duongtienFrames.json`.
- Trong trận, `giantUntil` là lúc Pháp Tướng hết giờ, hỏi bằng `isGiant()`. Đừng dùng trường `saint` cho Dương Tiễn: trường đó của Diệp Phàm, kéo theo việc trừ năng lượng và cộng chỉ số.
- Phó tướng đọc bộ chiêu của dạng này từ `DUONG_GIANT_SUB_KIT` trong `src/config/allyKit.ts`. `takeForm`, `keepGiant` và `formMods` cạnh đó lo việc bật, giữ và chỉ số.
- Tên, biểu tượng và lời tả của bảy chiêu ở `DUONGTIEN_FORM_SKILLS` trong `src/config/heroes.ts`. Đổi chân dung và nút trong trận: `swapForm` và `FORM_BAR` ở `src/ui/battle/oneLookBar.ts`.
- Bấm trước chiêu kế: móc `queues` trong `arenaKit` và `defenseKit`. Hiện chỉ Dương Tiễn bật.
- Tranh gốc cắt bằng `python tools/cut_duongtien.py`. Câu lệnh vẽ và cách vẽ lại ở `docs/TRANH_DUONG_TIEN.md`.
- Kiểm thử ở `tests/duongtien.test.ts`, trong đó có các trận tay đôi ở cấp 100 với mười một tướng khác để sức của Dương Tiễn không tụt.

## La Hầu

Thần Nhật Thực, độ hiếm cố định Thần thoại. Chỉ có được khi thắng [Săn boss](#săn-boss), mỗi trận thắng có 1% cơ hội. Tướng vào đội ở cấp 61 với đủ ba chiêu. Chủ game muốn La Hầu mạnh nhờ nội tại và chiêu độc quyền, không nhờ chỉ số.

**Lối đánh.** Sau lưng La Hầu có một mặt trời. Mỗi lần ra đòn trúng, La Hầu ăn bớt nó. Ăn 35% thì mỗi nhát đánh thường ném thêm một lưỡi lửa. Ăn 70% thì có vòng lửa đốt quanh người. Ăn hết thì nuốt chửng mặt trời, lửa nổ quanh mình và hồi 8% máu.

| Cấp | Chiêu | Cách dùng | Tác dụng |
| --- | --- | --- | --- |
| 1 | Tàn Nhật Trảm | Đánh thường | Lưỡi hái quét mọi kẻ địch trước mặt |
| 1 | Xung Nhật | Phím 1, hồi 5 giây | Lướt tới chém, choáng 0,6 giây. Mặt trời đứng lại ở chỗ cũ, một nhịp sau bay về và đốt kẻ nằm giữa đường |
| 21 | Nhật Luân | Phím 2, hồi 7,5 giây | Xoay lưỡi hái chém 6 nhịp, vừa xoay vừa đi được |
| 41 | Nhật Giáp | Tự bật khi máu dưới 60% | Khiên 24% máu trong 5,2 giây. Khiên vỡ hoặc hết giờ thì nổ ra đúng lượng sát thương đã chặn |
| 61 | Hắc Nhật | Phím 3, 55 năng lượng | Thả mặt trời đen hút đám địch vào giữa rồi nổ 3 đợt |
| 81 | Phệ Quang | Nội tại | Kẻ trúng đòn bị mờ mắt 3 giây: không gạt được, đánh trượt 20%, và 30% máu nó hồi được chảy sang La Hầu |
| 100 | Toàn Thực | Nội tại | Nuốt chửng mặt trời xong thì hóa dạng Toàn Thực trong tối đa 16 giây |

**Dạng Toàn Thực.** La Hầu bỏ lưỡi hái, to gấp 2 và đánh bằng hai nắm đấm lửa, tay vàng và tay đen luân phiên. Dạng này gây thêm 35% sát thương và không bị khống chế.

| Chiêu | Cách dùng | Tác dụng |
| --- | --- | --- |
| Song Hỏa Quyền | Đánh thường | Mỗi lần đánh đấm đủ hai tay, mỗi cú phóng một nắm đấm lửa bay xuyên hàng địch |
| Hợp Nhật Quyền | Phím 1, hồi 5,5 giây | Hai nắm đấm khổng lồ ép đám địch vào giữa rồi đập vào nhau |
| Cửu Nhật Quyền | Phím 2, hồi 8 giây | Tám mặt trời đen vây kín đám địch, nắm đấm lần lượt lao ra từ từng mặt trời, mặt trời thứ chín giáng cú cuối |
| Toái Nhật Quyền | Phím 3, không tốn năng lượng | Đập nát mặt trời trong ngực, nổ cả vùng, hồi 14% máu rồi về hình người. Đập càng sớm nổ càng mạnh, hết giờ thì tự đập |
| Giao Thực | Nội tại | Kẻ dính đủ lửa của hai tay thì nổ, chịu thêm 85% sát thương |
| Cam Lộ | Nội tại | Không thể gục khi đang ở dạng này. Đòn chí tử chỉ rút ngắn thời gian giữ dạng |

Ba yêu cầu của chủ game về hình: khi bay vẫn thấy đủ hai chân, dạng Toàn Thực phải đấm luân phiên hai tay thật, và chỉ có đúng hai tay.

- Số liệu ở `src/config/nhatthuc.ts` (`SUN`). Chiêu của hình người ở `src/battle/heroes/nhatthuc/{arena,defense}.ts`, của Toàn Thực ở `{arenaForm,defenseForm}.ts`. Luật của mặt trời và hai loại lửa ở `sun.ts`, hình ở `vfx.ts`, `formVfx.ts`, `fire.ts` và `art.ts`.
- Dạng biến hình có giờ của La Hầu và Dương Tiễn dùng chung `src/config/giant.ts`, hỏi bằng `isGiant()`.
- Tranh gốc ở `assets-src/heroes/gemini/nhatthuc_*.png`, cắt bằng `python tools/cut_nhatthuc.py`. Câu lệnh vẽ ở `docs/TRANH_LA_HAU_VA_KAEL.md`.
- Kiểm thử ở `tests/nhatthuc.test.ts`.

## Phó tướng

Từ 01/01/2027, một tướng làm Phó tướng đánh mạnh như lúc làm thống lĩnh (chủ game yêu cầu). Trước đó Phó tướng dùng bộ chiêu rút gọn và thiếu nhiều nội tại.

- Cùng chỉ số, cùng hệ số chiêu, cùng thời gian hồi, cùng khiên và nội tại. Đo sát thương của mười bốn tướng ở hai vai: 92% đến 120% trên sân làng, 89% đến 133% ở Đấu trường.
- Hai khác biệt còn lại của thống lĩnh: không bị choáng, và lính đứng gần đánh mạnh hơn.
- Bộ chiêu khi tự đánh ở `src/config/allyKit.ts`, nội tại ở `src/config/soloTraits.ts`, phần chạy ở `src/battle/arena/allies.ts` và `src/battle/defense/solo.ts`. Tướng địch trên sân làng dùng cùng các tệp này.
- **Boss nhiều máu hơn theo số Phó tướng:** mỗi người thêm 14% ở Đấu trường và Săn boss (`BOSS_HP_PER_MATE`), thêm 50% trên sân trống (`FIELD.bossPerMate`). Trí Chiến và boss Thú triều giữ nguyên. Đi một mình thì boss như cũ.
- `tests/soloHeroes.test.ts` so sức hai vai của từng tướng. Thêm tướng mới thì thêm nội tại vào `soloTraits.ts`, không thì bài này hỏng.

## Nền văn minh

Mỗi tướng thuộc một nền văn minh, và lính đi theo nền văn minh của tướng.

| Nền văn minh | Tướng | Nhà chính 5 bậc | Lính | Tài nguyên nâng cấp lính |
| --- | --- | --- | --- | --- |
| Hoa Quả Sơn | Tôn Ngộ Không; Ngưu Ma Vương (đỡ đòn) | Dùng chung | Hầu binh: Khiên Hầu, Chiến Hầu, Đào Hầu, Linh Hầu | Vàng và gỗ |
| Long Tộc | Kael; Vân Long (rồng phương Đông, 5 bậc từ rồng con tới Thần Long, 3 chiêu chủ động, khiên và 1 nội tại); Nhai Tí (sát thủ) | Dùng chung | Long binh: Long Vệ, Long Trảo, Hỏa Long, Long Pháp Sư | Vàng và đá |
| Tam Quốc (`#c8322b`) | Lữ Bố (5 bậc tiến hóa, 3 chiêu chủ động); Gia Cát Lượng (quân sư khống chế) | `tamquoc_townhall_t1..5` | Quân Tam Quốc: Thuẫn Binh, Trường Thương, Liên Nỏ Thủ, Quân Sư | Vàng và đá |
| Nguyệt Tộc (`#4fd1c5`) | Chú Cuội (5 bậc tiến hóa, 3 chiêu chủ động + Lãnh Địa Mặt Trăng 15 giây); Hằng Nga (hồi máu) | `nguyettoc_townhall_t1..5` | Nguyệt binh: Cổ Đa Hộ Vệ, Thỏ Ngọc Kiếm Sĩ, Nguyệt Cung Thủ, Tiên Nữ Quảng Hàn | Vàng và gỗ |
| Thánh Địa Hoang Cổ (`#d4a62a`) | Diệp Phàm (5 bậc tiến hóa, 3 chiêu chủ động, 2 nội tại, biến hình Hiển Hóa bật tắt kèm bộ chiêu Thánh Thể); Thanh Sương (xạ thủ ngự kiếm) | `hoangco_townhall_t1..5` | Tu sĩ: Thể Tu Hộ Pháp, Kiếm Tu, Phù Sư, Đan Sư | Vàng và đá |

- Đại sảnh anh hùng nhóm tướng theo nền văn minh, hồ sơ tướng có nhãn nền văn minh. Bảng Quân đoàn chia lính theo nền văn minh.
- Trong đấu trường, tướng chỉ gọi được lính cùng nền văn minh.
- Mỗi tài khoản chọn một nền văn minh lúc tạo (xem phần Tài khoản). Trường `civ` trong bản lưu giữ lựa chọn này; `null` nghĩa là chưa chọn (bản lưu cũ, chế độ nhà phát triển) và có đủ các tướng không phải quay.
- Chọn nền văn minh thì có sẵn tướng năm bậc của nền đó. Ngưu Ma Vương, Nhai Tí, Gia Cát Lượng, Hằng Nga và Thanh Sương phải quay ở Giếng Ước (`mustWish` trong `src/config/heroes.ts`).
- Dữ liệu ở `src/config/civilizations.ts`. Thêm tướng mới: khai báo `civ` trong `src/config/heroes.ts`. Thêm lính mới: khai báo `civ` trong `src/config/army.ts`. Kiểm thử ở `tests/civilizations.test.ts`.

## Quân đoàn

Quân đoàn có 20 loại lính của năm nền văn minh, mỗi nền bốn loại, và sáu loại quân công thành chỉ ra trận ở các chế độ làng. Mỗi loại có máu, tấn công và phòng thủ riêng, không lấy theo chỉ số tướng. Lính mạnh lên nhờ cấp của chính nó, nâng bằng tài nguyên ở bảng **Quân đoàn** (nút bên trái màn hình làng). Ở trận có mua lính, gọi lính tốn vàng kiếm được trong trận, không trừ tài nguyên của làng.

Bảng dưới là tám loại đầu. Mã `8` đến `11` là lính Tam Quốc, `12` đến `15` là Nguyệt Tộc, `16` đến `19` là Hoang Cổ, xem ở `src/config/army.ts`. Quân công thành là mã `20` đến `25`, xem mục [Đánh làng và Giữ làng](#đánh-làng-và-giữ-làng).

| Mã | Lính | Vai trò | Máu | Tấn công | Phòng thủ | Giá gọi (vàng trong trận) |
| --- | --- | --- | --- | --- | --- | --- |
| `0` | Khiên Hầu | Đỡ đòn, quái ưu tiên đánh | 560 | 24 | 40 | 80 |
| `1` | Chiến Hầu | Cận chiến vung gậy | 320 | 46 | 18 | 80 |
| `2` | Đào Hầu | Tầm xa ném đào | 230 | 36 | 8 | 85 |
| `3` | Linh Hầu | Hồi 60 máu cho lính yếu nhất | 240 | 0 | 10 | 110 |
| `4` | Long Vệ | Đỡ đòn, quái ưu tiên đánh | 600 | 22 | 44 | 80 |
| `5` | Long Trảo | Cận chiến, 0,76 giây một đòn | 300 | 28 | 16 | 80 |
| `6` | Hỏa Long | Bay, phun lửa lan bán kính 120 | 260 | 34 | 10 | 105 |
| `7` | Long Pháp Sư | Làm yếu quái còn 75% sức đánh trong 2,3 giây | 230 | 30 | 8 | 110 |

- Cấp tối đa 30. Mỗi cấp cộng 12% chỉ số gốc, nên cấp 30 gấp 4,48 lần cấp 1.
- Giá gọi không đổi theo cấp lính (`laneTroopCost` trong `src/config/lane.ts`). Vàng khởi đầu, thợ mỏ và vàng thưởng khi hạ địch ở `src/config/battleGold.ts`.
- Giá nâng từ cấp L lên L+1: vàng `120·L^1,2`, cộng gỗ (Hầu binh) hoặc đá (Long binh) `60·L^1,2`, làm tròn 10. Từ cấp 4 cần thêm `⌊L/4⌋` tri thức.
- Số liệu nằm trong `src/config/army.ts`. Cấp lính và giá do `src/systems/TroopManager.ts` quản lý.

### DefenseSim sau khi gỡ Thủ thành và Công thành

Ngày 29/12/2026, chủ game yêu cầu gỡ hai chế độ Thủ thành và Công thành (mục Lối chơi cũ). Trang chọn màn, cảnh trận, bảng Bố phòng, khí tài và tranh riêng của chúng không còn trong game. Lấy lại từ lịch sử Git khi cần.

- `src/battle/DefenseSim.ts` và `src/battle/defense/` vẫn còn vì `AssaultSim` (Đánh làng, Giữ làng, Thú triều, Săn boss, Đấu người chơi) kế thừa lớp này và mọi tướng dùng chung chiêu ở `heroes/<tướng>/defense.ts`. Phần luật đợt quái, sân ba ngả, công sự và điểm tranh chấp trong đó chỉ còn các bài kiểm thử dùng, gồm `simGolden`, `lane`, `fort`, `outposts`, `siege_orders` và `siege_civs`.
- Tướng thống lĩnh: máu, tấn công và phòng thủ đúng bằng bảng Tướng, cộng thưởng đội hình. Lính đứng trong bán kính 240 quanh tướng đánh mạnh thêm 15%. Cứ 4 đòn thường thì đòn thứ 5 là đòn thống lĩnh, gấp 2,4 lần và đánh lan bán kính 120. Số liệu ở `COMMANDER` trong `src/config/defense.ts`, kiểm thử ở `tests/defenseCommander.test.ts`.
- `defenseReward` trong `src/config/defense.ts` là phần thưởng của Giữ làng.
- Bản lưu giữ nguyên `army.bestStage`, `army.bestSiegeStage`, `army.civSiege`, `army.fort` và các mã thưởng `defense:stage:<n>`, `siege:…`. Hành trình đọc các kỷ lục này để ai đã qua mục tiêu bằng hai chế độ cũ vẫn nhận được quà (`src/systems/journey.ts`).
- Tranh gốc còn ở `assets-src/{fort,lane,outpost,siege}/`. Năm nền `*-lanes-field.webp` ở `public/assets/backgrounds/` được giữ vì `tools/cut_sheets.py` cắt nền thẻ lính từ đó.

### Lính trong đấu trường

Đấu trường vẫn giữ lính trong lúc chờ. Tướng chỉ gọi được lính cùng nền văn minh (Ngộ Không gọi Hầu binh, Kael gọi Long binh), bằng bảng **Triệu hồi** bên trái hoặc phím số ghi trên nút (bắt đầu từ `3`, hoặc từ `4` với tướng có 3 chiêu chủ động). Lính dùng chỉ số theo cấp riêng và mua bằng vàng trong trận. Tối đa 6 lính, hồi 2 giây. Lính đỡ đòn gánh 50% sát thương tướng nhận, phần gánh được giảm theo phòng thủ của lính. Quái thường đứng trong 230 px quanh Khiên Hầu hoặc Long Vệ, và ở gần lính đó hơn tướng, sẽ quay sang đánh thẳng vào lính. Boss vẫn nhắm tướng.

### Hình lính

`npm run army` chạy `tools/extract_army.py` rồi `tools/army_icons.py`. Script đầu xuất 8 tấm hoạt ảnh 28 khung (`public/assets/army/troop_0..7.webp`) và đạo cụ `peach.webp`, `fire.webp`. Script sau xuất biểu tượng 96×96 `icon_0..7.webp` cho giao diện. Cả hai đọc ảnh gốc `assets-src/army/0..7.png`. Loại lính đã có tấm vẽ tay trong `assets-src/army/sheets/` thì giữ tấm đó: Khiên Hầu do `npm run scenery` ghép, 7 loại còn lại do `python tools/cut_sheets.py troops` ghép.

## Vượt ải: bản đồ, sao và rương

30 ải chia sáu chương, 5 ải một chương, vẽ trên một bản đồ kéo ngang (`src/ui/campaign/CampaignMap.ts`, toạ độ ải ở `src/config/campaignMap.ts`). Từ 31/12/2026 các ải đánh trên [sân làng trống](#đánh-trên-sân-trống-và-thử-trận). Bảng dưới ghi sân và địa thế của sân ngang cũ, trận trên sân mới không có địa thế:

| Chương | Tên | Sân | Địa thế |
| --- | --- | --- | --- |
| 1 | Khu Rừng Bị Nguyền Rủa | Linh Lâm | Suối Linh Lâm: vòng xanh hồi máu |
| 2 | Quân Đoàn Bóng Tối | Phế Thành | Vũng bóng: giữ chân người đứng trong vòng tím |
| 3 | Hang Nham Thạch | Hỏa Ngục | Dung nham phun: sát thương lớn |
| 4 | Đại Chiến Thần Thoại | Thiên Đài | Thiên lôi: ba vòng nhỏ |
| 5 | Băng Nguyên Vĩnh Cửu | Băng Quan | Gió băng: đóng băng |
| 6 | Lăng Mộ Sa Mạc | Sa Mạc Cổ | Hố cát lún: giữ chân |

- **Ba sao mỗi ải:** thắng trận, cả đội còn từ 50% máu, thắng trong giờ mốc (`stageParSeconds`). Đạt ở lần đánh nào cũng được giữ, không cần đạt cả ba trong một trận.
- **Giờ mốc đo lại ngày 02/01/2027** vì địch ra theo bầy nên trận dài hơn, ví dụ ải 1 từ 15 lên 34 giây. Mỗi ải một mốc cho mọi cỡ đội. Đổi `HORDE` trong `src/config/field.ts` thì đo lại `PAR_SECONDS`.
- **Ba rương mỗi chương:** ở 5, 10 và 15 sao. Mã thưởng `campaign:stars:<chương>:<mốc>`.
- Số liệu ở `src/config/campaignStars.ts`, tiến độ ở `src/systems/campaignStars.ts`, kiểm thử ở `tests/progress.test.ts`.

## Trí Chiến

Trang **Trí Chiến** trong Viễn chinh. Sáu boss, đánh theo lượt: boss hỏi, người chơi trả lời. Đúng thì tướng ra đòn, sai thì boss đánh. Câu trả lời cũng tính cho Học tập (số câu đúng, mức thuộc, nhiệm vụ ngày).

- **Sức đòn:** một câu đúng lấy 9% máu boss ở cấp đề xuất. Đúng liên tiếp cộng 15% mỗi câu, tối đa 5 bậc. Thanh tốc độ còn đầy cộng thêm 25%. Hơn cấp đề xuất thì đòn mạnh hơn.
- **Khiên Tri Thức:** đúng 4 câu liền có một khiên, chặn đòn của một lần sai. Giữ được một khiên.
- **Bỏ 2 đáp án sai:** một lần mỗi trận.
- **Tật của boss:** hồi máu khi bạn sai, thanh tốc độ cạn nhanh, giáp, che đáp án, đứng dậy một lần. Danh sách ở `WITS_TRAITS`.
- **Nguồn câu hỏi:** môn và phạm vi chọn ở trang chế độ. Chưa chọn thì lấy các bài đã học nếu đủ 12 câu, không thì lấy cả môn.
- Thưởng lần đầu mỗi boss, mã `wits:<số>`. Mã này cũng là dấu đã thắng, nên không có trường lưu riêng.

Luật thuần ở `src/battle/wits/rules.ts`, lượt đánh trên sân ở `src/battle/wits/WitsDuel.ts`, bộ đòn của từng tướng ở `moves.ts`, phần nối cảnh với bảng câu hỏi ở `src/scenes/arena/wits.ts`, số liệu ở `src/config/wits.ts`, kiểm thử ở `tests/wits.test.ts`. Mô phỏng cân bằng ở cấp đề xuất: trả lời đúng 25% số câu thì không thắng, 70% thắng khoảng 59 đến 80%, 80% thắng khoảng 88 đến 96%.

## Chương Khu rừng bị nguyền rủa

Ở bảng chuẩn bị của Đấu trường có ô **Đối thủ**: Bóng luyện tập, Sói Hoang, Sói Chúa tinh anh hoặc Boss Cổ Thụ Ma Thần. Số liệu và kỹ năng nằm trong `src/config/forest.ts`.

### Tranh đã có

Gói tranh gốc (14 tấm nền đen và `manifest.json`) nằm trong `assets-src/enemies/forest/`, giữ nguyên bố cục. `npm run forest` (`tools/extract_forest.py`) tạo bản WebP chạy trong trò chơi, tổng 4,3 MB thay cho 28 MB PNG:

- Tấm nhân vật được tách nền sẵn. Quầng sáng và lửa mờ dần theo độ sáng, không viền đen. Lỗ đen lớn bị quầng sáng bao kín cũng được xoá. Mép mỗi ô mờ dần 16 px, nên quầng sáng chạm mép ô không thành đường cắt thẳng.
- Ô cuối của mỗi tấm có dấu ngôi sao của công cụ tạo ảnh. Ô cuối tấm nhân vật là tư thế trở về đứng chờ, nên được thay bằng khung đứng đầu tiên của tấm base. Ô cuối tấm hiệu ứng gần như trống, nên được tô đen.
- Ảnh cao 896 không chia hết cho 3, nên script đặt lại vào lưới đều ô 300 × 299.
- Nhịp khung theo manifest: sói chạy 10 khung/giây. Boss đi 7, đánh 9, trúng đòn 10, xuất hiện 9. Hiệu ứng 14 hoặc 15 khung/giây. Đòn chạm ở khung thứ 7 của tấm kỹ năng.

Tranh chỉ tải khi chọn đội hình rừng ở bảng chuẩn bị, không tải với Bóng luyện tập.

### Thêm hoặc thay tranh

Đặt PNG (hoặc WebP) vào `public/assets/enemies/forest/<mã quái>/` với mã là `wolf`, `alphaWolf` hoặc `treantBoss`. Cùng tên thì WebP được ưu tiên, nên muốn thay bằng PNG thì xoá bản WebP cũ:

| Tệp | Lưới | Nội dung |
| --- | --- | --- |
| `base.png` | 4 cột × 3 hàng, tỉ lệ 4:3 | Hàng 1 đứng chờ (6 khung/giây, lặp). Hàng 2 chạy (9 khung/giây, lặp). Hàng 3 đánh (10 khung/giây) |
| `extra.png` | 4 × 3 | Hàng 1 trúng đòn (12 khung/giây). Hàng 2 gục (8 khung/giây, chạy một lần rồi ẩn). Hàng 3 xuất hiện (10 khung/giây, chạy khi vào trận) |
| `skill_<mã kỹ năng>.png` | 4 × 3 | 12 khung liền mạch của boss, 11 khung/giây |
| `vfx_<mã kỹ năng>.png` | 4 × 4, vuông | 16 khung hiệu ứng, 15 khung/giây |

Tệp thả tay chỉ được dò khi chạy máy chủ phát triển (`probeForestSheets`). Bản đăng lên mạng không dò, nên trước khi đăng phải có bản WebP do `npm run forest` tạo.

Mã kỹ năng của boss: `root_prison` (Địa Căn Trói Buộc), `ancient_root_slam` (Bạo Chùy Cổ Mộc), `cursed_spore_bloom` (Bào Tử Nguyền Rủa), `wrath_of_cursed_forest` (Cơn Thịnh Nộ Đại Ngàn).

- Tranh nhìn sang phải. Quái đứng bên phải được lật ngang khi vẽ.
- Nền đen đặc được tách khi tải: loang từ mép từng ô qua vùng tối liền nhau, nên vùng tối bên trong nhân vật vẫn giữ. PNG nền trong suốt giữ nguyên.
- Điểm chân lấy từ đáy thấp nhất của hàng đầu tấm base, chung cho mọi tấm cùng cỡ ô, nên nhân vật không rung khi đổi khung hay đổi tấm. Cỡ hiển thị quy theo chiều cao nhân vật ở hàng đầu.
- Hiệu ứng vẽ bằng chế độ Screen nên nền đen tự trong suốt. Hiệu ứng bật ở khung thứ 7 của động tác boss, đúng lúc đòn chạm.
- Thiếu `base.png` thì quái dùng bóng Kael nhuộm màu. Thiếu `extra.png` thì trúng đòn chỉ nháy trắng, gục thì mờ dần, xuất hiện thì hiện dần. Thiếu tranh kỹ năng thì boss kéo dài cú đánh thường. Thiếu tranh hiệu ứng thì vẽ vòng sáng, bụi và đá bằng code.

Mã liên quan: `src/battle/SheetRig.ts` (nạp, cắt khung, tách nền, vẽ), `src/systems/sprites/sheetPixels.ts` (xử lý điểm ảnh, có kiểm thử), `FightFx.sheetBurst` (phát hiệu ứng).

Nội tại và bộ chiêu của Cổ Thụ Ma Thần xem mục [Boss Đấu trường](#boss-đấu-trường).

### Chế độ dùng thử toàn bộ kỹ năng

Ô **Dùng thử toàn bộ kỹ năng** ở bảng chuẩn bị mở mọi kỹ năng ở cấp hiện tại (kể cả cấp 1), bắt đầu đầy năng lượng, hồi năng lượng nhanh gấp 6 lần và gọi lính miễn phí. Đấu trường vốn không ghi gì vào bản lưu, nên tiến trình thật không đổi.

### Cảm giác đánh

- Đối thủ chia nhau chỗ đứng quanh mục tiêu: một chỗ ngang hàng, hai chỗ lệch sâu ±24 px, cách mục tiêu 58 đến 64 px theo tầm đánh (boss xa hơn). Hết chỗ thì sang phía bên kia.
- Trúng đòn: nháy trắng khoảng 80 ms và lùi theo lực của đòn. Đòn thường 13 px, chiêu 24 px, đòn kết 36 px, boss chỉ lùi bằng 35% (`impactOf` trong `src/battle/HitFeel.ts`).
- Đòn nặng khựng hình 45 đến 80 ms. Đòn hạ địch cuối cùng chạy chậm 0,7 giây ở nhịp x1, camera phóng vào. Các hiệu ứng này chỉ đổi thời gian đưa vào mô phỏng nên kết quả trận không đổi.
- Trận có boss: camera lia tới boss, hiện tên, danh hiệu và câu nói của nó trong 5,2 giây. Gặp lại boss đó thì còn 2,2 giây. Chạm sân để bỏ qua. Bật Tự đánh thì chỉ hiện một dòng tên, trận không dừng.
- Sát thương mỗi đòn trong đấu trường lệch tối đa 8% (`damageSpread`). Kiểm thử và mô phỏng cân bằng không bật.
- Ải 1 đến 3 ở lần vượt đầu: tướng tự chạy và đánh thường, người chơi bấm chiêu. Nút sẵn sàng nhấp nháy kèm một dòng nhắc.
- Bật Giảm hiệu ứng thì camera không phóng.

### Trận mở đầu

Tài khoản mới chưa có kinh nghiệm và chưa trả lời câu nào được mời đánh một trận boss ngắn bằng tướng đầu tiên của phe mình ở cấp 100 (`src/config/prologue.ts`). Trận không cộng thưởng và không lưu cấp. Trường `prologueSeen` trong bản lưu ghi lại là đã mời. Nút Trận mở đầu trong Hồ sơ mở lại trận này.

### Nhạc và âm lượng

Nhạc làng, nhạc trận và nhạc boss viết bằng nốt trong `src/audio/score.ts`, phát bằng WebAudio, không tải tệp nào. Bảng tuỳ chọn trong trận và Hồ sơ có nút tắt tiếng, thanh nhạc nền và thanh tiếng động. Nhạc nền mặc định tắt (mức 0), kéo thanh Nhạc nền lên để bật.
- Rung màn hình chuẩn hoá về 2 đến 4 px trong 120 đến 150 ms, không phụ thuộc cỡ màn hình (`src/battle/screenShake.ts`).
- Nhịp x1 chạy nhanh hơn thời gian thực 15% (`X1_TEMPO`). x2 vẫn gấp đôi.

## Chương 2 · Hang Nham Thạch

Nay là Chương 3 của Vượt ải (ải 11 đến 15). Bảng dưới ghi ba đội hình gốc:

| Ải | Đối thủ | Cấp đề xuất |
| --- | --- | --- |
| 1 | Bầy Thằn Lằn Hỏa Ngục (4 con, nhanh, máu ít) | 30 |
| 2 | Người Đá Dung Nham và 2 thằn lằn (người đá chậm, rất trâu) | 38 |
| 3 | Boss Viêm Ma Vương | 45 |

Nội tại và bộ chiêu của Viêm Ma Vương xem mục [Boss Đấu trường](#boss-đấu-trường).

Trận có từ một nửa số quái thuộc Chương 2 trở lên thì dùng nền hang nham thạch (`bg_lava.webp`) thay cho nền đấu trường.

### Tranh

Tranh gốc Gemini (vẽ ngày 12/12, tấm tung chiêu của boss vẽ ở cấp độ tư duy Trung bình sau nhiều lần bị từ chối) nằm trong `assets-src/enemies/lava/` với tên `<mã quái>_base.png`, `<mã quái>_extra.png`, `infernoLord_skill_<mã kỹ năng>.png`, `infernoLord_vfx_<mã kỹ năng>.png`. Nền ở `assets-src/backgrounds/bg_lava.png`. `npm run lava` (`tools/extract_lava.py`) tạo WebP trong `public/assets/enemies/lava/` và `public/assets/backgrounds/bg_lava.webp`:

- Xoá dấu ngôi sao Gemini ở góc phải dưới (vị trí cố định, cách mép 97 đến 144 px).
- Lưới Gemini không đều, nên script tìm khe tối gần mỗi đường chia rồi cắt theo khe đó.
- Mọi tấm nhân vật của một con được đặt vào chung cỡ ô và chung đường chân. Tấm vẽ to hoặc nhỏ hơn tấm base quá 6% thì được co giãn cho khớp.
- Boss chưa có tấm động tác riêng cho kỹ năng nào thì script ghép tạm tấm đó từ hàng đánh của tấm base.
- Thêm tên quái vào dòng lệnh để chỉ cắt quái đó, ví dụ `npm run lava -- infernoLord`. Đặt biến `LAVA_PREVIEW=<thư mục>` để xuất thêm ảnh xem thử nền xám.

Mã kỹ năng: `magma_slam` (Nham Chùy), `flame_chains` (Hỏa Xích), `meteor_rain` (Mưa Thiên Thạch).

## Chương 5 và 6 · Băng Nguyên Vĩnh Cửu, Lăng Mộ Sa Mạc

Ải 21 đến 30 của Vượt ải, mở sau ải 20. Cấp đề xuất giữ ở 100, độ khó tăng bằng `hpScale` và `atkScale` trong `src/config/campaign.ts`. Chương 5 đánh trên sân băng, Chương 6 trên sân sa mạc, dùng Địa thế của hai vùng đó.

| Quái | Đặc điểm |
| --- | --- |
| Sói Tuyết | Nhanh, vết cắn làm chậm |
| Tinh Linh Băng | Đứng xa bắn mảnh băng, làm chậm |
| Người Tuyết | Đi chậm, rất trâu, cú đấm mạnh và làm chậm |
| Nữ Hoàng Băng (boss) | Đòn trúng cộng tầng lạnh, đủ 5 tầng thì tướng bị đóng băng. Bọc mình trong Kén Băng khi sang giai đoạn |
| Bọ Hung | Máu ít, đi theo bầy |
| Xác Ướp | Gục lần đầu thì nằm 1,5 giây rồi đứng dậy với 45% máu |
| Bọ Cạp Độc | Đòn đánh gây độc 3 giây, mất máu mỗi nửa giây |
| Pharaoh Bất Tử (boss) | Dựng 3 bình linh hồn khi còn 55% máu, hồi sinh một lần với 25% máu và thêm 12% cho mỗi bình còn nguyên |

- Chỉ số, kỹ năng và các trường `onHit`, `rise`, `summon`, `selfShield`, `stun`, `slow`, `poison` của quái thường nằm trong `src/config/forest.ts`. Phần xử lý ở `src/battle/arena/enemies.ts`. Kiểm thử ở `tests/frostTomb.test.ts`. Hai boss xem mục [Boss Đấu trường](#boss-đấu-trường).
- Quái đang nằm chờ đứng dậy không nhận sát thương và không bị nhắm.
- Tranh gốc Gemini (vẽ ngày 22/12) nằm trong `assets-src/enemies/frost/` và `assets-src/enemies/tomb/`. `npm run packs` (`tools/extract_packs.py`) cắt 8 tấm quái vào `public/assets/hero-art/units/` và 6 tấm hiệu ứng boss vào `public/assets/enemies/frost|tomb/`. Thêm tên quái để chỉ cắt quái đó, ví dụ `npm run packs -- yeti`.

## Boss Đấu trường

Sáu boss dùng chung một khung luật và mỗi boss có một tệp riêng. Boss xuất hiện ở Vượt ải, Tháp, thủ phủ vùng hoang của Lãnh thổ, Phòng thử chiêu và trận mở đầu. Trận có boss dài tối đa 3 phút.

| Boss | Gặp ở | Nội tại | Chiêu |
| --- | --- | --- | --- |
| Cổ Thụ Ma Thần | Ải 5, 18, 20. Tầng 5, 15 | Tâm Rễ: cứ mất 25% máu thì mọc 2 Tâm Rễ, mỗi cái hồi máu và giảm 12% sát thương cho nó. Vỏ Gai: còn Tâm Rễ thì đánh cận chiến bị đâm lại | Bạo Chùy Cổ Mộc, Địa Căn Trói Buộc, Bào Tử Nguyền Rủa, Rễ Xuyên Tâm, Cơn Thịnh Nộ Đại Ngàn |
| Chúa Tể Hắc Ám | Ải 10. Tầng 10, 25 | Thu Hồn: mỗi người gục cho nó một linh hồn, tối đa 8, mỗi linh hồn thêm 4% sát thương. Bước Bóng: hiện ra sau lưng tướng yếu máu nhất | Hắc Chùy Chấn Địa, Quân Đoàn Bóng, Dạ Hành Sát Trận, Hố Đen Nuốt Hồn |
| Viêm Ma Vương | Ải 15, 19, 20. Tầng 20, 35, 50 | Lõi Dung Nham: nhiệt đủ 100 thì Phun Trào, sau đó nguội đá 4,5 giây và nhận thêm 35% sát thương. Thân Lửa: nhiệt từ 50 thì đánh cận chiến bị bỏng | Nham Chùy Phá Địa, Hỏa Xích Trói Hồn, Mưa Thiên Thạch, Vòng Lửa Khép, Phun Trào |
| Nữ Hoàng Băng | Ải 25. Tầng 40, 55 | Hàn Khí: đủ 5 tầng lạnh thì tướng bị đóng băng 1,5 giây. Kén Băng: phá trong 9 giây thì Nữ Hoàng vỡ thế, không kịp thì cả sân bị đóng băng | Thương Băng, Băng Hoa Phong Ấn, Tường Băng Vĩnh Cửu, Bão Tuyết Vĩnh Hằng |
| Pharaoh Bất Tử | Ải 30. Tầng 30, 45 | Bình Linh Hồn: hồi sinh với 25% máu, thêm 12% cho mỗi bình còn nguyên. Ấn Nguyền: mỗi ấn làm tướng chịu thêm 6% sát thương, tối đa 5 ấn | Lưu Sa Trói Chân, Nhật Quang Trảm, Hiệu Lệnh Bọ Hung, Lời Nguyền Mặt Trời, Thần Phạt Của Ra |
| Vô Minh | Tầng 60 | Câu Hỏi Của Vô Minh: cứ mất 20% máu thì ra một phép tính và ba vòng đáp án. Người chơi lái tướng vào vòng đúng, Phó tướng chạy theo tướng. Nuốt Ký Ức: mỗi đòn trúng lấy 8 năng lượng và hồi máu cho nó | Cầu Mê, Chuông Lặng, Triều Quên Lãng |

### Luật chung

Số liệu nằm trong `BOSS_RULES` ở `src/config/bosses.ts`.

- **Thế:** choáng không làm boss đứng lại, nó trừ vào thanh Thế. Một mili giây choáng trừ 1 Thế, Đỡ chuẩn trừ 1300. Hết Thế thì boss vỡ thế: mất chiêu đang tụ, đứng im 3,4 giây và nhận thêm 30% sát thương. Sau khi đứng dậy, Thế không tụt trong 6 giây.
- **Giáp Thế:** boss nhận trọn sát thương tới 1,6% máu tối đa mỗi giây, dồn được tối đa 4% cho một lượt chiêu. Phần vượt quá chỉ còn 35%. Luật này tắt khi boss vỡ thế, khi nguội đá và khi đòn đánh vào khiên. Thanh Thế chuyển xanh và ghi "Giáp Thế" trong lúc đó.
- **Giai đoạn:** mỗi lần sang giai đoạn, boss gầm, đẩy tướng ra xa và gồng 1,3 giây. Nó đánh nhanh hơn và mở thêm chiêu.
- **Vùng chiêu:** vùng đỏ là sắp nổ, vòng xanh lá là chỗ an toàn. Vùng khoá chỗ ngay khi hiện ra, trừ Lời Nguyền Mặt Trời (dính theo tướng) và Thần Phạt Của Ra (đuổi theo tướng).
- **Né:** tướng dẫn đầu không tự né, kể cả khi bật Tự động: người chơi bấm vào khung tướng rồi lái ra. Đã lái ra khỏi vùng thì tướng không tự đi vào lại vùng đó, và máy khoan tung chiêu cho tới khi vùng nổ xong (`dodging` trong `zones.ts`). Phó tướng tự bước ra sau 0,42 giây. Ở câu đố của Vô Minh, Phó tướng chạy tới vòng gần tướng nhất, nên không để lộ đáp án.
- **Lính, Phó tướng và thức thần** trúng vùng của boss chịu 45%, 80% và 60% sát thương.
- **Dừng hình:** Khai Thiên Nhãn và Thiên Cẩu Thực Nhật của Dương Tiễn làm cả sân đứng lại. Mọi mốc giờ của boss được dời theo, nên boss không mất chiêu đang tụ.

### Mã và tranh

- `src/config/bosses.ts`: tên, lời thoại, giai đoạn, nội tại, chiêu, thời gian hồi và hệ số. Thẻ trước trận, trang chế độ và bảng Tạm dừng đọc thẳng từ đây.
- `src/battle/arena/bosses/`: luật chạy trong mô phỏng, không có Phaser. `core.ts` là khung chung, `zones.ts` là vùng chiêu, `types.ts` khai báo các móc của `BossKit`, mỗi boss một tệp.
- `src/scenes/arena/bossZones.ts`, `bossActors.ts`, `bossEvents.ts`, `bossArt.ts`: vẽ vùng chiêu, vật boss dựng trên sân, hiệu ứng từng chiêu và danh sách tranh cần tải.
- `src/ui/arena/BossBar.ts`: thanh máu, thanh Thế, thanh riêng và huy hiệu nội tại. `src/ui/battle/BossSheet.ts`: bảng chiêu của boss. Kiểu dáng ở `src/styles/boss.css`.
- Tranh gốc Gemini (vẽ ngày 23 và 24/12) nằm trong `assets-src/enemies/shadow/` và `assets-src/enemies/props/`. `npm run bosses` (`tools/extract_bosses.py`) cắt ra `public/assets/enemies/props/` và `public/assets/hero-art/units/shadowLord.webp`.
- Kiểm thử ở `tests/bosses.test.ts`.

Thêm chiêu: khai báo mã trong `BossSkillId` và một mục trong `moves` của boss, viết phần chạy trong tệp của boss, rồi thêm hiệu ứng vào `bossEvents.ts`. Mốc giờ lưu trong `memo` phải có tên kết thúc bằng `At` hoặc `Until` để lúc dừng hình được dời đúng.

## Tháp thử thách

Trang **Tháp thử thách** trong Viễn chinh. 60 tầng, mỗi tầng có cấp tướng đề xuất tăng đều từ cấp 1 (tầng 1) tới cấp 100 (tầng 60), tính bằng `towerLevel`. Chỉ số quái tính từ tướng ở cấp đề xuất (`BattleConfig.enemyLevel`), không theo cấp thật của người chơi, nên tướng cấp cao leo dễ hơn. Ngoài ra máu quái thêm 1% và sức đánh thêm 0,8% mỗi tầng. Màn chuẩn bị trận hiện cấp đề xuất, tô màu cảnh báo khi tướng thấp hơn. Tầng chia hết cho 5 là tầng boss, từ tầng 20 boss có thêm 2 quái hộ vệ. Boss của từng tầng ghi ở mục [Boss Đấu trường](#boss-đấu-trường). Tầng thường có từ 2 đến 5 quái chọn ngẫu nhiên theo số tầng (cùng tầng luôn ra cùng đội hình), có thêm quái tinh anh từ tầng 6.

- Mỗi tầng thưởng một lần, lần đầu qua. Tầng boss thưởng gấp đôi, thêm tri thức và kinh nghiệm tướng.
- Thắng xong bấm **Lên tầng N** để đánh tiếp ngay, hoặc **Đánh lại tầng**.
- Tiến độ tính từ các mã thưởng đã nhận (`tower:floor:<N>`), nên bản lưu không đổi cấu trúc.

Số liệu nằm trong `src/config/tower.ts`, phần thưởng trong `src/systems/DailyQuestManager.ts`.

## Đối luyện

Trang **Đối luyện** trong Viễn chinh. Chọn hai tướng đã có (được chọn cùng một tướng cho cả hai bên) để đấu một đấu một ở cấp hiện tại.

- Hai bên cùng luật (`BattleConfig.duel`): tướng đối thủ không được tăng sức, dùng chung bộ não tự đánh và kho thức thần với tướng của người chơi.
- Không lính, không Phó tướng, không mỏ vàng. Trận tối đa 3 phút (`DUEL_TIME_MS`).
- Không có thưởng và không tính vào nhiệm vụ hằng ngày.

## Hiệu ứng chiêu tướng

Mỗi tướng có lối vẽ riêng: Kael là rồng lửa và mưa nắm đấm, Tôn Ngộ Không là tường vân và gậy Như Ý, Lữ Bố là mực đen máu đỏ, Chú Cuội là trăng và rễ đa, Diệp Phàm là bánh xe đồng và đỉnh đồng, Vân Long là sóng khắc gỗ, Megumi là vũng bóng, Ngưu Ma Vương là nham thạch và đất nứt, Nhai Tí là khói ngọc đen, Gia Cát Lượng là nét gió và quẻ bát quái, Hằng Nga là ánh trăng ngọc trai, Thanh Sương là sương băng và kiếm, Dương Tiễn là nét mực đen viền trắng và ánh tím nhạt, La Hầu là lửa vẽ tay vàng và đen quanh một mặt trời bị ăn dần.

- `src/battle/heroes/heroVfx.ts` khai báo ba móc `cast`, `hit`, `frame` và bảng tướng. Hình của từng tướng nằm trong `src/battle/heroes/<tướng>/vfx.ts` cùng các tệp tranh cạnh nó.
- `src/battle/vfx/kit.ts` và `textures.ts` là đồ nghề chung. Hiệu ứng chạy theo đồng hồ hiển thị (`at()`), không dùng `scene.time` hay tween, để dừng hình lúc trúng đòn vẫn khớp.
- `src/battle/vfx/cast.ts` là đồ nghề của năm tướng một bộ hình: cỡ hình theo sân, chỗ đứng của tướng, hình nằm bẹt trên đất. Vòng tròn trên đất phải vẽ qua `flat()`, tự bóp dẹt rồi xoay thì vòng bị nghiêng. `src/battle/heroes/oneLookFx.ts` giữ tiếng, rung màn hình và tên tuyệt kỹ của năm tướng này.
- Trên cỏ sáng, lớp sáng cộng màu làm trắng ngả xanh chanh. Tướng dùng ánh trắng thì bọc phần vẽ bằng `flatly(fx, fx.meadow, …)` để vẽ đè. Hiện chỉ Dương Tiễn dùng.
- Bật Giảm hiệu ứng thì `HeroSignature` ngừng vẽ hào quang và không báo chiều cao tướng cho `cast`. Tướng đổi cỡ giữa trận phải khai `resizes: true` trong `vfx`, thiếu thì chiêu vẽ sai chỗ.
- Ở sân nhìn từ xa (sân làng), sự kiện `hit` mang thêm `slot` là số chiêu gây ra đòn, để `vfx.ts` vẽ đúng vết trúng. Chiêu mới gọi `dealHeroDamage(sim, e, mult, { slot })`.
- Hiệu ứng chỉ là phần nhìn. `tests/simGolden.test.ts` so 49 trận mẫu, nên sửa hình mà kết quả trận đổi là có lỗi.
- `node tools/shoot_skill.mjs <tướng> <chiêu> [--scene arena|assault]` chụp một chiêu thành tấm nhiều khung.
- Thêm `--sub <tướng>` để chụp chiêu của Phó tướng, `--scene tide` để chụp trong Thú triều.
- `python tools/cut_skill_art.py` cắt tranh vẽ tay trong `assets-src/effects/chieu/` ra `public/assets/hero-art/fx/`.
- Lửa trong tranh Lữ Bố đã đổi màu bằng `tools/recolor_lubu_fire.py`. Script này chỉ chạy trên tranh gốc.

## Đánh làng và Giữ làng

Hai chế độ này diễn ra trên một ngôi làng 60×60 ô, cùng lưới và cùng công trình với làng của người chơi. Thú triều, Đấu người chơi, Săn boss và trận giữ ô ở Lãnh thổ cũng dùng sân này.

### Đánh làng

Có 25 làng chia 5 chương (`src/config/assault.ts`). Mỗi làng có tên, lời kể, tướng lĩnh, đội quân canh, kiểu xếp nhà và cấp riêng. Nhà cửa dựng từ mã sinh ở `src/systems/villageGen.ts` nên lần nào mở ra cũng giống nhau. Kael chỉ giữ một làng của Long Tộc.

- **Trận đấu:** đồng hồ 3 phút chạy từ lúc thả quân đầu tiên. Thả lính và tướng ở bất cứ đâu ngoài vùng đỏ quanh công trình. Lính tự tìm mục tiêu và phá tường khi bị chặn. Tướng thống lĩnh do người chơi điều khiển, Phó tướng tự đánh.
- **Sao:** phá 50% làng, hạ Nhà chính, phá sạch làng. Sao đạt lần đầu có thưởng, mã `assault:<làng>:<sao>`. Có một sao thì mở làng kế.
- **Của cải:** nằm trong mỏ, xưởng, nông trại, kho, nhà dân và Nhà chính. Phá tới đâu lấy tới đó, thua cũng mang về. Phần đã cướp không đầy lại, nhưng lần nào đánh cũng còn ít nhất 20% của cải ban đầu.
- **Chỗ quân:** 12 chỗ có sẵn, cộng thêm theo từng Doanh trại, tối đa 80. Lính ra trận không tốn tài nguyên và không mất sau trận.
- **Tướng và công trình:** tướng, Phó tướng, tướng lĩnh địch và thức thần đánh bằng đúng chỉ số ở bảng Tướng trong mọi trận. Máu công trình bằng Độ bền ghi ở bảng công trình (`baseDurability` và `durability`). Lính và quái phá công trình mạnh gấp `ASSAULT.troopVsBuilding` lần, tường thì `troopVsWall` lần, để lính vẫn có việc. Hàng **Tướng ta** trên trang chọn trận tính bằng `squadFieldStats` (`battle/defense/heroField.ts`), cũng là hàm mà trận dùng.
- **Quân canh:** lính đứng đúng chỗ đã xếp, địch tới gần thì xông ra, đuổi xa quá thì quay về. Tướng lĩnh canh quanh Nhà chính và dùng bộ chiêu rút gọn. Ở những làng đầu tướng lĩnh còn yếu, tới làng 14 mới đủ sức (`keeperPower`).
- **Viện binh:** từ làng 3 có một đợt, từ làng 10 có hai đợt. Quân làng bên kéo tới khi người giữ đã ngã hết, hoặc khi làng mất 40% rồi 68% số nhà. Mất quá 88% thì không ai tới nữa. Từ làng 10, đợt cuối có một tướng dẫn. Mang càng nhiều Phó tướng thì viện binh càng đông. Đi một mình thì không có.
- **Làng vỡ:** khi không còn ai giữ và viện binh đã hết, lửa lan khắp làng. Mỗi giây lửa đốt 5% máu từng công trình, đòn lên nhà mạnh gấp 2,5 lần và Khí thế đầy ngay. Luật ở `src/battle/assault/relief.ts`, số liệu ở `RELIEF` trong `src/config/assault.ts`, kiểm thử ở `tests/relief.test.ts`.

### Công trình phòng thủ và Doanh trại

Số liệu ở `src/config/towers.ts`, dùng chung cho làng của người chơi và làng địch. Mỗi cấp thêm 13% sát thương gốc, mỗi bậc nhân thêm 1,08.

| Công trình | Mở ở Nhà chính cấp | Tầm (ô) | Sát thương cấp 1 | Đặc điểm |
| --- | --- | --- | --- | --- |
| Doanh trại | 1 | | | Thêm chỗ quân, mở quân công thành |
| Tháp Tên | 1 | 8 | 26 | Bắn nhanh, bắn được quân bay |
| Hỏa Pháo | 1 | 7 | 62 | Chỉ bắn quân đi bộ |
| Bẫy Chông | 1 | 1,1 | 150 | Nằm ẩn, sập một lần rồi tự gài lại sau trận |
| Máy Ném Đá | 4 | 10 | 74 | Nổ lan, không bắn được kẻ áp sát trong 3 ô |
| Trụ Băng | 6 | 6,5 | 15 | Làm chậm cả nhóm |
| Nỏ Thần | 9 | 10,5 | 170 | Nhắm kẻ nhiều máu nhất, xuyên giáp |
| Tháp Sấm | 11 | 6 | 58 | Sét lan, tầm ngắn |

### Quân công thành

Sáu loại lính này nền văn minh nào cũng dùng được (`src/config/siegeTroops.ts`). Chúng để riêng khỏi `TROOP_DEFS`, vì các trận khác đếm đúng 20 loại lính kia.

| Mã | Lính | Mở ở Doanh trại cấp | Chỗ quân | Cách đánh |
| --- | --- | --- | --- | --- |
| `20` | Lính Thuốc Nổ | 1 | 2 | Chạy tới bức tường gần nhất rồi nổ, không đứng gác được |
| `22` | Đạo Tặc | 1 | 1 | Nhanh nhất, tìm mỏ và kho, đánh nơi ấy đau gấp đôi |
| `21` | Khổng Lồ | 3 | 5 | Nhiều máu, tìm công trình phòng thủ |
| `23` | Khinh Khí Cầu | 6 | 5 | Bay, thả bom xuống công trình phòng thủ |
| `24` | Pháp Sư Lửa | 10 | 4 | Đánh xa, nổ lan |
| `25` | Hỏa Phượng | 15 | 15 | Bay, phun lửa cả vùng |

### Giữ làng

Màn số `n` là quân của làng địch số `n` kéo sang, cùng tướng lĩnh và cùng loại lính (`src/config/hold.ts`). Qua màn 25 thì quay lại từ làng đầu, mạnh hơn.

- **Xếp quân:** chọn thẻ rồi chạm ô trống để đặt, chạm người đã đặt để nhấc lên. Bố trí lưu ở `army.assault.guard` và dùng luôn cho Đấu người chơi. Chưa xếp thì game dùng cách xếp sẵn (`src/systems/garrison.ts`). Chỗ quân canh bằng một nửa chỗ quân đi đánh cộng 3, tối đa 40.
- **Trận đấu:** ba đợt địch tới từ ba hướng, đợt cuối có tướng lĩnh. Cờ đánh số chỉ chỗ đổ bộ. Nhà chính còn đứng khi hết địch hoặc hết 3 phút 30 giây là thắng. Tướng gục thì đứng dậy sau 20 giây với 60% máu.
- **Nhịp đợt:** dọn sạch một đợt trong 10 giây thì thời gian chờ đợt sau còn 45% (`HOLD.swiftMs`, `HOLD.hurry`). Màn 15 với năm tướng trước đây mất 210 giây, nay khoảng 45 giây.
- **Thưởng:** lần đầu giữ được màn `n` nhận thưởng với mã `hold:stage:<n>`. Tiến độ tách khỏi Thủ thành cũ. Thua không mất gì.
- **Đánh thử:** đem quân mình đánh làng mình. Làng dựng đúng như người khác gặp ở Đấu người chơi.

### Khí thế và Xung phong

Có ở mọi trận trên sân làng, trừ Đấu người chơi và Đánh thử (`raid.noCharge`).

- **Tích:** vào trận có sẵn 30%, mỗi giây thêm 1%. Hạ hết một đợt thường được 60%, đợt toàn boss hoặc tướng được 140%. Đánh làng được 220% cho cả ngôi làng, Săn boss được 260% cho cả thanh máu. Một tướng phe mình ngã thì thêm 25%.
- **Dùng:** đầy 100% thì bấm nút Xung phong hoặc phím R. Bật Tự chiêu tướng thì máy bấm giúp khi địch đã ở gần.
- **Tác dụng trong 6 giây:** cả phe chạy nhanh gấp 1,35 lần, thêm 30% tốc đánh và 25% sát thương. Ngay lúc hô, địch ở gần bị đẩy lùi và choáng 0,6 giây, chiêu 1 và chiêu 2 của mọi tướng hồi xong, ai đang bị choáng hoặc bị trói thì thoát ra.
- **Thử trận:** phe đỏ cũng có Khí thế, tính giống hệt và tự dùng.
- **Trong mã:** luật ở `src/battle/assault/charge.ts`, số liệu ở `CHARGE` trong `src/config/field.ts`, nút ở `src/ui/assault/ChargeButton.ts`, kiểm thử ở `tests/charge.test.ts`. Địch nào vào sân giữa trận cũng phải được `enroll`, không thì hạ nó không được Khí thế.

### Máy quay và khoảnh khắc lớn

- **Trên sân trống,** máy quay giữ khung hình quanh hai đội.
- **Trong làng,** máy quay tới gần chỗ đánh nhau đông nhất (`src/scenes/assault/hotSpot.ts`, số liệu ở `VILLAGE_CAM` trong `AssaultScene.ts`). Ở Đánh làng, máy chỉ tự đi khi quân đã thả hết.
- **Người chơi luôn được ưu tiên:** kéo sân thì máy nghỉ 4 giây. Tự phóng to hoặc thu nhỏ trong làng thì máy không tự đi nữa tới hết trận. Đang lái tướng thì máy theo tướng đó.
- **Khoảnh khắc lớn** nằm ở `src/scenes/assault/drama.ts`: hai hàng quân va vào nhau, hạ liên tiếp, Xung phong, làng vỡ, boss gục, người cuối cùng ngã. Kẻ gục văng theo hướng đòn đánh (`fling.ts`), cờ cắm xuống lúc Xung phong (`warFlag.ts`).
- **Không khí của sân** ở `ambience.ts`: tuyết, lá, cánh hoa, tàn lửa, đom đóm, bụi cát.
- **Chữ lớn giữa màn** đi qua `hud.title()`. Mỗi lúc chỉ có một lời. Lời gọi với `soft` thì nhường lời đang hiện.
- **Bật Giảm hiệu ứng** thì không quay chậm, không hất xác, không có hạt bay, và máy quay trong làng đứng yên.
- Mọi thứ ở mục này chỉ đọc trận. Mô phỏng báo sự kiện, phần vẽ không tự đoán.

### Đánh trên sân trống và Thử trận

Vượt ải, Tháp, đánh chiếm ô Lãnh thổ và Thử trận dùng `AssaultSim` với `role: 'hold'` và `field: FieldSpec`, không có công trình. Hai phe đứng hai bên đường giữa rồi cùng tiến lên.

- **Chỗ đứng:** `src/config/field.ts`. Ghi theo hai trục `along` (về phía địch, phe mình là số âm) và `across`, nên một đội hình dùng được cho màn ngang (địch bên phải) và màn dọc (địch phía trên).
- **Quân địch:** `src/battle/assault/fieldSides.ts` đổi quân có sẵn của từng chế độ sang sân mới, vẫn nhân `enemyBuffFor`. Boss dùng bộ chiêu của Thú triều và được bù sức ở `fieldBoss`, đo bằng cách cho cùng một đội đánh cùng một ải ở cả hai sân. Mỗi Phó tướng cho boss thêm 50% máu.
- **Bầy địch:** các ải, tầng tháp và ô đất soạn cho một tướng. Mang thêm Phó tướng thì có một, hai rồi ba đợt bầy ra trước đội đã soạn, mỗi đợt có con đầu đàn, đợt sau tràn ra cả hai bên sườn. Đi một mình thì ải thường chỉ thêm một bầy nhỏ, ải có boss giữ nguyên. Luật ở `src/battle/assault/horde.ts`, số liệu ở `HORDE` trong `src/config/field.ts`. Không dùng số ngẫu nhiên, nên cùng đội thì gặp cùng một bầy. Thẻ ải và thẻ tháp đếm bằng `fieldBeasts`.
- **Nhịp đợt:** đợt trước còn 35% quân thì đợt sau đã kéo tới. Tướng còn đứng hồi 12% máu trước mỗi đợt bầy, 30% trước đợt có boss và trước mỗi đợt ở ô Lãnh thổ, vì lính đã ngã không gọi thêm được.
- **Nền sân:** bảy tranh ở `src/config/battlefields.ts`, mỗi vùng một tranh. Ô Lãnh thổ của một nền văn minh dùng nền làng của nền đó. Sân tối (`isDarkGround`: núi lửa, bóng tối, hầm mỏ) đặt `fx.meadow` là `false` để ánh sáng của chiêu cộng thẳng lên nền. Màu bụi lấy từ `fx.dirt`. Cắt tranh bằng `python tools/cut_battlefields.py`, câu lệnh vẽ ở `docs/TRANH_CHIEN_TRUONG.md`.
- **Thử trận:** hai phe cùng cấp tướng, cấp lính và cộng hưởng. Tướng phe đỏ được bù sức nhẹ ở `sandboxFoe` từ cấp 60, vì tướng thống lĩnh của phe xanh không bị choáng. Hết giờ thì bên còn nhiều máu hơn thắng.
- **Giữ khoảng cách:** `src/battle/assault/bodies.ts`. Sau chiêu lướt, hai người khác phe đứng lọt vào thân nhau thì trượt ra và đứng cạnh nhau. Thân to (Kael hóa rồng, Pháp Tướng, Mahoraga) giữ xa hơn, và người đánh nó cũng với xa hơn đúng phần đó. Chỉ có trên sân trống.
- **Nhớ đội hình:** `src/systems/fieldStore.ts`, khoá `mythicEmpires.fieldLayouts` trên máy, không nằm trong bản lưu vương quốc.
- **Không còn trên sân mới:** nút Đỡ, thanh Thế, địa thế, mỏ vàng và gọi lính giữa trận. Trí Chiến, Đối luyện, Ải Thu Phục, Phòng thử chiêu và trận mở đầu vẫn ở Đấu trường.
- Kiểm thử ở `tests/field.test.ts`.

### Săn boss

Một trận với La Hầu, Thần Nhật Thực, giữa bãi cỏ trống. Số liệu ở `src/config/hunt.ts`.

- **Lượt săn:** trả lời đúng 10 câu trắc nghiệm thì được một lượt. Lượt cộng dồn, trả lời sai không bị trừ. Lượt chỉ trừ khi người đầu tiên xuống sân.
- **Trận đấu:** 6 phút, 820.000 máu, sức đánh 11.000. Mỗi Phó tướng cho boss thêm 14% máu. Xếp quân như Đánh làng, cách boss ít nhất 5 ô. Ngày 02/01/2027 máu tăng từ 780.000 để bù cho Xung phong.
- **Ba pha** theo ba kiểu nhật thực: Một phần, Hình khuyên khi còn 65% máu, Toàn phần khi còn 30%. Pha sau ra chiêu nhanh hơn, mạnh hơn và trời tối hơn.
- **Tám chiêu.** Tên chiêu và cách né hiện dưới thanh máu:

| Chiêu | Cách né |
| --- | --- |
| Tàn Nhật Trảm | Vòng ra sau lưng |
| Nhất Trảm | Lùi ra |
| Phi Nhật Luân | Rời đường bay, lưỡi hái còn quay về |
| Xung Nhật | Né sang bên |
| Thiên Trụy | Chạy khỏi cái bóng |
| Mưa Nhật Hoa | Rời các vòng đỏ |
| Hắc Nhật | Vào sát chân La Hầu |
| Toàn Thực | Phá khiên, hoặc vào vòng sáng |

- **Lúc kiệt sức:** sau Hắc Nhật và khi bị phá khiên Toàn Thực, La Hầu đứng yên vài giây, giáp giảm từ 230 còn 50.
- **Thưởng:** 12.000 vàng, 8.000 gỗ, 5.000 đá và 1% cơ hội nhận tướng [La Hầu](#la-hầu) ở cấp 61. Đã có La Hầu thì lần trúng sau đổi thành 2.000 XP cho tướng này.
- **Đo ngày 02/01/2027:** năm tướng cấp 80 hạ La Hầu trong khoảng 200 giây, năm tướng cấp 100 khoảng 100 giây, mỗi trận Xung phong 3 đến 5 lần.
- **Trong mã:** nhịp đánh và ba pha ở `src/battle/assault/hunt.ts`, từng chiêu ở `huntMoves.ts`, lượt săn ở `src/systems/huntPass.ts`, thưởng ở `huntReward.ts`. Phần vẽ ở `src/scenes/assault/hunt/`, giao diện ở `src/ui/assault/HuntHud.ts` và `src/ui/campaign/huntPage.ts`, kiểm thử ở `tests/hunt.test.ts`.

### Thú triều

Quái và boss tràn từng đợt vào làng của người chơi cho tới khi Nhà chính sập. Cách xếp quân dùng chung với Giữ làng. Số liệu ở `src/config/tide.ts`.

- **Đợt quái:** quét sạch đợt trước thì đợt sau tới sau 4,5 giây. Quét sạch trong 10 giây thì thời gian chờ còn 45% (`TIDE.swiftMs`, `TIDE.hurry`). Chưa quét sạch thì đợt sau vẫn tới sau 42 giây, đợt có boss là 75 giây. Mỗi đợt máu và sức đánh của quái tăng 13%. Quái tới từ một phía ở ba đợt đầu, sau đó tăng dần lên ba phía. Mỗi ngày hướng tới khác nhau, cờ đỏ và mũi tên chỉ trước hướng của đợt kế.
- **Chặng:** 5 đợt là một chặng, mỗi chặng một bầy và một boss ở đợt cuối. Thứ tự boss là Cổ Thụ Ma Thần, Viêm Ma Vương, Nữ Hoàng Băng, Pharaoh Bất Tử, Chúa Tể Hắc Ám, Vô Minh. Qua đợt 30 thì quay lại từ chặng đầu, mỗi đợt boss có hai boss.
- **Bắt đầu từ chặng sau:** kỷ lục hơn đầu một chặng ít nhất 5 đợt thì được bắt đầu từ chặng đó (`tideStarts`). Người chơi chọn trước số Ân Điển đáng lẽ đã có (`tideGifts`). Của cải chỉ tính cho các đợt thật sự đánh. Bắt đầu từ đợt 36 thì tới được khoảng đợt 44 trong 227 giây, đánh từ đầu mất 661 giây để tới đợt 42.
- **Boss:** dùng tranh, tên chiêu và ba giai đoạn của Đấu trường, nhưng tầm chiêu tính theo ô làng và không có thanh Thế. Choáng chỉ ăn 35% thời gian, tối đa 0,6 giây, rồi boss miễn choáng 4 giây. Hạ xong boss thì nhà còn đứng hồi 40% máu và người chơi có tối đa 11 giây nghỉ.
- **Né chiêu:** Phó tướng tự bước ra khỏi vùng đỏ. Tướng dẫn đầu chỉ né khi người chơi điều khiển, kể cả lúc bật Tự động. Đã lái ra khỏi vùng đỏ thì máy không kéo tướng vào lại và khoan tung chiêu cho tới khi vùng nổ xong.
- **Công trình:** nhà sập thì tới hết trận mới có lại. Nhà còn đứng hồi 6% máu sau mỗi đợt. Làng thật không mất gì.
- **Ân Điển:** cứ quét sạch 2 đợt thì trận dừng để chọn 1 trong 3 thẻ. Sau 12 giây game tự lấy thẻ đầu. Khi chọn nhiều thẻ liền nhau ở đầu trận thì mỗi thẻ có 5 giây.
- **Thưởng:** đợt `n` quét sạch lần đầu có thưởng với mã `tide:wave:<n>`, đợt có boss được gấp đôi. Kỷ lục lưu ở `army.assault.tide`. Kỷ lục Tử thủ cũ (`army.bestEndlessWave`) vẫn nằm trong bản lưu nhưng không hiện nữa.
- **Mã:** đợt quái ở `src/battle/assault/tide.ts`, quái ở `beasts.ts`, boss ở `tideBoss.ts`, vùng chiêu ở `zones.ts`. Phần vẽ ở `src/scenes/assault/{beastView,bossZones,tideEvents}.ts`, giao diện ở `src/ui/assault/TideHud.ts` và `src/ui/campaign/tidePage.ts`.

### Sửa làng

Mở bằng nút **Sửa làng** cạnh nút phóng to, trong bảng Xây dựng, hoặc ở trang Giữ làng. Mọi thay đổi nằm trên bản nháp. Làng thật chỉ đổi khi bấm **Lưu**.

- **Dời:** chạm công trình để chọn, rồi kéo. Chạm một ô tường rồi bấm **Cả dải** để chọn đoạn thẳng, bấm **Cả tường** để chọn mọi ô nối liền. Nút **Xoay** quay dải tường 90 độ.
- **Khay:** **Cất vào khay** nhấc phần đang chọn, **Cất hết** dọn trống cả làng. Chọn thẻ trong khay rồi chạm sân để đặt. Cầm thẻ tường thì kéo trên sân để vẽ một dải. Phải đặt hết ra sân mới lưu được.
- **Tầm bắn:** hiện vùng bắn của mọi tháp canh. Chọn một tháp thì luôn thấy vùng bắn của nó.
- **Đánh thử:** đem quân mình đánh vào bản nháp. Đánh xong quay lại đúng chỗ đang sửa.
- **Mẫu:** ba ô, lưu ở `layouts` trong bản lưu. Công trình xây sau khi cất mẫu sẽ vào khay khi dùng mẫu đó.
- **Phím:** Ctrl+Z hoàn tác, R xoay, Delete cất vào khay, Esc bỏ chọn.

Luật ở `src/systems/layoutEditor.ts` (không có Phaser, kiểm thử ở `tests/layoutEditor.test.ts`), phần bản đồ ở `src/world/LayoutController.ts`, giao diện ở `src/ui/layout/LayoutBar.ts`. Bản nháp nằm ở `game().layout`.

### Trong mã

- `AssaultSim` (`src/battle/assault/`) kế thừa `DefenseSim`, nên tướng, thức thần và trang bị dùng đúng bộ chiêu `defenseKit`. Phần riêng của làng gồm lưới đường đi, tường, tháp, quân canh và các đợt đổ bộ nằm ở các tệp cạnh đó.
- `src/scenes/assault/job.ts` biến một `RaidGoal` thành bản mô tả trận. `AssaultScene` chỉ đọc bản này nên không hỏi đang ở chế độ nào.
- Thêm làng hoặc đổi quân canh: sửa `BORDER` và `CIV_VILLAGES` trong `src/config/assault.ts`.
- Kiểm thử: `assault`, `assaultSim`, `assaultManager`, `garrison`, `hold`, `relief`, `charge`, `field`, `hunt`, `tide` và `tideBalance` trong `tests/`.
- Thử nhanh ở `?dev`: `__bus.emit('ui:enterAssault', { kind: 'village', no: 1 })`, `{ kind: 'hold', stage: 1 }`, `{ kind: 'tide' }`, `{ kind: 'hunt' }`, `{ kind: 'stage', no: 1 }`, `{ kind: 'floor', no: 1 }`, `{ kind: 'sandbox' }`, `{ kind: 'home' }` hoặc `{ kind: 'drill' }`.

## Đấu người chơi

Trang **Đấu người chơi** trong Viễn chinh. Bạn đánh thẳng vào làng thật của người khác, trên sân và luật của Đánh làng. Bên thủ không cần đang mở game: tường, tháp, quân và tướng họ đã xếp tự giữ làng.

- **Làng của người thủ:** máy chủ đọc công trình, cấp tướng, cấp lính và chỗ đứng gác từ bản lưu của họ (`src/systems/pvpVillage.ts`). Công trình đang xây dở không tính. Ai có Nhà chính và một tướng thì đã có làng để đánh, chưa xếp quân thì dùng cách xếp sẵn.
- **Tướng giữ làng:** dùng bộ chiêu thật, khác với tướng lĩnh của làng máy. Kael hóa rồng khi có địch, Megumi gọi các thức thần người thủ đã thu phục, Chú Cuội mở Lãnh Địa Mặt Trăng.
- **Thắng thua:** từ một sao là thắng. Một, hai, ba sao nhận 60%, 80%, 100% điểm hạng và thưởng. Không có sao nào thì mất điểm.
- **Tìm đối thủ:** người chơi gần điểm hạng nhất. Thiếu người thì game thêm đối thủ ghi rõ là Máy, được nửa số điểm và không cướp được. Trước khi đánh xem được làng của họ mà chưa mất lượt.
- **Chế độ cướp:** mỗi người tự bật hoặc tắt. Chỉ khi cả hai bên cùng bật mới có nút Cướp tài nguyên. Mỗi lần cướp được tối đa 10% số vàng, gỗ, đá vượt mức 1.000, trần 5.000 mỗi loại, không lấy Tri thức. Số thật tính theo những công trình chứa của cải đã phá, và phải có ít nhất một sao mới mang về được. Bị cướp xong có khiên 8 giờ. Đi cướp xong phải để chế độ này bật thêm 24 giờ.
- **Giới hạn:** 10 lượt đánh trong 24 giờ, cùng một người thì cách 12 giờ. Máy chủ trừ điểm ngay khi bắt đầu và trả lại khi thắng, nên rời trận giữa chừng tính là thua.

Luật và số liệu ở `src/config/pvp.ts`, dùng chung cho game và máy chủ. Máy chủ ở `server/pvp.ts` (đường dẫn `/api/pvp/v2*`), hai bảng `pvp_players` và `pvp_matches` ở `migrations/0002_pvp.sql`. Máy chủ không sửa bản lưu: phần được và mất nằm chờ, game nhận khi mở lại, mỗi trận một lần. Kiểm thử ở `tests/pvp.test.ts` và `tests/pvpServer.test.ts`.

Khi đăng bản này lên Cloudflare, phải đăng game và máy chủ cùng lúc. Kho dữ liệu dùng lại hai bảng cũ nên không cần migration mới. Trang còn mở từ bản cũ gọi đường dẫn cũ `/api/pvp` và nhận mã 426 kèm lời nhắc tải lại trang.

Chưa có: trả thù, xem lại trận, bảng xếp hạng theo mùa. Kết quả trận do máy người đánh báo về. Máy chủ chỉ chặn trận thắng nhanh bất thường và báo hai lần, nên người biết sửa code vẫn khai gian được.

## Bản đồ lãnh thổ

Trang "Lãnh thổ" trong Viễn chinh vẽ bản đồ bằng SVG (`src/ui/territory/TerritoryView.ts`) phủ trên tranh Gemini (vẽ ngày 13/12):

- `assets-src/territory/world_map.png`: nền thế giới 2048×2048 nhìn từ trên xuống. Thành người chơi ở giữa, sáu vùng quanh thành theo thứ tự vòng của `buildTerritoryMap`: rừng ở trên, đồng ruộng trên phải, núi chùa dưới phải, núi lửa ở dưới, hồ bạch dương dưới trái, sa mạc phế tích trên trái. Đổi thứ tự vùng trong `src/config/territory.ts` thì nền không còn khớp.
- `assets-src/territory/tile_icons.png`: lưới 3×2 nền hồng tím gồm rừng, mỏ, làng / đền, thủ phủ, thành người chơi.
- `assets-src/territory/faction_flags.png`: lưới 3×2 nền hồng tím gồm cờ hoaquason, longtoc, tamquoc / nguyettoc, hoangco, wild.

`npm run territory` (`tools/extract_territory.py`) xoá dấu ngôi sao Gemini trên nền, tách nền hồng tím, cắt từng ô và ghi WebP vào `public/assets/territory/` (`world_map.webp` 1600×1600, `icon_<loại>.webp`, `flag_<phe>.webp`).

### Đối thủ trong ô

Từ 31/12/2026, trận chiếm ô đánh trên sân trống (`src/battle/assault/fieldSides.ts`). Hai gạch đầu dòng cuối của mục này nói về Đấu trường và nay chỉ còn đúng cho Đối luyện.

- Vùng quái (Rừng, Hang Nham Thạch, vùng nhà) gặp quái của Tháp thử thách (`tileEnemies`).
- Ô của nền văn minh khác gặp một tướng phe đó dẫn lính phe đó (`tileArmy`):
  - Ô thường có 2 lính (cận chiến, đánh xa). Ô tinh anh thêm lính đỡ đòn. Thủ phủ thêm lính hỗ trợ.
  - Phe có hai tướng (Long Tộc) thì chia theo mã ô.
  - Tướng địch cùng cấp với ô. Máu và sức đánh nhân `ARMY_POWER` (0,62 ở cấp 0, giảm 0,0024 mỗi cấp). Lính địch cấp bằng cấp ô chia 6.
- Tướng địch dùng đủ kỹ năng đã mở theo cấp. `BattleSim` giữ trạng thái riêng của mỗi tướng trong một `HeroCtx`, nên mã kỹ năng chạy chung cho cả hai bên. AI ở `foeThink` bấm cùng các nút như người chơi.
- `ArenaScene` vẽ tướng địch bằng chính các hàm vẽ tướng của người chơi, đổi trạng thái qua `withFoeView`. Lính địch dùng thêm một `ArmyRenderer`, thanh máu màu đỏ.

### Giữ ô khi địch phản công

Trận chiếm ô đánh trên sân trống. Trận giữ ô thì chơi như Giữ làng: ô có một ngôi làng nhỏ dựng theo cấp ô (`tilePlan` trong `src/battle/assault/setup.ts`), người chơi xếp quân rồi giữ Nhà chính trước ba đợt địch. Cách xếp quân ở đây chỉ dùng cho trận đó, không đổi bố trí của làng chính. Thắng thì giữ ô, thua thì mất ô.

## Lò rèn

Công trình tiện ích 4×4, mở khi Nhà chính đạt cấp 3, mỗi làng một cái. Tăng máu, sát thương và lượng hồi máu của lính trong mọi trận, kể cả Đánh làng và lính đứng gác ở Giữ làng: thêm 3% mỗi cấp và 5% mỗi lần lên bậc (cấp 25 là 95%). Thủ không đổi. Tranh 5 bậc ở `assets-src/buildings/forge_tiers.png`, cắt bằng `npm run buildings`.

## Giếng Ước và Chợ đổi

Nút **Giếng Ước** ở cột phải (phím G) mở bảng có hai thẻ. Số liệu ở `src/config/gacha.ts`, logic ở `src/systems/GachaManager.ts`, giao diện ở `src/ui/panels/WishPanel.ts`, màn mở rương ở `src/ui/wish/`, kiểm thử ở `tests/gacha.test.ts` và `tests/wishReveal.test.ts`. Phần thưởng đã ghi vào bản lưu trước khi màn mở rương chạy, nên đóng trang giữa chừng không mất gì.

**Quay thưởng.** Rương Gỗ tốn 1.000 gỗ một lượt, Rương Đá tốn 1.000 đá, Rương Vàng tốn 1.000 vàng. Mười lượt trả đủ giá 10 lượt và chắc chắn có ít nhất một món Sử thi. Rương Vàng có hai tướng riêng: Huyền thoại luôn là Megumi, Thần thoại luôn là Dương Tiễn. Mỗi tướng có bộ đếm bảo hiểm riêng.

| Độ hiếm | Tỷ lệ | Phần thưởng |
| --- | --- | --- |
| Phổ thông | 61,99% (Rương Vàng 61,989%) | 200 đến 500 vàng, hoặc 100 đến 200 gỗ hay đá loại kia |
| Hiếm | 28% | 3 đến 8 tri thức, hoặc 100 đến 300 XP cho đội hình |
| Sử thi | 10% | 5 đến 10 mảnh tướng, hoặc 2.000 vàng |
| Huyền thoại | 0,01% | Trọn một tướng, đủ mảnh để mở |
| Thần thoại | 0,001%, chỉ ở Rương Vàng | Trọn Dương Tiễn |

- Bảo hiểm Thần thoại: quay đủ 5.000 lượt Rương Vàng (`MYTHIC_PITY`, tính cả lượt miễn phí dùng ở rương này) mà chưa ra Dương Tiễn thì lượt đó chắc chắn ra, rồi đếm lại từ đầu. Lượt của Rương Gỗ và Rương Đá không tính. Đến hạn cùng lúc với Megumi thì Dương Tiễn ra trước, Megumi ra ở lượt kế. Trúng Dương Tiễn không làm mất số lượt đã góp cho Megumi.
- Đã có Dương Tiễn mà ra lần nữa thì đổi thành 2.400 XP cho tướng đó.
- Lúc ra Thần thoại, rương tắt sáng và một con mắt mở ra trước khi thẻ hiện (`src/ui/wish/heavenEye.ts`). Muốn xem lại thì mở `?dev`, gõ `__mythic.data.gacha.goldSinceMythic = 4999` trên console rồi quay Rương Vàng một lượt.
- Bảo hiểm Huyền thoại: quay đủ 300 lượt (`LEGENDARY_PITY`, tính cả lượt miễn phí) kể từ lần Huyền thoại trước mà chưa ra thì lượt đó chắc chắn ra Huyền thoại, rồi đếm lại từ đầu. Bảng hiện số lượt còn lại. Bản lưu cũ bắt đầu đếm từ 0.

- Mảnh tướng rơi từ tướng của mọi nền văn minh, trừ tướng độc quyền (Kael). Rương Gỗ ra mảnh tướng Hoa Quả Sơn và Nguyệt Tộc với xác suất 70%, Rương Đá ra mảnh tướng Long Tộc, Tam Quốc và Hoang Cổ với xác suất 70%.
- Đủ mảnh thì mở tướng ở cấp 1. Tướng Hiếm cần 30 mảnh, Sử thi 50, Huyền thoại 80, bảy tướng năm bậc 50 (`SHARDS_BY_RANK`, `shardsToUnlock`). Mảnh của tướng đã có đổi ngay thành XP cho tướng đó (1 mảnh = 20 XP).
- Tướng mở từ giếng được giữ dù khác nền văn minh của tài khoản. Bảng Quân đoàn hiện thêm lính của phe tướng đó để nâng cấp.
- Không giới hạn số lượt mỗi ngày. Trả lời đúng 5 câu trong ngày thì được một lượt miễn phí.

**Chợ đổi.** Tỷ giá cố định: 300 gỗ hoặc 300 đá đổi 100 vàng; 300 gỗ đổi 150 đá và ngược lại; 100 vàng đổi 200 gỗ hoặc 200 đá. Mỗi mục có nút đổi 1 lần, 10 lần và tối đa.

## Cấu trúc mã nguồn

```
src/
  main.ts                 Khởi động: tải dữ liệu, tạo giao diện, tạo Phaser
  config/
    heroes.ts             Dữ liệu tướng, kỹ năng, thông số cân bằng
    civilizations.ts      Nền văn minh: tên, màu, tên lính, tài nguyên nâng cấp lính
    kaelFrames.json       Điểm neo, nắm tay, vai của khung Kael (do tools/extract_kael.py tạo)
    constants.ts          Kích thước lưới 60×60, ô 32×18, khoá lưu, thông số camera
    evolution.ts          Bậc tiến hóa, màu bậc, đường tăng chi phí và thời gian
    buildings.ts          Dữ liệu công trình: kích thước, chi phí gốc, chỉ số theo cấp, điều kiện, tranh theo bậc
    resources.ts          Tên và biểu tượng tài nguyên
    journey.ts            Mục tiêu của Hành trình; ages.ts: Kỷ Nguyên; playerLevels.ts: quà lên cấp
    campaignStars.ts      Sao và rương của Vượt ải; campaignMap.ts: toạ độ ải trên bản đồ
    wits.ts               Boss, tật và số liệu của Trí Chiến
    assault.ts            Đánh làng: luật, 25 làng địch, chỗ quân, của cải; hold.ts: các màn Giữ làng
    towers.ts             Tháp canh, bẫy và Doanh trại; siegeTroops.ts: sáu loại quân công thành
    pvp.ts                Luật Đấu người chơi, dùng chung với máy chủ
    bosses.ts             Nội tại, giai đoạn, chiêu và luật chung của sáu boss Đấu trường
    field.ts              Sân trống: chỗ đứng, bầy địch (HORDE), Khí thế và Xung phong (CHARGE), Thử trận
    battlefields.ts       Nền sân của từng vùng, màu bụi, sân nào tối
    tide.ts, hunt.ts      Thú triều: loài quái, đợt, chặng; Săn boss La Hầu: máu, ba pha, nhịp chiêu
    kael.ts, nhatthuc.ts, giant.ts  Long Huyết và dạng rồng của Kael; mặt trời của La Hầu; dạng biến hình có giờ
    allyKit.ts, soloTraits.ts  Bộ chiêu và nội tại của tướng tự đánh (Phó tướng, tướng địch)
    courts.ts, terrain.ts Mười một sân đấu và địa thế của từng vùng
    guide.ts, tips.ts     Nội dung bảng Hướng dẫn và mẹo ở màn chờ
    villagers.ts, villageDecor.ts  Dân làng và đồ trưng theo kỷ nguyên
    wallFrames.json       Khung hình tường làng (do tools/cut_sheets.py tạo)
    duongtienFrames.json  Con mắt thứ ba, chó săn, chim ưng, búa của Dương Tiễn (do tools/cut_duongtien.py tạo)
    nhatthucFrames.json   Chỗ đứng và tâm mặt trời của từng dáng La Hầu (do tools/cut_nhatthuc.py tạo)
    spriteMeta.json       Điểm neo của từng sprite (do tools/extract_sprites.py tạo)
  core/
    types.ts              Kiểu dữ liệu dùng chung, gồm cấu trúc bản lưu
    EventBus.ts           Sự kiện giữa hệ thống, thế giới và giao diện
    GameContext.ts        Gom các hệ thống của một ván chơi
  systems/                Logic thuần, không phụ thuộc Phaser, có kiểm thử
    iso.ts                Đổi toạ độ ô và toạ độ màn hình
    villagePath.ts        Tìm đường cho tướng và dân làng, né công trình
    villageArt.ts         Tranh công trình nào phải có ngay, tranh nào tải ngầm
    wallShape.ts          Hình của một ô tường, suy ra từ các ô kề bên
    arcSteps.ts           Số đoạn của một cung tròn theo bán kính
    journey.ts, ages.ts, campaignStars.ts, wits.ts  Tiến độ và nhận thưởng của bốn phần mới
    BuildingManager.ts    Đặt, di chuyển, nâng cấp, điều kiện tiến hóa, hẹn giờ, sản xuất, chống chồng lấn
    sharpness.ts          Quyết định lúc nào giảm và trả lại độ nét của canvas
    ResourceManager.ts    Cộng, trừ, kiểm tra tài nguyên
    PlayerManager.ts      Tên, kinh nghiệm, cấp người chơi
    SaveManager.ts        localStorage, chuyển đổi dữ liệu v1, sửa bản lưu hỏng
    TroopManager.ts       Cấp lính, giá gọi, giá nâng cấp, kỷ lục của hai chế độ đã gỡ
    AssaultManager.ts     Sao, của cải, đội quân và màn Giữ làng đã qua
    villageGen.ts         Dựng làng địch từ mã sinh
    garrison.ts           Ai đứng gác ở ô nào; ownVillage.ts: làng và quân canh của người chơi
    pvpVillage.ts         Đọc làng của đối thủ từ bản lưu (máy chủ dùng chung)
    fieldStore.ts         Nhớ đội hình trên sân trống; huntPass.ts, huntReward.ts: lượt săn và thưởng Săn boss
    learning/
      types.ts            Hợp đồng LearningProvider
      QuestionBankProvider.ts  Hỏi từ ngân hàng câu hỏi của web học tập (dùng hiện tại)
      LocalQuizProvider.ts  Câu hỏi toán mẫu sinh trên máy
      ApiLearningProvider.ts  Khung nối website học tập (chưa bật)
      RewardService.ts    Cộng phần thưởng, chống nhận trùng theo mã thưởng
      LearningService.ts  Tính thưởng theo Học viện, Kho vàng, chuỗi đúng, độ khó
  scenes/
    BootScene.ts          Tải ảnh, tạo texture tường và hiệu ứng
    WorldScene.ts         Bản đồ, công trình, thao tác chạm và kéo
    ArenaScene.ts         Đấu trường PvE: chọn chỗ thả, vòng đời cảnh, nối mô phỏng với hiệu ứng
    arena/                Phần vẽ của Đấu trường: heroDraw, enemyDraw, events, heroFx, stage, shared;
                          wits, witsFx: Trí Chiến; terrainFx: địa thế; bossZones, bossActors, bossEvents: boss
    defense/              Phần vẽ đội tướng trên sân rộng, HeroFieldScene và AssaultScene dùng: units, events, heroFx, shared
    AssaultScene.ts       Mọi trận trên sân làng và sân trống, xếp quân, Đánh thử
    assault/              job (mô tả trận), village, shots, landing, heroMarks, info, arrange (xếp quân), events, outcome;
                          fieldView, sandboxBoard: sân trống và Thử trận; beastView, bossZones, tideEvents: Thú triều;
                          drama, fling, warFlag, hotSpot, ambience: khoảnh khắc lớn, máy quay, không khí sân; hunt/: Săn boss
    HeroFieldScene.ts     Phần điều khiển tướng của các trận theo đội trên sân rộng, AssaultScene kế thừa
    AnimLabScene.ts       Trình xem chuyển động Kael (chỉ ?dev)
  heroes/
    HeroManager.ts        Cấp, XP, thức tỉnh, đội hình tướng
    combo.ts              Nhịp combo 13 đòn và các tư thế theo thời gian
    actions.ts            Thời lượng, tư thế và mốc nghe nhìn của từng hành động
    bloodMoves.ts, dragonMoves.ts  Tư thế Bão Quyền và tư thế của dạng rồng
    kaelArt.ts            Tên khung hình, điểm neo, chọn khung theo tư thế
  battle/
    BattleSim.ts          Mô phỏng trận thuần, bước 10 ms, hàng đợi sự kiện có huỷ
    smoothView.ts         Vẽ chỗ đứng nằm giữa hai bước mô phỏng (xem Tải tranh và tốc độ vẽ)
    arena/                Các phần của BattleSim: combat, allies, troops, enemies, movement, heroAi, types;
                          bosses/: luật chung của boss và mỗi boss một tệp
    DefenseSim.ts         Mô phỏng gốc của các trận theo đội; AssaultSim kế thừa, xem mục DefenseSim
    defense/              Các phần của DefenseSim: commander, combat, subCommanders, solo (vùng chiêu của tướng tự đánh),
                          guards, lane, siege, waves, types
    assault/              Trận trên sân làng: AssaultSim, grid (lưới đường đi), village, towers, troops, defenders,
                          heroes, waves (đợt đổ bộ), setup (dựng cấu hình), autoRaid (máy tự đánh);
                          field, fieldSides, horde, bodies: trận trên sân trống; charge: Khí thế; relief: viện binh, làng vỡ;
                          tide, beasts, tideBoss, zones: Thú triều; hunt, huntMoves: Săn boss
    heroes/               Mỗi tướng một thư mục, tên thư mục là mã tướng:
                          arena.ts / defense.ts là chiêu và bộ móc chiêu (arenaKit, defenseKit),
                          arenaFx.ts / defenseFx.ts là hiệu ứng lúc tung chiêu. arenaKit.ts, defenseKit.ts
                          khai báo các móc và bảng tướng. vfx.ts là hình của chiêu.
                          arenaCast.ts, defenseCast.ts: các bước chung khi tung chiêu.
    vfx/                  Đồ nghề vẽ hiệu ứng: kit, textures, cast
    wits/                 Trí Chiến: rules (luật thuần), WitsDuel (lượt đánh), moves (đòn của từng tướng)
    loadGuard.ts          Tải thêm tranh khi cảnh đang chạy; heroArt.ts: tranh trận theo bậc tướng
    ArmyRenderer.ts       Vẽ lính, đạn bay, hiệu ứng triệu hồi (dùng cho cả hai chế độ)
    KaelRig.ts            Dựng Kael từ khung hình: co giãn, nghiêng, quầng tụ lực, hào quang rồng
    EnemyRig.ts           Đối thủ tập luyện
    HeroPerformer.ts      Âm thanh và hiệu ứng của từng đòn
    FightFx.ts            Hiệu ứng trận chạy theo đồng hồ hiển thị, bảng đếm combo
    fightSettings.ts      Cài đặt chung: đồ họa, các mục ẩn, âm thanh, tốc độ và tự động
  audio/
    audioCore.ts          AudioContext dùng chung, kênh nhạc và kênh tiếng động
    score.ts              Bản nhạc viết bằng nốt (làng, trận, boss)
    Music.ts              Phát nhạc nền
    Sfx.ts                Tiếng động tổng hợp bằng WebAudio
    gameAudio.ts          Nối sự kiện trong game với nhạc và tiếng
  world/                  Phần hiển thị trong Phaser
    CameraController.ts   Kéo, quán tính, zoom chuột và hai ngón, giới hạn camera
    BuildingView.ts       Sprite, huy hiệu cấp, thanh tiến độ, bong bóng thu hoạch
    PlacementController.ts  Bóng xây dựng, xanh/đỏ, tường kéo liên tiếp
    GridOverlay.ts        Lưới, vùng chiếm chỗ, viền chọn
    Effects.ts            Bụi, tia sáng, chữ bay, cột sáng tiến hóa
    ProceduralTextures.ts Hạt sáng, bóng và các hình nhỏ vẽ bằng code
    WallArt.ts            Ghép tường làng từ các mảnh vẽ sẵn
    VillageHero.ts        Tướng đi dạo trong làng
    VillageLife.ts        Dân làng, thú nuôi, mây, chim; VillageDecor.ts: đồ trưng theo kỷ nguyên
    lightArcs.ts          Giảm số điểm của cung tròn (xem Tải tranh và tốc độ vẽ)
    offThreadImages.ts    Giải nén tranh ngoài luồng chính
  ui/                     Giao diện HTML/CSS phủ trên canvas
    Hud.ts                Hồ sơ, thanh tài nguyên, nút chức năng, thanh đặt công trình
    panels/               Cửa hàng, thông tin công trình, xem tiến hóa, học tập, Đại sảnh tướng, hồ sơ
    campaign/             Sảnh Viễn chinh, bản đồ Vượt ải, trang của từng chế độ: assaultPage, holdPage, modePages,
                          raidArmy: chọn quân đi đánh; villagePicture: ảnh nhỏ của làng
    battle/               Màn chờ kéo rèm, thẻ chuẩn bị, thẻ kết quả, dùng chung cho mọi trận;
                          write.ts: ghi số lên bảng trận khi số đổi; bloodBar.ts: huy hiệu Long Huyết; oneLookBar.ts: nút chiêu
    heroes/               Đại sảnh tướng, màn chào tướng mới
    story/                Phim mở đầu, Kỷ Nguyên, Hành trình, màn lên cấp
    wish/                 Màn mở rương của Giếng Ước
    assault/              AssaultHud: giao diện trận trên sân làng; TideHud, HuntHud, BigTitle, ChargeButton
    arena/ArenaHud.ts     Giao diện đấu trường; BossBar.ts: thanh boss; WitsPanel.ts: bảng câu hỏi của Trí Chiến
    army/SummonMenu.ts    Bảng nút gọi lính có cấp và giá, dùng chung hai chế độ
    defense/HeroHud.ts    Khung tướng và nút chiêu của AssaultHud; LanePanel.ts: vàng và thợ mỏ ở Đấu trường; BlessingPicker.ts: Ân Điển
    evolutionUi.ts        Chip bậc, thanh tiến trình, bảng so sánh chỉ số, danh sách điều kiện
    EvolutionBanner.ts    Băng rôn Tiến hóa thành công
    dev/DevPanel.ts       Bảng công cụ của chế độ nhà phát triển
  utils/keyHint.ts        Nhãn nút theo máy: "Phím 1" khi có bàn phím, "Chiêu 1" trên máy chạm
  styles/                 main.css: khung vàng, nền xanh đậm, bố cục điện thoại; mỗi phần mới một tệp riêng
public/assets/            Ảnh dùng khi chạy (sprite đã tách, bản đồ, biểu tượng)
assets-src/               Ảnh gốc bạn cung cấp, không sửa
legacy/                   Mã nguồn bản v1 để tham khảo
tests/                    Kiểm thử bằng Vitest
tools/extract_sprites.py  Script tách sprite công trình
tools/extract_kael.py     Script tách khung hình Kael
tools/cut_sheets.py       Cắt các tấm lưới của Gemini: thẻ chế độ, rương, trang bị, dân làng, tường, lính, công trình phòng thủ
tools/cut_duongtien.py    Cắt hai tấm tư thế, chó săn, chim ưng và búa của Dương Tiễn
tools/cut_nhatthuc.py     Cắt mọi tranh của La Hầu: hai dạng, hiệu ứng lửa, ấn mặt đất, biểu tượng chiêu
tools/cut_gemini_heroes.py  Cắt năm tướng một bộ hình và hàng chạy đổi hai chân (RUNS)
tools/cut_skill_art.py    Cắt hình chiêu lẻ: Kael lửa, vòng lửa, rồng lửa, biểu tượng Xung phong
tools/cut_battlefields.py Xuất bảy nền sân trống
tools/extract_bosses.py   Cắt tranh Chúa Tể Hắc Ám, vật boss dựng, hiệu ứng và huy hiệu nội tại
tools/export_story.py     Xuất tranh truyện mở đầu và bản đồ chiến dịch
tools/apply_scenes.py     Xuất nền trận và biểu tượng Ân Điển
tools/import_learning.mjs Script lấy câu hỏi từ trang web học tập
tools/import_macro.mjs    Script lấy câu hỏi môn Kinh tế vĩ mô (kèm câu LMS)
tools/build_subject.py    Script ghép dữ liệu môn Luật Hiến pháp và Triết học
```

Giao diện dùng HTML thay vì vẽ trong Phaser để chữ tiếng Việt sắc nét trên mọi màn hình và dễ chỉnh bằng CSS.

### Thêm một công trình mới

1. Đặt ảnh vào `public/assets/buildings/<tên>.png`. Ảnh có nền trong suốt, nền cỏ hình thoi ở đáy.
2. Thêm mục vào `BUILDINGS` trong `src/config/buildings.ts` và tên loại vào `BuildingTypeId` trong `src/core/types.ts`.
3. Thêm điểm neo vào `src/config/spriteMeta.json`: `anchorX`, `anchorY` là đỉnh dưới của nền cỏ, `baseWidth` là bề rộng nền cỏ theo pixel.

## Dữ liệu lưu

Tiến trình lưu tự động vào `localStorage` với khoá `mythicEmpires.save.v2`, sau mỗi thay đổi và khi rời trang.

Lần đầu mở bản mới, game đọc khoá `mythic1` của bản v1 và chuyển sang khoá mới. Tài nguyên, vị trí và cấp công trình được giữ nguyên. Khoá `mythic1` không bị xoá nên vẫn quay lại bản cũ được.

Nếu bản lưu hỏng, game giữ lại bản hỏng với khoá `mythicEmpires.save.v2.corrupt.<thời điểm>` rồi tạo vương quốc mới. Nút Bắt đầu lại trong Hồ sơ chép bản hiện tại sang `mythicEmpires.save.v2.bak` trước khi xoá.

Bản lưu cũ vẫn dùng được. Công trình cấp 1 đến 5 của bản cũ nằm ở bậc I và giữ nguyên cấp. Tiến hóa không thêm trường mới vào bản lưu.

Giai đoạn 3 thêm trường `heroes` (cấp, XP từng tướng và đội hình). Bản lưu cũ không có trường này sẽ nhận Kael cấp 1 ở ô đầu. Dữ liệu tướng hỏng được sửa khi mở: cấp bị kẹp trong 1 đến 100, tướng lạ bị bỏ, tướng trùng trong đội hình bị xoá. Trận đấu không ghi gì vào bản lưu. Tùy chọn trong trận lưu riêng ở khoá `mythicEmpires.fightSettings`.

Trường `army` lưu cấp từng loại lính (khoá là mã ổn định như `chienhau`, `hoalong`) và `bestStage`, kỷ lục của chế độ Thủ thành đã gỡ. Bản lưu cũ không có trường này nhận mọi lính cấp 1 và `bestStage` 0. Cấp hỏng bị kẹp trong 1 đến 30, khoá lạ bị bỏ.

Trường `army.assault` lưu phần Đánh làng và Giữ làng: `stars` là số sao cao nhất ở từng làng, `taken` là phần của cải đã cướp, `army` là đội quân tự xếp, `guard` là chỗ đứng gác của lính và tướng, `hold` là màn Giữ làng cao nhất đã qua. Bản lưu cũ không có trường này thì coi như chưa đánh làng nào. `sanitizeAssault` bỏ làng lạ, loại lính lạ và số ngoài khoảng. `hold` không dính tới `bestStage` của Thủ thành.

Trường `civ` là nền văn minh tài khoản đã chọn. Bản lưu cũ và bản v1 không có trường này nhận `null` và có đủ các tướng không phải quay. Khi có `civ`, tướng phe khác bị bỏ khỏi danh sách và đội hình; đội trống thì tướng khởi đầu của phe vào ô đầu. Kiểm thử ở `tests/civChoice.test.ts`.

Trường `campaignStars` lưu các mốc sao đã đạt của từng ải (số thứ tự ải và tổng ba bit của mốc). Bản lưu cũ không có trường này; ải đã qua được tính sẵn sao "Thắng trận". `sanitizeStars` bỏ ải lạ và bit lạ. Trí Chiến, Hành trình, Kỷ Nguyên và quà lên cấp không thêm trường: dấu đã nhận là mã trong nhật ký thưởng (`wits:`, `journey:`, `age:`, `level:`), và nhật ký giữ các mã này mãi.

Trường `gacha` (Giếng Ước) lưu mảnh tướng chưa đủ để mở, danh sách tướng mở từ giếng (`unlocked`), ngày đã dùng lượt miễn phí, số lượt quay trong ngày và số lượt kể từ lần Huyền thoại gần nhất (`sinceLegendary`; Rương Vàng đếm riêng ở `goldSinceLegendary` cho Megumi và `goldSinceMythic` cho Dương Tiễn). Bản lưu cũ và bản v1 nhận trường trống. `sanitizeGacha` bỏ tướng lạ và tướng độc quyền. `sanitizeHeroes` giữ tướng khác phe nếu tướng đó nằm trong `gacha.unlocked`, và bỏ tướng phải quay (`mustWish`) nếu tướng đó không nằm trong danh sách này.

Bản 0.17.0 tặng sẵn năm tướng một bộ hình. Khi mở bản lưu đó, `keepRaisedHeroes` ghi tướng đã lên cấp hoặc đã có XP vào `gacha.unlocked` để giữ lại. Tướng còn ở cấp 1 và chưa có XP thì bị bỏ, muốn có phải quay.

Từ khi có tài khoản, bản chơi trên trang thật lưu ở khoá `mythicEmpires.save.v2.u.<tên>` và trên máy chủ (xem phần Tài khoản). Khoá `mythicEmpires.save.v2` không còn được ghi, chỉ được đọc một lần khi tài khoản đầu tiên trên máy mang vương quốc cũ theo.

Để thử nghiệm, dùng chế độ nhà phát triển ở trên thay vì sửa bản lưu thật.

## Câu hỏi học tập

Bảng Học tập có công tắc chọn môn **Tiền tệ** (Tiền tệ, Ngân hàng và Fintech), **Vĩ mô** (Kinh tế vĩ mô MES303), **Hiến pháp** (Luật Hiến pháp Việt Nam) hoặc **Triết học** (Triết học Mác - Lênin). Các thẻ gồm **Bài học** (đọc bài, luyện từng mục và làm kiểm tra), **Flashcard** (ôn theo lịch và làm lại câu sai), **Ôn tập** (trả lời từng câu để nhận tài nguyên), **Thi thử** (đề có giờ, chấm điểm thang 10), **Đề LMS** (Vĩ mô) và **Tính toán** (Tiền tệ, Vĩ mô, Hiến pháp). Khi có thẻ đến hạn, ngay dưới bài đang học sẽ có nút **Mở Flashcard**.

Môn đang chọn lưu trong `learning.subject` (`'ttnh'`, `'vimo'`, `'lhp'` hoặc `'triet'`). Danh sách môn, ngân hàng câu và thể thức đề nằm trong `src/config/learning/subjects.ts`. Mức thuộc (`qbox`) dùng chung cho mọi môn vì mã câu không trùng.

### Flashcard và trắc nghiệm từng mục

- Vào **Học tập → Flashcard**, chọn môn, chương và bài hoặc giữ phạm vi cả môn. Mỗi lượt có tối đa 10 thẻ, ưu tiên thẻ đã đến hạn lâu nhất rồi đến thẻ mới. Bấm **Ghim thẻ** (ngôi sao) để giữ một thẻ trong **Thẻ đã ghim**. Có thể dùng **Trắc nghiệm nhanh** để tự kiểm tra trong phạm vi đang chọn.
- Thử trả lời trước, mở **Xem gợi ý** nếu cần rồi chạm thẻ hoặc bấm **Lật thẻ**. Chọn **Chưa nhớ** (phím 1, sau 10 phút), **Chưa chắc** (phím 2, sau 6 giờ) hoặc **Đã nhớ** (phím 3, sau 1, 3, 7, 14 rồi 30 ngày). Ôn sớm một thẻ đã nhớ không làm tăng bậc. Cuối lượt có thể ôn lại các thẻ chưa nhớ hoặc làm trắc nghiệm trên chính bộ thẻ vừa xem.
- Trong **Bài học**, cuối mỗi mục và mục nhỏ có **Flashcard** và **Trắc nghiệm**. Mục chính gồm cả câu của các mục nhỏ. Chọn phương án hoặc dùng phím số, đọc lời giải ngay sau từng câu. Bấm **Đọc lại mục** để xem đúng đoạn trong bài rồi trở về câu đang làm. **Về bài học** giữ chỗ đang đọc. Có thể làm lại cả lượt hoặc chỉ những câu sai.
- **Làm lại câu sai** tập hợp các câu còn sai trong phạm vi đã chọn từ lượt luyện, Ôn tập, kiểm tra, thi thử và các đề. Chọn đúng để bỏ câu khỏi danh sách. Tự chấm mức nhớ chỉ đổi lịch ôn. Luyện thẻ và trắc nghiệm theo mục không phát thưởng, không thay đổi điểm, chuỗi đúng, mốc nhiệm vụ hay điều kiện mở khóa.
- Bốn môn có 134 bài với 623 mục chính và 176 mục nhỏ. `src/config/learning/recallDeck.ts` ghép 1.591 câu đã nối với bài học và 283 câu điền khuyết trong `sectionCards.json`. Phần trong ngoặc vuông ở `line` là đáp án, `wrong` là hai lựa chọn sai. Giữ nguyên mã câu khi sửa chữ. Khi đổi tên mục nhớ cập nhật `section` hoặc `sub` và chạy `tests/recall.test.ts` để phát hiện chỗ thiếu hoặc lệch.
- Tiến độ tự luyện nằm trong `learning.cards` theo mã câu, gồm lịch ôn, kết quả gần nhất và dấu sao. Bản v2 cũ chưa có trường này đưa câu ở hộp 0 vào lượt ôn đầu. Bản v1 bắt đầu với lịch rỗng. Mốc ôn dùng thời gian tuyệt đối và vẫn chạy khi đóng game.

### Học theo bài

- Danh sách bài nằm trong `src/config/learning/curriculum.json`: 56 bài, 6 chương, đánh số theo slide bài giảng. Nội dung từng bài là file Markdown trong `src/content/learning/ch<N>/<mã bài>.md`. Bài chưa có file hiện "Đang soạn".
- Đã soạn đủ 56 bài của cả 6 chương, kèm 15 câu kiểm tra cuối mỗi chương. Mỗi bài khoảng 900 đến 1.600 chữ, viết lại bằng lời riêng từ giáo trình HUB và slide, không chép nguyên đoạn. File PDF giáo trình không đưa vào repo.
- Học tuần tự: xong một bài mới mở bài sau. Bài kiểm tra có tối đa 5 câu, cần đúng 70%. Lần đầu qua bài được thưởng lớn (40 lần mức thưởng một câu). Học xong cả chương thì mở bài kiểm tra cuối chương 15 câu, cần đúng 10, thưởng 80 lần. Mỗi phần thưởng chỉ nhận một lần (`lesson:<mã>`, `chapter:<số>`).
- Học xong mọi bài của chương thì mở **Tóm tắt chương** (`ui/panels/learning/ChapterSummary.ts`), có ở cả bốn môn. Bản này tự ghép hộp `> [!nho] Ý cần nhớ` của từng bài, các chương có bài tính kèm bảng công thức. Vì vậy mỗi bài phải có đúng một hộp `[!nho]`, và sửa hộp đó là sửa luôn bản tóm tắt.
- Câu kiểm tra bài lấy từ ngân hàng `ttnh.json` theo cột `src`, hoặc theo danh sách `ids` trong `curriculum.json` nếu có. Bài nào ngân hàng có ít hơn 3 câu thì thêm câu vào `extraQuestions.json` (mã `x<chương>q<số>`) và ghi mã vào `extraChecks` của bài. Câu kiểm tra cuối chương nằm trong `chapterTests.json` (mã `t<chương>q<số>`).
- Tiến độ lưu trong `learning.lessons`, `learning.tests` và `learning.qbox` của bản lưu. `qbox` là hộp Leitner 0 đến 4 của từng câu: trả lời sai về hộp 0, đúng lên một hộp.
- Chế độ dev có nút "Mở khoá mọi bài" để xem bài chưa tới lượt.

#### Hình minh họa và mô hình 3D

Cả 134 bài của bốn môn đều có hình. Hình khai báo bằng dữ liệu trong `src/content/learning/figures/<môn>.ts`, mỗi hình ghi loại, mục `##` nó nằm trong (`at`, đếm từ 1) và các ô `"tranh|nhãn|chú thích"`. `ui/panels/learning/figures/renderFigure.ts` vẽ ra và chèn sau đoạn đầu của mục.

- Loại hình: các bước, vòng lặp, so sánh cột, mốc thời gian, tầng, vòng lồng nhau, trung tâm và nhánh, hai bên cân, thanh số liệu, đồ thị cung cầu kéo được (`chartFigure.ts`) và mô hình 3D.
- Trong **Vĩ mô → Bài học → Chương 5**, mở bài **5.1** hoặc **5.4** rồi bấm **Thử đồ thị**. Chọn tăng chi tiêu chính phủ hoặc giá dầu tăng, kéo riêng AD và SRAS rồi bấm **Đặt lại** để so sánh. Mô phỏng ngắn hạn dùng chỉ số minh họa gốc 100, giữ LRAS cố định và không ghi tiến độ. Bài 5.4 (`full: true` trong `figures/vimo.ts`) có đủ bốn cú sốc và hai nút **Sau cú sốc**: **Để tự điều chỉnh** dịch SRAS, **Dùng chính sách** dịch AD, cả hai đưa GDP về mức tự nhiên. Xem `adAsFigure.ts` và `systems/learning/adAs.ts`.
- Sáu mô hình 3D nằm trong `ui/panels/learning/figures/models/`: tạo tiền, đun nước qua điểm nút, đường xoáy ốc, bộ máy nhà nước, ba tầng xã hội, chuỗi khối. Kéo để xoay, có thanh trượt hoặc nút đi kèm. Phần tính toán ở `systems/learning/modelMath.ts` và `curves.ts`.
- Three.js nằm trong file riêng và chỉ tải khi người học cuộn tới gần một mô hình. Máy không mở được WebGL thì hiện một dòng báo, bài vẫn đọc được.
- Tranh nhỏ trong ô vẽ bằng SVG ở `figures/pictures.ts`.

Bấm **Mục lục** ở thanh đọc để nhảy tới một mục hoặc hình. Đầu mỗi bài có nút mở nhanh hình tương tác. Ở Tiền tệ 1.1, 1.4, Vĩ mô 1.1 và Hiến pháp 6.1, thử đổi số bằng thanh trượt. Ở Triết học 1.1, 1.4, 2.7, 2.9 và 3.1, bấm **Thử tình huống** rồi lần lượt chọn cả hai cách để so sánh. Các tình huống dùng giả định của từng bài, không chấm điểm, không đổi làng và không phát thưởng. Dữ liệu nằm trong `src/content/learning/scenarios.ts`.

#### Câu sai dẫn về bài học

Trả lời sai ở Ôn tập, kiểm tra bài, kiểm tra chương, Thi thử, Đề LMS hay Tính toán thì dưới câu đó có nút "Xem lại bài". Nút mở bài đúng mục nói về câu ấy, kể cả bài chưa tới lượt. Nút "Về câu vừa làm" trả về đúng màn cũ, lượt đang làm còn nguyên.

Bảng nối câu với mục là `src/config/learning/lessonRefs.json`, do `node tools/link_questions.mjs` ghi ra bằng cách so từ của câu với từng mục. **Chạy lại lệnh này mỗi khi thêm câu, thêm bài hoặc đổi tên mục.** Câu nào máy chọn chưa đúng thì ghi vào `tools/link_overrides.json`. Thêm `--show 40` để in một mẫu ra xem.

**Thêm bài cho một chương:**

1. Viết file `src/content/learning/ch<N>/<mã bài>.md`. Dòng đầu `# <mã bài> <tên bài>` đúng như trong `curriculum.json`. Dùng `##` cho mục, bảng Markdown, và hộp `> [!vidu] Tiêu đề`, `> [!luuy] Tiêu đề`, `> [!nho] Ý cần nhớ`. Mỗi bài có đúng một hộp `[!nho]` gồm 3 đến 5 ý, dòng cuối bắt đầu bằng `Nguồn:`. Không dùng thẻ HTML.
2. Thêm câu bổ sung nếu bài có dưới 3 câu kiểm tra, và 15 câu kiểm tra cuối chương vào `chapterTests.json`.
3. Thêm ít nhất một hình cho bài trong `src/content/learning/figures/`, rồi chạy `node tools/link_questions.mjs`.
4. Chạy `npm test`. `tests/lessonFigures.test.ts` và `tests/lessonRefs.test.ts` báo bài thiếu hình và câu chưa nối. `tests/lessonContent.test.ts` kiểm tra tiêu đề, hộp ý cần nhớ, dòng nguồn, độ dài 800 đến 2.000 chữ và câu hỏi hợp lệ.

### Ôn tập

Thẻ Ôn tập hỏi 251 câu của web học tập "Ôn thi Tiền tệ, Ngân hàng và Fintech", chia 6 chương. Dữ liệu nằm trong `src/config/learning/ttnh.json`, game đọc bằng `QuestionBankProvider`.

- Người chơi chọn ôn tất cả, từng chương, hoặc "Bài đã học" (câu của các bài đã qua, kể cả câu bổ sung). Lựa chọn chỉ giữ trong lần mở trang, không ghi vào bản lưu.
- Câu được rút theo bộ bài đã xáo: hỏi hết một lượt mới lặp lại. Câu hay sai (hộp Leitner thấp) xuất hiện nhiều lần hơn trong bộ bài. Thứ tự đáp án được xáo mỗi lần hỏi.
- Trả lời sai thì thấy đáp án đúng và lời giải thích, và câu đó được hỏi lại sau 6 câu.
- Độ khó 1 đến 3 của web học tập giữ nguyên, nên câu khó vẫn được thưởng nhiều hơn.
- Đúng liên tiếp cộng thêm 5% mỗi câu, tối đa 25%. Trả lời xong, thẻ đáp án hiện đúng sai, lời giải và phần thưởng; trên điện thoại danh sách tự cuộn để đáp án đúng không bị che.
- Mỗi lần hỏi có mã riêng, nên trả lời đúng lại một câu cũ vẫn được thưởng. Câu toán mẫu (`LocalQuizProvider`) vẫn còn trong mã nhưng không dùng nữa.

#### Cập nhật câu hỏi khi web học tập đổi

1. Mở web học tập trên claude.ai. Trong console của trình duyệt, chạy `document.querySelector('iframe').src` để lấy địa chỉ trang thật.
2. Tải trang đó về máy, ví dụ `curl -o page.html "<địa chỉ>"`.
3. Chạy `node tools/import_learning.mjs page.html`. Script tìm các khối `const chN = ...` trong trang, chạy chúng trong vùng cách ly, kiểm tra mã câu không trùng và chỉ số đáp án hợp lệ, rồi ghi lại `ttnh.json`.
4. Chạy `npm test`. Kiểm thử trong `tests/learningBank.test.ts` đang đếm đúng 251 câu, nên thêm hay bớt câu thì sửa con số đó.

Tiến độ trên web học tập (khoá `onthi-ttnh-v1`) và bản lưu của game nằm ở hai trang khác nhau, nên hai bên chưa thấy câu sai của nhau.

### Môn Kinh tế vĩ mô

`src/config/learning/vimo.json` có 8 chương, gồm 478 câu bốn đáp án và 88 câu Đúng/Sai. Web học tập "Ôn Kinh tế vĩ mô MES303" cung cấp 99 câu trắc nghiệm, 88 câu Đúng/Sai và 25 câu LMS chương 1. Các câu LMS khác nằm trong `data-src/vimo/`.

- Chương 2 và 3 có 179 câu trong `lms_c2_c3.json`. Chương 4 có 99 câu từ trang xem lại trên LMS HUB trong `lms_c4.json`.
- Chương 5 có 76 câu trong `lms_c5.json`, lấy từ phiên làm bài đã hoàn tất với 76/76 điểm. LMS cho xem lại trực tiếp từ 23:59 ngày 31/12/2026. Chưa nhập đề LMS chương 6–8.
- `lms_explain_cN.json` chứa lời giải biên soạn cho game. `lms_overrides.json` lưu riêng phần chỉnh cách diễn đạt, gồm các lựa chọn nhắc đến thứ tự, bảng chữ T và câu 32 chương 4. Chương 5 câu 17 hỏi riêng về trục tung vì đề thiếu lựa chọn nêu đủ hai biến. Câu 64 sửa chiều thay đổi lượng cầu. Cả hai giữ đáp án đã chọn và có ghi chú trong lời giải.

Mã câu: `vm<chương>q<số>` (câu trắc nghiệm của web), `vm<chương>lms<số>` (LMS), `vm<chương>tf<số>` (Đúng/Sai). Câu có đáp án kiểu "Tất cả đều đúng", "Cả (a) và (b)" và mọi câu Đúng/Sai được đánh `fixedOrder: true` để không xáo thứ tự đáp án.

Khi chỉ cập nhật LMS, giữ nguyên thứ tự các câu cũ để bảo toàn tiến độ. Chạy `node tools/import_macro.mjs --lms-only`, `node tools/build_vimo_lessons.mjs`, `node tools/link_questions.mjs` rồi `npm test`. Khi cập nhật cả web học tập, thay lệnh đầu bằng `node tools/import_macro.mjs page.html` với trang đã tải như bước 1, 2 ở trên.

#### Bài học Vĩ mô

- 35 bài trong 8 chương, viết lại bằng lời riêng từ giáo trình Mankiw bản tiếng Việt (chương 1, 2, 10, 11, 12, 15 đến 22), không chép nguyên đoạn. File PDF giáo trình không đưa vào repo. Chương của môn ứng với chương Mankiw: 1 ↔ 1–2, 2 ↔ 10–11, 3 ↔ 12, 4 ↔ 16, 5 ↔ 20, 6 ↔ 21, 7 ↔ 15, 17, 22, 8 ↔ 18–19.
- Mã bài `vm<chương>.<số>`, file `src/content/learning/vimo/ch<N>/vm<N>.<k>.md`. Mã chương `vm<N>` (trường `key` trong lộ trình), nên phần thưởng là `lesson:vm…` và `chapter:vm<N>`, không trùng với môn Tiền tệ. Câu bổ sung mã `vmx<chương>q<số>`, câu kiểm tra cuối chương mã `vmt<chương>q<số>`.
- Nguồn để sửa là `data-src/vimo/lessons/ch<N>.json`: danh sách bài, mã câu ngân hàng (`ids`) của từng bài, câu bổ sung (`extra`) và 15 câu cuối chương (`tests`). Chạy `node tools/build_vimo_lessons.mjs` để ghi `vimoCurriculum.json`, `vimoExtra.json`, `vimoChapterTests.json`. Script báo lỗi nếu một câu thuộc hai bài, mã câu không có trong `vimo.json`, hoặc câu ngân hàng của một chương đã có bài mà chưa được gán. Một bài có thể dùng câu của chương khác (ví dụ câu CPI nằm trong ngân hàng chương 3 được gán cho bài 2.4).
- Khi tải bản lưu, `pruneLearning` chỉ xoá tiến độ và mức thuộc của bài, câu không còn trong bất kỳ môn nào.

### Môn Luật Hiến pháp và Triết học

Hai môn này dùng chung một cách dựng. Nguồn để sửa là `assets-src/learning/<môn>/ch<N>.json` (danh sách bài, câu ngân hàng gắn với từng bài, 15 câu cuối chương) và file bài đọc `src/content/learning/<môn>/ch<N>/`. Sửa xong chạy `python tools/build_subject.py lhp` hoặc `python tools/build_subject.py triet`, rồi `npm test`. Mã câu đánh theo thứ tự trong file nguồn, nên câu mới thêm vào cuối danh sách để mức thuộc trong bản lưu cũ không lệch.

- **Luật Hiến pháp** (`lhp`): 10 chương, 23 bài, mã `hp…`, câu cuối chương `hpt…`.
- **Triết học** (`triet`): 3 chương, 20 bài, mã `th…`, câu cuối chương `tht…`. Nội dung viết từ web "Ôn triết học Mác - Lênin" và 3 slide chương 1 đến 3. Giáo trình Triết học Mác - Lênin của Bộ Giáo dục và Đào tạo (tái bản lần thứ ba) dùng để bổ sung giải thích và ví dụ; chỗ nào khác nhau thì theo slide. Ngân hàng có 102 câu: 48 câu lấy từ web, 54 câu soạn thêm. 45 câu cuối chương cũng là câu soạn thêm. Video, thẻ ghi nhớ và tiến độ của web không đưa vào game.

### Thi thử

- Chọn thi cả môn (40 câu, 60 phút, chia đều các chương) hoặc từng chương (10 câu, 15 phút). Thể thức nằm ở hằng `EXAM` trong `subjects.ts`. Đề chỉ dùng câu bốn đáp án; câu Đúng/Sai chỉ có ở Ôn tập. Câu chưa làm bao giờ được rút trước.
- Trong giờ thi không báo đúng sai. Người chơi chuyển câu, đánh dấu câu, xem lưới số câu. Hết giờ tự nộp, kể cả khi quay lại tab sau lúc ẩn, vì đồng hồ tính theo mốc `exam.end`.
- Đóng bảng hoặc đổi thẻ, đổi môn giữa giờ thi thì hỏi "Bỏ bài thi?". Bài đang làm không ghi vào bản lưu.
- Kết quả: điểm thang 10 (làm tròn 0,25), số câu đúng từng chương, danh sách câu sai kèm lời giải, nút ôn chương yếu nhất. Mỗi câu cập nhật `qbox` như Ôn tập.
- Thưởng: chỉ lần nộp đầu mỗi ngày (giờ máy) của từng môn và phạm vi, mã `exam:<môn>:full|ch<N>:<ngày>`. Mỗi câu đúng được một mức thưởng cơ bản; thi cả môn đạt từ 8 điểm thêm 10 mức. Không cộng hệ số Học viện, chuỗi đúng hay độ khó.
- Lịch sử 30 lần thi gần nhất lưu trong `learning.exams` (`{ subject, scope, correct, total, at }`). Logic ở `src/systems/learning/ExamService.ts`, kiểm thử ở `tests/exam.test.ts`.

### Đề LMS và Tính toán

- Hai thẻ dùng chung một cách chơi và chỉ hiện với môn có trường `drills` tương ứng trong `subjects.ts`.
- **Đề LMS** có 379 câu của 5 chương đầu, lần lượt là 25, 104, 75, 99 và 76 câu.
- **Tiền tệ → Tính toán** có 30 bài tính chia theo sáu chương, từ tài sản thuần, các khối tiền, lợi suất, tỷ giá, lãi ngân hàng, số nhân và Fisher đến đọc ngân sách, tốc độ và dung lượng dữ liệu. **Hiến pháp → Tính toán** có 6 bài về bầu cử và biểu quyết ở chương 5 và 6. Chọn chương rồi bấm **Bắt đầu làm**. Lời giải ba bước chỉ hiện sau khi chọn. Mã câu riêng trong `ttnhCalc.json` và `lhpCalc.json` giữ nguyên khi sửa đề. Hai trường `src` và `section` chỉ bài và tên mục, chạy lại `node tools/link_questions.mjs` sau khi đổi. Các câu này không vào ngân hàng Ôn tập hay Thi thử.
- **Vĩ mô → Tính toán** có bài dùng công thức của cả 8 chương. `src/config/learning/vimoCalc.json` ghi công thức từng chương, `pick` là mã câu lấy từ ngân hàng có sẵn, `questions` là 53 câu soạn thêm (mã `vmc<chương>q<số>`, hiện nhãn "Soạn thêm"). Người chơi mở được bảng công thức trong lúc làm.
- Người chơi làm hết câu của chương, không tính giờ, biết đúng sai và lời giải ngay. Kết quả lưu sau từng câu nên nghỉ giữa chừng được.
- Câu sai vào danh sách làm lại. Trả lời đúng thì câu rời danh sách.
- Khi mọi câu của chương đều đúng (tính cả câu đúng khi làm lại), người chơi nhận thưởng lớn một lần. Thưởng bằng 100 (LMS) hoặc 40 (Tính toán) cộng 2 × số câu, nhân mức thưởng cơ bản, có cộng hệ số Học viện và Kho vàng. Mã thưởng là `drill:<loại>:<môn>:ch<N>`, nên "Làm lại từ đầu" không mở lại thưởng.
- Từng câu đúng không có thưởng riêng, chỉ cập nhật `qbox`.
- Tiến độ nằm ở `learning.drills` (`{ "lms:vimo:1": { right, wrong } }`). Logic ở `src/systems/learning/DrillService.ts`, kiểm thử ở `tests/drill.test.ts`.

## Nối website học tập qua máy chủ

Hệ thống thưởng tách khỏi giao diện. Khi có máy chủ, trong `src/core/GameContext.ts` thay `new QuestionBankProvider(...)` bằng:

```ts
new ApiLearningProvider({
  baseUrl: 'https://<website>/api/game',
  getToken: () => localStorage.getItem('token'),
});
```

Website cần hai API, mô tả trong `src/systems/learning/ApiLearningProvider.ts`:

- `GET /questions/next` trả câu hỏi, không kèm đáp án.
- `POST /answers` nhận `{ questionId, choiceIndex }`, trả kết quả. Khi đúng, máy chủ gửi `reward` có `id` duy nhất. `RewardService` từ chối `id` đã nhận, nên gửi lại cùng kết quả không cộng hai lần.

Khi có máy chủ, nên chuyển cả bản lưu lên máy chủ để người chơi không sửa được tài nguyên trên trình duyệt.

## Tải tranh và tốc độ vẽ

**Chỉ tải tranh đang cần.** Trước bản 0.9 game tải mọi bậc của mọi công trình và của các tướng đang có rồi mới vào làng.

- Vào làng chỉ chờ tranh đang hiện (`villageArtNow` trong `src/systems/villageArt.ts`). Bậc kế tiếp và công trình chưa xây tải ngầm sau đó (`villageArtSoon`). Tranh chưa về thì nhà tạm dùng bậc thấp hơn đã có, chưa có bậc nào thì để trống. Tranh về thì `BuildingView.refreshArt()` thay vào.
- Trận chỉ tải đúng bậc của tướng ra sân (`src/battle/heroArt.ts`), đúng lính được gọi và đúng sân. Đổi cảnh giữa trận thì dùng `askArt` hoặc `loadThen` trong `src/battle/loadGuard.ts`.
- `warmVillage()` trong `BootScene.ts` tải trước tranh làng lúc người chơi còn ở màn tiêu đề và màn chào tướng.
- Thêm tranh mới thì xếp vào đúng nơi cần nó. `tests/villageArt.test.ts` và `tests/artFiles.test.ts` báo khi thiếu tệp.

Dung lượng đo trên máy chủ phát triển, khách mới, màn hình 375×812: màn tiêu đề 0,7 MB, phim và chọn nền văn minh 1,2 MB, vào làng 3,4 MB, trận đầu 1,6 MB.

**Ba điều phải giữ ở phần vẽ (Phaser 3.90).**

- `pixelArt: false` trong `src/main.ts`. Phaser tự bật `pixelArt` khi `zoom` khác 1, và game luôn đặt `zoom` bằng 1/dpr, nên thiếu dòng này thì mọi tranh bị răng cưa.
- `useLightArcs()` (`src/world/lightArcs.ts`). Phaser chia mỗi cung tròn thành 100 đoạn ở từng khung hình, nên mỗi thanh máu bo góc tốn 400 điểm. Hàm này chia theo bán kính thật. Thời gian JavaScript mỗi khung hình ở trận Công thành có 26 quân giảm từ 8,3 ms xuống 2,5 ms.
- Canvas vẽ dải màu không được có cả hai cạnh là luỹ thừa của 2. WebGL cho ảnh như vậy lặp ở mép, nên cạnh trong suốt dính một vệt màu.

**Cách game giữ hình chạy đều (từ bản 0.17.0).**

- **Vẽ giữa hai bước mô phỏng.** Trận tính theo bước 10 ms, còn màn hình 60 Hz vẽ mỗi 16,7 ms. Vì vậy có khung nhân vật đi một bước, có khung đi hai bước, và mắt thấy khựng. `smoothView(sim)` (`src/battle/smoothView.ts`) nhớ chỗ đứng trước bước cuối rồi vẽ ở điểm nằm giữa. Vẽ xong nó trả lại chỗ đứng thật, nên kết quả trận không đổi.
- **Giải nén tranh ngoài luồng chính.** Mỗi tấm tranh mất 7 đến 38 ms để giải nén. `src/world/offThreadImages.ts` giao việc này cho luồng phụ của trình duyệt, rồi đưa tranh lên card đồ hoạ tối đa 7 ms mỗi khung hình. Trình duyệt thiếu hàm cần dùng hoặc cho ra màu khác thì game nạp tranh theo cách cũ.
- **Bảng trận chỉ ghi khi số đổi.** Mã chạy ở mỗi khung hình ghi lên giao diện qua `src/ui/battle/write.ts`. Thanh máu trượt bằng `transform`, trình duyệt không phải dàn lại trang.
- **Tìm đường trên sân làng.** `RaidGrid` (`src/battle/assault/grid.ts`) nhớ sẵn lối đi của từng ô và chia các ô đang chờ thành 16 ngăn theo quãng đường. Quãng đường tìm được bằng đúng cách cũ, có so trên 320 thế trận ngẫu nhiên.
- **Dùng lại chữ sát thương.** Mỗi đối tượng chữ mới của Phaser tốn 0,4 đến 0,7 ms. `FightFx.number` lấy chữ có sẵn trong kho.
- **Tự giảm độ nét.** `SharpnessGuard` (`src/systems/sharpness.ts`) đo thời gian từng khung hình. Khung hình trung bình dài hơn 22 ms trong 5 giây thì game giảm độ nét canvas. Giảm xong mà không nhanh hơn ít nhất 10% thì game trả lại độ nét cũ và nghỉ một phút. Sang cảnh khác thì game thử lên lại một nấc.

Đo trên máy tính xách tay Core Ultra 7 258V, màn hình 60 Hz, cửa sổ 1280×800. "Khựng" là khung hình mà nhân vật đi chưa tới 75% quãng đường của khung trước và khung sau.

| Đo | Trước | Sau |
| --- | --- | --- |
| Khựng khi tướng chạy ở Đấu trường | 5 lần mỗi giây | 0 |
| Khựng khi tướng chạy trên sân làng | 17 lần trong 0,9 giây | 0 |
| Khung hình lâu nhất lúc vào ải 30 | 133 ms | 33 ms |
| Khung hình lâu nhất lúc vào làng 25 | 83 ms | 33 ms |
| Giao diện trận năm tướng, mỗi khung hình | 2,6 ms | 0,5 ms |
| Tính một bản đồ đường đi trên sân làng | 5,1 ms | 0,6 ms |
| Mô phỏng làng 25 với 121 quân, trung bình mỗi khung hình | 0,4 đến 0,5 ms | 0,15 ms |
| Mô phỏng làng 25, khung hình nặng nhất | 21 đến 33 ms | 10 ms |

Chưa đo trên điện thoại thật, Safari và Firefox.

## Tài nguyên đồ hoạ còn thiếu

Công trình đã có tranh 5 bậc riêng, cùng giàn giáo 5 giai đoạn và biểu tượng tài nguyên vẽ riêng (gói tranh 06/12). Ảnh đại diện vẫn cắt từ tranh công trình. Gói tranh 06/12 (tấm lính Khiên Hầu vẽ tay, nền đấu trường, nền sân bảo vệ thành, thành có cổng) đã ghép vào game bằng `npm run scenery` ngày 12/12. Đợt 22 và 23/12 Gemini vẽ thêm tường 5 bậc, 7 loại lính, 8 trang bị, rương, thẻ chế độ, bản đồ chiến dịch, dân làng, đồ trưng, tranh truyện và sân Phế Thành; các tấm lưới cắt bằng `python tools/cut_sheets.py`. Cách cắt từng loại tranh ghi ở `docs/QUY_CHUAN_DO_HOA.md`. Những phần dưới đây chưa có tranh trong game. Gửi thêm thì tôi thay vào, phong cách giống `buildings.png` (isometric, nền trong suốt, nền cỏ hình thoi ở đáy).

| Ưu tiên | Tài nguyên | Hiện đang dùng | Yêu cầu |
| --- | --- | --- | --- |
| Thấp | 59 tranh nhỏ trong hình minh họa bài học (ngân hàng, đồng xu, bản hiến pháp, cây lúa...) | Vẽ bằng SVG trong `src/ui/panels/learning/figures/pictures.ts` | PNG vuông 256×256 nền trong suốt, đặt tên theo khoá trong file đó |
| Trung bình | Ảnh đại diện người chơi | Cắt từ tượng ở Đại sảnh anh hùng | PNG vuông 256×256, vài lựa chọn nếu muốn cho người chơi chọn |
| Trung bình | Megumi: biểu tượng kỹ năng (Cầu Bóng, Triệu Hồi, Hiệu Lệnh Bóng, Đại Triệu Hồi, Trấn Bóng, Kế Thừa), biểu tượng 6 thức thần, nút điều khiển và 3 chiêu Mahoraga (Lao Húc, Dậm Đất, Phán Xét Bánh Xe) | Cắt từ tấm nhân vật và tấm thức thần (`npm run megumi` tự tạo, `tools/extract_megumi.py`) | Câu lệnh trong `docs/TRANH_MEGUMI.md` mục biểu tượng |
| Trung bình | Megumi: ảnh chân dung 2 trang phục | Cắt từ khung đứng của tấm t1/t2 | Câu lệnh portraits trong `docs/TRANH_MEGUMI.md` |
| Thấp | Hiệu ứng chiêu thức thần (sét Nue, nước Mãn Tượng, lưỡi Cóc, cầu bóng) | Vẽ bằng đường và vòng sáng trong code (`ShikigamiRenderer.ts`) | Các câu lệnh `fx_*` trong `docs/TRANH_MEGUMI.md` |
| Thấp | Bản đồ chọn Ải Thu Phục (`bg_taming_map`) | Danh sách ải trong bảng tướng Megumi | Câu lệnh bản đồ trong `docs/TRANH_MEGUMI.md` |
| Trung bình | Tranh Nhà chính bậc VI đến X | Tranh bậc V | Chỉ cần khi mở lên 50 cấp |
| Cao | Đối thủ trong đấu trường | Bóng của Kael bậc V và Long Hóa nhuộm tím | Ít nhất 2 loại đối thủ, mỗi loại đứng chờ, chạy, đánh, trúng đòn, gục |
| Thấp | Ô cuối không có dấu ngôi sao cho 14 tấm chương rừng | Ô cuối tấm nhân vật thay bằng khung đứng đầu, ô cuối tấm hiệu ứng tô đen | Xuất lại từ công cụ vẽ không kèm dấu, giữ nguyên lưới |
| Cao | Chú Cuội theo tỉ lệ người thật: bậc IV, V, tấm kỹ năng, chân dung, 6 biểu tượng kỹ năng | Bậc IV, V và tấm kỹ năng là tranh chibi cũ, nên lúc thức tỉnh lên bậc IV và lúc tung chiêu tướng đổi dáng người. Chân dung và biểu tượng cắt từ tấm chuyển động | Gói hướng dẫn và câu lệnh: `Ve-tiep-Chu-Cuoi.zip` (10/12). Lưu tranh Gemini vào `assets-src/nguyettoc/gemini/` với tên `chucuoi_tier<N>_base_4x3`, `chucuoi_skills_4x3`, `chucuoi_portrait_1x1`, `chucuoi_skill_icons_3x2` (đuôi `.png` hoặc `.jpg`), rồi chạy `npm run apply-redrawn` |
| Trung bình | Biểu tượng nội tại cấp 81 mới: Long Mạch Tuần Hoàn (Kael) và Sát Thần Chiến Ý (Lữ Bố) | Mượn biểu tượng Huyết Mạch Long Đế và Vô Song Bá Khí | Hai ô vuông 256×256 cùng phong cách biểu tượng kỹ năng sẵn có, lưu thành `skill_longmach.webp` và `skill_satthan.webp` |
| Thấp | Lữ Bố: tấm kỹ năng riêng cho từng bậc | Một tấm kỹ năng (giáp đồng đen, lửa) dùng chung cho cả 5 bậc | Tấm 4×3 như `assets-src/tamquoc/gemini/lubu_skills_4x3.jpg`, đổi trang phục theo bậc. Cần sửa thêm `extract_civ_packs.py` để đọc tấm riêng từng bậc |
| Trung bình | Huy hiệu nền văn minh Hoa Quả Sơn và Long Tộc | Chữ tên nền văn minh tô màu riêng | PNG vuông 256×256 nền trong suốt |
| Trung bình | Mũi tên tháp thành, và đạn của tháp canh ở sân làng (tên, đá, băng, nỏ, sét) | Vẽ bằng code (`src/scenes/assault/shots.ts`) | PNG nhỏ nền trong suốt |
| Trung bình | Kael trúng đòn, thắng, gục | Nháy sáng và mờ dần | Mỗi hình thái 1 đến 2 khung |
| Trung bình | Tấm hiệu ứng riêng: đầu rồng Long Quyền, rồng Thiên Long, xung kích | Cắt từ tranh combo, vẽ bằng code | PNG nền trong suốt, tách khỏi nhân vật |
| Trung bình | Kael đi trong làng theo góc isometric | Dùng khung nhìn ngang, lật trái phải | 4 hoặc 8 hướng đi |
| Trung bình | Bản gốc 1024 × 1536 của tấm Ngộ Không bậc II, IV, V | Bản 750 × 1125 phóng lên | Đặt vào `assets-src/heroes/wukong_tier2.png` (4, 5) rồi chạy `npm run wukong` |
| Trung bình | Ảnh đại diện và 6 biểu tượng kỹ năng Ngộ Không | Cắt từ tấm chuyển động của từng bậc | PNG vuông 256×256 |
| Trung bình | Ngộ Không: khung tuyệt kỹ không bị mép ô cắt | `ultimate1`, `ultimate2` cắt cụt mây | Để mỗi khung cách mép ô ít nhất 10 px |
| Thấp | Âm thanh trận | Tiếng đấm, gầm, nổ tổng hợp bằng WebAudio | MP3 hoặc OGG |
| Thấp | Khung giao diện, nút, ruy băng tiêu đề vẽ tay | Khung vàng làm bằng CSS | PNG có thể co giãn 9 phần |
| Thấp | Âm thanh: nhạc nền, tiếng xây, tiếng thu hoạch, trả lời đúng, sai | Tổng hợp bằng WebAudio | MP3 hoặc OGG |

## Sao lưu

Bản v1 vẫn còn trong `legacy/`.

Các bản chụp hiện có, đặt cạnh thư mục dự án: `backup_before_building_tiers_2026-12-06` (trước tranh 5 bậc của 7 công trình, giàn giáo và biểu tượng tài nguyên mới), `backup_before_civ_commander_2026-12-06` (trước nền văn minh, tướng thống lĩnh và Long Hóa bật tắt), `backup_before_arena_polish_2026-12-06` (trước đợt giao diện, cảm giác đánh và sprite sheet rừng), `backup_before_wukong_tiers_2026-12-05` (trước khi thêm tranh bậc I, II, IV, V của Ngộ Không) và `backup_before_army_2026-12-05`.

Ngày 06/12/2026, 6 bản cũ hơn (`backup_v1`, `backup_phase2`, `backup_before_straight_punch`, `backup_phase3-kael`, `backup_before_motion1-4`, `backup_before_wukong`) đã được chuyển vào Thùng rác của Windows để giảm dung lượng. Muốn lấy lại thì khôi phục từ Thùng rác trước khi dọn nó.
