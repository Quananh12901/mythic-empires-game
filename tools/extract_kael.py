"""
Tách sprite Kael từ assets-src/Kael/Kael/*.png thành WebP có alpha trong public/assets/heroes/kael/
và ghi điểm neo vào src/config/kaelFrames.json.

Chạy: python tools/extract_kael.py   (cần Pillow, NumPy)

Ảnh nguồn không bị sửa. Ảnh nguồn lớn không được tải khi chơi.

Quy trình:
- combo.png: nền mờ bán trong suốt. Giữ điểm ảnh đậm (alpha cao) hoặc ánh sáng bão hòa màu,
  gom thành từng mảng liên thông, gán mỗi mảng vào ô theo trọng tâm (các hàng có thể lệch).
- motion5.png, motionDragon.png: lưới 4 cột, 3 hàng. Bỏ viền đỏ có alpha rất thấp.
- forms.png: 3 cột, 2 hàng, đã có alpha.
- Khung né kiểu boxer của rồng (Gemini, nền xanh lá, mỗi tấm một hàng thân):
  motionDragon_slip2.png: slip ra ngoài (ngực xoay về người xem), slip vào trong (xoay lưng vai), slip chéo xuống trước;
  motionDragon_boxer.png: lấy khung cúi luồn (thứ 3) và móc ngắn phản đòn (thứ 4).
  Tách nền xanh; co mỗi tấm để bề ngang hai bàn chân bằng khung đứng chờ của rồng (chân đứng yên khi slip).
- Điểm neo là điểm giữa hai bàn chân, tính trên mảng thân lớn nhất.
- Mỗi tấm được co theo một tỉ lệ chung để chiều cao nhân vật nhất quán giữa các tấm.
- Ở khung kết thúc combo, đầu rồng phía trước nắm tay được tách thành ảnh hiệu ứng riêng.
"""
from __future__ import annotations

import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets-src", "Kael", "Kael")
OUT = os.path.join(ROOT, "public", "assets", "heroes", "kael")
META = os.path.join(ROOT, "src", "config", "kaelFrames.json")
PREVIEW = os.environ.get("KAEL_PREVIEW")  # thư mục ghi ảnh kiểm tra (tuỳ chọn)

FORMS = ["t1", "t2", "t3", "t4", "t5", "dragon"]
COMBO_POSES = ["jabL", "crossR", "charge", "finisher"]
MOTION_ROWS = ["idle", "run", "punch"]

# Chiều cao chuẩn (px) của nhân vật đứng thủ thế sau khi xuất. Gần với độ phân giải gốc của combo.png.
STAND_HEIGHT = 200
PAD = 6
WEBP_QUALITY = 92

# Chỉnh tay điểm neo khi phát hiện tự động sai (theo toạ độ trong ảnh đã cắt, trước khi co).
ANCHOR_OVERRIDES: dict[str, tuple[float, float]] = {}

# Vai của tay đang đấm trên khung motion (toạ độ ảnh đã cắt, trước khi co), xem bằng mắt.
# punch1 là thọc thẳng tay trái (tay xa), punch2 / crossRm là đấm thẳng tay phải (tay gần).
MOTION_SHOULDERS: dict[str, tuple[float, float]] = {
    "t5_punch1": (192, 92),
    "t5_punch2": (118, 108),
    "t5_crossRm": (118, 108),
    "dragon_punch1": (217, 106),
    "dragon_punch2": (172, 126),
    "dragon_crossRm": (172, 126),
}

# Ô combo (hàng, cột) cần chặn mép trên bằng tay: đá vụn dưới chân hàng trên nằm sát đầu rồng
# của hàng dưới, đường cắt tự động đi qua đá. Giá trị: (x từ, y nhỏ nhất) theo ảnh gốc, xem bằng mắt.
COMBO_CLIP_TOP: dict[tuple[int, int], tuple[int, int]] = {(1, 3): (1080, 219), (5, 3): (1080, 1048)}


# ---------------------------------------------------------------- tiện ích


def load(name: str) -> np.ndarray:
    return np.array(Image.open(os.path.join(SRC, name)).convert("RGBA")).astype(np.int32)


def label(mask: np.ndarray) -> tuple[np.ndarray, int]:
    """Gán nhãn mảng liên thông 8 hướng (BFS theo dải, đủ nhanh cho ảnh đã thu nhỏ)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for dy in (-1, 0, 1):
                yy = y + dy
                if yy < 0 or yy >= h:
                    continue
                for dx in (-1, 0, 1):
                    xx = x + dx
                    if 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
    return lab, n


def dilate(mask: np.ndarray, r: int) -> np.ndarray:
    img = Image.fromarray((mask * 255).astype(np.uint8))
    return np.array(img.filter(ImageFilter.MaxFilter(r * 2 + 1))) > 127


def bbox(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(mask)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def feet_anchor(body: np.ndarray) -> tuple[float, float]:
    """Điểm giữa hai bàn chân: dải đáy 12% của thân, lấy tâm cụm trái nhất và phải nhất.
    Khi chỉ một chân chạm đất (khung chạy), lấy giữa phần thân dưới để khung không bị giật ngang."""
    x0, y0, x1, y1 = bbox(body)
    height = y1 - y0
    band = body[max(y0, y1 - max(5, int(height * 0.12))) : y1]
    cols = band.any(axis=0)
    clusters: list[list[int]] = []
    for x in np.nonzero(cols)[0]:
        if clusters and x - clusters[-1][-1] <= 4:
            clusters[-1].append(int(x))
        else:
            clusters.append([int(x)])
    clusters = [c for c in clusters if len(c) >= 4]
    if len(clusters) >= 2:
        fx = (np.mean(clusters[0]) + np.mean(clusters[-1])) / 2
    else:
        lower = body[y1 - int(height * 0.35) : y1]
        xs = np.nonzero(lower.any(axis=0))[0]
        fx = (xs.min() + xs.max()) / 2
    return float(fx), float(y1)


def tip_point(body: np.ndarray, facing_right=True) -> tuple[float, float]:
    """Điểm xa nhất về phía trước ở nửa trên thân: vị trí nắm tay khi đấm."""
    x0, y0, x1, y1 = bbox(body)
    top = body[y0 : y0 + int((y1 - y0) * 0.6)]
    xs = np.nonzero(top.any(axis=0))[0]
    x = xs.max() if facing_right else xs.min()
    ys = np.nonzero(top[:, x])[0]
    return float(x), float(y0 + ys.mean())


def rear_fist(img: np.ndarray, body: np.ndarray) -> tuple[float, float] | None:
    """Nắm tay sau (tay phải, băng quấn trắng) ở khung thủ thế: mảng băng sáng lớn nhất
    nằm ở nửa sau thân, khoảng 28% đến 62% chiều cao. Dùng làm điểm tụ lực."""
    x0, y0, x1, y1 = bbox(body)
    rgb = img[..., :3]
    mn = rgb.min(axis=2)
    band = (mn > 165) & ((rgb.max(axis=2) - mn) < 75) & (img[..., 3] > 200)
    h = y1 - y0
    region = np.zeros_like(band)
    region[y0 + int(h * 0.28) : y0 + int(h * 0.62), x0 : x0 + int((x1 - x0) * 0.5)] = True
    lab, n = label(band & region)
    if not n:
        return None
    sizes = np.bincount(lab.ravel())[1:]
    ys, xs = np.nonzero(lab == int(np.argmax(sizes)) + 1)
    return float(xs.mean()), float(ys.mean())


def save_webp(arr: np.ndarray, name: str) -> None:
    Image.fromarray(arr.astype(np.uint8), "RGBA").save(
        os.path.join(OUT, f"{name}.webp"), "WEBP", quality=WEBP_QUALITY, method=6, exact=False
    )


def scale_rgba(arr: np.ndarray, s: float) -> np.ndarray:
    if abs(s - 1) < 1e-3:
        return arr
    h, w = arr.shape[:2]
    img = Image.fromarray(arr.astype(np.uint8), "RGBA")
    # co trên ảnh nhân alpha trước để viền không bị sẫm
    pre = np.array(img).astype(np.float32)
    pre[..., :3] *= pre[..., 3:4] / 255
    p = Image.fromarray(pre.clip(0, 255).astype(np.uint8), "RGBA").resize(
        (max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS
    )
    out = np.array(p).astype(np.float32)
    a = out[..., 3:4]
    out[..., :3] = np.where(a > 0, out[..., :3] * 255 / np.maximum(a, 1), 0)
    return out.clip(0, 255).astype(np.int32)


# ---------------------------------------------------------------- combo.png


def combo_keep_mask(a: np.ndarray) -> np.ndarray:
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    sat = a[..., :3].max(axis=2) - a[..., :3].min(axis=2)
    solid = al >= 110
    glow = (al >= 45) & (sat >= 70) & (r >= 170)
    return solid | glow


def seam(cost: np.ndarray, center: int, win: int, axis: int) -> np.ndarray:
    """Đường cắt rẻ nhất (theo quy hoạch động, mỗi bước lệch tối đa 1px) quanh `center`.
    axis=0: đường ngang, trả về y theo từng x. axis=1: đường dọc, trả về x theo từng y."""
    c = cost if axis == 0 else cost.T
    lo, hi = max(0, center - win), min(c.shape[0], center + win)
    band = c[lo:hi].astype(np.float64)
    # phạt nhẹ khi đi xa đường ước lượng để đường cắt không chạy lung tung qua nền trống
    band += (np.abs(np.arange(lo, hi) - center) * 0.4)[:, None]
    n, m = band.shape
    acc = band[:, 0].copy()
    back = np.zeros((n, m), np.int8)
    for j in range(1, m):
        up = np.r_[np.inf, acc[:-1]]
        dn = np.r_[acc[1:], np.inf]
        stack = np.vstack([up, acc, dn])
        k = stack.argmin(axis=0)
        back[:, j] = k - 1
        acc = stack[k, np.arange(n)] + band[:, j]
    path = np.zeros(m, np.int32)
    path[-1] = int(acc.argmin())
    for j in range(m - 1, 0, -1):
        path[j - 1] = path[j] + back[path[j], j]
    return path + lo


def drop_strays(crop: np.ndarray, body: np.ndarray) -> np.ndarray:
    """Bỏ mảnh lạc từ ô bên cạnh: mảng tách rời, nằm ở nửa trên và xa thân.
    Đá vụn quanh chân (nửa dưới) được giữ vì là một phần hiệu ứng."""
    h, w = crop.shape[:2]
    lab, n = label(dilate(crop[::2, ::2, 3] > 30, 2))
    labf = np.kron(lab, np.ones((2, 2), np.int32))[:h, :w]
    near = dilate(body[::2, ::2], 14)
    nearf = np.kron(near, np.ones((2, 2), bool))[:h, :w]
    bx0, by0, bx1, by1 = bbox(body)
    mid = by0 + (by1 - by0) * 0.5
    out = crop.copy()
    for k in range(1, n + 1):
        comp = labf == k
        if (comp & nearf).any():
            continue
        ys, xs = np.nonzero(comp)
        if ys.mean() < mid:
            out[..., 3][comp] = 0
    # Mảnh nhỏ đậm ở sát mép trên (đá vụn từ hàng trên bị đường cắt chia đôi), dính vào thân
    # qua lớp mờ nên vòng trên không bắt được.
    solid = out[..., 3] > 60
    lab2, n2 = label(solid[::2, ::2])
    lab2f = np.kron(lab2, np.ones((2, 2), np.int32))[:h, :w]
    body_area = body.sum()
    for k in range(1, n2 + 1):
        comp = lab2f == k
        area = comp.sum()
        if area == 0 or area > body_area * 0.02:
            continue
        ys, xs = np.nonzero(comp)
        if ys.mean() < by0 + (by1 - by0) * 0.18:
            out[..., 3][dilate(comp, 4)] = 0
    return out


def extract_combo(frames: dict) -> None:
    a = load("combo.png")
    H, W = a.shape[:2]
    keep = combo_keep_mask(a)
    # Các hàng và cột chạm nhau (hào quang, đá vụn), nên không thể gom theo mảng liên thông.
    # Dò đường cắt ít điểm ảnh nhất quanh ranh giới ước lượng bằng mắt.
    cost = keep * 255.0 + a[..., 3] * 0.3
    col_guess = [288, 588, 860]
    row_guess = [222, 441, 666, 864, 1053]
    vseams = [np.zeros(H, np.int32)] + [seam(cost, g, 34, 1) for g in col_guess] + [np.full(H, W, np.int32)]
    xx = np.arange(W)[None, :]
    yy = np.arange(H)[:, None]
    cell_masks = {}
    for c in range(4):
        strip = (xx >= vseams[c][:, None]) & (xx < vseams[c + 1][:, None])
        sc = np.where(strip, cost, 1e5)
        x0 = int(vseams[c].min())
        x1 = int(vseams[c + 1].max())
        hs = [np.zeros(W, np.int32)]
        for g in row_guess:
            sub = seam(sc[:, x0:x1], g, 48, 0)
            full = np.full(W, g, np.int32)
            full[x0:x1] = sub
            hs.append(full)
        hs.append(np.full(W, H, np.int32))
        for r in range(6):
            region = strip & (yy >= hs[r][None, :]) & (yy < hs[r + 1][None, :])
            if (r, c) in COMBO_CLIP_TOP:
                cx0, cy0 = COMBO_CLIP_TOP[(r, c)]
                region &= ~((xx >= cx0) & (yy < cy0))
            cell_masks[(r, c)] = (region, region & keep)
    for r, form in enumerate(FORMS):
        for c, pose in enumerate(COMBO_POSES):
            region, m = cell_masks[(r, c)]
            soft = dilate(m, 3) & region
            al = a[..., 3].copy()
            al[~soft] = 0
            # nền mờ còn sót trong vùng mở rộng: chỉ giữ phần đậm hoặc có màu
            sat = a[..., :3].max(axis=2) - a[..., :3].min(axis=2)
            haze = (al < 70) & (sat < 60)
            al[haze & ~m] = 0
            al[al < 18] = 0
            cut = a.copy()
            cut[..., 3] = al
            x0, y0, x1, y1 = bbox(al > 0)
            x0, y0 = max(0, x0 - PAD), max(0, y0 - PAD)
            x1, y1 = min(W, x1 + PAD), min(H, y1 + PAD)
            crop = cut[y0:y1, x0:x1]
            # thân: mảng đậm lớn nhất (không tính hiệu ứng và đá vụn)
            solid = (crop[..., 3] >= 160) & ((crop[..., :3].max(axis=2) - crop[..., :3].min(axis=2)) < 200)
            lab2, n2 = label(dilate(solid[::2, ::2], 1))
            sizes = [(lab2 == i).sum() for i in range(1, n2 + 1)]
            big = int(np.argmax(sizes)) + 1
            body = np.kron(lab2 == big, np.ones((2, 2), bool))[: crop.shape[0], : crop.shape[1]] & (crop[..., 3] > 60)
            crop = drop_strays(crop, body)
            frames[f"{form}_{pose}"] = {"img": crop, "body": body, "sheet": "combo"}


def split_finisher(frames: dict) -> None:
    """Xuất lớp hiệu ứng hàm rồng (phía trước nắm tay) từ khung kết thúc."""
    for form in FORMS:
        key = f"{form}_finisher"
        f = frames[key]
        img, body = f["img"], f["body"]
        h, w = img.shape[:2]
        # Nắm tay nằm trong lõi sáng nên không dò theo màu sáng được. Dò theo nét viền tối
        # (ngón tay, băng quấn) xa nhất về bên phải ở 60% phía trên khung.
        rgb = img[..., :3]
        top = int(h * 0.6)
        dark = (rgb[:top].max(axis=2) < 150) & (img[:top, :, 3] > 200)
        cols = np.bincount(np.nonzero(dark)[1], minlength=w)
        fist_x = max(x for x in range(w) if cols[x] >= 2)
        ys = np.nonzero(dark[:, max(0, fist_x - 12) : fist_x + 1].any(axis=1))[0]
        f["fist_y"] = float(np.median(ys))
        cut_x = min(w, fist_x + 5)
        # Đầu rồng vẽ chồng lên cẳng tay và nắm tay. Tách theo màu để lại vệt xám trên thân,
        # nên khung thân giữ nguyên tranh gốc (đã có đầu rồng). Phần hàm rồng phía trước nắm tay
        # được xuất thêm thành lớp riêng để phóng to, cộng sáng làm cú bùng nổ khi va chạm.
        ramp = np.clip((np.arange(w) - (cut_x - 10)) / 10, 0, 1)[None, :].repeat(h, 0)
        ramp[int(h * 0.75) :, :] = 0
        fx = img.copy()
        fx[..., 3] = (fx[..., 3] * ramp).astype(np.int32)
        f["fist_cut"] = cut_x
        # hiệu ứng: cắt sát
        # chỉ giữ đầu rồng (mảng lớn nhất), bỏ đá lạc từ ô phía trên
        lab, n = label(fx[::2, ::2, 3] > 25)
        if n:
            sizes = np.bincount(lab.ravel())[1:]
            big = np.kron(lab == int(np.argmax(sizes)) + 1, np.ones((2, 2), bool))[:h, :w]
            fx[..., 3] = np.where(dilate(big, 3), fx[..., 3], 0)
        fxa = fx[..., 3]
        if (fxa > 20).sum() > 200:
            bx0, by0, bx1, by1 = bbox(fxa > 20)
            frames[f"{form}_dragonfx"] = {
                "img": fx[max(0, by0 - PAD) : by1 + PAD, max(0, bx0 - PAD) : bx1 + PAD],
                "fx": True,
                "sheet": "combo",
                "offset_from": key,
                "origin_in_parent": (max(0, bx0 - PAD), max(0, by0 - PAD)),
            }


# ---------------------------------------------------------------- motion sheets


def grid_cells(a: np.ndarray, rows: list[tuple[int, int]], cols: list[tuple[int, int]]):
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            yield ri, ci, a[y0:y1, x0:x1]


def clean_motion(cell: np.ndarray) -> np.ndarray:
    c = cell.copy()
    al = c[..., 3]
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    al[al < 20] = 0
    # viền đỏ bán trong suốt quanh nhân vật
    redfringe = (al < 200) & (r > g * 1.8) & (r > b * 1.8) & (r > 120)
    al[redfringe] = 0
    c[..., 3] = al
    return c


def _alpha_over(dst: np.ndarray, src: np.ndarray, ox: int, oy: int) -> np.ndarray:
    out = dst.astype(np.float32).copy()
    H, W = out.shape[:2]
    sh, sw = src.shape[:2]
    x0, y0 = max(0, ox), max(0, oy)
    x1, y1 = min(W, ox + sw), min(H, oy + sh)
    if x0 >= x1 or y0 >= y1:
        return dst
    sub_s = src[y0 - oy : y1 - oy, x0 - ox : x1 - ox].astype(np.float32)
    sub_d = out[y0:y1, x0:x1]
    sa = sub_s[..., 3:4] / 255.0
    da = sub_d[..., 3:4] / 255.0
    oa = sa + da * (1.0 - sa)
    rgb = np.where(oa > 1e-4, (sub_s[..., :3] * sa + sub_d[..., :3] * da * (1.0 - sa)) / np.maximum(oa, 1e-4), 0.0)
    sub_d[..., :3] = rgb
    sub_d[..., 3:4] = oa * 255.0
    out[y0:y1, x0:x1] = sub_d
    return out.clip(0, 255).astype(np.int32)


def _soft_mask(cond: np.ndarray, blur: float = 1.5) -> np.ndarray:
    im = Image.fromarray((cond.astype(np.uint8) * 255), "L").filter(ImageFilter.GaussianBlur(blur))
    return np.array(im).astype(np.float32) / 255.0


def build_straight_cross_frames(frames: dict) -> None:
    """Xuất khung đấm thẳng tay phải (`t5_crossRm`, `dragon_crossRm`) từ ô `punch2` đã chỉnh tay đấm
    thẳng ngang vai trên `motion5_straight.png` và `motionDragon_straight.png`, giữ nguyên 100% model."""
    for form in FORMS:
        if f"{form}_punch2" not in frames:
            continue
        src = frames[f"{form}_punch2"]
        frames[f"{form}_crossRm"] = {
            "img": src["img"].copy(),
            "body": src["body"].copy(),
            "sheet": src["sheet"],
        }


def extract_motion(frames: dict, fname: str, form: str, rows, cols, sheet_key: str | None = None) -> None:
    a = load(fname)
    sk = sheet_key or fname
    for ri, ci, cell in grid_cells(a, rows, cols):
        c = clean_motion(cell)
        m = c[..., 3] > 30
        # giữ mảng lớn nhất và các mảng gần nó (bỏ đốm lẻ)
        lab, n = label(dilate(m[::2, ::2], 2))
        sizes = [(lab == i).sum() for i in range(1, n + 1)]
        big = int(np.argmax(sizes)) + 1
        keep = np.kron(lab == big, np.ones((2, 2), bool))[: m.shape[0], : m.shape[1]]
        c[..., 3] = np.where(keep, c[..., 3], 0)
        x0, y0, x1, y1 = bbox(c[..., 3] > 0)
        crop = c[max(0, y0 - PAD) : y1 + PAD, max(0, x0 - PAD) : x1 + PAD]
        body = crop[..., 3] > 60
        frames[f"{form}_{MOTION_ROWS[ri]}{ci}"] = {"img": crop, "body": body, "sheet": sk}


def key_green(rgb: np.ndarray) -> np.ndarray:
    """Tách nền xanh lá: độ trong theo mức xanh trội hơn đỏ và lam; khử ám xanh ở viền."""
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    dom = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (dom - 25.0) / 70.0, 0.0, 1.0)
    g2 = np.where(dom > 0, np.maximum(r, b), g)
    out = np.dstack([r, g2, b, alpha * 255.0])
    return out.clip(0, 255).astype(np.int32)


# Tấm khung né của rồng: tên tệp và tên khung theo thứ tự trái sang phải (None là bỏ qua).
DRAGON_DODGE_SHEETS: list[tuple[str, list[str | None]]] = [
    ("motionDragon_slip2.png", ["dragon_slipOut", "dragon_slipIn", "dragon_slipFwd"]),
    ("motionDragon_boxer.png", [None, None, "dragon_duck", "dragon_hook"]),
]


def foot_span(body: np.ndarray) -> float:
    """Bề ngang dải đáy 8% của thân: từ móng chân sau tới móng chân trước."""
    x0, y0, x1, y1 = bbox(body)
    band = body[y1 - max(3, int((y1 - y0) * 0.08)) : y1]
    xs = np.nonzero(band.any(axis=0))[0]
    return float(xs.max() - xs.min())


def extract_dodge(frames: dict) -> None:
    for name, keys in DRAGON_DODGE_SHEETS:
        if not os.path.exists(os.path.join(SRC, name)):
            continue
        a = key_green(np.array(Image.open(os.path.join(SRC, name)).convert("RGB")))
        m = a[..., 3] > 30
        # các mảng liên thông lớn nhất (trên ảnh thu 4 lần) là các thân, xếp trái sang phải
        small = m[::4, ::4]
        lab, n = label(small)
        sizes = np.bincount(lab.ravel())[1:]
        top = [int(k) + 1 for k in np.argsort(sizes)[::-1][: len(keys)]]
        if len(top) != len(keys) or sizes[top[-1] - 1] < sizes[top[0] - 1] * 0.3:
            raise SystemExit(f"{name}: không tách được {len(keys)} thân")
        top.sort(key=lambda k: np.nonzero(lab == k)[1].mean())
        for key, k in zip(keys, top):
            if key is None:
                continue
            keep = np.kron(lab == k, np.ones((4, 4), bool))[: m.shape[0], : m.shape[1]]
            keep = dilate(keep, 3)
            c = a.copy()
            c[..., 3] = np.where(keep, c[..., 3], 0)
            bx0, by0, bx1, by1 = bbox(c[..., 3] > 30)
            crop = c[max(0, by0 - PAD) : by1 + PAD, max(0, bx0 - PAD) : bx1 + PAD]
            frames[key] = {"img": crop, "body": crop[..., 3] > 60, "sheet": name}


def extract_forms(frames: dict) -> None:
    a = load("forms.png")
    rows = [(0, 485), (485, 1024)]
    cols = [(0, 488), (488, 963), (963, 1536)]
    for ri, ci, cell in grid_cells(a, rows, cols):
        form = FORMS[ri * 3 + ci]
        c = cell.copy()
        c[..., 3][c[..., 3] < 20] = 0
        x0, y0, x1, y1 = bbox(c[..., 3] > 30)
        crop = c[max(0, y0 - PAD) : y1 + PAD, max(0, x0 - PAD) : x1 + PAD]
        frames[f"{form}_stand"] = {"img": crop, "body": crop[..., 3] > 60, "sheet": "forms.png"}


# ---------------------------------------------------------------- UI: chân dung, kỹ năng


def extract_ui() -> dict:
    meta = {}
    p = Image.open(os.path.join(SRC, "portraits.png")).convert("RGB")
    w = p.width / 5
    for i in range(4):  # bỏ hình thứ 5 đội vương miện
        crop = p.crop((round(i * w) + 4, 0, round((i + 1) * w) - 4, p.height))
        crop = crop.resize((int(crop.width * 640 / crop.height), 640), Image.LANCZOS)
        crop.save(os.path.join(OUT, f"portrait_t{i + 1}.webp"), "WEBP", quality=88)
    p5 = Image.open(os.path.join(SRC, "portrait5.png")).convert("RGB")
    # cùng khung dọc với 4 chân dung trên
    target_ratio = (w - 8) / p.height
    cw = int(p5.height * target_ratio)
    x0 = (p5.width - cw) // 2
    p5c = p5.crop((x0, 0, x0 + cw, p5.height)).resize((int(cw * 640 / p5.height), 640), Image.LANCZOS)
    p5c.save(os.path.join(OUT, "portrait_t5.webp"), "WEBP", quality=88)

    s = Image.open(os.path.join(SRC, "skills.png")).convert("RGB")
    names = ["longquyen", "bachliet", "longlan", "huyetmach", "thienlong", "longhoa"]
    # Hai hàng không bằng nhau (ranh giới ở y=480, xem bằng mắt). Lấy ô vuông giữa mỗi ô.
    sw = s.width / 3
    rows = [(0, 480), (480, s.height)]
    for i, n in enumerate(names):
        r, c = divmod(i, 3)
        y0, y1 = rows[r]
        x0, x1 = round(c * sw), round((c + 1) * sw)
        side = min(x1 - x0, y1 - y0) - 8
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        crop = s.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
        crop.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"skill_{n}.webp"), "WEBP", quality=88)
    return meta


# ---------------------------------------------------------------- main


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    frames: dict = {}
    print("combo.png ...")
    extract_combo(frames)
    print("motion ...")
    m5_file = "motion5_straight.png" if os.path.exists(os.path.join(SRC, "motion5_straight.png")) else "motion5.png"
    m5_rows = [(0, 369), (369, 726), (726, 1086)]
    m5_cols = [(0, 357), (357, 740), (740, 1100), (1100, 1448)]
    extract_motion(frames, m5_file, "t5", m5_rows, m5_cols, sheet_key="motion5.png")
    md_file = "motionDragon_straight.png" if os.path.exists(os.path.join(SRC, "motionDragon_straight.png")) else "motionDragon.png"
    md_rows = [(0, 364), (364, 720), (720, 1086)]
    md_cols = [(0, 345), (345, 726), (726, 1091), (1091, 1448)]
    extract_motion(frames, md_file, "dragon", md_rows, md_cols, sheet_key="motionDragon.png")
    # Bậc I đến IV: motion1..4.png cùng bố cục, cùng cỡ vẽ với motion5 (đo khoảng trống giữa ô: hàng tách ở
    # 368 và 726, cột ở 340, 730, 1100 đều rơi vào vùng trống của cả bốn tấm). Dùng chung tỉ lệ với bậc V.
    m14_rows = [(0, 368), (368, 726), (726, 1086)]
    m14_cols = [(0, 340), (340, 730), (730, 1100), (1100, 1448)]
    for i in range(1, 5):
        fname = f"motion{i}.png"
        if os.path.exists(os.path.join(SRC, fname)):
            extract_motion(frames, fname, f"t{i}", m14_rows, m14_cols, sheet_key="motion5.png")
    build_straight_cross_frames(frames)
    extract_dodge(frames)
    print("forms ...")
    extract_forms(frames)

    # ---- tỉ lệ chung giữa các tấm
    def body_h(key):
        x0, y0, x1, y1 = bbox(frames[key]["body"])
        return y1 - y0

    # Ba tấm vẽ ở cỡ khác nhau và tư thế khác nhau (combo tấn thấp, đầu to hơn tấm motion).
    # Tấm motion: đứng chờ bậc V cao 0,9 chuẩn. Combo: so bằng mắt độ lớn đầu và vai với
    # tấm motion, đầu ở combo vẫn hơi to nhưng không còn nhảy cỡ khi đổi từ đứng sang đấm.
    motion_scale = STAND_HEIGHT * 0.9 / body_h("t5_idle0")
    dragon_motion_scale = motion_scale * 0.943  # hai tấm motion vẽ cùng cỡ, tấm rồng nhỏ hơn chút
    combo_scale = STAND_HEIGHT * 0.70 / body_h("t5_jabL")
    forms_scale = body_h("t5_idle0") * motion_scale / body_h("t5_stand")
    # Tấm né của rồng vẽ to hơn nhiều: co mỗi tấm để bề ngang hai bàn chân (trung bình các khung) bằng khung đứng chờ.
    idle_feet = foot_span(frames["dragon_idle0"]["body"]) * dragon_motion_scale
    dodge_scales: dict[str, float] = {}
    for sheet_name, _ in DRAGON_DODGE_SHEETS:
        spans = [foot_span(f["body"]) for f in frames.values() if f["sheet"] == sheet_name]
        if spans:
            dodge_scales[sheet_name] = idle_feet / float(np.mean(spans))
    print("scale né rồng:", {k: round(v, 3) for k, v in dodge_scales.items()})
    print(f"scale combo={combo_scale:.3f} motion={motion_scale:.3f} dragonMotion={dragon_motion_scale:.3f} forms={forms_scale:.3f}")

    # Vai của tay đấm ở bậc I đến IV: bốn tấm vẽ cùng khuôn với motion5, nên lấy độ lệch vai so với
    # nắm tay đã đo ở bậc V và áp vào nắm tay của từng khung.
    shoulder_offset = {}
    for suffix in ("punch1", "punch2", "crossRm"):
        k5 = f"t5_{suffix}"
        if k5 in MOTION_SHOULDERS and k5 in frames:
            fx_, fy_ = tip_point(frames[k5]["body"])
            sx5, sy5 = MOTION_SHOULDERS[k5]
            shoulder_offset[suffix] = (sx5 - fx_, sy5 - fy_)

    meta: dict = {"standHeight": STAND_HEIGHT, "frames": {}}
    split_finisher(frames)
    for key, f in frames.items():
        if f.get("fx"):
            continue
        sheet = f["sheet"]
        s = (
            combo_scale
            if sheet == "combo"
            else dodge_scales[sheet]
            if sheet in dodge_scales
            else dragon_motion_scale
            if sheet == "motionDragon.png"
            else motion_scale
            if sheet == "motion5.png"
            else forms_scale
        )
        img = f["img"]
        ax, ay = ANCHOR_OVERRIDES.get(key) or feet_anchor(f["body"])
        entry = {"anchorX": round(ax * s, 1), "anchorY": round(ay * s, 1)}
        if key.endswith(("jabL", "crossR", "crossRm", "finisher", "_punch1", "_punch2")):
            tx, ty = tip_point(f["body"])
            if key.endswith("finisher") and "fist_cut" in f:
                tx, ty = f["fist_cut"] - 5, f["fist_y"]
            entry["fistX"] = round(tx * s, 1)
            entry["fistY"] = round(ty * s, 1)
        suffix = key.split("_", 1)[1]
        derived = None
        if key not in MOTION_SHOULDERS and suffix in shoulder_offset and f["sheet"] != "combo":
            tx, ty = tip_point(f["body"])
            derived = (tx + shoulder_offset[suffix][0], ty + shoulder_offset[suffix][1])
        if key in MOTION_SHOULDERS or derived:
            sx_, sy_ = MOTION_SHOULDERS.get(key) or derived
            entry["shoulderX"] = round(sx_ * s, 1)
            entry["shoulderY"] = round(sy_ * s, 1)
        if key.endswith("_punch0") and f["sheet"] != "combo":
            # khung thủ thế dùng làm nền tụ lực ở chế độ đồng nhất: ánh sáng ở nắm tay sau
            rf = rear_fist(img, f["body"])
            if rf:
                entry["glowX"] = round(rf[0] * s, 1)
                entry["glowY"] = round(rf[1] * s, 1)
        if key.endswith("charge"):
            # nắm tay phát sáng: mảng sáng vàng lớn nhất
            glow = (img[..., 0] > 235) & (img[..., 1] > 185) & (img[..., 3] > 180)
            lab, n = label(glow[::2, ::2])
            if n:
                sizes = np.bincount(lab.ravel())[1:]
                ys, xs = np.nonzero(lab == int(np.argmax(sizes)) + 1)
                entry["glowX"] = round(xs.mean() * 2 * s, 1)
                entry["glowY"] = round(ys.mean() * 2 * s, 1)
        out = scale_rgba(img, s)
        f["scale"] = s
        f["out"] = out
        # Bốn khung đấm nét vẽ cũ chỉ còn dùng để tính tỉ lệ và vệt rồng, không xuất ra game.
        if suffix in COMBO_POSES:
            continue
        entry["w"], entry["h"] = int(out.shape[1]), int(out.shape[0])
        save_webp(out, key)
        meta["frames"][key] = entry
    for key, f in frames.items():
        if not f.get("fx"):
            continue
        parent = frames[f["offset_from"]]
        s = parent["scale"]
        out = scale_rgba(f["img"], s)
        ox, oy = f["origin_in_parent"]
        save_webp(out, key)
        meta["frames"][key] = {
            "w": int(out.shape[1]),
            "h": int(out.shape[0]),
            # góc trên trái của hiệu ứng trong toạ độ khung thân (đã co)
            "offsetX": round(ox * s, 1),
            "offsetY": round(oy * s, 1),
        }
    extract_ui()
    with open(META, "w", encoding="utf-8") as fp:
        json.dump(meta, fp, indent=1, ensure_ascii=False)
    print(f"{len(meta['frames'])} khung -> {OUT}")

    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        contact(meta, PREVIEW)


def contact(meta: dict, out_dir: str) -> None:
    """Tấm kiểm tra: mỗi khung trên nền sáng và tối, chấm đỏ là điểm neo, chấm xanh là nắm tay."""
    keys = list(meta["frames"].keys())
    cell = 300
    cols = 8
    rows = (len(keys) + cols - 1) // cols
    for name, bg in [("dark", (24, 34, 66, 255)), ("light", (236, 240, 224, 255))]:
        sheet = Image.new("RGBA", (cols * cell, rows * cell), bg)
        for i, k in enumerate(keys):
            img = Image.open(os.path.join(OUT, f"{k}.webp")).convert("RGBA")
            e = meta["frames"][k]
            r, c = divmod(i, cols)
            ox = c * cell + (cell - img.width) // 2
            oy = r * cell + cell - 20 - img.height
            if "anchorY" in e:
                ox = int(c * cell + cell / 2 - e["anchorX"])
                oy = int(r * cell + cell - 20 - e["anchorY"])
            sheet.alpha_composite(img, (max(0, ox), max(0, oy)))
            px = sheet.load()
            def dot(x, y, col):
                for dx in range(-3, 4):
                    for dy in range(-3, 4):
                        xx, yy = int(x + dx), int(y + dy)
                        if 0 <= xx < sheet.width and 0 <= yy < sheet.height:
                            px[xx, yy] = col
            if "anchorY" in e:
                dot(ox + e["anchorX"], oy + e["anchorY"], (255, 0, 0, 255))
            if "fistX" in e:
                dot(ox + e["fistX"], oy + e["fistY"], (0, 200, 255, 255))
        sheet.convert("RGB").save(os.path.join(out_dir, f"contact_{name}.jpg"), quality=85)


if __name__ == "__main__":
    sys.exit(main())
