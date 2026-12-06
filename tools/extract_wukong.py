"""
Cắt các tấm sprite Tôn Ngộ Không (assets-src/heroes/wukong_tier<bậc>.png hoặc .webp) thành từng khung WebP.

Mỗi bậc một tấm, cùng bố cục: lưới 4 cột × 6 hàng, nền đã trong suốt. Tấm chuẩn 1024 × 1536 (ô 256 × 256).
Tấm nhỏ hơn (ví dụ 750 × 1125) được phóng lên cỡ chuẩn trước khi cắt, để mọi bậc dùng chung một tỉ lệ
và chân đứng cùng mặt đất. Khung của bậc n ghi vào public/assets/heroes/wukong/t<n>/.
Hàng: 0 đứng chờ, 1 chạy, 2 Cân Đẩu Vân, 3 đánh thường, 4 xoay gậy, 5 Đại Náo Thiên Cung.

Cách làm:
- Bỏ điểm gần như trong suốt (alpha <= 8), đó là nhiễu nền còn sót.
- Tóc, đuôi và hiệu ứng của nhân vật hay lấn sang ô bên cạnh, nên không cắt cứng theo lưới.
  Gán nhãn vùng liền (alpha > 24), mỗi vùng thuộc về ô chứa phần lớn của nó. Ví dụ cây gậy khổng lồ
  của khung Đại Náo vượt lên ô xoay gậy phía trên nhưng vẫn thuộc khung Đại Náo. Riêng hai khung cạnh
  nhau trong cùng hàng được vẽ sát mép (mây chạm nhau ở đường biên cột), nên chia theo đường biên cột.
- Điểm mờ (alpha 9 đến 24) theo vùng liền gần nhất trong bán kính SOFT_RADIUS, còn lại bỏ.
- Không co giãn: mọi khung giữ nguyên độ phân giải gốc, cùng một tỉ lệ.
- Điểm neo:
  * ngang: trung vị cột của thân (điểm đặc, không quá sáng để bỏ hiệu ứng) trên cả hàng,
    dùng chung cho cả hàng để thân không trôi ngang giữa các khung;
  * dọc: khung chạm đất lấy đáy chân của chính nó; khung đang bay lấy mặt đất chung của hàng,
    để giữ đúng độ cao người vẽ đã đặt.
- Xuất thêm ảnh đại diện và biểu tượng kỹ năng tạm cắt từ chính các khung.

Chạy: python tools/extract_wukong.py [bậc ...]   (đặt WUKONG_PREVIEW=<thư mục> để xuất ảnh kiểm tra)
"""

from __future__ import annotations

import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIRS = [os.path.join(ROOT, "assets-src", "heroes"), os.path.join(ROOT, "assets-src")]
SRC_EXTS = (".png", ".webp")
TIERS = [1, 2, 3, 4, 5]
# biểu tượng kỹ năng cắt từ bậc này
ICON_TIER = 3
OUT_DIR = os.path.join(ROOT, "public", "assets", "heroes", "wukong")
META_OUT = os.path.join(ROOT, "src", "config", "wukongFrames.json")

CELL = 256
COLS, ROWS = 4, 6
NOISE_ALPHA = 8
STRONG_ALPHA = 24
SOFT_RADIUS = 10
# phần của một vùng nằm trong ô bên cạnh (cùng hàng) phải lớn hơn chừng này mới tách sang ô đó
SPLIT_MIN_PX = 3000

ROW_NAMES = ["idle", "run", "cloud", "attack", "spin", "ultimate"]

# Khung chạm đất (đáy chân là mặt đất). Khung còn lại đang bay hoặc ngồi trên mây.
GROUNDED = {
    "idle": [0, 1, 2, 3],
    "run": [0, 3],
    "cloud": [],
    "attack": [0, 1, 2, 3],
    "spin": [3],
    "ultimate": [0, 1, 3],
}

# Ảnh tạm cắt từ khung: (tên, khung, hộp cắt tương đối trong ô gốc x0, y0, x1, y1).
PORTRAIT = ("idle3", (70, 20, 250, 200))
SKILL_ICONS = [
    ("skill_thanhau", "attack2", (40, 30, 256, 246)),
    ("skill_candau", "cloud3", (10, 20, 246, 256)),
    ("skill_hoanhan", "idle3", (110, 30, 230, 150)),
    ("skill_bienhoa", "spin2", (0, 0, 256, 256)),
    ("skill_phanthan", "ultimate1", (0, 0, 256, 256)),
    ("skill_dainao", "ultimate2", (0, 0, 256, 256)),
]


def find_src(tier: int) -> str | None:
    for d in SRC_DIRS:
        for ext in SRC_EXTS:
            p = os.path.join(d, f"wukong_tier{tier}{ext}")
            if os.path.exists(p):
                return p
    return None


def load_sheet(src: str) -> np.ndarray:
    """Đọc tấm và đưa về cỡ chuẩn. Phóng bằng alpha nhân trước để viền không bị quầng màu nền."""
    im = Image.open(src).convert("RGBA")
    want = (COLS * CELL, ROWS * CELL)
    if im.size != want:
        if abs(im.size[0] / im.size[1] - want[0] / want[1]) > 0.01:
            sys.exit(f"{src}: tỉ lệ {im.size} không đúng lưới {COLS}x{ROWS}")
        print(f"  phóng {im.size[0]}x{im.size[1]} lên {want[0]}x{want[1]}")
        im = im.convert("RGBa").resize(want, Image.LANCZOS).convert("RGBA")
    return np.array(im).astype(np.int32)


def label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """Gán nhãn vùng liền 4 hướng (không cần SciPy)."""
    H, W = mask.shape
    lab = np.zeros((H, W), np.int32)
    n = 0
    for y0 in range(H):
        xs = np.nonzero(mask[y0] & (lab[y0] == 0))[0]
        for x0 in xs:
            if lab[y0, x0]:
                continue
            n += 1
            lab[y0, x0] = n
            q = deque([(y0, x0)])
            while q:
                y, x = q.popleft()
                for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
    return lab, n


def assign_cells(alpha: np.ndarray) -> np.ndarray:
    """Trả về bản đồ ô (0..23) cho mỗi điểm thuộc nhân vật, -1 nếu bỏ."""
    H, W = alpha.shape
    strong = alpha > STRONG_ALPHA
    lab, n = label(strong)
    yy, xx = np.indices((H, W))
    cell_of_px = (yy // CELL) * COLS + (xx // CELL)
    owner = np.full((H, W), -1, np.int32)
    flat_lab = lab.ravel()
    flat_cell = cell_of_px.ravel()
    sel = flat_lab > 0
    counts = np.zeros((n + 1, COLS * ROWS), np.int64)
    np.add.at(counts, (flat_lab[sel], flat_cell[sel]), 1)
    comp_cell = np.argmax(counts, axis=1).astype(np.int32)
    o = owner.ravel()
    o[sel] = comp_cell[flat_lab[sel]]
    # Hai khung cạnh nhau trong cùng hàng được vẽ sát mép, mây của chúng chạm nhau ở đường biên cột:
    # phần nằm trong ô cùng hàng thuộc về ô đó. Phần tràn sang hàng trên hoặc dưới (tóc, gậy) vẫn theo ô chính.
    # Chỉ chia khi phần nằm trong ô bên cạnh đủ lớn (mây chạm nhau). Mảnh nhỏ vắt qua đường biên
    # (vạt áo, đầu vệt gậy) vẫn thuộc khung chứa phần lớn của nó, để không thành mảnh rời ở mép khung kia.
    same_row = sel & (flat_cell // COLS == comp_cell[flat_lab] // COLS)
    big_part = counts[flat_lab, flat_cell] >= SPLIT_MIN_PX
    for L, Y in sorted({(int(a), int(b)) for a, b in zip(flat_lab[same_row], flat_cell[same_row]) if b != comp_cell[a]}):
        n_px = int(counts[L, Y])
        print(f"    vùng {L} (ô {comp_cell[L]}) lấn sang ô {Y}: {n_px} điểm, {'chia' if n_px >= SPLIT_MIN_PX else 'giữ theo ô chính'}")
    same_row &= big_part
    o[same_row] = flat_cell[same_row]
    owner = o.reshape(H, W)
    # điểm mờ: lan nhãn ô từ điểm đặc ra tối đa SOFT_RADIUS điểm ảnh
    soft = (alpha > NOISE_ALPHA) & (owner < 0)
    cur = owner.copy()
    for _ in range(SOFT_RADIUS):
        grown = cur.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.full_like(cur, -1)
            ys = slice(max(dy, 0), H + min(dy, 0))
            yd = slice(max(-dy, 0), H + min(-dy, 0))
            xs = slice(max(dx, 0), W + min(dx, 0))
            xd = slice(max(-dx, 0), W + min(-dx, 0))
            sh[ys, xs] = cur[yd, xd]
            take = (grown < 0) & (sh >= 0) & soft
            grown[take] = sh[take]
        cur = grown
    return cur


def feather_cut_edges(rgba: np.ndarray, ox: int, oy: int, width: int = 12, min_hits: int = 15) -> list[str]:
    """Tranh gốc có chỗ mây bị cắt thẳng ở mép ô. Xét bốn đường biên của ô (toạ độ trong ô 0 và CELL):
    nếu sát đường biên phía trong có nhiều điểm đặc mà phía ngoài gần như trống, đó là vết cắt, làm mờ
    dần alpha trong `width` điểm ảnh vào phía trong. Thân nhân vật nằm trong ô nên không bị ảnh hưởng."""
    h, w = rgba.shape[:2]
    a = rgba[..., 3].astype(np.float32)
    ramp = (np.arange(width) + 0.5) / width
    sides = []
    # đường biên dọc: x trong ảnh cắt = biên ô - ox
    for name, bx, inward in (("trái", 0 - ox, 1), ("phải", CELL - ox - 1, -1)):
        if not (0 <= bx < w):
            continue
        inner = (a[:, bx] > 100).sum()
        outer = (a[:, bx - inward] > 100).sum() if 0 <= bx - inward < w else 0
        if inner >= min_hits and outer < inner * 0.2:
            for i in range(width):
                x = bx + inward * i
                if 0 <= x < w:
                    a[:, x] *= ramp[i]
            sides.append(name)
    for name, by, inward in (("trên", 0 - oy, 1), ("dưới", CELL - oy - 1, -1)):
        if not (0 <= by < h):
            continue
        inner = (a[by, :] > 100).sum()
        outer = (a[by - inward, :] > 100).sum() if 0 <= by - inward < h else 0
        if inner >= min_hits and outer < inner * 0.2:
            for i in range(width):
                y = by + inward * i
                if 0 <= y < h:
                    a[y, :] *= ramp[i]
            sides.append(name)
    rgba[..., 3] = np.round(a).astype(rgba.dtype)
    return sides


def body_mask(rgba: np.ndarray) -> np.ndarray:
    """Điểm đặc của thân, bỏ hiệu ứng sáng (mây, vệt gậy, hào quang)."""
    a = rgba[..., 3]
    lum = rgba[..., :3].mean(-1)
    return (a > 230) & (lum < 200)


def process_tier(tier: int) -> dict | None:
    src = find_src(tier)
    if not src:
        print(f"bậc {tier}: chưa có tranh")
        return None
    out_dir = os.path.join(OUT_DIR, f"t{tier}")
    log: list[str] = [f"bậc {tier}: {os.path.relpath(src, ROOT)}"]
    img = load_sheet(src)
    img[img[..., 3] <= NOISE_ALPHA] = 0
    owner = assign_cells(img[..., 3])

    os.makedirs(out_dir, exist_ok=True)
    cells: dict[int, dict] = {}
    for idx in range(COLS * ROWS):
        r, c = divmod(idx, COLS)
        mine = owner == idx
        ys, xs = np.nonzero(mine)
        x0, x1 = xs.min(), xs.max() + 1
        y0, y1 = ys.min(), ys.max() + 1
        crop = img[y0:y1, x0:x1].copy()
        crop[~mine[y0:y1, x0:x1]] = 0
        bm = body_mask(crop)
        cut = feather_cut_edges(crop, int(x0 - c * CELL), int(y0 - r * CELL))
        if cut:
            log.append(f"  khung {ROW_NAMES[r]}{c}: làm mờ mép bị cắt ({', '.join(cut)})")
        bys, bxs = np.nonzero(bm)
        cells[idx] = {
            "rgba": crop.astype(np.uint8),
            "ox": int(x0 - c * CELL),  # góc trái trên của ảnh cắt, theo toạ độ trong ô
            "oy": int(y0 - r * CELL),
            "foot": int(bys.max()) + 1 + (y0 - r * CELL),
            "medx": float(np.median(bxs)) + (x0 - c * CELL),
        }

    meta: dict[str, dict] = {}
    for r, name in enumerate(ROW_NAMES):
        row = [cells[r * COLS + c] for c in range(COLS)]
        ax = float(np.median([cl["medx"] for cl in row]))
        grounded = GROUNDED[name]
        if grounded:
            ground = float(np.median([row[i]["foot"] for i in grounded]))
        else:
            # ngồi trên mây: mặt đất là đáy đám mây của khung thấp nhất
            ground = float(max(cl["oy"] + cl["rgba"].shape[0] for cl in row))
        for c, cl in enumerate(row):
            key = f"{name}{c}"
            gy = cl["foot"] if c in grounded else ground
            h, w = cl["rgba"].shape[:2]
            Image.fromarray(cl["rgba"], "RGBA").save(os.path.join(out_dir, f"{key}.webp"), "WEBP", quality=92, method=6)
            meta[key] = {
                "w": int(w),
                "h": int(h),
                "anchorX": round(float(ax - cl["ox"]), 1),
                "anchorY": round(float(gy - cl["oy"]), 1),
                "grounded": bool(c in grounded),
            }
        log.append(f"  {name}: neo ngang {ax:.1f}, mặt đất {ground:.1f}")

    # ảnh đại diện và biểu tượng tạm, cắt từ ô gốc (đã làm sạch nền)
    def cell_img(key: str) -> Image.Image:
        name, c = key[:-1], int(key[-1])
        idx = ROW_NAMES.index(name) * COLS + c
        cl = cells[idx]
        canvas = np.zeros((CELL, CELL, 4), np.uint8)
        h, w = cl["rgba"].shape[:2]
        ys, xs = max(0, cl["oy"]), max(0, cl["ox"])
        sy, sx = ys - cl["oy"], xs - cl["ox"]
        hh, ww = min(CELL - ys, h - sy), min(CELL - xs, w - sx)
        canvas[ys : ys + hh, xs : xs + ww] = cl["rgba"][sy : sy + hh, sx : sx + ww]
        return Image.fromarray(canvas, "RGBA")

    key, box = PORTRAIT
    cell_img(key).crop(box).resize((256, 256), Image.LANCZOS).save(os.path.join(OUT_DIR, f"portrait_t{tier}.webp"), "WEBP", quality=92)
    if tier == ICON_TIER:
        for name, key, box in SKILL_ICONS:
            cell_img(key).crop(box).resize((128, 128), Image.LANCZOS).save(os.path.join(OUT_DIR, f"{name}.webp"), "WEBP", quality=90)

    log.append(f"  {len(meta)} khung -> {os.path.relpath(out_dir, ROOT)}")
    print("\n".join(log), flush=True)

    prev = os.environ.get("WUKONG_PREVIEW")
    if prev:
        os.makedirs(prev, exist_ok=True)
        for bgname, color in (("dark", (24, 30, 52, 255)), ("light", (236, 238, 226, 255))):
            sheet = Image.new("RGBA", (COLS * 300, ROWS * 300), color)
            d = ImageDraw.Draw(sheet)
            for r, name in enumerate(ROW_NAMES):
                for c in range(COLS):
                    key = f"{name}{c}"
                    m = meta[key]
                    fr = Image.fromarray(cells[r * COLS + c]["rgba"], "RGBA")
                    # đặt điểm neo của mọi khung tại cùng một chỗ trong ô xem trước
                    px, py = c * 300 + 150, r * 300 + 270
                    sheet.alpha_composite(fr, (int(px - m["anchorX"]), int(py - m["anchorY"])))
                    d.line([(c * 300 + 20, py), (c * 300 + 280, py)], fill=(242, 193, 78, 255), width=1)
                    d.line([(px, r * 300 + 10), (px, py + 8)], fill=(120, 200, 255, 140), width=1)
                    d.text((c * 300 + 6, r * 300 + 4), key, fill=(255, 80, 80, 255))
            sheet.convert("RGB").save(os.path.join(prev, f"wukong_t{tier}_{bgname}.jpg"), quality=88)

    return {"source": os.path.relpath(src, ROOT).replace("\\", "/"), "frames": meta}


def main() -> None:
    from multiprocessing import Pool

    only = [int(a) for a in sys.argv[1:]] or TIERS
    with Pool(len(only)) as pool:
        results = pool.map(process_tier, only)
    # giữ dữ liệu các bậc không cắt lại lần này
    old: dict = {}
    if os.path.exists(META_OUT):
        with open(META_OUT, encoding="utf8") as f:
            old = json.load(f).get("tiers", {})
    tiers = {k: v for k, v in old.items() if int(k) not in only}
    for t, res in zip(only, results):
        if res:
            tiers[str(t)] = res
    with open(META_OUT, "w", encoding="utf8") as f:
        json.dump({"cell": CELL, "tiers": dict(sorted(tiers.items()))}, f, ensure_ascii=False, indent=1)
    print(f"bậc có tranh: {', '.join(sorted(tiers))}")


if __name__ == "__main__":
    main()
