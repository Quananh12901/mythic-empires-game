"""Tranh của Dương Tiễn, cắt từ các tấm Gemini nền hồng trong assets-src/heroes/gemini/.

- duongtien_t1.png         -> public/assets/heroes/duongtien/t1.webp         đứng, chạy, đâm (4×3)
- duongtien_skills_t1.png  -> public/assets/heroes/duongtien/skills_t1.webp  ba chiêu (4×3)
- haothienkhuyen.png       -> public/assets/heroes/duongtien/khuyen.webp     Hao Thiên Khuyển (4×2)
- duongtien_vatphep.png    -> public/assets/heroes/duongtien/ung.webp        chim ưng: cánh lên, cánh xuống, vồ (3×1)
                              public/assets/heroes/duongtien/bua.webp        búa Phách Sơn dựng đứng

Dạng Pháp Tướng (biến hình ở cấp 100):
- duongtien_tf.png         -> public/assets/heroes/duongtien/tf.webp         đứng, bước, quét thương (4×3)
- duongtien_tf_skills.png  -> public/assets/heroes/duongtien/tf_skills.webp  ba chiêu của dạng này (4×3)
- duongtien_tf_vatphep.png -> public/assets/heroes/duongtien/thiencau.webp   Thiên Cẩu: há mồm, ngậm mồm (2×1)
                              public/assets/heroes/duongtien/nui.webp        ngọn núi Di Sơn Trấn Yêu: nguyên, đã cắm xuống đất (2×1)
                              public/assets/heroes/duongtien/xich.webp       dải xích, dài đủ một tầm chiêu
                              public/assets/heroes/duongtien/moc.webp        mũi thương gắn đầu xích

Cỡ ô và điểm đặt chân của các tấm tướng ghi vào src/config/sheetHeroes.json. Chỗ con mắt thứ ba của từng khung và cỡ ô
của chó, chim, búa, núi, xích ghi vào src/config/duongtienFrames.json.
Chân dung và biểu tượng: tools/cut_hero_icons.py. Tranh lớn ở Đại sảnh: tools/cut_sheets.py heroes.

Chạy: python tools/cut_duongtien.py
"""
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_gemini_heroes import label, scaled, spans, trunk, write_meta  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src/heroes/gemini'
OUT = ROOT / 'public/assets/heroes/duongtien'

# Chiều cao từ gót tới đỉnh đầu: trên tấm gốc và trong ô. Mũi đao và đầu cánh cao hơn đầu nên không tính.
# Dạng Pháp Tướng hiện to gấp đôi trên sân nên ô của nó cũng nhiều điểm ảnh hơn.
SIZES = {'t1': (484, 280), 'skills_t1': (484, 280), 'tf': (440, 380), 'tf_skills': (440, 380)}
# Hai tấm của một dạng vẽ cùng một cỡ người. Số đo lấy bằng mắt trên tấm gốc, theo 12 tư thế trái sang phải, trên xuống dưới:
# - stand: hoành độ chỗ đứng. Cánh lệch hẳn về một bên nên đo ở thắt lưng; hàng đâm đo theo chân sau để chân không trượt.
#   Dạng Pháp Tướng đo ở giữa hai bàn chân, riêng hàng bước đo ở thắt lưng.
# - ground: mặt đất của ba hàng. - eyes: tâm con mắt thứ ba.
POSES = {
    't1': dict(
        stand=[276, 817, 1357, 1897, 296, 843, 1389, 1935, 254, 801, 1397, 2056],
        ground=[571, 1133, 1723],
        eyes=[(281, 150), (821, 150), (1362, 149), (1903, 151), (359, 744), (907, 746), (1457, 749), (2004, 750),
              (272, 1313), (843, 1317), (1498, 1356), (2088, 1311)]),
    'skills_t1': dict(
        stand=[270, 901, 1440, 2021, 296, 840, 1419, 2018, 296, 889, 1424, 2055],
        ground=[556, 1155, 1741],
        eyes=[(327, 282), (913, 163), (1537, 240), (2073, 299), (291, 742), (896, 782), (1513, 827), (2059, 783),
              (312, 1327), (888, 1309), (1464, 1361), (2056, 1320)]),
    'tf': dict(
        stand=[297, 884, 1470, 2051, 309, 899, 1479, 2064, 326, 865, 1393, 2036],
        ground=[573, 1149, 1727],
        eyes=[(314, 168), (898, 160), (1484, 153), (2070, 168), (346, 755), (923, 742), (1515, 755), (2088, 747),
              (332, 1345), (910, 1353), (1478, 1360), (2066, 1327)]),
    'tf_skills': dict(
        stand=[305, 888, 1498, 2061, 271, 889, 1465, 2051, 305, 891, 1429, 2051],
        ground=[573, 1154, 1740],
        eyes=[(336, 161), (917, 162), (1494, 175), (2094, 173), (372, 875), (906, 736), (1570, 837), (2080, 749),
              (316, 1335), (899, 1314), (1493, 1365), (2075, 1323)]),
}
# Ô của chó săn và chim ưng (rộng, cao, chỗ đặt chân hoặc giữa thân) và tỉ lệ thu nhỏ so với tấm gốc.
HOUND = dict(fw=224, fh=156, ax=112, ay=152, k=0.268)
HAWK = dict(fw=488, fh=540, ax=256, ay=269, k=0.5)
AXE_TALL = 560
# Vật phép của dạng Pháp Tướng: khung trên tấm gốc, chỗ neo (giữa hai hàm, giữa chân núi, đuôi mũi thương) và tỉ lệ thu nhỏ.
JAWS = dict(boxes=[(41, 124, 1051, 813), (1120, 144, 2116, 804)], spots=[(918, 368), (2000, 376)], fw=744, fh=512, ax=640, ay=184, k=0.72)
PEAK = dict(box=(137, 923, 941, 1624), spot=(540, 1372), k=0.72)
# Vành chân núi trên ảnh đã thu: giữa, nửa bề ngang, chỗ hai mép chạm đất và giữa vành thấp hơn mép bao nhiêu.
ROOTS = dict(x=290, half=277, rim=278, drop=74)
# Một mắt xích đen và một mắt xích bạc, cắt ở giữa hai mắt đen nên nối bao nhiêu lần cũng liền.
CHAIN = dict(box=(1202, 1226, 1504, 1342), k=0.44, times=10)
HOOK = dict(box=(1724, 1168, 2198, 1399), spot=(1730, 1286), k=0.44)


def key_magenta(im, faces=()):
    """Nền hồng thành trong suốt, kể cả khe hở nhỏ giữa lông cánh và tóc. Quanh `faces` (tâm con mắt thứ ba) chỉ vành sát
    nền mới bị khử hồng, nên ba con mắt tím giữ nguyên màu."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    bg = np.median(rgb[:6].reshape(-1, 3), axis=0)

    def amount(c):
        return np.minimum(c[..., 0], c[..., 2]) - c[..., 1]

    mix = np.clip((amount(rgb) / amount(bg) - 0.05) / 0.89, 0, 1)
    lab, n = label(mix > 0.5)
    open_ = (np.bincount(lab.ravel(), minlength=n + 1) > 40)
    open_[0] = False
    near = np.asarray(Image.fromarray((open_[lab] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    skin = Image.new('L', im.size, 0)
    for x, y in faces:
        ImageDraw.Draw(skin).rectangle((x - 34, y - 24, x + 17, y + 21), fill=255)
    near |= np.asarray(skin) == 0
    alpha = np.where(near, 1 - mix, 1)
    color = np.where(near[..., None], np.clip((rgb - mix[..., None] * bg) / np.maximum(alpha, 0.08)[..., None], 0, 255), rgb)
    cast = np.clip(amount(color), 0, None) * near
    color[..., 0] -= cast
    color[..., 2] -= cast
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


def figures(name, cols, faces=()):
    """Từng hình rời trên tấm, theo hàng rồi theo cột: (ảnh cắt sát, khung trên tấm gốc). Dấu sao của Gemini là mảng nhỏ nên bị bỏ."""
    im = key_magenta(Image.open(SRC / f'{name}.png'), faces)
    data = np.asarray(im)
    lab, n = label(data[..., 3] > 90)
    ys, xs = np.nonzero(lab)
    ids = lab[ys, xs]
    out = []
    for i in np.nonzero(np.bincount(ids, minlength=n + 1) >= 3000)[0]:
        x, y = xs[ids == i], ys[ids == i]
        box = (max(0, int(x.min()) - 4), max(0, int(y.min()) - 4), min(im.width, int(x.max()) + 5), min(im.height, int(y.max()) + 5))
        cut = np.s_[box[1]:box[3], box[0]:box[2]]
        mine = np.asarray(Image.fromarray(((lab[cut] == i) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
        piece = data[cut].copy()
        piece[..., 3] = np.where(mine, piece[..., 3], 0)
        out.append((Image.fromarray(piece, 'RGBA'), box))
    # xếp theo hàng trước, trong hàng theo tâm ngang
    rows = spans((data[..., 3] > 90).any(axis=1), 100)
    where = lambda b: next(r for r, (t, e) in enumerate(rows) if t <= (b[1] + b[3]) / 2 < e)
    out.sort(key=lambda p: (where(p[1]), p[1][0] + p[1][2]))
    if len(out) != len(rows) * cols:
        raise ValueError(f'{name}: đếm được {len(out)} hình trên {len(rows)} hàng, cần {cols} hình mỗi hàng')
    return out


def shrink(piece, k):
    return scaled(piece, max(1, round(piece.width * k)), max(1, round(piece.height * k)))


def save(im, name, quality=88, **how):
    path = OUT / f'{name}.webp'
    im.save(path, **({'quality': quality, 'method': 6} | how))
    print(f'{name}: {im.width}×{im.height}, {path.stat().st_size // 1024} KB')


def poses(name):
    """12 tư thế của một tấm: (ảnh đã thu, từ mép trái tới chỗ đứng, từ mép trên tới mặt đất)."""
    (body, tall), m = SIZES[name], POSES[name]
    k = tall / body
    # Mắt của dạng Pháp Tướng trắng toát, màu hồng ở đó là của nền nên khử hết.
    art = figures('duongtien_' + name, 4, m['eyes'] if name in ('t1', 'skills_t1') else ())
    return [(shrink(p, k), round((m['stand'][i] - b[0]) * k), round((m['ground'][i // 4] - b[1]) * k)) for i, (p, b) in enumerate(art)]


def heroes(sheets, keep):
    """Xếp các tấm của một dạng vào lưới 4×3 cùng cỡ ô, gửi từng tấm cho `keep` cất đi. Trả về cỡ ô và chỗ con mắt thứ ba trên từng khung."""
    every = [x for s in sheets.values() for x in s]
    ax, ay = max(mx for _, mx, _ in every) + 2, max(gy for _, _, gy in every) + 2
    fw = ax + max(p.width - mx for p, mx, _ in every) + 2
    fh = ay + max(p.height - gy for p, _, gy in every) + 2
    fw, fh = fw + fw % 2, fh + fh % 2
    for name, art in sheets.items():
        out = Image.new('RGBA', (fw * 4, fh * 3))
        for i, (p, mx, gy) in enumerate(art):
            out.paste(p, (i % 4 * fw + ax - mx, i // 4 * fh + ay - gy))
        keep(out, name)
    body, tall = SIZES[next(iter(sheets))]
    cell, k = dict(fw=fw, fh=fh, anchorX=ax, anchorY=ay, refHeight=tall), tall / body
    print('ô', cell)
    return cell, {name: [[round(ax + (x - POSES[name]['stand'][i]) * k, 1), round(ay + (y - POSES[name]['ground'][i // 4]) * k, 1)]
                         for i, (x, y) in enumerate(POSES[name]['eyes'])] for name in sheets}


def grid(name, art, c, cols, spots):
    """Xếp các hình vào lưới ô cố định; `spots` là chỗ đặt (x, y) của từng hình trên tấm gốc."""
    out = Image.new('RGBA', (c['fw'] * cols, c['fh'] * ((len(art) + cols - 1) // cols)))
    for i, ((p, b), (sx, sy)) in enumerate(zip(art, spots)):
        small = shrink(p, c['k'])
        x, y = c['ax'] - round((sx - b[0]) * c['k']), c['ay'] - round((sy - b[1]) * c['k'])
        if x < 0 or y < 0 or x + small.width > c['fw'] or y + small.height > c['fh']:
            raise ValueError(f'{name}: hình {i} tràn ô ({x}, {y}, {small.width}×{small.height})')
        out.paste(small, (i % cols * c['fw'] + x, i // cols * c['fh'] + y))
    save(out, name)
    return {name: {key: c[key] for key in ('fw', 'fh', 'ax', 'ay')}}


def hound():
    art = figures('haothienkhuyen', 4)
    ground = [max(b[3] for _, b in art[r * 4:r * 4 + 4]) - 4 for r in (0, 1)]
    return grid('khuyen', art, HOUND, 4, [(b[0] + trunk(p), ground[i // 4]) for i, (p, b) in enumerate(art)])


def props():
    up, down, grab, axe = figures('duongtien_vatphep', 2)
    # Giữa thân chim (gốc cánh), đo bằng mắt trên tấm gốc: ba khung trùng nhau thì đổi khung không giật.
    cells = grid('ung', [up, down, grab], HAWK, 3, [(587, 560), (1600, 333), (587, 1293)])
    small = shrink(axe[0], AXE_TALL / axe[0].height)
    save(small, 'bua')
    # Điểm cầm nằm giữa cán, gần chuôi.
    cols = np.nonzero(np.asarray(small)[round(AXE_TALL * 0.8):, :, 3].max(axis=0) > 90)[0]
    return cells | {'bua': dict(fw=small.width, fh=small.height, ax=int(cols[0] + cols[-1]) // 2, ay=round(AXE_TALL * 0.93))}


def planted(im):
    """Núi đã cắm xuống đất: giấu phần chân theo vành elip của mặt đất (hai mép cao, giữa thấp), mép gồ ghề và sẫm lại ở chỗ chạm đất."""
    w, h = im.size
    x = (np.arange(w) - ROOTS['x']) / ROOTS['half']
    edge = ROOTS['rim'] + ROOTS['drop'] * np.sqrt(np.clip(1 - x * x, 0, 1))
    edge += np.interp(np.arange(w), np.linspace(0, w, 34), np.random.default_rng(7).uniform(-10, 8, 34))
    a = np.asarray(im).astype(float)
    above = edge - np.arange(h)[:, None]
    a[..., 3] *= np.clip(above / 2, 0, 1)
    a[..., :3] *= (0.3 + 0.7 * np.clip(above / 46, 0, 1))[..., None]
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def relics():
    """Vật phép của dạng Pháp Tướng. Cắt theo khung chứ không theo mảng liền, để khói đuôi chó và mây quanh núi còn nguyên phần mờ."""
    im = key_magenta(Image.open(SRC / 'duongtien_tf_vatphep.png'))
    cells = grid('thiencau', [(im.crop(b), b) for b in JAWS['boxes']], JAWS, 2, JAWS['spots'])
    for name, c in (('nui', PEAK), ('moc', HOOK)):
        small = shrink(im.crop(c['box']), c['k'])
        if name == 'nui':
            both = Image.new('RGBA', (small.width * 2, small.height))
            both.paste(small, (0, 0))
            both.paste(planted(small), (small.width, 0))
            save(both, name)
        else:
            save(small, name)
        cells[name] = dict(fw=small.width, fh=small.height, ax=round((c['spot'][0] - c['box'][0]) * c['k']), ay=round((c['spot'][1] - c['box'][1]) * c['k']))
    link = shrink(im.crop(CHAIN['box']), CHAIN['k'])
    row = Image.new('RGBA', (link.width * CHAIN['times'], link.height))
    for i in range(CHAIN['times']):
        row.paste(link, (i * link.width, 0))
    save(row, 'xich')
    return cells | {'xich': dict(fw=row.width, fh=row.height, ax=0, ay=row.height // 2)}


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with Pool(4) as pool:
        rest = [pool.apply_async(job) for job in (hound, props, relics)]
        done = dict(zip(POSES, pool.map(poses, POSES)))
        # Nén tấm lớn ở mức 6 mất 40 giây mà chỉ nhỏ hơn mức 4 vài phần trăm.
        small = lambda im, name: rest.append(pool.apply_async(save, (im, name), dict(method=4)))
        big = lambda im, name: rest.append(pool.apply_async(save, (im, name), dict(method=4, quality=78, alpha_quality=80)))
        cell, eyes = heroes({name: done[name] for name in ('t1', 'skills_t1')}, small)
        giant, more = heroes({name: done[name] for name in ('tf', 'tf_skills')}, big)
        eyes |= more
        art = {}
        for job in rest:
            art |= job.get() or {}
    write_meta({'duongtien': cell}, {'duongtien': giant})
    row = lambda items: ',\n'.join(f'    "{name}": {json.dumps(v)}' for name, v in items)
    with open(ROOT / 'src/config/duongtienFrames.json', 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n  "eyes": {\n%s\n  },\n  "art": {\n%s\n  }\n}\n' % (row([('base', eyes['t1']), ('skills', eyes['skills_t1']), ('tf', eyes['tf']), ('tfSkills', eyes['tf_skills'])]), row(art.items())))
