"""
Tạo biểu tượng nhỏ cho 8 loại lính từ ảnh gốc `assets-src/army/0.png .. 7.png`.
Cắt sát phần có hình (bỏ nền trong suốt), đặt giữa ô vuông 96×96, xuất `public/assets/army/icon_<i>.webp`.
Giao diện dùng các biểu tượng này thay cho ảnh gốc (mỗi ảnh gốc gần 300 KB).

Chạy: python tools/army_icons.py
"""
from __future__ import annotations

import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets-src", "army")
OUT_DIR = os.path.join(ROOT, "public", "assets", "army")
SIZE = 96
PAD = 4


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    for i in range(8):
        im = Image.open(os.path.join(SRC_DIR, f"{i}.png")).convert("RGBA")
        alpha = im.getchannel("A").point(lambda a: 255 if a > 24 else 0)
        box = alpha.getbbox() or (0, 0, im.width, im.height)
        crop = im.crop(box)
        inner = SIZE - PAD * 2
        scale = min(inner / crop.width, inner / crop.height)
        w, h = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
        crop = crop.resize((w, h), Image.LANCZOS)
        out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        out.paste(crop, ((SIZE - w) // 2, SIZE - PAD - h), crop)
        path = os.path.join(OUT_DIR, f"icon_{i}.webp")
        out.save(path, "WEBP", quality=88, method=6)
        print(path, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
