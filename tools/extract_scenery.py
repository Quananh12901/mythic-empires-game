"""
Ghép gói tranh 06/12 còn bỏ dở vào game:
- assets-src/backgrounds/bg_arena.png        -> public/assets/backgrounds/bg_arena.webp (nền đấu trường)
- assets-src/backgrounds/bg_defense.png      -> public/assets/backgrounds/bg_defense.webp (nền sân bảo vệ thành)
- assets-src/backgrounds/castle_gate_side.png (nền đen) -> public/assets/backgrounds/castle_gate.webp,
  tách nền, bỏ dấu ngôi sao, cắt sát hình
- assets-src/army/sheets/army_<k>_sheet.png (4×3 nền trắng, vẽ tay) -> public/assets/army/troop_<k>.webp,
  icon_<k>.webp và cập nhật src/config/armyFrames.json (thay 28 khung uốn từ ảnh tĩnh)

Chạy: python tools/extract_scenery.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_civ_packs import (  # noqa: E402
    ANCHOR_X_ARMY,
    ARMY_META_PATH,
    CELL_H_ARMY,
    CELL_W_ARMY,
    dilate,
    flood4,
    key_black_sheet,
    label_cc,
    make_troop_icon,
    regrid_sheet,
)

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
PUB = ROOT / "public" / "assets"
WEBP = dict(quality=88, method=4)


# Dấu ngôi sao của công cụ vẽ ở góc phải dưới: khung chứa nó.
STAR_BOX = {
    "bg_arena": (1222, 612, 1292, 690),
    "bg_defense": (1428, 516, 1498, 596),
}


def remove_star(im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Tìm điểm ảnh xám sáng hơn nền quanh nó trong khung, rồi tô loang từ viền vào (không để lại vết khung)."""
    x0, y0, x1, y1 = box
    region = im.crop(box)
    arr = np.asarray(region, dtype=np.float32)
    blur = np.asarray(region.filter(ImageFilter.GaussianBlur(14)), dtype=np.float32)
    lum = arr.mean(axis=2) - blur.mean(axis=2)
    sat = arr.max(axis=2) - arr.min(axis=2)
    bsat = blur.max(axis=2) - blur.min(axis=2)
    # ngôi sao xám: sáng hơn hoặc nhạt màu hơn hẳn vùng quanh nó
    mask = dilate(((lum > 10) & (sat < 40)) | ((lum > 14) & (sat < bsat + 6)), 3)
    mask[[0, -1], :] = False
    mask[:, [0, -1]] = False
    out = arr.copy()
    out[mask] = blur[mask]
    for _ in range(400):
        avg = (np.roll(out, 1, 0) + np.roll(out, -1, 0) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 4.0
        out[mask] = avg[mask]
    res = im.copy()
    res.paste(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), (x0, y0))
    return res


def save_background(name: str) -> None:
    im = Image.open(SRC / "backgrounds" / f"{name}.png").convert("RGB")
    if name in STAR_BOX:
        im = remove_star(im, STAR_BOX[name])
    out = PUB / "backgrounds" / f"{name}.webp"
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, "WEBP", **WEBP)
    print(f"  {out.relative_to(ROOT)} {im.size}")


def largest_only(rgba: np.ndarray) -> np.ndarray:
    """Giữ mảng hình lớn nhất (bỏ dấu ngôi sao và vụn lẻ nằm tách rời)."""
    lab, n = label_cc(rgba[..., 3] > 20)
    if n <= 1:
        return rgba
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    keep = dilate(lab == int(sizes.argmax()), 3)
    out = rgba.copy()
    out[~keep] = 0
    return out


def save_castle() -> None:
    rgb = np.asarray(Image.open(SRC / "backgrounds" / "castle_gate_side.png").convert("RGB"))
    rgba = largest_only(key_black_sheet(rgb, 1, 1, hard=8, soft=40, pit_r=3, edge_fade=0))
    ys, xs = np.nonzero(rgba[..., 3] > 8)
    crop = rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    out = PUB / "backgrounds" / "castle_gate.webp"
    Image.fromarray(crop, "RGBA").save(out, "WEBP", alpha_quality=92, **WEBP)
    print(f"  {out.relative_to(ROOT)} {crop.shape[1]}x{crop.shape[0]}")


def key_white_sheet(rgb: np.ndarray, cols: int, rows: int) -> np.ndarray:
    """Tách nền trắng: loang từ mép từng ô qua vùng gần trắng, viền mềm theo độ sáng."""
    h, w = rgb.shape[:2]
    mn = rgb.min(axis=2).astype(np.float32)
    sat = rgb.max(axis=2).astype(np.float32) - mn
    light = (mn >= 226) & (sat <= 22)
    seed = np.zeros((h, w), dtype=bool)
    for c in range(cols + 1):
        seed[:, min(w - 1, round(c * w / cols))] = True
    for r in range(rows + 1):
        seed[min(h - 1, round(r * h / rows)), :] = True
    bg = flood4(seed, light)
    # lỗ nền kẹt giữa tay, đuôi và thân: mảng trắng thuần đủ lớn (mắt, ánh sáng nhỏ thì giữ)
    pure = light & ~bg & (mn >= 238) & (sat <= 12)
    lab, n = label_cc(pure)
    if n:
        sizes = np.bincount(lab.ravel())
        holes = sizes >= 40
        holes[0] = False
        bg |= holes[lab]
    edge = dilate(bg, 2) & ~bg
    alpha = np.ones((h, w), dtype=np.float32)
    alpha[bg] = 0.0
    # viền: pixel càng gần trắng càng trong, khử màu trắng lẫn vào (un-premultiply trên nền trắng)
    a_edge = np.clip((255.0 - mn[edge]) / 60.0, 0.0, 1.0)
    alpha[edge] = a_edge
    col = rgb.astype(np.float32)
    safe = np.maximum(alpha, 1e-3)[..., None]
    unmixed = np.clip((col - 255.0 * (1.0 - safe)) / safe, 0, 255)
    col = np.where(edge[..., None], unmixed, col)
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., :3] = np.round(col).astype(np.uint8)
    out[..., 3] = np.round(alpha * 255).astype(np.uint8)
    out[out[..., 3] < 8] = 0
    return out


def build_troop_28(src_png: Path, target_h: float) -> tuple[np.ndarray, float, float]:
    """Tấm 4×3 (đứng, chạy, đánh) -> tấm 7×4 = 28 khung theo armyFrames.json, chân ở (76, 156)."""
    rgb = np.asarray(Image.open(src_png).convert("RGB"))
    rgba = regrid_sheet(key_white_sheet(rgb, 4, 3), 4, 3)
    fh, fw = rgba.shape[0] // 3, rgba.shape[1] // 4
    cells = []
    for i in range(12):
        r, c = divmod(i, 4)
        cells.append(largest_only(rgba[r * fh : (r + 1) * fh, c * fw : (c + 1) * fw]))
    # chiều cao và điểm chân lấy từ khung đứng đầu, dùng chung cho mọi khung để không nhảy hình
    ys, xs = np.nonzero(cells[0][..., 3] > 40)
    ay = float(ys.max())
    feet = xs[ys >= ys.max() - 10]
    ax = float(np.median(feet))
    scale = target_h / float(ys.max() - ys.min())
    ground_row = CELL_H_ARMY - 12

    frames: list[np.ndarray] = []
    for cell in cells:
        pm = cell.astype(np.float32)
        pm[..., :3] *= pm[..., 3:4] / 255.0
        sw, sh = max(1, round(fw * scale)), max(1, round(fh * scale))
        arr = np.asarray(Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), "RGBA").resize((sw, sh), Image.LANCZOS), dtype=np.float32).copy()
        a = arr[..., 3:4]
        arr[..., :3] = np.where(a > 1.0, arr[..., :3] * 255.0 / np.maximum(a, 1.0), 0.0)
        dst = np.zeros((CELL_H_ARMY, CELL_W_ARMY, 4), dtype=np.uint8)
        ox = round(ANCHOR_X_ARMY - ax * scale)
        oy = round(ground_row - ay * scale)
        x0, y0 = max(0, ox), max(0, oy)
        x1, y1 = min(CELL_W_ARMY, ox + sw), min(CELL_H_ARMY, oy + sh)
        if x0 < x1 and y0 < y1:
            dst[y0:y1, x0:x1] = np.clip(arr[y0 - oy : y1 - oy, x0 - ox : x1 - ox], 0, 255).astype(np.uint8)
        dst[dst[..., 3] < 8] = 0
        frames.append(dst)

    # 8 đứng + 8 chạy + 12 đánh; khung chạm (thứ 7 của chuỗi đánh) là ô có tia lửa (ô 11 của tấm).
    seq_28 = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 8, 9, 9, 10, 10, 10, 10, 11, 11, 11]
    sheet = np.zeros((4 * CELL_H_ARMY, 7 * CELL_W_ARMY, 4), dtype=np.uint8)
    for idx, f in enumerate(seq_28):
        rr, cc = divmod(idx, 7)
        sheet[rr * CELL_H_ARMY : (rr + 1) * CELL_H_ARMY, cc * CELL_W_ARMY : (cc + 1) * CELL_W_ARMY] = frames[f]
    _, axs = np.nonzero(frames[10][..., 3] > 35)
    muzzle_x = float(np.percentile(axs, 92)) if len(axs) else float(ANCHOR_X_ARMY + 46)
    return sheet, round(muzzle_x, 1), float(ground_row - 54)


def save_army_sheets() -> None:
    meta = json.loads(ARMY_META_PATH.read_text(encoding="utf-8"))
    for src in sorted((SRC / "army" / "sheets").glob("army_*_sheet.png")):
        # Tấm nền xanh (lính 1 đến 7) do tools/cut_sheets.py troops cắt, đừng ghi đè.
        if np.asarray(Image.open(src).convert("RGB").crop((0, 0, 8, 8))).min() < 240:
            continue
        kind = src.stem.split("_")[1]
        sheet, mx, my = build_troop_28(src, target_h=112.0)
        army = PUB / "army"
        Image.fromarray(sheet, "RGBA").save(army / f"troop_{kind}.webp", "WEBP", alpha_quality=92, **WEBP)
        make_troop_icon(sheet[0:CELL_H_ARMY, 0:CELL_W_ARMY]).save(army / f"icon_{kind}.webp", "WEBP", **WEBP)
        t = meta["troops"][kind]
        t.update({"anchorX": ANCHOR_X_ARMY, "anchorY": CELL_H_ARMY - 12, "muzzleX": mx, "muzzleY": my, "flying": False})
        print(f"  troop_{kind}.webp ({t['name']}) từ tấm vẽ tay 4×3")
    ARMY_META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    print("Nền đấu trường, nền sân bảo vệ thành:")
    save_background("bg_arena")
    save_background("bg_defense")
    print("Thành có cổng:")
    save_castle()
    print("Lính vẽ tay:")
    save_army_sheets()


if __name__ == "__main__":
    main()
