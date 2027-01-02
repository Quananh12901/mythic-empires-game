"""Tranh của La Hầu (Thần Nhật Thực, hai tay cầm lưỡi hái), cắt từ các tấm Gemini trong assets-src/heroes/.

Bảy tấm dáng nền xanh lá `gemini/nhatthuc_1..7.png`, mỗi tấm hai hàng bốn dáng (tên hàng ở ROWS):
- boss.webp: 48 dáng cho con boss ở chế độ Săn boss, cắt sát mép và xếp khít vào một tấm
- t1.webp, skills_t1.webp: 28 dáng cho La Hầu của người chơi (lưới 4 cột như mọi tướng một bộ hình, hàng thứ tư của
  skills_t1 là lúc nuốt chửng mặt trời)
Dạng Toàn Thực (hai nắm đấm lửa, số đo ở FORM):
- nhatthuc_tf.png, nhatthuc_tf_skills.png -> tf.webp, tf_skills.webp   lưới bốn cột
- nhatthuc_dam.png     -> tám dáng đấm luân phiên hai tay, xếp vào hai tấm trên (FORM_ROWS)
- nhatthuc_namdam.png  -> quyen.webp nắm đấm lửa bay: tay vàng, tay đen, mỗi tay hai khung
Tranh hiệu ứng nền đen, đổi độ sáng thành độ trong nên vẽ được trên cỏ sáng mà không ngả màu:
- nhatthuc_vetlua.png  -> lua.webp   tám hình lửa: vệt chém, vòng quét, sao va chạm, cột lửa...
- nhatthuc_nono.png    -> no.webp    tám khung mặt trời đen nổ tung
- nhatthuc_nhathoa.png -> hoa.webp   nhật hoa quanh mặt trời đen sau lưng
- nhatthuc_luoihai.png -> hai.webp   lưỡi hái bay một mình
- nhatthuc_mattroi.png -> nhat.webp  bốn mặt trời: nguyên, rạn vỏ, vỡ tung, mặt trời đen
Tranh mặt đất nhìn thẳng từ trên xuống, nền trắng:
- nhatthuc_an.png      -> an.webp    vành ấn nhật thực, dùng cho giữa sân và cho vùng báo chiêu
- nhatthuc_datno.png   -> dat.webp   mảng đất vỡ, khe nứt đầy dung nham
Tranh giao diện: canmat.webp (dải cận mặt), chân dung và tranh toàn thân của hai dạng, biểu tượng chiêu, thẻ chế độ.

Chỗ đứng, tâm mặt trời trên ngực của từng dáng và khung của mọi tấm ghi vào src/config/nhatthucFrames.json.
Cỡ ô của t1, skills_t1 và hai tấm dạng Toàn Thực ghi vào src/config/sheetHeroes.json.

Chạy: python tools/cut_nhatthuc.py
"""
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cut_gemini_heroes import clear_star, label, scaled, write_meta  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src/heroes'
OUT = ROOT / 'public/assets/heroes/nhatthuc'
ART = ROOT / 'public/assets'

# Chiều cao từ gót tới đỉnh sừng lúc đứng yên: trên tấm gốc, trong tấm boss, trong tấm của người chơi.
BODY, BOSS, HERO = 643, 400, 280
# Mỗi hàng dáng: số tấm, hàng, tỉ lệ kéo về cùng cỡ người, mặt đất, chỗ đứng (giữa hai bàn chân), tâm mặt trời trên ngực.
# Đo bằng mắt trên tấm gốc. Dáng bay lấy chỗ đứng ở dưới thân, dáng quỳ và nằm có mặt đất riêng.
# Hàng dưới của tấm 1 là dáng bay cũ, chỉ thấy một chân nên không dùng nữa.
ROWS = {
    'idle': (1, 0, 1.0, 747, [355, 1035, 1713, 2395], [(375, 321), (1055, 322), (1734, 320), (2415, 322)]),
    'walk': (7, 0, 0.95, 690, [425, 1103, 1785, 2466], [(485, 349), (1163, 349), (1845, 349), (2526, 349)]),
    'gulp': (7, 1, 0.95, 1496, [395, 1073, 1752, 2395], [(422, 1025), (1100, 1025), (1763, 1037), (2426, 1014)]),
    'cut': (2, 0, 1.0, 746, [360, 1021, 1640, 2372], [(358, 351), (1057, 351), (1690, 330), (2376, 312)]),
    'spin': (2, 1, 0.985, 1497, [325, 1052, 1705, 2424], [(370, 1096), (1052, 1080), (1699, 1069), (2426, 1035)]),
    'dash': (3, 0, 1.05, 704, [352, 1040, 1640, 2440], [(488, 443), (1186, 399), (1741, 360), (2496, 393)]),
    'leap': (3, 1, 1.01, [1489, 1489, 1470, 1474], [369, 1060, 1720, 2400], [(453, 1162), (1106, 1045), (1829, 1081), (2415, 1213)]),
    'toss': (4, 0, 1.0, 747, [389, 983, 1714, 2397], [(355, 340), (1075, 376), (1734, 320), (2415, 322)]),
    'sun': (4, 1, 1.0, 1503, [352, 1039, 1713, 2372], [(396, 1092), (1066, 1040), (1760, 1022), (2436, 1103)]),
    'roar': (5, 0, 1.055, 662, [330, 979, 1612, 2248], [(371, 331), (999, 274), (1637, 267), (2282, 323)]),
    'fall': (5, 1, 1.05, [1361, 1352, 1330, 1332], [397, 985, 1650, 2215], [(378, 963), (1012, 1076), (1638, 1024), (2315, 1203)]),
    'call': (6, 0, 1.0, 747, [355, 1035, 1713, 2394], [(375, 321), (1055, 322), (1734, 320), (2427, 348)]),
    'rise': (6, 1, 0.99, 1498, [391, 1058, 1690, 2420], [(425, 1095), (1109, 1087), (1722, 1047), (2448, 1066)]),
}
# Hai tấm của người chơi: đứng, chạy, chém; rồi lướt, xoáy, thả mặt trời đen.
SHEETS = {'t1': ['idle', 'walk', 'cut'], 'skills_t1': ['dash', 'spin', 'sun', 'gulp']}
# Boss không nuốt mặt trời kiểu này.
HERO_ONLY = {'gulp'}

# Dạng Toàn Thực: chiều cao lúc đứng yên trên tấm gốc và trong ô (hiện to gấp đôi trên sân nên cần nhiều điểm ảnh hơn).
# Mỗi tấm 12 dáng: chỗ đứng ngay dưới thắt lưng, để thân không giật khi đổi khung, và mặt đất của ba hàng. Đo bằng mắt.
FORM_BODY, FORM_TALL = 541, 500
FORM = {
    'tf': ([311, 895, 1479, 2063, 322, 911, 1495, 2077, 309, 883, 1477, 2053], [567, 1134, 1734]),
    'tf_skills': ([311, 895, 1479, 2063, 319, 911, 1495, 2064, 309, 886, 1473, 2061], [567, 1134, 1734]),
}
# Tấm đấm: tay vàng ở phía người xem, vung ra thì xoay lưng lại; tay đen ở phía xa, vung ra thì ngực mở. Hai tấm trên vẽ cả hai cú đấm
# bằng cùng một cánh tay, chỉ đổi màu nắm đấm, nên nhìn như đấm một tay: các dáng đấm của chúng không dùng nữa.
# Thứ tự: vàng lấy đà, vàng thẳng, thủ, đen thẳng, vàng móc lên, đen móc lên, vàng đấm thấp, đen đấm thấp.
PUNCH, PUNCH_FIT = ([314, 1037, 1693, 2406, 361, 1032, 1717, 2411], [755, 1518]), 0.951
FORM_ROWS = {
    'tf': [('tf', i) for i in range(8)] + [('dam', i) for i in range(4)],
    'tf_skills': [('tf_skills', i) for i in range(5)] + [('dam', 1), ('dam', 3)] + [('tf_skills', i) for i in range(7, 12)] + [('dam', i) for i in range(4, 8)],
}

# Bốn mặt trời trên tấm gốc: tâm và bán kính đĩa. Mặt trời đang vỡ thì không có đĩa, chỉ có từng mảng đá.
SUNS = [(490, 498, 287), (1468, 495, 285), (486, 1488, 0), (1468, 1481, 282)]
# Tám hình lửa: khung trên tấm gốc và chỗ neo (tâm vòng, đầu sao băng, chân cột lửa).
FIRE = {
    'arc': ((20, 210, 670, 620), (344, 400)),
    'ring': ((680, 210, 1370, 620), (1025, 408)),
    'crescent': ((1500, 60, 1890, 720), (1560, 392)),
    'cross': ((2090, 110, 2690, 690), (2378, 392)),
    'meteor': ((180, 780, 500, 1470), (342, 1317)),
    'star': ((690, 820, 1360, 1490), (1022, 1152)),
    'pillar': ((1470, 780, 1930, 1490), (1702, 1437)),
    'halo': ((2060, 990, 2700, 1330), (2377, 1195)),
}
BLAST = [(340, 422), (1027, 425), (1702, 425), (2380, 425), (340, 1120), (1020, 1120), (1700, 1120), (2380, 1120)]
SKILLS = ['nhatquyen', 'xungnhat', 'tuphach', 'nhatgiap', 'hacnhat']
FORM_SKILLS = ['phequang', 'toanthuc', 'songhoa', 'hopnhat', 'cuunhat', 'toainhat', 'camlo', 'giaothuc']
# Dấu sao của Gemini theo cỡ tấm: tấm có sao nằm gọn giữa nền trơn để đo độ mờ, và chỗ của nó.
STARS = {
    (1530, 2720): ('gemini/nhatthuc_5', np.s_[1380:1440, 2570:2630]),
    (1752, 2336): ('gemini/nhatthuc_tf', np.s_[1601:1661, 2185:2245]),
}


def rgb(name):
    return np.asarray(Image.open(SRC / f'{name}.png').convert('RGB')).astype(np.float32).copy()


def unstar(c):
    """Trả lại màu gốc dưới dấu sao trắng mờ Gemini in ở góc dưới phải."""
    clean, area = STARS[c.shape[:2]]
    a = np.clip(np.minimum(*np.moveaxis(rgb(clean)[area][..., [0, 2]], 2, 0)) / 255, 0, 1)
    a = np.where(a < 0.02, 0, a)[..., None]
    c[area] = np.clip((c[area] - 255 * a) / (1 - a), 0, 255)
    return c


def key_green(c):
    """Nền xanh thành trong suốt. Mọi màu của La Hầu đều có xanh lá thấp hơn đỏ, nên lượng xanh dư chính là lượng nền lẫn vào."""
    bg = np.median(c[:6].reshape(-1, 3), axis=0)
    amount = lambda v: v[..., 1] - np.maximum(v[..., 0], v[..., 2])
    mix = np.clip((amount(c) / amount(bg) - 0.02) / 0.95, 0, 1)
    alpha = 1 - mix
    out = np.clip((c - mix[..., None] * bg) / np.maximum(alpha, 0.06)[..., None], 0, 255)
    # Ánh lửa mờ hắt ra nền bị tính thành vàng chanh: kéo về cam, càng mờ càng ngả cam vì vàng mờ trên cỏ trông như xanh.
    edge = mix > 0.004
    warm = 0.86 - 0.32 * np.clip((mix - 0.08) / 0.4, 0, 1)
    out[..., 1] = np.where(edge, np.minimum(out[..., 1], out[..., 0] * warm), out[..., 1])
    out[..., 2] = np.where(edge, np.minimum(out[..., 2], out[..., 1]), out[..., 2])
    # Quầng sáng loãng thì bớt đi, chỉ giữ phần sát ngọn lửa: quầng rộng phủ lên cỏ sẽ thành màu ô liu.
    alpha = np.where(edge & (out[..., 0] > 190), alpha * np.clip(alpha * 1.5, 0, 1), alpha)
    return np.dstack([out, np.where(alpha < 0.03, 0, alpha) * 255]).astype(np.uint8)


def key_black(c, floor=9):
    """Nền đen thành trong suốt: độ sáng là độ trong, màu được trả về mức sáng nhất."""
    top = c.max(axis=2)
    alpha = np.clip((top - floor) / (255 - floor), 0, 1)
    return np.dstack([np.clip(c / np.maximum(top, 1)[..., None] * 255, 0, 255), alpha * 255]).astype(np.uint8)


def key_white(c, solid, paper):
    """Nền trắng thành trong suốt. Màu tối hơn trắng quá `solid` mức thì đặc hẳn, mép nhạt thì trả lại màu gốc.

    Chỉ các mảng trắng rộng từ `paper` điểm ảnh mới là nền giấy. Đốm trắng nhỏ nằm trong hình là dung nham nóng trắng: giữ nguyên.
    """
    alpha = np.clip((249 - c.min(axis=2)) / solid, 0, 1)
    lab, _ = label(alpha < 0.5)
    wide = np.bincount(lab.ravel()) >= paper
    wide[0] = False
    edge = Image.fromarray(np.where(wide[lab], 255, 0).astype(np.uint8)).filter(ImageFilter.MaxFilter(25))
    inside = np.asarray(edge) == 0
    out = np.clip((c - 255 * (1 - alpha[..., None])) / np.maximum(alpha, 0.06)[..., None], 0, 255)
    return np.where(inside[..., None], c, out), np.where(inside, 1, alpha)


def figures(n, rows=2):
    """Các dáng của một tấm, mỗi hàng bốn dáng, theo hàng rồi theo cột: (điểm ảnh cắt sát, khung trên tấm gốc)."""
    data = key_green(unstar(rgb(f'gemini/nhatthuc_{n}')))
    lab, k = label(data[..., 3] > 90)
    ys, xs = np.nonzero(lab)
    ids = lab[ys, xs]
    out = []
    for i in np.nonzero(np.bincount(ids, minlength=k + 1) >= 3000)[0]:
        x, y = xs[ids == i], ys[ids == i]
        box = (max(0, int(x.min()) - 5), max(0, int(y.min()) - 5), min(data.shape[1], int(x.max()) + 6), min(data.shape[0], int(y.max()) + 6))
        cut = np.s_[box[1]:box[3], box[0]:box[2]]
        mine = np.asarray(Image.fromarray(((lab[cut] == i) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
        piece = data[cut].copy()
        piece[..., 3] = np.where(mine, piece[..., 3], 0)
        out.append((Image.fromarray(piece, 'RGBA'), box))
    out.sort(key=lambda p: ((p[1][1] + p[1][3]) / 2 // (data.shape[0] / rows), p[1][0]))
    if len(out) != rows * 4:
        raise ValueError(f'nhatthuc_{n}: đếm được {len(out)} hình, cần {rows * 4}')
    return out


def poses(n):
    """Các dáng của một tấm ở cả hai cỡ: tên -> cỡ -> (ảnh, chỗ đứng x, mặt đất y, tâm ngực) tính từ góc ảnh."""
    art, done = figures(n), {}
    for name, (sheet, row, fit, ground, stand, core) in ROWS.items():
        if sheet != n:
            continue
        for i in range(4):
            im, box = art[row * 4 + i]
            gy = ground[i] if isinstance(ground, list) else ground
            sizes = {}
            for size in (BOSS, HERO):
                k = size / BODY * fit
                at = lambda x, y: ((x - box[0]) * k, (y - box[1]) * k)
                sizes[size] = (scaled(im, max(1, round(im.width * k)), max(1, round(im.height * k))), *at(stand[i], gy), at(*core[i]))
            done[f'{name}{i}'] = sizes
    return done


def pack(items, width, gap=2):
    """Xếp các hình vào một tấm theo từng dải, cao trước. Trả về chỗ đặt và chiều cao tấm."""
    spots, x, y, line = {}, 0, 0, 0
    for name, im in sorted(items.items(), key=lambda p: -p[1].height):
        if x + im.width > width:
            x, y, line = 0, y + line + gap, 0
        spots[name] = (x, y)
        x, line = x + im.width + gap, max(line, im.height)
    return spots, y + line


def save(im, path, quality=86, **how):
    path = path if isinstance(path, Path) else OUT / f'{path}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, **({'quality': quality, 'method': 5} | how))
    print(f'{path.stem}: {im.width}×{im.height}, {path.stat().st_size // 1024} KB', flush=True)


def soft(im, reach):
    """Quầng sáng tắt dần trước khi chạm mép ô, để vẽ ra sân không lộ khung vuông."""
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    near = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / reach, 0, 1)
    fade = np.minimum(near(h)[:, None], near(w)[None])
    a[..., 3] *= fade * fade * (3 - 2 * fade)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def trimmed(im):
    """Cắt bỏ phần trong suốt quanh hình, kèm chỗ góc trên trái mới."""
    box = Image.fromarray(np.where(np.asarray(im)[..., 3] > 6, 255, 0).astype(np.uint8)).getbbox()
    return im.crop(box), box[:2]


def boss(all_poses):
    items = {name: sizes[BOSS] for name, sizes in all_poses.items() if name[:-1] not in HERO_ONLY}
    width = 3072
    spots, height = pack({name: p[0] for name, p in items.items()}, width)
    sheet = Image.new('RGBA', (width, height + height % 2))
    frames = {}
    for name, (im, sx, gy, core) in items.items():
        x, y = spots[name]
        sheet.paste(im, (x, y))
        frames[name] = [x, y, im.width, im.height, round(sx, 1), round(gy, 1), round(core[0] - sx, 1), round(gy - core[1], 1)]
    return sheet, frames


def hero(all_poses):
    """Hai lưới bốn cột cùng cỡ ô cho La Hầu của người chơi."""
    return grid({name: [all_poses[f'{row}{i}'][HERO][:3] for row in rows for i in range(4)] for name, rows in SHEETS.items()}, HERO)


def grid(sheets, tall):
    """Xếp các dáng (ảnh, chỗ đứng x, mặt đất y) thành lưới bốn cột, mọi tấm cùng một cỡ ô và một điểm đặt chân."""
    every = [p for items in sheets.values() for p in items]
    ax, ay = int(max(p[1] for p in every)) + 3, int(max(p[2] for p in every)) + 3
    fw = ax + int(max(p[0].width - p[1] for p in every)) + 3
    fh = ay + int(max(p[0].height - p[2] for p in every)) + 3
    fw, fh = fw + fw % 2, fh + fh % 2
    out = {}
    for name, items in sheets.items():
        out[name] = Image.new('RGBA', (fw * 4, fh * -(-len(items) // 4)))
        for i, (im, sx, gy) in enumerate(items):
            out[name].paste(im, (i % 4 * fw + ax - round(sx), i // 4 * fh + ay - round(gy)))
    return out, dict(fw=fw, fh=fh, anchorX=ax, anchorY=ay, refHeight=tall)


def form():
    """Hai lưới bốn cột của dạng Toàn Thực: tf ba hàng, tf_skills bốn hàng."""
    used = {p for row in FORM_ROWS.values() for p in row}
    cut = {}
    for name, (stand, ground) in {**FORM, 'dam': PUNCH}.items():
        k = FORM_TALL / FORM_BODY * (PUNCH_FIT if name == 'dam' else 1)
        for i, (im, box) in enumerate(figures(name, len(ground))):
            if (name, i) in used:
                cut[name, i] = (scaled(im, round(im.width * k), round(im.height * k)), (stand[i] - box[0]) * k, (ground[i // 4] - box[1]) * k)
    return grid({name: [cut[p] for p in row] for name, row in FORM_ROWS.items()}, FORM_TALL)


def fists(w=640, h=360):
    """Nắm đấm lửa bay sang phải: hàng đầu tay vàng, hàng sau tay đen. Ghi chỗ giữa nắm tay theo tỉ lệ ô."""
    data = key_green(unstar(rgb('gemini/nhatthuc_namdam')))
    sheet = Image.new('RGBA', (w * 2, h * 2))
    for i in range(4):
        x, y = i % 2 * 1360, i // 2 * 765
        sheet.paste(scaled(Image.fromarray(data[y:y + 765, x:x + 1360], 'RGBA'), w, h), (i % 2 * w, i // 2 * h))
    save(sheet, 'quyen', 84)
    return {'quyen': dict(fw=w, fh=h, x=0.785, y=0.525)}


def suns(cell=512, half=484):
    """Bốn mặt trời nền đen. Trong đĩa và trên đá thì đặc hẳn, quầng lửa quanh rìa theo độ sáng. Ghi bán kính đĩa theo px của ô."""
    c = unstar_dark(rgb('gemini/nhatthuc_mattroi'))
    out = np.asarray(Image.fromarray(key_black(c), 'RGBA')).astype(np.float32)
    # Mảng đá: tối mà không rực như lửa. Xét trên ảnh đã làm nhoè để tia sáng không bị lốm đốm.
    calm = np.asarray(Image.fromarray(c.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
    top = calm.max(axis=2)
    rock = np.clip((top - 30) / 16, 0, 1) * np.clip((0.8 - (top - calm.min(axis=2)) / np.maximum(top, 1)) / 0.08, 0, 1)
    sheet = Image.new('RGBA', (cell * 2, cell * 2))
    yy, xx = np.mgrid[:half * 2, :half * 2]
    for i, (mx, my, disc) in enumerate(SUNS):
        cut = np.s_[my - half:my + half, mx - half:mx + half]
        full = np.clip((disc - np.hypot(xx - half, yy - half)) / 5, 0, 1) if disc else rock[cut]
        im = out[cut].copy()
        im[..., :3] = im[..., :3] * (1 - full[..., None]) + c[cut] * full[..., None]
        im[..., 3] = np.maximum(im[..., 3], full * 255)
        sheet.paste(scaled(soft(Image.fromarray(im.astype(np.uint8), 'RGBA'), 60), cell, cell), (i % 2 * cell, i // 2 * cell))
    save(sheet, 'nhat', 84)
    return {'nhat': dict(cell=cell, r=round(SUNS[0][2] / (half * 2) * cell, 1))}


def unstar_dark(c):
    """Dấu sao nằm trên nền đen: xoá hẳn."""
    h, w, _ = c.shape
    c[int(h * .915):int(h * .965), int(w * .915):int(w * .965)] = 0
    return c


def fire(k=0.8):
    data = key_black(unstar(rgb('gemini/nhatthuc_vetlua')))
    items, anchors = {}, {}
    for name, (box, spot) in FIRE.items():
        im, (dx, dy) = trimmed(soft(Image.fromarray(data[box[1]:box[3], box[0]:box[2]], 'RGBA'), 34))
        items[name] = scaled(im, round(im.width * k), round(im.height * k))
        anchors[name] = ((spot[0] - box[0] - dx) * k, (spot[1] - box[1] - dy) * k)
    spots, height = pack(items, 1400)
    sheet = Image.new('RGBA', (1400, height + height % 2))
    frames = {}
    for name, im in items.items():
        sheet.paste(im, spots[name])
        frames[name] = [*spots[name], im.width, im.height, *(round(v, 1) for v in anchors[name])]
    save(sheet, 'lua', 80)
    return {'lua': frames}


def blast(cell=400, half=336):
    data = Image.fromarray(key_black(unstar(rgb('gemini/nhatthuc_nono'))), 'RGBA')
    sheet = Image.new('RGBA', (cell * 4, cell * 2))
    for i, (x, y) in enumerate(BLAST):
        # Ô vuông có thể chạm sang hình bên cạnh: chỉ lấy tới giữa hai tâm.
        im = Image.new('RGBA', (half * 2, half * 2))
        box = (max(0, x - half), max(0, y - half), min(data.width, x + half), min(765 * (i // 4 + 1), y + half))
        im.paste(data.crop(box), (box[0] - x + half, box[1] - y + half))
        sheet.paste(scaled(soft(im, 40), cell, cell), (i % 4 * cell, i // 4 * cell))
    save(sheet, 'no', 80)
    return {'no': cell}


def corona(size=768):
    c = unstar_dark(rgb('gemini/nhatthuc_nhathoa'))
    h, w, _ = c.shape
    im = Image.fromarray(key_black(c), 'RGBA')
    save(soft(scaled(im, size, size), 30), 'hoa', 82)
    # Tâm và bán kính đĩa đen: vùng tối liền ở giữa tấm.
    lab, _ = label(c.max(axis=2) < 40)
    ys, xs = np.nonzero(lab == lab[h // 2, w // 2])
    return {'hoa': dict(size=size, x=round((xs.min() + xs.max()) / 2 / w, 4), y=round((ys.min() + ys.max()) / 2 / h, 4), disc=round((xs.max() - xs.min()) / 2 / w, 4))}


def scythe(width=720):
    data = key_green(unstar(rgb('gemini/nhatthuc_luoihai')))
    im, _ = trimmed(Image.fromarray(data, 'RGBA'))
    k = width / im.width
    im = scaled(im, width, round(im.height * k))
    save(im, 'hai')
    # Cán nằm ngang: hàng có hình ở nửa trái tấm.
    rows = np.nonzero((np.asarray(im)[:, :width // 2, 3] > 90).any(axis=1))[0]
    return {'hai': dict(fw=im.width, fh=im.height, shaft=int(rows[0] + rows[-1]) // 2)}


def ground():
    """Hai hình nằm trên đất: vành ấn và mảng đất vỡ. Ghi bán kính vòng ngoài và bán kính mảng đất theo cỡ tấm đã cắt."""
    def disc(name, mid, size, paper, edit):
        out, alpha = edit(*key_white(rgb(f'gemini/nhatthuc_{name}'), 120, paper))
        im = Image.fromarray(np.dstack([out, alpha * 255]).astype(np.uint8), 'RGBA')
        x, y, half = *mid, 976
        return scaled(im.crop((x - half, y - half, x + half, y + half)), size, size)

    def sink(out, alpha):
        # Đá ở rìa mờ dần để mảng đất chìm vào cỏ, khe dung nham thì chạy tới tận mút.
        y, x = np.ogrid[:2048, :2048]
        rim = np.clip((975 - np.hypot(x - 1024, y - 1040)) / 260, 0, 1) ** 0.75
        hot = np.clip((out[..., 0] - out[..., 2] - 70) / 90, 0, 1)
        return out, alpha * np.maximum(rim, hot)

    # Mép nét của vành ấn sẫm dần, để không còn viền sáng của nền giấy.
    save(disc('an', (1024, 1026), 1200, 1500, lambda out, alpha: (out * (0.3 + 0.7 * alpha[..., None]), alpha)), 'an', 76)
    save(disc('datno', (1024, 1040), 900, 20000, sink), 'dat', 80)
    return {'an': dict(size=1200, r=round(672 / 1952 * 1200)), 'dat': dict(size=900, r=round(900 / 1952 * 900))}


def screens():
    """Tranh giao diện: dải cận mặt, chân dung, toàn thân, thẻ chế độ, biểu tượng."""
    face = Image.fromarray(unstar(rgb('gemini/nhatthuc_canmat')).astype(np.uint8))
    save(face.crop((0, 260, 2720, 1180)).resize((1360, 460), Image.LANCZOS), 'canmat', 82)
    save(face.crop((800, 110, 1860, 1170)).resize((508, 508), Image.LANCZOS), ART / 'hero-art/nhatthuc.webp', 90)
    card = Image.fromarray(unstar(rgb('gemini/nhatthuc_the')).astype(np.uint8))
    save(card.resize((960, 540), Image.LANCZOS), ART / 'campaign/mode_hunt.webp', 82)
    for name in ('nhatthuc', 'nhatthuc_toanthuc'):
        full = Image.fromarray(clear_star(rgb(f'full/{name}')).astype(np.uint8))
        save(full.resize((960, 1280), Image.LANCZOS), ART / f'hero-art/full/{name}.webp', 82)
    save(full.crop((477, 321, 1275, 1119)).resize((508, 508), Image.LANCZOS), ART / 'hero-art/nhatthuc-giant.webp', 90)
    for sheet, skills in (('nhatthuc', SKILLS), ('nhatthuc_toanthuc', FORM_SKILLS)):
        icons = Image.open(SRC / f'icons/{sheet}.png').convert('RGB')
        step, trim = icons.width / 3, 7
        for i, skill in enumerate(skills):
            x, y = i % 3 * step, i // 3 * step
            box = [round(v) for v in (x + trim, y + trim, x + step - trim, y + step - trim)]
            icons.crop(box).resize((144, 144), Image.LANCZOS).save(OUT / f'skill_{skill}.webp', quality=90, method=6)
    return {}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with Pool(6) as pool:
        rest = [pool.apply_async(job) for job in (fire, blast, corona, scythe, ground, fists, suns, screens)]
        total = pool.apply_async(form)
        every = {}
        for part in pool.map(poses, range(1, 8)):
            every |= part
        sheet, frames = boss(every)
        grids, cell = hero(every)
        giants, big = total.get()
        grids |= giants
        writes = [pool.apply_async(save, (sheet, 'boss', 78), dict(method=4, alpha_quality=80))]
        writes += [pool.apply_async(save, (im, name, 86), dict(method=4)) for name, im in grids.items()]
        art = {}
        for job in rest:
            art |= job.get()
        for job in writes:
            job.get()
    write_meta({'nhatthuc': cell}, {'nhatthuc': big})
    print('ô', cell, big)
    row = lambda items: ',\n'.join(f'    "{name}": {json.dumps(v)}' for name, v in items)
    lua = art.pop('lua')
    with open(ROOT / 'src/config/nhatthucFrames.json', 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n  "tall": %d,\n  "boss": {\n%s\n  },\n  "lua": {\n%s\n  },\n%s\n}\n' % (
            BOSS, row(frames.items()), row(lua.items()), ',\n'.join(f'  "{name}": {json.dumps(v)}' for name, v in art.items())))


if __name__ == '__main__':
    main()
