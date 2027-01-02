"""Cắt tranh hiệu ứng chiêu (lưới 2x2 nền đen) thành từng ảnh nền trong.

Chạy: python tools/cut_skill_art.py            (cắt lại hết)
      python tools/cut_skill_art.py nguu_lang  (chỉ những tấm nêu tên)
Tấm `cong_thanh` là một tranh lẻ, cắt bằng `fort_gate()`. Tấm `kael_phaptuong` (pháp tướng lửa, bốn dáng) cắt bằng `fire_giant()`.
Tấm `kael_no_lua` (bụi lửa phụt lên và vòng lửa nằm trên đất) cắt bằng `fire_blast()`.
Tấm `kael_rong_lua` (đầu rồng há miệng, ngậm miệng, khúc thân) cắt bằng `fire_dragon()`.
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


# Pháp tướng lửa của Kael. Chỗ thắt lưng (nơi thân tan thành lửa) của từng dáng trên tranh gốc 2336x1752: bốn khung đặt chồng lên nhau ở đó.
GIANT_WAIST = [(550, 500), (1690, 500), (442, 1356), (1744, 1356)]
GIANT_LEFT, GIANT_RIGHT, GIANT_UP, GIANT_DOWN = 500, 530, 480, 300
GIANT_SCALE = 0.66
# Ngưỡng sáng tính là thân. Cao quá thì thủng lỗ ở mảng da tối, thấp quá thì quầng lửa quanh người thành viền nâu.
GIANT_BODY = [125, 125, 125, 88]


def fire_cut(im: Image.Image, limit: int, hollow: bool = False) -> np.ndarray:
    """Tách hình bằng lửa khỏi nền đen: thân đục, ngọn lửa và quầng sáng trong dần theo độ sáng. `hollow`: hình rỗng giữa, không lấp phần ruột."""
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    lum = rgb.max(axis=2)
    core = np.clip((lum - limit * 0.7) / (limit * 0.3), 0, 1) if hollow else body_mask(lum, limit)
    a = np.maximum(core, np.clip((lum - 8) / 200, 0, 1))
    pure = np.clip(rgb * 255 / np.maximum(lum[..., None], 1), 0, 255)
    return np.dstack([rgb * core[..., None] + pure * (1 - core[..., None]), a * 255])


def fire_giant() -> None:
    """Bốn dáng của pháp tướng lửa xếp 2x2 chung một khung: thủ thế, đấm tay xa, đấm tay gần, kéo tay lấy đà. Kèm nắm đấm lửa rời."""
    im = Image.open(SRC / "kael_phaptuong.png").convert("RGB")
    im.paste((0, 0, 0), (2150, 1560, im.width, im.height))  # dấu sao của Gemini
    w, h = GIANT_LEFT + GIANT_RIGHT, GIANT_UP + GIANT_DOWN
    fw, fh = round(w * GIANT_SCALE), round(h * GIANT_SCALE)
    sheet = Image.new("RGBA", (fw * 2, fh * 2))
    for i, (x, y) in enumerate(GIANT_WAIST):
        cx, cy = (i % 2) * 1168, (i // 2) * 876
        cell = Image.new("RGB", (w, h))
        src = (max(cx, x - GIANT_LEFT), max(cy, y - GIANT_UP), min(cx + 1168, x + GIANT_RIGHT), min(cy + 876, y + GIANT_DOWN))
        cell.paste(im.crop(src), (src[0] - x + GIANT_LEFT, src[1] - y + GIANT_UP))
        a = fire_cut(cell, GIANT_BODY[i])
        # Mép khung mờ đi để ngọn lửa không bị cắt ngang.
        edge = np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]), np.minimum(np.arange(w), np.arange(w)[::-1]))
        a[..., 3] *= np.clip(edge / 26, 0, 1)
        sheet.paste(Image.fromarray(a.astype(np.uint8), "RGBA").resize((fw, fh), Image.LANCZOS), ((i % 2) * fw, (i // 2) * fh))
    sheet.save(OUT / "fire_giant.webp", quality=88, method=6)
    print("fire_giant", sheet.size, "khung", (fw, fh), "thắt lưng", (round(GIANT_LEFT * GIANT_SCALE), round(GIANT_UP * GIANT_SCALE)), (OUT / "fire_giant.webp").stat().st_size // 1024, "KB")
    # Nắm đấm: cẳng tay quấn băng của dáng thứ ba, xoay cho nằm ngang, đuôi tay mờ dần.
    arm = im.crop((560, 1120, 1040, 1540)).rotate(27, resample=Image.BICUBIC, center=(240, 210))
    a = fire_cut(arm.crop((70, 84, 440, 314)), 125)
    ax = np.clip(np.arange(a.shape[1]) / (a.shape[1] * 0.5), 0, 1) ** 1.4
    ay = np.clip(np.minimum(np.arange(a.shape[0]), np.arange(a.shape[0])[::-1]) / 34, 0, 1)
    a[..., 3] *= ax[None, :] * ay[:, None]
    fist = Image.fromarray(a.astype(np.uint8), "RGBA")
    fist.save(OUT / "fire_fist.webp", quality=90, method=6)
    print("fire_fist", fist.size, (OUT / "fire_fist.webp").stat().st_size // 1024, "KB")


# Bụi lửa và vòng lửa trên tranh gốc 2720x1530: khung cắt, chỗ làm mốc (chân bụi lửa, tâm vòng lửa), tỉ lệ thu nhỏ.
BLAST = {"fire_burst": ((100, 262, 1292, 1152), (696, 1140), 0.5), "fire_ring": ((1366, 440, 2646, 1190), (1996, 895), 0.6)}


def fire_blast() -> None:
    im = Image.open(SRC / "kael_no_lua.png").convert("RGB")
    for name, (box, mark, k) in BLAST.items():
        a = fire_cut(im.crop(box), 125, hollow=name == "fire_ring")
        h, w = a.shape[:2]
        # Mép khung mờ đi. Chân bụi lửa chỉ làm mềm vài dòng cuối, kẻo thành một đường kẻ thẳng trên đất.
        side = np.minimum(np.arange(w), np.arange(w)[::-1]) / 26
        down = np.arange(h)[::-1] / (14 if name == "fire_burst" else 26)
        a[..., 3] *= np.clip(np.minimum.outer(np.minimum(np.arange(h) / 26, down), side), 0, 1)
        art = Image.fromarray(a.astype(np.uint8), "RGBA").resize((round(w * k), round(h * k)), Image.LANCZOS)
        art.save(OUT / f"{name}.webp", quality=88, method=6)
        print(name, art.size, "mốc", (round((mark[0] - box[0]) * k), round((mark[1] - box[1]) * k)), (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


# Rồng lửa trên tranh gốc 2720x1530. Hai đầu cắt cùng khung, khớp nhau ở cổ. `DRAGON_NECK`: chỗ cổ nối vào thân, px của khung cắt.
DRAGON_HEADS = {"dragon_open": (80, 60, 1310, 990), "dragon_shut": (1390, 68, 2620, 998)}
DRAGON_NECK = (342, 584)
# Khúc thân: từ đầu một vảy bụng tới đầu vảy bụng khác, để nối tiếp nhau không lộ vết. `MID`: giữa thân, `HALF`: nửa bề dày thân, `FIN`: lửa trên lưng.
DRAGON_BODY = (435, 2263)
DRAGON_MID, DRAGON_HALF, DRAGON_FIN = 1297, 132, 175
DRAGON_PLATE = 102


def fire_dragon() -> None:
    im = Image.open(SRC / "kael_rong_lua.png").convert("RGB")
    for name, box in DRAGON_HEADS.items():
        a = fire_cut(im.crop(box), 84)
        h, w = a.shape[:2]
        edge = np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]), np.full(w, 1e9))
        edge = np.minimum(edge, np.minimum(np.arange(w), np.arange(w)[::-1])[None, :])
        a[..., 3] *= np.clip(edge / 24, 0, 1)
        art = Image.fromarray(a.astype(np.uint8), "RGBA").resize((round(w * 0.5), round(h * 0.5)), Image.LANCZOS)
        art.save(OUT / f"{name}.webp", quality=90, method=6)
        print(name, art.size, "cổ", (DRAGON_NECK[0] / w, DRAGON_NECK[1] / h), (OUT / f"{name}.webp").stat().st_size // 1024, "KB")
    # Thân: lật ngang cho vảy và lửa xuôi về đuôi (đuôi bên trái, đầu bên phải), nối hai khúc, rồi thon dần.
    x0, x1 = DRAGON_BODY
    top = DRAGON_MID - DRAGON_HALF - DRAGON_FIN
    strip = im.crop((x0, top, x1, DRAGON_MID + DRAGON_HALF + 10)).transpose(Image.FLIP_LEFT_RIGHT)
    a = fire_cut(strip, 70)
    # Ruột thân không có lỗ: vảy tối vẫn là thân.
    solid = slice(DRAGON_FIN + 4, DRAGON_FIN + 2 * DRAGON_HALF - 2)
    rgb = np.asarray(strip).astype(np.float32)
    a[solid, :, :3], a[solid, :, 3] = rgb[solid], 255
    n, lap = a.shape[1], DRAGON_PLATE
    long = np.zeros((a.shape[0], 2 * n - lap, 4), np.float32)
    k = np.linspace(0, 1, lap)[None, :, None]
    long[:, :n - lap], long[:, n:] = a[:, :n - lap], a[:, lap:]
    long[:, n - lap:n] = a[:, n - lap:] * (1 - k) + a[:, :lap] * k
    W, H = 1400, 256
    zoom = H / (2 * (DRAGON_HALF + DRAGON_FIN))
    need = round(W / zoom)
    long = long[:, long.shape[1] - need:]
    flat = np.asarray(Image.fromarray(long.clip(0, 255).astype(np.uint8), "RGBA").resize((W, round(long.shape[0] * zoom)), Image.LANCZOS)).astype(np.float32)
    flat[..., :3] *= flat[..., 3:] / 255
    half, fin, mid = DRAGON_HALF * zoom, DRAGON_FIN * zoom, H / 2
    out = np.zeros((H, W, 4), np.float32)
    ys = np.arange(H)
    for x in range(W):
        t = min(1.0, x / (W * 0.62))
        body = 0.1 + 0.9 * t ** 0.8
        fins = max(body, 0.42)
        y = np.where(ys < mid - half * body, fin - (mid - half * body - ys) / fins, fin + half + (ys - mid) / body)
        lo = np.floor(y).astype(int)
        f = (y - lo)[:, None]
        ok = (lo >= 0) & (lo + 1 < flat.shape[0])
        out[ok, x] = flat[lo[ok], x] * (1 - f[ok]) + flat[lo[ok] + 1, x] * f[ok]
    fade = np.clip(np.arange(W) / 90, 0, 1)
    out *= fade[None, :, None]
    al = np.maximum(out[..., 3:], 1e-3)
    out[..., :3] = np.clip(out[..., :3] * 255 / al, 0, 255)
    Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA").save(OUT / "dragon_body.webp", quality=90, method=6)
    print("dragon_body", (W, H), (OUT / "dragon_body.webp").stat().st_size // 1024, "KB")


def kael_icons() -> None:
    """Hai biểu tượng vẽ thêm cho Kael, chung một tranh ngang: Bão Quyền bên trái, Pháp Tướng Quyền bên phải."""
    im = Image.open(ROOT / "assets-src/heroes/icons/kael_bao_phap.png").convert("RGB")
    k = im.width / 2720
    box = lambda *v: tuple(round(x * k) for x in v)
    # Dấu sao của Gemini ở góc phải: lấy mảng đất bên cạnh đắp lên, mép mờ dần.
    patch = im.crop(box(2440, 1352, 2550, 1462))
    soft = Image.new("L", patch.size, 0)
    ImageDraw.Draw(soft).ellipse((6, 6, patch.width - 6, patch.height - 6), fill=255)
    im.paste(patch, box(2543, 1352, 0, 0)[:2], soft.filter(ImageFilter.GaussianBlur(7)))
    for name, x, y, side in (("baoquyen", 4, 96, 1330), ("phaptuongquyen", 1384, 128, 1330)):
        im.crop(box(x, y, x + side, y + side)).resize((144, 144), Image.LANCZOS).save(ROOT / f"public/assets/heroes/kael/skill_{name}.webp", quality=90, method=6)
        print("skill", name)


def charge_icon() -> None:
    """Biểu tượng tù và của nút Xung phong: assets-src/ui/charge.png (vuông 2048) -> public/assets/ui/charge.webp."""
    im = Image.open(ROOT / "assets-src/ui/charge.png").convert("RGB")
    # Dấu sao của Gemini nằm trên nền tối ở góc dưới phải: lấy mảng nền ngay trên nó đắp lên, mép mờ dần.
    patch = im.crop((1866, 1726, 2006, 1866))
    soft = Image.new("L", patch.size, 0)
    ImageDraw.Draw(soft).ellipse((8, 8, patch.width - 8, patch.height - 8), fill=255)
    im.paste(patch, (1866, 1866), soft.filter(ImageFilter.GaussianBlur(8)))
    im.crop((20, 10, 2028, 2018)).resize((160, 160), Image.LANCZOS).save(ROOT / "public/assets/ui/charge.webp", quality=90, method=6)
    print("charge")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    if not only or "kael_icons" in only:
        kael_icons()
    if not only or "charge" in only:
        charge_icon()
    if not only or "cong_thanh" in only:
        fort_gate()
    if not only or "kael_phaptuong" in only:
        fire_giant()
    if not only or "kael_no_lua" in only:
        fire_blast()
    if not only or "kael_rong_lua" in only:
        fire_dragon()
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
