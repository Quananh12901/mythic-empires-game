"""Cắt tranh 5 bậc của công trình (nền đen) và biểu tượng tài nguyên (nền trắng).

Chạy:  npm run buildings   (hoặc python tools/extract_building_tiers.py)

Đầu vào, giữ nguyên không sửa:
  assets-src/buildings/<tên>_tiers.png   5 bậc trên nền đen: 3 hình hàng trên, 2 hình hàng dưới
  assets-src/ui/resource_icons.png       4 biểu tượng 2×2 trên nền trắng: vàng, gỗ, đá, tri thức

Đầu ra:
  public/assets/buildings/<id>_t<n>.webp   sprite đã tách nền, cắt sát
  public/assets/icons/<tài nguyên>.png      biểu tượng 128×128 nền trong suốt
  src/config/spriteMeta.json                thêm hoặc cập nhật mục <id>_t<n> (giữ nguyên các mục khác)

Tách nền đen: vùng tối nối liền với mép ảnh là nền. Viền hình được làm mờ dần và khử màu đen
(màu thật = màu đọc được / alpha), nên không còn quầng đen quanh công trình.
Dấu ngôi sao ✦ của công cụ vẽ nằm ở ô trống góc phải dưới và bị bỏ vì không thuộc hình nào.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT_BUILDINGS = ROOT / "public" / "assets" / "buildings"
OUT_ICONS = ROOT / "public" / "assets" / "icons"
META = ROOT / "src" / "config" / "spriteMeta.json"

# Tên tệp gốc -> id texture trong game.
SHEETS = {
    "house_tiers.png": "house",
    "lumbermill_tiers.png": "sawmill",
    "quarry_tiers.png": "quarry",
    "goldvault_tiers.png": "goldvault",
    "farm_tiers.png": "farm",
    "academy_tiers.png": "academy",
    "herohall_tiers.png": "herohall",
    "scaffold_tiers.png": "scaffold",
    "forge_tiers.png": "forge",
}

BG_MAX = 26  # điểm có kênh sáng nhất dưới mức này và nối với mép ảnh là nền
EDGE_FULL = 70  # ở viền hình, độ sáng từ mức này trở lên thì đặc hẳn
EDGE_BAND = 3  # bề dày (px) của dải viền được làm mờ dần
MIN_PART = 120  # mảnh nhỏ hơn số điểm ảnh này bị bỏ (bụi, dấu)
PAD = 4
LABEL_STEP = 4  # gán nhãn trên ảnh thu nhỏ 4 lần cho nhanh


def dilate(mask: np.ndarray, iterations: int = 1) -> np.ndarray:
    """Nở vùng 8 hướng, chỉ dùng NumPy."""
    m = mask.copy()
    for _ in range(iterations):
        p = np.pad(m, 1)
        m = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return m


def reach_from_border(mask: np.ndarray) -> np.ndarray:
    """Các điểm của `mask` nối liền với mép ảnh (loang dần cho tới khi không đổi)."""
    seed = np.zeros_like(mask)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = mask[0], mask[-1], mask[:, 0], mask[:, -1]
    while True:
        grown = dilate(seed, 8) & mask
        if grown.sum() == seed.sum():
            return grown
        seed = grown


def label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """Gán nhãn các mảnh liền nhau (8 hướng). Trả về (nhãn, số mảnh); nhãn 0 là trống."""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        stack = [(y0, x0)]
        while stack:
            y, x = stack.pop()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        stack.append((yy, xx))
    return lab, n


def matte_black(img: Image.Image) -> np.ndarray:
    """Trả về mảng RGBA đã tách nền đen."""
    rgb = np.asarray(img.convert("RGB")).astype(np.float32)
    lum = rgb.max(axis=2)
    dark = lum < BG_MAX
    bg = reach_from_border(dark)
    fg = ~bg
    # Dải viền: các điểm hình nằm sát nền.
    near_bg = dilate(bg, EDGE_BAND) & fg
    alpha = np.where(fg, 1.0, 0.0)
    soft = np.clip((lum - BG_MAX * 0.5) / (EDGE_FULL - BG_MAX * 0.5), 0, 1)
    alpha = np.where(near_bg, soft, alpha)
    # Khử màu nền đen ở viền: màu đọc được = màu thật × alpha.
    safe = np.maximum(alpha, 1e-3)[..., None]
    col = np.where(near_bg[..., None], np.clip(rgb / safe, 0, 255), rgb)
    out = np.dstack([col, alpha * 255]).round().astype(np.uint8)
    out[alpha <= 0.02] = 0
    return out


def parts(rgba: np.ndarray, count: int) -> list[tuple[int, int, int, int]]:
    """Gom các mảnh hình thành `count` nhóm theo vị trí, trả về khung bao của từng nhóm theo thứ tự đọc."""
    k = LABEL_STEP
    solid = rgba[::k, ::k, 3] > 40
    lab, n = label(solid)
    sizes = [0.0] * n
    objs: list[tuple[slice, slice]] = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        sizes[i - 1] = float(len(ys) * k * k)
        objs.append((slice(int(ys.min()) * k, (int(ys.max()) + 1) * k), slice(int(xs.min()) * k, (int(xs.max()) + 1) * k)))
    big = sorted(range(n), key=lambda i: -sizes[i])[:count]
    boxes = [[objs[i][1].start, objs[i][0].start, objs[i][1].stop, objs[i][0].stop] for i in big]
    # Mảnh nhỏ (khói, lá, mảnh viền rời) nhập vào nhóm lớn có tâm gần nhất, nếu đủ gần.
    for i in range(n):
        if i in big or sizes[i] < MIN_PART:
            continue
        ys, xs = objs[i]
        cx, cy = (xs.start + xs.stop) / 2, (ys.start + ys.stop) / 2
        best, dist = None, 1e9
        for k, b in enumerate(boxes):
            dx = max(b[0] - cx, 0, cx - b[2])
            dy = max(b[1] - cy, 0, cy - b[3])
            d = (dx * dx + dy * dy) ** 0.5
            if d < dist:
                best, dist = k, d
        if best is not None and dist < 40:
            b = boxes[best]
            boxes[best] = [min(b[0], xs.start), min(b[1], ys.start), max(b[2], xs.stop), max(b[3], ys.stop)]
    # Thứ tự đọc: theo hàng (tâm y), rồi trái sang phải.
    h = rgba.shape[0]
    boxes.sort(key=lambda b: (int((b[1] + b[3]) / 2 > h / 2), b[0]))
    return [tuple(b) for b in boxes]  # type: ignore[misc]


def bottom_anchor(alpha: np.ndarray) -> tuple[float, float, float]:
    """(anchor_x, anchor_y, base_width): đỉnh dưới của nền cỏ và bề rộng nền, giống extract_sprites.py."""
    solid = alpha > 128
    rows = np.where(solid.sum(axis=1) >= 3)[0]
    bottom = int(rows.max())
    band = solid[max(0, bottom - 6) : bottom + 1]
    _, xs = np.nonzero(band)
    anchor_x = float(xs.mean())
    h = solid.shape[0]
    lower = solid[int(h * 0.45) :]
    cols = np.where(lower.any(axis=0))[0]
    return anchor_x, float(bottom + 1), float(cols.max() - cols.min() + 1)


def cut_sheet(file: str, bid: str, meta: dict) -> None:
    rgba = matte_black(Image.open(SRC / "buildings" / file))
    boxes = parts(rgba, 5)
    for n, (x0, y0, x1, y1) in enumerate(boxes, start=1):
        x0, y0 = max(0, x0 - PAD), max(0, y0 - PAD)
        x1, y1 = min(rgba.shape[1], x1 + PAD), min(rgba.shape[0], y1 + PAD)
        crop = rgba[y0:y1, x0:x1].copy()
        # Chỉ giữ những điểm thuộc khung này: xoá phần lấn của hình bên cạnh (nếu có) là không cần,
        # vì các hình cách nhau xa; vẫn cắt theo khung bao.
        key = f"{bid}_t{n}"
        Image.fromarray(crop).save(OUT_BUILDINGS / f"{key}.webp", quality=90, method=6)
        ax, ay, bw = bottom_anchor(crop[..., 3])
        meta[key] = {
            "width": int(crop.shape[1]),
            "height": int(crop.shape[0]),
            "anchorX": round(ax, 1),
            "anchorY": round(ay, 1),
            "baseWidth": round(bw, 1),
            "sheetBox": [int(x0), int(y0), int(x1), int(y1)],
            "file": f"{key}.webp",
        }
        print(f"{key:14s} {crop.shape[1]}x{crop.shape[0]} anchor=({ax:.0f},{ay:.0f}) base={bw:.0f}")


def cut_icons() -> None:
    src = SRC / "ui" / "resource_icons.png"
    if not src.exists():
        return
    rgb = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    # Nền trắng: độ "không trắng" làm alpha, khử màu trắng ở viền.
    dist = 255 - rgb.min(axis=2)
    light = dist < 14
    bg = reach_from_border(light)
    # Vùng trắng bị bao kín (lòng chân đế quả cầu) cũng là nền, nếu đủ lớn để không phải vệt sáng.
    k = LABEL_STEP
    small = light[::k, ::k] & ~bg[::k, ::k]
    lab, n = label(small)
    for i in range(1, n + 1):
        area = (lab == i).sum() * k * k
        if area >= 600:
            big = np.kron(lab == i, np.ones((k, k), dtype=bool))[: light.shape[0], : light.shape[1]]
            bg |= dilate(big, k) & light
    near = dilate(bg, 3) & ~bg
    alpha = np.where(bg, 0.0, 1.0)
    alpha = np.where(near, np.clip(dist / 60, 0, 1), alpha)
    safe = np.maximum(alpha, 1e-3)[..., None]
    col = np.where(near[..., None], np.clip(255 - (255 - rgb) / safe, 0, 255), rgb)
    rgba = np.dstack([col, alpha * 255]).round().astype(np.uint8)
    rgba[alpha <= 0.02] = 0
    h, w = rgba.shape[:2]
    for i, name in enumerate(["gold", "wood", "stone", "knowledge"]):
        c, r = i % 2, i // 2
        cell = rgba[r * h // 2 : (r + 1) * h // 2, c * w // 2 : (c + 1) * w // 2]
        ys, xs = np.nonzero(cell[..., 3] > 30)
        crop = Image.fromarray(cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])
        side = int(max(crop.size) * 1.06)
        sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        sq.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2), crop)
        sq.resize((128, 128), Image.LANCZOS).save(OUT_ICONS / f"{name}.png", optimize=True)
        print(f"biểu tượng {name}")


def main() -> None:
    OUT_BUILDINGS.mkdir(parents=True, exist_ok=True)
    OUT_ICONS.mkdir(parents=True, exist_ok=True)
    meta = json.loads(META.read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    for file, bid in SHEETS.items():
        if only and bid not in only:
            continue
        if (SRC / "buildings" / file).exists():
            cut_sheet(file, bid, meta)
    if not only or "icons" in only:
        cut_icons()
    META.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("Đã ghi", META.relative_to(ROOT))


if __name__ == "__main__":
    main()
