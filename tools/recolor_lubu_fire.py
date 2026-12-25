"""Đổi lửa vàng cam vẽ liền trong tranh Lữ Bố thành lửa máu (đen, đỏ, mép than hồng), để khớp bộ chiêu mực đen máu đỏ.

Chỉ đổi màu những mảng lửa lớn; dáng người, giáp, vị trí khung và độ trong suốt giữ nguyên.
Chạy trên tranh GỐC chưa đổi màu (chạy lại trên tranh đã đổi sẽ tối dần), ví dụ sau `fit_hero_sheet.py`
hoặc lấy bản trước commit đổi màu ra một thư mục tạm:

    python tools/recolor_lubu_fire.py <thư mục tranh gốc> [thư mục ra, mặc định public/assets/heroes/lubu]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

NAMES = ['skills', 'skills_t1', 'skills_t2', 'skills_t4', 'skills_t5', 't1', 't2', 't3', 't4', 't5']
STOPS = [0, 0.3, 0.62, 0.85, 1]
COLORS = np.array([[0.10, 0.02, 0.03], [0.45, 0.03, 0.07], [0.80, 0.07, 0.16], [0.96, 0.22, 0.13], [1, 0.58, 0.42]])


def recolor(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert('RGBA')).astype(float) / 255
    r, g, b, al = (a[..., i] for i in range(4))
    hi, lo = a[..., :3].max(-1), a[..., :3].min(-1)
    sat = (hi - lo) / np.maximum(hi, 0.01)
    hot = (r > 0.86) & (sat > 0.5) & (r - b > 0.45) & (g > 0.2)
    # Mật độ điểm nóng quanh mỗi điểm: mảng lửa thì dày, ánh vàng trên giáp thì thưa nên được bỏ qua.
    dens = np.asarray(Image.fromarray((hot * al * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(7))) / 255
    mask = np.clip((dens - 0.22) / 0.22, 0, 1) * np.clip((r - 0.45) / 0.3, 0, 1) * np.clip((sat - 0.35) / 0.2, 0, 1)
    heat = np.clip((g - 0.12) / 0.78, 0, 1)
    fire = np.stack([np.interp(heat, STOPS, COLORS[:, i]) for i in range(3)], -1)
    a[..., :3] += (fire - a[..., :3]) * mask[..., None]
    return Image.fromarray((a * 255).round().astype('uint8'))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent.parent / 'public/assets/heroes/lubu'
    for name in NAMES:
        recolor(Image.open(src / f'{name}.webp')).save(out / f'{name}.webp', quality=92, method=6)
        print(name)
