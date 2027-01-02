"""
Cắt 5 biểu tượng chiêu dạng rồng của Kael (Long Hóa) từ tấm Gemini 3×2.

Đầu vào: assets-src/Kael/kael_dragon_icons_3x2.png
  hàng trên: Bá Long Trảo Quyền, Cuồng Long Loạn Vũ, Long Bộ Tá Lực
  hàng dưới: Dã Long Huyết, Long Thần Truy Kích (vẽ cho tên cũ Long Thần Nhất Quyền), ô trống (dấu sao Gemini)
Đầu ra: public/assets/heroes/kael/skill_<mã>.webp, 256×256 như các biểu tượng Kael khác.

Chạy trong thư mục Mythic-Empires/:  python tools/extract_kael_dragon_icons.py   (hoặc npm run kael-dragon)
"""
from __future__ import annotations

import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src" / "Kael" / "kael_dragon_icons_3x2.png"
OUT = ROOT / "public" / "assets" / "heroes" / "kael"
NAMES = ["balongtrao", "cuonglong", "taluc", "dalong", "longthan"]


def cell_icon(sheet: np.ndarray, r: int, c: int) -> np.ndarray:
    """Ô (r, c): tìm vùng tranh (bỏ khe đen giữa các ô), lấy hình vuông giữa vùng, bỏ 2% mép."""
    h, w = sheet.shape[:2]
    y0, y1 = round(r * h / 2), round((r + 1) * h / 2)
    x0, x1 = round(c * w / 3), round((c + 1) * w / 3)
    cell = sheet[y0:y1, x0:x1]
    lit = cell.max(axis=2) > 24
    rows = np.where(lit.sum(axis=1) > cell.shape[1] * 0.3)[0]
    cols = np.where(lit.sum(axis=0) > cell.shape[0] * 0.3)[0]
    if len(rows) == 0 or len(cols) == 0:
        raise SystemExit(f"Ô ({r}, {c}) trống")
    ya, yb, xa, xb = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    side = min(yb - ya, xb - xa)
    cy, cx = (ya + yb) // 2, (xa + xb) // 2
    sq = cell[cy - side // 2 : cy - side // 2 + side, cx - side // 2 : cx - side // 2 + side]
    m = int(side * 0.02)
    return sq[m : side - m, m : side - m]


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"Thiếu {SRC}")
    sheet = np.asarray(Image.open(SRC).convert("RGB"))
    for i, name in enumerate(NAMES):
        r, c = divmod(i, 3)
        icon = cell_icon(sheet, r, c)
        Image.fromarray(icon, "RGB").resize((256, 256), Image.LANCZOS).save(OUT / f"skill_{name}.webp", "WEBP", quality=88)
        print(f"  kael/skill_{name}.webp  ({icon.shape[1]}×{icon.shape[0]})", flush=True)


if __name__ == "__main__":
    main()
