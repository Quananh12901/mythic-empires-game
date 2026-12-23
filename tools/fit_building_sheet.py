"""Cắt tấm 2x2 công trình (ChatGPT vẽ) và căn từng ô khít với sprite cũ, để giữ nguyên điểm neo trong spriteMeta.json.

Cách dùng (chạy ở thư mục gốc repo):
  python tools/fit_building_sheet.py assets-src/buildings/chatgpt/academy_sheet_t1245.png:academy_t1,academy_t2,academy_t4,academy_t5 [tấm khác:tên,...]
Thứ tự tên: trên trái, trên phải, dưới trái, dưới phải. Ghi dấu - để bỏ qua một ô.

Phần tranh mới nhô ra ngoài khung cũ (chóp tháp, cờ) thì nới khung và sửa điểm neo tương ứng trong spriteMeta.json.
Sprite cũ làm khuôn lấy từ commit gốc (mặc định 3f1acd9), nên chạy lại nhiều lần vẫn ra cùng kết quả.

Khuôn cũ của Lò Rèn to gấp đôi các nhà khác (nền cỏ rộng 691 px), trong khi mọi nhà hiện ra cùng cỡ trên bản đồ.
Nền cỏ rộng hơn WIDE px thì thu nhỏ một nửa sau khi căn, để tải nhẹ và nét như nhau.
"""
import io
import json
import subprocess
import sys
import time
from multiprocessing import Pool

import numpy as np
from PIL import Image

BASE_COMMIT = '3f1acd9'
OUT = 'public/assets/buildings/'
META = 'src/config/spriteMeta.json'
WIDE = 500


def old_meta():
    data = subprocess.run(['git', 'show', f'{BASE_COMMIT}:{META}'], capture_output=True, check=True).stdout
    return json.loads(data)


def old_sprite(name):
    data = subprocess.run(['git', 'show', f'{BASE_COMMIT}:{OUT}{name}.webp'], capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(data)).convert('RGBA')


def place(cell, k, dx, dy, size):
    """Thu phóng ô theo k rồi dời (dx, dy) trên khung `size`."""
    w, h = round(cell.width * k), round(cell.height * k)
    # nhân alpha trước khi thu nhỏ để viền không bị ám màu nền
    r = cell.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    c = Image.new('RGBA', size, (0, 0, 0, 0))
    # xoá các điểm gần như trong suốt còn sót ở nền
    r.putalpha(r.getchannel('A').point(lambda v: 0 if v < 12 else v))
    c.paste(r, (dx, dy))
    return c


def search(cell_mask, o, ks, center, reach):
    """Dò tỉ lệ `ks` và độ lệch quanh `center`; trả về (độ khớp, tỉ lệ, dx, dy) tốt nhất."""
    # nửa dưới (nền cỏ) quyết định vị trí trên ô đất nên nặng hơn
    weight = np.ones(o.shape, np.float32)
    weight[int(o.shape[0] * 0.6):] = 3
    total = (weight * o).sum()
    pad = 40
    best = (-1.0,)
    for k in ks:
        m = np.asarray(cell_mask.resize((round(cell_mask.width * k), round(cell_mask.height * k)))) > 128
        cx, cy = center(m.shape)
        for dx in range(cx - reach, cx + reach + 1):
            for dy in range(cy - reach, cy + reach + 1):
                c = np.zeros((o.shape[0] + 2 * pad, o.shape[1] + 2 * pad), bool)
                y, x = max(dy + pad, 0), max(dx + pad, 0)
                part = m[: c.shape[0] - y, : c.shape[1] - x]
                c[y:y + part.shape[0], x:x + part.shape[1]] = part
                c = c[pad:-pad, pad:-pad]
                inter = weight[c & o].sum()
                iou = inter / (total + weight[c].sum() - inter)
                if iou > best[0]:
                    best = (float(iou), float(k), dx, dy)
    return best


def fit(cell, old):
    """Dò thưa trên ảnh thu nhỏ, rồi dò kỹ ở cỡ thật quanh chỗ tốt nhất."""
    mask = cell.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    alpha = old.getchannel('A')
    f = old.width / 130
    small = np.asarray(alpha.resize((round(old.width / f), round(old.height / f)))) > 128
    ob = Image.fromarray(small).getbbox()
    k0 = (ob[2] - ob[0]) / cell.width
    _, k, dx, dy = search(mask, small, k0 * np.arange(0.92, 1.081, 0.01),
                          lambda s: (round((ob[0] + ob[2] - s[1]) / 2), ob[3] - s[0]), 4)
    # giữ nguyên đáy và trục giữa khi tỉ lệ thay đổi chút ít
    mid, bottom = (dx + cell.width * k / 2) * f, (dy + cell.height * k) * f
    return search(mask, np.asarray(alpha) > 128, k * f * np.arange(0.99, 1.011, 0.005),
                  lambda s: (round(mid - s[1] / 2), round(bottom - s[0])), max(2, round(f / 2) + 1))


def save(img, path):
    """Máy chủ dev có thể đang đọc tệp: thử ghi lại vài lần."""
    buf = io.BytesIO()
    img.save(buf, 'WEBP', quality=95, method=4)
    for attempt in range(10):
        try:
            with open(path, 'wb') as f:
                f.write(buf.getvalue())
            return
        except OSError:
            if attempt == 9:
                raise
            time.sleep(0.3)


def fit_one(task):
    path, i, name, s = task
    sheet = Image.open(path).convert('RGBA')
    w, h = sheet.width // 2, sheet.height // 2
    cell = sheet.crop((i % 2 * w, i // 2 * h, i % 2 * w + w, i // 2 * h + h))
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
    old = old_sprite(name)
    iou, k, dx, dy = fit(cell, old)
    w2, h2 = round(cell.width * k), round(cell.height * k)
    left, top = max(0, -dx), max(0, -dy)
    size = (left + max(old.width, dx + w2), top + max(old.height, dy + h2))
    size = (round(size[0] * s), round(size[1] * s))
    save(place(cell, k * s, round((dx + left) * s), round((dy + top) * s), size), f'{OUT}{name}.webp')
    print(f'{name}: khớp {iou:.3f}, khung {old.size} -> {size}', flush=True)
    return name, size, left, top, s


def main():
    base = old_meta()
    tasks = []
    for arg in sys.argv[1:]:
        path, names = arg.rsplit(':', 1)
        tasks += [(path, i, n, 0.5 if base[n]['baseWidth'] > WIDE else 1) for i, n in enumerate(names.split(',')) if n != '-']
    with Pool(4) as pool:
        done = pool.map(fit_one, tasks, chunksize=1)
    with open(META, encoding='utf-8') as f:
        meta = json.load(f)
    for name, size, left, top, s in done:
        meta[name].update(width=size[0], height=size[1],
                          anchorX=round((base[name]['anchorX'] + left) * s, 1), anchorY=round((base[name]['anchorY'] + top) * s, 1),
                          baseWidth=round(base[name]['baseWidth'] * s, 1))
        # Khoá chung (không có số bậc) trỏ vào cùng tệp thì theo luôn, nếu không nó sẽ vẽ sai cỡ.
        shared = meta.get(name.removesuffix('_t1'))
        if name.endswith('_t1') and shared and shared.get('file') == meta[name]['file']:
            shared.update({key: meta[name][key] for key in ('width', 'height', 'anchorX', 'anchorY', 'baseWidth')})
    with open(META, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(meta, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
