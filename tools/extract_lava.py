"""
Chuẩn bị tranh Chương 2 · Hang Nham Thạch (tranh Gemini) thành WebP trong public/assets/enemies/lava/<mã quái>/.

Tranh gốc đặt trong assets-src/enemies/lava/ với tên:
  <mã>_base.png, <mã>_extra.png           tấm nhân vật 4 × 3 nền đen
  <mã>_skill_<kỹ năng>.png                tấm động tác kỹ năng của boss, 4 × 3
  <mã>_vfx_<kỹ năng>.png                  tấm hiệu ứng 4 × 4 nền đen

Khác gói rừng, Gemini không chia ô đều: hàng có động tác lớn được cho cao hơn. Script này
- dò đường chia ô ở khe tối rộng nhất gần vị trí chia đều (cột và hàng);
- xoá dấu ngôi sao của Gemini ở góc dưới phải (chỉ điểm xám sáng trong ô nhỏ ở góc);
- đặt mọi tấm nhân vật của cùng một con vào chung cỡ ô và chung đường chân, vì trò chơi vẽ các tấm cùng cỡ
  ô bằng chung điểm chân và tỉ lệ của tấm base (src/battle/SheetRig.ts). Tấm extra và tấm kỹ năng được
  co giãn theo chiều cao nhân vật ở hàng đầu của tấm base nếu Gemini vẽ to nhỏ khác;
- tách nền đen bằng key_black của extract_forest.py; tấm hiệu ứng giữ nền đen (vẽ bằng chế độ Screen).

Chạy: python tools/extract_lava.py   (đặt LAVA_PREVIEW=<thư mục> để xuất ảnh kiểm tra trên nền xám)
"""

from __future__ import annotations

import glob
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract_forest import key_black  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets-src", "enemies", "lava")
OUT = os.path.join(ROOT, "public", "assets", "enemies", "lava")

# Ngưỡng coi là có nội dung (kênh sáng nhất).
INK = 40
# Lề quanh nhân vật trong ô mới (px gốc).
PAD = 22
UNITS = ["salamander", "lavaGolem", "infernoLord"]
# Kỹ năng của boss: mỗi kỹ năng cần một tấm động tác skill_<id> (4 × 3).
BOSS_SKILLS = {"infernoLord": ["magma_slam", "flame_chains", "meteor_rain"]}
# Thiếu tấm động tác thì ghép tạm từ tấm base: 12 khung lấy từ hàng đánh (khung 8 đến 11),
# khung chạm (thứ 7) rơi vào khung đánh mạnh nhất.
FALLBACK_FRAMES = [0, 8, 8, 9, 9, 10, 10, 10, 11, 11, 0, 0]
# Ảnh ra không rộng quá (ô sẽ bị thu nhỏ đều).
MAX_W = 2400


def load(path: str) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB")).copy()


def remove_star(rgb: np.ndarray) -> None:
    """
    Dấu ngôi sao Gemini: hình xám trung tính cạnh 48 px, cách mép phải và mép dưới 97 đến 144 px
    (đo trên ảnh 2720 × 1530 và 2048 × 2048 tải từ Gemini). Xoá điểm xám trong ô đó; điểm có màu giữ nguyên.
    """
    h, w = rgb.shape[:2]
    near, far = 91, 150
    box = rgb[h - far : h - near, w - far : w - near]
    b = box.astype(np.int32)
    grey = (b.max(axis=2) - b.min(axis=2)) <= 24
    box[grey] = 0


def splits(profile: np.ndarray, n: int) -> list[int]:
    """Đường chia giữa n phần: giữa khe trống rộng nhất trong ±18% quanh vị trí chia đều."""
    L = len(profile)
    cuts = [0]
    for k in range(1, n):
        c = k * L / n
        lo, hi = int(c - 0.18 * L / n), int(c + 0.18 * L / n)
        seg = profile[lo:hi]
        low = seg <= max(0, seg.min())
        best, run, start, bstart = 0, 0, 0, int(seg.argmin())
        for i, v in enumerate(low):
            if v:
                if run == 0:
                    start = i
                run += 1
                if run > best:
                    best, bstart = run, start
            else:
                run = 0
        cuts.append(lo + bstart + best // 2)
    cuts.append(L)
    return cuts


def split_cells(rgb: np.ndarray, cols: int, rows: int) -> list[np.ndarray]:
    ink = rgb.max(axis=2) > INK
    ys = splits(ink.sum(axis=1), rows)
    out = []
    for r in range(rows):
        band = ink[ys[r] : ys[r + 1]]
        xs = splits(band.sum(axis=0), cols)
        for c in range(cols):
            out.append(rgb[ys[r] : ys[r + 1], xs[c] : xs[c + 1]])
    return out


def bbox(cell: np.ndarray) -> tuple[int, int, int, int] | None:
    ink = cell.max(axis=2) > INK
    if not ink.any():
        return None
    ys, xs = np.where(ink)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def scale_cell(cell: np.ndarray, k: float) -> np.ndarray:
    if abs(k - 1) < 1e-3:
        return cell
    h, w = cell.shape[:2]
    im = Image.fromarray(cell).resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    return np.asarray(im)


def row_heights(cells: list[np.ndarray], cols: int) -> float:
    hs = [b[3] - b[1] for b in (bbox(c) for c in cells[:cols]) if b]
    return float(np.median(hs)) if hs else 0.0


def pack_unit(sheets: dict[str, tuple[np.ndarray, int, int]]) -> dict[str, np.ndarray]:
    """Đặt các tấm nhân vật của một con vào chung cỡ ô và chung đường chân."""
    cut = {name: split_cells(rgb, c, r) for name, (rgb, c, r) in sheets.items()}
    ref = row_heights(cut["base"], 4)
    for name, cells in cut.items():
        if name == "base" or not ref:
            continue
        hgt = row_heights(cells, 4)
        if hgt and abs(hgt / ref - 1) > 0.06:
            k = float(np.clip(ref / hgt, 0.75, 1.33))
            cut[name] = [scale_cell(c, k) for c in cells]
            print(f"  {name}: co giãn ×{k:.2f} cho khớp chiều cao tấm base")
    # Mỗi khung giữ vị trí ngang Gemini đã vẽ so với tâm ô gốc (cú vồ tiến lên vẫn tiến lên).
    # Theo chiều dọc, đường chân của mỗi hàng là đáy thấp nhất trong hàng.
    items: dict[str, list[tuple[np.ndarray, int, int]]] = {}
    above = 0
    half = 0
    for name, cells in cut.items():
        cols = sheets[name][1]
        rows = len(cells) // cols
        lst = []
        for r in range(rows):
            row = cells[r * cols : (r + 1) * cols]
            boxes = [bbox(c) for c in row]
            ground = max((b[3] for b in boxes if b), default=0)
            for c, b in zip(row, boxes):
                if not b:
                    lst.append((np.zeros((1, 1, 3), np.uint8), 0, 0))
                    continue
                crop = c[b[1] : b[3], b[0] : b[2]]
                cx = c.shape[1] / 2
                lst.append((crop, ground - b[1], int(round(b[0] - cx))))
                above = max(above, ground - b[1])
                half = max(half, int(cx - b[0]) + 1, int(b[2] - cx) + 1)
        items[name] = lst
    fw = 2 * (half + PAD)
    fh = above + 2 * PAD
    gy = PAD + above
    out = {}
    for name, lst in items.items():
        cols = sheets[name][1]
        rows = len(lst) // cols
        img = np.zeros((fh * rows, fw * cols, 3), np.uint8)
        for i, (crop, up, dx) in enumerate(lst):
            r, c = divmod(i, cols)
            ch, cw = crop.shape[:2]
            y = r * fh + gy - up
            x = c * fw + fw // 2 + dx
            img[y : y + ch, x : x + cw] = crop
        out[name] = img
    return out


def pack_vfx(rgb: np.ndarray, cols: int, rows: int) -> np.ndarray:
    """Hiệu ứng: mỗi khung đặt giữa ô vuông chung cỡ."""
    cells = split_cells(rgb, cols, rows)
    side = max(max(c.shape[0], c.shape[1]) for c in cells)
    img = np.zeros((side * rows, side * cols, 3), np.uint8)
    for i, c in enumerate(cells):
        r, k = divmod(i, cols)
        h, w = c.shape[:2]
        y = r * side + (side - h) // 2
        x = k * side + (side - w) // 2
        img[y : y + h, x : x + w] = c
    return img


def fit(img: np.ndarray, cols: int, rows: int) -> np.ndarray:
    """Thu nhỏ đều nếu quá rộng, giữ ô chia hết."""
    h, w = img.shape[:2]
    if w <= MAX_W:
        return img
    k = MAX_W / w
    fw, fh = int(w / cols * k), int(h / rows * k)
    return np.asarray(Image.fromarray(img).resize((fw * cols, fh * rows), Image.LANCZOS))


def save(img: np.ndarray, unit: str, name: str, preview: str | None) -> str:
    os.makedirs(os.path.join(OUT, unit), exist_ok=True)
    path = os.path.join(OUT, unit, f"{name}.webp")
    mode = "RGBA" if img.shape[2] == 4 else "RGB"
    im = Image.fromarray(img, mode)
    im.save(path, "WEBP", quality=88, method=6, alpha_quality=90)
    if preview:
        os.makedirs(preview, exist_ok=True)
        bg = Image.new("RGB", im.size, (96, 92, 84))
        if mode == "RGBA":
            bg.paste(im, (0, 0), im)
        else:
            bg = im
        bg.thumbnail((1200, 1200))
        bg.save(os.path.join(preview, f"{unit}_{name}.png"))
    return path


def main() -> None:
    preview = os.environ.get("LAVA_PREVIEW")
    only = sys.argv[1:]
    total = 0
    for unit in UNITS:
        if only and unit not in only:
            continue
        base = os.path.join(SRC, f"{unit}_base.png")
        if not os.path.exists(base):
            print(f"{unit}: chưa có tranh, bỏ qua")
            continue
        sheets: dict[str, tuple[np.ndarray, int, int]] = {}
        vfx: dict[str, np.ndarray] = {}
        for path in sorted(glob.glob(os.path.join(SRC, f"{unit}_*.png"))):
            name = os.path.basename(path)[len(unit) + 1 : -4]
            rgb = load(path)
            remove_star(rgb)
            if name.startswith("vfx_"):
                vfx[name] = rgb
            else:
                sheets[name] = (rgb, 4, 3)
        print(unit)
        packed = pack_unit(sheets)
        for sid in BOSS_SKILLS.get(unit, []):
            key = f"skill_{sid}"
            if key not in packed and "base" in packed:
                packed[key] = regroup(packed["base"], FALLBACK_FRAMES)
                print(f"  {key}: chưa có tranh, ghép tạm từ hàng đánh")
        for name, img in packed.items():
            img = fit(img, 4, 3)
            out = key_black(img, 4, 3)
            p = save(out, unit, name, preview)
            total += os.path.getsize(p)
            print(f"  {name}.webp {out.shape[1]}×{out.shape[0]}")
        for name, rgb in vfx.items():
            img = fit(pack_vfx(rgb, 4, 4), 4, 4)
            p = save(img, unit, name, preview)
            total += os.path.getsize(p)
            print(f"  {name}.webp {img.shape[1]}×{img.shape[0]}")
    if not only or "bg" in only:
        save_background()
    print(f"Tổng {total / 1e6:.1f} MB")


def regroup(img: np.ndarray, frames: list[int], cols: int = 4, rows: int = 3) -> np.ndarray:
    """Xếp lại các khung của một tấm lưới theo danh sách chỉ số (cùng cỡ ô)."""
    ch, cw = img.shape[0] // rows, img.shape[1] // cols
    out = np.zeros_like(img)
    for i, f in enumerate(frames):
        sy, sx = (f // cols) * ch, (f % cols) * cw
        dy, dx = (i // cols) * ch, (i % cols) * cw
        out[dy : dy + ch, dx : dx + cw] = img[sy : sy + ch, sx : sx + cw]
    return out


def save_background() -> None:
    """Nền Chương 2: assets-src/backgrounds/bg_lava.png -> public/assets/backgrounds/bg_lava.webp, cỡ 1376 × 768 như nền đấu trường."""
    src = os.path.join(ROOT, "assets-src", "backgrounds", "bg_lava.png")
    if not os.path.exists(src):
        print("bg_lava: chưa có tranh, bỏ qua")
        return
    rgb = np.asarray(Image.open(src).convert("RGB")).copy()
    remove_star(rgb)
    im = Image.fromarray(rgb).resize((1376, 768), Image.LANCZOS)
    out = os.path.join(ROOT, "public", "assets", "backgrounds", "bg_lava.webp")
    im.save(out, "WEBP", quality=88, method=4)
    print(f"  bg_lava.webp {im.size[0]}×{im.size[1]}")


if __name__ == "__main__":
    sys.exit(main())
