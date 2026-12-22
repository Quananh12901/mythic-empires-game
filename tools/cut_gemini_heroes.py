"""
Tách nền đen và cắt tranh tướng do Gemini vẽ (assets-src/heroes/gemini/<tướng>_t<bậc>.png).

- wukong: 12 tư thế 4×3 -> public/assets/heroes/wukong/sheet_t<bậc>.webp, ô 320×320, điểm đặt chân (144, 275),
  cùng cỡ với assets/hero-art/celestial.webp (bậc V, tranh ChatGPT).
- vanlong: 24 tư thế 4×6 -> public/assets/heroes/vanlong/t<bậc>.webp và skills_t<bậc>.webp (bậc III là skills.webp),
  ô 300×300, mây đặt tại (146, 286).

Phần tranh chỉ chiếm góc trên trái của tấm gốc (lề phải và dưới để trống cho dấu của Gemini), nên cắt theo LAYOUT.

Chạy: python tools/cut_gemini_heroes.py            (mọi tấm)
      python tools/cut_gemini_heroes.py vanlong:3  (một tấm)
"""
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src', 'heroes', 'gemini')
OUT = os.path.join(ROOT, 'public', 'assets', 'heroes')

# Ngộ Không: khuôn 2688×1512, bước cột 620 (lề trái 20), chân mỗi hàng ở y = 452 + 462 × hàng.
WK = dict(col=620, left=20, row=462, foot=452, cell=320, scale=0.55)
# Vân Long: phần tranh chiếm 0,9 × 0,92 tấm.
VL = dict(w=0.9, h=0.92, cell=300, ax=146, ay=286)


# Ngưỡng nền: (độ sáng tối đa, cỡ và độ sáng trung bình của khoảng nền lọt giữa thân). Quần tối của Ngộ Không
# từ khoảng 16 trở lên nên phải giữ ngưỡng thấp; rồng không có mảng đen nào nên lấy cao để sạch quầng quanh ngọc.
LIMITS = {False: (14, 120, 7), True: (30, 60, 19)}


def label(mask):
    """Đánh số các mảng liền nhau (4 hướng), gộp theo từng đoạn ngang nên chạy nhanh. Trả về (ảnh số, số mảng)."""
    h, w = mask.shape
    pad = np.zeros((h, w + 2), np.int8)
    pad[:, 1:-1] = mask
    d = np.diff(pad, axis=1)
    ry, rs = np.nonzero(d == 1)
    re = np.nonzero(d == -1)[1]
    parent = list(range(len(ry)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    start = np.searchsorted(ry, np.arange(h + 1)).tolist()
    s, e = rs.tolist(), re.tolist()
    for y in range(1, h):
        i, j = start[y - 1], start[y]
        while i < start[y] and j < start[y + 1]:
            if s[i] < e[j] and s[j] < e[i]:
                a, b = find(i), find(j)
                if a != b:
                    parent[max(a, b)] = min(a, b)
            if e[i] < e[j]:
                i += 1
            else:
                j += 1
    roots = np.array([find(i) for i in range(len(ry))], int)
    _, ids = np.unique(roots, return_inverse=True)
    out = np.zeros((h, w), np.int32)
    out[mask] = np.repeat(ids + 1, re - rs)
    return out, int(ids.max()) + 1 if len(ids) else 0


def key_black(im, magic):
    """Nền đen nối với mép ảnh thành trong suốt; viền sáng và quầng phép giữ độ mờ, không để lại viền đen.
    `magic`: tranh có tia sét, tia nước, nên các màu phép tối chuyển thành trong mờ."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    lum = rgb.max(axis=2)
    top, hole_area, hole_lum = LIMITS[magic]
    dark = lum < top
    lab, n = label(dark)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    mean = np.bincount(lab.ravel(), lum.ravel(), minlength=n + 1) / np.maximum(area, 1)
    drop = (area > hole_area) & (mean < hole_lum)  # nền lọt giữa tay, chân và gậy
    if magic:  # nét viền mảnh không phải nền: chỉ bỏ mảng có chỗ rộng từ 7 điểm ảnh
        wide = np.asarray(Image.fromarray((dark * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(7))) > 0
        drop &= np.bincount(lab[wide], minlength=n + 1) > 0
    for side in (lab[0], lab[-1], lab[:, 0], lab[:, -1]):
        drop[np.unique(side)] = True
    drop[0] = False
    bg = drop[lab]
    # Chỉ vùng sát nền mới được làm mờ, nên nét tối bên trong thân vẫn đặc.
    near = Image.fromarray((bg * 255).astype(np.uint8), 'L')
    edge = np.asarray(near.filter(ImageFilter.MaxFilter(5))) > 0
    alpha = np.where(bg, 0.0, 1.0)
    if magic:
        alpha = np.where(edge & ~bg, np.clip((lum - 10) / 70, 0, 1), alpha)
        # Quầng phép: màu lam, lục hoặc tím, tắt dần vào nền.
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        sat = np.maximum(g, b) - np.minimum(np.minimum(r, g), b)
        glow = (sat > np.where(lum < 60, 0.25, 0.42) * lum) & (b > r * 1.05) & (lum < 130)
        halo = np.asarray(near.resize((im.width // 4, im.height // 4)).filter(ImageFilter.MaxFilter(17))
                          .resize(im.size)) > 0
        alpha = np.where(glow & halo & ~bg, np.minimum(alpha, np.clip((lum - 8) / 122, 0, 1)), alpha)
    else:
        alpha = np.where(edge & ~bg, np.clip((lum - 8) / 34, 0, 1), alpha)
    safe = np.maximum(alpha, 0.12)[..., None]
    color = np.where((alpha < 1)[..., None], np.clip(rgb / safe, 0, 255), rgb)
    return Image.fromarray(np.dstack([color, alpha * 255]).astype(np.uint8), 'RGBA')


def scaled(im, w, h):
    """Thu nhỏ với alpha nhân trước để mép không ám màu."""
    a = np.asarray(im).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    ch = [Image.fromarray(a[..., i], 'F').resize((w, h), Image.LANCZOS) for i in range(4)]
    o = np.stack([np.asarray(c) for c in ch], axis=2)
    al = np.clip(o[..., 3:], 0, 255)
    o[..., :3] = np.where(al > 1, o[..., :3] * 255 / np.maximum(al, 1), 0)
    o[..., 3:] = al
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA')


def components(alpha):
    """Các mảng liền nhau trên ảnh thu nhỏ 4 lần: (mặt nạ, tâm x, tâm y, cỡ)."""
    small = np.asarray(alpha.resize((alpha.width // 4, alpha.height // 4), Image.BOX)) > 10
    lab, n = label(small)
    out = []
    for i in range(1, n + 1):
        m = lab == i
        yy, xx = np.nonzero(m)
        if len(xx) >= 3:
            out.append((m, xx.mean() * 4, yy.mean() * 4, len(xx)))
    return out


def split(im, cols, rows, cw, ch, left=0, top=0):
    """Chia tấm thành các ô, mỗi mảng hình thuộc trọn về ô chứa tâm của nó (gậy, áo choàng, tia nước lấn ô vẫn đủ)."""
    a = im.getchannel('A')
    parts = components(a)
    masks = [np.zeros((im.height // 4, im.width // 4), bool) for _ in range(cols * rows)]
    for m, x, y, n in parts:
        c, r = int((x - left) // cw), int((y - top) // ch)
        if n < 3 or not (0 <= c < cols and 0 <= r < rows):
            continue
        masks[r * cols + c] |= m
    out = []
    base = np.asarray(im)
    for m in masks:
        big = np.asarray(Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(3))
                         .resize((im.width // 4 * 4, im.height // 4 * 4), Image.NEAREST))
        full = np.zeros((im.height, im.width), np.uint8)
        full[:big.shape[0], :big.shape[1]] = big
        o = base.copy()
        o[..., 3] = np.where(full > 0, o[..., 3], 0)
        out.append(Image.fromarray(o, 'RGBA'))
    return out


def solid(im):
    return np.asarray(im.getchannel('A')) > 128


def best_shift(new, old):
    """Dời ảnh mới cho khớp ảnh mẫu nhất, để chân không trượt giữa các khung (tương quan chéo bằng FFT)."""
    n = 1024
    a = np.fft.rfft2(solid(new).astype(np.float32), (n, n))
    b = np.fft.rfft2(solid(old).astype(np.float32), (n, n))
    both = np.fft.irfft2(b * np.conj(a), (n, n))
    dy, dx = np.unravel_index(int(both.argmax()), both.shape)
    iou = both.max() / (solid(new).sum() + solid(old).sum() - both.max())
    return float(iou), int(dx) - (n if dx > n // 2 else 0), int(dy) - (n if dy > n // 2 else 0)


def put(cell, im, dx, dy):
    """Đặt ảnh vào ô, trả về số điểm ảnh đặc bị cắt ở mép."""
    t = Image.new('RGBA', (cell, cell))
    t.paste(im, (dx, dy))
    return t, int(solid(im).sum() - solid(t).sum())


def wukong(tier):
    im = key_black(Image.open(os.path.join(SRC, f'wukong_t{tier}.png')), False)
    ref = Image.open(os.path.join(ROOT, 'public/assets/hero-art/celestial.webp')).convert('RGBA')
    c = WK
    out = Image.new('RGBA', (c['cell'] * 4, c['cell'] * 3))
    log = []
    for i, part in enumerate(split(im, 4, 3, c['col'], c['row'], c['left'])):
        box = part.getbbox()
        part = part.crop(box)
        s = c['scale']
        part = scaled(part, round(part.width * s), round(part.height * s))
        x, y = i % 4 * c['cell'], i // 4 * c['cell']
        iou, dx, dy = best_shift(part, ref.crop((x, y, x + c['cell'], y + c['cell'])))
        t, lost = put(c['cell'], part, dx, dy)
        out.paste(t, (x, y))
        log.append(f'{i}:{iou:.2f}' + (f' cắt {lost}' if lost else ''))
    out.save(os.path.join(OUT, 'wukong', f'sheet_t{tier}.webp'), quality=90, method=6)
    return f'wukong {tier}: ' + ', '.join(log)


def vanlong(tier):
    im = key_black(Image.open(os.path.join(SRC, f'vanlong_t{tier}.png')), True)
    c = VL
    cw, ch = im.width * c['w'] / 4, im.height * c['h'] / 6
    sx, sy = c['cell'] / cw, c['cell'] / ch
    log = []
    cells = split(im, 4, 6, cw, ch)
    for k, name in enumerate((f't{tier}', 'skills' if tier == 3 else f'skills_t{tier}')):
        out = Image.new('RGBA', (c['cell'] * 4, c['cell'] * 3))
        for i in range(12):
            j = k * 12 + i
            part = cells[j]
            x0, y0 = j % 4 * cw, j // 4 * ch
            box = part.getbbox()
            part = part.crop(box)
            part = scaled(part, round(part.width * sx), round(part.height * sy))
            dx = round((box[0] - x0) * sx)
            # Đáy mây của mọi khung nằm cùng một mức.
            dy = c['ay'] + 2 - part.height
            t, lost = put(c['cell'], part, dx, dy)
            out.paste(t, (i % 4 * c['cell'], i // 4 * c['cell']))
            if lost:
                log.append(f'{j} cắt {lost}')
        out.save(os.path.join(OUT, 'vanlong', f'{name}.webp'), quality=90, method=6)
    return f'vanlong {tier}: ' + (', '.join(log) or 'không khung nào bị cắt')


def job(arg):
    hero, tier = arg.split(':')
    return (wukong if hero == 'wukong' else vanlong)(int(tier))


if __name__ == '__main__':
    jobs = sys.argv[1:] or [f'wukong:{t}' for t in (1, 2, 3, 4)] + [f'vanlong:{t}' for t in (1, 2, 3, 4, 5)]
    with Pool(min(4, len(jobs))) as pool:
        for line in pool.imap_unordered(job, jobs):
            print(line)
