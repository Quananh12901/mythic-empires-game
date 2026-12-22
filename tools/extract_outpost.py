"""Cắt tranh ba điểm tranh chấp, Trụ Hộ Thành và cờ hai bên, nền hồng.

Công trình lấy từ side_sheet.png (lưới 3x2, nhìn ngang như sân), cờ lấy từ sheet.png (lưới 4x2).

Ghi public/assets/outpost/<mã>.webp và biểu tượng icon_<mã>.webp. Ba lá cờ cắt cùng một khung,
gốc cột nằm giữa ảnh, để đổi cờ trong trận không bị xê dịch. Ô cuối (đống vàng) dính dấu của Gemini nên bỏ.
"""
import numpy as np
from PIL import Image

from extract_fort import ROOT, cutout

OUT = ROOT / "public/assets/outpost"
NAMES = "watch village camp camp_empty flag_ally flag_enemy flag_none".split()
HEIGHT = {"bastion": 520, "watch": 360, "village": 260, "camp": 270, "camp_empty": 222}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sheet = np.asarray(Image.open(ROOT / "assets-src/outpost/sheet.png").convert("RGB")).astype(float)
    H, W = sheet.shape[:2]
    side_sheet = np.asarray(Image.open(ROOT / "assets-src/outpost/side_sheet.png").convert("RGB")).astype(float)
    flags = {}
    for i, name in enumerate(["bastion", *NAMES]):
        src, n = (sheet, 4) if name.startswith("flag") else (side_sheet, 3)
        c, r = ((i - 1) % 4, 1) if n == 4 else (i % 3, i // 3)
        cut = H // 2 if n == 4 else round(H * 0.6)  # hàng trên của side_sheet lấn quá nửa ảnh
        cell = src[(0, cut)[r] : (cut, H)[r], c * W // n : (c + 1) * W // n]
        im = cutout(cell)
        if name in ("village", "camp", "camp_empty", "watch"):
            # Đất ở chân còn ám hồng: kéo đỏ và lam về mức lục cộng sắc nâu.
            f = np.asarray(im).astype(float)
            m = np.clip(np.minimum(f[..., 0] - 14, f[..., 2]) - f[..., 1], 0, None)
            f[..., 0] -= m
            f[..., 2] -= m * 1.3
            im = Image.fromarray(f.clip(0, 255).astype("uint8"), "RGBA")
        al = np.asarray(im)[..., 3] > 60
        xs, ys = np.where(al.sum(0) > 3)[0], np.where(al.sum(1) > 3)[0]
        box = (max(0, xs[0] - 4), max(0, ys[0] - 4), xs[-1] + 5, ys[-1] + 5)
        if name.startswith("flag"):
            base = np.where(al[int(ys[-1] - 40) : ys[-1]].any(0))[0]
            flags[name] = (im, (base[0] + base[-1]) // 2, box)
            continue
        im = im.crop(box)
        im = im.resize((round(im.width * HEIGHT[name] / im.height), HEIGHT[name]), Image.LANCZOS)
        im.save(ROOT / "public/assets/siege/bastion.webp" if name == "bastion" else OUT / f"{name}.webp", quality=90, method=6)
        print(name, im.size)
        if name not in ("camp_empty", "bastion"):
            side = max(im.size)
            sq = Image.new("RGBA", (side, side))
            sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
            sq.resize((96, 96), Image.LANCZOS).save(OUT / f"icon_{name}.webp", quality=88, method=6)
    half = max(max(cx - b[0], b[2] - cx) for _, cx, b in flags.values())
    top, bottom = min(b[1] for *_, b in flags.values()), max(b[3] for *_, b in flags.values())
    for name, (im, cx, _) in flags.items():
        im = im.crop((cx - half, top, cx + half, bottom))
        im = im.resize((round(im.width * 280 / im.height), 280), Image.LANCZOS)
        im.save(OUT / f"{name}.webp", quality=90, method=6)
        print(name, im.size)


if __name__ == "__main__":
    main()
