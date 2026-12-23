"""Tách 8 công trình trong assets-src/buildings.png thành sprite riêng.

Chạy:  python tools/extract_sprites.py
Kết quả:
  public/assets/buildings/<id>.png   sprite đã cắt sát, viền mờ được làm sạch
  public/assets/icons/<id>.png       biểu tượng tài nguyên, ảnh đại diện (cắt từ chính ảnh gốc)
  public/assets/buildings/<id>_t<n>.webp  sprite theo bậc tiến hóa (từ các ảnh trong TIER_SHEETS)
  src/config/spriteMeta.json         điểm neo (đỉnh dưới của nền cỏ) và bề rộng nền của từng sprite

Script chỉ đọc ảnh gốc, không sửa nó.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src" / "buildings.png"
OUT_BUILDINGS = ROOT / "public" / "assets" / "buildings"
OUT_ICONS = ROOT / "public" / "assets" / "icons"
META = ROOT / "src" / "config" / "spriteMeta.json"

# Thứ tự trong ảnh gốc: hàng trên trái sang phải, rồi hàng dưới.
IDS = ["townhall", "house", "sawmill", "quarry", "goldvault", "farm", "academy", "herohall"]
COLS, ROWS = 4, 2
ALPHA_CUT = 24  # pixel mờ hơn mức này là viền rác do tách nền, xoá đi
ALPHA_SOLID = 250  # ảnh tách nền đôi khi để alpha tối đa 254: làm đặc hẳn để sprite không bị trong
PAD = 4

# Ảnh nhiều bậc tiến hóa của một công trình: (đường dẫn, các vùng [x0, y0, x1, y1] theo thứ tự bậc I, II, ...).
# Thêm công trình mới: đặt ảnh vào assets-src/ và thêm một dòng ở đây.
TIER_SHEETS: dict[str, tuple[str, list[tuple[int, int, int, int]]]] = {
    "townhall": (
        "townhall_tiers.webp",
        [(0, 0, 512, 478), (512, 0, 1024, 478), (1024, 0, 1536, 478), (0, 478, 512, 1024), (512, 478, 1024, 1024)],
    ),
}


def clean(img: Image.Image) -> Image.Image:
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3]
    arr[a < ALPHA_CUT] = 0
    arr[..., 3][a >= ALPHA_SOLID] = 255
    return Image.fromarray(arr)


def cut_sprite(cell: Image.Image, origin: tuple[int, int], out_id: str, webp: bool = False) -> dict:
    """Cắt sát phần có hình trong `cell`, lưu PNG (hoặc WebP cho nhẹ) và trả về thông tin điểm neo."""
    alpha = np.array(cell)[..., 3]
    ys, xs = np.nonzero(alpha >= ALPHA_CUT)
    x0, x1 = max(0, xs.min() - PAD), min(cell.width, xs.max() + PAD + 1)
    y0, y1 = max(0, ys.min() - PAD), min(cell.height, ys.max() + PAD + 1)
    sprite = cell.crop((x0, y0, x1, y1))
    if webp:
        sprite.save(OUT_BUILDINGS / f"{out_id}.webp", "WEBP", quality=90, method=6)
    else:
        sprite.save(OUT_BUILDINGS / f"{out_id}.png", optimize=True)
    ax, ay, bw = bottom_anchor(np.array(sprite)[..., 3])
    print(f"{out_id:12s} {sprite.size}  anchor=({ax:.0f},{ay:.0f}) base={bw:.0f}")
    return {
        "width": sprite.width,
        "height": sprite.height,
        "anchorX": round(ax, 1),
        "anchorY": round(ay, 1),
        "baseWidth": round(bw, 1),
        "sheetBox": [int(v) for v in (origin[0] + x0, origin[1] + y0, origin[0] + x1, origin[1] + y1)],
    }


def bottom_anchor(alpha: np.ndarray) -> tuple[float, float, float]:
    """Trả về (anchor_x, anchor_y, base_width) theo pixel của sprite đã cắt."""
    solid = alpha > 128
    rows = np.where(solid.sum(axis=1) >= 3)[0]
    bottom = int(rows.max())
    band = solid[max(0, bottom - 6) : bottom + 1]
    ys, xs = np.nonzero(band)
    anchor_x = float(xs.mean())
    h = solid.shape[0]
    lower = solid[int(h * 0.45) :]
    cols = np.where(lower.any(axis=0))[0]
    base_width = float(cols.max() - cols.min() + 1)
    return anchor_x, float(bottom + 1), base_width


def main() -> None:
    OUT_BUILDINGS.mkdir(parents=True, exist_ok=True)
    OUT_ICONS.mkdir(parents=True, exist_ok=True)
    sheet = clean(Image.open(SRC))
    W, H = sheet.size
    cw, ch = W / COLS, H / ROWS
    meta: dict[str, dict] = {}

    for i, bid in enumerate(IDS):
        c, r = i % COLS, i // COLS
        box = (round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))
        meta[bid] = cut_sprite(sheet.crop(box), (box[0], box[1]), bid)

    for bid, (file, boxes) in TIER_SHEETS.items():
        tier_sheet = clean(Image.open(ROOT / "assets-src" / file))
        for n, box in enumerate(boxes, start=1):
            key = f"{bid}_t{n}"
            meta[key] = {**cut_sprite(tier_sheet.crop(box), (box[0], box[1]), key, webp=True), "file": f"{key}.webp"}

    # Biểu tượng cắt từ chính tranh công trình, đặt trong khung tròn ở giao diện.
    icons = {
        "gold": (150, 500, 345, 640),       # đống vàng trên Kho vàng
        "wood": (1112, 248, 1242, 342),     # bó gỗ ở Xưởng gỗ
        "stone": (1578, 222, 1698, 302),    # xe đá ở Mỏ đá
        "knowledge": (1020, 482, 1195, 640),  # quả cầu Học viện
        "avatar": (1478, 485, 1628, 615),   # tượng anh hùng
        "townhall": (95, 20, 395, 320),
    }
    full = clean(Image.open(SRC))
    for name, (x0, y0, x1, y1) in icons.items():
        crop = full.crop((x0, y0, x1, y1))
        side = max(crop.width, crop.height)
        sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        sq.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2), crop)
        sq = sq.resize((128, 128), Image.LANCZOS)
        sq.save(OUT_ICONS / f"{name}.png", optimize=True)

    META.parent.mkdir(parents=True, exist_ok=True)
    # Giữ các mục do script khác ghi (tranh bậc của extract_building_tiers.py).
    if META.exists():
        old = json.loads(META.read_text(encoding="utf-8"))
        meta = {**old, **meta}
    META.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Đã ghi", META.relative_to(ROOT))


if __name__ == "__main__":
    main()
