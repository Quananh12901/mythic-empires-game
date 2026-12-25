"""Cắt tranh hiệu ứng chiêu (lưới 2x2 nền đen) thành từng ảnh nền trong.

Chạy: python tools/cut_skill_art.py
Nguồn: assets-src/effects/chieu/*.png  ->  public/assets/hero-art/fx/<tên>.webp
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src/effects/chieu"
OUT = ROOT / "public/assets/hero-art/fx"
MAX = 640  # cạnh dài nhất của ảnh dùng trong game

# Tên bốn ô: trên trái, trên phải, dưới trái, dưới phải. None: ô không dùng.
SHEETS = {
    "vu_khi": ["horse", "halberd", None, "cauldron"],
    "linh_anh": ["water_dragon", "moon_banyan", "wheel", "fire_dragon"],
}

# Độ sáng tính là thân hình. Đồ tối không có quầng cần ngưỡng thấp, hình có quầng lửa cần ngưỡng cao.
BODY = {"cauldron": 20, "halberd": 52, "wheel": 40}


def body_mask(lum: np.ndarray, limit: int) -> np.ndarray:
    """Thân hình: chỗ đủ sáng, khép khe nhỏ rồi lấp lỗ. Quầng sáng mờ quanh hình nằm ngoài thân."""
    im = Image.fromarray(((lum > limit) * 255).astype(np.uint8))
    im = im.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    pad = Image.new("L", (im.width + 2, im.height + 2), 0)
    pad.paste(im, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)  # nền nối với mép ô
    solid = np.asarray(pad)[1:-1, 1:-1] != 128
    return np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255


def cut(cell: Image.Image, limit: int) -> Image.Image:
    cell = cell.convert("RGB").resize((800, 800), Image.LANCZOS)
    rgb = np.asarray(cell).astype(np.float32)
    lum = rgb.max(axis=2)
    core = body_mask(lum, limit)
    # Ngoài thân: độ đục theo độ sáng và trả lại màu gốc, nên quầng lửa không có viền đen.
    glow = np.clip((lum - 10) / 245, 0, 1)
    a = np.maximum(core, glow)
    pure = np.clip(rgb * 255 / np.maximum(lum[..., None], 1), 0, 255)
    color = rgb * core[..., None] + pure * (1 - core[..., None])
    im = Image.fromarray(np.dstack([color, a * 255]).astype(np.uint8), "RGBA")
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    im.thumbnail((MAX, MAX), Image.LANCZOS)
    return im


def dragon_fist() -> None:
    """Cánh tay quấn băng của Kael dạng rồng, cắt từ tranh cử động, đuôi tay mờ dần. Dùng cho mưa nắm đấm."""
    im = Image.open(ROOT / "assets-src/Kael/Kael/motionDragon_straight.png").convert("RGBA").crop((950, 826, 1092, 902))
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a[..., 3] *= np.clip(np.arange(im.width) / (im.width * 0.42), 0, 1)[None, :] ** 1.3
    Image.fromarray(a.astype(np.uint8), "RGBA").save(OUT / "dragon_fist.webp", quality=92, method=6)
    print("dragon_fist", im.size)


def mahoraga_fist() -> None:
    """Cánh tay trắng quấn băng của Mahoraga, cắt từ khung vươn tay của tấm đấm liên hoàn (nền đen). Dùng cho mưa nắm đấm."""
    im = Image.open(ROOT / "assets-src/megumi/mahoraga_combo.png").convert("RGB").crop((976, 194, 1128, 270))
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    rgb = np.asarray(im).astype(np.float32)
    # Giữ thêm một viền than quanh tay để nắm đấm trắng nổi trên nền sáng.
    core = Image.fromarray((body_mask(rgb.max(axis=2), 70) * 255).astype(np.uint8))
    a = np.asarray(core.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)
    a *= np.clip(np.arange(im.width) / (im.width * 0.42), 0, 1)[None, :] ** 1.3
    Image.fromarray(np.dstack([rgb, a]).astype(np.uint8), "RGBA").save(OUT / "mahoraga_fist.webp", quality=92, method=6)
    print("mahoraga_fist", im.size)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    dragon_fist()
    mahoraga_fist()
    for sheet, names in SHEETS.items():
        path = SRC / f"{sheet}.png"
        if not path.exists():
            print("thiếu", path)
            continue
        im = Image.open(path)
        w, h = im.width // 2, im.height // 2
        for i, name in enumerate(names):
            if not name:
                continue
            x, y = (i % 2) * w, (i // 2) * h
            cell = im.crop((x, y, x + w, y + h))
            if i == 3:  # xoá dấu sao của Gemini ở góc dưới phải
                cell.paste((0, 0, 0), (int(w * 0.84), int(h * 0.84), w, h))
            art = cut(cell, BODY.get(name, 78))
            art.save(OUT / f"{name}.webp", quality=90, method=6)
            print(name, art.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
