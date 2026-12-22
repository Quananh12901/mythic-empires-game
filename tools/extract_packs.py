"""
Cắt tranh hai dòng quái Chương 5 (Băng Giá) và Chương 6 (Lăng Mộ Sa Mạc) do Gemini vẽ.

Nguồn: assets-src/enemies/frost|tomb/
- <mã quái>.png: 8 tư thế 4 × 2 trên nền đen, lề phải và dưới để trống cho dấu ngôi sao.
  -> public/assets/hero-art/units/<mã quái>.webp, ô 256 (quái thường) hoặc 300 (boss). Chân đặt ở đáy ô trừ
  FOOT, thân canh giữa theo trọng tâm.
- <mã boss>_vfx_<kỹ năng>.png: 16 khung 4 × 4 nền đen, vẽ bằng chế độ Screen.
  -> public/assets/enemies/<dòng>/<mã boss>/vfx_<kỹ năng>.webp, 1024 × 1024.

Chạy: npm run packs            (mọi tấm)
      npm run packs -- yeti    (một quái, kèm hiệu ứng của nó)
Đặt PACKS_PREVIEW=<thư mục> để xuất ảnh kiểm tra trên nền xám.
"""

from __future__ import annotations

import glob
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cut_gemini_heroes import key_black, label, scaled  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets-src", "enemies")
OUT = os.path.join(ROOT, "public", "assets")

BOSSES = {"frostQueen", "pharaoh"}
# Tinh linh và Nữ Hoàng có quầng phép: màu lam tối chuyển thành trong mờ.
MAGIC = {"iceSprite", "frostQueen"}
FOOT = 14
# Chiều cao tư thế đứng trong ô, khớp artHeight ở src/config/forest.ts (để trống thì theo cỡ ô).
HEIGHT = {"snowWolf": 170, "scarab": 130, "scorpion": 170}
# Vùng bên trong vòng phép của tư thế giơ hai tay, tính theo điểm ảnh của tấm gốc.
RINGS = {"frostQueen": (1320, 640, 1770, 850)}
# Quầng sáng vàng, lục tắt vào nền đen.
GLOWING = {"pharaoh", "scorpion"}
PITS = {"pharaoh": [(1290, 627, 1780, 850), (786, 794, 1290, 982), (2186, 940, 2520, 1210)]}
# Tấm mẫu 1600 × 900 đặt phần tranh 1420 × 710 ở (20, 20).
LEFT, TOP, CW, CH = 20 / 1600, 20 / 900, 355 / 1600, 355 / 900


def open_ring(src: Image.Image, im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Nền đen bị vòng phép bao kín (không nối ra mép tấm): trong khung `box`, độ mờ đi theo độ sáng."""
    x0, y0, x1, y1 = box
    out = np.asarray(im).copy()
    part = np.asarray(src)[y0:y1, x0:x1].astype(np.float32)
    lum = part.max(axis=2)
    glow = np.clip((lum - 12) / 78, 0, 1)
    cell = out[y0:y1, x0:x1]
    dim = lum < 90
    cell[..., 3] = np.where(dim, np.minimum(cell[..., 3], glow * 255), cell[..., 3])
    color = np.clip(part / np.maximum(glow, 0.15)[..., None], 0, 255)
    cell[..., :3] = np.where(dim[..., None], color, cell[..., :3])
    return Image.fromarray(out, "RGBA")


def soften_glow(src: Image.Image, im: Image.Image, pits: list[tuple[int, int, int, int]]) -> Image.Image:
    """
    Quầng sáng vàng hoặc lục tắt dần vào nền đen: chuyển thành trong mờ để không để lại viền đen.
    Quầng thì trơn, còn giáp và vỏ có hoa văn, nên chỉ loang từ nền qua những điểm trơn và chưa quá sáng.
    """
    rgb = np.asarray(src).astype(np.float32)
    top = Image.fromarray(rgb.max(axis=2).astype(np.uint8))
    lum = np.asarray(top).astype(np.float32)
    span = np.asarray(top.filter(ImageFilter.MaxFilter(5))).astype(np.float32) - np.asarray(top.filter(ImageFilter.MinFilter(5)))
    out = np.asarray(im).copy()
    empty = out[..., 3] == 0
    # `pits`: khung chứa nền đen bị quầng sáng bao kín, không nối ra mép tấm
    core = np.asarray(top.filter(ImageFilter.MaxFilter(9))) < 34
    for x0, y0, x1, y1 in pits:
        empty[y0:y1, x0:x1] |= core[y0:y1, x0:x1]
    smooth = (span < 26) & (lum < 175)
    lab, n = label(smooth | empty)
    seen = np.zeros(n + 1, bool)
    seen[np.unique(lab[empty])] = True
    seen[0] = False
    halo = seen[lab]
    wide = np.asarray(Image.fromarray((halo * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
    halo |= wide & (lum < 110)
    alpha = np.clip((lum - 8) / 150, 0, 1)
    out[..., 3] = np.where(halo, np.minimum(out[..., 3], alpha * 255), out[..., 3])
    color = np.clip(rgb / np.maximum(alpha, 0.1)[..., None], 0, 255)
    out[..., :3] = np.where(halo[..., None], color, out[..., :3])
    return Image.fromarray(out, "RGBA")


def cut_gaps(im: Image.Image) -> Image.Image:
    """Quầng sáng của gậy phép nối các tư thế thành một mảng: cắt theo khe mờ nhất gần ranh giới ô."""
    a = np.asarray(im).copy()
    al = a[..., 3].astype(np.float32)
    h, w = al.shape
    near = int(w * 0.03)
    mid = int((TOP + CH) * h)
    y = mid - near + int(al[mid - near : mid + near].sum(1).argmin())
    a[y - 4 : y + 4, :, 3] = 0
    for r0, r1 in ((0, y), (y, h)):
        for c in range(1, 4):
            x = int((LEFT + CW * c) * w)
            g = x - near + int(al[r0:r1, x - near : x + near].sum(0).argmin())
            a[r0:r1, g - 4 : g + 4, 3] = 0
    return Image.fromarray(a, "RGBA")


def poses(im: Image.Image) -> list[Image.Image]:
    """Mỗi mảng hình thuộc trọn về ô chứa tâm của nó, nên vũ khí hay đuôi lấn sang ô bên vẫn đủ."""
    w, h = im.size
    s = 4
    small = np.asarray(im.getchannel("A").resize((w // s, h // s), Image.BOX)) > 10
    lab, n = label(small)
    owner = np.full(n + 1, -1)
    ys, xs = np.nonzero(small)
    ids = lab[ys, xs]
    count = np.bincount(ids, minlength=n + 1)
    cx = np.bincount(ids, xs, minlength=n + 1) / np.maximum(count, 1) * s / w
    cy = np.bincount(ids, ys, minlength=n + 1) / np.maximum(count, 1) * s / h
    for i in range(1, n + 1):
        # dấu ngôi sao nằm ngoài vùng tranh
        if count[i] < 4 or cx[i] > LEFT + CW * 4 + 0.01 or cy[i] > TOP + CH * 2 + 0.03:
            continue
        owner[i] = min(3, max(0, int((cx[i] - LEFT) / CW))) + 4 * min(1, max(0, int((cy[i] - TOP) / CH)))
    full = np.asarray(im)
    out = []
    for k in range(8):
        m = Image.fromarray(((owner[lab] == k) * 255).astype(np.uint8)).resize((w // s * s, h // s * s), Image.BILINEAR)
        mask = np.zeros((h, w), np.float32)
        a = np.asarray(m, np.float32) / 255
        mask[: a.shape[0], : a.shape[1]] = np.clip(a * 2.5, 0, 1)
        cell = full.copy()
        cell[..., 3] = (cell[..., 3] * mask).astype(np.uint8)
        out.append(Image.fromarray(cell, "RGBA"))
    return out


def body(im: Image.Image) -> tuple[int, int, int, int, float]:
    """Khung bao phần đặc và trọng tâm ngang."""
    a = np.asarray(im.getchannel("A")).astype(np.float32)
    solid = a > 150
    rows = np.nonzero(solid.sum(1) > 6)[0]
    cols = np.nonzero(solid.sum(0) > 6)[0]
    return cols[0], rows[0], cols[-1] + 1, rows[-1] + 1, float((solid.sum(0) * np.arange(a.shape[1])).sum() / solid.sum())


def unit(path: str, name: str, preview: str | None) -> None:
    boss = name in BOSSES
    size = 300 if boss else 256
    want = HEIGHT.get(name, 232 if boss else 181)
    src = Image.open(path).convert("RGB")
    keyed = key_black(src, name in MAGIC)
    if name in RINGS:
        keyed = open_ring(src, keyed, RINGS[name])
    if name in GLOWING:
        keyed = soften_glow(src, keyed, PITS.get(name, []))
    if name == "pharaoh":
        keyed = cut_gaps(keyed)
    cells = poses(keyed)
    x0, y0, x1, y1, _ = body(cells[0])
    k = want / (y1 - y0)
    # tư thế rộng nhất hoặc cao nhất vẫn phải lọt ô: thu riêng tư thế đó, tối đa 25%
    sheet = Image.new("RGBA", (size * 4, size * 2))
    for i, c in enumerate(cells):
        bx0, by0, bx1, by1, mx = body(c)
        fit = min(k, (size - 8) / (bx1 - bx0), (size - FOOT - 4) / (by1 - by0))
        if fit < k * 0.999:
            print(f"  {name} tư thế {i}: thu còn {fit / k:.0%}")
        im = scaled(c, round(c.width * fit), round(c.height * fit))
        # canh theo trọng tâm, rồi đẩy vào trong nếu tràn mép ô
        ox = size / 2 - mx * fit
        ox = max(4 - bx0 * fit, min(size - 4 - bx1 * fit, ox))
        cell = Image.new("RGBA", (size, size))
        cell.paste(im, (round(ox), round(size - FOOT - by1 * fit)))
        sheet.paste(cell, (i % 4 * size, i // 4 * size))
    out = os.path.join(OUT, "hero-art", "units", f"{name}.webp")
    sheet.save(out, "WEBP", quality=88, method=6, alpha_quality=90)
    print(f"  {name}.webp {sheet.width}×{sheet.height} {os.path.getsize(out) // 1024} KB")
    if preview:
        bg = Image.new("RGB", sheet.size, (112, 118, 112))
        bg.paste(sheet, (0, 0), sheet)
        bg.save(os.path.join(preview, f"{name}.png"))


def vfx(path: str, pack: str, name: str, sid: str, preview: str | None) -> None:
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    h, w = rgb.shape[:2]
    side = 256
    out = np.zeros((side * 4, side * 4, 3), np.uint8)
    yy, xx = np.mgrid[0:side, 0:side]
    d = np.minimum(np.minimum(xx, side - 1 - xx), np.minimum(yy, side - 1 - yy))
    fade = np.clip(d / 22, 0, 1)[..., None] ** 1.5
    for i in range(16):
        # Khung cuối mang dấu ngôi sao: dùng lại khung trước, làm mờ bớt.
        r, c = divmod(min(i, 14), 4)
        cell = rgb[round(r * h / 4) : round((r + 1) * h / 4), round(c * w / 4) : round((c + 1) * w / 4)]
        im = np.asarray(Image.fromarray(np.clip(cell - 6, 0, 255).astype(np.uint8)).resize((side, side), Image.LANCZOS))
        r, c = divmod(i, 4)
        out[r * side : (r + 1) * side, c * side : (c + 1) * side] = (im * fade * (0.45 if i == 15 else 1)).astype(np.uint8)
    folder = os.path.join(OUT, "enemies", pack, name)
    os.makedirs(folder, exist_ok=True)
    dst = os.path.join(folder, f"vfx_{sid}.webp")
    Image.fromarray(out).save(dst, "WEBP", quality=86, method=6)
    print(f"  {name}/vfx_{sid}.webp {os.path.getsize(dst) // 1024} KB")
    if preview:
        Image.fromarray(out).save(os.path.join(preview, f"{name}_{sid}.png"))


def run(job: tuple) -> None:
    kind, *args = job
    (vfx if kind == "vfx" else unit)(*args)


def main() -> None:
    preview = os.environ.get("PACKS_PREVIEW")
    only = set(sys.argv[1:])
    jobs = []
    for pack in ("frost", "tomb"):
        for path in sorted(glob.glob(os.path.join(SRC, pack, "*.png"))):
            name, _, sid = os.path.basename(path)[:-4].partition("_vfx_")
            if only and name not in only:
                continue
            if sid:
                jobs.append(("vfx", path, pack, name, sid, preview))
            else:
                jobs.append(("unit", path, name, preview))
    with Pool(min(4, max(1, len(jobs)))) as pool:
        pool.map(run, jobs, chunksize=1)


if __name__ == "__main__":
    main()
