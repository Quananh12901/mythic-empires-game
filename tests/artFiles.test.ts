import { describe, expect, it } from 'vitest';
import { sheetHeroUrl, type SheetHeroId } from '../src/battle/HeroSheetRig';
import { TROOP_DEFS } from '../src/config/army';
import { COURTS } from '../src/config/courts';
import { FOREST_UNITS } from '../src/config/forest';
import { wukongSheetPath } from '../src/heroes/wukongArt';

/** Tệp có thật trong public/assets (Vite liệt kê lúc chạy kiểm thử). */
const files = new Set(
  Object.keys(import.meta.glob('../public/assets/{army,backgrounds,enemies,hero-art,heroes}/**/*.webp')).map((f) => f.replace('../public/', '')),
);

/** Trận chỉ nạp tranh của người có mặt và không dò tệp trước, nên thiếu tệp nào phải lộ ra ở đây. */
describe('tranh trận có đủ tệp WebP', () => {
  it('quái: mọi tấm hình và tấm hiệu ứng', () => {
    for (const [id, u] of Object.entries(FOREST_UNITS)) {
      for (const [name, s] of Object.entries(u.sheets)) expect(files.has(`${s.path}.webp`), `${id}/${name}`).toBe(true);
    }
  });

  it('lính: mỗi loại một tấm', () => {
    for (const d of TROOP_DEFS) expect(files.has(`assets/army/troop_${d.kind}.webp`), d.name).toBe(true);
  });

  it('tướng: tấm hình ở cả 5 bậc, tấm kỹ năng của ba tướng vẽ riêng', () => {
    for (let tier = 1; tier <= 5; tier++) {
      expect(files.has(wukongSheetPath(tier)), `wukong ${tier}`).toBe(true);
      for (const id of ['lubu', 'chucuoi', 'diepham', 'vanlong', 'megumi'] as SheetHeroId[]) expect(files.has(sheetHeroUrl(id, tier)), `${id} ${tier}`).toBe(true);
      for (const id of ['lubu', 'chucuoi', 'vanlong']) {
        const file = `assets/heroes/${id}/${tier === 3 ? 'skills' : `skills_t${tier}`}.webp`;
        expect(files.has(file), file).toBe(true);
      }
    }
  });

  it('sân đấu: mỗi sân một tranh', () => {
    for (const c of Object.values(COURTS)) expect(files.has(`assets/backgrounds/${c.art}.webp`), c.name).toBe(true);
  });
});
