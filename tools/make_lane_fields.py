"""Chia đường của nền chiến trường thành ba ngả cho Thủ thành, Công thành và Đấu người chơi (src/config/fort.ts).

Lấy dải cỏ sẵn có ở mép trên đường của chính tranh đó, trải thành hai bờ cỏ ngăn ngả ở y = 667 và 746
(khớp FORT_FIELD.rowY khi vẽ với tỉ lệ LANE_BG_SCALE = 1.1).
Dùng: python tools/make_lane_fields.py <tên nền> ...  -> assets-src/scenes/<tên>-lanes-field.png
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIVIDERS = (667, 746)
SRC_TOP, SRC_BOTTOM = 541, 587  # dải cỏ mép trên đường


def lanes(name: str) -> Image.Image:
    p = ROOT / f"assets-src/scenes/{name}.png"
    im = Image.open(p if p.exists() else ROOT / f"public/assets/backgrounds/{name}.webp").convert("RGB").resize((1774, 887), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    out = a.copy()
    h = SRC_BOTTOM - SRC_TOP
    rng = np.random.default_rng(7)
    t = np.arange(1774)
    for k, y in enumerate(DIVIDERS):
        strip = np.roll(a[SRC_TOP:SRC_BOTTOM], 613 * (k + 1), axis=1)
        wob = sum(np.sin(t / w + rng.uniform(0, 6.3)) * s for w, s in ((90, 3), (31, 2), (9, 1.4)))
        ys = np.arange(h)[:, None]
        top, bot = 7 + wob, h - 9 + np.roll(wob, 300)
        m = np.clip((ys - top) / 4, 0, 1) * np.clip((bot - ys) / 5, 0, 1)
        y0 = y - h // 2
        # Bóng đổ nhẹ dưới bờ cỏ.
        sh = np.clip(1 - np.abs(np.arange(h) - (h - 8))[:, None] / 9, 0, 1) * 0.28
        out[y0 + 4 : y0 + 4 + h] *= (1 - sh)[..., None]
        out[y0 : y0 + h] = out[y0 : y0 + h] * (1 - m[..., None]) + strip * m[..., None]
    return Image.fromarray(out.clip(0, 255).astype("uint8"))


if __name__ == "__main__":
    for n in sys.argv[1:]:
        dst = ROOT / f"assets-src/scenes/{n.removesuffix('-field')}-lanes-field.png"
        lanes(n).save(dst)
        print(dst.name)
