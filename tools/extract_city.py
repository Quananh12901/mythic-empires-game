"""Cắt hai thành ba cổng của sân ba ngả (assets-src/lane/city_ally.png, city_foe.png, nền hồng).

Ghi public/assets/lane/city_{ally,foe}.webp (900x900, giữ nguyên khung vuông để hai ảnh cùng chỗ đặt cổng).
Cả hai ảnh gốc quay mặt sang phải; trong trận thành địch được lật ngang. Thành phố tràn mép trái là chủ ý:
máy quay dừng đúng ở mép đó.
"""
import sys

import numpy as np
from PIL import Image

from extract_civ_packs import label_cc
from extract_fort import ROOT, cutout


def main() -> None:
    for side in sys.argv[1:] or ("ally", "foe"):
        cell = np.asarray(Image.open(ROOT / f"assets-src/lane/city_{side}.png").convert("RGB")).astype(float)
        a = np.array(cutout(cell))
        # Bỏ dấu ngôi sao và vụn rời: chỉ giữ mảng dính liền lớn nhất.
        lab = label_cc(a[..., 3] > 40)
        lab = lab[0] if isinstance(lab, tuple) else lab
        ids, n = np.unique(lab[lab > 0], return_counts=True)
        a[(lab != ids[n.argmax()]) & (lab > 0)] = 0
        pm = a.astype(np.float32)
        pm[..., :3] *= pm[..., 3:4] / 255
        im = np.dstack([np.asarray(Image.fromarray(pm[..., c]).resize((900, 900), Image.LANCZOS)) for c in range(4)])
        im[..., :3] = im[..., :3] * 255 / np.maximum(im[..., 3:4], 1)
        im[..., 3] *= np.clip((896 - np.arange(900)) / 34, 0, 1)[:, None]  # chân thành mờ dần vào mặt cỏ
        Image.fromarray(im.clip(0, 255).astype("uint8"), "RGBA").save(ROOT / f"public/assets/lane/city_{side}.webp", quality=88, method=6)
        print(side, len(ids))


if __name__ == "__main__":
    main()
