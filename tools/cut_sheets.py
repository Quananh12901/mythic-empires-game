"""Cắt các tấm tranh lưới do Gemini vẽ (thẻ chế độ, rương và huy hiệu, dân làng, đồ trang trí) ra từng ảnh nhỏ.

Hai kiểu nền: khung chữ nhật ngăn bằng vạch đen (thẻ chế độ) và vật rời trên nền hồng trơn. Với nền hồng, mỗi mảng hình
thuộc về ô chứa tâm của nó, nên tia sáng hay cán vũ khí lấn ô vẫn đi cùng vật. Ô cuối của mọi tấm để trống cho dấu của Gemini.

Chạy: python tools/cut_sheets.py            (mọi tấm có trong assets-src)
      python tools/cut_sheets.py modes icons (chỉ vài tấm)
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_gemini_heroes import label, scaled  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src'
OUT = ROOT / 'public' / 'assets'


def save(im, path, quality=88, alpha=100):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, 'WEBP', quality=quality, method=6, alpha_quality=alpha)
    print(f'{path.relative_to(ROOT).as_posix()}  {im.width}x{im.height}  {path.stat().st_size // 1024} KB')


def key_flat(im, glow=False):
    """Bỏ nền một màu. Màu nền lấy ở viền ảnh; chỉ mảng nền nối với mép (hoặc lỗ hổng đủ lớn) mới trong suốt.

    `glow`: tấm có quầng sáng loang vào nền hồng. Chỗ còn ám hồng được tính là pha với nền rồi tách ra. Đừng bật cho tấm có vật
    màu hồng thật (hoa), vì chúng sẽ bị mờ."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    rim = np.concatenate([rgb[:12].reshape(-1, 3), rgb[-12:].reshape(-1, 3), rgb[:, :12].reshape(-1, 3), rgb[:, -12:].reshape(-1, 3)])
    bg = np.median(rim, axis=0)
    dist = np.abs(rgb - bg).max(axis=2)
    # Góc dưới phải có dấu của Gemini (ô cuối luôn để trống): coi như nền.
    h, w = dist.shape
    dist[int(h * 0.875):int(h * 0.975), int(w * 0.93):int(w * 0.985)] = 0
    lab, n = label(dist < 34)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    drop = area > 160
    for side in (lab[0], lab[-1], lab[:, 0], lab[:, -1]):
        drop[np.unique(side)] = True
    drop[0] = False
    out = drop[lab]
    near = np.asarray(Image.fromarray((out * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(9))) > 0
    alpha = np.where(out, 0.0, 1.0)
    # Vành sát nền là điểm pha màu: độ mờ theo khoảng cách tới màu nền, rồi trừ phần màu nền ra.
    alpha = np.where(near & ~out, np.clip((dist - 20) / 105, 0, 1), alpha)
    a = np.maximum(alpha, 0.08)[..., None]
    soft = near & (alpha < 1)
    if glow:
        # Độ ám hồng: 1 ở màu nền, 0 ở vàng, cam, tím, đỏ sẫm.
        def pink(c):
            return np.minimum(np.minimum(c[..., 2] - c[..., 1], c[..., 0] - c[..., 1]), c[..., 0] - c[..., 2] + 20)
        mix = np.clip(pink(rgb) / pink(bg), 0, 1)
        hit = (mix > 0.1) & ~out
        alpha = np.where(hit, np.minimum(alpha, 1 - mix), alpha)
        a = np.maximum(alpha, 0.08)[..., None]
        soft |= hit
    color = np.where(soft[..., None], np.clip((rgb - (1 - a) * bg) / a, 0, 255), rgb)
    # Còn ám hồng ở vành thì hạ đỏ và lam về gần lục.
    cast = np.minimum(color[..., 0], color[..., 2]) - color[..., 1]
    pull = np.where(near, np.clip(cast, 0, None), 0) * (bg[0] > 200 and bg[1] < 120)
    color[..., 0] -= pull * 0.85
    color[..., 2] -= pull
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


def key_diff(im, pink=False, lo=0.05, hi=0.93):
    """Tách nền xanh dương, xanh lá hoặc hồng theo lượng màu nền còn lẫn trong từng điểm. Mép mờ, quầng phép và vệt sáng giữ được
    độ trong. Không dùng khi vật có màu trùng nền. `pink` cho nền hồng (đỏ và lam cùng cao)."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    rim = np.concatenate([rgb[:12].reshape(-1, 3), rgb[-12:].reshape(-1, 3), rgb[:, :12].reshape(-1, 3), rgb[:, -12:].reshape(-1, 3)])
    bg = np.median(rim, axis=0)
    high = [0, 2] if pink else [int(bg.argmax())]
    low = [i for i in range(3) if i not in high]
    amount = lambda c: c[..., high].min(axis=-1) - c[..., low].max(axis=-1)
    mix = np.clip((amount(rgb) / amount(bg) - lo) / (hi - lo), 0, 1)
    alpha = 1 - mix
    color = np.clip((rgb - mix[..., None] * bg) / np.maximum(alpha, 0.06)[..., None], 0, 255)
    # Chỗ trong mờ còn ám màu nền: hạ kênh nền xuống dưới các kênh còn lại.
    soft = (alpha < 0.98)[..., None]
    cap = color[..., low].max(axis=-1, keepdims=True) * 0.86
    color[..., high] = np.where(soft & (len(high) == 1), np.minimum(color[..., high], cap), color[..., high])
    # Dấu của Gemini ở góc dưới phải.
    h, w = alpha.shape
    alpha[int(h * 0.9):int(h * 0.972), int(w * 0.924):int(w * 0.978)] = 0
    return Image.fromarray(np.dstack([color, alpha * 255]).astype(np.uint8), 'RGBA')


def objects(im, cols, rows, area=(0, 0, 1, 1), least=40):
    """Trả về danh sách ảnh đã xén sát theo thứ tự ô (trái sang phải, trên xuống dưới), kèm khung (x0, y0, x1, y1). Ô trống là None."""
    w, h = im.size
    x0, y0, x1, y1 = area[0] * w, area[1] * h, area[2] * w, area[3] * h
    alpha = im.getchannel('A')
    small = np.asarray(alpha.resize((w // 4, h // 4), Image.BOX)) > 12
    lab, n = label(small)
    owner = np.full(n + 1, -1)
    for i in range(1, n + 1):
        yy, xx = np.nonzero(lab == i)
        if len(xx) < 6:
            continue
        cx, cy = xx.mean() * 4, yy.mean() * 4
        c, r = int((cx - x0) / (x1 - x0) * cols), int((cy - y0) / (y1 - y0) * rows)
        if 0 <= c < cols and 0 <= r < rows:
            owner[i] = r * cols + c
    result = []
    for k in range(cols * rows):
        m = np.isin(lab, np.nonzero(owner == k)[0])
        if m.sum() < least:
            result.append(None)
            continue
        mask = np.asarray(Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(3)).resize((w, h), Image.NEAREST)) > 0
        a = np.where(mask, np.asarray(alpha), 0).astype(np.uint8)
        yy, xx = np.nonzero(a > 10)
        box = (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1)
        piece = im.copy()
        piece.putalpha(Image.fromarray(a, 'L'))
        result.append((piece.crop(box), box))
    return result


def fit(im, size, pad=0.02, foot=False):
    """Thu vật vừa ô vuông `size`; `foot` thì đặt sát đáy, không thì đặt giữa."""
    room = size * (1 - pad * 2)
    k = min(room / im.width, room / im.height)
    small = scaled(im, max(1, round(im.width * k)), max(1, round(im.height * k)))
    cell = Image.new('RGBA', (size, size))
    y = size - small.height - round(size * pad) if foot else (size - small.height) // 2
    cell.alpha_composite(small, ((size - small.width) // 2, y))
    return cell


def modes():
    """Bảy thẻ chế độ cắt từ tấm lưới 3×3 ngăn bằng vạch đen. Bốn thẻ trên sân làng vẽ riêng mỗi thẻ một tấm.
    Khung cắt (lề trái, lề trên, bề ngang) tính theo phần của ảnh gốc, tấm nào cũng tránh góc dưới phải có dấu của Gemini.
    Thẻ Đánh làng rộng gấp đôi thẻ khác nên giữ cỡ lớn hơn."""
    for name, wide, left, top, part in (('assault', 1200, 0, 0.02, 0.93), ('hold', 720, 0, 0.02, 0.93), ('tide', 720, 0.116, 0.1, 0.774), ('pvp', 720, 0.04, 0, 0.92)):
        one = Image.open(SRC / 'campaign' / f'mode_{name}.png').convert('RGB')
        x, y, w = one.width * left, one.height * top, one.width * part
        size = (wide, round(wide * 393 / 720))
        save(one.resize(size, Image.LANCZOS, (x, y, x + w, y + w * 393 / 720)), OUT / 'campaign' / f'mode_{name}.webp', 82)
    im = Image.open(SRC / 'campaign' / 'modes_sheet.png').convert('RGB')
    names = ['tower', 'defense', 'siege', 'endless', 'map', 'duel', None, 'wits']
    xs, ys = [10, 407, 804], [8, 231, 453.5]
    k = im.width / 1200
    for i, name in enumerate(names):
        if not name:
            continue
        x, y = xs[i % 3] * k + 6, ys[i // 3] * k + 6
        card = im.crop((round(x), round(y), round(x + 386 * k - 12), round(y + 213 * k - 12)))
        save(card.resize((720, round(720 * card.height / card.width)), Image.LANCZOS), OUT / 'campaign' / f'mode_{name}.webp', 82)


def icons():
    """Rương, huy hiệu thắng thua, huy hiệu năm kỷ nguyên, đuốc và sách."""
    names = ['chest_closed', 'chest_open', 'crest_win', 'crest_lose', 'age_1', 'age_2', 'age_3', 'age_4', 'age_5', 'torch', 'book', None]
    im = key_flat(Image.open(SRC / 'result' / 'icons_sheet.png'), glow=True)
    got = objects(im, 4, 3, (0.14, 0.05, 0.875, 0.945))
    for name, obj in zip(names, got):
        if name and obj:
            save(fit(obj[0], 256), OUT / 'result' / f'{name}.webp', 88)


def atlas(cells, cols, cw, ch, path, quality=88):
    """Xếp các ảnh nhỏ đã nằm gọn trong ô (cw×ch) thành một tấm lưới 1024×512, để game chỉ tải một tệp.
    Cạnh là luỹ thừa của 2 thì WebGL mới tạo được mipmap, vật thu nhỏ trong làng không bị rỗ."""
    out = Image.new('RGBA', (1024, 512))
    for i, c in enumerate(cells):
        if c:
            out.alpha_composite(c, (i % cols * cw, i // cols * ch))
    save(out, path, quality)


def folk():
    """Dân làng 8×3. Bốn khung bước đi của một người dùng chung một tỉ lệ; thân trên thẳng hàng để người không giật khi bước."""
    im = key_flat(Image.open(SRC / 'village' / 'folk_sheet.png'), glow=True)
    got = objects(im, 8, 3)
    cw, ch, foot = 128, 170, 166
    groups = [(0, 4), (4, 8), (8, 12), (12, 16), (16, 20), (20, 23)]
    cells = [None] * 24
    for a, b in groups:
        tall = max(got[i][0].height for i in range(a, b))
        k = min(158 / tall, (cw - 6) / max(got[i][0].width for i in range(a, b)))
        for i in range(a, b):
            obj = got[i][0]
            alpha = np.asarray(obj.getchannel('A')).astype(float)
            top = alpha[: int(obj.height * 0.42)].sum(axis=0)
            mid = (top * np.arange(obj.width)).sum() / top.sum() * k
            small = scaled(obj, round(obj.width * k), round(obj.height * k))
            cell = Image.new('RGBA', (cw, ch))
            x = min(max(0, round(cw / 2 - mid)), cw - small.width) if small.width <= cw else 0
            cell.alpha_composite(small, (x, foot - small.height))
            cells[i] = cell
    atlas(cells, 8, cw, ch, OUT / 'village' / 'folk.webp')


def props():
    """Đồ trang trí và con vật 7×4, mỗi vật đứng sát đáy ô."""
    im = key_flat(Image.open(SRC / 'village' / 'props_sheet.png'), glow=True)
    got = objects(im, 7, 4)
    cells = []
    for i, o in enumerate(got):
        if not o:
            cells.append(None)
            continue
        # Bồ câu và bướm bay nên đặt giữa ô, các khung cùng tỉ lệ để vỗ cánh không phình ra thu lại.
        fly = 21 <= i <= 25
        cell = Image.new('RGBA', (146, 128))
        cell.alpha_composite(fit(o[0], 128, 0.02, foot=not fly), (9, 0))
        cells.append(cell)
    atlas(cells, 7, 146, 128, OUT / 'village' / 'props.webp')


def ages():
    """Đồ trang trí của năm kỷ nguyên, lưới 5×2, cùng một tỉ lệ để vật lớn vẫn lớn hơn vật nhỏ."""
    im = key_flat(Image.open(SRC / 'village' / 'ages_sheet.png'), glow=True)
    got = objects(im, 5, 2)
    cw, ch = 204, 256
    k = min((ch - 12) / max(o[0].height for o in got if o), (cw - 8) / max(o[0].width for o in got if o))
    # Ánh sáng trong vòm cổng pha với nền hồng: đổi sang ánh vàng dịu.
    arch = np.asarray(got[9][0]).astype(np.float32)
    lit = (arch[..., 0] > 190) & (arch[..., 2] > 80) & (arch[..., 0] - arch[..., 1] > 34)
    arch[lit, :3] = (255, 226, 150)
    arch[lit, 3] *= 0.5
    got[9] = (Image.fromarray(arch.astype(np.uint8), 'RGBA'), got[9][1])
    cells = []
    for o in got:
        small = scaled(o[0], round(o[0].width * k), round(o[0].height * k))
        cell = Image.new('RGBA', (cw, ch))
        cell.alpha_composite(small, ((cw - small.width) // 2, ch - 6 - small.height))
        cells.append(cell)
    atlas(cells, 5, cw, ch, OUT / 'village' / 'ages.webp')


def fill_holes(mask):
    lab, n = label(~mask)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    return mask | ((lab > 0) & ~np.isin(lab, edge))


def vominh():
    """Boss Vô Minh 4×2 trên nền đen: thân đặc, khói và quầng phép trong mờ. Lật sang phải theo chuẩn của SheetRig."""
    im = Image.open(SRC / 'campaign' / 'vominh_sheet.png').convert('RGB')
    s = im.width / 1200
    rgb = np.asarray(im).astype(np.float32)
    v = rgb.max(axis=2)
    H, W = v.shape
    yy, xx = np.mgrid[0:H, 0:W] / s
    # Quầng phép (toạ độ theo ảnh xem trước 1200×675): sáng bao nhiêu thì đặc bấy nhiêu. Khung không chạm mũ và thân áo.
    glow = np.zeros((H, W), np.float32)
    for l, t, r, b in [(900, 40, 1004, 152), (30, 330, 262, 424), (296, 420, 404, 580), (612, 560, 690, 650)]:
        glow = np.maximum(glow, np.clip(np.minimum(np.minimum(xx - l, r - xx), np.minimum(yy - t, b - yy)) / 9, 0, 1))
    # Quầng xanh quanh bàn tay lúc đứng và lướt: chỉ lấy điểm ngả xanh, tay áo tím giữ đặc.
    cyan = np.clip((rgb[..., 1] - rgb[..., 0] - 3) / 14, 0, 1)
    for cx, cy, r in [(103, 225, 36), (180, 228, 36), (390, 222, 36), (484, 222, 38), (660, 225, 40), (820, 200, 40), (845, 522, 42)]:
        glow = np.maximum(glow, cyan * np.clip((r - np.hypot(xx - cx, yy - cy)) / 8, 0, 1))
    # Vương miện vàng luôn đặc.
    glow = np.where(rgb[..., 0] > rgb[..., 2] + 18, 0, glow)
    solid = Image.fromarray(((v > 38) * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    bright = np.asarray(solid) > 0
    solid = fill_holes(bright)
    # Khoảng trống giữa hai tay đang giơ cầu phép là nền, không phải lỗ hổng trong thân.
    gap = (xx > 104) & (xx < 198) & (yy > 390) & (yy < 437)
    solid = np.where(gap, bright, solid)
    solid = np.asarray(Image.fromarray((solid * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1.2))) / 255
    alpha = np.maximum(solid, np.clip((v - 9) / 60, 0, 1))
    light = np.clip(v * 1.3 / 255, 0, 1)
    alpha = alpha * (1 - glow) + light * glow
    color = np.where((glow > 0)[..., None], rgb / np.maximum(alpha, 0.05)[..., None], rgb)
    # Sáng nhẹ thân áo để đọc được trên sân tối.
    color = np.clip(color, 0, 255)
    color = np.clip(255 * (color / 255) ** 0.86, 0, 255)
    keyed = Image.fromarray(np.dstack([color, alpha * 255]).astype(np.uint8), 'RGBA')

    # Điểm neo của từng ô trong ảnh xem trước: giữa thân áo và mặt đất.
    ground = 313
    anchors = [(160, 0), (446, 0), (770, 0), (1058, 0), (152, 1), (486, 1), (772, 1), (1052, 1)]
    # Bộ vẽ dùng ô 3 khi trúng đòn: đổi chỗ tư thế co người (ô 7) với tư thế gom phép (ô 3).
    order = [0, 1, 2, 7, 4, 5, 6, 3]
    cell, foot, tall = 300, 286, 236
    k = tall / 284
    sheet = Image.new('RGBA', (cell * 4, cell * 2))
    for slot, i in enumerate(order):
        ax, row = anchors[i]
        gy = ground + row * 337.5
        x0, y0 = 300 * (i % 4), 337.5 * row
        box = (round(x0 * s), round(y0 * s), round((x0 + 300) * s), round((y0 + 337.5) * s))
        piece = keyed.crop(box)
        a = np.asarray(piece.getchannel('A')).astype(np.float32)
        ph, pw = a.shape
        # Mờ dần ở mép ô: luồng phép và quầng sáng bị cắt ngang ở đó.
        fade = 34 * s if i == 5 else 15 * s
        rx = np.minimum(np.arange(pw), pw - 1 - np.arange(pw)) / fade
        ry = np.minimum(np.arange(ph), ph - 1 - np.arange(ph)) / (15 * s)
        a = a * np.clip(rx, 0, 1)[None, :] * np.clip(ry, 0, 1)[:, None]
        if i == 7:
            a[round(250 * s):, round(215 * s):] = 0  # dấu của Gemini
        piece.putalpha(Image.fromarray(a.astype(np.uint8), 'L'))
        small = scaled(piece, round(300 * k), round(337.5 * k)).transpose(Image.FLIP_LEFT_RIGHT)
        dx = (x0 + 300 - ax) * k  # khoảng cách từ mép trái tới điểm neo sau khi lật
        tile = Image.new('RGBA', (cell, cell))
        ox, oy = round(cell / 2 - dx), round(foot - (gy - y0) * k)
        src = small.crop((max(0, -ox), max(0, -oy), min(small.width, cell - ox), min(small.height, cell - oy)))
        tile.alpha_composite(src, (max(0, ox), max(0, oy)))
        sheet.alpha_composite(tile, (slot % 4 * cell, slot // 4 * cell))
    save(sheet, OUT / 'hero-art' / 'units' / 'voMinh.webp', 88)


def heal(im, cx, cy, r):
    """Che dấu của Gemini (tâm cx, cy, bán kính r): chép một mảng gần đó có viền khớp nhất rồi hoà mép."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    H, W, _ = a.shape
    yy, xx = np.mgrid[-r - 10:r + 11, -r - 10:r + 11]
    dist = np.hypot(xx, yy)
    ring = (dist > r) & (dist <= r + 10)
    def patch(x, y):
        return a[y - r - 10:y + r + 11, x - r - 10:x + r + 11]
    target = patch(cx, cy)
    best = None
    for dy in range(-5 * r, 5 * r + 1, 6):
        for dx in range(-5 * r, 5 * r + 1, 6):
            if np.hypot(dx, dy) < 2 * r + 22:
                continue
            x, y = cx + dx, cy + dy
            if x - r - 11 < 0 or y - r - 11 < 0 or x + r + 12 > W or y + r + 12 > H:
                continue
            err = np.abs(patch(x, y)[ring] - target[ring]).mean()
            if best is None or err < best[0]:
                best = (err, x, y)
    _, x, y = best
    mask = np.clip((r + 8 - dist) / 9, 0, 1)[..., None]
    a[cy - r - 10:cy + r + 11, cx - r - 10:cx + r + 11] = patch(x, y).copy() * mask + target * (1 - mask)
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGB')


def maps():
    """Nền làng của từng nền văn minh. Dựng ở 1,5 lần cỡ thế giới (1672×941) để phóng to vẫn nét."""
    for path in sorted((SRC / 'village').glob('map_*.png')):
        done = OUT / 'landing' / f"village-{path.stem[4:]}.webp"
        if done.exists() and done.stat().st_mtime > path.stat().st_mtime:
            continue  # tranh gốc không đổi thì khỏi dựng lại
        im = Image.open(path).convert('RGB')
        s = im.width / 1200
        im = heal(im, round(1150 * s), round(624 * s), round(23 * s))
        im = im.resize((2508, 1412), Image.LANCZOS)
        save(im, done, 80)


def heroes():
    """Tranh toàn thân của tướng cho Đại sảnh tướng (3:4). Che dấu của Gemini ở góc dưới phải."""
    for path in sorted((SRC / 'heroes' / 'full').glob('*.png')):
        done = OUT / 'hero-art' / 'full' / f'{path.stem}.webp'
        if done.exists() and done.stat().st_mtime > path.stat().st_mtime:
            continue
        im = Image.open(path).convert('RGB')
        s = im.width / 1200
        im = heal(im, round(1122 * s), round(1522 * s), round(36 * s))
        save(im.resize((960, 1280), Image.LANCZOS), done, 82)


def outer_glow(keyed, src, strict=False):
    """Quầng sáng loang ra nền hồng: chỉ tách phần nối liền với nền, nên ruột rương màu tím và ngọc hồng bên trong giữ nguyên.
    Phần tách ra được ngả sang vàng ấm, vì ánh sáng ở đây là của vàng chứ không phải của nền.
    `strict`: tấm không có vật màu hồng, nên khe hở nhỏ còn sót màu nền cũng được bỏ."""
    rgb = np.asarray(src).astype(np.float32)
    out = np.asarray(keyed).astype(np.float32).copy()
    bg = np.median(rgb[:12].reshape(-1, 3), axis=0)
    def pink(c):
        return np.minimum(np.minimum(c[..., 2] - c[..., 1], c[..., 0] - c[..., 1]), c[..., 0] - c[..., 2] + 20)
    mix = np.clip(pink(rgb) / pink(bg), 0, 1)
    clear = out[..., 3] < 6
    lab, n = label((mix > 0.14) | clear)
    outside = np.zeros(n + 1, bool)
    outside[np.unique(lab[clear])] = True
    outside[0] = False
    hit = (outside[lab] | (strict & (mix > 0.3))) & ~clear
    a = np.clip(1 - mix * 1.12, 0, 1) ** 1.25
    c = np.clip((rgb - (1 - np.maximum(a, 0.12)[..., None]) * bg) / np.maximum(a, 0.12)[..., None], 0, 255)
    rosy = (c[..., 0] > c[..., 1] + 12) & (c[..., 2] > c[..., 1] - 30)
    top = c.max(axis=2)
    warm = np.dstack([top, np.maximum(c[..., 1], top * 0.84), np.clip(c[..., 2], top * 0.45, top * 0.62)])
    c = np.where(rosy[..., None], warm, c)
    out[..., :3] = np.where(hit[..., None], c, out[..., :3])
    out[..., 3] = np.where(hit, np.minimum(out[..., 3], a * 255), out[..., 3])
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')


def treasures():
    """Tám trang bị đặc biệt, lưới 3×3 ngăn bằng vạch đen. Ô cuối để trống cho dấu của Gemini."""
    im = Image.open(SRC / 'items' / 'treasures_sheet.png').convert('RGB')
    names = ['mongbotieu', 'phuonghoang', 'loichuy', 'bangphach', 'xadoctien', 'camlo', 'chienco', 'kimthuan']
    dark = np.asarray(im).max(axis=2) < 14
    def cuts(share):
        """Mép các ô: chỗ gần như cả hàng (cột) đều đen là vạch ngăn."""
        n = len(share)
        line = share > 0.93
        spans, start = [], None
        for i in range(n + 1):
            on = i < n and not line[i]
            if on and start is None:
                start = i
            elif not on and start is not None:
                if i - start > n * 0.2:
                    spans.append((start, i))
                start = None
        return spans
    xs, ys = cuts(dark.mean(axis=0)), cuts(dark.mean(axis=1))
    if len(xs) != 3 or len(ys) != 3:
        sys.exit(f'treasures: không tìm ra lưới 3×3 ({xs}, {ys})')
    for i, name in enumerate(names):
        (l, r), (t, b) = xs[i % 3], ys[i // 3]
        card = im.crop((l + 3, t + 3, r - 3, b - 3))
        save(card.resize((360, 360), Image.LANCZOS), OUT / 'items' / f'{name}.webp', 86)


def xp():
    """Thẻ XP tướng của màn mở thưởng. Tranh gốc vuông, thẻ thì đứng: kéo dài nền ở trên và dưới để cuốn sách không bị cắt mép."""
    im = Image.open(SRC / 'items' / 'xp_sheet.png').convert('RGB')
    k = im.width / 1200
    im = heal(im, round(1134 * k), round(1134 * k), round(33 * k)).resize((400, 400), Image.LANCZOS)
    top, low = 24, 136
    a = np.asarray(im)
    tall = Image.fromarray(np.concatenate([np.repeat(a[:1], top, axis=0), a, np.repeat(a[-1:], low, axis=0)]))
    soft = tall.filter(ImageFilter.GaussianBlur(14))
    soft.paste(im, (0, top))
    save(soft.crop((10, 0, 390, 560)), OUT / 'items' / 'heroxp.webp', 86)


def chests():
    """Bốn rương của Giếng Ước và Bảo Khố, hàng trên đóng, hàng dưới mở. Hai trạng thái của một rương dùng chung tỉ lệ và
    đứng trên cùng một đường đáy, nên lúc đổi hình rương không nhảy chỗ."""
    src = Image.open(SRC / 'result' / 'chests_sheet.png').convert('RGB')
    im = outer_glow(key_flat(src), src)
    names = ['wood', 'stone', 'gold', 'vault']
    got = objects(im, 4, 2)
    size, foot = 512, 496
    for i, name in enumerate(names):
        shut, wide = got[i], got[i + 4]
        # Thân rương nằm ở nửa dưới: canh theo mép trái và mép phải của dải sát đáy.
        k = 470 / max(shut[0].width, wide[0].width, shut[0].height, wide[0].height)
        for (piece, _), state in ((shut, 'closed'), (wide, 'open')):
            small = scaled(piece, round(piece.width * k), round(piece.height * k))
            a = np.asarray(small.getchannel('A'))
            base = np.nonzero((a[round(small.height * 0.62):] > 120).any(axis=0))[0]
            mid = (int(base.min()) + int(base.max())) / 2
            cell = Image.new('RGBA', (size, size))
            cell.alpha_composite(small, (max(0, round(size / 2 - mid)), foot - small.height))
            save(cell, OUT / 'wish' / f'{name}_{state}.webp', 86)


def hud():
    """Biểu tượng cho cột nút bên phải: giếng ước, viễn chinh, quân đoàn, xây dựng, học tập. Ô cuối để trống."""
    src = Image.open(SRC / 'result' / 'hud_icons_sheet.png').convert('RGB')
    im = outer_glow(key_flat(src), src, strict=True)
    names = ['well', 'campaign', 'army', 'build', 'learn', None]
    for name, obj in zip(names, objects(im, 3, 2)):
        if name and obj:
            save(fit(obj[0], 192, 0.01), OUT / 'ui' / f'{name}.webp', 88)


# Bảy loại lính vẽ theo tấm 4×3 (đứng chờ, chạy, ra đòn). `k` thu nhỏ từ ảnh gốc, `ax` là trục thân trong ô 576 px,
# `run`/`idle` là thứ tự tư thế, `act` là 12 khung ra đòn (khung thứ 7 là lúc trúng đích), `tip` là đầu vũ khí hoặc bàn tay (ô, x, y).
# Lính bắn xa buông đạn từ khoảng 28% thời gian lấy đà nên tư thế buông tay phải tới sớm.
TROOPS = {
    1: dict(k=0.2547, ax=276, act=[8, 8, 8, 9, 9, 10, 10, 10, 10, 11, 11, 11], tip=(560, 405)),
    2: dict(k=0.2357, ax=307, run=[4, 5, 6, 5], act=[8, 9, 10, 10, 10, 10, 10, 10, 10, 0, 0, 0], tip=(545, 262)),
    3: dict(k=0.249, ax=309, run=[4, 7, 6, 7], act=[8, 9, 10, 10, 10, 10, 10, 10, 9, 8, 0, 0], tip=(420, 130)),
    4: dict(k=0.258, ax=300, act=[8, 8, 8, 9, 9, 10, 10, 10, 10, 9, 0, 0], tip=(545, 300)),
    5: dict(k=0.239, ax=286, idle=[0, 3, 2, 3], run=[4, 6, 5, 7], act=[8, 8, 8, 9, 9, 10, 10, 10, 10, 9, 0, 0], tip=(545, 290)),
    6: dict(k=0.2128, ax=290, act=[8, 8, 9, 10, 10, 10, 10, 10, 9, 11, 11, 11], tip=(420, 265), fly=True),
    7: dict(k=0.2447, ax=315, act=[8, 9, 10, 10, 10, 10, 10, 10, 10, 0, 0, 0], tip=(530, 268)),
    # Quân công thành (config/siegeTroops.ts)
    20: dict(name='Lính Thuốc Nổ', k=0.232, ax=290, act=[8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11], tip=(468, 438)),
    21: dict(name='Khổng Lồ', k=0.304, ax=300, act=[8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 0, 0], tip=(400, 480)),
    22: dict(name='Đạo Tặc', k=0.235, ax=275, act=[8, 8, 9, 9, 9, 10, 10, 10, 10, 11, 0, 0], tip=(540, 308)),
    23: dict(name='Khinh Khí Cầu', k=0.285, ax=290, act=[8, 8, 9, 9, 10, 10, 11, 11, 11, 11, 0, 0], tip=(348, 440), fly=True),
    24: dict(name='Pháp Sư Lửa', k=0.24, ax=262, act=[8, 8, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11], tip=(518, 318)),
    25: dict(name='Hỏa Phượng', k=0.298, ax=275, idle=[0, 1, 2, 1], act=[8, 8, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11], tip=(458, 260), fly=True),
}


def siege_bits(kind, im, got):
    """Biểu tượng nhỏ của quân công thành; quả bom của Khinh Khí Cầu cắt riêng vì Hỏa Pháo cũng bắn bằng nó."""
    save(fit(got[0][0], 96, 0.04, foot=True), OUT / 'army' / f'icon_{kind}.webp', 88)
    if kind == 23:
        ball = im.crop((1475, 1649, 1531, 1717))
        ball = ball.crop(ball.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
        save(scaled(ball, 44, round(ball.height * 44 / ball.width)), OUT / 'army' / 'bomb.webp', 90)


def cut_troop(kind):
    """Một loại lính: 12 tư thế thành tấm 28 khung (7×4 ô 184×168) mà ArmyRenderer đọc. Trả về mục cho armyFrames.json."""
    cw, ch, foot, axis, side = 184, 168, 156, 76, 576
    t = TROOPS[kind]
    im = key_diff(Image.open(SRC / 'army' / 'sheets' / f'army_{kind}_sheet.png'))
    k, fly = t['k'], t.get('fly', False)
    base = 150 if fly else foot
    got = objects(im, 4, 3)
    # Mặt đất của mỗi hàng là điểm chân thấp nhất trong hàng. Quân bay canh theo thân nên lấy mốc cố định.
    ground = [max(o[1][3] - r * side for o in got[r * 4:r * 4 + 4] if o) for r in range(3)]
    if fly:
        ground = [538, 519, 538]
    # Đầu nhân vật lệch ngang so với các khung cùng hàng thì kéo về, để đứng chờ và chạy không bị giật.
    slip = head_slip(im, got) if not fly else [0] * 12

    def place(sheet, slot, i, lift=0.0, squash=1.0):
        piece, box = got[i]
        w, h = max(1, round(piece.width * k)), max(1, round(piece.height * k * squash))
        small = scaled(piece, w, h)
        x = axis + (box[0] - (i % 4) * side - t['ax'] - slip[i]) * k
        y = base + (box[1] - (i // 4) * side - ground[i // 4]) * k * squash - lift
        cell = Image.new('RGBA', (cw, ch))
        ox, oy = round(x), round(y)
        part = small.crop((max(0, -ox), max(0, -oy), min(w, cw - ox), min(h, ch - oy)))
        cell.alpha_composite(part, (max(0, ox), max(0, oy)))
        sheet.alpha_composite(cell, (slot % 7 * cw, slot // 7 * ch))

    sheet = Image.new('RGBA', (cw * 7, ch * 4))
    idle, run = t.get('idle', [0, 1, 2, 3]), t.get('run', [4, 5, 6, 7])
    for n in range(8):
        if fly:
            place(sheet, n, idle[n // 2], [0, 0, 1, 2, 3, 3, 2, 1][n])
            place(sheet, 8 + n, run[n // 2], [0, 0, 1, 2, 3, 3, 2, 1][n])
        else:
            place(sheet, n, idle[n // 2], 0, [1, 0.992, 0.985, 0.992, 1, 0.992, 0.985, 0.992][n])
            place(sheet, 8 + n, run[n // 2], [0, 2, 3, 1][n % 4])
    for n, i in enumerate(t['act']):
        place(sheet, 16 + n, i)
    save(sheet, OUT / 'army' / f'troop_{kind}.webp', 88)
    if 'name' in t:
        siege_bits(kind, im, got)
    tx, ty = t['tip']
    info = {'anchorX': axis, 'anchorY': base, 'muzzleX': round(axis + (tx - t['ax']) * k, 1), 'muzzleY': round(base + (ty - ground[2]) * k, 1), 'flying': fly}
    return kind, {'name': t['name'], **info} if 'name' in t else info


def troops(*only):
    """Lính Hoa Quả Sơn 1–3, Long Tộc 4–7 và quân công thành 20–25. `troops:20,21` chỉ cắt lại hai loại đó."""
    kinds = [k for k in (map(int, only) if only else TROOPS) if (SRC / 'army' / 'sheets' / f'army_{k}_sheet.png').exists()]
    meta_path = ROOT / 'src' / 'config' / 'armyFrames.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    with ProcessPoolExecutor(max_workers=min(4, len(kinds))) as pool:
        for kind, info in pool.map(cut_troop, kinds):
            meta['troops'].setdefault(str(kind), {}).update(info)
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding='utf-8')


# Công trình phòng thủ và Doanh trại: mỗi loại một tấm 3×2 nền hồng, năm bậc, ô cuối để trống. Số là bề rộng nền cỏ (px) của
# ảnh cắt ra: công trình chiếm ít ô thì ảnh nhỏ theo, để lúc thu vào làng không bị rỗ.
DEFENSES = {'barracks': 345, 'archertower': 280, 'cannon': 280, 'mortar': 280, 'ballista': 280, 'thundertower': 280, 'frosttower': 210, 'spiketrap': 132}


def key_magenta(im):
    """Bỏ nền hồng thuần (#FF00FF). Phần đặc tách như `key_flat`; quầng sáng loang ra nền và lỗ hổng nhỏ thì tính lượng hồng
    còn lẫn trong từng điểm rồi trừ ra. Đá tím, cờ tím và kim loại nằm trong thân giữ nguyên vì không nối với nền."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    out = np.asarray(key_flat(im)).astype(np.float32).copy()
    bg = np.median(rgb[:12].reshape(-1, 3), axis=0)
    mix = np.clip((np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]) / (min(bg[0], bg[2]) - bg[1]), 0, 1)
    clear = out[..., 3] < 6
    lab, n = label((mix > 0.28) | clear)
    # Vùng ám hồng tính là nền khi nối với nền đã bỏ, hoặc là lỗ hổng có điểm gần như hồng thuần.
    open_ = np.zeros(n + 1, bool)
    open_[np.unique(lab[clear])] = True
    open_[np.unique(lab[mix > 0.8])] = True
    open_[0] = False
    zone = np.asarray(Image.fromarray((open_[lab] * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(7))) > 0
    hit = zone & ~clear & (mix > 0.06)
    a = np.clip(1 - (mix - 0.03) / 0.94, 0, 1)
    c = np.clip((rgb - (1 - np.maximum(a, 0.1)[..., None]) * bg) / np.maximum(a, 0.1)[..., None], 0, 255)
    out[..., :3] = np.where(hit[..., None], c, out[..., :3])
    out[..., 3] = np.where(hit, np.minimum(out[..., 3], a * 255), out[..., 3])
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')


def ground_of(alpha):
    """Đỉnh dưới của nền cỏ và bề rộng nền: (x, y, rộng)."""
    solid = alpha > 128
    rows = np.where(solid.sum(axis=1) >= 3)[0]
    bottom = int(rows.max())
    _, xs = np.nonzero(solid[max(0, bottom - 6):bottom + 1])
    low = np.where(solid[int(solid.shape[0] * 0.45):].any(axis=0))[0]
    return float(xs.mean()), float(bottom + 1), float(low.max() - low.min() + 1)


def cut_defense(name):
    """Cắt năm bậc của một công trình, trả về các mục cho spriteMeta.json."""
    got = objects(key_magenta(Image.open(SRC / 'buildings' / 'defense' / f'{name}_tiers.png')), 3, 2)
    if any(o is None for o in got[:5]):
        sys.exit(f'{name}: không đủ năm bậc')
    meta = {}
    for tier, (piece, box) in enumerate(got[:5], start=1):
        _, _, base = ground_of(np.asarray(piece.getchannel('A')))
        k = DEFENSES[name] / base
        small = scaled(piece, round(piece.width * k), round(piece.height * k))
        ax, ay, base = ground_of(np.asarray(small.getchannel('A')))
        file = f'{name}_t{tier}.webp'
        save(small, OUT / 'buildings' / file, 90)
        meta[f'{name}_t{tier}'] = {
            'width': small.width, 'height': small.height, 'anchorX': round(ax, 1), 'anchorY': round(ay, 1),
            'baseWidth': round(base, 1), 'sheetBox': list(box), 'file': file,
        }
    return meta


def defense():
    """Công trình phòng thủ và Doanh trại: cắt năm bậc, ghi điểm neo vào spriteMeta.json. Mỗi tấm một tiến trình cho nhanh."""
    todo = []
    for name in DEFENSES:
        path = SRC / 'buildings' / 'defense' / f'{name}_tiers.png'
        done = OUT / 'buildings' / f'{name}_t5.webp'
        # Tranh gốc không đổi thì bỏ qua; muốn cắt lại thì xoá ảnh cũ.
        if path.exists() and not (done.exists() and done.stat().st_mtime > path.stat().st_mtime):
            todo.append(name)
    if not todo:
        return
    meta_path = ROOT / 'src' / 'config' / 'spriteMeta.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    with ProcessPoolExecutor(max_workers=min(4, len(todo))) as pool:
        for part in pool.map(cut_defense, todo):
            meta.update(part)
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding='utf-8')


def rubble():
    """Năm đống đổ nát thay chỗ công trình đã sập khi đánh làng: gỗ rơm, đá gạch, trụ tháp, kho xưởng, Nhà chính."""
    got = objects(key_magenta(Image.open(SRC / 'buildings' / 'defense' / 'rubble_sheet.png')), 3, 2)
    meta_path = ROOT / 'src' / 'config' / 'spriteMeta.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    for i, (piece, box) in enumerate(got[:5], start=1):
        k = 300 / ground_of(np.asarray(piece.getchannel('A')))[2]
        small = scaled(piece, round(piece.width * k), round(piece.height * k))
        ax, ay, base = ground_of(np.asarray(small.getchannel('A')))
        save(small, OUT / 'buildings' / f'rubble_{i}.webp', 88)
        meta[f'rubble_{i}'] = {'width': small.width, 'height': small.height, 'anchorX': round(ax, 1), 'anchorY': round(ay, 1), 'baseWidth': round(base, 1), 'sheetBox': list(box), 'file': f'rubble_{i}.webp'}
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding='utf-8')


# Tường làng: một ô lưới ngang 16 px thế giới, mặt đất nghiêng 9/16. Ảnh gốc vẽ 14 px cho mỗi px thế giới.
WALL_SCALE, WALL_ART, WALL_SLOPE = 5, 14, 9 / 16
# Đoạn tường của từng bậc: khúc giữa [a, b) lặp lại được (px trong ảnh đã xén), nhân `n` lần thành một ô; đường chân mặt ngoài
# đi qua (x, y) với độ dốc `m`; `deep` là khoảng từ chân mặt ngoài tới giữa bề dày tường (px thế giới).
WALL_SPANS = [
    dict(a=79, b=314, n=1, x=91, y=341, m=0.515, deep=1.4),
    dict(a=88, b=286, n=1, x=91, y=359, m=0.511, deep=2.1),
    dict(a=116, b=226, n=2, x=98, y=370, m=0.513, deep=3.4),
    dict(a=116, b=227, n=2, x=98, y=369, m=0.513, deep=3.4),
    dict(a=125, b=234, n=2, x=126, y=353, m=0.506, deep=3.4),
]


def walls():
    """Năm bậc tường thành tấm 1024×512: tháp góc, trụ, đoạn tường theo hai hướng; kèm ảnh xem trước cho cửa hàng.

    Trong ảnh gốc, ánh sáng tới từ bên phải. Công trình của game sáng bên trái, nên lật ngang tháp và trụ; đoạn tường lật thì
    giữ độ sáng, đoạn để nguyên thì hạ sáng cho khớp mặt phải của tháp."""
    im = key_diff(Image.open(SRC / 'buildings' / 'walls_sheet.png'), pink=True)
    got = objects(im, 6, 3)
    s, art = WALL_SCALE, WALL_ART
    atlas_im = Image.new('RGBA', (1024, 512))
    frames = {}
    views = []

    def put(name, piece, x, y, ox, oy):
        atlas_im.alpha_composite(piece, (x, y))
        frames[name] = [x, y, piece.width, piece.height, round(ox, 1), round(oy, 1)]

    def node(obj, scale):
        """Tháp hoặc trụ: điểm neo là giữa chân đế."""
        p = obj[0].transpose(Image.FLIP_LEFT_RIGHT)
        k = scale / art
        small = scaled(p, max(1, round(p.width * k)), max(1, round(p.height * k)))
        a = np.asarray(p.getchannel('A')) > 128
        foot = a[int(p.height * 0.86):].any(axis=0).nonzero()[0]
        left, right = foot.min(), foot.max()
        return small, (left + right) / 2 * k, (p.height - (right - left) / 2 * 0.51) * k

    def span(tier, scale, tiles=1, over=1.0):
        """Đoạn tường dài `tiles` ô chạy từ dưới trái lên trên phải, chừa thêm `over` px thế giới mỗi đầu để hai ô chồng mép."""
        t = WALL_SPANS[tier]
        src = got[12 + tier][0]
        big = scale * 3  # vẽ to gấp ba rồi thu nhỏ cho mịn
        width, height = round((16 * tiles + over * 2) * big), round((30 + 9 * tiles) * big)
        base = height - 6 * big  # đường chân mặt ngoài tại mép trái
        # Tính cho từng cột: cột ra ứng với cột nào trong khúc lặp, rồi lấy mẫu theo đường chân tường.
        u = (np.arange(width) + 0.5) / big - over
        pos = np.mod(u * t['n'] / 16, 1)
        sx = t['a'] + pos * (t['b'] - t['a'])
        yy = np.arange(height)[:, None] + 0.5
        line_out = base - u[None, :] * WALL_SLOPE * big
        line_src = t['y'] - (sx - t['x']) * t['m']
        sy = line_src[None, :] + (yy - line_out) * art / big
        a = np.asarray(src).astype(np.float32)
        a[..., :3] *= a[..., 3:] / 255
        pad = np.zeros((a.shape[0] + 2, a.shape[1] + 2, 4), np.float32)
        pad[1:-1, 1:-1] = a
        fx = np.clip(np.broadcast_to(sx[None, :], sy.shape) + 0.5, 0, a.shape[1] + 0.999)
        fy = np.clip(sy + 0.5, 0, a.shape[0] + 0.999)
        x0, y0 = fx.astype(int), fy.astype(int)
        x1, y1 = np.minimum(x0 + 1, a.shape[1] + 1), np.minimum(y0 + 1, a.shape[0] + 1)
        wx, wy = (fx - x0)[..., None], (fy - y0)[..., None]
        o = (pad[y0, x0] * (1 - wx) + pad[y0, x1] * wx) * (1 - wy) + (pad[y1, x0] * (1 - wx) + pad[y1, x1] * wx) * wy
        al = o[..., 3:]
        o[..., :3] = np.where(al > 1, o[..., :3] * 255 / np.maximum(al, 1), 0)
        out = scaled(Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA'), round(width / 3), round(height / 3))
        top = int((np.asarray(out.getchannel('A')) > 6).any(axis=1).argmax())
        out = out.crop((0, top, out.width, out.height))
        mid = (8 * tiles + over) * scale
        return out, mid, base / 3 - 8 * tiles * WALL_SLOPE * scale - t['deep'] * scale - top

    def shade(p, k):
        a = np.asarray(p).astype(np.float32)
        a[..., :3] *= k
        return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')

    def both(tier, scale, **kw):
        p, ox, oy = span(tier, scale, **kw)
        return (shade(p, 0.74), ox, oy), (p.transpose(Image.FLIP_LEFT_RIGHT), p.width - ox, oy)

    for tier in range(5):
        x = tier * 204 + 4
        tower, tox, toy = node(got[tier], s)
        put(f'tower{tier + 1}', tower, x, 236 - tower.height, tox, toy)
        post, pox, poy = node(got[6 + tier], s)
        put(f'post{tier + 1}', post, x + 128, 236 - post.height, pox, poy)
        v, u = both(tier, s)
        put(f'v{tier + 1}', v[0], x, 246, v[1], v[2])
        put(f'u{tier + 1}', u[0], x + 100, 246, u[1], u[2])
        views.append(wall_view(tier, node, both, got))
    save(atlas_im, OUT / 'village' / 'walls.webp', 90)
    for tier, view in enumerate(views):
        save(view, OUT / 'buildings' / f'wall_t{tier + 1}.webp', 88)
    out = {'scale': s, 'frames': frames}
    (ROOT / 'src' / 'config' / 'wallFrames.json').write_text(json.dumps(out, indent=2), encoding='utf-8')


def wall_view(tier, node, both, got):
    """Ảnh xem trước: một góc thành, tháp ở giữa, hai cánh tường lùi về sau và trụ ở hai đầu."""
    k = 9
    cell = Image.new('RGBA', (760, 640))
    cx, cy = 380, 470
    v, u = both(tier, k)
    tower, post = node(got[tier], k), node(got[6 + tier], k)

    def at(p, gx, gy):
        x, y = cx + (gx - gy) * 16 * k, cy + (gx + gy) * 9 * k
        cell.alpha_composite(p[0], (round(x - p[1]), round(y - p[2])))

    def half(p, right):
        # Nửa đoạn tường nối từ tâm ô ra một mép.
        cut = round(p[1])
        return (p[0].crop((cut, 0, p[0].width, p[0].height)), p[1] - cut, p[2]) if right else (p[0].crop((0, 0, cut, p[0].height)), p[1], p[2])

    for wing, gx, gy, inner in ((v, 0, -1, False), (u, -1, 0, True)):
        at(half(wing, inner), gx * 2, gy * 2)
        at(post, gx * 2, gy * 2)
        at(wing, gx, gy)
        at(half(wing, not inner), 0, 0)
    at(tower, 0, 0)
    box = cell.getbbox()
    crop = cell.crop(box)
    side = 340
    q = min(side / crop.width, side / crop.height)
    return scaled(crop, round(crop.width * q), round(crop.height * q))


def head_slip(im, got):
    """Độ lệch ngang của phần đầu ở mỗi khung đứng chờ và chạy so với trung vị của hàng (px ảnh gốc)."""
    gray = Image.new('RGBA', im.size, (128, 128, 128, 255))
    gray.alpha_composite(im)
    g = np.asarray(gray.convert('L').resize((im.width // 4, im.height // 4), Image.BOX)).astype(np.float32)
    slip = [0] * 12
    for row in range(2):
        first = got[row * 4][1]
        top = first[1] // 4
        mid = (first[0] + first[2]) // 8
        y0, y1, x0, x1 = top + 10, top + 52, mid - 22, mid + 26
        ref = g[y0:y1, x0:x1] - g[y0:y1, x0:x1].mean()
        found = []
        for c in range(4):
            best = (-2.0, 0)
            for dy in range(-12, 13):
                for dx in range(-14, 15):
                    p = g[y0 + dy:y1 + dy, x0 + dx + c * 144:x1 + dx + c * 144]
                    if p.shape != ref.shape:
                        continue
                    p = p - p.mean()
                    s = float((p * ref).sum() / np.sqrt((p * p).sum() * (ref * ref).sum() + 1e-6))
                    best = max(best, (s, dx))
            found.append(best[1] * 4)
        mid_shift = float(np.median(found))
        for c in range(4):
            slip[row * 4 + c] = found[c] - mid_shift
    return slip


def fortress():
    """Thành ta ở Tử thủ, vẽ dưới trăng đỏ. Cùng chiều cao với castle_ally.webp nên giữ nguyên tỉ lệ trên sân."""
    im = key_diff(Image.open(SRC / 'lane' / 'castle_ally_night.png'))
    im = im.crop((0, 0, round(im.width * 0.86), im.height))  # bên phải chỉ còn nền và dấu của Gemini
    piece = im.crop(im.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox())
    save(piece.resize((round(piece.width * 720 / piece.height), 720), Image.LANCZOS), OUT / 'lane' / 'castle_ally_night.webp')


def drill():
    """Sân tập trên thẻ lính: cắt một khoảng nền chiến trường của từng phe, giữ cả cảnh xa lẫn mặt đường."""
    for name, x in {'valley': 700, 'peach': 90, 'plains': 330, 'moon': 760, 'desert': 180}.items():
        src = Image.open(OUT / 'backgrounds' / f'{name}-lanes-field.webp').convert('RGB')
        k = src.width / 1774
        box = [round(v * k) for v in (x, 170, x + 880, 770)]
        save(src.crop(box).resize((440, 300), Image.LANCZOS), OUT / 'army' / f'ground_{name}.webp', 80)


def light():
    """Nén lại ba tranh mà ai mở game cũng phải tải. Tên game rộng tối đa 650px CSS nên 1300px là đủ cho màn hình dpr 2."""
    title = Image.open(SRC / 'landing' / 'title.webp')
    save(title.resize((1300, round(title.height * 1300 / title.width)), Image.LANCZOS), OUT / 'landing' / 'title.webp', 88, 80)
    save(Image.open(SRC / 'landing' / 'grove.webp'), OUT / 'landing' / 'grove.webp', 86, 80)
    save(Image.open(SRC / 'effects' / 'spells.webp'), OUT / 'hero-art' / 'spells.webp', 86, 72)


SHEETS = {'heroes': heroes, 'maps': maps, 'modes': modes, 'icons': icons, 'folk': folk, 'props': props, 'ages': ages,
          'vominh': vominh, 'treasures': treasures, 'xp': xp, 'chests': chests, 'hud': hud, 'troops': troops, 'walls': walls, 'defense': defense, 'rubble': rubble, 'fortress': fortress, 'drill': drill, 'light': light}

if __name__ == '__main__':
    for arg in sys.argv[1:] or SHEETS:
        key, _, only = arg.partition(':')
        SHEETS[key](*filter(None, only.split(',')))
