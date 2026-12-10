"""
Cắt và tối ưu bộ tài nguyên đồ hoạ của hai nền văn minh Tam Quốc & Nguyệt Tộc:
- Nhà chính 5 bậc (3×2 nền đen): tamquoc_townhall_t1..5.webp, nguyettoc_townhall_t1..5.webp + cập nhật spriteMeta.json
- Tướng 5 bậc + kỹ năng (4×3 nền đen -> 1200×900 WebP tách nền sạch cả lỗ trong hào quang, khử đen viền quầng sáng):
  - public/assets/heroes/lubu/t1..5.webp, skills.webp, portrait_t1..5.webp, skill_*.webp
  - public/assets/heroes/chucuoi/t1..5.webp, skills.webp, portrait_t1..5.webp, skill_*.webp
  - ghi thông số khung & điểm neo chân đồng nhất vào src/config/sheetHeroes.json
- Hiệu ứng VFX (4×4 nền đen, xoá dấu sao ở ô cuối):
  - public/assets/heroes/lubu/vfx_crescent.webp, vfx_ultimate.webp
  - public/assets/heroes/chucuoi/vfx_crescent.webp, vfx_ascension.webp, vfx_pillar.webp
- Nền Lãnh Địa Mặt Trăng (16:9, xoá dấu sao góc phải dưới):
  - public/assets/backgrounds/bg_moon_domain.webp
- Quân đoàn Nguyệt Tộc (12..15, từ 4 sheet 4×3 vẽ tay) & làm sạch Quân đoàn Tam Quốc (8..11):
  - public/assets/army/troop_8..15.webp, icon_8..15.webp + cập nhật src/config/armyFrames.json

Chạy: python tools/extract_civ_packs.py
"""
from __future__ import annotations

import json
import os
import subprocess
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
PUB = ROOT / "public" / "assets"
SPRITE_META_PATH = ROOT / "src" / "config" / "spriteMeta.json"
HERO_META_PATH = ROOT / "src" / "config" / "sheetHeroes.json"
ARMY_META_PATH = ROOT / "src" / "config" / "armyFrames.json"
PREVIEW_DIR = os.environ.get("CIV_PREVIEW")

CELL_W_ARMY = 184
CELL_H_ARMY = 168
ANCHOR_X_ARMY = 76


def dilate(mask: np.ndarray, iterations: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iterations):
        p = np.pad(m, 1)
        m = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return m


def erode4(mask: np.ndarray, iterations: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iterations):
        e = m.copy()
        e[1:] &= m[:-1]
        e[:-1] &= m[1:]
        e[:, 1:] &= m[:, :-1]
        e[:, :-1] &= m[:, 1:]
        m = e
    return m


def label_cc(mask: np.ndarray) -> tuple[np.ndarray, int]:
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    n = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
    return lab, n


def cells_grid(w: int, h: int, cols: int, rows: int) -> list[tuple[int, int, int, int]]:
    xs = [round(c * w / cols) for c in range(cols + 1)]
    ys = [round(r * h / rows) for r in range(rows + 1)]
    return [(xs[c], ys[r], xs[c + 1], ys[r + 1]) for r in range(rows) for c in range(cols)]


def regrid_sheet(img: np.ndarray, cols: int, rows: int) -> np.ndarray:
    h, w = img.shape[:2]
    cw = -(-w // cols)
    ch = -(-h // rows)
    if cols == 4 and rows == 3 and cw == 300 and ch == 299:
        ch = 300
    out = np.zeros((ch * rows, cw * cols, img.shape[2]), dtype=img.dtype)
    for i, (x0, y0, x1, y1) in enumerate(cells_grid(w, h, cols, rows)):
        r, c = divmod(i, cols)
        oy = r * ch + (ch - (y1 - y0))
        out[oy : oy + (y1 - y0), c * cw : c * cw + (x1 - x0)] = img[y0:y1, x0:x1]
    return out


def unpremul_matte(rgb: np.ndarray, bg: np.ndarray, hard: int = 8, soft_edge: int = 56) -> np.ndarray:
    """
    Từ mặt nạ nền đen `bg`, làm mượt dải biên 2px sát nền và khử premultiply đen,
    giữ nguyên 100% độ đặc của tóc đen, giáp tối và đường viền nét vẽ bên trong nhân vật.
    """
    m = rgb.max(axis=2).astype(np.float32)
    tight_edge = dilate(bg, 2) & (~bg) & (m < float(soft_edge))

    alpha = np.ones(rgb.shape[:2], dtype=np.float32)
    alpha[bg] = np.clip((m[bg] - hard) / float(max(1, 44 - hard)), 0.0, 1.0)
    alpha[tight_edge] = np.minimum(alpha[tight_edge], np.clip((m[tight_edge] - hard) / float(max(1, soft_edge - hard)), 0.0, 1.0))

    unpremul_zone = bg | tight_edge
    safe_a = np.maximum(alpha, 1e-3)[..., None]
    rgb_f = rgb.astype(np.float32)
    col = np.where(unpremul_zone[..., None], np.clip(rgb_f / safe_a, 0.0, 255.0), rgb_f)

    out = np.zeros((*rgb.shape[:2], 4), dtype=np.uint8)
    out[..., :3] = np.round(col).astype(np.uint8)
    out[..., 3] = np.round(alpha * 255.0).astype(np.uint8)
    out[out[..., 3] < 6] = 0
    return out


def flood4(seed: np.ndarray, allowed: np.ndarray) -> np.ndarray:
    """Loang 4 hướng chính xác từng pixel từ `seed` qua `allowed` (1 lượt BFS tuyến tính, không bao giờ nhảy qua viền nhân vật)."""
    h, w = allowed.shape
    vis = seed & allowed
    ys, xs = np.nonzero(vis)
    q = deque(zip(ys.tolist(), xs.tolist()))
    while q:
        y, x = q.popleft()
        if y > 0 and allowed[y - 1, x] and not vis[y - 1, x]:
            vis[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and allowed[y + 1, x] and not vis[y + 1, x]:
            vis[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and allowed[y, x - 1] and not vis[y, x - 1]:
            vis[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and allowed[y, x + 1] and not vis[y, x + 1]:
            vis[y, x + 1] = True
            q.append((y, x + 1))
    return vis


def key_black_sheet(rgb: np.ndarray, cols: int, rows: int, hard: int = 8, soft: int = 42, pit_r: int = 4, edge_fade: int = 7) -> np.ndarray:
    h, w = rgb.shape[:2]
    m = rgb.max(axis=2).astype(np.int32)
    dark = m <= soft
    seed = np.zeros((h, w), dtype=bool)
    boxes = cells_grid(w, h, cols, rows)
    for x0, y0, x1, y1 in boxes:
        seed[y0, x0:x1] = True
        seed[y1 - 1, x0:x1] = True
        seed[y0:y1, x0] = True
        seed[y0:y1, x1 - 1] = True
    seed |= erode4(m <= hard, pit_r)

    bg = flood4(seed, dark)

    out = unpremul_matte(rgb, bg, hard=hard, soft_edge=soft + 14)

    if edge_fade > 0:
        al = out[..., 3].astype(np.float32)
        for x0, y0, x1, y1 in boxes:
            yy = np.arange(y0, y1)[:, None]
            xx = np.arange(x0, x1)[None, :]
            d_side = np.minimum(np.minimum(yy - y0, (y1 - 1 - yy) * 2), np.minimum(xx - x0, x1 - 1 - xx)).astype(np.float32)
            al[y0:y1, x0:x1] *= np.clip(d_side / float(edge_fade), 0.0, 1.0)
        out[..., 3] = np.round(al).astype(np.uint8)
        out[out[..., 3] < 6] = 0
    return out


# ---------------------------------------------------------------------------
# 1. Cắt Nhà chính 5 bậc (Tam Quốc & Nguyệt Tộc)
# ---------------------------------------------------------------------------


def extract_townhalls() -> None:
    out_dir = PUB / "buildings"
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = json.loads(SPRITE_META_PATH.read_text(encoding="utf-8"))

    configs = [
        (SRC / "tamquoc" / "buildings" / "tamquoc_townhall_5tiers_3x2.png", "tamquoc_townhall"),
        (SRC / "nguyettoc" / "buildings" / "nguyettoc_townhall_5tiers_3x2.png", "nguyettoc_townhall"),
    ]
    for src_path, prefix in configs:
        rgb = np.asarray(Image.open(src_path).convert("RGB"))
        h, w = rgb.shape[:2]
        # Khung thô của 5 bậc trong lưới 3×2 (1264×848)
        cw = w // 3
        rough_slots = [
            (0, 0, cw + 12, int(h * 0.49)),           # Bậc 1
            (cw - 8, 0, 2 * cw + 12, int(h * 0.46)),  # Bậc 2
            (2 * cw - 12, 0, w, int(h * 0.49)),       # Bậc 3
            (0, int(h * 0.45), cw + 16, h),           # Bậc 4
            (cw - 12, int(h * 0.43), int(w * 0.72), h),  # Bậc 5 (mặt trăng lưỡi liềm trên nóc cao tới 0.43*h)
        ]

        for tier_idx, (sx0, sy0, sx1, sy1) in enumerate(rough_slots, start=1):
            sub_rgb = rgb[sy0:sy1, sx0:sx1].copy()
            # Tách sạch chỗ chạm nhẹ giữa đáy cỏ xanh của Bậc 2 và chóp trăng vàng của Bậc 5 ở Nguyệt Tộc
            if prefix == "nguyettoc_townhall" and tier_idx == 2:
                # Phần đáy y > 358 nếu có ánh vàng ấm (R > B + 20) thuộc về mặt trăng Bậc 5 phía dưới -> tô đen
                local_low = sub_rgb[358:, :]
                warm_moon = local_low[..., 0].astype(np.int32) > local_low[..., 2].astype(np.int32) + 18
                local_low[dilate(warm_moon, 2)] = 0
            elif prefix == "nguyettoc_townhall" and tier_idx == 5:
                # Phần đỉnh y < 22 của sub_rgb (tương ứng y < 386 ảnh gốc) nếu có màu xanh ngọc nền cỏ Bậc 2 (B >= R) -> tô đen
                local_top = sub_rgb[:24, :]
                cool_grass = local_top[..., 2].astype(np.int32) >= local_top[..., 0].astype(np.int32) - 5
                local_top[dilate(cool_grass, 2)] = 0

            sh, sw = sub_rgb.shape[:2]
            m = sub_rgb.max(axis=2).astype(np.int32)
            dark = m < 30
            seed = np.zeros((sh, sw), dtype=bool)
            seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
            seed |= erode4(m <= 6, 4)
            bg = flood4(seed, dark)

            rgba = unpremul_matte(sub_rgb, bg, hard=8, soft_edge=68)

            # Giữ thành phần liên thông chính và mảnh sát nó
            solid = rgba[..., 3] > 20
            lab, n = label_cc(solid)
            counts = [(lab == i).sum() for i in range(1, n + 1)]
            main_id = 1 + int(np.argmax(counts))
            keep = lab == main_id
            near_main = dilate(keep, 14)
            for i in range(1, n + 1):
                comp = lab == i
                touches_side = bool(comp[:, 0].any() or comp[:, -1].any())
                if i != main_id and not touches_side and (comp & near_main).any() and comp.sum() >= 25:
                    keep |= comp
            rgba[~dilate(keep, 2)] = 0

            ys, xs = np.nonzero(rgba[..., 3] > 12)
            pad = 4
            cx0, cy0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
            cx1, cy1 = min(sw, int(xs.max()) + 1 + pad), min(sh, int(ys.max()) + 1 + pad)
            crop = rgba[cy0:cy1, cx0:cx1].copy()

            # Đo đỉnh dưới nền thoi & bề rộng nền thoi (chỉ đo phần đặc alpha > 170 để quầng sáng tán cây không làm sai baseWidth)
            solid_base = crop[..., 3] > 170
            rows_valid = np.where(solid_base.sum(axis=1) >= 3)[0]
            bottom = int(rows_valid.max())
            band = solid_base[max(0, bottom - 6) : bottom + 1]
            _, axs = np.nonzero(band)
            anchor_x = float(axs.mean())
            ch_crop = solid_base.shape[0]
            lower = solid_base[int(ch_crop * 0.60) : bottom + 1]
            cols_valid = np.where(lower.any(axis=0))[0]
            base_w = float(cols_valid.max() - cols_valid.min() + 1)

            key = f"{prefix}_t{tier_idx}"
            Image.fromarray(crop, "RGBA").save(out_dir / f"{key}.webp", "WEBP", quality=90, method=4, alpha_quality=92)
            meta[key] = {
                "width": int(crop.shape[1]),
                "height": int(crop.shape[0]),
                "anchorX": round(anchor_x, 1),
                "anchorY": round(float(bottom + 1), 1),
                "baseWidth": round(base_w, 1),
                "sheetBox": [int(sx0 + cx0), int(sy0 + cy0), int(sx0 + cx1), int(sy0 + cy1)],
                "file": f"{key}.webp",
            }
            print(f"  {key:24s} {crop.shape[1]}x{crop.shape[0]} anchor=({anchor_x:.1f},{bottom+1}) base={base_w:.1f}", flush=True)

    SPRITE_META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")


# ---------------------------------------------------------------------------
# 2. Cắt Tướng Lữ Bố & Chú Cuội + VFX + Nền Mặt Trăng
# ---------------------------------------------------------------------------


def make_bust_portrait(
    frame_rgba: np.ndarray,
    bg_top: tuple[int, int, int],
    bg_bot: tuple[int, int, int],
    glow_col: tuple[int, int, int],
    bust_frac: float = 0.76,
) -> Image.Image:
    size = 256
    yy = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    xx = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    bg = np.zeros((size, size, 4), dtype=np.uint8)
    for c in range(3):
        base = bg_top[c] * (1 - yy) + bg_bot[c] * yy
        rad = np.exp(-(((xx - 0.5) ** 2 + (yy - 0.44) ** 2) / 0.16))
        bg[..., c] = np.clip(base + glow_col[c] * rad * 0.42, 0, 255).astype(np.uint8)
    bg[..., 3] = 255
    canvas = Image.fromarray(bg, "RGBA")

    ys, xs = np.nonzero(frame_rgba[..., 3] > 35)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    bust_y1 = y0 + int((y1 - y0) * bust_frac)
    bust = frame_rgba[max(0, y0 - 4) : min(frame_rgba.shape[0], bust_y1), max(0, x0 - 4) : min(frame_rgba.shape[1], x1 + 4)]
    bh, bw = bust.shape[:2]
    scale = min((size * 0.94) / max(1, bw), (size * 0.94) / max(1, bh))
    nw, nh = max(1, round(bw * scale)), max(1, round(bh * scale))
    bust_im = Image.fromarray(bust, "RGBA").resize((nw, nh), Image.LANCZOS)
    ox = (size - nw) // 2
    oy = size - nh + int(size * 0.04)
    canvas.alpha_composite(bust_im, (ox, oy))
    return canvas


def make_framed_icon(crop_rgba: np.ndarray, bg_col: tuple[int, int, int], accent: tuple[int, int, int], is_rgb_vfx: bool = False) -> Image.Image:
    size = 160
    yy = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    xx = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    bg = np.zeros((size, size, 4), dtype=np.uint8)
    rad = np.exp(-(((xx - 0.5) ** 2 + (yy - 0.5) ** 2) / 0.22))
    for c in range(3):
        bg[..., c] = np.clip(bg_col[c] * (0.65 + 0.35 * (1 - yy)) + accent[c] * rad * 0.38, 0, 255).astype(np.uint8)
    bg[..., 3] = 255
    canvas = Image.fromarray(bg, "RGBA")

    if is_rgb_vfx:
        vfx_im = Image.fromarray(crop_rgba[..., :3], "RGB").resize((size, size), Image.LANCZOS)
        a_np = np.asarray(canvas).astype(np.float32)
        b_np = np.asarray(vfx_im).astype(np.float32)
        scr = 255.0 - (255.0 - a_np[..., :3]) * (255.0 - b_np) / 255.0
        a_np[..., :3] = np.clip(scr, 0, 255)
        canvas = Image.fromarray(a_np.astype(np.uint8), "RGBA")
    else:
        ys, xs = np.nonzero(crop_rgba[..., 3] > 25)
        if len(ys):
            sub = crop_rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
            sh, sw = sub.shape[:2]
            sc = min((size * 0.88) / sw, (size * 0.88) / sh)
            im = Image.fromarray(sub, "RGBA").resize((max(1, round(sw * sc)), max(1, round(sh * sc))), Image.LANCZOS)
            canvas.alpha_composite(im, ((size - im.width) // 2, (size - im.height) // 2))

    dr = ImageDraw.Draw(canvas)
    dr.rectangle([1, 1, size - 2, size - 2], outline=(*accent, 150), width=2)
    return canvas


def extract_heroes_and_vfx() -> None:
    hero_meta: dict = {}

    # Cả 5 bậc + skills của mỗi tướng được vẽ cùng 1 tỷ lệ cơ thể và mặt đất trong ô 300×300 -> dùng chung điểm neo chuẩn!
    unified_anchors = {
        "lubu": {"fw": 300, "fh": 300, "anchorX": 140.5, "anchorY": 288.0, "refHeight": 272.0},
        "chucuoi": {"fw": 300, "fh": 300, "anchorX": 148.0, "anchorY": 288.0, "refHeight": 270.0},
    }
    # Điểm neo & chiều cao thân thực tế cho các bậc đã vẽ lại theo tỉ lệ người thật (~7 đầu như Kael).
    # Tự động nhận diện các tấm 1200×900 nền đen sạch đã chuẩn hoá bởi apply_redrawn_heroes.py / build_tier1_sheets.py!
    realistic_defaults: dict[str, dict[str, float | int]] = {
        "lubu": {"fw": 300, "fh": 300, "anchorX": 142.0, "anchorY": 286.0, "refHeight": 244.4},
        "chucuoi": {"fw": 300, "fh": 300, "anchorX": 146.0, "anchorY": 286.0, "refHeight": 262.6},
    }
    tier_anchor_overrides: dict[tuple[str, int], dict[str, float | int]] = {}
    for h_id, c_folder in [("lubu", "tamquoc"), ("chucuoi", "nguyettoc")]:
        for t_idx in range(1, 6):
            p_check = SRC / c_folder / "heroes" / f"{h_id}_tier{t_idx}_base_4x3.png"
            if p_check.exists() and Image.open(p_check).size == (1200, 900):
                tier_anchor_overrides[(h_id, t_idx)] = dict(realistic_defaults[h_id])

    for hero_id, civ_folder, colors in [
        ("lubu", "tamquoc", ((38, 12, 12), (16, 6, 8), (220, 62, 42))),
        ("chucuoi", "nguyettoc", ((12, 28, 38), (6, 12, 22), (79, 209, 197))),
    ]:
        out_dir = PUB / "heroes" / hero_id
        out_dir.mkdir(parents=True, exist_ok=True)
        std_m = unified_anchors[hero_id]
        h_entry: dict = {"tiers": {}, "skills": dict(std_m)}

        tier_frame0s: dict[int, np.ndarray] = {}
        for t in range(1, 6):
            src_p = SRC / civ_folder / "heroes" / f"{hero_id}_tier{t}_base_4x3.png"
            rgb = np.asarray(Image.open(src_p).convert("RGB"))
            is_clean_black = (hero_id, t) in tier_anchor_overrides
            if is_clean_black:
                m_val = rgb.max(axis=2)
                seed_b = np.zeros(m_val.shape, dtype=bool)
                for bx0, by0, bx1, by1 in cells_grid(rgb.shape[1], rgb.shape[0], 4, 3):
                    seed_b[by0, bx0:bx1] = seed_b[by1 - 1, bx0:bx1] = True
                    seed_b[by0:by1, bx0] = seed_b[by0:by1, bx1 - 1] = True
                seed_b |= erode4(m_val == 0, 2)
                bg_b = flood4(seed_b, m_val <= 6)
                keyed = np.zeros((*rgb.shape[:2], 4), dtype=np.uint8)
                keyed[..., :3] = rgb
                keyed[..., 3] = np.where(bg_b, 0, 255).astype(np.uint8)
            else:
                keyed = key_black_sheet(rgb, 4, 3, hard=8, soft=44, pit_r=3, edge_fade=6)
            rgba = regrid_sheet(keyed, 4, 3)
            out_p = out_dir / f"t{t}.webp"
            Image.fromarray(rgba, "RGBA").save(out_p, "WEBP", quality=90, method=4, alpha_quality=92)
            t_meta = dict(tier_anchor_overrides.get((hero_id, t), std_m))
            h_entry["tiers"][str(t)] = t_meta
            tier_frame0s[t] = rgba[0:300, 0:300].copy()
            print(f"  {hero_id}/t{t}.webp -> 1200x900 anchor=({t_meta['anchorX']},{t_meta['anchorY']}) refH={t_meta['refHeight']}", flush=True)

        sk_p = SRC / civ_folder / "heroes" / f"{hero_id}_skills_4x3.png"
        sk_im = Image.open(sk_p).convert("RGB")
        sk_rgb = np.asarray(sk_im)
        is_clean_skills = sk_im.size == (1200, 900)
        if is_clean_skills:
            m_sk = sk_rgb.max(axis=2)
            seed_sk = np.zeros(m_sk.shape, dtype=bool)
            for bx0, by0, bx1, by1 in cells_grid(sk_rgb.shape[1], sk_rgb.shape[0], 4, 3):
                seed_sk[by0, bx0:bx1] = seed_sk[by1 - 1, bx0:bx1] = True
                seed_sk[by0:by1, bx0] = seed_sk[by0:by1, bx1 - 1] = True
            seed_sk |= erode4(m_sk == 0, 2)
            bg_sk = flood4(seed_sk, m_sk <= 6)
            sk_rgba = np.zeros((*sk_rgb.shape[:2], 4), dtype=np.uint8)
            sk_rgba[..., :3] = sk_rgb
            sk_rgba[..., 3] = np.where(bg_sk, 0, 255).astype(np.uint8)
            # Hiệu ứng vẽ chạm mép ô bị cắt thành đường thẳng: làm mờ dần alpha trong dải 14 px sát mép mỗi ô.
            ramp = np.clip(np.minimum(np.arange(300), np.arange(300)[::-1]) / 14.0, 0.0, 1.0)
            fade = np.tile(np.minimum(ramp[:, None], ramp[None, :]), (3, 4))
            sk_rgba[..., 3] = np.round(sk_rgba[..., 3] * fade).astype(np.uint8)
            h_entry["skills"] = dict(realistic_defaults[hero_id])
        else:
            sk_rgba = regrid_sheet(key_black_sheet(sk_rgb, 4, 3, hard=8, soft=46, pit_r=3, edge_fade=8), 4, 3)
        Image.fromarray(sk_rgba, "RGBA").save(out_dir / "skills.webp", "WEBP", quality=90, method=4, alpha_quality=92)
        if is_clean_skills:
            # Cập nhật đồng bộ skills_t1..t5.webp để mọi bậc đều dùng khung kỹ năng tỉ lệ 7 đầu mới
            for t_sk in (1, 2, 4, 5):
                Image.fromarray(sk_rgba, "RGBA").save(
                    out_dir / f"skills_t{t_sk}.webp", "WEBP", quality=90, method=4, alpha_quality=92
                )
        hero_meta[hero_id] = h_entry

        for t in range(1, 6):
            frac = 0.68 if (hero_id, t) in tier_anchor_overrides else 0.76
            bust_im = make_bust_portrait(tier_frame0s[t], colors[0], colors[1], colors[2], bust_frac=frac)
            bust_im.save(out_dir / f"portrait_t{t}.webp", "WEBP", quality=90, method=4)

        p_ui = SRC / civ_folder / "ui" / f"{hero_id}_portrait_1x1.png"
        if p_ui.exists():
            p_main = Image.open(p_ui).convert("RGB").resize((256, 256), Image.LANCZOS)
            p_main.save(out_dir / "portrait_main.webp", "WEBP", quality=90, method=4)

    # Icon kỹ năng Lữ Bố
    lubu_ic_rgb = np.asarray(Image.open(SRC / "tamquoc" / "ui" / "lubu_skill_icons_3x2.png").convert("RGB")).copy()
    ih, iw = lubu_ic_rgb.shape[:2]
    lubu_icon_names = [
        "skill_phuongthien",
        "skill_xichtho",
        "skill_bavuong",
        "skill_chienthan",
        "skill_mathan",
        "skill_vosong",
    ]
    for idx, ic_name in enumerate(lubu_icon_names):
        r, c = divmod(idx, 3)
        cell = lubu_ic_rgb[r * ih // 2 : (r + 1) * ih // 2, c * iw // 3 : (c + 1) * iw // 3].copy()
        non_black = cell.max(axis=2) > 18
        ys = np.where(non_black.mean(axis=1) > 0.25)[0]
        xs = np.where(non_black.mean(axis=0) > 0.25)[0]
        sq = cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()
        if idx == 5:
            sh, sw = sq.shape[:2]
            patch_zone = sq[int(sh * 0.72) : int(sh * 0.94), int(sw * 0.72) : int(sw * 0.94)]
            mx = patch_zone.max(axis=2).astype(np.int32)
            mn = patch_zone.min(axis=2).astype(np.int32)
            wm = (mx > 70) & ((mx - mn) < 28)
            if wm.any():
                blurred = np.asarray(Image.fromarray(patch_zone).filter(ImageFilter.GaussianBlur(8)))
                warm = blurred.copy().astype(np.float32)
                warm[..., 0] = np.clip(warm[..., 0] * 1.15, 0, 255)
                warm[..., 1] = np.clip(warm[..., 1] * 0.55, 0, 255)
                warm[..., 2] = np.clip(warm[..., 2] * 0.35, 0, 255)
                patch_zone[wm] = warm[wm].astype(np.uint8)
        Image.fromarray(sq, "RGB").resize((160, 160), Image.LANCZOS).save(
            PUB / "heroes" / "lubu" / f"{ic_name}.webp", "WEBP", quality=90, method=4
        )

    # VFX (4x4 = 1024x1024, tô đen ô 15 để xoá ngôi sao Gemini)
    vfx_jobs = [
        (SRC / "tamquoc" / "vfx" / "vfx_lubu_crescent_4x4.png", PUB / "heroes" / "lubu" / "vfx_crescent.webp"),
        (SRC / "tamquoc" / "vfx" / "vfx_lubu_ultimate_4x4.png", PUB / "heroes" / "lubu" / "vfx_ultimate.webp"),
        (SRC / "nguyettoc" / "vfx" / "vfx_chucuoi_crescent_4x4.png", PUB / "heroes" / "chucuoi" / "vfx_crescent.webp"),
        (SRC / "nguyettoc" / "vfx" / "vfx_chucuoi_moon_ascension_4x4.png", PUB / "heroes" / "chucuoi" / "vfx_ascension.webp"),
        (SRC / "nguyettoc" / "vfx" / "vfx_chucuoi_moon_pillar_alt_4x4.png", PUB / "heroes" / "chucuoi" / "vfx_pillar.webp"),
    ]
    for src_vfx, out_vfx in vfx_jobs:
        v_rgb = np.asarray(Image.open(src_vfx).convert("RGB")).copy()
        vh, vw = v_rgb.shape[:2]
        v_rgb[3 * vh // 4 :, 3 * vw // 4 :] = 0
        Image.fromarray(v_rgb, "RGB").save(out_vfx, "WEBP", quality=88, method=4)
        print(f"  VFX {out_vfx.relative_to(PUB)} ({vw}x{vh})", flush=True)

    # Icon kỹ năng Chú Cuội (ưu tiên tấm 3×2 vẽ riêng nếu đã có trong assets-src/nguyettoc/ui/)
    cc_dir = PUB / "heroes" / "chucuoi"
    cc_icons_path = SRC / "nguyettoc" / "ui" / "chucuoi_skill_icons_3x2.png"
    if cc_icons_path.exists():
        cc_ic_rgb = np.asarray(Image.open(cc_icons_path).convert("RGB")).copy()
        cih, ciw = cc_ic_rgb.shape[:2]
        cc_icon_names = [
            "skill_nguyetphu",
            "skill_nguyetanh",
            "skill_tramcanhda",
            "skill_hoithocayda",
            "skill_caydalentrang",
            "skill_quanghan",
        ]
        for idx, ic_name in enumerate(cc_icon_names):
            r, c = divmod(idx, 3)
            cell = cc_ic_rgb[r * cih // 2 : (r + 1) * cih // 2, c * ciw // 3 : (c + 1) * ciw // 3].copy()
            non_black = cell.max(axis=2) > 18
            ys = np.where(non_black.mean(axis=1) > 0.25)[0]
            xs = np.where(non_black.mean(axis=0) > 0.25)[0]
            sq = cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy() if (len(ys) and len(xs)) else cell
            Image.fromarray(sq, "RGB").resize((160, 160), Image.LANCZOS).save(
                cc_dir / f"{ic_name}.webp", "WEBP", quality=90, method=4
            )
    else:
        cc_t3 = np.asarray(Image.open(cc_dir / "t3.webp").convert("RGBA"))
        cc_t5 = np.asarray(Image.open(cc_dir / "t5.webp").convert("RGBA"))
        cc_sk = np.asarray(Image.open(cc_dir / "skills.webp").convert("RGBA"))
        cc_cres = np.asarray(Image.open(cc_dir / "vfx_crescent.webp").convert("RGB"))
        cc_asc = np.asarray(Image.open(cc_dir / "vfx_ascension.webp").convert("RGB"))

        bg_cc = (10, 26, 36)
        acc_cc = (79, 209, 197)
        make_framed_icon(cc_t3[600:900, 600:900], bg_cc, acc_cc).save(cc_dir / "skill_nguyetphu.webp", "WEBP", quality=90)
        make_framed_icon(cc_sk[0:300, 600:900], bg_cc, acc_cc).save(cc_dir / "skill_nguyetanh.webp", "WEBP", quality=90)
        make_framed_icon(cc_cres[256:512, 512:768], bg_cc, (126, 244, 218), is_rgb_vfx=True).save(cc_dir / "skill_tramcanhda.webp", "WEBP", quality=90)
        make_framed_icon(cc_asc[0:256, 768:1024], bg_cc, (238, 201, 96), is_rgb_vfx=True).save(cc_dir / "skill_hoithocayda.webp", "WEBP", quality=90)
        make_framed_icon(cc_asc[256:512, 768:1024], bg_cc, (255, 224, 130), is_rgb_vfx=True).save(cc_dir / "skill_caydalentrang.webp", "WEBP", quality=90)
        make_framed_icon(cc_t5[0:220, 40:260], bg_cc, (140, 248, 240)).save(cc_dir / "skill_quanghan.webp", "WEBP", quality=90)

    # Nền Lãnh Địa Mặt Trăng 16:9
    bg_dir = PUB / "backgrounds"
    bg_dir.mkdir(parents=True, exist_ok=True)
    moon_bg = np.asarray(Image.open(SRC / "nguyettoc" / "backgrounds" / "bg_moon_domain_16x9.png").convert("RGB")).copy()
    bh, bw = moon_bg.shape[:2]
    y0, y1, x0, x1 = int(bh * 0.855), int(bh * 0.965), int(bw * 0.915), int(bw * 0.978)
    donor = moon_bg[y0:y1, x0 - (x1 - x0) - 18 : x0 - 18].copy()
    yy_m = np.linspace(-1, 1, y1 - y0)[:, None]
    xx_m = np.linspace(-1, 1, x1 - x0)[None, :]
    blend_w = np.clip(1.0 - np.maximum(np.abs(xx_m), np.abs(yy_m)) ** 2.2, 0.0, 1.0)[..., None]
    moon_bg[y0:y1, x0:x1] = np.round(moon_bg[y0:y1, x0:x1] * (1 - blend_w) + donor * blend_w).astype(np.uint8)
    Image.fromarray(moon_bg, "RGB").save(bg_dir / "bg_moon_domain.webp", "WEBP", quality=88, method=4)
    print(f"  Background bg_moon_domain.webp ({bw}x{bh})", flush=True)

    HERO_META_PATH.write_text(json.dumps(hero_meta, indent=2, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------------------
# 3. Quân đoàn Nguyệt Tộc (12..15) & Quân đoàn Tam Quốc (8..11)
# ---------------------------------------------------------------------------


def clean_tamquoc_troop_sheet(sheet_rgba: np.ndarray) -> np.ndarray:
    out = sheet_rgba.copy()
    cols, rows = 7, 4
    cw, ch = CELL_W_ARMY, CELL_H_ARMY
    for r in range(rows):
        for c in range(cols):
            cell = out[r * ch : (r + 1) * ch, c * cw : (c + 1) * cw].copy()
            al = cell[..., 3]
            solid = al > 25
            lab, n = label_cc(solid)
            if n > 1:
                counts = [(lab == i).sum() for i in range(1, n + 1)]
                main_id = 1 + int(np.argmax(counts))
                main_mask = lab == main_id
                near_main = dilate(main_mask, 8)
                for i in range(1, n + 1):
                    if i == main_id:
                        continue
                    comp = lab == i
                    _, cxs = np.nonzero(comp)
                    if cxs.min() < 28 or not (comp & near_main).any():
                        cell[comp] = 0

            rgb_f = cell[..., :3].astype(np.float32)
            al_f = cell[..., 3].astype(np.float32) / 255.0
            mn = rgb_f.min(axis=2)
            mx = rgb_f.max(axis=2)
            sat = mx - mn
            pure_white = (al_f > 0.1) & (mn >= 236) & (sat <= 14)
            w_lab, wn = label_cc(pure_white)
            white_hole = np.zeros_like(pure_white)
            for wi in range(1, wn + 1):
                comp = w_lab == wi
                cy_mean = np.nonzero(comp)[0].mean() if comp.any() else 0
                if comp.sum() >= 10 or (comp.sum() >= 5 and cy_mean > ch * 0.46):
                    white_hole |= comp

            if white_hole.any():
                fringe = dilate(white_hole, 1) & (~white_hole) & (al_f > 0.05) & (mn >= 200) & (sat <= 26)
                cell[white_hole] = 0
                if fringe.any():
                    fade = np.clip((242.0 - mn[fringe]) / 45.0, 0.0, 1.0)
                    safe = np.maximum(fade, 1e-2)[:, None]
                    new_rgb = np.clip(255.0 - (255.0 - rgb_f[fringe]) / safe, 0.0, 255.0)
                    cell[fringe, :3] = np.round(new_rgb).astype(np.uint8)
                    cell[fringe, 3] = np.round(cell[fringe, 3] * fade).astype(np.uint8)

            out[r * ch : (r + 1) * ch, c * cw : (c + 1) * cw] = cell
    return out


def make_troop_icon(cell_rgba: np.ndarray) -> Image.Image:
    ys, xs = np.nonzero(cell_rgba[..., 3] > 24)
    crop = Image.fromarray(cell_rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1], "RGBA")
    size = 96
    pad = 6
    scale = min((size - pad * 2) / crop.width, (size - pad * 2) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    small = crop.resize((nw, nh), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(small, ((size - nw) // 2, size - pad - nh), small)
    return out


def build_moon_troop_28(src_png: Path) -> tuple[np.ndarray, float, float]:
    rgb = np.asarray(Image.open(src_png).convert("RGB"))
    rgba = regrid_sheet(key_black_sheet(rgb, 4, 3, hard=8, soft=44, pit_r=3, edge_fade=6), 4, 3)
    fw, fh = 300, 300
    # Điểm chân và chiều cao chuẩn thống nhất cho lính Nguyệt Tộc
    ax = 148.0
    ay = 288.0
    ground_row = CELL_H_ARMY - 12  # 156
    scale = 116.0 / 264.0

    frames_12: list[np.ndarray] = []
    for i in range(12):
        r, c = divmod(i, 4)
        cell = rgba[r * fh : (r + 1) * fh, c * fw : (c + 1) * fw].astype(np.float32)
        cell[..., :3] *= cell[..., 3:4] / 255.0
        sw, sh = max(1, round(fw * scale)), max(1, round(fh * scale))
        im_s = Image.fromarray(np.clip(cell, 0, 255).astype(np.uint8), "RGBA").resize((sw, sh), Image.LANCZOS)
        arr_s = np.asarray(im_s, dtype=np.float32).copy()
        a = arr_s[..., 3:4]
        arr_s[..., :3] = np.where(a > 1.0, arr_s[..., :3] * 255.0 / np.maximum(a, 1.0), 0.0)

        dst = np.zeros((CELL_H_ARMY, CELL_W_ARMY, 4), dtype=np.uint8)
        ox = round(ANCHOR_X_ARMY - ax * scale)
        oy = round(ground_row - ay * scale)
        x0, y0 = max(0, ox), max(0, oy)
        x1, y1 = min(CELL_W_ARMY, ox + sw), min(CELL_H_ARMY, oy + sh)
        if x0 < x1 and y0 < y1:
            dst[y0:y1, x0:x1] = np.clip(arr_s[y0 - oy : y1 - oy, x0 - ox : x1 - ox], 0, 255).astype(np.uint8)
        dst[dst[..., 3] < 8] = 0
        frames_12.append(dst)

    seq_28 = [
        0, 0, 1, 1, 2, 2, 3, 3,
        4, 4, 5, 5, 6, 6, 7, 7,
        8, 8, 8, 9, 9, 10, 10, 10, 10, 11, 11, 11,
    ]
    sheet = np.zeros((4 * CELL_H_ARMY, 7 * CELL_W_ARMY, 4), dtype=np.uint8)
    for idx, src_f in enumerate(seq_28):
        rr, cc = divmod(idx, 7)
        sheet[rr * CELL_H_ARMY : (rr + 1) * CELL_H_ARMY, cc * CELL_W_ARMY : (cc + 1) * CELL_W_ARMY] = frames_12[src_f]

    act_a = frames_12[10][..., 3] > 35
    _, axs = np.nonzero(act_a)
    muzzle_x = float(np.percentile(axs, 90)) if len(axs) else float(ANCHOR_X_ARMY + 46)
    muzzle_y = float(ground_row - 54)
    return sheet, round(muzzle_x, 1), round(muzzle_y, 1)


def extract_all_new_troops() -> None:
    army_dir = PUB / "army"
    army_dir.mkdir(parents=True, exist_ok=True)
    meta = json.loads(ARMY_META_PATH.read_text(encoding="utf-8"))

    tq_src_dir = SRC / "tamquoc" / "troops"
    tq_src_dir.mkdir(parents=True, exist_ok=True)
    tq_defs = [
        (8, "Thuẫn Binh", (115.0, 108.0)),
        (9, "Trường Thương", (148.0, 86.0)),
        (10, "Liên Nỏ Thủ", (142.0, 92.0)),
        (11, "Quân Sư", (136.0, 84.0)),
    ]
    for kind, name, (mx, my) in tq_defs:
        cached = tq_src_dir / f"tamquoc_troop_{kind}_raw.webp"
        if not cached.exists():
            raw_bytes = subprocess.check_output(
                ["git", "-C", str(ROOT), "show", f"b2a8541:public/assets/army/troop_{kind}.webp"]
            )
            cached.write_bytes(raw_bytes)
        raw_rgba = np.asarray(Image.open(cached).convert("RGBA"))
        cleaned = clean_tamquoc_troop_sheet(raw_rgba)
        Image.fromarray(cleaned, "RGBA").save(army_dir / f"troop_{kind}.webp", "WEBP", quality=90, method=4)
        make_troop_icon(cleaned[0:CELL_H_ARMY, 0:CELL_W_ARMY]).save(army_dir / f"icon_{kind}.webp", "WEBP", quality=90, method=4)
        meta["troops"][str(kind)] = {
            "name": name,
            "anchorX": ANCHOR_X_ARMY,
            "anchorY": CELL_H_ARMY - 12,
            "muzzleX": mx,
            "muzzleY": my,
            "flying": False,
        }
        print(f"  troop_{kind}.webp ({name}) cleaned & icon_{kind}.webp saved", flush=True)

    moon_defs = [
        (12, "Cổ Đa Hộ Vệ", SRC / "nguyettoc" / "troops" / "moon_co_da_ho_ve_4x3.png"),
        (13, "Thỏ Ngọc Kiếm Sĩ", SRC / "nguyettoc" / "troops" / "moon_tho_ngoc_kiem_si_4x3.png"),
        (14, "Nguyệt Cung Thủ", SRC / "nguyettoc" / "troops" / "moon_nguyet_cung_thu_4x3.png"),
        (15, "Tiên Nữ Quảng Hàn", SRC / "nguyettoc" / "troops" / "moon_tien_nu_quang_han_4x3.png"),
    ]
    for kind, name, src_png in moon_defs:
        sheet, mx, my = build_moon_troop_28(src_png)
        Image.fromarray(sheet, "RGBA").save(army_dir / f"troop_{kind}.webp", "WEBP", quality=90, method=4)
        make_troop_icon(sheet[0:CELL_H_ARMY, 0:CELL_W_ARMY]).save(army_dir / f"icon_{kind}.webp", "WEBP", quality=90, method=4)
        meta["troops"][str(kind)] = {
            "name": name,
            "anchorX": ANCHOR_X_ARMY,
            "anchorY": CELL_H_ARMY - 12,
            "muzzleX": mx,
            "muzzleY": my,
            "flying": False,
        }
        print(f"  troop_{kind}.webp ({name}) built from 4x3 & icon_{kind}.webp saved", flush=True)

    ARMY_META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")


def write_previews() -> None:
    if not PREVIEW_DIR:
        return
    pv_dir = Path(PREVIEW_DIR)
    pv_dir.mkdir(parents=True, exist_ok=True)
    for bg_label, bg_col in [("light", (232, 236, 226, 255)), ("dark", (24, 28, 42, 255))]:
        canvas = Image.new("RGBA", (300 * 6, 300 * 2), bg_col)
        for i in range(1, 6):
            lb = Image.open(PUB / "heroes" / "lubu" / f"t{i}.webp").convert("RGBA").crop((0, 0, 300, 300))
            cc = Image.open(PUB / "heroes" / "chucuoi" / f"t{i}.webp").convert("RGBA").crop((0, 0, 300, 300))
            canvas.alpha_composite(lb, ((i - 1) * 300, 0))
            canvas.alpha_composite(cc, ((i - 1) * 300, 300))
        lb_sk = Image.open(PUB / "heroes" / "lubu" / "skills.webp").convert("RGBA").crop((600, 300, 900, 600))
        cc_sk = Image.open(PUB / "heroes" / "chucuoi" / "skills.webp").convert("RGBA").crop((600, 600, 900, 900))
        canvas.alpha_composite(lb_sk, (5 * 300, 0))
        canvas.alpha_composite(cc_sk, (5 * 300, 300))
        canvas.convert("RGB").save(pv_dir / f"heroes_matte_{bg_label}.png")

    t_pv = Image.new("RGBA", (CELL_W_ARMY * 4, CELL_H_ARMY * 4), (210, 218, 206, 255))
    for idx, kind in enumerate(range(8, 16)):
        sh = Image.open(PUB / "army" / f"troop_{kind}.webp").convert("RGBA")
        f0 = sh.crop((0, 0, CELL_W_ARMY, CELL_H_ARMY))
        f22 = sh.crop((1 * CELL_W_ARMY, 3 * CELL_H_ARMY, 2 * CELL_W_ARMY, 4 * CELL_H_ARMY))
        rr = idx // 2
        cc = (idx % 2) * 2
        t_pv.alpha_composite(f0, (cc * CELL_W_ARMY, rr * CELL_H_ARMY))
        t_pv.alpha_composite(f22, ((cc + 1) * CELL_W_ARMY, rr * CELL_H_ARMY))
    t_pv.convert("RGB").save(pv_dir / "troops_8_15_matte_light.png")

    th_pv = Image.new("RGBA", (260 * 5, 260 * 2), (56, 86, 46, 255))
    for r_i, pref in enumerate(["tamquoc_townhall", "nguyettoc_townhall"]):
        for t in range(1, 6):
            im = Image.open(PUB / "buildings" / f"{pref}_t{t}.webp").convert("RGBA")
            sc = min(240 / im.width, 240 / im.height)
            sm = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
            th_pv.alpha_composite(sm, ((t - 1) * 260 + (260 - sm.width) // 2, r_i * 260 + (250 - sm.height)))
    th_pv.convert("RGB").save(pv_dir / "townhalls_matte.png")


def main() -> None:
    import sys
    heroes_only = "--heroes-only" in sys.argv
    if not heroes_only:
        print("1. Cắt Nhà chính 5 bậc Tam Quốc & Nguyệt Tộc...", flush=True)
        extract_townhalls()
    print("2. Cắt Tướng, Chân dung, Icon & VFX Lữ Bố + Chú Cuội...", flush=True)
    extract_heroes_and_vfx()
    if not heroes_only:
        print("3. Xuất Quân đoàn Tam Quốc (8..11) & Nguyệt Tộc (12..15)...", flush=True)
        extract_all_new_troops()
    write_previews()
    print("Hoàn tất xuất toàn bộ tài nguyên WebP!", flush=True)


if __name__ == "__main__":
    main()
