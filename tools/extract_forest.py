"""
Chuẩn bị tranh chương Khu rừng bị nguyền rủa từ assets-src/enemies/forest/ (giữ nguyên bố cục gói gốc
và manifest.json) thành WebP trong public/assets/enemies/forest/<mã quái>/.

- Tấm nhân vật (4 × 3) nền đen: tách nền sẵn ở đây để trình duyệt khỏi làm lúc vào trận.
  Nền là vùng tối nối với mép từng ô (loang qua điểm có kênh sáng nhất <= SOFT), nên vùng tối bên trong
  thân (lông sói, vỏ cây) vẫn đặc. Trong vùng nền, độ trong suốt tăng dần theo độ sáng từ HARD đến SOFT,
  màu được chia ngược cho alpha, nên quầng sáng xanh và lửa mờ dần mà không viền đen.
- Ô cuối của mỗi tấm có dấu ngôi sao của công cụ tạo ảnh. Ở tấm nhân vật, ô cuối là tư thế trở về đứng
  chờ nên được thay bằng khung đứng đầu tiên của tấm base. Ở tấm hiệu ứng (4 × 4), ô cuối gần như trống
  nên được tô đen.
- Tấm hiệu ứng giữ nền đen, vẽ bằng chế độ Screen.
- Chiều cao 896 không chia hết cho 3: ô thứ r bắt đầu ở round(r × h / rows). Ảnh xuất được đệm lên bội
  số của lưới (ô 300 × 299) để trò chơi chia đều.

Chạy: npm run forest   (đặt FOREST_PREVIEW=<thư mục> để xuất ảnh kiểm tra trên nền xám)
"""

from __future__ import annotations

import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets-src", "enemies", "forest")
OUT = os.path.join(ROOT, "public", "assets", "enemies", "forest")

HARD = 10
SOFT = 46
# Lỗ đen rộng ít nhất 2 × PIT_R + 1 điểm mới coi là nền.
PIT_R = 4
# Độ rộng dải mờ sát mép ô (px).
EDGE_FADE = 16

# Mã trong gói gốc → mã trong trò chơi (src/config/forest.ts).
UNITS = {"wild_wolf": "wolf", "alpha_wolf_lord": "alphaWolf", "ancient_treant_boss": "treantBoss"}
SKILLS = {
    "skill1_root_prison": "root_prison",
    "skill2_root_slam": "ancient_root_slam",
    "skill3_spore_bloom": "cursed_spore_bloom",
    "skill4_forest_wrath": "wrath_of_cursed_forest",
}


def cells(w: int, h: int, cols: int, rows: int) -> list[tuple[int, int, int, int]]:
    """Hộp (x0, y0, x1, y1) của từng ô theo hàng, chia đều kể cả khi kích thước không chia hết."""
    xs = [round(c * w / cols) for c in range(cols + 1)]
    ys = [round(r * h / rows) for r in range(rows + 1)]
    return [(xs[c], ys[r], xs[c + 1], ys[r + 1]) for r in range(rows) for c in range(cols)]


def regrid(img: np.ndarray, cols: int, rows: int) -> np.ndarray:
    """Đặt từng ô vào lưới đều (ô = trần của kích thước trung bình) để trò chơi chia bằng phép chia nguyên."""
    h, w = img.shape[:2]
    cw = -(-w // cols)
    ch = -(-h // rows)
    out = np.zeros((ch * rows, cw * cols, img.shape[2]), dtype=img.dtype)
    for i, (x0, y0, x1, y1) in enumerate(cells(w, h, cols, rows)):
        r, c = divmod(i, cols)
        # đáy ô thẳng hàng với đáy ô mới để chân không lệch
        oy = r * ch + (ch - (y1 - y0))
        out[oy : oy + (y1 - y0), c * cw : c * cw + (x1 - x0)] = img[y0:y1, x0:x1]
    return out


def key_black(rgb: np.ndarray, cols: int, rows: int) -> np.ndarray:
    """Trả về ảnh RGBA đã tách nền đen (xem mô tả đầu tệp)."""
    h, w = rgb.shape[:2]
    m = rgb.max(axis=2).astype(np.int32)
    dark = m <= SOFT
    seed = np.zeros((h, w), dtype=bool)
    for x0, y0, x1, y1 in cells(w, h, cols, rows):
        seed[y0, x0:x1] = True
        seed[y1 - 1, x0:x1] = True
        seed[y0:y1, x0] = True
        seed[y0:y1, x1 - 1] = True
    # Hạt giống thứ hai: lỗ đen lớn bị quầng sáng bao kín (không nối ra mép ô). Co vùng đen tuyền
    # (<= HARD) lại PIT_R điểm: nét viền mảnh của thân biến mất, chỉ lỗ đủ rộng còn lại.
    pit = m <= HARD
    for _ in range(PIT_R):
        e = pit.copy()
        e[1:] &= pit[:-1]
        e[:-1] &= pit[1:]
        e[:, 1:] &= pit[:, :-1]
        e[:, :-1] &= pit[:, 1:]
        pit = e
    seed |= pit
    bg = seed & dark
    # loang 4 hướng tới khi ổn định
    while True:
        grow = bg.copy()
        grow[1:] |= bg[:-1]
        grow[:-1] |= bg[1:]
        grow[:, 1:] |= bg[:, :-1]
        grow[:, :-1] |= bg[:, 1:]
        grow &= dark
        if (grow == bg).all():
            break
        bg = grow
    a = np.ones((h, w), dtype=np.float32)
    ramp = np.clip((m - HARD) / (SOFT - HARD), 0, 1).astype(np.float32)
    a[bg] = ramp[bg]
    # Mờ dần sát mép ô: quầng sáng của khung kỹ năng lớn chạm mép sẽ không thành đường cắt thẳng.
    for x0, y0, x1, y1 in cells(w, h, cols, rows):
        yy = np.arange(y0, y1)[:, None]
        xx = np.arange(x0, x1)[None, :]
        d = np.minimum(np.minimum(yy - y0, y1 - 1 - yy), np.minimum(xx - x0, x1 - 1 - xx)).astype(np.float32)
        a[y0:y1, x0:x1] *= np.clip(d / EDGE_FADE, 0, 1)
    out = np.zeros((h, w, 4), dtype=np.uint8)
    col = np.where(bg[..., None], np.clip(rgb.astype(np.float32) / np.maximum(ramp, 1e-3)[..., None], 0, 255), rgb.astype(np.float32))
    out[..., :3] = col.astype(np.uint8)
    out[..., 3] = np.round(a * 255).astype(np.uint8)
    out[out[..., 3] == 0, :3] = 0
    return out


def load_rgb(rel: str) -> np.ndarray:
    return np.asarray(Image.open(os.path.join(SRC, rel)).convert("RGB")).copy()


def patch_last(rgb: np.ndarray, cols: int, rows: int, donor: np.ndarray | None) -> None:
    """Xoá dấu ở ô cuối: chép khung đứng đầu của tấm base vào, hoặc tô đen nếu không có."""
    h, w = rgb.shape[:2]
    box = cells(w, h, cols, rows)
    x0, y0, x1, y1 = box[-1]
    if donor is None:
        rgb[y0:y1, x0:x1] = 0
        return
    dx0, dy0, dx1, dy1 = cells(donor.shape[1], donor.shape[0], cols, rows)[0]
    src = donor[dy0:dy1, dx0:dx1]
    hh = min(y1 - y0, src.shape[0])
    ww = min(x1 - x0, src.shape[1])
    rgb[y1 - hh : y1, x0 : x0 + ww] = src[src.shape[0] - hh :, :ww]


def save(img: np.ndarray, unit: str, name: str, preview: str | None) -> str:
    os.makedirs(os.path.join(OUT, unit), exist_ok=True)
    path = os.path.join(OUT, unit, f"{name}.webp")
    mode = "RGBA" if img.shape[2] == 4 else "RGB"
    im = Image.fromarray(img, mode)
    im.save(path, "WEBP", quality=88, method=6, alpha_quality=90)
    if preview:
        os.makedirs(preview, exist_ok=True)
        bgc = Image.new("RGB", im.size, (96, 92, 84))
        if mode == "RGBA":
            bgc.paste(im, (0, 0), im)
        else:
            bgc = im
        bgc.thumbnail((900, 900))
        bgc.save(os.path.join(preview, f"{unit}_{name}.png"))
    return path


def main() -> None:
    manifest = json.load(open(os.path.join(SRC, "manifest.json"), encoding="utf-8"))
    preview = os.environ.get("FOREST_PREVIEW")
    vfx_owner = "treantBoss"
    total = 0
    for src_id, unit in UNITS.items():
        sheets = manifest["units"][src_id]["sheets"]
        base_rgb = load_rgb(sheets["base"]["file"])
        for key, sh in sheets.items():
            cols, rows = sh["cols"], sh["rows"]
            rgb = base_rgb.copy() if key == "base" else load_rgb(sh["file"])
            patch_last(rgb, cols, rows, base_rgb)
            name = key if key in ("base", "extra") else f"skill_{SKILLS[key]}"
            img = regrid(key_black(rgb, cols, rows), cols, rows)
            p = save(img, unit, name, preview)
            total += os.path.getsize(p)
            print(f"{unit}/{name}.webp {img.shape[1]}×{img.shape[0]}")
    for src_id, sh in manifest["vfx"].items():
        cols, rows = sh["cols"], sh["rows"]
        rgb = load_rgb(sh["file"])
        patch_last(rgb, cols, rows, None)
        skill = SKILLS[next(k for k in SKILLS if k.split("_", 1)[1] == src_id.split("_", 1)[1])]
        img = regrid(rgb, cols, rows)
        p = save(img, vfx_owner, f"vfx_{skill}", preview)
        total += os.path.getsize(p)
        print(f"{vfx_owner}/vfx_{skill}.webp {img.shape[1]}×{img.shape[0]}")
    print(f"Tổng {total / 1e6:.1f} MB")


if __name__ == "__main__":
    sys.exit(main())
