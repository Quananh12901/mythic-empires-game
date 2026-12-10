# Học theo bài — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm lộ trình bài học theo chương vào bảng Học tập: đọc bài, kiểm tra cuối bài, kiểm tra cuối chương, thưởng lớn một lần, lưu tiến độ và mức thuộc từng câu; nội dung đủ chương 1.

**Architecture:** Logic thuần trong `src/systems/learning/` (`Curriculum`, `LessonService`, trình đọc Markdown dạng cây), dữ liệu trong `src/config/learning/*.json`, bài trong `src/content/learning/ch<N>/*.md` tải lười. Giao diện DOM trong `src/ui/panels/learning/`. Bản lưu mở rộng `LearningStats`.

**Tech Stack:** TypeScript, Vite 8 (`import.meta.glob` với `?raw`), Vitest, PyMuPDF cho script tách chữ.

**Spec:** `docs/superpowers/specs/2026-12-10-hoc-theo-bai-design.md`

## Global Constraints

- Chữ giao diện và chú thích tiếng Việt có dấu; commit message tiếng Việt không dấu; làm trên nhánh `hoc-theo-bai`; không push khi chưa được đồng ý.
- `src/systems/` không import Phaser hay DOM; chỉ `SaveManager` chạm localStorage.
- Đổi bản lưu: sửa `createDefaultSave`, `sanitizeV2`, `migrateV1` (qua `createDefaultSave`), kèm kiểm thử.
- Không dùng `innerHTML` (kể cả thuộc tính `html` của `h()`) cho chữ bài học.
- Bài viết bằng lời người soạn, không chép đoạn văn giáo trình; trích nguyên văn tối đa dưới 15 chữ; 1.200–1.800 chữ mỗi bài; không chép câu trắc nghiệm cuối chương của giáo trình.
- PDF không vào repo; script nhận đường dẫn PDF làm tham số.
- Thưởng bài = 40 × `BASE_REWARD`, XP 400, XP tướng 600; thưởng chương = 80 × `BASE_REWARD`, XP 800, XP tướng 1200; chỉ nhân Học viện (mọi loại) và Kho vàng (riêng vàng).
- Ngưỡng qua bài: `ceil(0.7 × số câu)`; tối đa 5 câu; ngưỡng qua chương: 10/15.
- Hộp thuộc 0–4; trọng số rút câu ôn tập `5 − hộp`.

## Review Focus

1. Bản lưu cũ hoặc bản trên tài khoản không có `lessons/tests/qbox` → mở bình thường, mọi bài trừ 1.1 khoá. (Task 2)
2. Làm qua cùng một bài hai lần, hoặc `rewardLog` đã bị cắt ở 200 dòng → không nhận thưởng lần hai. (Task 4)
3. Bài chưa có file (chương 2–6) → hiện "Đang soạn", không mở, không chặn việc mở khoá chương sau khi chương trước xong. (Task 3, Task 7)
4. Chọn "Bài đã học" khi chưa học bài nào → không treo, không ném lỗi; rơi về "Tất cả". (Task 5)
5. Đóng bảng giữa bài kiểm tra → không tính điểm, không thưởng, không lỗi console; mở lại làm từ đầu. (Task 7)

---

### Task 1: Nhánh và script tách chữ giáo trình

**Files:**
- Create: `tools/extract_textbook.py`

- [ ] **Step 1:** `git checkout -b hoc-theo-bai`; commit spec và kế hoạch: `git add docs/superpowers && git commit -m "Them thiet ke va ke hoach hoc theo bai"`.
- [ ] **Step 2:** Viết `tools/extract_textbook.py <pdf> <thư mục ra> [--from N --to M]`: tự dò độ lệch giữa số trang in và chỉ số trang PDF (tìm trang có "CHƯƠNG 1" ở đầu sau mục lục), ghi `p<số trang in>.txt` cho từng trang, chèn lại dấu cách bị dính bằng cách đọc theo từ (`page.get_text("words")`) thay vì `get_text()`.
- [ ] **Step 3:** Chạy cho trang 1–54 vào thư mục scratch; mở `p4.txt` kiểm tra có chữ "Hóa tệ" với dấu cách đúng.
- [ ] **Step 4:** Commit `tools/extract_textbook.py` ("Them script tach chu giao trinh").

### Task 2: Bản lưu mở rộng

**Files:**
- Modify: `src/core/types.ts` (`LearningStats`), `src/systems/SaveManager.ts` (`createDefaultSave`, `sanitizeV2`)
- Test: `tests/learningProgress.test.ts`

**Interfaces:**
- Produces: `LearningStats` thêm `lessons: Record<string, LessonRecord>`, `tests: Record<string, ChapterTestRecord>`, `qbox: Record<string, number>`; `interface LessonRecord { at: number; score: number }` (score 0..1), `interface ChapterTestRecord { best: number; passedAt?: number }` (best 0..15).
- `sanitizeLearning(raw: unknown): LearningStats` xuất từ `SaveManager.ts`.

- [ ] **Step 1: Kiểm thử hỏng**
  - `bản lưu cũ không có lessons/tests/qbox → {} cả ba` (dùng `sanitizeV2` trên một bản v2 cũ).
  - `làm sạch dữ liệu hỏng`: `lessons: { '1.1': { at: 5, score: 7 }, 'x': 3 }` → `{ '1.1': { at: 5, score: 1 } }`; `qbox: { c1q01: 9, c1q02: -2, c1q03: 'a' }` → `{ c1q01: 4, c1q02: 0 }`; `tests: { '1': { best: 99, passedAt: 'x' } }` → `{ '1': { best: 15 } }`.
  - `createDefaultSave().learning` có ba trường rỗng; `migrateV1(...)` cũng vậy.
  - Không lọc theo danh sách bài ở đây (khoá lạ chỉ bị bỏ nếu sai kiểu) — lọc theo `curriculum.json` làm ở Task 3 trong `Curriculum.prune`, để `SaveManager` không phụ thuộc nội dung.
- [ ] **Step 2:** `npx vitest run tests/learningProgress.test.ts` → FAIL.
- [ ] **Step 3:** Cài đặt; kẹp `score` vào [0,1], `best` vào [0,15], hộp vào số nguyên [0,4]; bỏ mục sai kiểu.
- [ ] **Step 4:** `npx vitest run` toàn bộ → PASS; `npm run typecheck` sạch.
- [ ] **Step 5:** Commit ("Mo rong ban luu hoc tap: bai, kiem tra chuong, hop thuoc").

### Task 3: Danh sách bài và `Curriculum`

**Files:**
- Create: `src/config/learning/curriculum.json`, `src/config/learning/extraQuestions.json` (`{ "questions": [] }` lúc đầu), `src/config/learning/chapterTests.json` (`{ "chapters": [] }`), `src/systems/learning/Curriculum.ts`
- Test: `tests/curriculum.test.ts`

**Interfaces:**
- Consumes: `LearningStats` (Task 2), `BankQuestion` (QuestionBankProvider).
- Produces:
  ```ts
  interface LessonDef { id: string; title: string; file: string; minutes: number; srcs: string[]; ids?: string[]; extraChecks: string[] }
  interface ChapterDef { id: number; title: string; lessons: LessonDef[] }
  type LessonState = 'locked' | 'open' | 'done' | 'soon';
  class Curriculum {
    constructor(def: { chapters: ChapterDef[] }, bank: QuestionBank, extra: BankQuestion[], tests: { chapter: number; questions: BankQuestion[] }[], hasFile: (file: string) => boolean)
    chapters(): ChapterDef[]
    lesson(id: string): LessonDef | undefined
    stateOf(lessonId: string, stats: LearningStats): LessonState
    chapterDone(chapterId: number, stats: LearningStats): boolean
    chapterTestOpen(chapterId: number, stats: LearningStats): boolean
    nextLesson(stats: LearningStats): LessonDef | null   // bài "open" đầu tiên có file
    lessonOf(sourceId: string): string | undefined
    checkPool(lessonId: string): BankQuestion[]           // câu ngân hàng + câu bổ sung của bài
    testPool(chapterId: number): BankQuestion[]
    prune(stats: LearningStats): void                     // bỏ khoá bài/câu không tồn tại
    unlockAll: boolean                                     // dev
  }
  ```
- Ánh xạ câu → bài: câu có mã nằm trong `ids` của bài nào thì thuộc bài đó; còn lại theo `src` thuộc `srcs`.
- `stateOf`: `done` nếu có trong `stats.lessons`; `soon` nếu chưa có file (`hasFile` false) và không `done`; `open` nếu là bài đầu chương 1, hoặc bài trước trong chương `done`, hoặc là bài đầu chương N và `chapterDone(N−1)`; còn lại `locked`. `unlockAll` biến mọi `locked` thành `open`. `chapterDone` bỏ qua bài `soon`? **Không** — chương chỉ xong khi mọi bài `done`.
- `chapterTestOpen` = `chapterDone` và `testPool` không rỗng.

- [ ] **Step 1: Viết `curriculum.json` đủ 57 bài** theo bảng dưới (mỗi bài `file: "ch<N>/<id>.md"`, `minutes: 9`, `extraChecks: []`):

| Chương | Bài (id · tên · srcs) |
| --- | --- |
| 1 Sự phát triển của tiền | 1.1 Khái niệm tiền · [1.1 Khái niệm tiền] / 1.2 Chức năng của tiền · [1.2 Chức năng của tiền] / 1.3.1 Hóa tệ / 1.3.2 Tiền pháp định / 1.3.3 Thanh toán bằng séc / 1.3.4 Thanh toán điện tử và tiền điện tử · [1.3.4 …, 1.3.5 Tiền điện tử] / 1.3.6a CBDC: khái niệm và mô hình / 1.3.6b CBDC: lợi ích, rủi ro, kinh nghiệm các nước (chia 8 câu "1.3.6 CBDC" bằng `ids` khi soạn ở Task 8) / 1.4 Phép đo tiền tệ |
| 2 Thị trường tài chính và công cụ tài chính | 2.1a TTTT: khái niệm, mục đích, chủ thể · [2.1.1, 2.1.2, 2.1.3] / 2.1b Tín phiếu kho bạc và hợp đồng mua lại / 2.1c CCTG, thương phiếu, chấp phiếu / 2.2a Thị trường vốn: khái niệm, mục đích, chủ thể · [2.2.1] / 2.2b Trái phiếu · [Trái phiếu, đô thị, doanh nghiệp] / 2.2c Cổ phiếu, vay thế chấp, cho thuê tài chính / 2.3a Thị trường ngoại hối: khái niệm, mục đích, chủ thể · [2.3.1, 2.3.2] / 2.3b Công cụ ngoại hối · [2.3.4 Công cụ ngoại hối, 2.3.4 Quyền chọn tiền tệ] / 2.3c Tỷ giá hối đoái |
| 3 Ngân hàng thương mại | 3.1 Khái niệm ngân hàng / 3.2 Các loại hình ngân hàng · [3.2 …4 src] / 3.3.1 Chức năng của NHTM / 3.3.2 Vai trò của NHTM · [3.3.1 Vai trò của NHTM] / 3.4.1a Huy động vốn và cấp tín dụng · [3.4.1 Hoạt động truyền thống, 3.4.1 Cấp tín dụng] / 3.4.1b Tài trợ dự án, xuất khẩu, thương mại, chiết khấu / 3.4.1c Bao thanh toán và bảo lãnh / 3.4.2 Hoạt động hiện đại · [+ Ngân hàng số] / 3.5.1 Rủi ro tài chính / 3.5.2 Rủi ro phi tài chính |
| 4 NHTW và chính sách tiền tệ | 4.1a Khái niệm, nguồn gốc, chức năng NHTW · [4.1.1, 4.1.2] / 4.1b Cấu trúc và mức độ độc lập / 4.2a Bảng cân đối NHTW và thị trường mở / 4.2b Cho vay của NHTW và kiểm soát cơ số tiền · [Cho vay của NHTW, Thay đổi tiền mặt lưu thông, Kiểm soát cơ số tiền] / 4.3a Mô hình tạo tiền giản đơn · [4.2 Mô hình tạo tiền] / 4.3b Số nhân tiền M1 và M2 · [4.2 Số nhân M1, M1 M2, M2] / 4.4a Lý thuyết Fisher · [4.3.1] / 4.4b Lý thuyết Keynes · [4.3.2] / 4.4c Friedman và cân bằng cung cầu tiền · [4.3.3] / 4.5a Công cụ CSTT · [4.4.1 ×3] / 4.5b Loại, mục tiêu, truyền dẫn CSTT · [4.4.2, 4.4.3, 4.4.4] |
| 5 Công nghệ tài chính (Fintech) | 5.1a Khái niệm và các làn sóng · [5.1.1, 5.1.2 Làn sóng công nghệ] / 5.1b Công nghệ của làn sóng mới · [5.1.2 Blockchain, Tiền điện tử, Trí tuệ nhân tạo] / 5.1c Động lực, tầm quan trọng, thách thức · [5.1.3, 5.1.4 ×2] / 5.1d Tác động và vai trò · [5.1.5, 5.1.6] / 5.2a Cho vay ngang hàng, tài chính cá nhân, thanh toán, đầu tư · [5.2 Mô hình kinh doanh, Cho vay ngang hàng, Thanh toán, Đầu tư, Tài chính cá nhân] / 5.2b Insurtech và Regtech / 5.3a Các bên trong hệ sinh thái · [5.3.1] / 5.3b Môi trường, hợp tác, cạnh tranh · [5.3.2–5.3.4] / 5.4 Quản trị rủi ro Fintech · [5.4.x ×4] |
| 6 Công nghệ thúc đẩy Fintech | 6.1a Big Data: giới thiệu và 7V · [6.1.1, 6.1.2 Đặc điểm Big Data, 6.1.2 7V] / 6.1b Cấu trúc dữ liệu và ứng dụng Big Data · [6.1.2 Cấu trúc dữ liệu, 6.1.2 Bảng 7.1, 6.1.3] / 6.2a AI và học máy · [6.2.1 ×2] / 6.2b Ứng dụng AI · [6.2.2] / 6.3a Blockchain: định nghĩa và đặc điểm · [6.3.1, 6.3.2] / 6.3b Ứng dụng blockchain / 6.4a API: giới thiệu và đặc điểm · [6.4 API, 6.4.1] / 6.4b Ứng dụng API |

  `srcs` ghi đúng chuỗi `src` trong `ttnh.json` (chép bằng script, không gõ tay).
- [ ] **Step 2: Kiểm thử hỏng** trong `tests/curriculum.test.ts`:
  - `mỗi câu của ttnh.json thuộc đúng một bài` (251 câu, không câu nào 0 hay 2 bài).
  - `bài có file thì có ít nhất 3 câu kiểm tra` (`hasFile` thật: `fs.existsSync`).
  - `mở khoá theo thứ tự`: stats rỗng → 1.1 `open`, 1.2 `locked`; thêm `lessons['1.1']` → 1.2 `open`; với `hasFile = () => true` và mọi bài ch1 `done` → 2.1a `open`, `chapterTestOpen(1)` theo `testPool`.
  - `bài chưa có file là soon và nextLesson bỏ qua nó`.
  - `prune bỏ khoá bài và câu lạ`.
  - `unlockAll mở mọi bài trừ soon`.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Cài đặt `Curriculum`. **Step 5:** Run → PASS (kiểm thử "≥3 câu" chỉ chạy cho bài có file, nên lúc này luôn qua).
- [ ] **Step 6:** Commit ("Them danh sach bai 6 chuong va Curriculum").

### Task 4: `LessonService` — kiểm tra bài, kiểm tra chương, thưởng, hộp thuộc

**Files:**
- Create: `src/systems/learning/LessonService.ts`
- Modify: `src/core/GameContext.ts` (tạo `readonly lessons: LessonService`; gọi `curriculum.prune(data.learning)`), `src/systems/learning/LearningService.ts` (gọi `lessons.recordAnswer` khi ôn tập)
- Test: `tests/lessonService.test.ts`

**Interfaces:**
- Consumes: `Curriculum` (Task 3), `RewardService.grant`, `BuildingManager.bonusTotal`, `BASE_REWARD`.
- Produces:
  ```ts
  export const LESSON_REWARD_MULT = 40, CHAPTER_REWARD_MULT = 80, LESSON_PASS_RATIO = 0.7, LESSON_MAX_CHECKS = 5, CHAPTER_PASS = 10;
  interface QuizItem { sourceId: string; prompt: string; choices: string[]; correctIndex: number; explanation: string; topic: string }
  interface QuizResult { score: number; total: number; passed: boolean; reward?: RewardGrant; firstPass: boolean; leveledUp: boolean }
  class LessonService {
    readonly curriculum: Curriculum
    lessonQuiz(lessonId: string): QuizItem[]          // ≤5 câu, ưu tiên câu chưa có trong qbox, đáp án đã xáo
    chapterQuiz(chapterId: number): QuizItem[]        // đủ testPool, đáp án đã xáo
    finishLesson(lessonId: string, answers: number[], items: QuizItem[]): QuizResult
    finishChapter(chapterId: number, answers: number[], items: QuizItem[]): QuizResult
    recordAnswer(sourceId: string, correct: boolean): void   // hộp thuộc
    rewardPreview(kind: 'lesson' | 'chapter'): RewardGrant   // để hiện mức thưởng
  }
  ```
- Thưởng: mã `lesson:<id>` / `chapter:<id>`, `source: 'lesson'`. Chặn trùng bằng `stats.lessons[id]` / `stats.tests[id].passedAt` trước khi gọi `grant`. Qua lần sau chỉ cập nhật điểm cao nhất. Phát `learning:changed`.
- `rng` truyền qua constructor (mặc định `Math.random`).

- [ ] **Step 1: Kiểm thử hỏng:**
  - `qua bài 3/4 → passed, nhận 4000 vàng (không có Học viện), lessons['x'].score = 0.75`.
  - `2/4 → không qua, không thưởng, bài vẫn open`.
  - `qua lần hai không thưởng thêm, kể cả khi rewardLog bị xoá` (gán `data.rewardLog = []` rồi qua lại → tài nguyên không đổi).
  - `ngưỡng: 2/3 qua, 3/5 không qua, 4/5 qua`.
  - `qua chương 10/15 → 8000 vàng, tests['1'].passedAt có; 9/15 → best = 9, không thưởng`.
  - `recordAnswer: đúng tăng hộp tới 4, sai về 0`; `finishLesson` gọi `recordAnswer` cho từng câu.
  - `lessonQuiz ưu tiên câu chưa gặp và không quá 5 câu`.
- [ ] **Step 2:** FAIL. **Step 3:** Cài đặt. **Step 4:** PASS + `npm run typecheck`.
- [ ] **Step 5:** Commit ("Them LessonService: kiem tra bai, kiem tra chuong, thuong mot lan").

### Task 5: Ôn tập có trọng số và "Bài đã học"

**Files:**
- Modify: `src/systems/learning/QuestionBankProvider.ts`, `src/core/GameContext.ts`
- Test: `tests/learningBank.test.ts` (thêm)

**Interfaces:**
- Constructor thêm tham số tùy chọn `opts?: { extra?: BankQuestion[]; lessonOf?: (sourceId: string) => string | undefined; weight?: (sourceId: string) => number; learned?: () => Set<string> }`.
- Chủ đề đặc biệt `LEARNED_TOPIC = 'learned'`. `topics()` thêm mục `{ id: 'learned', label: 'Bài đã học', … }` khi `learned().size > 0`. Câu bổ sung chỉ vào pool khi chọn `learned` hoặc bài của nó đã học.
- Rút: khi xáo lại bộ bài, lặp mỗi câu `weight(sourceId)` lần (mặc định 1) rồi xáo, bỏ trùng liền kề. GameContext truyền `weight = id => 5 - (qbox[id] ?? 0)`. Lần đầu mở bảng: nếu có bài đã học thì `setTopic('learned')`.
- `setTopic('learned')` khi chưa học bài nào → `null`.

- [ ] **Step 1: Kiểm thử hỏng:** `câu hộp 0 ra nhiều hơn câu hộp 4 trong 500 lần rút` (đếm, tỉ lệ > 2); `chọn learned chỉ ra câu của bài đã học`; `learned khi chưa học → về Tất cả`; các kiểm thử cũ vẫn qua (không truyền opts thì hành vi như cũ).
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit ("On tap uu tien cau hay sai va bai da hoc").

### Task 6: Đọc Markdown bài học

**Files:**
- Create: `src/systems/learning/lessonMarkdown.ts` (phân tích ra cây, thuần), `src/ui/panels/learning/renderLesson.ts` (cây → DOM bằng `h()`), `src/ui/panels/learning/lessonFiles.ts` (`import.meta.glob('../../../content/learning/**/*.md', { query: '?raw', import: 'default' })`, xuất `hasLessonFile(file)` và `loadLesson(file): Promise<string>`)
- Test: `tests/lessonMarkdown.test.ts`

**Interfaces:**
- `type Inline = { t: 'text' | 'b' | 'i'; v: string }`; `type Block = { t: 'h2' | 'h3' | 'p'; c: Inline[] } | { t: 'ul' | 'ol'; items: Inline[][] } | { t: 'table'; head: Inline[][]; rows: Inline[][][] } | { t: 'box'; kind: 'vidu' | 'luuy' | 'nho'; title: string; body: Block[] } | { t: 'source'; c: Inline[] }`.
- `parseLesson(md: string): { title: string; blocks: Block[] }` — `# ` đầu file là tiêu đề; dòng bắt đầu `Nguồn:` là `source`; hộp `> [!kind] Tiêu đề` kéo dài đến hết các dòng `>` liền nhau, phần thân phân tích đệ quy. Thẻ HTML giữ nguyên là chữ.

- [ ] **Step 1: Kiểm thử hỏng:** tiêu đề, `**đậm**` và `*nghiêng*` lồng trong đoạn, danh sách hai loại, bảng 2×2 (bỏ dòng `---`), hộp `nho` có danh sách bên trong, `<script>` ra `text`.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS. `renderLesson` không có kiểm thử đơn vị (xem trên trình duyệt ở Task 9).
- [ ] **Step 5:** Commit ("Them trinh doc Markdown cho bai hoc").

### Task 7: Giao diện thẻ Bài học, trang đọc, kiểm tra

**Files:**
- Modify: `src/ui/panels/LearningPanel.ts` (tách phần ôn tập hiện có thành `renderReview(container)` trong `src/ui/panels/learning/ReviewTab.ts`; `openLearning()` dựng hai thẻ), `src/styles/main.css`, `src/ui/dev/DevPanel.ts` (nút "Mở khoá mọi bài" bật `curriculum.unlockAll` và phát `learning:changed`)
- Create: `src/ui/panels/learning/LessonsTab.ts`, `src/ui/panels/learning/LessonReader.ts`, `src/ui/panels/learning/LessonQuiz.ts`

**Interfaces:**
- Consumes: `game().lessons` (Task 4), `parseLesson`/`renderLesson`/`loadLesson`/`hasLessonFile` (Task 6), `rewardRow`, `button`.
- Một bộ điều hướng trong modal: `type View = { kind: 'list' } | { kind: 'read'; lessonId } | { kind: 'quiz'; lessonId } | { kind: 'chapterQuiz'; chapterId } | { kind: 'review' }`. Phím 1–4/Enter chỉ hoạt động ở `review` và các `quiz`.
- Danh sách: nút "Tiếp tục: <bài>" (theo `nextLesson`), chương dạng `<details>` (chương chứa bài đang mở thì mở sẵn), dòng bài: biểu tượng ✓/▶/🔒/"Đang soạn", tên, "9 phút", mức thưởng khi chưa `done`, điểm khi `done`. Dòng cuối chương "Kiểm tra cuối chương" (khoá nếu `!chapterTestOpen`).
- Trang đọc: "← Danh sách bài", thanh tiến độ cuộn, nội dung, nút "Làm bài kiểm tra" ở cuối. CSS `.lesson-body { font-size: 17px; line-height: 1.65; max-width: 68ch }`, bảng trong `.table-scroll { overflow-x: auto }`, hộp `.lbox.vidu/.luuy/.nho`.
- Kiểm tra: lần lượt từng câu (thẻ câu hỏi và nút đáp án như ôn tập, chưa hiện đúng sai), sau câu cuối gọi `finishLesson`/`finishChapter` rồi hiện bảng kết quả: điểm, từng câu đúng/sai kèm đáp án và giải thích, thưởng (nếu `firstPass`), nút "Bài tiếp theo" / "Đọc lại" / "Làm lại". Đóng modal giữa chừng: không gọi `finish*`.
- Màn 375×812: `.modal-learn` chiếm toàn màn hình khi ở trang đọc (`.modal-learn.reading { width: 100vw; height: 100dvh }`).

- [ ] **Step 1:** Tách thẻ Ôn tập ra `ReviewTab.ts`, giữ nguyên hành vi; `npm run typecheck`; mở `?dev`, bấm H, trả lời một câu → như cũ.
- [ ] **Step 2:** Thêm thẻ, danh sách, trang đọc, kiểm tra, CSS, nút dev.
- [ ] **Step 3:** `npm run typecheck` và `npm test` sạch.
- [ ] **Step 4:** Commit ("Giao dien the Bai hoc, trang doc va kiem tra").

### Task 8: Nội dung chương 1

**Files:**
- Create: `src/content/learning/ch1/*.md` (10 bài), câu bổ sung vào `extraQuestions.json` nếu bài < 3 câu, 15 câu chương 1 vào `chapterTests.json`; chia `ids` cho 1.3.6a/b trong `curriculum.json`.
- Test: `tests/lessonContent.test.ts`

- [ ] **Step 1: Kiểm thử hỏng** `tests/lessonContent.test.ts`: với mọi file `.md` trong `src/content/learning`: có `# ` tiêu đề, có hộp `[!nho]` với 3–5 ý, có dòng `Nguồn:`, không có `<` theo sau chữ cái (thẻ HTML), số chữ 1.000–2.000; `chapterTests` chương có bài thì đủ 15 câu, mã không trùng, đáp án hợp lệ, có giải thích.
- [ ] **Step 2:** Với từng bài: chạy `tools/extract_textbook.py` cho khoảng trang của mục, đọc cùng slide và các câu hỏi của bài, viết bài theo khung: mở bài (vì sao cần biết) → khái niệm → giải thích/ví dụ tự đặt → bảng so sánh (nếu có) → `[!luuy]` chỗ dễ nhầm → `[!nho]` → `Nguồn: Giáo trình Tiền tệ, Ngân hàng và Công nghệ tài chính (ĐH Ngân hàng TP.HCM), tr. x–y; slide chương 1.`
- [ ] **Step 3:** Viết 15 câu kiểm tra chương 1 (mã `t1q01`–`t1q15`, mỗi câu 4 đáp án, `level` 1–3, `explain`), không trùng ý câu trong `ttnh.json` quá nửa.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit ("Soan noi dung chuong 1").

### Task 9: Kiểm chứng và tài liệu

**Files:**
- Modify: `README.md` (mục "Câu hỏi học tập": thêm "Bài học", cách viết bài và thêm chương; cập nhật số kiểm thử)

- [ ] **Step 1:** `npm run typecheck`, `npm test` sạch.
- [ ] **Step 2:** `preview_start mythic-empires`, mở `/?dev`, 1280×800: H → thẻ Bài học, đọc 1.1, làm kiểm tra trượt rồi qua, thấy thưởng và 1.2 mở; tải lại trang → 1.1 vẫn ✓; ôn tập "Bài đã học" chỉ ra câu 1.1; không lỗi console.
- [ ] **Step 3:** 375×812: trang đọc toàn màn hình, bảng cuộn ngang, nút đủ to; chụp màn hình.
- [ ] **Step 4:** Cập nhật README; commit ("Cap nhat README phan bai hoc").
