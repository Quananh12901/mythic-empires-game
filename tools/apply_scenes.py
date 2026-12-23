"""Xuất tranh nền ở assets-src/scenes sang webp cho game.

- *-court.png  (1536x1024, mép sàn ở 47%)  -> public/assets/backgrounds, kèm bản -small cho bảng chọn sân
- *-field.png  (1774x887, đường ở 64%-93%) -> public/assets/backgrounds
- village-*.png (1672x941, đúng hệ toạ độ bản đồ) -> public/assets/landing. Bỏ qua khi đã có bản nét hơn ở
  assets-src/village/map_<nền văn minh>.png, vì bản đó do `python tools/cut_sheets.py maps` xuất
- blessings.png (lưới 5x2, nền hồng) -> public/assets/blessings/<mã>.webp, 128x128

Kèm tên thì chỉ xuất ảnh đó: python tools/apply_scenes.py shadow-court
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "assets-src/scenes", ROOT / "public/assets"
SIZE = {"court": (1536, 1024), "field": (1774, 887), "village": (1672, 941)}
BLESSINGS = "steel wall arrows gold might blood horn execute frost spirit".split()


def scenes(only=()):
    for p in sorted(SRC.glob("*.png")):
        if only and p.stem not in only:
            continue
        kind = "village" if p.stem.startswith("village-") else p.stem.rsplit("-", 1)[-1]
        if kind not in SIZE:
            continue
        if kind == "village" and (ROOT / "assets-src/village" / f"map_{p.stem[8:]}.png").exists():
            continue
        im = Image.open(p).convert("RGB")
        if im.size != SIZE[kind]:
            im = im.resize(SIZE[kind], Image.LANCZOS)
        folder = OUT / ("landing" if kind == "village" else "backgrounds")
        im.save(folder / f"{p.stem}.webp", quality=86, method=6)
        if kind == "court":
            im.resize((440, 293), Image.LANCZOS).save(folder / f"{p.stem}-small.webp", quality=80, method=6)
        print(p.stem, (folder / f"{p.stem}.webp").stat().st_size // 1024, "KB")


def blessings():
    p = SRC / "blessings.png"
    if not p.exists():
        return
    im = Image.open(p).convert("RGB")
    a = np.asarray(im).astype(int)
    solid = ~((a[..., 0] > 150) & (a[..., 2] > 150) & (a[..., 1] < 110) & (abs(a[..., 0] - a[..., 2]) < 90))
    folder = OUT / "blessings"
    folder.mkdir(exist_ok=True)
    w, h = im.width / 5, im.height / 2
    for k, name in enumerate(BLESSINGS):
        x0, y0 = round(k % 5 * w), round(k // 5 * h)
        cell = solid[y0 : y0 + round(h), x0 : x0 + round(w)]
        # Bỏ đốm lẻ: chỉ lấy hàng và cột có nhiều điểm đặc.
        xs, ys = np.where(cell.sum(0) > 12)[0], np.where(cell.sum(1) > 12)[0]
        cx, cy = x0 + (xs[0] + xs[-1]) / 2, y0 + (ys[0] + ys[-1]) / 2
        r = min(xs[-1] - xs[0], ys[-1] - ys[0]) / 2 - 1.5
        big = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((512, 512), Image.LANCZOS)
        mask = Image.new("L", (512, 512))
        ImageDraw.Draw(mask).ellipse((2, 2, 509, 509), fill=255)
        big.putalpha(mask)
        big.resize((128, 128), Image.LANCZOS).save(folder / f"{name}.webp", quality=88, method=6)
    print("blessings", len(BLESSINGS))


if __name__ == "__main__":
    names = sys.argv[1:]
    scenes(names)
    if not names or "blessings" in names:
        blessings()
