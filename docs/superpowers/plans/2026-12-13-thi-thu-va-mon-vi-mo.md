# Thi thử và môn Kinh tế vĩ mô: kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm môn Vĩ mô (chỉ câu hỏi) và chế độ Thi thử cho cả hai môn trong bảng Học tập.

**Architecture:** Mỗi môn là một `SubjectDef` (ngân hàng câu + thể thức thi). `LearningService` giữ một `QuestionBankProvider` cho mỗi môn và đổi theo `learning.subject`. `ExamService` (logic thuần) rút đề, chấm, ghi lịch sử, trả thưởng qua `RewardService`. Giao diện thêm công tắc môn và thẻ Thi thử.

**Tech Stack:** TypeScript, Vite, Vitest, DOM UI (`src/ui/dom.ts`).

**Spec:** `docs/superpowers/specs/2026-12-13-thi-thu-va-mon-vi-mo-design.md`

## Global Constraints

- Chữ giao diện và chú thích tiếng Việt có dấu.
- `src/systems/` không import Phaser hay DOM.
- Đổi bản lưu: sửa `sanitizeLearning` (dùng trong `sanitizeV2` và `migrateV1`) kèm kiểm thử.
- Mã câu Vĩ mô: `vm<ch>q<n>`, `vm<ch>tf<n>`, `vm<ch>lms<n>`. Mã thưởng thi: `exam:<môn>:full:<YYYY-MM-DD>`, `exam:<môn>:ch<N>:<YYYY-MM-DD>`.
- Thi cả môn 40 câu / 60 phút; kiểm tra chương 10 câu / 15 phút. Lịch sử tối đa 30 mục.
- Thưởng thi: `số câu đúng × BASE_REWARD` (+10 × `BASE_REWARD` nếu cả môn đạt ≥ 8 điểm), XP và XP tướng tính cùng hệ số; không hệ số Học viện, chuỗi, độ khó.
- Xong: `npm run typecheck`, `npm test`, xem `?dev` ở máy tính và 375×812.

## Review Focus

- Đề Vĩ mô có câu "Tất cả các câu trên đều đúng": thứ tự đáp án phải giữ nguyên, ở cả Ôn tập và Thi thử.
- Chương có ít câu hơn số cần rút (kiểm tra chương 10 câu khi chương chỉ có 8 câu 4 đáp án): đề lấy hết câu có, không lặp, không lỗi.
- Hết giờ khi tab bị ẩn: lúc quay lại, bài tự nộp với các câu đã chọn.
- Đổi môn khi đang ở Ôn tập: câu đang hiện thuộc môn cũ không được chấm bằng nguồn môn mới.
- Bản lưu cũ không có `subject`, `exams`: mở ra là môn TTNH, lịch sử rỗng.

---

### Task 1: Dữ liệu Vĩ mô

**Files:** Create `tools/import_macro.mjs`, `data-src/vimo/lms_explain.json`, `src/config/learning/vimo.json`; Test `tests/learningBank.test.ts`.

- [ ] Viết lời giải ngắn cho 179 câu LMS (khoá `vm2lms1`… theo thứ tự trong `lms_c2_c3.json`).
- [ ] Script: đọc trang tải về (đối số 1), `data-src/vimo/*.json`; ghi `vimo.json` `{ source: "Ôn Kinh tế vĩ mô MES303", importedAt, chapters: [{ id, title, questions: BankQuestion[] }] }`. `level` 2 cho câu 4 đáp án, 1 cho Đúng/Sai; `src` là `Quiz`, `Đúng/Sai`, `LMS`; `fixedOrder: true` khi có đáp án dạng "Tất cả/Cả … đều đúng/sai", "(a)", "(b)" hoặc Đúng/Sai. Xoá nhãn sót `^\([a-d]\)\s*`. Kiểm tra mã không trùng, `answer` hợp lệ, mỗi câu có `explain`.
- [ ] Test: tổng 99 + 25 + 179 câu 4 đáp án và 88 câu Đúng/Sai; 8 chương; mọi mã bắt đầu `vm`; mọi câu có `explain`.
- [ ] Commit.

### Task 2: Giữ thứ tự đáp án

**Files:** Modify `src/systems/learning/QuestionBankProvider.ts` (`BankQuestion.fixedOrder?: boolean`, `draw()` bỏ xáo khi có cờ). Test `tests/learningBank.test.ts`: câu `fixedOrder` rút 20 lần với rng bất kỳ luôn có `choices` đúng thứ tự gốc.

### Task 3: Môn học và bản lưu

**Files:** Create `src/config/learning/subjects.ts`; Modify `src/core/types.ts`, `src/systems/SaveManager.ts`, `src/systems/learning/LearningService.ts`, `src/core/GameContext.ts`; Test `tests/learningProgress.test.ts`.

**Interfaces (Produces):**
- `type SubjectId = 'ttnh' | 'vimo'`; `interface SubjectDef { id; name; short; bank: QuestionBank; extra: BankQuestion[]; hasLessons: boolean; exam: { full: { count: 40; minutes: 60 }; chapter: { count: 10; minutes: 15 } } }`; `SUBJECTS: Record<SubjectId, SubjectDef>`; `isSubjectId(x): x is SubjectId`.
- `LearningStats.subject: SubjectId`, `LearningStats.exams: ExamRecord[]`, `ExamRecord { subject: SubjectId; scope: 'full' | number; correct: number; total: number; at: number }`.
- `LearningService`: constructor nhận `Record<SubjectId, LearningProvider>`; `subject` getter; `setSubject(id)` (lưu, phát `learning:changed`); `subjectDef`.
- Test: bản lưu không có trường mới → `subject: 'ttnh'`, `exams: []`; môn lạ → `ttnh`; mục thi hỏng bị bỏ, quá 30 bị cắt còn 30 mục cuối.

### Task 4: ExamService

**Files:** Create `src/systems/learning/ExamService.ts`; Modify `GameContext.ts` (`readonly exams: ExamService`); Test `tests/exam.test.ts`.

**Interfaces (Produces):**
- `ExamItem { sourceId; chapter: number; prompt; choices: string[]; correctIndex; explanation?: string; lms: boolean }`
- `Exam { subject; scope; items: ExamItem[]; start: number; end: number }`
- `start(subject, scope, now = Date.now()): Exam`
- `rewardAvailable(subject, scope, now = Date.now()): boolean`
- `submit(exam, picks: (number | null)[], now = Date.now()): ExamResult` với `ExamResult { correct; total; score10: number; byChapter: { chapter; correct; total }[]; reward?: RewardGrant; leveledUp: boolean }`
- `history(subject): ExamRecord[]`, `best(subject, scope): number | null` (điểm thang 10).
- Tests: đề cả môn Vĩ mô 40 câu, 5 câu mỗi chương, không trùng; TTNH 7,7,7,7,6,6; kiểm tra chương chỉ chương đó, ≤ 10; không câu Đúng/Sai; câu ít gặp (`qbox` không có) ra trước câu đã gặp nhiều; `end - start` = 60 phút; chấm `null` là sai; `score10` = đúng/tổng×10 làm tròn 0,25; lần nộp đầu ngày có thưởng, lần hai không; ≥ 8 điểm có thêm 10 × `BASE_REWARD`; `qbox` cập nhật; lịch sử ghi mục mới và cắt 30.

### Task 5: Giao diện

**Files:** Modify `src/ui/panels/LearningPanel.ts`, `src/ui/panels/learning/ReviewTab.ts` (đọc môn hiện tại), CSS `src/styles/main.css`; Create `src/ui/panels/learning/ExamTab.ts`.

- Công tắc môn trên đầu bảng; đổi môn thì dựng lại thẻ. Vĩ mô ẩn thẻ Bài học.
- `examTab(nav)`: màn chọn (cả môn, chip chương, điểm cao nhất, 5 lần gần nhất, có thưởng hôm nay không) → màn làm bài (đồng hồ theo `exam.end`, đỏ dưới 5 phút; câu, phím 1–4; Câu trước/sau, Đánh dấu; lưới số câu; Nộp bài, hỏi lại nếu còn câu trống) → màn kết quả (điểm, thưởng, theo chương, câu sai kèm lời giải; Làm đề mới; Ôn câu sai → Ôn tập chương yếu nhất).
- Đóng bảng khi đang thi hỏi "Bỏ bài thi?" (dùng `confirm` sẵn có của Modal nếu có, không thì nút xác nhận trong bảng).
- Kiểm tra trên `?dev` ở 1280×800 và 375×812.

### Task 6: Tài liệu và kiểm tra cuối

- README phần "Câu hỏi học tập": môn Vĩ mô, `import_macro.mjs`, Thi thử, trường bản lưu mới.
- `npm run typecheck`, `npm test` sạch.
