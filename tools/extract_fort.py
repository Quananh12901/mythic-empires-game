"""Cắt tranh công sự và khí tài (assets-src/fort) cho sân ba ngả (src/config/fort.ts).

- sheet.png: lưới 4x2 nền hồng, nhìn ngang như sân -> public/assets/fort/<mã>.webp và biểu tượng icon_<mã>.webp (112x112)
- yard.png: khoảng sân lát đá có tường lũy -> public/assets/fort/yard.webp, mép ngoài và mép dưới mờ dần để liền với sân
- field_valley.png, field_dark.png: nền ba ngả -> public/assets/backgrounds/{valley,dark}-lanes-field.webp

Dấu ngôi sao mờ ở góc ảnh được gỡ bằng cách tính ngược độ mờ, đo trên nền hồng phẳng của
v1/sheet_cheo.png (bộ tranh cũ nhìn chéo, giữ lại để đo dấu).
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "assets-src/fort", ROOT / "public/assets/fort"
NAMES = "arrow ballista catapult frost wall trap trebuchet mantlet".split()
HEIGHT = {"arrow": 330, "ballista": 260, "catapult": 260, "frost": 290, "wall": 280, "trap": 200, "trebuchet": 330, "mantlet": 250}
STAR = (2650, 1242, 2758, 1350)


def load(name: str) -> np.ndarray:
    return np.asarray(Image.open(SRC / f"{name}.png").convert("RGB")).astype(float)


def star_alpha(sheet: np.ndarray) -> np.ndarray:
    x0, y0, x1, y1 = STAR
    g = sheet[y0:y1, x0:x1, 1]
    a = np.clip((g - 6) / 249, 0, 1)
    a[a < 0.03] = 0
    half = a.shape[1] // 2
    a[:, :half] = a[:, ::-1][:, :half]  # nửa trái có mũi gỗ của xe đè lên nên lấy theo nửa phải
    return a


def unstar(im: np.ndarray, a: np.ndarray) -> np.ndarray:
    x0, y0, x1, y1 = STAR
    out = im.copy()
    box = out[y0:y1, x0:x1]
    out[y0:y1, x0:x1] = np.clip((box - a[..., None] * 255) / np.maximum(0.25, 1 - a[..., None]), 0, 255)
    return out


def cutout(cell: np.ndarray) -> Image.Image:
    r, g, b = cell[..., 0], cell[..., 1], cell[..., 2]
    # Độ hồng: đỏ và lam cùng cao hơn lục.
    m = np.minimum(r, b) - g
    alpha = np.clip(1 - (m - 40) / 130, 0, 1)
    spill = np.clip(m, 0, None) * (alpha < 0.999)
    fix = np.stack([r - spill, g, b - spill], -1)
    # Viền hồng còn sót quanh nét: kéo đỏ và lam xuống gần lục.
    near = np.clip(m - 12, 0, None)
    purple = (r > g + 25) & (b > g + 25)
    fix[..., 0] = np.where(purple, r - near, fix[..., 0])
    fix[..., 2] = np.where(purple, b - near, fix[..., 2])
    return Image.fromarray(np.dstack([fix.clip(0, 255), alpha * 255]).astype("uint8"), "RGBA")


def smooth(x: np.ndarray, a: float, b: float) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def yard(a: np.ndarray) -> None:
    im = np.asarray(cutout(unstar(load("yard"), a)).resize((1408, 704), Image.LANCZOS)).astype(float)[:, :1110]
    h, w = im.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(float)
    rng = np.random.default_rng(3)
    wob = np.asarray(Image.fromarray((rng.random((14, 24)) * 255).astype("uint8")).resize((w, h), Image.BICUBIC)).astype(float) / 255 - 0.5
    floor = smooth(x + wob * 170, 90, 420) * (1 - smooth(y + wob * 34, 625, 668))
    # Tường: bỏ mẩu đứng rời ở mép trái, đống gạch vỡ giữ lại làm đầu tường.
    wall = np.where(x < 182, y > 244 + np.clip(130 - x, 0, None) * 0.55 + 7 * np.sin(x / 7) + 4 * np.sin(x / 3.1), 1.0) * smooth(x, 36, 90)
    im[..., 3] *= np.where(y < 312, wall, floor * smooth(y, 312, 318) + wall * (1 - smooth(y, 312, 345)) * (1 - smooth(y, 312, 318) * floor)).clip(0, 1)
    im[..., :3] *= 1.24  # sáng cho hợp sân ban ngày; sân tối được nhân màu trong game (YARD_LIGHT)
    Image.fromarray(im.clip(0, 255).astype("uint8"), "RGBA").save(OUT / "yard.webp", quality=88, method=6)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    raw = load("sheet")
    a = star_alpha(load("v1/sheet_cheo"))
    yard(a)
    sheet = unstar(raw, a)
    H, W = sheet.shape[:2]
    for i, name in enumerate(NAMES):
        c, r = i % 4, i // 4
        im = cutout(sheet[r * H // 2 : (r + 1) * H // 2, c * W // 4 : (c + 1) * W // 4])
        al = np.asarray(im)[..., 3] > 60
        xs, ys = np.where(al.sum(0) > 3)[0], np.where(al.sum(1) > 3)[0]
        im = im.crop((max(0, xs[0] - 4), max(0, ys[0] - 4), xs[-1] + 5, ys[-1] + 5))
        k = HEIGHT[name] / im.height
        im = im.resize((round(im.width * k), HEIGHT[name]), Image.LANCZOS)
        im.save(OUT / f"{name}.webp", quality=90, method=6)
        side = max(im.size)
        sq = Image.new("RGBA", (side, side))
        sq.paste(im, ((side - im.width) // 2, side - im.height if name != "trap" else (side - im.height) // 2))
        sq.resize((112, 112), Image.LANCZOS).save(OUT / f"icon_{name}.webp", quality=88, method=6)
        print(name, im.size)
    for f in ("valley", "dark"):
        im = Image.fromarray(unstar(load(f"field_{f}"), a).astype("uint8")).resize((1774, 887), Image.LANCZOS)
        im.save(ROOT / f"public/assets/backgrounds/{f}-lanes-field.webp", quality=88, method=6)


if __name__ == "__main__":
    main()
