"""
Sinh bộ khung hoạt ảnh riêng cho 8 đơn vị quân đoàn (Ngộ Không 0..3, Kael 4..7)
từ ảnh gốc `assets-src/army/0.png .. 7.png` (444×444 RGBA nền trong suốt).

Mỗi nhân vật được xuất thành 1 tấm sprite sheet WebP 28 khung (7 cột × 4 hàng, mỗi ô 160×160 px):
- Khung 0..7   (8 khung):  Đứng chờ (`idle`) — chân ghim chặt mặt đất, thở ngực/đầu, vẫy đuôi/cánh/khăn, nhịp phụ vũ khí.
- Khung 8..15  (8 khung):  Chạy hoặc Bay (`move`) — hai chân bước đối pha (hoặc vỗ cánh 8 nhịp với Hỏa Long), nhún hông.
- Khung 16..27 (12 khung): Hành động riêng từng nhân vật (`action`), đỉnh tác động khớp mốc khung 6 (55% chu kỳ):
    0 Khiên Hầu:     Gồng khiên gỗ trúc & húc đẩy đỡ đòn
    1 Chiến Hầu:     Giương cao gậy tre & bổ mạnh xuống
    2 Đào Hầu:       Tách sạch trái đào bay dính sẵn, vung tay ném đào theo cung (xuất riêng `peach.webp`)
    3 Linh Hầu:      Dâng cao hồ lô ngọc bích & toả linh khí hồi máu
    4 Long Vệ:       Bung cánh rồng, gồng & húc khiên hắc hoả
    5 Long Trảo:     Chồm tới cào song trảo tốc độ cao
    6 Hỏa Long:      Tách lửa miệng khi nghỉ, vươn cổ hít hơi & phun lửa diện rộng (xuất riêng `fire.webp`)
    7 Long Pháp Sư:  Nâng huyết tinh thể lơ lửng & phóng ấn chú làm yếu

Chạy: python tools/extract_army.py
"""
from __future__ import annotations

import json
import math
import os
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets-src", "army")
OUT_DIR = os.path.join(ROOT, "public", "assets", "army")
META_PATH = os.path.join(ROOT, "src", "config", "armyFrames.json")
PREVIEW_DIR = os.environ.get("ARMY_PREVIEW")

CELL_W = 184
CELL_H = 168
ANCHOR_X_CELL = 76
COLS = 7
ROWS = 4
IDLE_N = 8
MOVE_N = 8
ACTION_N = 12
TOTAL_N = IDLE_N + MOVE_N + ACTION_N  # 28

NAMES = [
    "Khiên Hầu",
    "Chiến Hầu",
    "Đào Hầu",
    "Linh Hầu",
    "Long Vệ",
    "Long Trảo",
    "Hỏa Long",
    "Long Pháp Sư",
]


def load_rgba(path: str) -> np.ndarray:
    arr = np.array(Image.open(path).convert("RGBA"), dtype=np.float32)
    # Đệm 56px trong suốt bên phải để khi khiên/gậy/trảo lao mạnh ra trước không chạm biên 444px gốc
    return np.pad(arr, ((0, 0), (0, 56), (0, 0)), mode="constant", constant_values=0.0)


def smooth_weight(mask: np.ndarray, blur: float = 10.0) -> np.ndarray:
    im = Image.fromarray((np.clip(mask, 0.0, 1.0) * 255.0).astype(np.uint8), "L")
    im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.array(im, dtype=np.float32) / 255.0


def largest_component(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    best_id = 0
    best_cnt = 0
    cid = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]:
            continue
        cid += 1
        lab[y0, x0] = cid
        q = deque([(y0, x0)])
        cnt = 0
        while q:
            y, x = q.popleft()
            cnt += 1
            for dy in (-1, 0, 1):
                yy = y + dy
                if 0 <= yy < h:
                    for dx in (-1, 0, 1):
                        xx = x + dx
                        if 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = cid
                            q.append((yy, xx))
        if cnt > best_cnt:
            best_cnt = cnt
            best_id = cid
    return lab == best_id


def remap_premul(premul: np.ndarray, src_x: np.ndarray, src_y: np.ndarray) -> np.ndarray:
    """Lấy mẫu song tuyến tính trên ảnh premultiplied RGBA để viền trong suốt sắc nét, không đen viền."""
    H, W = premul.shape[:2]
    valid = (src_x >= 0) & (src_x <= W - 1) & (src_y >= 0) & (src_y <= H - 1)
    x = np.clip(src_x, 0.0, W - 1.001)
    y = np.clip(src_y, 0.0, H - 1.001)
    x0 = x.astype(np.int32)
    y0 = y.astype(np.int32)
    x1 = np.minimum(x0 + 1, W - 1)
    y1 = np.minimum(y0 + 1, H - 1)
    fx = (x - x0)[..., None]
    fy = (y - y0)[..., None]

    p00 = premul[y0, x0]
    p10 = premul[y0, x1]
    p01 = premul[y1, x0]
    p11 = premul[y1, x1]
    top = p00 * (1.0 - fx) + p10 * fx
    bot = p01 * (1.0 - fx) + p11 * fx
    out = top * (1.0 - fy) + bot * fy
    out[~valid] = 0.0
    a = out[..., 3:4]
    rgb = np.where(a > 1.0, out[..., :3] * 255.0 / np.maximum(a, 1.0), 0.0)
    res = np.concatenate([np.clip(rgb, 0.0, 255.0), np.clip(a, 0.0, 255.0)], axis=-1)
    res[..., 3][res[..., 3] < 8.0] = 0.0
    return res


def scale_to_cell(rgba: np.ndarray, scale: float, anchor_x: float, anchor_y: float, ground_row: int) -> np.ndarray:
    """Đưa ảnh 444×444 về ô CELL_W×CELL_H sao cho (anchor_x, anchor_y) nằm đúng tại (ANCHOR_X_CELL, ground_row)."""
    pre = rgba.copy()
    pre[..., :3] *= pre[..., 3:4] / 255.0
    H, W = rgba.shape[:2]
    sw, sh = max(1, round(W * scale)), max(1, round(H * scale))
    im_s = Image.fromarray(np.clip(pre, 0, 255).astype(np.uint8), "RGBA").resize((sw, sh), Image.LANCZOS)
    arr_s = np.array(im_s, dtype=np.float32)
    a = arr_s[..., 3:4]
    arr_s[..., :3] = np.where(a > 1.0, arr_s[..., :3] * 255.0 / np.maximum(a, 1.0), 0.0)

    canvas = np.zeros((CELL_H, CELL_W, 4), dtype=np.uint8)
    ox = round(ANCHOR_X_CELL - anchor_x * scale)
    oy = round(ground_row - anchor_y * scale)
    x0, y0 = max(0, ox), max(0, oy)
    x1, y1 = min(CELL_W, ox + sw), min(CELL_H, oy + sh)
    if x0 < x1 and y0 < y1:
        canvas[y0:y1, x0:x1] = np.clip(arr_s[y0 - oy : y1 - oy, x0 - ox : x1 - ox], 0, 255).astype(np.uint8)
    return canvas


def extract_special_props() -> tuple[np.ndarray, np.ndarray]:
    """Tách trái đào bay từ 2.png và tia lửa từ 6.png thành sprite đạo cụ riêng."""
    a2 = load_rgba(os.path.join(SRC_DIR, "2.png"))
    # Trái đào bay nằm ở góc phải trên x=352..438, y=35..115 (bỏ 2 vệt gió nâu nhạt x=293..352)
    peach = a2[34:116, 352:438].copy()
    peach_im = Image.fromarray(peach.astype(np.uint8), "RGBA").resize((44, 42), Image.LANCZOS)
    peach_im.save(os.path.join(OUT_DIR, "peach.webp"), "WEBP", quality=92)

    a6 = load_rgba(os.path.join(SRC_DIR, "6.png"))
    fire = a6[130:206, 308:436].copy()
    r, g, b, al = fire[..., 0], fire[..., 1], fire[..., 2], fire[..., 3]
    is_flame = (al > 20) & (r > 165) & (r > b * 1.38) & ((r - b) > 55)
    w_flame = smooth_weight(is_flame.astype(np.float32), 2.0)
    fire[..., 3] *= w_flame
    fire_im = Image.fromarray(np.clip(fire, 0, 255).astype(np.uint8), "RGBA").resize((76, 46), Image.LANCZOS)
    fire_im.save(os.path.join(OUT_DIR, "fire.webp"), "WEBP", quality=92)
    return a2, a6


def clean_base_sprite(kind: int, raw: np.ndarray) -> tuple[np.ndarray, np.ndarray | None]:
    """Làm sạch đạo cụ bay dính sẵn khỏi thân gốc (trái đào bay của Đào Hầu, ngọn lửa rời của Hỏa Long)."""
    img = raw.copy()
    extra_flame = None
    H, W = img.shape[:2]
    yy, xx = np.ogrid[:H, :W]
    if kind == 2:
        # Xoá dứt điểm trái đào bay + hai vệt gió ở góc phải trên (x >= 290, y <= 114, nằm trên bàn tay y >= 116)
        floating_peach = (xx >= 290) & (yy <= 114)
        img[..., 3] *= 1.0 - smooth_weight(floating_peach.astype(np.float32), 1.5)
        img[..., 3][img[..., 3] < 12] = 0.0
    elif kind == 6:
        # Tách phần ngọn lửa phun ra ngoài miệng (x >= 324) để khi đứng/bay không bị dính lửa cứng
        r, g, b, al = img[..., 0], img[..., 1], img[..., 2], img[..., 3]
        outer_flame = (xx >= 324) & (yy >= 132) & (yy <= 206) & (al > 15) & (r > 175) & ((r - b) > 65)
        extra_flame = img.copy()
        fade = 1.0 - smooth_weight(outer_flame.astype(np.float32), 2.2)
        img[..., 3] *= fade
    return img, extra_flame


def build_part_weights(kind: int, img: np.ndarray, ax: float, ay: float) -> dict[str, np.ndarray]:
    """Tạo bản đồ trọng số mềm cho từng bộ phận (chân trái, chân phải, thân/đầu, đuôi/khăn, cánh, vũ khí/tay trước)."""
    H, W = img.shape[:2]
    yy, xx = np.meshgrid(np.arange(H, dtype=np.float32), np.arange(W, dtype=np.float32), indexing="ij")
    ys, xs = np.nonzero(img[..., 3] > 30)
    y_top, y_bot = float(ys.min()), float(ys.max())
    h_char = max(1.0, y_bot - y_top)
    yn = np.clip((yy - y_top) / h_char, 0.0, 1.0)  # 0 ở đỉnh đầu, 1 ở đáy chân

    # Trọng số chân sau (trái ảnh) và chân trước (phải ảnh) cho nhân vật đi bộ
    if kind == 6:
        leg_l = np.zeros((H, W), np.float32)
        leg_r = np.zeros((H, W), np.float32)
        foot_pin = np.zeros((H, W), np.float32)
    else:
        leg_band = np.clip((yn - 0.66) / 0.18, 0.0, 1.0)
        # Đào Hầu (kind=2) đang co chân phải lên cao (yn ~ 0.55..0.85)
        if kind == 2:
            leg_l = smooth_weight(((yn > 0.68) & (xx < ax + 18)).astype(np.float32), 9.0)
            leg_r = smooth_weight(((yn > 0.52) & (yn < 0.88) & (xx >= ax + 12)).astype(np.float32), 9.0)
        else:
            leg_l = smooth_weight((leg_band * (xx < ax - 4)).astype(np.float32), 10.0)
            leg_r = smooth_weight((leg_band * (xx >= ax + 4)).astype(np.float32), 10.0)
        foot_pin = np.clip((yn - 0.82) / 0.16, 0.0, 1.0)

    upper = np.clip((0.76 - yn) / 0.24, 0.0, 1.0)
    head = smooth_weight(((yn < 0.48) & (xx > ax - 95) & (xx < ax + 105)).astype(np.float32), 12.0)

    # Đuôi / khăn bay phía sau lưng (bên trái ảnh)
    tail = smooth_weight(((xx < ax - 55) & (yn > 0.18) & (yn < 0.84)).astype(np.float32), 12.0)

    # Cánh rồng (cho quân đoàn Kael 4..7)
    if kind == 4:
        wing = smooth_weight(((xx < 155) & (yy < 255)).astype(np.float32), 11.0)
    elif kind == 5:
        wing = smooth_weight(((xx < 215) & (yy < 225)).astype(np.float32), 12.0)
    elif kind == 6:
        wing = smooth_weight((((xx < 225) & (yy < 225)) | ((xx > 325) & (yy < 150))).astype(np.float32), 11.0)
    elif kind == 7:
        wing = smooth_weight(((xx < 165) & (yy > 95) & (yy < 285)).astype(np.float32), 11.0)
    else:
        wing = np.zeros((H, W), np.float32)

    # Vũ khí / khiên / cánh tay hành động phía trước
    if kind == 0:  # Khiên gỗ trúc bên phải
        prop = smooth_weight(((xx > 258) & (yy > 140) & (yy < 378)).astype(np.float32), 9.0)
    elif kind == 1:  # Gậy tre chéo + hai tay cầm gậy
        staff_line = np.abs((yy - 255) - (-0.43 * (xx - 165))) < 38
        prop = smooth_weight((staff_line | ((xx > 265) & (yy < 245))).astype(np.float32), 10.0)
    elif kind == 2:  # Cánh tay phải vung ném đào
        prop = smooth_weight(((xx > 225) & (yy < 205)).astype(np.float32), 10.0)
    elif kind == 3:  # Hồ lô ngọc + làn khói xanh
        prop = smooth_weight(((xx > 255) & (yy > 105) & (yy < 315)).astype(np.float32), 10.0)
    elif kind == 4:  # Khiên hắc hoả bên phải
        prop = smooth_weight(((xx > 286) & (yy > 125) & (yy < 398)).astype(np.float32), 9.0)
    elif kind == 5:  # Song trảo phía trước & trên
        prop = smooth_weight((((xx > 285) & (yy > 205) & (yy < 345)) | ((xx > 135) & (xx < 235) & (yy > 180) & (yy < 290))).astype(np.float32), 10.0)
    elif kind == 6:  # Đầu & cổ rồng phun lửa
        prop = smooth_weight(((xx > 225) & (yy < 215)).astype(np.float32), 11.0)
    else:  # 7: Bàn tay phép + huyết tinh thể lơ lửng
        prop = smooth_weight(((xx > 295) & (yy > 65) & (yy < 265)).astype(np.float32), 10.0)

    ruby = smooth_weight(((xx > 318) & (yy > 65) & (yy < 172)).astype(np.float32), 7.0) if kind == 7 else np.zeros((H, W), np.float32)

    return {
        "xx": xx,
        "yy": yy,
        "yn": yn,
        "upper": upper,
        "head": head,
        "leg_l": leg_l,
        "leg_r": leg_r,
        "foot_pin": foot_pin,
        "tail": tail,
        "wing": wing,
        "prop": prop,
        "ruby": ruby,
    }


def rot_field(xx: np.ndarray, yy: np.ndarray, cx: float, cy: float, deg: float) -> tuple[np.ndarray, np.ndarray]:
    """Trường dịch chuyển thuận (dx, dy) khi xoay quanh tâm (cx, cy) một góc `deg` độ."""
    rad = math.radians(deg)
    c, s = math.cos(rad), math.sin(rad)
    rx = xx - cx
    ry = yy - cy
    return (rx * c - ry * s - rx), (rx * s + ry * c - ry)


def render_frame(
    kind: int,
    premul_clean: np.ndarray,
    premul_fire: np.ndarray | None,
    w: dict[str, np.ndarray],
    ax: float,
    ay: float,
    mode: str,
    idx: int,
) -> np.ndarray:
    """Tính trường biến dạng khớp mềm (dx, dy) của khung rồi lấy mẫu ngược `src = dst - disp`."""
    xx, yy, yn = w["xx"], w["yy"], w["yn"]
    upper, leg_l, leg_r, foot_pin = w["upper"], w["leg_l"], w["leg_r"], w["foot_pin"]
    tail, wing, prop, ruby = w["tail"], w["wing"], w["prop"], w["ruby"]

    dx = np.zeros_like(xx)
    dy = np.zeros_like(yy)
    use_fire = 0.0

    if mode == "idle":
        th = 2.0 * math.pi * idx / IDLE_N
        s1 = math.sin(th)
        c1 = math.cos(th)
        s_lag = math.sin(th - 0.75)

        if kind == 6:
            # Hỏa Long bay tại chỗ: vỗ cánh 8 nhịp + thân nhấp nhô đối pha
            dy += -c1 * 7.5
            dx += s1 * 2.0
            w_rx, w_ry = rot_field(xx, yy, 225.0, 175.0, s1 * 12.0)
            dx += wing * w_rx
            dy += wing * (w_ry - s1 * 18.0)
            dy += tail * math.sin(th - 1.1) * 9.0
        else:
            # Thân trên thở tự nhiên, hai bàn chân ghim chặt mặt đất (1 - foot_pin)
            free = 1.0 - foot_pin
            dy += upper * (-s1 * 4.2) * free
            dx += upper * (c1 * 1.6) * free
            # Đuôi / khăn / áo choàng đung đưa lệch pha
            dx += tail * s_lag * 5.5 * free
            dy += tail * math.cos(th - 0.75) * 4.5 * free
            # Cánh rồng khẽ nhịp thở
            dy += wing * (-s_lag * 8.0)
            dx += wing * (c1 * 3.0)
            # Nhịp phụ của khiên / gậy / hồ lô / huyết tinh thể
            if kind in (0, 4):
                dy += prop * (-s_lag * 3.5) * free
                dx += prop * (s1 * 2.2) * free
            elif kind == 1:
                rx, ry = rot_field(xx, yy, 185.0, 235.0, s_lag * 3.2)
                dx += prop * rx * free
                dy += prop * ry * free
            elif kind == 3:
                dy += prop * (-s_lag * 5.0) * free
            elif kind == 7:
                dy += ruby * (-math.sin(th * 1.0 - 0.4) * 9.0)
                dx += ruby * (c1 * 3.0)

    elif mode == "move":
        th = 2.0 * math.pi * idx / MOVE_N
        s1 = math.sin(th)
        c1 = math.cos(th)
        bounce = -abs(s1) * 8.5  # nhịp nhún 2 bước / chu kỳ

        if kind == 6:
            # Hỏa Long bay lướt tới: nghiêng người nhẹ + vỗ cánh biên độ lớn 8 khung
            rx, ry = rot_field(xx, yy, ax, 210.0, 6.5 + s1 * 3.0)
            dx += rx + c1 * 3.5
            dy += ry - c1 * 9.0
            dy += wing * (-s1 * 26.0)
            dx += wing * (-c1 * 6.0)
            dy += tail * math.sin(th - 1.2) * 12.0
        else:
            # Hai chân bước đối pha rõ rệt
            stride = 16.0
            lift = 15.0
            l_dx = c1 * stride
            l_dy = -max(0.0, s1) * lift
            r_dx = -c1 * stride
            r_dy = -max(0.0, -s1) * lift

            dx += leg_l * l_dx + leg_r * r_dx
            dy += leg_l * l_dy + leg_r * r_dy

            # Thân trên ngả nhẹ về trước + nhún theo bước chạy
            rx, ry = rot_field(xx, yy, ax, ay - 75.0, 5.5 + math.sin(th * 2.0) * 1.8)
            body_w = np.clip(1.0 - 0.75 * (leg_l + leg_r), 0.0, 1.0)
            dx += body_w * rx
            dy += body_w * (ry + bounce)

            # Khăn / đuôi / cánh bay ngược ra sau theo nhịp chạy
            dx += tail * (-4.0 + math.sin(th * 2.0 - 0.8) * 6.0)
            dy += tail * math.cos(th * 2.0 - 0.8) * 6.0
            dy += wing * (-math.sin(th - 0.5) * 12.0)
            if kind == 7:
                dy += ruby * (-math.sin(th - 0.6) * 8.0)

    else:
        # 12 khung hành động (idx = 0..11), đỉnh tác động tại idx = 6
        u = idx / (ACTION_N - 1)  # 0..1
        # Đường cong lấy đà (âm ở 0..0.32) -> bung lực cực đại ở idx=6 (u=0.545) -> thu về mượt tới idx=11
        if idx <= 3:
            coil = math.sin((idx / 3.0) * (math.pi / 2.0))  # 0 -> 1 lấy đà
            strike = 0.0
        elif idx <= 6:
            t_s = (idx - 3) / 3.0  # 0 -> 1 lao ra nhanh
            coil = 1.0 - t_s
            strike = 1.0 - (1.0 - t_s) ** 2
        else:
            t_r = (idx - 6) / 5.0  # 0 -> 1 thu thế
            coil = 0.0
            strike = math.cos(t_r * (math.pi / 2.0)) ** 1.4

        free = 1.0 - foot_pin * 0.88

        if kind in (0, 4):
            # Khiên Hầu & Long Vệ: thu khiên gồng thủ -> lao người húc mạnh khiên ra trước!
            body_shift = (-10.0 * coil + 24.0 * strike) * free
            rx, ry = rot_field(xx, yy, ax, ay, -5.0 * coil + 10.0 * strike)
            dx += rx * free + body_shift
            dy += ry * free + (4.0 * coil - 4.0 * strike) * upper
            dx += prop * (-8.0 * coil + 20.0 * strike)
            dy += prop * (3.0 * coil - 8.0 * strike)
            dy += wing * (-14.0 * strike + 6.0 * coil)

        elif kind == 1:
            # Chiến Hầu: xoay người giương cao gậy tre qua đầu (-26 độ) -> bổ mạnh xuống (+24 độ)!
            ang = -26.0 * coil + 24.0 * strike
            rx_b, ry_b = rot_field(xx, yy, ax, ay, -7.0 * coil + 12.0 * strike)
            rx_s, ry_s = rot_field(xx, yy, 175.0, 235.0, ang)
            dx += rx_b * free + (-9.0 * coil + 22.0 * strike) * free + prop * rx_s
            dy += ry_b * free + (-5.0 * strike + 3.0 * coil) * upper + prop * ry_s
            dx += tail * (-8.0 * strike + 6.0 * coil)

        elif kind == 2:
            # Đào Hầu: ngả người ra sau lấy đà -> bật nhảy vung tay ném trái đào theo cung!
            rx, ry = rot_field(xx, yy, ax, ay, -10.0 * coil + 13.0 * strike)
            hop = -12.0 * strike + 4.0 * coil
            rx_a, ry_a = rot_field(xx, yy, 235.0, 185.0, -24.0 * coil + 20.0 * strike)
            dx += rx * free + (-10.0 * coil + 18.0 * strike) * free + prop * rx_a
            dy += ry * free + hop * (1.0 - foot_pin * 0.5) + prop * (ry_a - 10.0 * strike)

        elif kind == 3:
            # Linh Hầu: cúi nhẹ tụ khí -> dâng cao hồ lô ngọc bích nghiêng rót linh khí hồi máu!
            lift_gourd = 5.0 * coil - 22.0 * strike
            rx_g, ry_g = rot_field(xx, yy, 270.0, 240.0, 6.0 * coil - 14.0 * strike)
            dx += upper * (-4.0 * coil + 8.0 * strike) * free + prop * (rx_g + 10.0 * strike)
            dy += upper * (4.0 * coil - 7.0 * strike) * free + prop * (ry_g + lift_gourd)

        elif kind == 5:
            # Long Trảo: co mình rồi chồm tới cào song trảo liên hoàn 2 nhịp sắc bén!
            slash1 = math.exp(-((idx - 4.2) / 1.5) ** 2)
            slash2 = math.exp(-((idx - 6.8) / 1.6) ** 2)
            combo_s = max(slash1, slash2)
            rx, ry = rot_field(xx, yy, ax, ay, -8.0 * coil + 14.0 * combo_s)
            dx += rx * free + (-11.0 * coil + 26.0 * combo_s) * free
            dy += ry * free + (5.0 * coil - 8.0 * combo_s) * upper
            dx += prop * (20.0 * slash1 + 24.0 * slash2 - 10.0 * coil)
            dy += prop * (-12.0 * slash1 + 14.0 * slash2)
            dy += wing * (-18.0 * combo_s + 8.0 * coil)

        elif kind == 6:
            # Hỏa Long: vỗ cánh vươn cao cổ hít hơi (0..3) -> gập cánh phóng đầu phun lửa dữ dội (4..9)!
            rx, ry = rot_field(xx, yy, ax, 210.0, -11.0 * coil + 14.0 * strike)
            dx += rx + (-12.0 * coil + 20.0 * strike)
            dy += ry + (-14.0 * coil + 6.0 * strike)
            dy += wing * (-26.0 * coil + 18.0 * strike)
            dx += prop * (-8.0 * coil + 14.0 * strike)
            dy += prop * (-8.0 * coil + 8.0 * strike)
            if 4 <= idx <= 9:
                use_fire = 1.0 if 5 <= idx <= 7 else 0.6

        elif kind == 7:
            # Long Pháp Sư: nâng bổng huyết tinh thể lên cao tụ chú -> đẩy tay phóng ấn chú làm yếu!
            rx, ry = rot_field(xx, yy, ax, ay, -5.0 * coil + 8.0 * strike)
            dx += rx * free + (-6.0 * coil + 12.0 * strike) * free
            dy += ry * free
            dx += prop * (-6.0 * coil + 18.0 * strike)
            dy += prop * (-10.0 * coil - 8.0 * strike)
            dy += ruby * (-22.0 * coil - 14.0 * strike)
            dx += ruby * (22.0 * strike)
            dy += wing * (-14.0 * (coil * 0.6 + strike))

    src_x = xx - dx
    src_y = yy - dy
    out = remap_premul(premul_clean, src_x, src_y)
    if use_fire > 0.0 and premul_fire is not None:
        out_f = remap_premul(premul_fire, src_x, src_y)
        out = out * (1.0 - use_fire) + out_f * use_fire
    return out


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    extract_special_props()

    meta: dict = {
        "cellW": CELL_W,
        "cellH": CELL_H,
        "cols": COLS,
        "rows": ROWS,
        "anims": {
            "idle": {"from": 0, "count": IDLE_N, "fps": 9},
            "move": {"from": IDLE_N, "count": MOVE_N, "fps": 12},
            "action": {"from": IDLE_N + MOVE_N, "count": ACTION_N, "impactFrame": 6},
        },
        "troops": {},
    }
    # Lính đã vẽ lại theo tấm 12 tư thế (tools/cut_sheets.py troops) và lính của các gói sau: giữ nguyên thông số đang có.
    if os.path.exists(META_PATH):
        with open(META_PATH, encoding="utf-8") as fp:
            meta["troops"] = json.load(fp)["troops"]

    muzzles_src = {
        0: (365, 255),
        1: (410, 145),
        2: (335, 130),
        3: (345, 195),
        4: (385, 255),
        5: (395, 270),
        6: (335, 162),
        7: (375, 125),
    }

    for kind in range(8):
        if kind and os.path.exists(os.path.join(ROOT, "assets-src", "army", "sheets", f"army_{kind}_sheet.png")):
            continue
        raw = load_rgba(os.path.join(SRC_DIR, f"{kind}.png"))
        clean, fire_full = clean_base_sprite(kind, raw)
        ys, xs = np.nonzero(clean[..., 3] > 30)
        y_top, y_bot = float(ys.min()), float(ys.max())
        x_left, x_right = float(xs.min()), float(xs.max())
        h_char = y_bot - y_top

        if kind == 6:
            ax = float((x_left + x_right) * 0.5)
            ay = float(y_bot)
            ground_row = CELL_H - 18
            scale = (CELL_H * 0.65) / max(h_char, x_right - x_left)
        else:
            band = clean[int(y_bot - h_char * 0.18) : int(y_bot) + 1, :, 3] > 40
            bxs = np.nonzero(band.any(axis=0))[0]
            ax = float((bxs.min() + bxs.max()) * 0.5) if len(bxs) else float((x_left + x_right) * 0.5)
            ay = float(y_bot)
            ground_row = CELL_H - 12
            scale = (CELL_H * 0.68) / max(h_char, (x_right - x_left) * 0.94)

        weights = build_part_weights(kind, clean, ax, ay)
        pre_clean = clean.copy()
        pre_clean[..., :3] *= pre_clean[..., 3:4] / 255.0
        pre_fire = None
        if fire_full is not None:
            pre_fire = fire_full.copy()
            pre_fire[..., :3] *= pre_fire[..., 3:4] / 255.0

        sheet = Image.new("RGBA", (COLS * CELL_W, ROWS * CELL_H), (0, 0, 0, 0))
        seq = [("idle", i) for i in range(IDLE_N)] + [("move", i) for i in range(MOVE_N)] + [("action", i) for i in range(ACTION_N)]
        for f_idx, (mode, sub_i) in enumerate(seq):
            warped = render_frame(kind, pre_clean, pre_fire, weights, ax, ay, mode, sub_i)
            cell_im = Image.fromarray(scale_to_cell(warped, scale, ax, ay, ground_row), "RGBA")
            r, c = divmod(f_idx, COLS)
            sheet.paste(cell_im, (c * CELL_W, r * CELL_H))

        out_file = os.path.join(OUT_DIR, f"troop_{kind}.webp")
        sheet.save(out_file, "WEBP", quality=90, method=6)

        mx_s, my_s = muzzles_src[kind]
        mx = round(ANCHOR_X_CELL + (mx_s - ax) * scale, 1)
        my = round(ground_row + (my_s - ay) * scale, 1)
        meta["troops"][str(kind)] = {
            "name": NAMES[kind],
            "anchorX": ANCHOR_X_CELL,
            "anchorY": ground_row,
            "muzzleX": mx,
            "muzzleY": my,
            "flying": kind == 6,
        }
        print(f"troop_{kind}.webp ({NAMES[kind]}): {os.path.getsize(out_file) // 1024} KB", flush=True)

    with open(META_PATH, "w", encoding="utf-8") as fp:
        json.dump(meta, fp, indent=2, ensure_ascii=False)
    print(f"Wrote {META_PATH}", flush=True)

    if PREVIEW_DIR:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        picks = [0, 2, 8, 12, 18, 22]
        for bg_name, bg in [("dark", (22, 30, 54, 255)), ("light", (236, 239, 228, 255))]:
            pv = Image.new("RGBA", (len(picks) * CELL_W, 8 * CELL_H), bg)
            for kind in range(8):
                sh = Image.open(os.path.join(OUT_DIR, f"troop_{kind}.webp")).convert("RGBA")
                for pi, f_idx in enumerate(picks):
                    r, c = divmod(f_idx, COLS)
                    crop = sh.crop((c * CELL_W, r * CELL_H, (c + 1) * CELL_W, (r + 1) * CELL_H))
                    pv.alpha_composite(crop, (pi * CELL_W, kind * CELL_H))
            pv.convert("RGB").save(os.path.join(PREVIEW_DIR, f"army_preview_{bg_name}.jpg"), quality=88)


if __name__ == "__main__":
    main()
