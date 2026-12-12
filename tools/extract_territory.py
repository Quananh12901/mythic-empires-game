"""
Chuẩn bị tranh bản đồ Viễn chinh lãnh thổ (tranh Gemini) thành WebP trong public/assets/territory/.

Tranh gốc trong assets-src/territory/:
  world_map.png      nền thế giới 2048 × 2048, nhìn từ trên xuống, thành người chơi ở giữa.
                     Sáu vùng quanh thành theo đúng thứ tự vòng của src/config/territory.ts:
                     trên (rừng), trên phải, dưới phải, dưới (núi lửa), dưới trái, trên trái.
  tile_icons.png     lưới 3 × 2 trên nền hồng tím (#FF00FF):
                     rừng, mỏ, làng / đền, thủ phủ, thành người chơi
  faction_flags.png  lưới 3 × 2 trên nền hồng tím: cờ hoaquason, longtoc, tamquoc / nguyettoc, hoangco, wild

Script này
- xoá dấu ngôi sao Gemini ở góc dưới phải nền thế giới bằng mảng mây lấy ngay bên trái;
- tách nền hồng tím thành trong suốt, khử viền hồng ở mép;
- chỉ giữ các mảng lớn trong mỗi ô (bỏ dấu ngôi sao nếu nó nằm trong ô cuối);
- cắt sát hình, thêm lề và thu nhỏ.

Chạy: python tools/extract_territory.py   (hoặc npm run territory)
"""

from __future__ import annotations

import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets-src", "territory")
OUT = os.path.join(ROOT, "public", "assets", "territory")

ICONS = ["forest", "mine", "village", "temple", "capital", "castle"]
FLAGS = ["hoaquason", "longtoc", "tamquoc", "nguyettoc", "hoangco", "wild"]
MAP_SIZE = 1600
ICON_MAX = 192
FLAG_H = 160
PAD = 6


def fix_map_star(rgb: np.ndarray) -> None:
    """Dấu ngôi sao Gemini nằm trong ô cách mép phải và mép dưới 91 đến 150 px. Thay ô đó bằng mảng ngay bên trái."""
    h, w = rgb.shape[:2]
    near, far = 86, 156
    size = far - near
    y0, x0 = h - far, w - far
    patch = rgb[y0 : y0 + size, x0 - size - 10 : x0 - 10].astype(np.float32)
    dst = rgb[y0 : y0 + size, x0 : x0 + size].astype(np.float32)
    # Viền mềm để chỗ ghép không lộ.
    yy, xx = np.mgrid[0:size, 0:size]
    edge = np.minimum.reduce([yy, xx, size - 1 - yy, size - 1 - xx]).astype(np.float32)
    a = np.clip(edge / 12.0, 0, 1)[..., None]
    rgb[y0 : y0 + size, x0 : x0 + size] = (patch * a + dst * (1 - a)).astype(np.uint8)


def key_magenta(rgb: np.ndarray) -> np.ndarray:
    """Nền hồng tím -> trong suốt. Độ hồng = min(R, B) - G; điểm ở mép được khử màu hồng."""
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    mag = (np.minimum(r, b) - g) / 255.0
    alpha = np.clip((0.62 - mag) / 0.32, 0, 1)
    # Khử viền: kéo R và B về phía G theo phần hồng còn lại.
    spill = np.clip(mag, 0, 1) * (1 - alpha * 0.0)
    keep = np.minimum(r, b) - g
    sub = np.where(alpha < 1, keep * (1 - alpha), 0) * (spill > 0)
    out = np.dstack([np.clip(r - sub, 0, 255), g, np.clip(b - sub, 0, 255), alpha * 255]).astype(np.uint8)
    return out


def components(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """Đánh nhãn mảng liền (4 hướng), không cần SciPy."""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    ys, xs = np.nonzero(mask)
    for sy, sx in zip(ys, xs):
        if lab[sy, sx]:
            continue
        n += 1
        stack = [(sy, sx)]
        lab[sy, sx] = n
        while stack:
            y, x = stack.pop()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    stack.append((ny, nx))
    return lab, n


def clean_cell(rgba: np.ndarray) -> np.ndarray:
    """Chỉ giữ các mảng lớn (từ 3% mảng lớn nhất trở lên), cắt sát và thêm lề."""
    small = rgba[::4, ::4, 3] > 128
    lab, n = components(small)
    if n == 0:
        return rgba
    sizes = np.bincount(lab.ravel())[1:]
    keep_ids = [i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * 0.03]
    keep_small = np.isin(lab, keep_ids)
    keep = np.kron(keep_small, np.ones((4, 4), dtype=bool))[: rgba.shape[0], : rgba.shape[1]]
    # Nới vùng giữ một chút để không cắt mất viền mờ.
    grow = keep.copy()
    for _ in range(6):
        g = grow.copy()
        g[1:] |= grow[:-1]
        g[:-1] |= grow[1:]
        g[:, 1:] |= grow[:, :-1]
        g[:, :-1] |= grow[:, 1:]
        grow = g
    out = rgba.copy()
    out[~grow, 3] = 0
    ys, xs = np.nonzero(out[..., 3] > 8)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return out[y0:y1, x0:x1]


def split(img: np.ndarray, cols: int, rows: int) -> list[np.ndarray]:
    h, w = img.shape[:2]
    return [img[r * h // rows : (r + 1) * h // rows, c * w // cols : (c + 1) * w // cols] for r in range(rows) for c in range(cols)]


def save_rgba(arr: np.ndarray, path: str, max_w: int | None = None, max_h: int | None = None) -> None:
    im = Image.fromarray(arr, "RGBA")
    k = 1.0
    if max_w:
        k = min(k, max_w / max(im.width, im.height))
    if max_h:
        k = min(k, max_h / im.height)
    if k < 1:
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", (im.width + 2 * PAD, im.height + 2 * PAD), (0, 0, 0, 0))
    canvas.paste(im, (PAD, PAD))
    canvas.save(path, "WEBP", quality=90, method=6)
    print(f"  {os.path.relpath(path, ROOT)} {canvas.width}×{canvas.height}")


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    src = os.path.join(SRC, "world_map.png")
    if os.path.exists(src):
        rgb = np.asarray(Image.open(src).convert("RGB")).copy()
        fix_map_star(rgb)
        im = Image.fromarray(rgb).resize((MAP_SIZE, MAP_SIZE), Image.LANCZOS)
        out = os.path.join(OUT, "world_map.webp")
        im.save(out, "WEBP", quality=84, method=6)
        print(f"  {os.path.relpath(out, ROOT)} {MAP_SIZE}×{MAP_SIZE}")
    for name, ids, opts in (("tile_icons.png", ICONS, {"max_w": ICON_MAX}), ("faction_flags.png", FLAGS, {"max_h": FLAG_H})):
        path = os.path.join(SRC, name)
        if not os.path.exists(path):
            print(f"{name}: chưa có tranh, bỏ qua")
            continue
        rgba = key_magenta(np.asarray(Image.open(path).convert("RGB")))
        prefix = "icon" if name.startswith("tile") else "flag"
        for cell, cid in zip(split(rgba, 3, 2), ids):
            save_rgba(clean_cell(cell), os.path.join(OUT, f"{prefix}_{cid}.webp"), **opts)
    return 0


if __name__ == "__main__":
    sys.exit(main())
