"""
Tranh Công Thành Chiến (Gemini, nền trắng) -> ảnh dùng khi chạy:
- assets-src/siege/bastion_tower.png -> public/assets/siege/bastion.webp   (Trụ Hộ Thành giữa sân)
- assets-src/siege/siege_ram.png     -> public/assets/siege/ram.webp       (Xe Công Thành, quay sang phải)

Tách nền trắng bằng cách loang từ viền ảnh qua các điểm gần trắng, làm mềm mép, bỏ dấu ngôi sao
(mọi mảng rời không dính vào hình chính), rồi cắt sát và thu nhỏ.

Chạy: python tools/extract_siege.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_civ_packs import dilate, flood4, label_cc  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src" / "siege"
OUT = ROOT / "public" / "assets" / "siege"
WEBP = dict(quality=90, method=4)

# (tệp gốc, tệp ra, cạnh dài sau khi thu nhỏ)
JOBS = [
    ("bastion_tower.png", "bastion.webp", 520),
    ("siege_ram.png", "ram.webp", 420),
]


def key_white(rgb: np.ndarray) -> np.ndarray:
    """Trả về RGBA: nền trắng nối với viền ảnh thành trong suốt, mép hình mềm và khử ám trắng."""
    f = rgb.astype(np.float32)
    mn = f.min(axis=2)
    sat = f.max(axis=2) - mn
    near_white = (mn >= 228) & (sat <= 20)
    seed = np.zeros(near_white.shape, dtype=bool)
    seed[[0, -1], :] = True
    seed[:, [0, -1]] = True
    bg = flood4(seed, near_white)

    alpha = np.ones(bg.shape, dtype=np.float32)
    alpha[bg] = 0.0
    # Dải mép 2px sát nền: điểm càng trắng càng trong.
    edge = dilate(bg, 2) & (~bg)
    alpha[edge] = np.clip((255.0 - mn[edge]) / 60.0, 0.0, 1.0)

    # Chỉ giữ mảng lớn nhất (bỏ dấu ngôi sao và vụn lẻ).
    solid = alpha > 0.04
    lab, n = label_cc(solid)
    if n > 1:
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        keep = lab == int(sizes.argmax())
        alpha[~keep] = 0.0

    # Khử ám trắng ở mép: màu = (màu - (1-a)·trắng) / a.
    a = np.maximum(alpha, 1e-3)[..., None]
    col = np.where((alpha < 1.0)[..., None], np.clip((f - (1.0 - a) * 255.0) / a, 0, 255), f)
    out = np.zeros((*bg.shape, 4), dtype=np.uint8)
    out[..., :3] = np.round(col).astype(np.uint8)
    out[..., 3] = np.round(alpha * 255.0).astype(np.uint8)
    out[out[..., 3] < 6] = 0
    return out


def crop_to_alpha(rgba: np.ndarray, pad: int = 4) -> np.ndarray:
    ys, xs = np.nonzero(rgba[..., 3] > 8)
    y0, y1 = max(0, ys.min() - pad), min(rgba.shape[0], ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(rgba.shape[1], xs.max() + pad + 1)
    return rgba[y0:y1, x0:x1]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for src_name, out_name, long_side in JOBS:
        src = SRC / src_name
        if not src.exists():
            print(f"bỏ qua {src_name}: chưa có tranh")
            continue
        rgb = np.asarray(Image.open(src).convert("RGB"))
        rgba = crop_to_alpha(key_white(rgb))
        im = Image.fromarray(rgba, "RGBA")
        scale = long_side / max(im.size)
        if scale < 1:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        im.save(OUT / out_name, "WEBP", **WEBP)
        print(f"{src_name} -> {out_name} {im.size}")


if __name__ == "__main__":
    main()
