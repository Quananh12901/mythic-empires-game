"""Ghép nội dung một môn từ assets-src/learning/<môn>/ch<N>.json thành dữ liệu game.

Mỗi file chương có dạng:
  {"id": 1, "title": "...",
   "lessons": [{"n": 1, "title": "...", "minutes": 9}],
   "bank": [{"lesson": 1, "q": "...", "options": [...4], "answer": 0, "explain": "...", "level": 2}],
   "test": [{"q": "...", "options": [...4], "answer": 0, "explain": "...", "level": 2}]}

Ghi ra src/config/learning/<môn>.json, <môn>Curriculum.json, <môn>ChapterTests.json.
Mã câu: <tiền tố><chương>q<số> (ngân hàng), <tiền tố>t<chương>q<số> (kiểm tra cuối chương).
Số câu đánh theo thứ tự trong file nguồn và bản lưu nhớ mức thuộc theo mã câu,
nên câu mới phải thêm vào cuối danh sách.
Chạy: python tools/build_subject.py lhp   (hoặc triet)
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "config" / "learning"
# môn: (tiền tố mã, tên đầy đủ)
SUBJECTS = {
    "lhp": ("hp", "Luật Hiến pháp Việt Nam"),
    "triet": ("th", "Triết học Mác - Lênin"),
}


def question(raw: dict, qid: str, src: str) -> dict:
    q = {"id": qid, "q": raw["q"], "options": raw["options"], "answer": raw["answer"],
         "explain": raw["explain"], "level": raw.get("level", 2), "src": src}
    if raw.get("fixedOrder"):
        q["fixedOrder"] = True
    return q


def check(q: dict) -> None:
    opts = q["options"]
    if len(opts) != 4 or len(set(opts)) != 4:
        sys.exit(f"{q['id']}: cần đúng 4 đáp án khác nhau")
    if not 0 <= q["answer"] < 4:
        sys.exit(f"{q['id']}: đáp án ngoài 0..3")
    if len(q["explain"]) <= 20 or len(q["q"]) <= 10:
        sys.exit(f"{q['id']}: đề hoặc lời giải quá ngắn")


def main() -> None:
    if len(sys.argv) != 2 or sys.argv[1] not in SUBJECTS:
        sys.exit("Cách dùng: python tools/build_subject.py " + " | ".join(SUBJECTS))
    subject = sys.argv[1]
    prefix, source = SUBJECTS[subject]
    src = ROOT / "assets-src" / "learning" / subject
    bank_chapters, cur_chapters, test_chapters = [], [], []
    for path in sorted(src.glob("ch*.json"), key=lambda p: int(p.stem[2:])):
        ch = json.loads(path.read_text(encoding="utf-8"))
        cid = ch["id"]
        lesson_ids: dict[int, list[str]] = {l["n"]: [] for l in ch["lessons"]}
        questions = []
        for i, raw in enumerate(ch["bank"], 1):
            n = raw["lesson"]
            if n not in lesson_ids:
                sys.exit(f"{path.name}: câu {i} trỏ tới bài {n} không có")
            q = question(raw, f"{prefix}{cid}q{i}", f"Bài {cid}.{n}")
            check(q)
            questions.append(q)
            lesson_ids[n].append(q["id"])
        bank_chapters.append({"id": cid, "title": ch["title"], "questions": questions})
        cur_chapters.append({
            "id": cid,
            "key": f"{prefix}{cid}",
            "title": ch["title"],
            "lessons": [{
                "id": f"{prefix}{cid}.{l['n']}",
                "title": l["title"],
                "file": f"{subject}/ch{cid}/{prefix}{cid}.{l['n']}.md",
                "minutes": l["minutes"],
                "srcs": [],
                "ids": lesson_ids[l["n"]],
                "extraChecks": [],
            } for l in ch["lessons"]],
        })
        tests = [question(raw, f"{prefix}t{cid}q{i}", "Kiểm tra chương") for i, raw in enumerate(ch["test"], 1)]
        for q in tests:
            check(q)
        if len(tests) != 15:
            sys.exit(f"{path.name}: kiểm tra cuối chương cần 15 câu, đang có {len(tests)}")
        test_chapters.append({"chapter": cid, "questions": tests})
        for n, ids in lesson_ids.items():
            if len(ids) < 3:
                sys.exit(f"{path.name}: bài {cid}.{n} cần ít nhất 3 câu, đang có {len(ids)}")

    def write(name: str, data: dict) -> None:
        (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    write(f"{subject}.json", {"source": source, "chapters": bank_chapters})
    write(f"{subject}Curriculum.json", {"chapters": cur_chapters})
    write(f"{subject}ChapterTests.json", {"chapters": test_chapters})
    total = sum(len(c["questions"]) for c in bank_chapters)
    print(f"{len(bank_chapters)} chương, {total} câu ngân hàng, {15 * len(test_chapters)} câu cuối chương")


if __name__ == "__main__":
    main()
