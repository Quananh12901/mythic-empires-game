"""
Tách nền đen và cắt tranh tướng do Gemini vẽ (assets-src/heroes/gemini/<tướng>_t<bậc>.png).

- wukong: 12 tư thế 4×3 -> public/assets/heroes/wukong/sheet_t<bậc>.webp, ô 320×320, điểm đặt chân (144, 275),
  cùng cỡ với assets/hero-art/celestial.webp (bậc V, tranh ChatGPT).
- vanlong: 24 tư thế 4×6 -> public/assets/heroes/vanlong/t<bậc>.webp và skills_t<bậc>.webp (bậc III là skills.webp),
  ô 300×300, mây đặt tại (146, 286).
- Năm tướng một bậc (ONE_LOOK): 24 tư thế 4×6 trên nền một màu -> t1.webp và skills_t1.webp. Ô rộng vừa đủ tư thế
  xoải nhất của từng tướng; cỡ ô và điểm đặt chân ghi vào src/config/sheetHeroes.json.
  Tướng có trong RUNS lấy bốn khung chạy từ tấm riêng <tướng>_chay.png, vì tấm chính vẽ mọi khung cùng một chân đưa trước.

Phần tranh chỉ chiếm góc trên trái của tấm gốc (lề phải và dưới để trống cho dấu của Gemini), nên cắt theo LAYOUT.

Chạy: python tools/cut_gemini_heroes.py            (mọi tấm)
      python tools/cut_gemini_heroes.py vanlong:3  (một tấm)
      python tools/cut_gemini_heroes.py nhaiti:1   (tướng một bậc)
"""
import json
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src', 'heroes', 'gemini')
OUT = os.path.join(ROOT, 'public', 'assets', 'heroes')

# Ngộ Không: khuôn 2688×1512, bước cột 620 (lề trái 20), chân mỗi hàng ở y = 452 + 462 × hàng.
WK = dict(col=620, left=20, row=462, foot=452, cell=320, scale=0.55)
# Vân Long: phần tranh chiếm 0,9 × 0,92 tấm.
VL = dict(w=0.9, h=0.92, cell=300, ax=146, ay=286)


# Tướng một bậc: chiều cao thế đứng trong ô (px).
ONE_LOOK = {'nguumavuong': 262, 'nhaiti': 246, 'giacatluong': 252, 'hangnga': 250, 'thanhsuong': 250}

# Dáng chạy đổi chân. Tấm <tướng>_chay.png có 8 tư thế (4×2, đánh số từ 1), lấy bốn tư thế theo đúng thứ tự một chu kỳ:
# chân gần vươn trước, chân gần trụ hoặc chân xa co lên, chân xa vươn trước, chân gần co lên trước.
# Gemini tô hai chân như nhau nên nhìn không biết chân nào, phải nhuộm lại: chân xa luôn tối, chân gần luôn sáng.
# `k`: tỉ lệ thu nhỏ để đầu và thân bằng đúng các khung khác. `paint`: tư thế -> danh sách (kiểu nhuộm, đa giác theo
# điểm ảnh của tư thế đã cắt). Đa giác lấn ra nền cũng không sao, chỉ cạnh giáp thân mới cần đúng nét vẽ.
# Kiểu nhuộm: 'fur' tô lông cho chân vẽ đen đặc; 'dusk' chìm về xanh đen; 'shade', 'deep' hạ sáng; 'light' nâng sáng.
RUNS = {
    'nguumavuong': dict(k=0.39, poses=(1, 2, 5, 8), paint={
        1: [('fur', [(60, 480), (200, 480), (262, 520), (262, 580), (190, 585), (140, 660), (60, 660)])],
        2: [('warm', [(140, 480), (255, 480), (300, 520), (300, 565), (235, 565), (215, 630), (140, 630)])],
        5: [('fur', [(400, 525), (500, 525), (545, 655), (545, 680), (440, 680), (400, 590)])],
        8: [('fur', [(80, 500), (262, 500), (262, 590), (195, 590), (170, 690), (80, 690)])],
    }),
    'nhaiti': dict(k=0.343, poses=(1, 2, 5, 7), paint={
        1: [('dusk', [(20, 570), (20, 480), (95, 425), (130, 415), (170, 425), (200, 422), (225, 420), (285, 429), (300, 420), (318, 402), (330, 396),
                      (330, 438), (312, 455), (300, 475), (288, 502), (262, 530), (150, 540), (110, 570)])],
        5: [('dusk', [(418, 370), (440, 386), (462, 402), (486, 409), (496, 421), (530, 430), (530, 560), (632, 580), (632, 642), (540, 642), (460, 606),
                      (458, 540), (436, 490), (422, 481), (404, 456), (398, 440), (406, 405), (416, 385)])],
    }),
    'thanhsuong': dict(k=0.348, poses=(1, 4, 3, 8), paint={
        1: [('shade', [(50, 575), (50, 480), (70, 466), (112, 473), (150, 468), (190, 450), (197, 443), (211, 440), (224, 410), (230, 410), (257, 440),
                       (277, 463), (265, 481), (245, 499), (200, 506), (110, 512), (92, 575)])],
        4: [('deep', [(272, 405), (300, 390), (326, 367), (350, 357), (364, 361), (402, 394), (418, 430), (408, 462), (388, 480), (366, 482), (343, 498),
                      (322, 478), (304, 460), (325, 444), (325, 430), (312, 424)]),
             ('deep', [(298, 490), (327, 518), (308, 547), (308, 580), (316, 612), (290, 618), (244, 562), (244, 540), (270, 518)]),
             ('light', [(26, 580), (70, 552), (95, 520), (120, 490), (136, 475), (138, 460), (155, 450), (171, 430), (196, 415), (214, 407), (222, 411),
                        (245, 437), (206, 481), (196, 497), (172, 513), (142, 541), (108, 577), (106, 622), (118, 645), (26, 645)])],
        3: [('deep', [(264, 391), (300, 375), (330, 365), (346, 371), (376, 396), (406, 440), (426, 470), (424, 500), (444, 560), (462, 583), (522, 572),
                      (535, 597), (455, 650), (428, 612), (383, 520), (354, 502), (348, 476), (343, 461), (300, 428)]),
             ('light', [(34, 560), (34, 520), (56, 470), (74, 455), (100, 465), (130, 462), (170, 448), (180, 441), (190, 435), (205, 430), (213, 412),
                        (222, 407), (249, 440), (265, 460), (246, 486), (226, 499), (185, 503), (102, 505), (78, 545)])],
        8: [('shade', [(40, 660), (40, 580), (70, 556), (98, 525), (124, 490), (137, 480), (139, 462), (155, 454), (165, 440), (178, 426), (212, 408),
                       (222, 403), (255, 436), (211, 491), (196, 514), (166, 522), (112, 572), (102, 592), (102, 625), (112, 645), (106, 660)])],
    }),
}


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


def clear_star(rgb):
    """Trả lại màu gốc dưới dấu sao mờ của Gemini: sao phủ trắng với độ mờ biết trước, đo trên tấm có sao nằm gọn giữa nền trơn."""
    ref = np.asarray(Image.open(os.path.join(SRC, 'thanhsuong_t1.png')).convert('RGB')).astype(np.float32)
    h, w, _ = rgb.shape
    if ref.shape != rgb.shape:
        sys.exit('clear_star: tấm khác cỡ 1752×2336, dấu sao không còn ở chỗ đã đo')
    area = np.s_[int(h * .925):int(h * .975), int(w * .905):int(w * .957)]
    a = np.clip((ref[area][..., 1:2] - 4) / 251, 0, 1)
    out = rgb.copy()
    out[area] = np.clip((rgb[area] - 255 * a) / (1 - a), 0, 255)
    return out


def rosy(c):
    """Dải lụa trong mờ của Hằng Nga vẽ đè lên nền xanh lá nên ngả vàng xanh: kéo về hồng phấn, giữ độ sáng.
    Tấm này không có vật màu vàng; da (đỏ hơn hẳn xanh lá) và ngọc (đỏ thấp hơn xanh dương) không bị đụng tới."""
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    top = np.maximum(c.max(axis=-1), 1)
    k = np.clip((g - b) / top / 0.05 - 0.2, 0, 1) * np.clip((g - r + 26) / 16, 0, 1) * np.clip((r - b + 8) / 12, 0, 1)
    light = (0.3 * r + 0.59 * g + 0.11 * b)[..., None]
    pink = light * np.array([1.11, 0.945, 1.0], np.float32)
    return np.clip(c + (pink - c) * k[..., None], 0, 255)


def key_colour(im, lo=0.05, hi=0.94, star=True):
    """Tách nền một màu (hồng, hoặc xanh lá cho Hằng Nga vì áo hồng) theo lượng màu nền lẫn trong từng điểm,
    rồi trừ màu nền khỏi mép để không còn viền hồng hay viền xanh. `star=False`: dấu sao không đè lên hình nào, khỏi xoá."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    if star:
        rgb = clear_star(rgb)
    bg = np.median(np.concatenate([rgb[:6].reshape(-1, 3), rgb[:, -10:].reshape(-1, 3)]), axis=0)
    high, low = ([1], [0, 2]) if bg[1] > 200 else ([0, 2], [1])

    def amount(c):
        return c[..., high].min(axis=-1) - c[..., low].max(axis=-1)

    mix = np.clip((amount(rgb) / amount(bg) - lo) / (hi - lo), 0, 1)
    alpha = 1 - mix
    color = np.clip((rgb - mix[..., None] * bg) / np.maximum(alpha, 0.08)[..., None], 0, 255)
    # Vành sát nền còn ám màu nền thì hạ kênh nền về ngang các kênh kia.
    near = np.asarray(Image.fromarray(((mix > 0.5) * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(9))) > 0
    cast = np.clip(amount(color), 0, None) * near
    for c in high:
        color[..., c] -= cast
    if bg[1] > 200:
        color = rosy(color)
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


def spans(line, least=20):
    """Các đoạn liền nhau có hình trên một hàng (cột) đã gộp, bỏ vụn ngắn hơn `least`."""
    d = np.diff(np.concatenate([[0], line.astype(np.int8), [0]]))
    return [(int(a), int(b)) for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]) if b - a >= least]


def trunk(im):
    """Hoành độ giữa thân: bào mòn hình tới khi tay, đuôi, dải lụa và vũ khí mất hết, chỉ còn khối thân dày."""
    small = im.getchannel('A').resize((im.width // 4, im.height // 4), Image.BOX).point(lambda v: 255 if v > 128 else 0)
    core = Image.new('L', (small.width + 8, small.height + 8))
    core.paste(small, (4, 4))
    full = np.count_nonzero(np.asarray(core))
    while True:
        thin = core.filter(ImageFilter.MinFilter(3))
        if np.count_nonzero(np.asarray(thin)) < full * 0.3:
            break
        core = thin
    return (np.nonzero(np.asarray(core))[1].mean() - 4) * 4 + 2


def dye(im, kind, points):
    """Nhuộm một chân của dáng chạy (xem RUNS)."""
    mask = Image.new('L', im.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32)[..., None] / 255
    a = np.asarray(im).astype(np.float32)
    c, lum = a[..., :3], a[..., :3].max(axis=2, keepdims=True)
    if kind == 'fur':
        # Chân vẽ đen đặc: tô nâu sẫm, giữa ống chân sáng hơn mép để ra khối tròn, mép vẫn đen làm nét viền.
        black = (lum[..., 0] < 46) & (a[..., 3] > 128) & (m[..., 0] > 0.5)
        soft = np.asarray(Image.fromarray((black * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(13))).astype(np.float32) / 255
        lit = np.roll(soft, (4, 7), (0, 1)) - np.roll(soft, (-4, -7), (0, 1))
        k = np.clip((soft - 0.42) * 1.9 - lit * 1.5, 0, 1)[..., None]
        new = np.where(black[..., None], np.array([30, 23, 22], np.float32) + k * np.array([62, 43, 35], np.float32), c)
    elif kind == 'warm':
        new = c * 0.72 + np.array([78, 57, 48], np.float32) * 0.28
    elif kind == 'dusk':
        new = c * 0.42 + np.array([42, 44, 64], np.float32) * 0.58
    elif kind == 'shade':
        new = c * np.array([0.72, 0.74, 0.84], np.float32)
    elif kind == 'deep':
        new = c * np.array([0.58, 0.61, 0.73], np.float32)
    else:
        # Nét viền giữ nguyên, chỉ phần vải sáng lên.
        new = c * (1 + 0.34 * np.clip((lum - 80) / 50, 0, 1))
    a[..., :3] = np.clip(c + (new - c) * m, 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def run_poses(hero):
    """Bốn khung chạy từ tấm riêng, đã nhuộm chân và thu về cỡ của tấm chính: (ảnh, từ mép trái tới giữa thân, từ mép trên tới đất)."""
    run = RUNS[hero]
    im = key_colour(Image.open(os.path.join(SRC, f'{hero}_chay.png')), star=False)
    alpha = np.asarray(im.getchannel('A')).copy()
    alpha[int(im.height * .87):, int(im.width * .92):] = 0   # dấu sao ở góc
    lab, n = label(alpha > 40)
    size = np.bincount(lab.ravel(), minlength=n + 1).astype(np.float64)
    ys, xs = np.nonzero(lab)
    cx, cy = (np.bincount(lab[ys, xs], v, n + 1) / np.maximum(size, 1) for v in (xs, ys))
    size[0] = 0
    big = sorted((i for i in range(1, n + 1) if size[i] > 40000), key=lambda i: (cy[i] > im.height / 2, cx[i]))
    if len(big) != 8:
        sys.exit(f'{hero}: tấm dáng chạy có {len(big)} hình, cần 8')
    # Mảnh rời (đuôi tóc, dải lụa) về với hình gần nhất. Nhai Tí đứng chờm cột nhau nên không cắt theo cột được.
    own = np.zeros(n + 1, int)
    for i in range(1, n + 1):
        if size[i] >= 12:
            own[i] = 1 + (big.index(i) if i in big else min(range(8), key=lambda b: (cx[i] - cx[big[b]]) ** 2 + (cy[i] - cy[big[b]]) ** 2))
    who = own[lab]
    out = []
    for p in run['poses']:
        m = who == p
        yy, xx = np.nonzero(m.any(axis=1))[0], np.nonzero(m.any(axis=0))[0]
        # Viền 6 điểm quanh hình: các đa giác trong RUNS đo theo ảnh cắt như vậy.
        cut = np.asarray(im.crop((int(xx[0]) - 6, int(yy[0]) - 6, int(xx[-1]) + 7, int(yy[-1]) + 7))).copy()
        cut[..., 3] = np.where(m, alpha, 0)[int(yy[0]) - 6:int(yy[-1]) + 7, int(xx[0]) - 6:int(xx[-1]) + 7]
        cut = Image.fromarray(cut)
        for kind, points in run['paint'].get(p, ()):
            cut = dye(cut, kind, points)
        cut = cut.crop((3, 3, cut.width - 3, cut.height - 3))
        k = run['k']
        out.append((scaled(cut, round(cut.width * k), round(cut.height * k)), round(trunk(cut) * k), round((cut.height - 3) * k)))
    return out


def one_look(hero):
    im = key_colour(Image.open(os.path.join(SRC, f'{hero}_t1.png')))
    ink = np.asarray(im.getchannel('A')) > 90
    rows = spans(ink.any(axis=1), 120)
    poses = []
    for r, (t, b) in enumerate(rows):
        cols = spans(ink[t:b].any(axis=0), 60)
        if len(rows) != 6 or len(cols) != 4:
            sys.exit(f'{hero}: hàng {r} có {len(cols)} hình, cả tấm có {len(rows)} hàng; cần 4 hình × 6 hàng')
        cut = []
        for x0, x1 in cols:
            ys = np.nonzero(ink[t:b, x0:x1].any(axis=1))[0]
            box = (x0 - 3, max(0, t + int(ys[0]) - 3), x1 + 3, min(im.height, t + int(ys[-1]) + 4))
            piece = im.crop(box)
            cut.append((piece, box, box[0] + trunk(piece)))
        ground = max(box[3] for _, box, _ in cut) - 3
        poses += [(piece, mid - box[0], ground - box[1]) for piece, box, mid in cut]
    k = ONE_LOOK[hero] / (poses[0][2] - 3)
    # (ảnh đã thu, từ mép trái tới giữa thân, từ mép trên tới mặt đất)
    small = [(scaled(p, round(p.width * k), round(p.height * k)), round(mx * k), round(gy * k)) for p, mx, gy in poses]
    if hero in RUNS:
        small[4:8] = run_poses(hero)
    ax = max(mx for _, mx, _ in small) + 2
    ay = max(gy for _, _, gy in small) + 2
    fw = ax + max(p.width - mx for p, mx, _ in small) + 2
    fh = ay + max(p.height - gy for p, _, gy in small) + 2
    fw, fh = fw + fw % 2, fh + fh % 2
    folder = os.path.join(OUT, hero)
    os.makedirs(folder, exist_ok=True)
    for name, part in (('t1', small[:12]), ('skills_t1', small[12:])):
        out = Image.new('RGBA', (fw * 4, fh * 3))
        for i, (p, mx, gy) in enumerate(part):
            out.paste(p, (i % 4 * fw + ax - mx, i // 4 * fh + ay - gy))
        out.save(os.path.join(folder, f'{name}.webp'), quality=90, method=6)
    cell = dict(fw=fw, fh=fh, anchorX=ax, anchorY=ay, refHeight=ONE_LOOK[hero])
    return hero, cell


def write_meta(cells, forms=None):
    """Ghi cỡ ô của các tướng một bậc vào sheetHeroes.json, giữ nguyên phần của tướng khác. `forms`: cỡ ô của dạng biến hình."""
    path = os.path.join(ROOT, 'src', 'config', 'sheetHeroes.json')
    with open(path, encoding='utf-8') as f:
        meta = json.load(f)
    for hero, cell in cells.items():
        meta[hero] = {'tiers': {'1': cell}, 'skills': cell}
        if forms and hero in forms:
            meta[hero]['transform'] = forms[hero]
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(meta, f, indent=2)
        f.write('\n')


def job(arg):
    hero, tier = arg.split(':')
    if hero in ONE_LOOK:
        return one_look(hero)
    return (wukong if hero == 'wukong' else vanlong)(int(tier))


if __name__ == '__main__':
    jobs = sys.argv[1:] or [f'wukong:{t}' for t in (1, 2, 3, 4)] + [f'vanlong:{t}' for t in (1, 2, 3, 4, 5)] + [f'{h}:1' for h in ONE_LOOK]
    cells = {}
    with Pool(min(4, len(jobs))) as pool:
        for line in pool.imap_unordered(job, jobs):
            print(line)
            if isinstance(line, tuple):
                cells[line[0]] = line[1]
    if cells:
        write_meta({h: cells[h] for h in ONE_LOOK if h in cells})
