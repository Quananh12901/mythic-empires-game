"""Cắt tranh boss làm riêng cho Đấu trường: Chúa Tể Hắc Ám (8 tư thế, nền xanh lá), các vật boss dựng trên sân,
hiệu ứng chiêu và biểu tượng nội tại.

Nguồn trong assets-src/enemies/:
- shadow/shadowLord.png: 4 × 2 tư thế theo khung chung của boss (đứng, bước, bước, quỵ; giơ búa, vung tới, giơ hai tay, nện đất).
  -> public/assets/hero-art/units/shadowLord.webp, 1200 × 600, chân cách đáy ô 14 px.
- props/boss_props.png: nền hồng, 4 × 2 ô: Tâm Rễ, Tâm Rễ nứt, bình linh hồn, bình nứt, Kén Băng, kén nứt, linh hồn, ô trống.
  -> public/assets/enemies/props/boss_props.webp, 8 khung 340 × 420, vật đứng giữa ô và chạm đáy ô.
- props/boss_extra.png: nền hồng, 2 × 2 ô: vũng dung nham (hai lúc khác nhau), dây xích lửa nằm ngang, mũi băng chúc xuống.
  -> props/lava_pool.webp (2 khung 440 × 220, kéo về đúng tỉ lệ 2:1 của sàn), props/fire_chain.webp (512 × 84, nối đuôi nhau được),
     props/icicle.webp (84 × 300).
- props/boss_icons.png: 4 × 3 huy hiệu tròn nền hồng, thứ tự theo ICONS -> public/assets/enemies/props/icon_<mã>.webp, 128 × 128.
- <gói>/<boss>_vfx_<mã>.png: tấm hiệu ứng 4 × 4 nền đen -> public/assets/enemies/props/vfx_<mã>.webp, 1024 × 1024.
- forest/treantBoss/vfx_wrath_of_cursed_forest.webp (đã cắt sẵn trong public): cột sáng chạm mép trên của ô nên phóng to thì lộ cạnh vuông.
  -> props/vfx_wrath.webp: cùng khung, đỉnh cột thu nhọn và mờ dần.
- forest/frostQueen/vfx_blizzard.webp: cơn bão vẽ bị cắt thẳng hai bên, đặt cạnh nhau thì lộ khung.
  -> props/vfx_storm.webp: cùng khung, hai bên mờ dần.

Chạy: python tools/extract_bosses.py            (mọi tấm có trong assets-src)
      python tools/extract_bosses.py lord props (chỉ vài tấm)
Đặt PACKS_PREVIEW=<thư mục> để ghi thêm bản xem thử trên nền xám và nền tối."""
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_gemini_heroes import scaled  # noqa: E402
from cut_sheets import key_diff, key_flat, objects, save  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src' / 'enemies'
UNITS = ROOT / 'public' / 'assets' / 'hero-art' / 'units'
PROPS = ROOT / 'public' / 'assets' / 'enemies' / 'props'

# Khung 4 × 2 dùng chung của boss: ô 300, chân cách đáy 14, người đứng thẳng cao 232.
CELL, FOOT, TALL = 300, 286, 232


def preview(im, name, cell=CELL):
    folder = os.environ.get('PACKS_PREVIEW')
    if not folder:
        return
    out = Image.new('RGB', (im.width, im.height * 2), (150, 152, 158))
    out.paste((26, 22, 34), (0, im.height, im.width, im.height * 2))
    for y in (0, im.height):
        out.paste(im, (0, y), im)
    d = ImageDraw.Draw(out)
    for c in range(1, 4):
        d.line([(c * cell, 0), (c * cell, out.height)], fill=(255, 90, 90))
    out.save(Path(folder) / f'{name}.png')


def despill(im):
    """Bỏ ám xanh lá của nền. Chỗ đặc: kênh lục không vượt đỏ và lam. Chỗ trong mờ (khói áo choàng, quầng phép) vốn màu tím:
    phần lục dư bớt đi và bù một ít vào kênh đỏ cho về đúng tông."""
    a = np.asarray(im).astype(np.float32)
    r, g, b, alpha = (a[..., i] for i in range(4))
    solid = np.asarray(Image.fromarray((alpha > 250).astype(np.uint8) * 255, 'L').filter(ImageFilter.MinFilter(9))) > 0
    over = np.clip(g - r, 0, None)
    a[..., 0] = np.where(solid, r, np.clip(r + over * 0.45, 0, 255))
    a[..., 1] = np.where(solid, np.minimum(g, np.maximum(r, b) * 0.55 + np.minimum(r, b) * 0.45 + 6), np.minimum(g - over * 0.8, a[..., 0] * 0.55 + b * 0.35))
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def fade_left(im, px):
    """Mờ dần mép trái: đuôi áo choàng dài quá ô thì tan ra, không bị cắt ngang."""
    a = np.asarray(im).astype(np.float32)
    a[..., 3] *= np.clip(np.arange(a.shape[1]) / px, 0, 1)[None, :]
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def body_x(im):
    """Hoành độ thân người: trung vị các điểm đặc ở phần ba dưới, nơi có hai chân."""
    a = np.asarray(im.getchannel('A')) > 128
    h = a.shape[0]
    xs = np.nonzero(a[int(h * 0.55):])[1]
    return float(np.median(xs))


def lord():
    im = despill(key_diff(Image.open(SRC / 'shadow' / 'shadowLord.png')))
    # Phần tranh nằm trong 1420 × 710 của khung 1600 × 900, y như tấm mẫu tư thế.
    got = objects(im, 4, 2, area=(20 / 1600, 0, 1440 / 1600, 730 / 900))
    # Tỉ lệ chung theo tư thế đứng, để mọi tư thế cùng cỡ người.
    k = TALL / got[0][0].height
    sheet = Image.new('RGBA', (CELL * 4, CELL * 2))
    for i, (piece, box) in enumerate(got):
        small = scaled(piece, round(piece.width * k), round(piece.height * k))
        # Neo theo hông của người chứ không theo khung hình, vì áo choàng và búa lệch về hai phía.
        ax = ANCHOR[i] * k if i in ANCHOR else body_x(piece) * k
        x = min(round(CELL / 2 - ax), CELL - small.width - 4)
        tile = Image.new('RGBA', (CELL, CELL))
        cut = small.crop((max(0, 2 - x), max(0, small.height - FOOT), small.width, small.height))
        tile.alpha_composite(fade_left(cut, 26) if x < 2 else cut, (max(2, x), max(0, FOOT - small.height)))
        sheet.paste(tile, ((i % 4) * CELL, (i // 4) * CELL))
        print(f'  ô {i}: {small.width}x{small.height} tại x={x}')
    save(sheet, UNITS / 'shadowLord.webp', quality=88)
    preview(sheet, 'shadowLord')


# Chỉnh tay điểm neo (px của mảnh gốc) khi trung vị lệch; để trống là tự tính.
ANCHOR: dict[int, float] = {}

# Ô vật dựng: rộng, cao; chiều cao từng vật trong ô (bản nứt cùng tỉ lệ với bản nguyên để đổi hình không bị giật).
PROP_W, PROP_H = 340, 420
PROP_TALL = [300, 300, 330, 330, 408, 408, 190]


def props():
    got = objects(key_flat(Image.open(SRC / 'props' / 'boss_props.png'), glow=True), 4, 2)
    sheet = Image.new('RGBA', (PROP_W * 4, PROP_H * 2))
    for i, tall in enumerate(PROP_TALL):
        piece = got[i][0]
        k = tall / got[i - i % 2][0].height
        small = scaled(piece, round(piece.width * k), round(piece.height * k))
        x, y = (PROP_W - small.width) // 2, PROP_H - small.height - 4
        sheet.alpha_composite(small, ((i % 4) * PROP_W + x, (i // 4) * PROP_H + max(0, y)))
        print(f'  vật {i}: {small.width}x{small.height}')
    save(sheet, PROPS / 'boss_props.webp', quality=88)
    preview(sheet, 'boss_props', PROP_W)


# Cùng thứ tự với `BossIcon` trong src/config/bosses.ts.
ICONS = ['heart', 'thorn', 'soul', 'blink', 'heat', 'burn', 'cold', 'cocoon', 'jar', 'curse', 'memory', 'riddle']


def icons():
    """Huy hiệu là hình tròn đều nên cắt bằng mặt nạ tròn khử răng cưa, vành không dính màu nền."""
    im = Image.open(SRC / 'props' / 'boss_icons.png').convert('RGB')
    rgb = np.asarray(im).astype(np.int32)
    solid = ~((rgb[..., 0] > 170) & (rgb[..., 2] > 170) & (rgb[..., 1] < 90))
    h, w = solid.shape
    side, sheet = 128, Image.new('RGBA', (128 * 4, 128 * 3))
    for i, name in enumerate(ICONS):
        r, c = divmod(i, 4)
        y0, x0 = round(r * h / 3), round(c * w / 4)
        cell = solid[y0:round((r + 1) * h / 3), x0:round((c + 1) * w / 4)]
        # Hàng và cột có nhiều điểm đặc mới tính, để vài điểm nhiễu ở nền không kéo khung ra.
        ys, xs = np.nonzero(cell.sum(1) > 12)[0], np.nonzero(cell.sum(0) > 12)[0]
        cy, cx = y0 + (ys[0] + ys[-1]) / 2, x0 + (xs[0] + xs[-1]) / 2
        rad = min(ys[-1] - ys[0], xs[-1] - xs[0]) / 2 - 3
        big = side * 4
        disc = im.transform((big, big), Image.AFFINE, (2 * rad / big, 0, cx - rad, 0, 2 * rad / big, cy - rad), Image.BICUBIC)
        mask = Image.new('L', (big, big))
        ImageDraw.Draw(mask).ellipse((2, 2, big - 3, big - 3), fill=255)
        disc.putalpha(mask)
        small = disc.resize((side, side), Image.LANCZOS)
        save(small, PROPS / f'icon_{name}.webp', quality=90)
        sheet.paste(small, (c * side, r * side))
    preview(sheet, 'boss_icons', side)


def vfx(src):
    """Tấm hiệu ứng 4 × 4 nền đen, vẽ bằng chế độ Screen: hạ nền về đen tuyệt đối và mờ dần ở mép từng ô để không lộ viền."""
    rgb = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    h, w = rgb.shape[:2]
    side = 256
    out = np.zeros((side * 4, side * 4, 3), np.uint8)
    yy, xx = np.mgrid[0:side, 0:side]
    edge = np.minimum(np.minimum(xx, side - 1 - xx), np.minimum(yy, side - 1 - yy))
    fade = np.clip(edge / 20, 0, 1)[..., None] ** 1.4
    for i in range(16):
        # Ô cuối có dấu của Gemini nên bỏ trống.
        if i == 15:
            break
        r, c = divmod(i, 4)
        cell = rgb[round(r * h / 4):round((r + 1) * h / 4), round(c * w / 4):round((c + 1) * w / 4)]
        im = np.asarray(Image.fromarray(np.clip((cell - 10) * 1.04, 0, 255).astype(np.uint8)).resize((side, side), Image.LANCZOS))
        out[r * side:(r + 1) * side, c * side:(c + 1) * side] = (im * fade).astype(np.uint8)
    name = src.stem.partition('_vfx_')[2]
    save(Image.fromarray(out), PROPS / f'vfx_{name}.webp', quality=86)
    folder = os.environ.get('PACKS_PREVIEW')
    if folder:
        Image.fromarray(out).save(Path(folder) / f'vfx_{name}.png')


WRATH = ROOT / 'public' / 'assets' / 'enemies' / 'forest' / 'treantBoss' / 'vfx_wrath_of_cursed_forest.webp'


def wrath():
    rgb = np.asarray(Image.open(WRATH).convert('RGB')).astype(np.float32)
    side = rgb.shape[0] // 4
    yy, xx = np.mgrid[0:side, 0:side]
    # Giữa cột mờ muộn hơn hai bên nên đỉnh cột nhọn như ngọn lửa.
    top = np.clip((yy - 4 - 105 * np.abs(xx - side / 2) / (side / 2)) / 78, 0, 1)
    edge = np.clip(np.minimum(xx, side - 1 - xx) / 18, 0, 1)
    mask = np.tile((top * top * (3 - 2 * top) * edge)[..., None], (4, 4, 1))
    out = Image.fromarray((rgb * mask).astype(np.uint8))
    save(out, PROPS / 'vfx_wrath.webp', quality=88)
    folder = os.environ.get('PACKS_PREVIEW')
    if folder:
        out.save(Path(folder) / 'vfx_wrath.png')


STORM = next((ROOT / 'public' / 'assets' / 'enemies').glob('*/frostQueen/vfx_blizzard.webp'))


def storm():
    rgb = np.asarray(Image.open(STORM).convert('RGB')).astype(np.float32)
    side = rgb.shape[0] // 4
    x = (np.arange(side) + 0.5) / side
    k = np.clip((0.5 - np.abs(x - 0.5) - 0.03) / 0.24, 0, 1)
    mask = np.tile((k * k * (3 - 2 * k))[None, :, None], (rgb.shape[0], 4, 1))
    save(Image.fromarray((rgb * mask).astype(np.uint8)), PROPS / 'vfx_storm.webp', quality=88)


# Khung vũng dung nham, dây xích, mũi băng.
POOL_W, POOL_H = 440, 220
CHAIN_W, CHAIN_H = 512, 84
ICE_W, ICE_H = 84, 300


def extra():
    im = Image.open(SRC / 'props' / 'boss_extra.png')
    # Vũng dung nham tách nền thường: tách ám hồng sẽ làm đá xám ngả xanh. Xích có lửa loang vào nền nên phải tách.
    got = objects(key_flat(im.crop((0, 0, im.width, im.height // 2))), 2, 1) + objects(key_flat(im, glow=True), 2, 2)[2:]
    pools = Image.new('RGBA', (POOL_W * 2, POOL_H))
    for i in (0, 1):
        # Tranh vẽ dẹt hơn sàn game nên kéo cao lên cho mép vũng khớp vùng gây sát thương.
        pools.paste(scaled(got[i][0], POOL_W - 4, POOL_H - 4), (i * POOL_W + 2, 2))
    save(pools, PROPS / 'lava_pool.webp', quality=86)
    # Xích: bỏ nửa mắt xích ở hai đầu để các đoạn nối vào nhau liền mạch.
    piece = got[2][0]
    w = piece.width
    piece = piece.crop((round(w * CHAIN_CUT), 0, round(w * (1 - CHAIN_CUT)), piece.height))
    k = CHAIN_W / piece.width
    small = scaled(piece, CHAIN_W, round(piece.height * k))
    chain = Image.new('RGBA', (CHAIN_W, CHAIN_H))
    chain.alpha_composite(small.crop((0, max(0, small.height - CHAIN_H), CHAIN_W, small.height)), (0, max(0, CHAIN_H - small.height)))
    save(chain, PROPS / 'fire_chain.webp', quality=88)
    piece = got[3][0]
    k = min((ICE_W - 4) / piece.width, (ICE_H - 4) / piece.height)
    small = scaled(piece, round(piece.width * k), round(piece.height * k))
    ice = Image.new('RGBA', (ICE_W, ICE_H))
    ice.alpha_composite(small, ((ICE_W - small.width) // 2, ICE_H - small.height - 2))
    save(ice, PROPS / 'icicle.webp', quality=88)
    print('  xích', small.size, 'từ', [g[0].size for g in got])
    for sheet, name in ((pools, 'lava_pool'), (chain, 'fire_chain'), (ice, 'icicle')):
        preview(sheet, name, sheet.width)


# Phần đầu dây xích bỏ đi (nửa mắt xích).
CHAIN_CUT = 0.05

JOBS = {'extra': (extra, SRC / 'props' / 'boss_extra.png'), 'storm': (storm, STORM), 'wrath': (wrath, WRATH), 'lord': (lord, SRC / 'shadow' / 'shadowLord.png'), 'props': (props, SRC / 'props' / 'boss_props.png'), 'icons': (icons, SRC / 'props' / 'boss_icons.png')}
for _pack, _file in (('shadow', 'shadowLord_vfx_dark_quake'), ('shadow', 'shadowLord_vfx_black_hole'), ('shadow', 'voMinh_vfx_mind_burst')):
    _src = SRC / _pack / f'{_file}.png'
    JOBS[_file.partition('_vfx_')[2]] = ((lambda s=_src: vfx(s)), _src)

if __name__ == '__main__':
    for name in sys.argv[1:] or [k for k, (_, src) in JOBS.items() if src.exists()]:
        JOBS[name][0]()
