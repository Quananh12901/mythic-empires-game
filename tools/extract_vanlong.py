"""
Cắt tranh tướng Vân Long (rồng phương Đông, Long Tộc) do Gemini vẽ trên nền đen.

Đầu vào (đã chuẩn hoá bằng `python tools/apply_redrawn_heroes.py vanlong`):
- assets-src/longtoc/heroes/vanlong_tier1..5_base_4x3.png   5 bậc: bay chờ, lướt tới, phun tia nước
- assets-src/longtoc/heroes/vanlong_skills_4x3.png           chiêu của bậc 3: Thủy Long Quyển, Long Châu Lôi Kích, Cửu Thiên Lôi Vũ
- assets-src/longtoc/heroes/vanlong_skills_t1,2,4,5_4x3.png  cùng 3 chiêu, đúng thân hình từng bậc
Tranh gốc khác đọc thẳng từ assets-src/longtoc/gemini/:
- vanlong_portraits_3x2.png      chân dung 5 bậc (ô 6 trống)
- vanlong_skill_icons_3x2.png    6 biểu tượng kỹ năng
- vfx_vanlong_vortex_4x4.png     vòi nước xoáy Thủy Long Quyển
- vfx_vanlong_lightning_4x4.png  tia sét Long Châu Lôi Kích
- vfx_vanlong_storm_4x4.png      mưa sấm Cửu Thiên Lôi Vũ

Đầu ra: public/assets/heroes/vanlong/* và mục `vanlong` trong src/config/sheetHeroes.json.

Chạy trong thư mục gốc repo:
    npm run vanlong
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_civ_packs as cp  # noqa: E402
import extract_diepham as dp  # noqa: E402

ROOT = cp.ROOT
SRC = ROOT / "assets-src" / "longtoc"
RAW = SRC / "gemini"
HERO_DIR = cp.PUB / "heroes" / "vanlong"
ANCHOR = {"fw": 300, "fh": 300, "anchorX": 146.0, "anchorY": 286.0}
ICONS = ["thuytuc", "thuylongquyen", "longchau", "vanlonghothe", "cuuthienloivu", "thanlongchiuy"]
VFX = {"vortex": "vfx_vanlong_vortex_4x4.png", "lightning": "vfx_vanlong_lightning_4x4.png", "storm": "vfx_vanlong_storm_4x4.png"}


def grid_cells(path: Path, cols: int, rows: int, trim: float) -> list[np.ndarray]:
    """Cắt ảnh lưới cols×rows thành ô vuông, bỏ `trim` phần mép mỗi ô (khe đen, viền, dấu sao)."""
    arr = np.asarray(Image.open(path).convert("RGB"))
    h, w = arr.shape[:2]
    out = []
    for r in range(rows):
        for c in range(cols):
            cell = arr[round(r * h / rows) : round((r + 1) * h / rows), round(c * w / cols) : round((c + 1) * w / cols)]
            my, mx = int(cell.shape[0] * trim), int(cell.shape[1] * trim)
            cell = cell[my : cell.shape[0] - my, mx : cell.shape[1] - mx]
            side = min(cell.shape[:2])
            oy, ox = (cell.shape[0] - side) // 2, (cell.shape[1] - side) // 2
            out.append(cell[oy : oy + side, ox : ox + side])
    return out


def main() -> None:
    heroes = SRC / "heroes"
    HERO_DIR.mkdir(parents=True, exist_ok=True)
    meta: dict = {"tiers": {}, "skills": {}}

    for t in range(1, 6):
        sheet = dp.key_sheet(heroes / f"vanlong_tier{t}_base_4x3.png", edge_fade=22)
        dp.save_webp(sheet, HERO_DIR / f"t{t}.webp")
        meta["tiers"][str(t)] = dict(ANCHOR, refHeight=round(dp.ref_height(sheet), 1))
        print(f"  vanlong/t{t}.webp refH={meta['tiers'][str(t)]['refHeight']}", flush=True)

    sk = dp.key_sheet(heroes / "vanlong_skills_4x3.png", edge_fade=36)
    dp.save_webp(sk, HERO_DIR / "skills.webp")
    for t in (1, 2, 4, 5):
        tp = heroes / f"vanlong_skills_t{t}_4x3.png"
        if not tp.exists():
            raise SystemExit(f"Thiếu {tp.name}: chiêu của bậc {t} sẽ hiện sai thân hình rồng")
        dp.save_webp(dp.key_sheet(tp, edge_fade=36), HERO_DIR / f"skills_t{t}.webp")
    meta["skills"] = dict(ANCHOR, refHeight=meta["tiers"]["3"]["refHeight"])
    print("  vanlong/skills.webp, skills_t1,2,4,5.webp", flush=True)

    for t, cell in enumerate(grid_cells(RAW / "vanlong_portraits_3x2.png", 3, 2, 0.02)[:5], start=1):
        im = Image.fromarray(cell, "RGB").resize((256, 256), Image.LANCZOS)
        im.save(HERO_DIR / f"portrait_t{t}.webp", "WEBP", quality=90, method=4)
        if t == 5:
            im.save(HERO_DIR / "portrait_main.webp", "WEBP", quality=90, method=4)
    print("  vanlong/portrait_t1..5.webp, portrait_main.webp", flush=True)

    for name, cell in zip(ICONS, grid_cells(RAW / "vanlong_skill_icons_3x2.png", 3, 2, 0.06)):
        Image.fromarray(cell, "RGB").resize((160, 160), Image.LANCZOS).save(HERO_DIR / f"skill_{name}.webp", "WEBP", quality=90)
    print("  vanlong/skill_*.webp", flush=True)

    for name, src in VFX.items():
        Image.fromarray(dp.clean_vfx(RAW / src), "RGB").save(HERO_DIR / f"vfx_{name}.webp", "WEBP", quality=90, method=4)
        print(f"  vanlong/vfx_{name}.webp", flush=True)

    all_meta = json.loads(cp.HERO_META_PATH.read_text(encoding="utf-8"))
    all_meta["vanlong"] = meta
    cp.HERO_META_PATH.write_text(json.dumps(all_meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Xong.", flush=True)


if __name__ == "__main__":
    main()
