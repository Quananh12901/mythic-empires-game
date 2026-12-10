"""Tách chữ giáo trình PDF theo trang để soạn bài học (chỉ dùng khi soạn, không đưa vào game).

Cách dùng:
    python tools/extract_textbook.py <file PDF> <thư mục ra> [--from N] [--to M]

- N, M là số trang in trong sách (trang 1 là trang đầu CHƯƠNG 1), không phải chỉ số trang PDF.
- Mỗi trang ghi ra `p<số trang in>.txt`.
- Chữ trong giáo trình nhiều chỗ thiếu ký tự cách (`get_text()` ra "Chươngnàynhằm"), nên script
  ghép lại theo từng từ (`get_text("words")`), mỗi dòng PDF thành một dòng chữ.
- PDF giáo trình có bản quyền: không chép file PDF hay chữ tách ra vào repo.
"""

import argparse
import re
import sys
from itertools import groupby
from pathlib import Path

import pymupdf


def find_offset(doc: pymupdf.Document) -> int:
    """Chỉ số trang PDF của trang in số 1: trang đầu tiên sau mục lục mở đầu bằng "1" và có "CHƯƠNG"."""
    for i in range(min(60, len(doc))):
        words = [w[4] for w in doc[i].get_text("words")]
        if len(words) > 2 and words[0] == "1" and any(w.upper().startswith("CHƯƠNG") for w in words[:6]):
            return i - 1
    raise SystemExit("Không tìm thấy trang đầu CHƯƠNG 1")


def page_text(page: pymupdf.Page) -> str:
    words = page.get_text("words")
    lines = [" ".join(w[4] for w in g) for _, g in groupby(words, key=lambda w: (w[5], w[6]))]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip() + "\n"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("out")
    ap.add_argument("--from", dest="start", type=int, default=1)
    ap.add_argument("--to", dest="end", type=int, default=None)
    a = ap.parse_args()

    doc = pymupdf.open(a.pdf)
    offset = find_offset(doc)
    end = a.end if a.end is not None else len(doc) - offset - 1
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for n in range(a.start, end + 1):
        i = n + offset
        if i >= len(doc):
            break
        (out / f"p{n}.txt").write_text(page_text(doc[i]), encoding="utf-8")
    print(f"Độ lệch trang: {offset}. Đã ghi trang {a.start}–{end} vào {out}", file=sys.stderr)


if __name__ == "__main__":
    main()
