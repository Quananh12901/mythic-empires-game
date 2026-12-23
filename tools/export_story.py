"""Xuất tranh truyện mở đầu và bản đồ chiến dịch từ assets-src sang public.

Bốn cảnh truyện được xén mép phải và mép dưới để bỏ phần góc có dấu của Gemini, rồi thu về bề ngang 1920.
Bản đồ chiến dịch giữ nguyên khung hình vì toạ độ ải tính theo phần trăm của cả tranh.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src'
OUT = ROOT / 'public' / 'assets'


def save(img: Image.Image, path: Path, width: int, quality: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    height = round(img.height * width / img.width)
    img.convert('RGB').resize((width, height), Image.LANCZOS).save(path, 'WEBP', quality=quality, method=6)
    print(f'{path.relative_to(ROOT)}  {width}x{height}  {path.stat().st_size // 1024} KB')


def main() -> None:
    for n in range(1, 5):
        img = Image.open(SRC / 'story' / f'scene_{n}.png')
        w, h = img.size
        # Dấu nằm ở 94,5–97,5% bề ngang và 88,5–95,5% bề cao: chỉ cần bỏ 12% phía dưới, xén đều hai bên để giữ tỉ lệ 16:9.
        img = img.crop((round(w * 0.06), 0, round(w * 0.94), round(h * 0.88)))
        save(img, OUT / 'story' / f'scene_{n}.webp', 1920, 82)
    save(Image.open(SRC / 'campaign' / 'world_road.png'), OUT / 'campaign' / 'world_road.webp', 2400, 80)
    save(Image.open(SRC / 'campaign' / 'world_road.png'), OUT / 'campaign' / 'world_road-small.webp', 640, 74)


if __name__ == '__main__':
    main()
