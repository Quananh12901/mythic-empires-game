"""Cắt Xe Công Thành và mỏ vàng nhìn ngang (assets-src/siege/ram_mine.png, nền hồng, mỗi nửa ảnh một món).

Ghi public/assets/siege/ram.webp, public/assets/lane/gold_mine.webp và cỡ mỏ vào src/config/laneArt.json.
"""
import json

import numpy as np
from PIL import Image

from extract_civ_packs import label_cc
from extract_fort import ROOT, cutout


def main() -> None:
    sheet = np.asarray(Image.open(ROOT / "assets-src/siege/ram_mine.png").convert("RGB")).astype(float)
    W = sheet.shape[1]
    for i, (out, h) in enumerate((("siege/ram", 300), ("lane/gold_mine", 320))):
        a = np.array(cutout(sheet[:, i * W // 2 : (i + 1) * W // 2]))
        # Chỉ giữ mảng lớn nhất: bỏ dấu ngôi sao trên nền.
        lab, _ = label_cc(a[..., 3] > 40)
        n = np.bincount(lab.ravel())
        n[0] = 0
        a[lab != n.argmax()] = 0
        ys, xs = np.nonzero(a[..., 3] > 60)
        im = Image.fromarray(a[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1], "RGBA")
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
        im.save(ROOT / f"public/assets/{out}.webp", quality=90, method=6)
        print(out, im.size)
    p = ROOT / "src/config/laneArt.json"
    art = json.loads(p.read_text(encoding="utf8"))
    art["mine"] = {"w": im.width, "h": im.height, "groundFromBottom": 8}
    p.write_text(json.dumps(art, indent=2) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
