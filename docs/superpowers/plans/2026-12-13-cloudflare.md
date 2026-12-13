# Chuyển sang Cloudflare Pages + D1: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chạy game và máy chủ tài khoản trên Cloudflare Pages + D1 bằng gói miễn phí. Giữ tài khoản `Quananh12901` và các tài khoản có cấp người chơi từ 5 trở lên, mỗi tài khoản giữ lại nhận một mã để đặt lại mật khẩu.

**Architecture:**
- Lõi `server/accounts.ts` giữ nguyên dạng `handle(req, kv)`.
- Bỏ `node:crypto`, dùng WebCrypto. Băm mật khẩu bằng PBKDF2.
- Thêm đường dẫn `POST /api/claim`.
- Hàm Pages `functions/api/[[path]].ts` nối `handle` với D1 qua một bảng `kv` duy nhất.
- Hai script một lần chép dữ liệu từ Netlify Blobs sang D1.

**Tech Stack:** TypeScript, Vite, Vitest, Cloudflare Pages Functions, D1, Wrangler CLI.

**Spec:** `docs/superpowers/specs/2026-12-13-cloudflare-design.md`

## Global Constraints

- Gói miễn phí: mỗi lời gọi tối đa 10 ms CPU. PBKDF2 nhắm khoảng 5 ms.
- Không dùng cờ `nodejs_compat`. Code máy chủ chỉ dùng WebCrypto và các API web chuẩn.
- Giữ tài khoản khi `levelFromXp(save.player.xp) >= 5` hoặc khi tên (viết thường) là `quananh12901`.
- Mã nhận tài khoản: 8 ký tự, bảng chữ `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, hạn 30 ngày, chỉ lưu dạng băm SHA-256.
- Không commit dữ liệu xuất từ Netlify, file SQL nạp D1 hay mã nhận tài khoản. Tất cả nằm trong thư mục tạm.
- Chữ giao diện và chú thích viết tiếng Việt có dấu. Commit message viết tiếng Việt không dấu.
- Chỉ đăng lên Cloudflare khi người dùng đồng ý. Không đăng bản chính thức lên Netlify.

## Review Focus

1. **Tài khoản đang chờ nhận:** đăng nhập phải báo cần mã chứ không báo "sai mật khẩu". Đăng ký trùng tên vẫn phải bị từ chối.
2. **Dùng lại mã:** mã đã dùng hoặc hết hạn thì bị từ chối. Mã sai được tính vào bộ đếm khoá 8 lần.
3. **Tài khoản đăng ký mới trên Cloudflare** dùng PBKDF2 và đăng nhập, đăng xuất, lưu game bình thường.
4. **Script chuyển dữ liệu:** bản lưu hỏng, thiếu `player` hoặc thiếu `xp` không được làm script dừng giữa chừng. Bản lưu của tài khoản khác được gỡ Kael.
5. **Ghi D1 trùng khoá:** ghi lại cùng khoá thì cập nhật bản cũ, không báo lỗi.

---

### Task 1: Đo PBKDF2 trên Cloudflare thật (người dùng làm bước 1)

**Files:**
- Create (tạm, không commit): `<scratchpad>/pbkdf2-probe/worker.js`

**Interfaces:**
- Produces: hằng `PBKDF2_ITER`, dùng ở Task 2.

- [ ] **Step 1:** Người dùng tạo tài khoản Cloudflare và chạy `npx wrangler login` trên máy này. `npx wrangler whoami` phải in ra tài khoản.
- [ ] **Step 2:** Viết một Worker thử.
  - Nhận `?iter=N`, gọi `crypto.subtle.deriveBits` với PBKDF2-SHA256, 32 byte, rồi trả về thời gian chạy.
  - Đăng bằng `npx wrangler deploy` dưới tên `mythic-pbkdf2-probe`.
- [ ] **Step 3:** Gọi lần lượt với iter 10.000, 20.000, 50.000 và 100.000, mỗi mức 5 lần.
  - Xem CPU time của từng mức trong `npx wrangler tail` hoặc trên bảng điều khiển.
  - Chốt mức lớn nhất có CPU trung vị dưới khoảng 5 ms.
- [ ] **Step 4:** Xoá Worker thử bằng `npx wrangler delete mythic-pbkdf2-probe`.
  - Ghi `Ruling:` vào sổ, nêu số vòng đã chọn và dữ liệu đo.
  - Nếu không mức nào đạt, dừng lại hỏi người dùng (gói trả phí hay chấp nhận số vòng thấp).

### Task 2: Máy chủ dùng WebCrypto, PBKDF2 và nhận tài khoản

**Files:**
- Modify: `server/accounts.ts`
- Modify: `tests/accounts.test.ts`

**Interfaces:**
- Consumes: `PBKDF2_ITER` (Task 1).
- Produces:
  - `hashPassword(password): Promise<{ algo: 'pbkdf2-sha256'; iter: number; salt: string; hash: string }>`
  - `verifyPassword(password, rec): Promise<boolean>`
  - `hashClaimCode(code: string): Promise<string>` (SHA-256 hex của mã đã viết hoa và bỏ khoảng trắng)
  - `CLAIM_ALPHABET`, `makeClaimCode(): string`
  - `UserRecord` gains `algo?`, `iter?`, `reset?: { codeHash: string; exp: number }`
  - Đường dẫn `POST /claim` nhận `{ username, code, password }`, trả `200 { token, username }`
  - `MemoryKV` không đổi

- [ ] **Step 1: Write the failing tests** trong `tests/accounts.test.ts`:
  - `'mật khẩu băm bằng PBKDF2 và lưu số vòng'`: đăng ký xong, bản ghi `user/<tên>` có `algo === 'pbkdf2-sha256'`, `iter === PBKDF2_ITER`, và kho không chứa mật khẩu gốc.
  - `'tài khoản chuyển sang phải nhận bằng mã'`:
    - Đặt sẵn `user/cu` với `reset: { codeHash: await hashClaimCode('ABCD2345'), exp: now + 1e6 }` và không có `hash`.
    - `POST /login` trả 403, `error` chứa "mã nhận tài khoản".
    - `POST /claim` với mã `'abcd 2345'` (viết thường, có khoảng trắng) và mật khẩu mới trả 200 kèm `token`.
    - Sau đó `/login` bằng mật khẩu mới trả 200, và `/claim` lần hai bằng cùng mã trả 400.
  - `'mã sai hoặc hết hạn bị từ chối, sai nhiều lần thì khoá'`:
    - Mã sai trả 401.
    - Mã đúng nhưng `exp < now` trả 410.
    - Sau 8 lần mã sai, mã đúng cũng trả 429.
  - `'đăng ký trùng tên tài khoản đang chờ nhận bị từ chối'`: trả 409.
  - `'makeClaimCode chỉ dùng bảng chữ dễ đọc'`: 200 mã đều khớp `/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/`.
- [ ] **Step 2: Run** `npx vitest run tests/accounts.test.ts`. Expected: các kiểm thử mới FAIL vì `hashClaimCode`, `/claim` và `algo` chưa có.
- [ ] **Step 3: Implement** trong `server/accounts.ts`:
  - Thay `createHash`, `randomBytes`, `scrypt` và `timingSafeEqual` bằng `crypto.subtle` và `crypto.getRandomValues`. Thêm phép so sánh hằng thời gian tự viết trên `Uint8Array`.
  - `sha256` thành bất đồng bộ (`crypto.subtle.digest`). Dùng cho khoá phiên và mã nhận.
  - `/login` khi bản ghi có `reset` thì trả 403 với câu "Tài khoản này vừa chuyển sang máy chủ mới. Nhập mã nhận tài khoản."
  - `/claim` kiểm tra theo thứ tự: tên và mật khẩu hợp lệ, tài khoản có `reset`, chưa bị khoá, còn hạn, đúng mã. Mã sai thì tăng `fails` giống mật khẩu sai.
- [ ] **Step 4: Run** `npx vitest run tests/accounts.test.ts`. Expected: PASS hết, kể cả các kiểm thử cũ và kiểm thử khoá Kael.
- [ ] **Step 5: Run** `npm run typecheck`. Expected: sạch. `tsconfig.server.json` không còn cần `types: ["node"]` cho `server/`; giữ lại nếu `netlify/functions` vẫn cần.
- [ ] **Step 6: Commit** với message `"Cloudflare: may chu dung WebCrypto, PBKDF2, nhan tai khoan bang ma"`.

### Task 3: Màn "Nhận tài khoản cũ" trong game

**Files:**
- Modify: `src/account/api.ts`
- Modify: `src/account/AccountScreen.ts`
- Modify: `src/styles/account.css` (nếu cần)

**Interfaces:**
- Consumes: `POST /claim` (Task 2).
- Produces: `accountApi.claim(username, code, password): Promise<{ token: string; username: string }>`.

- [ ] **Step 1:** Thêm `accountApi.claim`, gọi giống `login`.
- [ ] **Step 2:** Thêm thẻ thứ ba "Nhận tài khoản cũ" vào màn đăng nhập.
  - Ba ô: tên đăng nhập, mã nhận tài khoản, mật khẩu mới. Thành công thì vào game y như sau khi đăng nhập.
  - Khi `/login` trả 403 kèm câu về mã, tự chuyển sang thẻ này và giữ tên đã gõ.
- [ ] **Step 3:** Run `npm run typecheck` và `npm test`. Expected: sạch, tất cả qua.
- [ ] **Step 4:** Kiểm tra trên trình duyệt ở Task 4 (cần máy chủ chạy).
- [ ] **Step 5: Commit** với message `"Cloudflare: man nhan tai khoan cu"`.

### Task 4: Hàm Pages, D1 và chạy thử trên máy

**Files:**
- Create: `functions/api/[[path]].ts`
- Create: `server/d1kv.ts`
- Create: `wrangler.toml`
- Create: `migrations/0001_kv.sql`
- Create: `tests/d1kv.test.ts`
- Modify: `package.json`
- Modify: `tsconfig.server.json`

**Interfaces:**
- Consumes: `handle`, `KV` (Task 2).
- Produces: `d1KV(db: D1Like): KV`, với `D1Like` là phần nhỏ của `D1Database` dùng tới (`prepare().bind().first()/run()`). Script npm `cf:dev`, `cf:deploy`.

- [ ] **Step 1: Write the failing test** `tests/d1kv.test.ts` với một D1 giả trong bộ nhớ:
  - `set` hai lần cùng khoá thì `get` trả giá trị sau.
  - `get` khoá chưa có trả `null`.
  - `delete` xong thì `get` trả `null`.
  - Các câu SQL gửi đi phải là `SELECT value FROM kv WHERE key = ?`, `INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value` và `DELETE FROM kv WHERE key = ?`.
- [ ] **Step 2: Run** `npx vitest run tests/d1kv.test.ts`. Expected: FAIL vì chưa có module.
- [ ] **Step 3: Implement** `server/d1kv.ts`, `migrations/0001_kv.sql` (`CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);`) và `functions/api/[[path]].ts`:
  - `onRequest` gọi `handle(context.request, d1KV(context.env.DB))`.
  - Có lỗi thì trả 500 kèm câu tiếng Việt như hàm Netlify.
- [ ] **Step 4:** Viết `wrangler.toml` với `name = "mythic-empires"`, `pages_build_output_dir = "./dist"`, `compatibility_date` là ngày hiện tại, và `[[d1_databases]] binding = "DB", database_name = "mythic-db", database_id = <từ bước 5>`.
- [ ] **Step 5:** Tạo D1:
  - `npx wrangler d1 create mythic-db`, rồi dán `database_id` vào `wrangler.toml`.
  - `npx wrangler d1 migrations apply mythic-db --local`.
  - Thêm script `"cf:dev": "npm run build && wrangler pages dev"` và `"cf:deploy": "npm run build && wrangler pages deploy"`. Cài `wrangler` và `@cloudflare/workers-types` vào devDependencies.
- [ ] **Step 6: Run** `npx vitest run` và `npm run typecheck`. Expected: tất cả qua.
- [ ] **Step 7:** Thêm cấu hình `mythic-empires-cf` (cổng 8788) vào `.claude/launch.json`, rồi mở `http://localhost:8788`. Kiểm tra trên trình duyệt:
  - Đăng ký `thucf1`, chơi một chút, tải lại trang: tiến trình còn.
  - Đăng xuất rồi đăng nhập lại được.
  - Nạp tay một tài khoản chờ nhận vào D1 local bằng `wrangler d1 execute --local`, rồi nhận bằng mã qua màn mới.
  - Xem ở cả cỡ máy tính lẫn 375×812.
- [ ] **Step 8: Commit** với message `"Cloudflare: ham Pages, D1, chay thu tren may"`.

### Task 5: Script chuyển dữ liệu

**Files:**
- Create: `tools/migrate_to_d1.ts` (chạy bằng `npx tsx`; thêm `tsx` vào devDependencies)
- Create: `tests/migrateToD1.test.ts`

**Interfaces:**
- Consumes: `levelFromXp` (`src/systems/PlayerManager.ts`), `stripExclusiveHeroes` (`src/config/exclusive.ts`), `makeClaimCode` và `hashClaimCode` (Task 2).
- Produces: `planMigration(entries: { key: string; value: string }[], now: number): Promise<{ sql: string; codes: { username: string; code: string }[]; skipped: string[] }>`.

- [ ] **Step 1: Write the failing test** `tests/migrateToD1.test.ts` với dữ liệu giả gồm 4 tài khoản:
  - `quananh12901` cấp 1 có Kael: được giữ, Kael còn.
  - `ban1` có xp ứng với cấp 6 và có Kael: được giữ, Kael bị gỡ.
  - `ban2` cấp 2: bị bỏ, nằm trong `skipped`.
  - `hong` có bản lưu không parse được: bị bỏ, không ném lỗi.
  - Thêm một khoá `session/...`: không được chép.
  - SQL chứa `INSERT INTO kv` cho `user/quananh12901`, `save/quananh12901`, `user/ban1` và `save/ban1`. Bản ghi user không còn `salt`/`hash` cũ mà có `reset.codeHash` khớp `hashClaimCode(code)` và `reset.exp === now + 30 ngày`.
  - Dấu nháy đơn trong JSON được nhân đôi (`''`).
- [ ] **Step 2: Run** `npx vitest run tests/migrateToD1.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `planMigration`. Phần chạy:
  - Đọc file JSON xuất ở Task 6 (`[{key, value}]`), ghi `<thư mục tạm>/d1-import.sql`, rồi in bảng tên và mã ra màn hình.
  - Đường dẫn file nhận qua tham số dòng lệnh.
- [ ] **Step 4: Run** `npx vitest run` và `npm run typecheck`. Expected: tất cả qua.
- [ ] **Step 5: Commit** với message `"Cloudflare: script chuyen du lieu tu Netlify sang D1"`.

### Task 6: Đăng lên Cloudflare và chuyển dữ liệu thật (cần người dùng đồng ý)

**Files:**
- Create (tạm, không commit): `<thư mục tạm>/netlify-export.json`, `<thư mục tạm>/d1-import.sql`

- [ ] **Step 1:** Hỏi người dùng có đồng ý đăng và nạp dữ liệu không.
- [ ] **Step 2:** `npx wrangler d1 migrations apply mythic-db --remote`, rồi `npm run cf:deploy`. Lần đầu wrangler tạo dự án Pages `mythic-empires`.
- [ ] **Step 3:** Xuất từ Netlify:
  - `npx netlify-cli blobs:list mythic-accounts --json`, rồi `blobs:get` từng khoá `user/*` và `save/*`.
  - Ghi `<thư mục tạm>/netlify-export.json`.
  - Đọc lại file xem số tài khoản và cấp của từng người có hợp lý không.
- [ ] **Step 4:** Chạy `npx tsx tools/migrate_to_d1.ts <export> <sql>`, rồi `npx wrangler d1 execute mythic-db --remote --file <sql>`.
- [ ] **Step 5:** Mở địa chỉ `*.pages.dev`:
  - Gửi mã của `Quananh12901` cho người dùng để họ tự nhận tài khoản.
  - Người dùng xác nhận Kael, cấp và công trình còn nguyên.
  - Xoá hai file tạm sau khi người dùng xác nhận xong.

### Task 7: Dọn Netlify và cập nhật tài liệu

**Files:**
- Delete: `netlify/functions/api.mts`, `netlify.toml`
- Modify: `package.json` (bỏ `@netlify/blobs`), `tsconfig.server.json`, `README.md`, `CLAUDE.md`

- [ ] **Step 1:** Xoá các file Netlify và gói `@netlify/blobs`. Cập nhật `include` của `tsconfig.server.json` (`server`, `functions`, các test máy chủ).
- [ ] **Step 2:** Cập nhật README và CLAUDE.md:
  - Cách chạy là `npm run cf:dev`, cách đăng là `npm run cf:deploy`.
  - Kho D1 tên `mythic-db`, bảng `kv`.
  - Ghi cách nhận tài khoản bằng mã.
  - Bỏ hướng dẫn Netlify.
- [ ] **Step 3:** Run `npm run typecheck` và `npm test`. Expected: sạch, tất cả qua.
- [ ] **Step 4: Commit** với message `"Cloudflare: bo Netlify, cap nhat tai lieu"`.
