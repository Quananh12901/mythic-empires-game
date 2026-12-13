# Bài học môn Kinh tế vĩ mô — Kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Môn Vĩ mô có thẻ Bài học như môn Tiền tệ, khoảng 40–45 bài viết lại từ giáo trình Mankiw.

**Architecture:** Mỗi môn một `Curriculum` và một `LessonService`; `ctx.lessons` trả dịch vụ của môn đang chọn. Mã bài, khoá kiểm tra chương và mã thưởng của Vĩ mô có tiền tố `vm`.

**Tech Stack:** TypeScript, Vite (`import.meta.glob`), Vitest, Python + PyMuPDF (render trang scan để đọc).

**Spec:** `docs/superpowers/specs/2026-12-13-bai-hoc-vi-mo-design.md`

## Global Constraints

- Mã Tiền tệ (`1.1`, `tests['1']`, `lesson:1.1`, `chapter:1`) giữ nguyên.
- Vĩ mô: bài `vm<N>.<k>`, file `vimo/ch<N>/vm<N>.<k>.md`, khoá kiểm tra chương `vm<N>`, thưởng `lesson:vm<N>.<k>` / `chapter:vm<N>`, câu bổ sung `vmx<N>q<k>`, câu cuối chương `vmt<N>q<k>`.
- Bài 800–2.000 chữ (nhắm 900–1.600), một hộp `[!nho]` 3–5 ý, dòng cuối hộp bắt đầu `Nguồn:`, không thẻ HTML.
- Chữ giao diện, chú thích tiếng Việt có dấu; commit tiếng Việt không dấu.
- Không đưa PDF hay ảnh trang vào repo; ảnh render để trong scratchpad.

## Review Focus

- Bản lưu cũ có `qbox` câu `vm…`: mở game không bị xoá (đang lỗi trên bản thật).
- Bản lưu cũ có `lessons['1.1']`, `tests['1']`: vẫn còn, không nhận lại thưởng.
- Đổi môn khi đang đọc bài hoặc đang làm kiểm tra bài: về danh sách bài của môn mới, không lỗi.
- Câu `fixedOrder` trong kiểm tra bài giữ thứ tự đáp án.
- Dev "Mở khoá mọi bài" mở cả hai môn.

---

### Task 1: Lộ trình theo môn

**Files:**
- Modify: `src/systems/learning/Curriculum.ts` (thêm `ChapterDef.key?`, `testKey(chapterId)`, `knows(id)`; `prune` nhận nhiều lộ trình)
- Modify: `src/systems/learning/LessonService.ts` (khoá `tests` và mã thưởng qua `curriculum.testKey`; `toItem` tôn trọng `fixedOrder`)
- Modify: `src/config/learning/subjects.ts` (`curriculum` mỗi môn, `hasLessons` suy ra)
- Modify: `src/core/GameContext.ts` (hai lộ trình, hai `LessonService`, getter `lessons`; provider Vĩ mô nhận `lessonOf`/`learned`)
- Modify: `src/ui/dev/DevPanel.ts`, `src/ui/panels/LearningPanel.ts`
- Create: `src/config/learning/vimoCurriculum.json`, `vimoExtra.json`, `vimoChapterTests.json` (khung 8 chương, chưa bài)
- Test: `tests/curriculum.test.ts`, `tests/subjects.test.ts`

**Interfaces:**
- Produces: `Curriculum.testKey(chapterId: number): string`; `pruneLearning(stats, curricula: Curriculum[])` thay `curriculum.prune`; `SubjectDef.curriculum?: Curriculum`.

- [ ] Kiểm thử: prune với hai lộ trình giữ `qbox['vm1q1']`, `lessons['vm1.1']`, `tests['vm1']`, và giữ `lessons['1.1']`, `tests['1']`.
- [ ] Kiểm thử: `testKey` Tiền tệ trả `'1'`, Vĩ mô trả `'vm1'`; thưởng chương Vĩ mô có mã `chapter:vm1`.
- [ ] Kiểm thử: kiểm tra bài với câu `fixedOrder` không xáo.
- [ ] Kiểm thử: đổi môn thì `ctx.lessons.curriculum` đổi theo.
- [ ] Làm cho qua, `npx tsc --noEmit`, commit.

### Task 2: Kiểm thử nội dung cho cả hai môn

**Files:** Modify `tests/lessonContent.test.ts` để lặp qua hai bộ (curriculum, ngân hàng, extra, tests). Vĩ mô yêu cầu mỗi bài ≥ 3 câu kiểm tra và mỗi chương 15 câu cuối chương (chỉ áp dụng cho chương đã có bài).

- [ ] Chạy, qua với khung rỗng, commit.

### Task 3–10: Nội dung chương 1 đến 8

Mỗi chương một task, theo bảng ghép chương trong spec. Mỗi task:

- [ ] Render trang PDF ra ảnh (110 dpi) trong scratchpad, đọc hết chương giáo trình.
- [ ] Chia bài theo mục lớn, thêm vào `vimoCurriculum.json` (`id`, `title`, `file`, `minutes`, `srcs: []`, `ids`, `extraChecks`).
- [ ] Viết từng file bài.
- [ ] Gán câu ngân hàng Vĩ mô khớp bài vào `ids`; bài dưới 3 câu thì viết câu `vmx` có lời giải.
- [ ] Viết 15 câu `vmt` cuối chương.
- [ ] `npx vitest run tests/lessonContent.test.ts`, commit `Bai hoc vi mo: chuong N`.

### Task 11: Hoàn tất

- [ ] README mục "Câu hỏi học tập": bài Vĩ mô, mã, file.
- [ ] `npm run typecheck`, `npm test`.
- [ ] Xem `?dev` ở máy tính và 375×812: đổi môn, đọc bài, làm kiểm tra bài, kiểm tra chương.
- [ ] Commit, đăng Cloudflare (người dùng đã chọn giao một lần), báo người dùng.
