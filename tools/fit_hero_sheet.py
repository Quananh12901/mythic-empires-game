"""
Cắt tấm 4×6 (24 tư thế, 1024×1536, nền trong suốt) do ChatGPT vẽ lại thành hai tấm 1200×900 của game:
hàng 1-3 là di chuyển và đánh thường (t<bậc>.webp), hàng 4-6 là chiêu (skills_t<bậc>.webp, bậc III là skills.webp).
Từng ô được dời vài px cho khớp tranh cũ (lấy từ commit BASE_COMMIT) để chân không trượt giữa các khung.

Chạy: python tools/fit_hero_sheet.py lubu:1 lubu:2 ...   (đọc assets-src/heroes/chatgpt/<tướng>_t<bậc>.png)
"""
import io
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

BASE_COMMIT = '3f1acd9'
CELL = 300
REACH = 8


def old_sheet(path):
    data = subprocess.run(['git', 'show', f'{BASE_COMMIT}:{path}'], capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(data)).convert('RGBA')


def solid(img):
    return np.asarray(img.getchannel('A')) > 128


def shifted(mask, dx, dy):
    out = np.zeros_like(mask)
    h, w = mask.shape
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = \
        mask[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]
    return out


def align(new, old):
    a, b = solid(new), solid(old)
    best = (-1.0, 0, 0)
    for dy in range(-REACH, REACH + 1):
        for dx in range(-REACH, REACH + 1):
            s = shifted(a, dx, dy)
            iou = (s & b).sum() / max(1, (s | b).sum())
            if iou > best[0]:
                best = (float(iou), dx, dy)
    return best


def convert(arg):
    hero, tier = arg.split(':')
    sheet = Image.open(f'assets-src/heroes/chatgpt/{hero}_t{tier}.png').convert('RGBA')
    w, h = sheet.width / 4, sheet.height / 6
    lines = []
    for part, name in enumerate((f't{tier}', 'skills' if tier == '3' else f'skills_t{tier}')):
        path = f'public/assets/heroes/{hero}/{name}.webp'
        old = old_sheet(path)
        out = Image.new('RGBA', (CELL * 4, CELL * 3))
        scores = []
        for i in range(12):
            c, r = i % 4, i // 4
            box = (c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL)
            y = r + part * 3
            cell = sheet.crop((round(c * w), round(y * h), round((c + 1) * w), round((y + 1) * h)))
            cell = cell.resize((CELL, CELL), Image.LANCZOS)
            iou, dx, dy = align(cell, old.crop(box))
            moved = Image.new('RGBA', (CELL, CELL))
            moved.paste(cell, (dx, dy))
            out.paste(moved, box[:2])
            scores.append(f'{iou:.2f}({dx},{dy})')
        out.save(path, quality=92, method=4)
        lines.append(f'{hero} {name}: ' + ' '.join(scores))
    return '\n'.join(lines)


if __name__ == '__main__':
    with Pool(4) as pool:
        for text in pool.imap(convert, sys.argv[1:]):
            print(text, flush=True)
