"""Cắt tranh hiệu ứng chiêu (lưới 2x2 nền đen) thành từng ảnh nền trong.

Chạy: python tools/cut_skill_art.py            (cắt lại hết)
      python tools/cut_skill_art.py nguu_lang  (chỉ những tấm nêu tên)
Tấm `cong_thanh` là một tranh lẻ, cắt bằng `fort_gate()`.
Nguồn: assets-src/effects/chieu/*.png  ->  public/assets/hero-art/fx/<tên>.webp
"""
import sys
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
    "nguu_lang": ["bull_charge", "bull_rear", "wolf_open", "wolf_shut"],
    "tho_trang_den": ["rabbit_up", "rabbit_down", "full_moon", "star_lamp"],
    "kiem_nguu_long": ["frost_sword", "great_sword", "bull_roar", None],
}

# Độ sáng tính là thân hình. Đồ tối không có quầng cần ngưỡng thấp, hình có quầng lửa cần ngưỡng cao.
BODY = {
    "cauldron": 20, "halberd": 52, "wheel": 40,
    # Sói đen: thân gần bằng màu nền, chỉ viền xanh là sáng.
    "wolf_open": 30, "wolf_shut": 30, "star_lamp": 40,
    # Thân sáng rực có quầng: ngưỡng thấp sẽ gom cả quầng tối thành viền sẫm khi đặt trên sân sáng.
    "bull_charge": 176, "bull_rear": 176, "bull_roar": 170, "rabbit_up": 58, "rabbit_down": 58, "full_moon": 150,
    "frost_sword": 150, "great_sword": 140,
}
# Vật xỉn màu có quầng màu tươi: phần ngả hẳn sang màu quầng chỉ là ánh sáng, không tính vào thân.
# Đèn đồng có ngọn lửa xanh; cối đá và chày gỗ của Thỏ Ngọc có quầng hồng.
GLOW = {
    "star_lamp": lambda c: c[..., 2] > c[..., 0] + 12,
    "rabbit_up": lambda c: (np.minimum(c[..., 0], c[..., 2]) > c[..., 1] * 1.05 + 1) & (c.max(axis=2) < 196),
}
GLOW["rabbit_down"] = GLOW["rabbit_up"]
# Tranh phải chung một khung với tranh khác để chuyển khung không nhảy chỗ (hai nhịp giã thuốc, hai nhịp cắn).
PAIRS = [("rabbit_up", "rabbit_down"), ("wolf_open", "wolf_shut")]


def body_mask(lum: np.ndarray, limit: int) -> np.ndarray:
    """Thân hình: chỗ đủ sáng, khép khe nhỏ rồi lấp lỗ. Quầng sáng mờ quanh hình nằm ngoài thân."""
    im = Image.fromarray(((lum > limit) * 255).astype(np.uint8))
    im = im.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    pad = Image.new("L", (im.width + 2, im.height + 2), 0)
    pad.paste(im, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)  # nền nối với mép ô
    solid = np.asarray(pad)[1:-1, 1:-1] != 128
    return np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255


def key(cell: Image.Image, name: str) -> Image.Image:
    cell = cell.convert("RGB").resize((800, 800), Image.LANCZOS)
    rgb = np.asarray(cell).astype(np.float32)
    lum = rgb.max(axis=2)
    body = np.where(GLOW[name](rgb), 0, lum) if name in GLOW else lum
    core = body_mask(body, BODY.get(name, 78))
    # Ngoài thân: độ đục theo độ sáng và trả lại màu gốc, nên quầng lửa không có viền đen.
    glow = np.clip((lum - 10) / 245, 0, 1)
    a = np.maximum(core, glow)
    pure = np.clip(rgb * 255 / np.maximum(lum[..., None], 1), 0, 255)
    color = rgb * core[..., None] + pure * (1 - core[..., None])
    return Image.fromarray(np.dstack([color, a * 255]).astype(np.uint8), "RGBA")


def bounds(im: Image.Image) -> tuple[int, int, int, int]:
    return im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()


def cut(im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    im = im.crop(box)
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


def fort_gate() -> None:
    """Cổng thành mở toang của Không Thành Kế (Gia Cát Lượng): một tranh nhìn thẳng trên nền đen, không phải lưới 2x2."""
    im = Image.open(SRC / "cong_thanh.png").convert("RGB")
    im.paste((0, 0, 0), (2110, 1540, im.width, im.height))  # dấu sao của Gemini, nằm ngoài tường
    im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    rgb = np.asarray(im).astype(np.float32)
    lum = rgb.max(axis=2)
    # Quầng của đèn lồng treo dưới mái: ngả vàng mà tối, là ánh sáng chứ không phải thân.
    halo = (rgb[..., 0] > rgb[..., 2] + 10) & (lum < 110)
    halo[int(im.height * 0.42):] = False  # dưới vọng lâu là cánh cổng gỗ, cũng ngả vàng
    core = body_mask(np.where(halo, 0, lum), 26)
    core[lum < 5] = 0  # khe hở giữa các đầu mái nhìn xuyên qua nền
    a = np.maximum(core, np.clip((lum - 10) / 245, 0, 1))
    pure = np.clip(rgb * 255 / np.maximum(lum[..., None], 1), 0, 255)
    color = rgb * core[..., None] + pure * (1 - core[..., None])
    art = Image.fromarray(np.dstack([color, a * 255]).astype(np.uint8), "RGBA")
    art = cut(art, bounds(art))
    art.save(OUT / "fort_gate.webp", quality=88, method=6)
    print("fort_gate", art.size, (OUT / "fort_gate.webp").stat().st_size // 1024, "KB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    if not only or "cong_thanh" in only:
        fort_gate()
    if not only:
        dragon_fist()
        mahoraga_fist()
    for sheet, names in SHEETS.items():
        if only and sheet not in only:
            continue
        path = SRC / f"{sheet}.png"
        if not path.exists():
            print("thiếu", path)
            continue
        im = Image.open(path)
        w, h = im.width // 2, im.height // 2
        arts = {}
        for i, name in enumerate(names):
            if not name:
                continue
            x, y = (i % 2) * w, (i // 2) * h
            cell = im.crop((x, y, x + w, y + h))
            if i == 3:  # xoá dấu sao của Gemini ở góc dưới phải
                cell.paste((0, 0, 0), (int(w * 0.84), int(h * 0.84), w, h))
            arts[name] = key(cell, name)
        boxes = {name: bounds(art) for name, art in arts.items()}
        for a, b in PAIRS:
            if a in boxes and b in boxes:
                p, q = boxes[a], boxes[b]
                boxes[a] = boxes[b] = (min(p[0], q[0]), min(p[1], q[1]), max(p[2], q[2]), max(p[3], q[3]))
        for name in arts:
            art = cut(arts[name], boxes[name])
            art.save(OUT / f"{name}.webp", quality=90, method=6)
            print(name, art.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
