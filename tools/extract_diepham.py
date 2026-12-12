"""
Cắt bộ tài nguyên nền văn minh Hoang Cổ và tướng Diệp Phàm (tranh Gemini nền đen).

Đầu vào (đã chuẩn hoá bằng `python tools/apply_redrawn_heroes.py diepham`):
- assets-src/hoangco/heroes/diepham_tier1..5_base_4x3.png   5 bậc: đứng chờ, chạy, đánh thường
- assets-src/hoangco/heroes/diepham_transform_4x3.png        dạng Hiển Hóa (biến hình): đứng, chạy, đánh
- assets-src/hoangco/heroes/diepham_skills_4x3.png           Hành Tự Bí, Lục Đạo Luân Hồi Quyền, Hiển Hóa
- assets-src/hoangco/ui/diepham_portraits_3x2.png            chân dung 5 bậc vẽ riêng (ô 6 để trống)
- assets-src/hoangco/ui/diepham_skill_icons_3x2.png          6 biểu tượng kỹ năng
- assets-src/hoangco/vfx/vfx_diepham_dash_4x4.png            vệt lướt Hành Tự Bí
- assets-src/hoangco/vfx/vfx_diepham_wheel_4x4.png           luân bàn Lục Đạo Luân Hồi Quyền
- assets-src/hoangco/vfx/vfx_diepham_awaken_4x4.png          cảnh biến hình Hiển Hóa (bóng thánh nhân, sóng vàng)
- assets-src/hoangco/heroes/diepham_saint_skills_4x3.png     chiêu dạng Thánh Thể (dậm hố vàng, gọi quyền, trở về)
- assets-src/hoangco/ui/diepham_saint_icons_3x1.png          3 biểu tượng chiêu dạng Thánh Thể
- assets-src/hoangco/vfx/vfx_diepham_crater_4x4.png          hố vàng Thánh Hư Đạp Bộ
- assets-src/hoangco/vfx/vfx_diepham_fist_4x4.png            nắm đấm vàng khổng lồ rơi (6 khung rơi, 10 khung chạm đất)
- assets-src/hoangco/buildings/hoangco_townhall_5tiers_3x2.png  Nhà chính 5 bậc
- assets-src/hoangco/troops/hoangco_<lính>_4x3.png           4 loại lính

Đầu ra: public/assets/heroes/diepham/*, public/assets/buildings/hoangco_townhall_t*.webp,
public/assets/army/troop_16..19.webp, và các mục `diepham` trong sheetHeroes.json,
`hoangco_townhall_t*` trong spriteMeta.json, `16..19` trong armyFrames.json.

Chạy trong thư mục `Mythic-Empires/`:
    python tools/apply_redrawn_heroes.py diepham
    python tools/extract_diepham.py
hoặc: npm run diepham
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import apply_redrawn_heroes as arh  # noqa: E402
import extract_civ_packs as cp  # noqa: E402

ROOT = cp.ROOT
SRC = ROOT / "assets-src" / "hoangco"
PUB = cp.PUB
HERO_DIR = PUB / "heroes" / "diepham"

# Màu nền chân dung và biểu tượng: nâu đồng tối, quầng vàng.
BG_TOP = (40, 26, 10)
BG_BOT = (14, 9, 4)
GOLD = (240, 176, 64)

ANCHOR = {"fw": 300, "fh": 300, "anchorX": 146.0, "anchorY": 286.0}


def save_webp(arr: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, "RGBA").save(path, "WEBP", quality=90, method=4, alpha_quality=92)


def glow_unpremul(sheet: np.ndarray, lim: float = 150.0) -> np.ndarray:
    """
    Quầng sáng vàng vẽ trên nền đen bị giữ lại thành vệt nâu tối đục. Điểm tối có màu vàng ấm rõ
    (không phải tóc đen hay nét viền xám) được đổi thành ánh sáng vàng bán trong suốt: độ đục theo độ sáng.
    """
    out = sheet.astype(np.float32)
    r, g, b, a = out[..., 0], out[..., 1], out[..., 2], out[..., 3]
    m = np.maximum(np.maximum(r, g), b)
    warm = (r >= g) & (g >= b * 0.9) & (b <= r * 0.62) & (r - b > 18)
    sat = (r - b) / np.maximum(m, 1.0)
    sel = warm & (m < lim) & (a > 0) & (sat > 0.5)
    k = np.where(sel, np.clip(m / lim, 0.0, 1.0), 1.0)
    for ch in range(3):
        out[..., ch] = np.where(sel, np.clip(out[..., ch] / np.maximum(k, 1e-3), 0, 255), out[..., ch])
    out[..., 3] = np.where(sel, a * k, a)
    return np.round(out).astype(np.uint8)


def key_sheet(path: Path, edge_fade: int = 6, star_box: tuple[int, int, int, int] | None = None) -> np.ndarray:
    """
    Tách nền đen của tấm 4×3 Diệp Phàm. Ngưỡng nền thấp (soft=20) để tóc và áo đen không bị tách thành xám;
    hard=12, pit_r=2 để bắt cả những hốc nền đen nhỏ bị quầng sáng bao quanh. star_box: vùng (x0, y0, x1, y1)
    trên ảnh gốc cần xoá dấu sao của Gemini.
    """
    rgb = np.array(Image.open(path).convert("RGB"))
    if star_box:
        x0, y0, x1, y1 = star_box
        rgb[y0:y1, x0:x1] = 0
    keyed = cp.key_black_sheet(rgb, 4, 3, hard=12, soft=20, pit_r=2, edge_fade=edge_fade)
    return glow_unpremul(cp.regrid_sheet(keyed, 4, 3))


def shrink_cells(sheet: np.ndarray, k: float) -> np.ndarray:
    """Thu nhỏ từng ô 300×300 quanh điểm chân (anchorX, anchorY) để tấm kỹ năng cùng cỡ thân với tấm bậc."""
    out = np.zeros_like(sheet)
    ax, ay = ANCHOR["anchorX"], ANCHOR["anchorY"]
    n = round(300 * k)
    for r in range(3):
        for c in range(4):
            cell = Image.fromarray(sheet[r * 300 : (r + 1) * 300, c * 300 : (c + 1) * 300], "RGBA")
            sm = np.asarray(cell.resize((n, n), Image.LANCZOS))
            ox, oy = round(ax - ax * k), round(ay - ay * k)
            out[r * 300 + oy : r * 300 + oy + n, c * 300 + ox : c * 300 + ox + n] = sm
    return out


def ref_height(sheet: np.ndarray) -> float:
    """Chiều cao thân ở khung đứng chờ đầu tiên (chỉ phần đặc, bỏ quầng sáng mờ)."""
    a = sheet[0:300, 0:300, 3] > 200
    ys = np.nonzero(a.any(axis=1))[0]
    return float(ys.max() - ys.min() + 1) if len(ys) else 250.0


def clean_vfx(path: Path) -> np.ndarray:
    """
    VFX nền đen vẽ bằng SCREEN/ADD: ép nền xám tối về đen tuyệt đối (tránh lộ ô vuông mờ),
    làm mờ dần 20 px sát mép mỗi ô 256 và xoá dấu sao góc phải dưới.
    """
    rgb = np.asarray(Image.open(path).convert("RGB").resize((1024, 1024), Image.LANCZOS)).astype(np.float32)
    rgb = np.clip((rgb - 22.0) * (255.0 / 233.0), 0, 255)
    yy = np.arange(256, dtype=np.float32)[:, None]
    xx = np.arange(256, dtype=np.float32)[None, :]
    d = np.minimum(np.minimum(yy, 255 - yy), np.minimum(xx, 255 - xx))
    fade = np.clip(d / 20.0, 0.0, 1.0)
    rgb *= np.tile(fade, (4, 4))[..., None]
    rgb[1024 - 60 :, 1024 - 60 :] = 0
    return np.round(rgb).astype(np.uint8)


def square_icon(sheet: np.ndarray, i: int, n: int = 3) -> np.ndarray:
    """Cắt biểu tượng thứ i trong một hàng n ô: tìm khung sáng (bỏ nền đen), lấy hình vuông, bỏ 4% mép."""
    h, w = sheet.shape[:2]
    x0, x1 = round(i * w / n), round((i + 1) * w / n)
    cell = sheet[:, x0:x1]
    lit = cell.max(axis=2) > 40
    ys, xs = np.where(lit)
    if len(ys) == 0:
        raise SystemExit(f"Ô biểu tượng {i} trống")
    # Bỏ dấu sao góc dưới phải của Gemini: chỉ lấy hàng/cột có đủ điểm sáng.
    rows = np.where(lit.sum(axis=1) > cell.shape[1] * 0.25)[0]
    cols = np.where(lit.sum(axis=0) > cell.shape[0] * 0.15)[0]
    ya, yb, xa, xb = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    side = min(yb - ya, xb - xa)
    cy, cx = (ya + yb) // 2, (xa + xb) // 2
    sq = cell[cy - side // 2 : cy - side // 2 + side, cx - side // 2 : cx - side // 2 + side]
    m = int(side * 0.04)
    return sq[m : side - m, m : side - m]


def extract_hero() -> None:
    heroes = SRC / "heroes"
    meta: dict = {"tiers": {}, "skills": {}, "transform": {}}
    frame0: dict[int, np.ndarray] = {}
    for t in range(1, 6):
        # Mép ô mờ dần 22 px để quầng nổ cú đấm thứ 3 chạm mép ô không bị cắt thẳng.
        sheet = key_sheet(heroes / f"diepham_tier{t}_base_4x3.png", edge_fade=22)
        save_webp(sheet, HERO_DIR / f"t{t}.webp")
        m = dict(ANCHOR, refHeight=round(ref_height(sheet), 1))
        meta["tiers"][str(t)] = m
        frame0[t] = sheet[0:300, 0:300].copy()
        print(f"  diepham/t{t}.webp refH={m['refHeight']}", flush=True)

    tf_p = heroes / "diepham_transform_4x3.png"
    if tf_p.exists():
        tf = key_sheet(tf_p, edge_fade=22)
        save_webp(tf, HERO_DIR / "tf.webp")
        meta["transform"] = dict(ANCHOR, refHeight=round(ref_height(tf), 1))
        print(f"  diepham/tf.webp refH={meta['transform']['refHeight']}", flush=True)
    else:
        meta["transform"] = dict(meta["tiers"]["3"])

    sk_p = heroes / "diepham_skills_4x3.png"
    if sk_p.exists():
        # Mép ô làm mờ rộng hơn để quầng nổ khung 11 không thành khối vuông;
        # thu nhỏ theo tỉ lệ tấm bậc (Gemini vẽ tấm kỹ năng to hơn một chút).
        sk = shrink_cells(key_sheet(sk_p, edge_fade=36), 0.93)
        save_webp(sk, HERO_DIR / "skills.webp")
        for t in (1, 2, 4, 5):
            # Mỗi bậc có tấm kỹ năng riêng vẽ cùng tư thế nhưng đúng trang phục bậc đó.
            tp = heroes / f"diepham_skills_t{t}_4x3.png"
            if not tp.exists():
                raise SystemExit(f"Thiếu {tp.name}: chiêu của bậc {t} sẽ hiện sai trang phục")
            save_webp(shrink_cells(key_sheet(tp, edge_fade=36), 0.93), HERO_DIR / f"skills_t{t}.webp")
        meta["skills"] = dict(ANCHOR, refHeight=meta["tiers"]["3"]["refHeight"])
        print("  diepham/skills.webp, skills_t1,2,4,5.webp (mỗi bậc một tấm)", flush=True)
        # Bộ chiêu dạng Thánh Thể: Thánh Hư Đạp Bộ, Lục Đạo Thánh Quyền Lâm, trở về hình người.
        ss_p = heroes / "diepham_saint_skills_4x3.png"
        if not ss_p.exists():
            raise SystemExit(f"Thiếu {ss_p.name}: dạng Thánh Thể không có tranh tung chiêu")
        save_webp(shrink_cells(key_sheet(ss_p, edge_fade=36, star_box=(1124, 822, 1156, 857)), 0.93), HERO_DIR / "saint_skills.webp")
        print("  diepham/saint_skills.webp", flush=True)
    else:
        meta["skills"] = dict(meta["tiers"]["3"])

    # Chân dung 5 bậc vẽ riêng (lưới 3×2, ô 6 trống); chân dung chính dùng bậc 5.
    pt = np.asarray(Image.open(SRC / "ui" / "diepham_portraits_3x2.png").convert("RGB"))
    ph_, pw_ = pt.shape[:2]
    for t in range(1, 6):
        r, c = divmod(t - 1, 3)
        x0, x1 = round(c * pw_ / 3), round((c + 1) * pw_ / 3)
        y0, y1 = round(r * ph_ / 2), round((r + 1) * ph_ / 2)
        cell = pt[y0:y1, x0:x1]
        # Bỏ 2% mép để mất khe đen giữa các ô.
        my, mx = int(cell.shape[0] * 0.02), int(cell.shape[1] * 0.02)
        cell = cell[my : cell.shape[0] - my, mx : cell.shape[1] - mx]
        side = min(cell.shape[:2])
        oy, ox = (cell.shape[0] - side) // 2, (cell.shape[1] - side) // 2
        im = Image.fromarray(cell[oy : oy + side, ox : ox + side], "RGB").resize((256, 256), Image.LANCZOS)
        im.save(HERO_DIR / f"portrait_t{t}.webp", "WEBP", quality=90, method=4)
        if t == 5:
            im.save(HERO_DIR / "portrait_main.webp", "WEBP", quality=90, method=4)
    print("  diepham/portrait_t1..5.webp, portrait_main.webp", flush=True)

    # 6 biểu tượng kỹ năng, theo thứ tự ô 3×2: trái sang phải, trên xuống dưới.
    icon_names = ["thanhthequyen", "hanhtubi", "khihuyet", "lucdao", "kimhuyet", "hienhoa"]
    ic_p = SRC / "ui" / "diepham_skill_icons_3x2.png"
    if True:
        ic = np.asarray(Image.open(ic_p).convert("RGB"))
        h, w = ic.shape[:2]
        for i, name in enumerate(icon_names):
            r, c = divmod(i, 3)
            x0, x1 = round(c * w / 3), round((c + 1) * w / 3)
            y0, y1 = round(r * h / 2), round((r + 1) * h / 2)
            cell = ic[y0:y1, x0:x1]
            # Cắt bớt 6% mép để bỏ đường viền ô và dấu sao.
            ph, pw = int(cell.shape[0] * 0.06), int(cell.shape[1] * 0.06)
            cell = cell[ph : cell.shape[0] - ph, pw : cell.shape[1] - pw]
            side = min(cell.shape[:2])
            oy, ox = (cell.shape[0] - side) // 2, (cell.shape[1] - side) // 2
            Image.fromarray(cell[oy : oy + side, ox : ox + side], "RGB").resize((160, 160), Image.LANCZOS).save(
                HERO_DIR / f"skill_{name}.webp", "WEBP", quality=90
            )
        print("  diepham/skill_*.webp từ tấm biểu tượng", flush=True)
    # 3 biểu tượng chiêu dạng Thánh Thể (một hàng 3 ô).
    sic_p = SRC / "ui" / "diepham_saint_icons_3x1.png"
    if not sic_p.exists():
        raise SystemExit(f"Thiếu {sic_p.name}")
    sic = np.asarray(Image.open(sic_p).convert("RGB"))
    for i, name in enumerate(["thanhhu", "quyenlam", "hoihinh"]):
        Image.fromarray(square_icon(sic, i), "RGB").resize((160, 160), Image.LANCZOS).save(HERO_DIR / f"skill_{name}.webp", "WEBP", quality=90)
    print("  diepham/skill_thanhhu, quyenlam, hoihinh.webp", flush=True)
    for name in ("dash", "wheel", "awaken", "crater", "fist"):
        src_name, dst_name = f"vfx_diepham_{name}_4x4.png", f"vfx_{name}.webp"
        p = SRC / "vfx" / src_name
        Image.fromarray(clean_vfx(p), "RGB").save(HERO_DIR / dst_name, "WEBP", quality=90, method=4)
        print(f"  diepham/{dst_name}", flush=True)

    all_meta = json.loads(cp.HERO_META_PATH.read_text(encoding="utf-8"))
    all_meta["diepham"] = meta
    cp.HERO_META_PATH.write_text(json.dumps(all_meta, indent=2, ensure_ascii=False), encoding="utf-8")


TOWNHALL_SLOTS = [
    # Khung thô của 5 bậc trong lưới 3×2 (tỉ lệ theo bề ngang, bề cao ảnh).
    (0.00, 0.00, 0.34, 0.47),
    (0.33, 0.00, 0.67, 0.47),
    (0.66, 0.00, 1.00, 0.47),
    (0.00, 0.46, 0.35, 1.00),
    (0.34, 0.46, 0.72, 0.97),
]


def extract_townhall() -> None:
    """Cắt Nhà chính 5 bậc, tách nền đen và đo đỉnh dưới nền thoi giống Nhà chính Tam Quốc, Nguyệt Tộc."""
    out_dir = PUB / "buildings"
    meta = json.loads(cp.SPRITE_META_PATH.read_text(encoding="utf-8"))
    rgb = np.asarray(Image.open(SRC / "buildings" / "hoangco_townhall_5tiers_3x2.png").convert("RGB"))
    h, w = rgb.shape[:2]
    for tier, (fx0, fy0, fx1, fy1) in enumerate(TOWNHALL_SLOTS, start=1):
        sx0, sy0, sx1, sy1 = round(fx0 * w), round(fy0 * h), round(fx1 * w), round(fy1 * h)
        sub = rgb[sy0:sy1, sx0:sx1].copy()
        sh, sw = sub.shape[:2]
        m = sub.max(axis=2).astype(np.int32)
        seed = np.zeros((sh, sw), dtype=bool)
        seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
        seed |= cp.erode4(m <= 6, 4)
        bg = cp.flood4(seed, m < 30)
        rgba = cp.unpremul_matte(sub, bg, hard=8, soft_edge=68)

        # Giữ khối chính và mảnh sát nó (đá bay, mây), bỏ mảnh dính mép ô của bậc bên cạnh.
        solid = rgba[..., 3] > 20
        lab, n = cp.label_cc(solid)
        counts = [(lab == i).sum() for i in range(1, n + 1)]
        main_id = 1 + int(np.argmax(counts))
        keep = lab == main_id
        near = cp.dilate(keep, 24)
        for i in range(1, n + 1):
            comp = lab == i
            touches = bool(comp[:, 0].any() or comp[:, -1].any() or comp[0, :].any() or comp[-1, :].any())
            if i != main_id and not touches and (comp & near).any() and comp.sum() >= 25:
                keep |= comp
        rgba[~cp.dilate(keep, 2)] = 0

        ys, xs = np.nonzero(rgba[..., 3] > 12)
        pad = 4
        cx0, cy0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
        cx1, cy1 = min(sw, int(xs.max()) + 1 + pad), min(sh, int(ys.max()) + 1 + pad)
        crop = rgba[cy0:cy1, cx0:cx1].copy()
        # Ảnh gốc to gấp đôi tranh Nguyệt Tộc: thu về cỡ tương đương để nét đồng đều.
        k = 0.5
        im = Image.fromarray(crop, "RGBA").resize((round(crop.shape[1] * k), round(crop.shape[0] * k)), Image.LANCZOS)
        crop = np.asarray(im).copy()

        solid_base = crop[..., 3] > 170
        rows_valid = np.where(solid_base.sum(axis=1) >= 3)[0]
        bottom = int(rows_valid.max())
        band = solid_base[max(0, bottom - 6) : bottom + 1]
        _, axs = np.nonzero(band)
        anchor_x = float(axs.mean())
        lower = solid_base[int(solid_base.shape[0] * 0.60) : bottom + 1]
        cols_valid = np.where(lower.any(axis=0))[0]
        base_w = float(cols_valid.max() - cols_valid.min() + 1)

        key = f"hoangco_townhall_t{tier}"
        save_webp(crop, out_dir / f"{key}.webp")
        meta[key] = {
            "width": int(crop.shape[1]),
            "height": int(crop.shape[0]),
            "anchorX": round(anchor_x, 1),
            "anchorY": round(float(bottom + 1), 1),
            "baseWidth": round(base_w, 1),
            "sheetBox": [int(sx0 + cx0), int(sy0 + cy0), int(sx0 + cx1), int(sy0 + cy1)],
            "file": f"{key}.webp",
        }
        print(f"  {key} {crop.shape[1]}x{crop.shape[0]} anchor=({anchor_x:.1f},{bottom + 1}) base={base_w:.1f}", flush=True)
    cp.SPRITE_META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")


TROOPS = [
    (16, "Thể Tu Hộ Pháp", "hoangco_the_tu_ho_phap_4x3.png"),
    (17, "Kiếm Tu", "hoangco_kiem_tu_4x3.png"),
    (18, "Phù Sư", "hoangco_phu_su_4x3.png"),
    (19, "Đan Sư", "hoangco_dan_su_4x3.png"),
]


def extract_troops() -> None:
    """Chuẩn hoá 4 tấm lính về lưới 300 (chân ở y=286, chung một tỉ lệ) rồi dựng tấm 28 khung như lính Nguyệt Tộc."""
    army_dir = PUB / "army"
    meta = json.loads(cp.ARMY_META_PATH.read_text(encoding="utf-8"))
    srcs = [SRC / "troops" / f for _, _, f in TROOPS]
    # Tỉ lệ chung bị kéo nhỏ vì vệt chém, bùa bay ở hàng đánh; phóng thêm 13% để thân cao bằng lính Nguyệt Tộc.
    shared = min(arh.pack_base_sheet(p, None, 148) for p in srcs) * 1.13
    with tempfile.TemporaryDirectory() as td:
        for (kind, name, _), src in zip(TROOPS, srcs):
            # Bùa, đan dược bay ở khung 11 tràn sang mép trái khung 12: xoá dải mép trái ô cuối.
            raw = np.asarray(Image.open(src).convert("RGB")).copy()
            h, w = raw.shape[:2]
            x0, y0 = round(3 * w / 4), round(2 * h / 3)
            raw[y0:, x0 : x0 + round(w / 4 * 0.16)] = 0
            # Dấu sao Gemini ở góc phải dưới.
            raw[h - 170 :, w - 170 :] = 0
            fixed = Path(td) / f"raw_{kind}.png"
            Image.fromarray(raw, "RGB").save(fixed)
            norm = Path(td) / f"troop_{kind}.png"
            arh.pack_base_sheet(fixed, norm, 148, fixed_scale=shared)
            sheet, mx, my = cp.build_moon_troop_28(norm)
            save_webp(sheet, army_dir / f"troop_{kind}.webp")
            cp.make_troop_icon(sheet[0 : cp.CELL_H_ARMY, 0 : cp.CELL_W_ARMY]).save(army_dir / f"icon_{kind}.webp", "WEBP", quality=90, method=4)
            meta["troops"][str(kind)] = {
                "name": name,
                "anchorX": cp.ANCHOR_X_ARMY,
                "anchorY": cp.CELL_H_ARMY - 12,
                "muzzleX": mx,
                "muzzleY": my,
                "flying": False,
            }
            print(f"  troop_{kind}.webp ({name})", flush=True)
    cp.ARMY_META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")


def main() -> None:
    only = set(sys.argv[1:])
    if not only or "hero" in only:
        print("Diệp Phàm: tướng, Thánh Thể, kỹ năng, chân dung, biểu tượng, hiệu ứng...", flush=True)
        extract_hero()
    if not only or "townhall" in only:
        print("Nhà chính Thánh Địa Hoang Cổ...", flush=True)
        extract_townhall()
    if not only or "troops" in only:
        print("Lính tu sĩ (16..19)...", flush=True)
        extract_troops()
    print("Xong.", flush=True)


if __name__ == "__main__":
    main()
