# Chuyển Mythic Empires sang Cloudflare Pages + D1

## Vì sao

Netlify gói miễn phí có 300 credit mỗi tháng. Mỗi lần đăng bản chính thức tốn 15 credit, và băng thông với lượt gọi hàm cũng trừ vào số đó, nên người dùng hết credit sau vài lần đăng. Cloudflare Pages không tính credit cho mỗi lần đăng (500 lần build mỗi tháng) và không giới hạn băng thông tĩnh, hợp với một game có khoảng 665 file ảnh. Ghi chú dự án cũng đã định chuyển sang Cloudflare trước khi có người chơi thật.

## Mục tiêu

- Game và máy chủ tài khoản chạy trên Cloudflare Pages (`*.pages.dev`) bằng gói miễn phí.
- Bản lưu và tài khoản nằm trong D1.
- Giữ tài khoản `Quananh12901` (có Kael độc quyền) và những tài khoản có cấp người chơi từ 5 trở lên (`levelFromXp(save.player.xp) >= 5`). Các tài khoản khác bị bỏ.
- Chạy thử được cả game lẫn máy chủ trên máy bằng `wrangler pages dev`.

## Không làm

- Không mua tên miền. Không dùng gói Workers trả phí.
- Không tắt hay sửa site Netlify cũ. Đăng bản chính thức lên Netlify tốn credit, nên người dùng tự báo địa chỉ mới cho 2 người chơi kia.
- Không đổi luật trò chơi, cấu trúc bản lưu hay cách đồng bộ của `CloudSync`.

## Điều không được xảy ra

- Mất tiến trình của tài khoản được giữ.
- Người khác chiếm được tài khoản đã chuyển. Mã đặt lại mật khẩu dùng một lần, chỉ lưu dạng băm, có hạn dùng.
- Lời gọi đăng nhập hay đăng ký thường xuyên vượt 10 ms CPU rồi bị Cloudflare ngắt.

## Các hướng đã cân nhắc

| Hướng | Được | Mất |
| --- | --- | --- |
| **A. Gói miễn phí, PBKDF2, mã đặt lại mật khẩu (người dùng chọn)** | 0 đồng | Băm yếu hơn scrypt. Mỗi tài khoản cũ phải đặt mật khẩu mới một lần. |
| B. Workers trả phí 5 USD/tháng, giữ scrypt | Mọi người đăng nhập bằng mật khẩu cũ | Tốn tiền hàng tháng, trái với lý do chuyển nhà |
| C. Workers KV thay cho D1 | Cài đặt đơn giản | Chỉ 1.000 lượt ghi mỗi ngày. Dữ liệu đồng bộ trễ khoảng 60 giây, làm hỏng phần chặn ghi đè bản mới hơn. |

## Thiết kế

### Máy chủ

- Lõi giữ nguyên ở `server/accounts.ts` (`handle(req, kv)`) và vẫn chỉ cần ba lệnh `get`, `set`, `delete`.
- Bỏ `node:crypto`, dùng WebCrypto (`crypto.subtle`, `crypto.getRandomValues`). Cả Node 20 (khi chạy kiểm thử) lẫn Workers đều có sẵn WebCrypto, nên không cần cờ `nodejs_compat`.
- Mật khẩu:
  - Băm bằng PBKDF2-SHA256. Số vòng lấy sau khi đo trên Cloudflare thật: phải nằm thoải mái dưới 10 ms CPU, nhắm khoảng 5 ms.
  - Bản ghi người dùng lưu `algo` và `iter` để sau này đổi được số vòng.
  - Bản ghi cũ (scrypt) không dùng để đăng nhập trên Cloudflare.
- Tài khoản được chuyển sang có thêm `reset: { codeHash, exp }` và chưa có mật khẩu dùng được.
  - Đường dẫn mới `POST /api/claim` nhận `{ username, code, password }`. Đúng mã và còn hạn thì đặt mật khẩu mới, xoá `reset` và trả về mã phiên giống như khi đăng nhập.
  - Mã sai bị tính vào bộ đếm khoá sẵn có (8 lần sai thì khoá 10 phút).
  - Đăng nhập vào tài khoản còn `reset` thì báo: "Tài khoản này vừa chuyển sang máy chủ mới. Nhập mã nhận tài khoản."
- Đăng ký trùng tên một tài khoản đang chờ nhận vẫn bị từ chối như trùng tên thường.
- Hàm nối Cloudflare đặt ở `functions/api/[[path]].ts`. Nó nối `handle` với D1 qua bảng `kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)`, và ghi bằng `INSERT ... ON CONFLICT DO UPDATE`.
- Giữ hàm Netlify cho tới khi chuyển xong. Sau đó xoá `netlify/functions`, `@netlify/blobs` và `netlify.toml`.

### Trò chơi

- Màn đăng nhập có thêm mục "Nhận tài khoản cũ" với ba ô: tên, mã, mật khẩu mới.
- Lời gọi `/api/*` dùng đường dẫn tương đối như cũ, nên phía trò chơi không cần sửa gì thêm.

### Chuyển dữ liệu (chạy một lần)

1. Script `tools/export_netlify_accounts` đọc kho `mythic-accounts` của Netlify Blobs qua `netlify blobs:list` và `blobs:get`, rồi ghi ra một file JSON trong thư mục tạm. File này có mật khẩu đã băm và bản lưu, không được commit.
2. Script `tools/migrate_to_d1` thực hiện các bước sau:
   - Lọc giữ `Quananh12901` và các tài khoản có cấp người chơi từ 5 trở lên.
   - Chạy `stripExclusiveHeroes` lên từng bản lưu.
   - Sinh cho mỗi tài khoản một mã ngẫu nhiên gồm 8 ký tự dễ đọc, có hạn 30 ngày.
   - Ghi một file SQL để nạp vào D1 bằng `wrangler d1 execute --remote --file`.
   - In danh sách tên và mã ra màn hình cho người dùng. Mã không được ghi vào file nào trong repo.
3. Không chép phiên đăng nhập cũ. Mọi người đăng nhập lại.

### Thứ tự

1. Người dùng tạo tài khoản Cloudflare và chạy `npx wrangler login` trên máy này. Bước này người dùng tự làm.
2. Đo số vòng PBKDF2 trên một Worker thử, rồi chốt số vòng.
3. Sửa máy chủ (WebCrypto, PBKDF2, nhận tài khoản) và kèm kiểm thử.
4. Viết hàm Pages và tạo D1, rồi chạy thử trên máy bằng `wrangler pages dev`.
5. Đăng lên Pages, xuất dữ liệu từ Netlify, nạp vào D1, rồi người dùng nhận lại tài khoản của mình để kiểm tra.
6. Cập nhật README và CLAUDE.md (cách chạy, cách đăng, bỏ Netlify).

## Phần để người làm tự quyết

- Tên dự án Pages và tên D1 (đề xuất `mythic-empires` và `mythic-db`).
- Bảng chữ dùng cho mã nhận tài khoản. Bỏ các ký tự dễ nhầm như 0, O, 1, I.
- Chữ báo lỗi cụ thể, viết bằng tiếng Việt có dấu.
