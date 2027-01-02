"""Xuất tranh chiến trường của các trận trên sân trống: assets-src/battlefields/<vùng>.png -> public/assets/battlefields/<vùng>.webp.

Mỗi vùng ở src/config/terrain.ts có một tấm 16:9 vẽ bằng Gemini (câu lệnh ở docs/TRANH_CHIEN_TRUONG.md): giữa là bãi trống, cảnh
chỉ nằm quanh bốn mép. Công cụ gỡ dấu ngôi sao của Gemini ở góc dưới phải, hạ bớt độ sáng những bãi quá chói để quái trắng và
chiêu trắng vẫn nổi, rồi ghi webp.

Kèm tên thì chỉ xuất tấm đó: python tools/cut_battlefields.py frost
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from cut_sheets import save

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'assets-src' / 'battlefields', ROOT / 'public' / 'assets' / 'battlefields'
SIZE = (2720, 1530)
# Dấu ngôi sao trên tấm 2720×1530: tâm, bán kính, độ lõm của cạnh, độ đục của lớp phủ trắng.
STAR = dict(x=2600, y=1410, r=24.4, p=0.72, alpha=0.265)
# Bãi sáng quá thì kéo phần sáng xuống: (độ sáng bắt đầu kéo, phần giữ lại phía trên mốc đó, màu nhân thêm).
TONE = {'frost': (118, 0.6, (0.94, 0.98, 1.04)), 'desert': (128, 0.74, (1.0, 0.97, 0.92))}


def unstar(im):
    """Dấu của Gemini là một lớp trắng mờ hình sao bốn cánh: trừ đúng lớp đó ra thì hình bên dưới hiện lại nguyên vẹn."""
    n, ss = 40, 6
    x0, y0 = STAR['x'] - n, STAR['y'] - n
    a = np.asarray(im).astype(np.float32).copy()
    crop = a[y0:y0 + 2 * n, x0:x0 + 2 * n]
    t = np.abs((np.arange(2 * n * ss) + 0.5) / ss - n) / STAR['r']
    inside = (t[None, :] ** STAR['p'] + t[:, None] ** STAR['p']) <= 1
    m = inside.reshape(2 * n, ss, 2 * n, ss).mean((1, 3))
    k = m[..., None] * STAR['alpha']
    clean = ((crop - 255 * k) / (1 - k)).clip(0, 255).astype(np.uint8)
    # Nét mảnh còn sót ở mép cánh sao thì lấp bằng trung vị của chung quanh.
    soft = np.asarray(Image.fromarray(clean).filter(ImageFilter.MedianFilter(5)))
    edge = (m > 0.01) & (m < 0.99)
    clean[edge] = soft[edge]
    a[y0:y0 + 2 * n, x0:x0 + 2 * n] = clean
    return Image.fromarray(a.astype(np.uint8), 'RGB')


def toned(im, knee, keep, tint):
    a = np.asarray(im).astype(np.float32)
    light = a @ np.array([0.299, 0.587, 0.114], np.float32)
    want = np.where(light > knee, knee + (light - knee) * keep, light)
    a *= (want / np.maximum(light, 1))[..., None] * np.array(tint, np.float32)
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGB')


def main(only=()):
    for p in sorted(SRC.glob('*.png')):
        if only and p.stem not in only:
            continue
        im = Image.open(p).convert('RGB')
        if im.size != SIZE:
            raise SystemExit(f'{p.name}: cần ảnh {SIZE[0]}×{SIZE[1]}, đang là {im.width}×{im.height}')
        im = unstar(im)
        if p.stem in TONE:
            im = toned(im, *TONE[p.stem])
        save(im, OUT / f'{p.stem}.webp', 78)


if __name__ == '__main__':
    main(sys.argv[1:])
