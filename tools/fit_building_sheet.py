"""Cắt tấm 2x2 công trình (ChatGPT vẽ) và căn từng ô khít với sprite cũ, để giữ nguyên điểm neo trong spriteMeta.json.

Cách dùng (chạy ở thư mục gốc repo):
  python tools/fit_building_sheet.py assets-src/buildings/chatgpt/academy_sheet_t1245.png academy_t1 academy_t2 academy_t4 academy_t5
Thứ tự tên: trên trái, trên phải, dưới trái, dưới phải.

Sprite cũ làm khuôn lấy từ commit gốc (mặc định 3f1acd9), nên chạy lại nhiều lần vẫn ra cùng kết quả.
"""
import io
import subprocess
import sys

import numpy as np
from PIL import Image

BASE_COMMIT = '3f1acd9'
OUT = 'public/assets/buildings/'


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


def fit(cell, old):
    o = np.asarray(old)[..., 3] > 128
    # nửa dưới (nền cỏ) quyết định vị trí trên ô đất nên nặng hơn
    weight = np.ones(o.shape)
    weight[int(o.shape[0] * 0.6):] = 3
    mask = cell.getchannel('A').point(lambda v: 255 if v > 128 else 0)
    ob = Image.fromarray(o).getbbox()
    k0 = (ob[2] - ob[0]) / cell.width

    def score(k, sx, sy):
        """Độ khớp khi lệch (sx, sy) so với chỗ nền cỏ nằm giữa và chạm đáy khuôn."""
        m = np.asarray(mask.resize((round(cell.width * k), round(cell.height * k)))) > 128
        dx = round((ob[0] + ob[2] - m.shape[1]) / 2) + sx
        dy = ob[3] - m.shape[0] + sy
        c = np.zeros_like(o)
        x0, y0 = max(dx, 0), max(dy, 0)
        x1, y1 = min(dx + m.shape[1], o.shape[1]), min(dy + m.shape[0], o.shape[0])
        c[y0:y1, x0:x1] = m[y0 - dy:y1 - dy, x0 - dx:x1 - dx]
        iou = (weight * (c & o)).sum() / (weight * (c | o)).sum()
        clip = max(0, -dx, -dy, dx + m.shape[1] - o.shape[1], dy + m.shape[0] - o.shape[0])
        return iou, k, dx, dy, clip, sx, sy

    # dò thưa trước, rồi dò kỹ quanh chỗ tốt nhất
    best = max(score(k0 * f, sx, sy) for f in np.arange(0.94, 1.061, 0.02) for sx in range(-8, 9, 4) for sy in range(-8, 9, 4))
    _, k, _, _, _, bx, by = best
    best = max(score(k + k0 * f, bx + sx, by + sy) for f in np.arange(-0.015, 0.016, 0.005) for sx in range(-3, 4) for sy in range(-3, 4))
    best = best[:5]
    return best


def main():
    sheet = Image.open(sys.argv[1]).convert('RGBA')
    w, h = sheet.width // 2, sheet.height // 2
    for i, name in enumerate(sys.argv[2:6]):
        cell = sheet.crop((i % 2 * w, i // 2 * h, i % 2 * w + w, i // 2 * h + h))
        cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        old = old_sprite(name)
        iou, k, dx, dy, clip = fit(cell, old)
        place(cell, k, dx, dy, old.size).save(f'{OUT}{name}.webp', quality=95, method=6)
        print(f'{name}: khớp {iou:.3f}, tỉ lệ {k:.3f}, dời ({dx}, {dy}), lẹm mép {clip}px')


if __name__ == '__main__':
    main()
