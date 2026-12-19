"""
Cắt tranh tướng Megumi, 6 thức thần và nền Ải Thu Phục (tranh Gemini, xem docs/TRANH_MEGUMI.md).

Đầu vào: assets-src/megumi/
- t1.png, t2.png, skills.png      Megumi 2 skin + động tác triệu hồi. Lưới 4×3, NỀN TRẮNG.
- <thức thần>_base.png, _extra.png  dogs, toad, nue, elephant, deer, mahoraga. Lưới 4×3, nền đen.
- mahoraga_combo.png               chuỗi 3 đòn đánh thường của Mahoraga. Lưới 4×3, nền đen.
- mahoraga_skills.png              3 chiêu của Mahoraga: hàng 1 Lao Húc, hàng 2 Dậm Đất, hàng 3 Phán Xét (3 khung).
- bg_taming_arena.png              nền trận Ải Thu Phục.

Đầu ra: public/assets/heroes/megumi/
- t1.webp, t2.webp, skills.webp    tấm 1200×900, ô 300×300, chân đặt tại (146, 286) như mọi tướng lưới 4×3.
- shiki/<mã>_<tấm>.webp            tấm 1200×900, ô 300×300, chân tại (150, 286); Nue bay nên giữ nguyên độ cao.
- portrait_main.webp, portrait_t1.webp, portrait_t2.webp  chân dung tạm cắt từ khung đứng chờ (chưa có tranh riêng).
- bg_taming_arena.webp             1376×768 như nền đấu trường, đã xoá dấu sao.
Ghi mục `megumi` vào src/config/sheetHeroes.json và src/config/megumiFrames.json (cỡ thân từng thức thần).

Ô cuối (hàng 3, cột 4) của mọi tấm để trống cho dấu sao: thay bằng khung đứng chờ đầu tiên, nên hoạt ảnh
3 khung tự trở về tư thế đứng.

Chạy trong thư mục repo:  npm run megumi
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_civ_packs as cp  # noqa: E402

ROOT = cp.ROOT
SRC = ROOT / "assets-src" / "megumi"
OUT = cp.PUB / "heroes" / "megumi"
FRAMES_PATH = ROOT / "src" / "config" / "megumiFrames.json"

CELL = 300
HERO_ANCHOR = (146.0, 286.0)
SHIKI_ANCHOR = (150.0, 286.0)
# Thu vào từ mép mỗi ô nguồn để bỏ đường kẻ lưới Gemini vẽ trên vạch chia.
INSET = 6
SHIKI = ["dogs", "toad", "nue", "elephant", "deer", "mahoraga"]
FLYING = {"nue"}


def save_webp(arr: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, "RGBA").save(path, "WEBP", quality=90, method=4, alpha_quality=92)


def src_cells(arr: np.ndarray) -> list[np.ndarray]:
    """12 ô của lưới 4×3, bỏ INSET px sát vạch chia."""
    h, w = arr.shape[:2]
    out = []
    for r in range(3):
        for c in range(4):
            y0, y1 = round(r * h / 3), round((r + 1) * h / 3)
            x0, x1 = round(c * w / 4), round((c + 1) * w / 4)
            out.append(arr[y0 + INSET : y1 - INSET, x0 + INSET : x1 - INSET].copy())
    return out


def key_white_cell(rgb: np.ndarray) -> np.ndarray:
    """
    Tách nền trắng của một ô. Nền là vùng sáng, ít màu, nối với mép ô. Trong vùng nền, điểm xám
    (bóng dưới chân, khói mờ, viền khử răng cưa) thành màu tối bán trong suốt theo độ tối, nên bóng và khói
    vẫn còn mà không có viền trắng. Vùng trắng bên trong thân (mắt, ánh sáng) không nối với mép nên giữ nguyên.
    """
    h, w = rgb.shape[:2]
    f = rgb.astype(np.int32)
    mn = f.min(axis=2)
    mx = f.max(axis=2)
    neutral = (mx - mn) < 40
    allowed = (mn >= 150) & neutral
    seed = np.zeros((h, w), dtype=bool)
    seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
    # Khoảng trắng kín giữa hai chân (bị bóng dưới đất bao quanh) không nối với mép: mảng trắng tinh đủ lớn
    # cũng là nền. Lòng trắng mắt nhỏ hơn nhiều nên vẫn giữ.
    pure = (mn >= 238) & neutral
    lab, n = cp.label_cc(pure)
    if n:
        sizes = np.bincount(lab.ravel())
        big = np.nonzero(sizes >= 150)[0]
        big = big[big != 0]
        seed |= np.isin(lab, big)
    bg = cp.flood4(seed, allowed)
    # Nới vùng nền 1 px để ăn hết viền sáng sát nét vẽ.
    bg_soft = cp.dilate(bg, 1) & (mn >= 120) & neutral
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., :3] = rgb
    out[..., 3] = 255
    # Độ đục theo độ tối so với trắng: 250 → 0, 120 → ~1.
    a = np.clip((250.0 - mn) / 130.0, 0.0, 1.0)
    shade = np.array([28, 26, 40], dtype=np.float32)
    sel = bg | bg_soft
    out[..., 3] = np.where(sel, np.round(a * 255), 255).astype(np.uint8)
    for ch in range(3):
        out[..., ch] = np.where(sel, shade[ch], out[..., ch]).astype(np.uint8)
    out[out[..., 3] < 8] = 0
    return out


def key_black_cell(rgb: np.ndarray) -> np.ndarray:
    """Tách nền đen của một ô bằng bộ tách nền chung (giữ quầng sáng mờ, không làm thủng lông đen)."""
    return cp.key_black_sheet(rgb, 1, 1, hard=12, soft=22, pit_r=2, edge_fade=10)


def solid_box(rgba: np.ndarray, thr: int = 200) -> tuple[int, int, int, int] | None:
    ys, xs = np.nonzero(rgba[..., 3] >= thr)
    if len(ys) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def any_box(rgba: np.ndarray) -> tuple[int, int, int, int] | None:
    return solid_box(rgba, 24)


def body_center_x(rgba: np.ndarray) -> float:
    """Tâm ngang của nửa dưới thân đặc (chân), không tính hiệu ứng bay ra trước."""
    solid = rgba[..., 3] >= 200
    ys = np.nonzero(solid.any(axis=1))[0]
    if len(ys) == 0:
        return rgba.shape[1] / 2
    top, bot = int(ys.min()), int(ys.max())
    band = solid[bot - int((bot - top) * 0.45) : bot + 1]
    cols = np.nonzero(band.mean(axis=0) > 0.18)[0]
    if len(cols) < 6:
        cols = np.nonzero(band.any(axis=0))[0]
    return float((cols.min() + cols.max()) / 2) if len(cols) else rgba.shape[1] / 2


def pack(cells: list[np.ndarray], scale: float, anchor: tuple[float, float], keep_y: bool, ref_cell: np.ndarray) -> np.ndarray:
    """
    Đặt 12 ô đã tách nền vào tấm 1200×900. Mỗi ô: thu theo `scale`, chân (đáy thân đặc) về anchor.
    keep_y: giữ nguyên độ cao như tranh gốc (vật bay), chỉ căn ngang.
    Ô cuối thay bằng ref_cell (khung đứng chờ đầu tiên).
    """
    sheet = np.zeros((CELL * 3, CELL * 4, 4), dtype=np.uint8)
    ax, ay = anchor
    src_h = ref_cell.shape[0]
    for i, cell in enumerate(cells[:11] + [ref_cell]):
        r, c = divmod(i, 4)
        nw, nh = max(1, round(cell.shape[1] * scale)), max(1, round(cell.shape[0] * scale))
        im = np.asarray(Image.fromarray(cell, "RGBA").resize((nw, nh), Image.LANCZOS))
        box = solid_box(im) or any_box(im)
        if box is None:
            continue
        cx = body_center_x(im)
        ox = round(ax - cx)
        if keep_y:
            # Mặt đất của tranh gốc ở khoảng 90% chiều cao ô: đưa về ay.
            oy = round(ay - src_h * 0.9 * scale)
        else:
            oy = round(ay - 1 - box[3])
        full = any_box(im)
        if full:
            # Không cho tràn khỏi ô: dịch vào trong, phần vẫn thừa thì bị cắt (đã mờ dần ở mép).
            if ox + full[0] < 4:
                ox = min(4 - full[0], ox + 40)
            if ox + full[2] > CELL - 5:
                ox = max(CELL - 5 - full[2], ox - 40)
            if oy + full[1] < 4:
                oy = 4 - full[1]
        dst = sheet[r * CELL : (r + 1) * CELL, c * CELL : (c + 1) * CELL]
        y0, x0 = max(0, oy), max(0, ox)
        sy0, sx0 = y0 - oy, x0 - ox
        hh, ww = min(CELL - y0, nh - sy0), min(CELL - x0, nw - sx0)
        if hh > 0 and ww > 0:
            dst[y0 : y0 + hh, x0 : x0 + ww] = im[sy0 : sy0 + hh, sx0 : sx0 + ww]
    # Mờ dần 8 px sát mép ô để phần bị cắt không thành vết thẳng.
    yy = np.arange(CELL, dtype=np.float32)[:, None]
    xx = np.arange(CELL, dtype=np.float32)[None, :]
    d = np.minimum(np.minimum(yy, CELL - 1 - yy), np.minimum(xx, CELL - 1 - xx))
    fade = np.tile(np.clip(d / 8.0, 0, 1), (3, 4))
    sheet[..., 3] = np.round(sheet[..., 3] * fade).astype(np.uint8)
    return sheet


def fit_scale(sheets: list[list[np.ndarray]], target: float) -> float:
    """Tỉ lệ chung để thân đặc cao nhất (bỏ hiệu ứng) vừa `target` px."""
    tallest = 1
    widest = 1
    for cells in sheets:
        for cell in cells[:11]:
            b = solid_box(cell)
            if b:
                tallest = max(tallest, b[3] - b[1] + 1)
                widest = max(widest, b[2] - b[0] + 1)
    return min(target / tallest, 280.0 / widest)


def ref_height(sheet: np.ndarray) -> float:
    b = solid_box(sheet[0:CELL, 0:CELL])
    return float(b[3] - b[1] + 1) if b else 250.0


def soften_ground(rgba: np.ndarray) -> np.ndarray:
    """Khung Dậm Đất có mảng đất nứt vuông kín đáy ô: giữ vùng bầu dục quanh chân, mờ dần ra ngoài
    để thành vết nứt tròn mềm thay vì cạnh vuông."""
    h, w = rgba.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * 0.5, h * 0.80
    d = np.sqrt(((xx - cx) / (w * 0.36)) ** 2 + ((yy - cy) / (h * 0.24)) ** 2)
    fade = np.clip((1.3 - d) / 0.35, 0.0, 1.0)
    band = np.clip((yy - h * 0.55) / (h * 0.1), 0.0, 1.0)  # thân phía trên giữ nguyên
    keep = 1.0 - band * (1.0 - fade)
    out = rgba.copy()
    out[..., 3] = (out[..., 3].astype(np.float32) * keep).astype(np.uint8)
    return out


def load(name: str) -> np.ndarray | None:
    for ext in (".png", ".webp", ".jpg"):
        p = SRC / f"{name}{ext}"
        if p.exists():
            return np.asarray(Image.open(p).convert("RGB"))
    return None


def remove_star(rgb: np.ndarray) -> np.ndarray:
    """Xoá dấu sao Gemini ở góc dưới phải bằng cách làm mờ vùng sáng xám nhạt trong góc."""
    arr = rgb.copy()
    h, w = arr.shape[:2]
    y0, x0 = int(h * 0.86), int(w * 0.90)
    zone = arr[y0:, x0:]
    mx = zone.max(axis=2).astype(np.int32)
    mn = zone.min(axis=2).astype(np.int32)
    star = (mx > 120) & ((mx - mn) < 30)
    star = cp.dilate(star, 3)
    blurred = np.asarray(Image.fromarray(zone).filter(ImageFilter.GaussianBlur(14)))
    # Làm mờ hai lượt: lượt sau lấy nền đã sạch hơn.
    zone[star] = blurred[star]
    blurred = np.asarray(Image.fromarray(zone).filter(ImageFilter.GaussianBlur(10)))
    zone[star] = blurred[star]
    return arr


def portrait(sheet: np.ndarray) -> Image.Image:
    """Chân dung tạm 256×256: đầu và vai từ khung đứng chờ đầu tiên, trên nền xanh tím tối."""
    cell = sheet[0:CELL, 0:CELL]
    b = solid_box(cell)
    if not b:
        return Image.new("RGBA", (256, 256), (20, 22, 40, 255))
    x0, y0, x1, y1 = b
    side = int((y1 - y0) * 0.52)
    cx = (x0 + x1) // 2
    crop = Image.fromarray(cell, "RGBA").crop((cx - side // 2, y0 - 6, cx - side // 2 + side, y0 - 6 + side))
    bg = Image.new("RGBA", crop.size, (24, 26, 48, 255))
    bg.alpha_composite(crop)
    return bg.resize((256, 256), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # --- Megumi (nền trắng) ---
    hero_cells = {}
    for name in ("t1", "t2", "skills"):
        rgb = load(name)
        if rgb is None:
            raise SystemExit(f"Thiếu assets-src/megumi/{name}.png")
        hero_cells[name] = [key_white_cell(c) for c in src_cells(rgb)]
    scale = fit_scale([hero_cells["t1"], hero_cells["t2"]], 262.0)
    meta: dict = {"tiers": {}, "skills": {}}
    sheets = {}
    for name, cells in hero_cells.items():
        ref = hero_cells["t1" if name == "skills" else name][0]
        sheets[name] = pack(cells, scale, HERO_ANCHOR, False, ref)
        save_webp(sheets[name], OUT / f"{name}.webp")
        print(f"  megumi/{name}.webp", flush=True)
    anchor = {"fw": CELL, "fh": CELL, "anchorX": HERO_ANCHOR[0], "anchorY": HERO_ANCHOR[1]}
    for t in range(1, 6):
        src = "t1" if t <= 3 else "t2"
        meta["tiers"][str(t)] = dict(anchor, refHeight=round(ref_height(sheets[src]), 1))
    meta["skills"] = dict(anchor, refHeight=meta["tiers"]["1"]["refHeight"])
    portrait(sheets["t1"]).save(OUT / "portrait_t1.webp", "WEBP", quality=90)
    portrait(sheets["t2"]).save(OUT / "portrait_t2.webp", "WEBP", quality=90)
    portrait(sheets["t1"]).save(OUT / "portrait_main.webp", "WEBP", quality=90)
    print("  megumi/portrait_*.webp (tạm)", flush=True)

    all_meta = json.loads(cp.HERO_META_PATH.read_text(encoding="utf-8"))
    all_meta["megumi"] = meta
    cp.HERO_META_PATH.write_text(json.dumps(all_meta, indent=2, ensure_ascii=False), encoding="utf-8")

    # --- Thức thần (nền đen) ---
    frames: dict = {}
    for sid in SHIKI:
        parts = ["base", "extra"] + (["combo", "skills"] if sid == "mahoraga" else [])
        cells = {}
        for p in parts:
            rgb = load(f"{sid}_{p}")
            if rgb is None:
                if p == "skills":
                    print(f"  (chưa có {sid}_skills: chiêu Mahoraga tạm dùng tấm combo)", flush=True)
                    continue
                raise SystemExit(f"Thiếu assets-src/megumi/{sid}_{p}.png")
            cells[p] = [key_black_cell(c) for c in src_cells(rgb)]
            if sid == "mahoraga" and p == "skills":
                # Ô 6, 7: giáng xuống và quỳ dậy của Dậm Đất, có nền đất nứt.
                for i in (6, 7):
                    cells[p][i] = soften_ground(cells[p][i])
        sc = fit_scale([cells["base"]], 250.0)
        idle = cells["base"][0]
        for p, cl in cells.items():
            ref = cl[0] if p == "combo" else idle
            psc = sc
            if p == "skills":
                # Tấm chiêu vẽ Mahoraga nhỏ hơn tấm thường (khoảng 85%): phóng theo khung đứng thu thế (ô 3)
                # để thân cao bằng khung đứng chờ, không co lại mỗi khi ra chiêu.
                hb, hs = solid_box(idle), solid_box(cl[3])
                if hb and hs:
                    psc = sc * (hb[3] - hb[1] + 1) / (hs[3] - hs[1] + 1)
            sheet = pack(cl, psc, SHIKI_ANCHOR, sid in FLYING, ref)
            save_webp(sheet, OUT / "shiki" / f"{sid}_{p}.webp")
            if p == "base":
                frames[sid] = {
                    "fw": CELL,
                    "fh": CELL,
                    "anchorX": SHIKI_ANCHOR[0],
                    "anchorY": SHIKI_ANCHOR[1],
                    "refHeight": round(ref_height(sheet), 1),
                    "sheets": sorted(cells.keys()),
                }
        print(f"  megumi/shiki/{sid}_*.webp ({', '.join(cells)})", flush=True)
    FRAMES_PATH.write_text(json.dumps(frames, indent=2, ensure_ascii=False), encoding="utf-8")

    # --- Nền Ải Thu Phục ---
    bg = load("bg_taming_arena")
    if bg is not None:
        im = Image.fromarray(remove_star(bg), "RGB").resize((1376, 768), Image.LANCZOS)
        im.save(OUT / "bg_taming_arena.webp", "WEBP", quality=88, method=4)
        print("  megumi/bg_taming_arena.webp", flush=True)
    print("Xong.", flush=True)


ICON = 128


def make_icon(sheet_path: Path, frame: int, upper: float) -> Image.Image:
    """Biểu tượng tạm: cắt một khung (phần trên `upper` của hình) đặt lên nền tròn tối viền tím."""
    im = Image.open(sheet_path).convert("RGBA")
    cols = im.width // CELL
    cx, cy = (frame % cols) * CELL, (frame // cols) * CELL
    cell = im.crop((cx, cy, cx + CELL, cy + CELL))
    box = cell.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox()
    if box:
        x0, y0, x1, y1 = box
        y1 = y0 + max(20, int((y1 - y0) * upper))
        side = max(x1 - x0, y1 - y0)
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        cell = cell.crop((int(mx - side / 2), int(my - side / 2), int(mx + side / 2), int(my + side / 2)))
    art = cell.resize((ICON - 16, ICON - 16), Image.LANCZOS)
    yy, xx = np.mgrid[0:ICON, 0:ICON]
    r = np.hypot(xx - ICON / 2 + 0.5, yy - ICON / 2 + 0.5) / (ICON / 2)
    bg = np.zeros((ICON, ICON, 4), np.uint8)
    k = np.clip(1 - r, 0, 1)
    bg[..., 0] = (18 + 40 * k).astype(np.uint8)
    bg[..., 1] = (14 + 22 * k).astype(np.uint8)
    bg[..., 2] = (34 + 70 * k).astype(np.uint8)
    bg[..., 3] = np.where(r <= 1, 255, 0).astype(np.uint8)
    rim = (r > 0.9) & (r <= 1)
    bg[rim] = (155, 123, 255, 255)
    out = Image.fromarray(bg, "RGBA")
    out.alpha_composite(art, (8, 8))
    mask = Image.fromarray(np.where(r <= 0.9, 255, 0).astype(np.uint8), "L")
    inner = Image.fromarray(bg, "RGBA")
    inner.paste(out, (0, 0), mask)
    return inner


def icons() -> None:
    """Biểu tượng kỹ năng tạm (chưa có tranh biểu tượng riêng), cắt từ tấm đã xuất."""
    plan = [
        ("icon_basic.webp", OUT / "t1.webp", 10, 0.7),
        ("icon_summon.webp", OUT / "skills.webp", 1, 0.7),
        ("icon_command.webp", OUT / "skills.webp", 5, 0.7),
        ("icon_grand.webp", OUT / "skills.webp", 9, 0.7),
        ("icon_channel.webp", OUT / "skills.webp", 8, 0.7),
        ("icon_totality.webp", OUT / "shiki" / "dogs_base.webp", 0, 1.0),
        # Mahoraga khi người chơi điều khiển: nút nắm quyền và 3 chiêu.
        ("icon_mahoraga.webp", OUT / "shiki" / "mahoraga_base.webp", 0, 0.45),
        ("icon_mahoraga_rush.webp", OUT / "shiki" / "mahoraga_skills.webp", 2, 0.8),
        ("icon_mahoraga_slam.webp", OUT / "shiki" / "mahoraga_skills.webp", 6, 0.9),
        ("icon_mahoraga_judgement.webp", OUT / "shiki" / "mahoraga_skills.webp", 9, 0.7),
    ]
    for name, src, frame, upper in plan:
        if not src.exists():
            continue
        make_icon(src, frame, upper).save(OUT / name, "WEBP", quality=90, method=4)
        print(f"  megumi/{name}", flush=True)


if __name__ == "__main__":
    import sys

    if "--icons" in sys.argv:
        icons()
    else:
        main()
        icons()
