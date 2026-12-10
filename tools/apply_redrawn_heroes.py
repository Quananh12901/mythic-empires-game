"""
Chuẩn hoá và chép toàn bộ tranh Lữ Bố & Chú Cuội tỉ lệ người thật (~7 đầu) vừa vẽ từ thư mục
artifact vào `assets-src/`, khử nhiễu JPEG nền đen về `#000000` tuyệt đối (1200×900, lề ≥ 12 px,
chân đứng đều trên đường mặt đất `y = 286` cho các tấm base 4×3).

Chạy trong thư mục `Mythic-Empires/`:
    python tools/apply_redrawn_heroes.py
    python tools/extract_civ_packs.py --heroes-only
hoặc:
    npm run apply-redrawn
"""
from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
BRAIN = Path(r"C:\Users\HP\.gemini\antigravity\brain\e37e3d5b-125b-43da-8018-ceadf16ccd72")


def dilate(mask: np.ndarray, iters: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iters):
        p = np.pad(m, 1)
        m = (
            p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )
    return m


def erode4(mask: np.ndarray, iters: int = 1) -> np.ndarray:
    m = mask.copy()
    for _ in range(iters):
        e = m.copy()
        e[1:] &= m[:-1]
        e[:-1] &= m[1:]
        e[:, 1:] &= m[:, :-1]
        e[:, :-1] &= m[:, 1:]
        m = e
    return m


def flood4(seed: np.ndarray, allowed: np.ndarray) -> np.ndarray:
    h, w = allowed.shape
    vis = seed & allowed
    ys, xs = np.nonzero(vis)
    q = deque(zip(ys.tolist(), xs.tolist()))
    while q:
        y, x = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and allowed[yy, xx] and not vis[yy, xx]:
                vis[yy, xx] = True
                q.append((yy, xx))
    return vis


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


def key_black_rgba(rgb: np.ndarray, hard: int = 10, soft: int = 38) -> np.ndarray:
    """Tách nền đen JPEG thành RGBA sạch, xoá dấu sao góc phải dưới ô 12 nếu có."""
    rgb = rgb.copy()
    h, w = rgb.shape[:2]
    # Xoá vùng góc dưới phải (44x44) của ô cuối nếu có dấu ngôi sao mờ trên nền trống
    corner = rgb[h - 46 :, w - 46 :]
    if corner.max(axis=2).mean() < 95:
        rgb[h - 46 :, w - 46 :] = 0

    m = rgb.max(axis=2).astype(np.int32)
    dark = m <= soft
    seed = np.zeros((h, w), dtype=bool)
    seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
    seed |= erode4(m <= hard, 3)
    bg = flood4(seed, dark)

    m_f = m.astype(np.float32)
    tight_edge = dilate(bg, 2) & (~bg) & (m_f < float(soft + 14))
    alpha = np.ones((h, w), dtype=np.float32)
    alpha[bg] = np.clip((m_f[bg] - hard) / float(max(1, soft - hard)), 0.0, 1.0)
    alpha[tight_edge] = np.minimum(
        alpha[tight_edge], np.clip((m_f[tight_edge] - hard) / float(max(1, soft + 14 - hard)), 0.0, 1.0)
    )

    unpremul_zone = bg | tight_edge
    safe_a = np.maximum(alpha, 1e-2)[..., None]
    rgb_f = rgb.astype(np.float32)
    col = np.where(unpremul_zone[..., None], np.clip(rgb_f / safe_a, 0.0, 255.0), rgb_f)

    # Nâng nhẹ điểm ảnh viền tối bên trong nhân vật >= 20 để lossless black keying giữ trọn nét mực
    opaque = alpha > 0.45
    very_dark = opaque & (col.max(axis=2) < 20.0)
    col[very_dark] = np.maximum(col[very_dark], 20.0)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., :3] = np.round(col).astype(np.uint8)
    out[..., 3] = np.round(alpha * 255.0).astype(np.uint8)
    out[out[..., 3] < 18] = 0
    return out


def pack_base_sheet(src_img: Path, dst_png: Path, target_anchor_x: int, ground_y: int = 286) -> None:
    rgb = np.asarray(Image.open(src_img).convert("RGB"))
    rgba = key_black_rgba(rgb)
    solid = rgba[..., 3] > 24
    lab, n = label_cc(solid)
    h, w = solid.shape
    cw_src, ch_src = w / 4.0, h / 3.0

    cell_comps: dict[tuple[int, int], list[int]] = {(r, c): [] for r in range(3) for c in range(4)}
    comp_info = {}
    for cid in range(1, n + 1):
        m = lab == cid
        cnt = int(m.sum())
        if cnt < 14:
            continue
        ys, xs = np.nonzero(m)
        comp_info[cid] = (cnt, float(xs.mean()), float(ys.mean()), m)

    primaries: dict[tuple[int, int], int] = {}
    for cid, (cnt, cx, cy, m) in sorted(comp_info.items(), key=lambda kv: -kv[1][0]):
        r = min(2, max(0, int(cy // ch_src)))
        c = min(3, max(0, int(cx // cw_src)))
        if (r, c) not in primaries and cnt >= 1200:
            primaries[(r, c)] = cid
            cell_comps[(r, c)].append(cid)

    primary_dilated = {rc: dilate(comp_info[pid][3], 22) for rc, pid in primaries.items()}
    for cid, (cnt, cx, cy, m) in comp_info.items():
        if cid in primaries.values():
            continue
        assigned = None
        for rc, pd in primary_dilated.items():
            if (m & pd).any():
                assigned = rc
                break
        if assigned is None:
            r = min(2, max(0, int(cy // ch_src)))
            c = min(3, max(0, int(cx // cw_src)))
            assigned = (r, c)
        cell_comps[assigned].append(cid)

    crops = {}
    max_w, max_h = 0, 0
    for r in range(3):
        for c in range(4):
            mask = np.zeros((h, w), dtype=bool)
            for cid in cell_comps[(r, c)]:
                mask |= comp_info[cid][3]
            mask = dilate(mask, 2)
            ys, xs = np.nonzero(mask & (rgba[..., 3] > 0))
            x0, x1 = int(xs.min()), int(xs.max()) + 1
            y0, y1 = int(ys.min()), int(ys.max()) + 1
            sub = rgba[y0:y1, x0:x1].copy()
            sub[~mask[y0:y1, x0:x1]] = 0
            crops[(r, c)] = sub
            max_w = max(max_w, x1 - x0)
            max_h = max(max_h, y1 - y0)

    scale = min(276.0 / max(1, max_w), 276.0 / max(1, max_h), 1.0)
    out_rgba = np.zeros((900, 1200, 4), dtype=np.uint8)

    for r in range(3):
        for c in range(4):
            sub = crops[(r, c)]
            nw = max(1, round(sub.shape[1] * scale))
            nh = max(1, round(sub.shape[0] * scale))
            arr = np.asarray(Image.fromarray(sub, "RGBA").resize((nw, nh), Image.LANCZOS))

            solid_s = arr[..., 3] > 40
            ys_s, xs_s = np.nonzero(solid_s)
            y_bot = int(ys_s.max())
            y_top = int(ys_s.min())
            fig_h = max(1, y_bot - y_top + 1)
            lower_band = solid_s[y_bot - int(fig_h * 0.48) : y_bot + 1, :]
            dense_cols = np.where(lower_band.mean(axis=0) > 0.16)[0]
            if len(dense_cols) >= 10:
                body_cx = float((dense_cols.min() + dense_cols.max()) / 2.0)
            else:
                lxs = np.nonzero(lower_band.any(axis=0))[0]
                body_cx = float((lxs.min() + lxs.max()) / 2.0)

            ox = round(target_anchor_x - body_cx)
            oy = ground_y - 1 - y_bot

            min_x, max_x = int(xs_s.min()), int(xs_s.max())
            min_y, max_y = int(ys_s.min()), int(ys_s.max())
            if ox + min_x < 11:
                ox = 11 - min_x
            if ox + max_x > 288:
                ox = 288 - max_x
            if oy + min_y < 11:
                oy = 11 - min_y
            if oy + max_y > 288:
                oy = 288 - max_y

            cell = np.zeros((300, 300, 4), dtype=np.uint8)
            cy0, cx0 = max(0, oy), max(0, ox)
            sy0, sx0 = max(0, -oy), max(0, -ox)
            ch_c = min(300 - cy0, nh - sy0)
            cw_c = min(300 - cx0, nw - sx0)
            cell[cy0 : cy0 + ch_c, cx0 : cx0 + cw_c] = arr[sy0 : sy0 + ch_c, sx0 : sx0 + cw_c]
            out_rgba[r * 300 : (r + 1) * 300, c * 300 : (c + 1) * 300] = cell

    black_bg = Image.new("RGBA", (1200, 900), (0, 0, 0, 255))
    black_bg.alpha_composite(Image.fromarray(out_rgba, "RGBA"))
    dst_png.parent.mkdir(parents=True, exist_ok=True)
    black_bg.convert("RGB").save(dst_png, "PNG")
    print(f"  [base 4x3] {src_img.name} -> {dst_png.relative_to(ROOT)} (scale={scale:.3f})")


def pack_skills_sheet(src_img: Path, dst_png: Path) -> None:
    """Chuẩn hoá tấm kỹ năng 4×3 sang 1200×900 nền đen #000000, bảo toàn độ cao nhảy ở hàng 3."""
    rgb = np.asarray(Image.open(src_img).convert("RGB"))
    rgba = key_black_rgba(rgb, hard=8, soft=34)
    h, w = rgba.shape[:2]
    out_rgba = np.zeros((900, 1200, 4), dtype=np.uint8)
    xs = [round(c * w / 4) for c in range(5)]
    ys = [round(r * h / 3) for r in range(4)]
    for r in range(3):
        for c in range(4):
            sub = rgba[ys[r] : ys[r + 1], xs[c] : xs[c + 1]]
            cell_im = Image.fromarray(sub, "RGBA").resize((300, 300), Image.LANCZOS)
            out_rgba[r * 300 : (r + 1) * 300, c * 300 : (c + 1) * 300] = np.asarray(cell_im)

    black_bg = Image.new("RGBA", (1200, 900), (0, 0, 0, 255))
    black_bg.alpha_composite(Image.fromarray(out_rgba, "RGBA"))
    dst_png.parent.mkdir(parents=True, exist_ok=True)
    black_bg.convert("RGB").save(dst_png, "PNG")
    print(f"  [skills 4x3] {src_img.name} -> {dst_png.relative_to(ROOT)}")


def copy_clean_ui_image(src_img: Path, dst_png: Path, patch_watermark: bool = False) -> None:
    im = Image.open(src_img).convert("RGB")
    arr = np.asarray(im).copy()
    if patch_watermark:
        h, w = arr.shape[:2]
        y0, y1, x0, x1 = int(h * 0.90), int(h * 0.985), int(w * 0.90), int(w * 0.985)
        zone = arr[y0:y1, x0:x1]
        mx = zone.max(axis=2).astype(np.int32)
        mn = zone.min(axis=2).astype(np.int32)
        wm = (mx > 75) & ((mx - mn) < 26)
        if wm.any():
            blurred = np.asarray(Image.fromarray(zone).filter(ImageFilter.GaussianBlur(8)))
            zone[wm] = blurred[wm]
    dst_png.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, "RGB").save(dst_png, "PNG")
    print(f"  [ui] {src_img.name} -> {dst_png.relative_to(ROOT)} ({arr.shape[1]}x{arr.shape[0]})")


def latest_match(pattern: str) -> Path | None:
    matches = sorted(BRAIN.glob(pattern), key=lambda p: p.stat().st_mtime, reverse=True)
    return matches[0] if matches else None


def main() -> None:
    base_jobs = [
        ("lubu_tier2_base_4x3_*.jpg", SRC / "tamquoc" / "heroes" / "lubu_tier2_base_4x3.png", 142),
        ("lubu_tier3_base_4x3_*.jpg", SRC / "tamquoc" / "heroes" / "lubu_tier3_base_4x3.png", 142),
        ("lubu_tier4_base_4x3_*.jpg", SRC / "tamquoc" / "heroes" / "lubu_tier4_base_4x3.png", 142),
        ("lubu_tier5_base_4x3_*.jpg", SRC / "tamquoc" / "heroes" / "lubu_tier5_base_4x3.png", 142),
        ("chucuoi_tier2_base_4x3_*.jpg", SRC / "nguyettoc" / "heroes" / "chucuoi_tier2_base_4x3.png", 146),
        ("chucuoi_tier3_base_4x3_*.jpg", SRC / "nguyettoc" / "heroes" / "chucuoi_tier3_base_4x3.png", 146),
        ("chucuoi_tier4_base_4x3_*.jpg", SRC / "nguyettoc" / "heroes" / "chucuoi_tier4_base_4x3.png", 146),
        ("chucuoi_tier5_base_4x3_*.jpg", SRC / "nguyettoc" / "heroes" / "chucuoi_tier5_base_4x3.png", 146),
    ]
    for pat, dst, ax in base_jobs:
        src = latest_match(pat)
        if src:
            pack_base_sheet(src, dst, target_anchor_x=ax)

    skill_jobs = [
        ("lubu_skills_4x3_v3_*.jpg", SRC / "tamquoc" / "heroes" / "lubu_skills_4x3.png"),
        ("chucuoi_skills_4x3*.jpg", SRC / "nguyettoc" / "heroes" / "chucuoi_skills_4x3.png"),
    ]
    for pat, dst in skill_jobs:
        src = latest_match(pat)
        if src:
            pack_skills_sheet(src, dst)

    ui_jobs = [
        ("lubu_portrait_1x1_*.jpg", SRC / "tamquoc" / "ui" / "lubu_portrait_1x1.png", True),
        ("lubu_skill_icons_3x2_*.jpg", SRC / "tamquoc" / "ui" / "lubu_skill_icons_3x2.png", False),
        ("chucuoi_portrait_1x1_*.jpg", SRC / "nguyettoc" / "ui" / "chucuoi_portrait_1x1.png", True),
        ("chucuoi_skill_icons_3x2_*.jpg", SRC / "nguyettoc" / "ui" / "chucuoi_skill_icons_3x2.png", False),
    ]
    for pat, dst, patch_wm in ui_jobs:
        src = latest_match(pat)
        if src:
            copy_clean_ui_image(src, dst, patch_watermark=patch_wm)


if __name__ == "__main__":
    main()
