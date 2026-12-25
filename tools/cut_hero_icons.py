"""Chân dung và biểu tượng kỹ năng của năm tướng một bậc, cắt từ tranh Gemini.

- assets-src/heroes/full/<tướng>.png    -> public/assets/hero-art/<tướng>.webp (508×508, cận mặt)
- assets-src/heroes/icons/<tướng>.png   -> public/assets/heroes/<tướng>/skill_<mã>.webp (144×144)
  Tấm biểu tượng là lưới 3×3 sát mép nhau; bảy ô đầu theo đúng thứ tự kỹ năng trong src/config/heroes.ts.

Tranh toàn thân cho Đại sảnh tướng cắt bằng: python tools/cut_sheets.py heroes
Chạy: python tools/cut_hero_icons.py [tướng ...]
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src' / 'heroes'
OUT = ROOT / 'public' / 'assets'

# Khung cận mặt trên tranh gốc 1752×2336 (tâm x, tâm y, cạnh) và mã bảy kỹ năng.
HEROES = {
    'nguumavuong': ((867, 498, 904), ['honthietcon', 'manngu', 'binhthienhong', 'thietnguugiap', 'bachnguu', 'minhdong', 'binhthien']),
    'nhaiti': ((1116, 544, 876), ['songnhan', 'anhtap', 'lienanh', 'annanh', 'tatbao', 'thuan', 'khatmau']),
    'giacatluong': ((959, 517, 628), ['vuphien', 'giodong', 'battran', 'khongthanh', 'thattinh', 'lienhoan', 'camnang']),
    'hangnga': ((950, 544, 600), ['luatrang', 'trangram', 'thongoc', 'vuy', 'linhduoc', 'quehoa', 'trangtron']),
    'thanhsuong': ((886, 609, 554), ['phikiem', 'hoiphong', 'kiemtrieu', 'kiemcuong', 'vankiem', 'songkiem', 'kiemtam']),
}


def main():
    for hero in sys.argv[1:] or HEROES:
        (cx, cy, side), skills = HEROES[hero]
        full = Image.open(SRC / 'full' / f'{hero}.png').convert('RGB')
        half = side // 2
        face = full.crop((cx - half, cy - half, cx + half, cy + half)).resize((508, 508), Image.LANCZOS)
        face.save(OUT / 'hero-art' / f'{hero}.webp', quality=90, method=6)
        grid = Image.open(SRC / 'icons' / f'{hero}.png').convert('RGB')
        folder = OUT / 'heroes' / hero
        folder.mkdir(parents=True, exist_ok=True)
        step, trim = grid.width / 3, 7
        for i, skill in enumerate(skills):
            x, y = i % 3 * step, i // 3 * step
            tile = grid.crop((round(x + trim), round(y + trim), round(x + step - trim), round(y + step - trim)))
            tile.resize((144, 144), Image.LANCZOS).save(folder / f'skill_{skill}.webp', quality=90, method=6)
        print(hero, 'chân dung 508,', len(skills), 'biểu tượng')


if __name__ == '__main__':
    main()
