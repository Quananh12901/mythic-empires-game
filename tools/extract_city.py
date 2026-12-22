"""Cắt hai thành liền tường lũy của sân ba ngả (assets-src/lane/city_ally.png, city_foe.png, nền hồng).

Mỗi ảnh là một khối vẽ liền: thành ba cổng, tường lũy và nền đường trước thành, nên không có chỗ ghép.
Ghi public/assets/lane/city_{ally,foe}.webp. Cả hai quay mặt sang phải; trong trận thành địch được lật ngang.
Mặt đường mờ dần ở mép phải và mép dưới để liền với nền sân.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

from extract_civ_packs import label_cc
from extract_fort import ROOT, cutout, smooth

W, H = 1828, 914
CROP = 1372  # hết đống gạch vỡ cuối tường
ROAD = 545  # mép trên của ngả trên


def main() -> None:
    for side in sys.argv[1:] or ("ally", "foe"):
        src = Image.open(ROOT / f"assets-src/lane/city_{side}.png").convert("RGB").resize((W, H), Image.LANCZOS)
        im = np.asarray(cutout(np.asarray(src).astype(float))).astype(float)[:, :CROP]
        y, x = np.mgrid[0:H, 0:CROP].astype(float)
        rng = np.random.default_rng(3)
        wob = np.asarray(Image.fromarray((rng.random((14, 24)) * 255).astype("uint8")).resize((CROP, H), Image.BICUBIC)).astype(float) / 255 - 0.5
        floor = 1 - smooth(x + wob * 170, 960, 1300)
        # Bỏ mẩu tường đứng rời sau chỗ vỡ, chỉ giữ đống gạch làm đầu tường.
        end = 1408 - x
        wall = np.where(end < 182, y > 476 + np.clip(130 - end, 0, None) * 0.55 + 7 * np.sin(x / 7) + 4 * np.sin(x / 3.1), 1.0) * smooth(end, 36, 90)
        t = smooth(y, ROAD, ROAD + 30)
        im[..., 3] *= (wall * (1 - t) + floor * t) * (1 - smooth(y + wob * 34, 862, 906))
        # Viền hồng còn ám trên răng tường, mép mái: kéo đỏ và lam về gần lục ở 5 px sát nền trong suốt.
        solid = Image.fromarray(((im[..., 3] > 250) * 255).astype("uint8")).filter(ImageFilter.MinFilter(11))
        r, g, b = im[..., 0], im[..., 1], im[..., 2]
        pink = (np.asarray(solid) == 0) & (b > g * 0.98) & (r > g) & (r < g * 1.9 + 12) & (y < ROAD)
        flag = (np.asarray(solid) == 0) & (r >= g * 1.9 + 12) & (y < 330)  # cờ đỏ: chỉ bớt lam
        im[..., 0] = np.where(pink, np.minimum(r, g * 1.12), r)
        im[..., 2] = np.where(pink, np.minimum(b, g * 0.92), np.where(flag, np.minimum(b, g * 1.2), b))
        lab = label_cc(im[..., 3] > 40)[0]
        n = np.bincount(lab.ravel())
        im[n[lab] < 60] = 0  # vụn rời; lá cờ tách khỏi cột vẫn giữ
        im[..., :3] *= 1.24  # sáng cho hợp sân ban ngày; sân tối được nhân màu trong game (CITY_LIGHT)
        Image.fromarray(im.clip(0, 255).astype("uint8"), "RGBA").save(ROOT / f"public/assets/lane/city_{side}.webp", quality=88, method=6)
        print(side, im.shape)


if __name__ == "__main__":
    main()
