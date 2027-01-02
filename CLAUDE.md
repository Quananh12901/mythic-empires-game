# Mythic Empires

Game xây vương quốc 2.5D isometric (TypeScript, Phaser 3, Vite). Người chơi trả lời câu hỏi học tập để nhận tài nguyên, nuôi tướng, đánh Đấu trường, đánh và giữ làng trong Viễn chinh.

- Repo: `https://github.com/Quananh12901/mythic-empires-game` (nhánh `main`). Thư mục gốc repo là thư mục chứa file này; mọi lệnh `npm` chạy ở đây.
- `README.md` là tài liệu cho người: cấu trúc thư mục, cách chơi, tiến hóa, chế độ nhà phát triển, tài khoản, nối API học tập, bảng "Tài nguyên đồ hoạ còn thiếu". Đọc phần liên quan khi cần.
- `docs/PROJECT_HANDOFF.md`: nhật ký đầy đủ từng giai đoạn (05–06/12/2026). Đọc mục cuối khi cần biết vì sao một thứ được làm như vậy.
- `docs/HUONG_DAN_TRANH_GEMINI.md`: quy tắc và câu lệnh mẫu để người dùng tự tạo tranh sprite bằng Gemini (bản web). Đưa cho người dùng khi cần tranh mới.
- `PROJECT.md`: bản đang làm, quyết định của chủ game theo ngày, các mốc, kết quả kiểm tra. Đọc trước khi đổi một tướng hay một chế độ. Cập nhật sau mỗi mốc.
- `docs/HUONG_DAN_KIEM_TRA.md`: cách kiểm tra game. Đọc trước khi kiểm tra, chơi thử, rà lỗi hoặc xác nhận một thay đổi trên trình duyệt: có trình tự, đoạn kiểm tra nhanh, bảng sửa gì xem chỗ nào, lệnh console.
- `src/config/guide.ts`: nội dung bảng Hướng dẫn trong game (nút ?). Thêm hoặc đổi chế độ, phím, luật chơi thì sửa luôn file này.

## Bắt đầu trên máy mới

1. `npm install` (Node 20 trở lên).
2. Python 3 kèm `pip install pillow numpy` nếu cần chạy `tools/*.py` (cắt tranh, sinh sprite).
3. `npm run typecheck` và `npm test` để chắc mọi thứ chạy.
4. Chạy server: cấu hình `mythic-empires` trong `.claude/launch.json` (cổng 5173), hoặc `npm run dev`. Mở `http://localhost:5173/?dev` để thử trên khoá lưu riêng, không cần đăng nhập.
5. Thử cả máy chủ tài khoản: `npm run cf:dev` (cổng 8788, cấu hình `mythic-empires-cf`). Lần đầu chạy `npx wrangler d1 migrations apply mythic-db --local`.
6. Đăng bản thật lên Cloudflare Pages: `npm run cf:deploy -- --project-name mythic-empires --branch main` (cần `npx wrangler login` trên máy này trước). Trang thật: https://mythic-empires.pages.dev.

## Trạng thái lúc bàn giao (15/12/2026)

- `main` ở `ac344c8` (14/12): đã gộp bảo hiểm Huyền thoại 300 lượt, mốc Nhà chính đếm câu đúng khác nhau, tắt `__mythic` trên trang thật đã đăng nhập, `src/config/triSkillHeroes.ts`. Trang thật chưa đăng lại sau lần gộp này.
- Nhánh `sua-dong-bo-va-thuong-lap` (chưa gộp vào `main`), sửa 3 lỗi tìm thấy ngày 15/12:
  - Bản lưu gửi kèm mốc `base` (thời điểm của bản đã tải từ máy chủ). Máy chủ từ chối (409) khi mốc khác bản đang giữ, nên thẻ hoặc máy cũ không đè được tiến trình mới. Rời trang mà không có gì đổi thì không ghi, không gửi. Khi mở game, bản trên máy chủ khác mốc thì dùng bản máy chủ và giữ bản trên máy ở khoá `.bak`. `src/account/startPlan.ts`, `tests/cloudSync.test.ts`.
  - Nhật ký thưởng: mã `daily:` và `exam:` giữ riêng 100 bản ghi, không bị mã `learn:` đẩy ra sau 200 câu (`trimRewardLog`, `tests/rewardLog.test.ts`).
  - Sai mật khẩu khoá theo tài khoản và địa chỉ mạng (khoá `fail/<tên>/<băm IP>`), người khác không khoá được tài khoản của mình.
- `npm run typecheck` sạch, 643/643 kiểm thử qua (39 bộ) trên nhánh đó. Hai lỗi chưa sửa vì người dùng chưa chọn: gian lận bằng chỉnh giờ máy, phiên hết hạn không bị xoá khỏi kho.
- Các mục dưới đây ghi từ 08/12; từ đó đã thêm Diệp Phàm (Hoang Cổ), Vân Long (Long Tộc), 3 môn học (Tiền tệ Ngân hàng, Kinh tế vĩ mô, Luật Hiến pháp) và Giếng Ước.
- Đã có: thành luỹ isometric và tiến hóa công trình 25 cấp; 251 câu hỏi; tài khoản trên Cloudflare (đăng ký, đăng nhập, đồng bộ bản lưu); 4 nền văn minh, mỗi nền có một tướng 5 bậc và 4 loại lính:
  - Kael (Long tộc), Tôn Ngộ Không (phe Hầu)
  - Lữ Bố (Tam Quốc), Chú Cuội (Nguyệt Tộc), làm lại ngày 07/12 bằng `HeroSheetRig.ts`, `config/lubu.ts`, `config/chucuoi.ts`, `sheetHeroes.json`
- Chế độ chơi: Đấu trường PvE (Trí Chiến, Đối luyện, Ải Thu Phục, Phòng thử chiêu), Nhiệm vụ hằng ngày.
- Từ 31/12/2026, Vượt ải, Tháp và đánh chiếm ô Lãnh thổ đánh trên sân làng trống (`AssaultSim` với `field`), cùng chế độ Thử trận tự xếp cả hai phe (README mục "Đánh trên sân trống và Thử trận"). Chủ game yêu cầu Thử trận chỉ dùng tướng và lính đang có.
- Từ 24/12/2026 (bản 0.10.0), các chế độ chính là Đánh làng, Giữ làng và Đấu người chơi, cùng đánh trên sân làng (`AssaultSim`, README mục "Đánh làng và Giữ làng"). Thú triều cũng dùng sân này, thay cho Tử thủ (README mục "Thú triều"). Ngày 29/12/2026 người dùng yêu cầu gỡ Thủ thành và Công thành ba ngả (mục "Lối chơi cũ"): đừng đưa lại nếu họ không yêu cầu. `DefenseSim` và `battle/defense/` còn vì `AssaultSim` kế thừa; đừng xoá các trường kỷ lục cũ trong bản lưu (README mục "DefenseSim sau khi gỡ Thủ thành và Công thành").

### Việc còn dở / chưa kiểm chứng

- Trang thật đã chuyển từ Netlify sang Cloudflare Pages ngày 13/12/2026. Trang Netlify cũ còn đó nhưng không dùng. Hỏi người dùng trước khi đăng lại.
- Lữ Bố từng bị người dùng chê (kỹ năng giống Ngộ Không, hiệu ứng rối, khung dính viền trắng) rồi được làm lại. Khi sửa hai tướng này, xem kỹ trên trình duyệt trước khi báo xong.
- Việc tiếp theo do người dùng chọn. Hỏi họ muốn làm gì trước.

## Cách làm việc

- Dùng git thay cho thư mục backup: trước thay đổi lớn, commit trạng thái hiện tại (hoặc tạo nhánh). Commit message tiếng Việt không dấu như lịch sử cũ. Chỉ push khi người dùng đồng ý.
- Phạm vi mỗi giai đoạn do người dùng quyết định. Multiplayer, chiến đấu mới và backend chỉ làm khi được yêu cầu.
- Tranh: ưu tiên tranh người dùng cung cấp. Khi cần tranh mới (sprite, hiệu ứng, nền, công trình), tự tạo bằng Gemini bản web (gemini.google.com) trên Chrome của người dùng, nơi họ đã đăng nhập sẵn. Không dùng `gemini` CLI.
  - Mỗi ảnh mở một cuộc trò chuyện mới. Có tranh mẫu thì tải lên ô tải tệp ẩn. Gửi từng câu lệnh một, dùng từ ngữ nhẹ nhàng (xem `docs/HUONG_DAN_TRANH_GEMINI.md`).
  - Gemini từ chối hoặc báo lỗi thì chỉnh "Cấp độ tư duy" ở nút chọn mô hình: thử "Trung bình" trước, vẫn không được mới lên "Cao".
  - Gemini hay giữ nguyên tay hoặc chân phía trước ở mọi dáng rồi chỉ đổi màu, nhìn như đấm một tay hay chạy cà nhắc. Cách chữa (tấm dáng mẫu tô hai tay hai màu) ở `docs/TRANH_LA_HAU_VA_KAEL.md`.
  - Tải ảnh về, chuyển vào `assets-src/`, rồi cắt bằng `tools/*.py`.
  - Chỉ khi mức "Cao" cũng thất bại mới làm tạm bằng texture vẽ trong code hoặc cắt từ tranh có sẵn, rồi thêm một dòng vào bảng "Tài nguyên đồ hoạ còn thiếu" trong README.
- `assets-src/` là ảnh gốc, giữ nguyên. Ảnh dùng khi chạy (`public/`) được tạo bằng `tools/*.py` qua các lệnh `npm run sprites | buildings | kael | wukong | army | forest | civpacks`. Các script này cũng ghi `src/config/*Frames.json`, `spriteMeta.json`, `sheetHeroes.json`.
- Chữ trên giao diện và chú thích trong code viết bằng tiếng Việt có dấu.
- Xong việc: `npm run typecheck` và `npm test`. Thay đổi về hình ảnh hoặc thao tác thì mở `http://localhost:5173/?dev` trong trình duyệt và xem ở cả cỡ máy tính lẫn điện thoại (375×812).

## Kiến trúc và bất biến

- **Hệ toạ độ:** toạ độ thế giới là pixel của ảnh bản đồ (2280×1283, lưới 60×60 ô). Công thức lưới trong `src/systems/iso.ts` và hằng số `TILE_HALF_*`, `GRID_ORIGIN_*` quyết định chỗ đứng của mọi công trình đã lưu. Bản lưu cũ theo lưới 44 ô được `src/systems/widerVillage.ts` dời 8 ô khi mở và đánh dấu `grid`. Đổi kích thước lưới lần nữa thì phải thêm bước dời tương tự.
- **Ba tầng tách biệt:**
  - `src/systems/` là logic thuần, không import Phaser, có kiểm thử Vitest.
  - `src/scenes/`, `src/world/`, `src/battle/` là phần hiển thị Phaser. Mô phỏng trận (`BattleSim.ts`, `DefenseSim.ts`) tách khỏi phần vẽ.
  - `src/ui/` là giao diện DOM phủ trên canvas, chọn DOM để chữ tiếng Việt sắc nét.

  Thế giới và giao diện không gọi thẳng nhau. Cả hai đọc trạng thái qua `game()` (`GameContext`) và báo thay đổi qua `bus`. Sự kiện mới khai báo trong `src/core/EventBus.ts` để có kiểm tra kiểu.
- **Màn hình nét:** canvas có kích thước CSS × dpr (dpr tối đa 2), chế độ `Scale.NONE` với zoom 1/dpr. Toạ độ con trỏ và `cam.zoom` đã nhân dpr. Kích thước tính theo px CSS dùng `CameraController.userZoom` hoặc chia cho dpr lấy từ `registry.get('dpr')`. Máy vẽ không kịp thì `SharpnessGuard` (`src/systems/sharpness.ts`) giảm dpr ngay giữa trận, nên đọc dpr mỗi lần dùng và nhân lại các mức zoom đã lưu khi dpr đổi.
- **Sprite công trình:** điểm neo là đỉnh dưới của nền cỏ, lấy từ `spriteMeta.json`. Mọi bậc tiến hóa dùng chung vùng chiếm chỗ.
- **Thứ tự vẽ (depth):** công trình `(x+y+2·size)·10`; bóng xây +400000; thanh tiến độ và bong bóng 800000+; hiệu ứng 900000; vùng xanh/đỏ 950000.
- **Thời gian:** việc xây và sản xuất lưu bằng mốc thời gian tuyệt đối (`task.start/end`, `lastCollect`) để tiến trình chạy cả khi đóng trang. Không dựa vào bộ đếm `setInterval`.
- **Lưu trữ:**
  - Chỉ `SaveManager` chạm vào localStorage (kể cả phiên đăng nhập và khoá theo tài khoản `mythicEmpires.save.v2.u.<tên>`).
  - Khoá v1 `mythic1` chỉ đọc, giữ làm đường lùi.
  - Đổi cấu trúc bản lưu thì sửa cả `sanitizeV2` và `migrateV1`, kèm kiểm thử.
  - `?dev` ghi vào khoá riêng `mythicEmpires.save.v2.dev`; `?dev&auth` để thử đăng nhập.
- **Tài khoản:** `server/accounts.ts` (code thuần, nhận kho `KV`) và `functions/api/[[path]].ts` (Cloudflare Pages Function, kho D1 `mythic-db`, bảng `kv`, đường dẫn `/api/*`). `tsconfig.server.json` kiểm tra phần máy chủ; `tests/accounts.test.ts` thuộc cấu hình đó. Mật khẩu PBKDF2-SHA256 10.000 vòng, giữ dưới trần 10 ms CPU của gói miễn phí; mỗi tài khoản lưu `iter` riêng. Hai tài khoản cũ (`Quananh12901`, `mint`) được chép từ Netlify bằng `tools/migrate_to_d1.ts` và nhận bằng mã dùng một lần. Không chạy lại script này trên kho thật.
- **Phần thưởng học tập:** mỗi lần thưởng có `id` riêng và `RewardService` bỏ qua `id` đã nhận. Nguồn câu hỏi đi qua `LearningProvider` (hiện là `LocalQuizProvider`).
- **Console trình duyệt:** `__mythic` (GameContext, ví dụ `__mythic.resources.add({ gold: 1000 })`) chỉ có khi chạy `npm run dev` hoặc mở `?dev` không đăng nhập (`CHEATS_ALLOWED` trong `main.ts`); trang thật đã đăng nhập không có, kể cả `?dev&auth`. Khi chạy dev có thêm `__phaser` và `__bus`.
- **Tướng 3 kỹ năng:** Lữ Bố, Vân Long, Chú Cuội, Diệp Phàm, Megumi và bảy tướng một bộ hình khai báo mã kỹ năng, năng lượng chiêu 3, mốc ra đòn đánh thường, tỉ lệ vẽ và độ nhấc khi nhảy ở `src/config/triSkillHeroes.ts`. Cả hai trận và hai cảnh đọc từ đó.
- **Tướng một bộ hình (từ 26/12/2026):** Ngưu Ma Vương, Nhai Tí, Gia Cát Lượng, Hằng Nga, Thanh Sương, Dương Tiễn, La Hầu (`nhatthuc`) dùng một tấm tranh cho cả năm bậc (`ONE_LOOK_IDS` trong `src/config/heroArt.ts`; lấy bậc tranh bằng `artTierOf`, đừng tự ghép `t${tier}`). Độ hiếm cố định ở `rank` trong `heroes.ts`: hỏi bằng `rarityOfHero(id, tier)`, số mảnh để mở bằng `shardsToUnlock(id)`. Bảy tướng cũ không có `rank`, độ hiếm lên theo bậc.
- **Tướng phải quay (từ 27/12/2026):** chọn nền văn minh chỉ được tặng tướng năm bậc của nền đó. `mustWish(id)` trong `heroes.ts` cho biết tướng phải quay ở Giếng Ước: `wishOnly` (năm tướng của năm nền, có mảnh trong mọi rương) hoặc `gachaOnly` (Megumi và Dương Tiễn, chỉ ra trọn ở Rương Vàng). Tướng loại này không nằm trong `gacha.unlocked` thì `sanitizeHeroes` bỏ khi mở bản lưu, nên mã nào thêm tướng vào `roster` cũng phải ghi vào đó. Riêng La Hầu là `bossOnly`: chỉ nhận khi thắng Săn boss, không cần nằm trong `gacha.unlocked`.
- **Sức của Kael, Dương Tiễn và La Hầu (chủ game chốt 01 và 02/01/2027):** đừng hạ Kael, đừng nâng Dương Tiễn hay La Hầu cho ngang Kael. Số đo ở README mục Dương Tiễn. Muốn trận khó hơn thì chỉnh phía địch.
- **Dương Tiễn:** tỷ lệ 0,001% ở Rương Vàng, "PT 5.000" (đang làm là bảo hiểm 5.000 lượt Rương Vàng). `tests/duongtien.test.ts` cho đấu với mười một tướng khác ở cấp 100 để sức không tụt. Chủ game đòi ngoại hình độc quyền, không giống tướng nào khác (bản mượn tranh Lữ Bố đã bị chê): nửa đen nửa trắng bạc, hai cánh khác màu, Hao Thiên Khuyển chạy theo (`heel` trong `vfx.ts`, chỉ là hình). Tranh cắt bằng `tools/cut_duongtien.py`, vẽ lại theo `docs/TRANH_DUONG_TIEN.md`.
- **Pháp Tướng của Dương Tiễn (28/12/2026):** dạng biến hình ở cấp 100, có bộ chiêu và nội tại riêng như Long Hóa của Kael. Số liệu ở `config/duongtien.ts`, chiêu ở `{arenaForm,defenseForm}.ts`, hình ở `formVfx.ts` và `formArt.ts` trong thư mục tướng.
  - Hỏi bằng `isGiant()`. Đừng gán `saint` cho Dương Tiễn: trường đó làm tụt năng lượng và cộng chỉ số của Diệp Phàm.
  - `queues: true` trong bộ móc cho phép bấm trước chiêu kế. Bật cho tướng khác thì chạy lại bài so bản ghi vàng.
  - Vẽ ánh trắng trên cỏ sáng phải bọc bằng `flatly(fx, fx.meadow, …)`, không thì ngả xanh chanh.
  - Tướng đổi cỡ giữa trận khai `resizes: true` trong `vfx`, không thì chiêu vẽ sai chỗ khi bật Giảm hiệu ứng.
  - Phó tướng dùng bản tuyệt kỹ thu nhỏ (`big` trong `eclipse`), để không che sân của tướng chính.
- **Kael (từ 01/01/2027):** đánh để tích Long Huyết, đủ thì người chơi bấm vào Kael (hoặc phím T) để hóa rồng (`requestWake`). Máy không bấm thay, kể cả khi bật Tự chiêu. Phó tướng, Kael của máy và Trí Chiến thì tự hóa. Dạng rồng không có giới hạn giờ: chỉ hết khi người chơi bấm Pháp Tướng Quyền, khi gục hoặc hết trận. Máy không bao giờ bấm chiêu đó cho tướng người chơi đang cầm, kể cả khi bật Tự chiêu; Phó tướng chỉ tung để hạ kẻ cuối (`finisher`). Chiêu 1 phải ra ngay lúc bấm, từ xa cũng được. Dạng rồng không có vết cào, không đấm móc. Số liệu ở `config/kael.ts`.
- **La Hầu:** lúc làm boss luôn vẽ đặc, tướng đứng sau lưng thì bị che; đừng làm mờ boss để lộ tướng (chủ game chê xấu, 02/01/2027). Đúng hai tay, bay vẫn thấy hai chân, Toàn Thực đấm luân phiên hai tay thật (tay vàng, tay đen). Mạnh nhờ mặt trời và chiêu độc quyền, không nhờ chỉ số. Số liệu ở `config/nhatthuc.ts`. Dạng có giờ của La Hầu và Dương Tiễn dùng chung `config/giant.ts`; tệp này không được import `soloTraits.ts`, và `config/kael.ts` không được import `heroes.ts` (vòng lặp import).
- **Phó tướng mạnh như thống lĩnh (chủ game yêu cầu 01/01/2027):** đừng đưa lại hệ số giảm. Bộ chiêu khi tự đánh ở `config/allyKit.ts`, nội tại ở `config/soloTraits.ts`, vùng trúng đòn theo `Ground`, mốc giữa chiêu báo bằng sự kiện `cue`. Tướng địch trên sân làng dùng cùng mã. `tests/soloHeroes.test.ts` so hai vai của từng tướng. Khó thêm thì cộng máu boss theo số Phó tướng, không trừ sức tướng.
- **Tướng chạy phải đổi hai chân, hoặc bay:** khung chạy lấy từ `<tướng>_chay.png` qua `RUNS` trong `tools/cut_gemini_heroes.py`. Tướng bay khai ở `FLIES` (`battle/heroMotion.ts`) và `GLIDES` (`HeroSheetRig.ts`).
- **Trận trên sân làng (từ 01/2027):**
  - Bầy địch ở `battle/assault/horde.ts` và `HORDE`, tính theo Phó tướng của `heroes.battleSquad()`. Đổi `HORDE` thì đo lại `PAR_SECONDS` trong `config/campaignStars.ts`, không thì sao thứ ba không lấy được.
  - Khí thế ở `battle/assault/charge.ts` và `CHARGE`, có ở mọi trận `AssaultSim` trừ khi `raid.noCharge`. Địch vào sân giữa trận phải được `enroll`. Tướng có chiêu 1, chiêu 2 không dùng đồng hồ `skill1`, `skill2` thì khai `quick` trong `defenseKit`.
  - Khoảnh khắc lớn ở `scenes/assault/drama.ts`, `fling.ts`, `warFlag.ts`. Loài bốn chân mới thêm vào `CRAWLS`. Chữ lớn gọi `hud.title()`, lời phụ gọi với `soft` để không đè lời chính.
  - Máy quay chỉ tự đi khi `scene.roaming`. Đừng giật khung hình khỏi tay người đang kéo, phóng hoặc lái tướng.
  - Viện binh và làng vỡ ở `relief.ts` và `RELIEF`, chỉ với làng máy. Nhịp đợt ở `swiftMs`, `hurry` của `HOLD` và `TIDE`.
  - Nền sân mới: thêm vào `config/battlefields.ts`, `tools/cut_battlefields.py` và `scenes/assault/ambience.ts`. Sân tối đặt trong `DARK` để ánh sáng của chiêu vẽ đúng.
  - Người chơi đã lái tướng ra khỏi vùng đỏ thì máy không được kéo vào lại hay tung chiêu lướt vào đó (`dodging` trong hai tệp `zones.ts`).
- **Mã trận theo tướng (từ 20/12/2026):** mỗi tướng một thư mục `src/battle/heroes/<mã tướng>/`:
  - `arena.ts`: chiêu ở Đấu trường và `arenaKit` (bộ móc: bộ 3 chiêu, tự đánh, khiên, nội tại khi ra đòn, khi trúng, khi hạ địch, khi sắp gục, đổi tướng…).
  - `defense.ts`: chiêu ở các trận trên sân làng và `defenseKit` (bộ móc tương tự cho `DefenseSim`).
  - `arenaFx.ts`, `defenseFx.ts`: hiệu ứng lúc tung chiêu (chỉ phần vẽ). Megumi có thêm `arenaShiki.ts`, `defenseShiki.ts` cho thức thần.
  - `vfx.ts`: hình của chiêu ở mọi sân (`heroVfx.ts` khai báo móc `cast`, `hit`, `frame`, `cue`). Móc `frame` chạy mỗi khung hình: tướng mình do `HeroSignature` gọi, Phó tướng do `SubHeroRenderer`, tướng địch ở Đấu trường do `drawFoeLayer` (`scenes/arena/heroDraw.ts`). Đồ nghề chung ở `src/battle/vfx/{kit,textures,cast}.ts`.
  - `arenaCast.ts`, `defenseCast.ts`: ngắm, choáng, làm chậm, trói chân, khiên. `battle/arena/aid.ts`, `battle/defense/aid.ts`: hồi máu, hồi sinh, đẩy lùi, ép đánh mình. Chiêu mới gọi các hàm này. Ở `DefenseSim`, đòn của chiêu phải gửi `{ slot }` khi gọi `dealHeroDamage` để phần vẽ biết chiêu nào trúng.
  - Danh sách móc và tài liệu từng móc ở `src/battle/heroes/arenaKit.ts`, `defenseKit.ts`. Mã chung (`battle/arena/*`, `battle/defense/*`) gọi móc, không hỏi tên tướng.
  - Thêm tướng mới: thêm mã vào `HeroId`, mục trong `config/heroes.ts` (và `triSkillHeroes.ts` nếu dùng 3 chiêu), tạo thư mục tướng với `arena.ts` + `defense.ts` khai báo `arenaKit`/`defenseKit`, thêm một dòng vào `arenaKitOf` và `defenseKitOf`, viết `vfx.ts` rồi thêm một dòng vào bảng trong `heroVfx.ts`. Thêm nội tại vào `config/soloTraits.ts` và bộ chiêu tự đánh vào `config/allyKit.ts`. Chủ game đòi mỗi tướng mới có nội tại và chiêu riêng, không lặp chiêu cũ bằng hình khác. Tướng một bộ hình thêm mã vào `ONE_LOOK_IDS`, thêm tiếng và tên tuyệt kỹ vào `oneLookFx.ts`, thêm phần nạp sẵn hình vào `warmArt.ts`. Phần vẽ tướng (rig, tấm hình) và HUD vẫn có vài chỗ hỏi tên tướng.
- **Cấu trúc mô phỏng:** `BattleSim.ts` và `DefenseSim.ts` giữ trạng thái và API công khai; phần lớn logic là hàm thuần nhận `sim` trong `battle/arena/*` và `battle/defense/*`. Các trường của hai lớp không còn `private` để các module này đọc được, nhưng chỉ code trong `src/battle` nên chạm vào chúng. Phần vẽ cũng tách như vậy vào `scenes/arena/*`, `scenes/defense/*` (đội tướng trên sân rộng) và `scenes/assault/*` (hàm nhận `scene`).
- **Vẽ trận mượt (từ 26/12/2026):** trận tính theo bước 10 ms. Phần vẽ của hai cảnh nằm trong `paint`, chạy qua `smoothView(sim).draw(...)` (`src/battle/smoothView.ts`), nơi toạ độ và `sim.time` được đặt tạm ở giữa hai bước. Ba điều phải giữ:
  - `paint` chỉ đọc trạng thái trận, không sửa.
  - Tuổi động tác (`sim.time - a.start`) trong lúc vẽ có thể âm vài ms.
  - Thêm một loại nhân vật biết đi thì thêm vào `eachBody` của mô phỏng, thiếu thì nó đi khựng.
- **Mã chạy ở mỗi khung hình:** ghi lên bảng trận qua `src/ui/battle/write.ts` (chỉ ghi khi số đổi). Số sát thương gọi `FightFx.number`, nơi dùng lại chữ, vì mỗi Phaser Text mới tốn 0,4 đến 0,7 ms. Texture vẽ bằng canvas của tướng nạp sẵn ở `warmArt.ts`. README mục "Tải tranh và tốc độ vẽ" có số đo trước và sau.
- **Kiểm thử bản ghi vàng:** `tests/simGolden.test.ts` chạy 49 trận cố định (7 tướng cũ × các chế độ; năm tướng mới kiểm thử ở `tests/newHeroes.test.ts`, Dương Tiễn ở `tests/duongtien.test.ts`, La Hầu ở `tests/nhatthuc.test.ts`) và so bản băm của toàn bộ sự kiện và trạng thái. Đổi cấu trúc mã mà làm lệch dù một con số là bài này báo. Khi cố ý đổi lối đánh hay số liệu, chạy `npx vitest run tests/simGolden.test.ts -u` để ghi lại; đặt `GOLDEN_DUMP=<thư mục>` để xuất dấu vết so sánh.
