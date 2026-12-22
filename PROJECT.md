# Mythic Empires · Hồ sơ tiếp nối dự án

## Mở phiên làm việc mới

Có thể dùng câu này cho phần hướng dẫn của dự án hoặc gửi ở đầu cuộc trò chuyện.

> Tiếp tục Mythic Empires. Đọc AGENTS.md và PROJECT.md, kiểm tra phiên bản cùng các thay đổi đang có trước khi sửa. Dùng bản mới nhất mình cung cấp, giữ nguyên những quyết định đã chốt nếu mình chưa đổi ý. Làm việc trong workspace, kiểm tra trong game và cập nhật PROJECT.md sau mỗi mốc. Trao đổi bằng tiếng Việt.

Hồ sơ giúp tiếp nối công việc. Mã nguồn là bản để sửa. Nếu phiên mới không truy cập được thư mục cũ, hãy đính kèm gói **source.zip** mới nhất có hai tệp này. Gói **play.zip** dành cho người chơi. Liên kết xem thử có thể hết hạn. Tệp lưu nhân vật và làng thuộc trình duyệt hoặc tài khoản của người chơi, không nằm trong các gói tải.

## Bản hiện tại

- Phiên bản **0.8.0**, làm trong `/workspace/mythic-empires-game`, nhánh cục bộ `upgrade/spirit-art`, kế thừa 0.7.0 ở `49170e2`. Kho gốc của chủ game là [Quananh12901/mythic-empires-game](https://github.com/Quananh12901/mythic-empires-game). Các thay đổi mới đang ở workspace. GitHub và bản phát hành có thể cũ hơn.
- Mã dùng TypeScript, Phaser 3, Vite. Node.js từ 22.19. Từ thư mục có `package.json`, chạy `npm ci` khi cần cài thư viện, sau đó `npm run dev`. Mở [Thử chiêu](http://localhost:5173/?dev&heroes).
- Hồ sơ này ghi các thay đổi tiếp sau nhật ký cũ. Khi phiên bản hoặc nhánh đã đổi, xem `git status -sb`, `git log -5 --oneline`, `package.json` và nội dung tệp thực tế trước khi tiếp tục.

## Quyết định của chủ game

1. Ưu tiên tranh fantasy giàu chi tiết, ánh sáng có chiều sâu, sắc độ hòa với sân và nhà. Cần giữ dáng nhận diện, vũ khí, trang phục của cùng bậc xuyên suốt động tác. Hạn chế bề mặt nhựa, kéo giãn cơ thể và che vòng báo đòn.
2. **Mahoraga** (còn gọi là Mahuraga) phải bám bộ hình của chính game, thân đá trắng xám, đầu có cánh, miệng cười, bánh xe vàng tám hạt, tay quấn băng, quần đen. Chủ game đã bỏ phương án hiệp sĩ. Không thêm mũ, giáp vai, áo choàng hay giày giáp. Giữ nguyên đấm luân phiên và chuỗi quyền tăng tốc.
3. **Kael** (Keo) đánh boxing trái, phải rồi liên quyền. Giữ nhịp ra đòn và thu tay. Dùng sân thử để xem tướng, giữ nguyên quyền sở hữu tướng của tài khoản.
4. **Megumi** cần rõ tư thế kết ấn, sáu thức thần dễ phân biệt và không che chủ tướng. **Diệp Phàm** dùng phong cách tu tiên, quyền cước và Thánh Thể ánh kim. Ngộ Không phải giữ tỉ lệ khi dùng chiêu.
5. Giữ tiến trình cũ, các mốc mở kỹ năng, sát thương và hồi chiêu khi sửa hình ảnh. Ưu tiên điện thoại và chế độ Giảm hiệu ứng. Chưa đưa bản thử lên GitHub hay thay game đang phát hành.

## Các mốc đã làm

| Bản | Nội dung |
| --- | --- |
| 0.3–0.4 | Cảnh làng, học tập, mở đầu, cảnh báo đòn, đỡ và phản công |
| 0.5–0.6 | Chân dung, nhịp đánh, dấu hiệu tuyệt kỹ, sửa tỉ lệ Ngộ Không, sân thử tướng |
| 0.7 | Thiên Long, Liên Nguyệt, Phượng Hoàng, cảnh Bảo vệ thành và hiệu ứng môi trường |
| 0.8 | 35 chân dung theo bậc, làm lại bộ tranh Diệp Phàm và bốn bậc đầu Megumi, cập nhật sáu thức thần, chín loại quái và biểu tượng chiêu. Thêm Ảnh Điện, Hỏa Ngục, chọn bậc và đối thủ khi thử |

## Bản đồ mã nguồn

| Phần cần sửa | Nơi xem trước |
| --- | --- |
| Bậc, chân dung, ảnh tướng | `src/config/heroes.ts`, `src/config/heroArt.ts`, `public/assets/hero-art/` |
| Tư thế và chiêu | `src/battle/HeroSheetRig.ts`, `KaelRig.ts`, `HeroSignature.ts`, `FightFx.ts` |
| Thức thần và Mahoraga | `src/battle/ShikigamiRenderer.ts`, `spiritPose.ts`, `guardianLight.ts`, `mahoragaFlurry.ts`, `src/config/megumiFrames.json` |
| Quái và đòn đánh | `src/config/forest.ts`, `src/battle/SheetRig.ts` |
| Sân và Thử chiêu | `src/config/courts.ts`, `src/scenes/arena/stage.ts`, `src/battle/BattleSky.ts`, `src/ui/dev/HeroTrial.ts` |
| Bản lưu | `src/systems/SaveManager.ts`, `src/account/` |
| Gói chơi riêng | `tools/portable/` và thư mục `dist/` sau khi chạy `npm run build` |

Bốn tấm Mahoraga gốc ở `public/assets/heroes/megumi/shiki/mahoraga_*.webp`. Mỗi tấm 4×3, ô 300 px, điểm neo (150, 286). Ánh sáng xử lý khi nạp, giữ kênh trong suốt và không sửa tệp gốc. Tọa độ ánh sáng bánh xe theo từng tư thế nằm trong `spiritPose.ts`. Năm thức thần khác dùng tranh 4×2. Với Diệp Phàm, tấm số 6 là dạng biến hình, nhân vật vẫn có năm bậc.

## Kiểm tra lại

- `npm run build` kiểm tra kiểu và đóng gói. Các bài kiểm tra trọng tâm có thể chạy bằng `npm test -- tests/spiritArt.test.ts tests/heroArt.test.ts tests/sheetPixels.test.ts tests/hoangco.test.ts`.
- [Megumi và Mahoraga](http://localhost:5173/?dev&heroes=megumi&tier=5&court=shrine&foe=infernoLord) · chọn **Vào trận**, chọn ô Mahoraga ở cuối hàng sáu thức thần, rồi **E** hoặc **Điều khiển**. Xem chuỗi đấm, sau đó thử **1**, **2**, **3**. Bấm **E** để trở lại Megumi.
- [Diệp Phàm](http://localhost:5173/?dev&heroes=diepham&tier=5&court=inferno&foe=treantBoss) · bấm **3** rồi **2**. [Kael](http://localhost:5173/?dev&heroes=kael&tier=5&court=phoenix&foe=alphaWolf) · xem đánh thường, thử **1** rồi **3** và **2**.
- Xem lại với màn hình điện thoại dọc, ngang và khi bật Giảm hiệu ứng. So sánh thanh máu, vòng báo đòn, độ rõ của nút điều khiển. Kiểm tra bản lưu khách ở cùng địa chỉ và cùng hồ sơ trình duyệt. Sân thử dùng dữ liệu riêng.

### Kết quả ở bản 0.8.0

- Đóng gói TypeScript và Vite thành công. Có 974 bài đạt trong 71 tệp kiểm tra đã chạy. Không chạy hai tệp kiểm tra Giếng Ước và trang bị.
- Đã thử 35 tổ hợp tướng và bậc trong Chromium, đổi giữa năm sân và sáu đội hình đối thủ, xem cả sáu thức thần và điều khiển Mahoraga. Đã kiểm tra Canvas, WebGL phần mềm, màn hình dọc 390×844 và ngang 844×390.
- Đã mở lại bản lưu khách mẫu từ 0.7.0 trên 0.8.0. Nền văn minh, tướng, người chơi, nhà, tài nguyên và cờ trận mở đầu khớp trước và sau khi chuyển bản. Thao tác thử tướng bằng cảm ứng mô phỏng không làm đổi bản lưu chơi chính.

## Việc còn lại

Ưu tiên phản hồi của chủ game sau khi xem Mahoraga, đặc biệt độ sáng của bánh xe và vệt quyền. Cần đo thêm độ mượt trên điện thoại thật khi nhiều thức thần cùng tung chiêu. Kiểm tra trình duyệt mô phỏng không đo được hiệu năng thiết bị thật. Chưa có yêu cầu phát hành.

Khi kết thúc một mốc mới, thay phần bản hiện tại và việc còn lại, bổ sung một dòng vào bảng các mốc và ghi rõ kiểm tra nào đã chạy.
