"""
Chuẩn hoá tranh Lữ Bố, Chú Cuội & Diệp Phàm tỉ lệ người thật (~7 đầu) do Gemini vẽ (JPEG nền đen) thành các tấm
1200×900 nền `#000000` tuyệt đối trong `assets-src/<phe>/heroes|ui/`: lề ≥ 11 px, chân đứng đều trên
đường mặt đất `y = 286` của từng ô 300×300 ở các tấm base 4×3.

Tranh gốc Gemini để nguyên trong `assets-src/tamquoc/gemini/` và `assets-src/nguyettoc/gemini/`, đặt tên
`<tướng>_tier<N>_base_4x3`, `<tướng>_skills_4x3`, `<tướng>_portrait_1x1`, `<tướng>_skill_icons_3x2`
(đuôi `.png` hoặc `.jpg`). Thiếu file nào thì bỏ qua file đó. Bậc I không chạy ở đây: tranh gốc
bậc I là nền trắng và đã được chuẩn hoá xong ngày 08/12, file `.jpg` chỉ giữ làm bản gốc.

Chạy trong thư mục `Mythic-Empires/`:
    python tools/apply_redrawn_heroes.py
    python tools/extract_civ_packs.py --heroes-only
hoặc:
    npm run apply-redrawn
"""
from __future__ import annotations

from collections import deque
from pathlib import Path
import shutil
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
RAW = {"lubu": SRC / "tamquoc" / "gemini", "chucuoi": SRC / "nguyettoc" / "gemini", "diepham": SRC / "hoangco" / "gemini", "vanlong": SRC / "longtoc" / "gemini"}
BRAIN = Path(r"C:\Users\HP\.gemini\antigravity\brain\e37e3d5b-125b-43da-8018-ceadf16ccd72")
CIV = {"lubu": "tamquoc", "chucuoi": "nguyettoc", "diepham": "hoangco", "vanlong": "longtoc"}
ANCHOR_X = {"lubu": 142, "chucuoi": 146, "diepham": 146, "vanlong": 146}
# Diệp Phàm vẽ nền đen ngay từ bậc I, nên chuẩn hoá cả bậc I và thêm tấm Thánh Thể (biến hình).
# Vân Long: dùng chung tỉ lệ để rồng non nhỏ hơn rồng trưởng thành đúng như tranh gốc.
SHARED_SCALE = {"diepham", "vanlong"}
FIRST_TIER = {"lubu": 2, "chucuoi": 2, "diepham": 1, "vanlong": 1}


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


def key_black_rgba(rgb: np.ndarray, hard: int = 10, soft: int = 24) -> np.ndarray:
    """Giữ nguyên 100% màu quầng sáng gốc trên nền đen, chỉ dọn sạch nhiễu JPEG nền ngoài về #000000 tuyệt đối."""
    rgb = rgb.copy()
    h, w = rgb.shape[:2]
    corner = rgb[h - 46 :, w - 46 :]
    if corner.max(axis=2).mean() < 95:
        rgb[h - 46 :, w - 46 :] = 0

    m = rgb.max(axis=2).astype(np.int32)
    bg = flood4(
        np.pad(np.zeros((h - 2, w - 2), dtype=bool), 1, constant_values=True) | erode4(m <= hard, 3),
        m <= soft,
    )
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., :3] = np.where(bg[..., None], 0, rgb)
    out[..., 3] = np.where(bg, 0, 255).astype(np.uint8)
    return out


def pack_base_sheet(src_img: Path, dst_png: Path | None, target_anchor_x: int, ground_y: int = 286, fixed_scale: float | None = None) -> float:
    """
    Cắt từng ô trong lưới 4×3 độc lập (không gộp xuyên biên ô để quầng sáng giữa 2 ô không bao giờ
    dính làm 1 mảng), giữ nguyên quầng sáng gốc trên nền đen #000000 và đặt chân đều ở y = 286.
    """
    rgb = np.asarray(Image.open(src_img).convert("RGB")).copy()
    h, w = rgb.shape[:2]
    corner = rgb[h - 46 :, w - 46 :]
    if corner.max(axis=2).mean() < 95:
        rgb[h - 46 :, w - 46 :] = 0

    if "diepham" in src_img.name or "vanlong" in src_img.name:
        # Dấu sao Gemini của tranh Diệp Phàm nằm lùi vào trong, cách góc khoảng 100 px.
        rgb[h - 150 :, w - 150 :] = 0

    xs_grid = [round(c * w / 4) for c in range(5)]
    ys_grid = [round(r * h / 3) for r in range(4)]

    crops: dict[tuple[int, int], np.ndarray] = {}
    max_w, max_h = 0, 0
    for r in range(3):
        for c in range(4):
            cell_rgb = rgb[ys_grid[r] : ys_grid[r + 1], xs_grid[c] : xs_grid[c + 1]].copy()
            ch0, cw0 = cell_rgb.shape[:2]
            if "diepham" in src_img.name and c > 0:
                # Quầng nổ của khung bên trái tràn qua biên ô: bỏ dải 3% sát mép trái.
                cell_rgb[:, : int(cw0 * 0.03)] = 0
            m = cell_rgb.max(axis=2).astype(np.int32)
            seed = np.zeros((ch0, cw0), dtype=bool)
            seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
            seed |= erode4(m <= 10, 3)
            # Dùng ngưỡng 36 để tìm thân đặc căn chân/lề, nhưng chỉ xoá nền ngoài <= 14 để giữ nguyên quầng sáng mềm
            bg_clean = flood4(seed, m <= 14)
            cell_rgb[bg_clean] = 0

            fg_solid = ~flood4(seed, m <= 36)
            ys, xs = np.nonzero(fg_solid)
            if len(ys) == 0:
                ys, xs = np.nonzero(m > 16)
            if len(ys) == 0:
                crops[(r, c)] = np.zeros((40, 40, 3), dtype=np.uint8)
                continue
            # Mở rộng khung cắt 10 px quanh thân đặc để ôm trọn quầng sáng lửa / ánh trăng
            x0 = max(0, int(xs.min()) - 10)
            x1 = min(cw0, int(xs.max()) + 11)
            y0 = max(0, int(ys.min()) - 10)
            y1 = min(ch0, int(ys.max()) + 11)
            sub = cell_rgb[y0:y1, x0:x1].copy()
            crops[(r, c)] = sub
            max_w = max(max_w, x1 - x0)
            max_h = max(max_h, y1 - y0)

    scale = min(280.0 / max(1, max_w), 280.0 / max(1, max_h), 1.0)
    if dst_png is None:
        # Chỉ đo tỉ lệ (để các bậc của cùng một tướng dùng chung một tỉ lệ).
        return scale
    if fixed_scale is not None:
        scale = fixed_scale
    out_rgb = np.zeros((900, 1200, 3), dtype=np.uint8)

    for r in range(3):
        for c in range(4):
            sub = crops[(r, c)]
            nw = max(1, round(sub.shape[1] * scale))
            nh = max(1, round(sub.shape[0] * scale))
            arr = np.asarray(Image.fromarray(sub, "RGB").resize((nw, nh), Image.LANCZOS))

            solid_s = arr.max(axis=2) > 42
            ys_s, xs_s = np.nonzero(solid_s)
            if len(ys_s) == 0:
                continue
            y_bot = int(ys_s.max())
            y_top = int(ys_s.min())
            fig_h = max(1, y_bot - y_top + 1)
            lower_band = solid_s[y_bot - int(fig_h * 0.48) : y_bot + 1, :]
            dense_cols = np.where(lower_band.mean(axis=0) > 0.16)[0]
            if len(dense_cols) >= 10:
                body_cx = float((dense_cols.min() + dense_cols.max()) / 2.0)
            else:
                lxs = np.nonzero(lower_band.any(axis=0))[0]
                body_cx = float((lxs.min() + lxs.max()) / 2.0) if len(lxs) else nw / 2.0

            ox = round(target_anchor_x - body_cx)
            oy = ground_y - 1 - y_bot

            min_x, max_x = int(xs_s.min()), int(xs_s.max())
            min_y, max_y = int(ys_s.min()), int(ys_s.max())
            if ox + min_x < 10:
                ox = 10 - min_x
            if ox + max_x > 289:
                ox = 289 - max_x
            if oy + min_y < 10:
                oy = 10 - min_y
            if oy + max_y > 289:
                oy = 289 - max_y

            cell = np.zeros((300, 300, 3), dtype=np.uint8)
            cy0, cx0 = max(0, oy), max(0, ox)
            sy0, sx0 = max(0, -oy), max(0, -ox)
            ch_c = min(300 - cy0, nh - sy0)
            cw_c = min(300 - cx0, nw - sx0)
            cell[cy0 : cy0 + ch_c, cx0 : cx0 + cw_c] = arr[sy0 : sy0 + ch_c, sx0 : sx0 + cw_c]
            out_rgb[r * 300 : (r + 1) * 300, c * 300 : (c + 1) * 300] = cell

    dst_png.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(out_rgb, "RGB").save(dst_png, "PNG")
    print(f"  [base 4x3] {src_img.name} -> {dst_png.name} (scale={scale:.3f})", flush=True)
    return scale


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


def raw_file(raw: Path, stem: str) -> Path | None:
    """
    Tìm tranh Gemini trong `assets-src/<phe>/gemini/<stem>.(png|jpg|jpeg)`.
    Nếu chưa có trong `gemini/` (hoặc có bản mới hơn trong thư mục BRAIN của phiên tạo ảnh),
    tự động chép bản mới nhất từ BRAIN vào `assets-src/<phe>/gemini/<stem>.jpg` rồi trả về.
    """
    existing: Path | None = None
    for ext in (".png", ".jpg", ".jpeg"):
        cand = raw / f"{stem}{ext}"
        if cand.exists():
            existing = cand
            break

    if BRAIN.exists():
        matches = sorted(
            [*BRAIN.glob(f"{stem}_*.jpg"), *BRAIN.glob(f"{stem}_*.png"), *BRAIN.glob(f"{stem}.jpg"), *BRAIN.glob(f"{stem}.png")],
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if matches:
            newest = matches[0]
            if existing is None or newest.stat().st_mtime > existing.stat().st_mtime + 1.0:
                raw.mkdir(parents=True, exist_ok=True)
                dst = raw / f"{stem}{newest.suffix.lower()}"
                shutil.copy2(newest, dst)
                print(f"  [sync] {newest.name} -> {dst.relative_to(ROOT)}", flush=True)
                return dst

    return existing


def main() -> None:
    # Có thể chỉ định tướng: python tools/apply_redrawn_heroes.py diepham
    only = [a for a in sys.argv[1:] if a in RAW]
    for hero, raw in RAW.items():
        if only and hero not in only:
            continue
        heroes_dir = SRC / CIV[hero] / "heroes"
        ui_dir = SRC / CIV[hero] / "ui"
        # Diệp Phàm: mọi bậc và dạng biến hình dùng chung một tỉ lệ để thân người cao bằng nhau.
        shared: float | None = None
        if hero in SHARED_SCALE:
            stems = [f"{hero}_tier{t}_base_4x3" for t in range(FIRST_TIER[hero], 6)] + [f"{hero}_transform_4x3"]
            found = [f for f in (raw_file(raw, st) for st in stems) if f]
            if found:
                shared = min(pack_base_sheet(f, None, ANCHOR_X[hero]) for f in found)
        for t in range(FIRST_TIER[hero], 6):
            src = raw_file(raw, f"{hero}_tier{t}_base_4x3")
            if src:
                pack_base_sheet(src, heroes_dir / f"{hero}_tier{t}_base_4x3.png", target_anchor_x=ANCHOR_X[hero], fixed_scale=shared)
        src = raw_file(raw, f"{hero}_transform_4x3")
        if src:
            pack_base_sheet(src, heroes_dir / f"{hero}_transform_4x3.png", target_anchor_x=ANCHOR_X[hero], fixed_scale=shared)
        src = raw_file(raw, f"{hero}_skills_4x3")
        if src:
            pack_skills_sheet(src, heroes_dir / f"{hero}_skills_4x3.png")
        # Tấm kỹ năng riêng theo bậc (để lúc tung chiêu tướng giữ đúng trang phục của bậc đó).
        for t in (1, 2, 4, 5):
            src = raw_file(raw, f"{hero}_skills_t{t}_4x3")
            if src:
                pack_skills_sheet(src, heroes_dir / f"{hero}_skills_t{t}_4x3.png")
        # Tấm chiêu dạng Thánh Thể (Diệp Phàm).
        src = raw_file(raw, f"{hero}_saint_skills_4x3")
        if src:
            pack_skills_sheet(src, heroes_dir / f"{hero}_saint_skills_4x3.png")
        src = raw_file(raw, f"{hero}_portrait_1x1")
        if src:
            copy_clean_ui_image(src, ui_dir / f"{hero}_portrait_1x1.png", patch_watermark=True)
        src = raw_file(raw, f"{hero}_skill_icons_3x2")
        if src:
            copy_clean_ui_image(src, ui_dir / f"{hero}_skill_icons_3x2.png", patch_watermark=False)


if __name__ == "__main__":
    main()
