"""
Ghép tranh chế độ công thành (vẽ bằng Gemini) vào game:
- assets-src/siege/bg_siege.png     -> public/assets/siege/bg_siege.webp (nền sân dài, bỏ dấu ngôi sao)
- assets-src/siege/castle_ally.png  -> public/assets/siege/castle_ally.webp (thành ta, cổng quay phải)
- assets-src/siege/castle_foe.png   -> public/assets/siege/castle_foe.webp (thành địch, cổng quay trái)
- assets-src/siege/miner_sheet.png  -> public/assets/siege/miner.webp (4×4: đứng, đi, đào, vác vàng; chân cố định)
- assets-src/siege/gold_mine.png    -> public/assets/siege/gold_mine.webp (mỏ vàng, dải đất mờ dần hai bên)
- assets-src/siege/order_icons.png  -> public/assets/siege/icon_{defend,hold,attack,miner}.webp

Chạy: python tools/extract_siege.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_civ_packs import label_cc  # noqa: E402
from extract_scenery import key_white_sheet, largest_only, remove_star  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src" / "siege"
OUT = ROOT / "public" / "assets" / "siege"
META = ROOT / "src" / "config" / "siegeArt.json"
WEBP = dict(quality=88, method=4)

# Dấu ngôi sao của công cụ vẽ ở góc phải dưới nền.
BG_STAR = (1890, 606, 1964, 690)
# Thành địch: dải đất phía sau thành (bên phải, có dấu ngôi sao) cắt bỏ từ cột này.
FOE_CUT_X = 1620
CASTLE_H = 720
MINER_CELL = (150, 140)
MINER_ANCHOR = (75, 128)
MINER_H = 96.0
ICON = 128
MINE_X = (20, 1130)
MINE_GROUND_Y = 862
MINE_H = 320
ICON_STAR = (1886, 336, 1964, 428)


def trim(rgba: np.ndarray) -> np.ndarray:
    ys, xs = np.nonzero(rgba[..., 3] > 8)
    return rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def resize_rgba(rgba: np.ndarray, w: int, h: int) -> np.ndarray:
    """Thu nhỏ có nhân trước alpha để viền không bị quầng sáng."""
    pm = rgba.astype(np.float32)
    pm[..., :3] *= pm[..., 3:4] / 255.0
    arr = np.asarray(Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), "RGBA").resize((w, h), Image.LANCZOS), dtype=np.float32).copy()
    a = arr[..., 3:4]
    arr[..., :3] = np.where(a > 1.0, arr[..., :3] * 255.0 / np.maximum(a, 1.0), 0.0)
    out = np.clip(arr, 0, 255).astype(np.uint8)
    out[out[..., 3] < 8] = 0
    return out


def save_rgba(rgba: np.ndarray, name: str) -> None:
    path = OUT / name
    Image.fromarray(rgba, "RGBA").save(path, "WEBP", alpha_quality=92, **WEBP)
    print(f"  {path.relative_to(ROOT)} {rgba.shape[1]}x{rgba.shape[0]}")


def save_background() -> None:
    im = remove_star(Image.open(SRC / "bg_siege.png").convert("RGB"), BG_STAR)
    path = OUT / "bg_siege.webp"
    im.save(path, "WEBP", **WEBP)
    print(f"  {path.relative_to(ROOT)} {im.size}")


def castle(name: str, cut_x: int | None, fade_left: int = 0) -> dict[str, float]:
    rgba = np.asarray(Image.open(SRC / f"{name}.png").convert("RGBA")).copy()
    if cut_x is not None:
        rgba[:, cut_x:] = 0
    rgba = trim(largest_only(rgba))
    if fade_left:
        # tường bị khung tranh cắt ngang: mờ dần cho khỏi thấy vết cắt
        ramp = np.clip(np.arange(rgba.shape[1], dtype=np.float32) / fade_left, 0.0, 1.0)
        rgba[..., 3] = (rgba[..., 3] * ramp[None, :]).astype(np.uint8)
    h, w = rgba.shape[:2]
    scale = CASTLE_H / h
    out = resize_rgba(rgba, round(w * scale), CASTLE_H)
    save_rgba(out, f"{name}.webp")
    return {"w": out.shape[1], "h": out.shape[0]}


def save_mine() -> dict[str, float]:
    rgba = np.asarray(Image.open(SRC / "gold_mine.png").convert("RGBA")).copy()
    rgba = rgba[:, MINE_X[0] : MINE_X[1]]
    h, w = rgba.shape[:2]
    # dải đất chạy suốt tranh: mờ dần ở hai mép và mép dưới để mỏ hòa vào nền sân
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    side = np.clip(np.minimum(xx, w - 1 - xx) / 90.0, 0.0, 1.0)
    bottom = np.clip((h - 1 - yy) / 110.0, 0.0, 1.0)
    ground = yy >= MINE_GROUND_Y
    fade = np.where(ground, side * bottom, 1.0)
    rgba[..., 3] = (rgba[..., 3] * fade).astype(np.uint8)
    rgba = trim(rgba)
    hh, ww = rgba.shape[:2]
    scale = MINE_H / hh
    out = resize_rgba(rgba, round(ww * scale), MINE_H)
    save_rgba(out, "gold_mine.webp")
    # chân mỏ (mặt đất) tính từ đáy ảnh
    return {"w": out.shape[1], "h": out.shape[0], "groundFromBottom": round((hh - (MINE_GROUND_Y - (h - hh))) * scale)}


def save_miner() -> dict[str, float]:
    rgba = np.asarray(Image.open(SRC / "miner_sheet.png").convert("RGBA"))
    h, w = rgba.shape[:2]
    fh, fw = h // 4, w // 4
    cells = [largest_only(rgba[r * fh : (r + 1) * fh, c * fw : (c + 1) * fw]) for r in range(4) for c in range(4)]
    ys, _ = np.nonzero(cells[0][..., 3] > 40)
    scale = MINER_H / float(ys.max() - ys.min())
    cw, ch = MINER_CELL
    sheet = np.zeros((4 * ch, 4 * cw, 4), dtype=np.uint8)
    for i, cell in enumerate(cells):
        ys, xs = np.nonzero(cell[..., 3] > 40)
        ay = float(ys.max())
        # chân: giữa các điểm ảnh ở 6% dưới cùng của hình, để thợ không trôi qua lại giữa các khung
        foot = xs[ys >= ay - (ys.max() - ys.min()) * 0.06]
        ax = float(np.median(foot))
        sw, sh = round(fw * scale), round(fh * scale)
        small = resize_rgba(cell, sw, sh)
        ox = round(MINER_ANCHOR[0] - ax * scale)
        oy = round(MINER_ANCHOR[1] - ay * scale)
        dst = np.zeros((ch, cw, 4), dtype=np.uint8)
        x0, y0 = max(0, ox), max(0, oy)
        x1, y1 = min(cw, ox + sw), min(ch, oy + sh)
        dst[y0:y1, x0:x1] = small[y0 - oy : y1 - oy, x0 - ox : x1 - ox]
        r, c = divmod(i, 4)
        sheet[r * ch : (r + 1) * ch, c * cw : (c + 1) * cw] = dst
    save_rgba(sheet, "miner.webp")
    return {"cellW": cw, "cellH": ch, "anchorX": MINER_ANCHOR[0], "anchorY": MINER_ANCHOR[1]}


def save_icons() -> None:
    rgb = np.asarray(Image.open(SRC / "order_icons.png").convert("RGB")).copy()
    # Dấu ngôi sao mờ đè lên vành biểu tượng cuối: lấy vành đối xứng bên trái (lật ngang qua tâm khung tròn).
    light = rgb[:, 1536:].min(axis=2) < 200
    xs = np.nonzero(light.any(axis=0))[0] + 1536
    cx2 = int(xs.min() + xs.max())
    x0, y0, x1, y1 = ICON_STAR
    rgb[y0:y1, x0:x1] = rgb[y0:y1, cx2 - x1 + 1 : cx2 - x0 + 1][:, ::-1]
    rgba = key_white_sheet(rgb, 4, 1)
    h, w = rgba.shape[:2]
    for i, name in enumerate(["defend", "hold", "attack", "miner"]):
        cell = rgba[:, i * w // 4 : (i + 1) * w // 4].copy()
        # chỉ giữ mảng lớn nhất (khung tròn), rồi cắt theo hình tròn để bỏ dấu ngôi sao dính mép
        lab, n = label_cc(cell[..., 3] > 20)
        if n > 1:
            sizes = np.bincount(lab.ravel())
            sizes[0] = 0
            cell[lab != int(sizes.argmax())] = 0
        ys, xs = np.nonzero(cell[..., 3] > 20)
        cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
        r = min(ys.max() - ys.min(), xs.max() - xs.min()) / 2
        yy, xx = np.mgrid[0 : cell.shape[0], 0 : cell.shape[1]]
        d = np.hypot(yy - cy, xx - cx)
        # dấu ngôi sao dính mép khung: điểm ảnh gần trắng ở vành ngoài
        mn = cell[..., :3].min(axis=2).astype(np.int32)
        sat = cell[..., :3].max(axis=2).astype(np.int32) - mn
        cell[(d > r * 0.9) & (mn > 170) & (sat < 40)] = 0
        fade = np.clip((r - d) / 2.0, 0.0, 1.0)
        cell[..., 3] = (cell[..., 3] * fade).astype(np.uint8)
        y0, y1 = round(cy - r), round(cy + r)
        x0, x1 = round(cx - r), round(cx + r)
        save_rgba(resize_rgba(cell[y0:y1, x0:x1], ICON, ICON), f"icon_{name}.webp")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print("Nền sân công thành:")
    save_background()
    print("Thành hai bên:")
    meta: dict[str, object] = {"ally": castle("castle_ally", None, fade_left=0), "foe": castle("castle_foe", FOE_CUT_X, fade_left=150)}
    print("Mỏ vàng:")
    meta["mine"] = save_mine()
    print("Thợ mỏ:")
    meta["miner"] = save_miner()
    print("Biểu tượng lệnh:")
    save_icons()
    META.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"  {META.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
