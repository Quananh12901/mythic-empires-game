import { BUILDING_LIST, SCAFFOLD_STAGES, textureFor } from '../config/buildings';
import type { CivId } from '../config/civilizations';
import { MAX_TIER, tierOf, tierRange } from '../config/evolution';
import type { BuildingInstance } from '../core/types';

/**
 * Tranh công trình nào phải có trước khi vào làng, tranh nào nạp ngầm sau đó.
 * Cả bộ là 78 tấm, còn một làng mới chỉ dùng vài tấm, nên không bắt người chơi chờ cả bộ.
 */
type Site = Pick<BuildingInstance, 'type' | 'level' | 'task'>;

/** Tranh đang hiện: đúng bậc của từng công trình, thêm giàn giáo nếu có chỗ đang xây. */
export function villageArtNow(sites: readonly Site[], civ: CivId | null): string[] {
  const keys = new Set<string>();
  for (const s of sites) {
    if (s.type === 'wall') continue;
    if (s.task?.kind === 'build') SCAFFOLD_STAGES.forEach((k) => keys.add(k));
    keys.add(textureFor(s.type, Math.max(1, s.level), civ));
  }
  return [...keys];
}

/** Tranh sắp cần: giàn giáo và bậc I của mọi loại (để đặt mới), rồi bậc kế tiếp của công trình đang có. */
export function villageArtSoon(sites: readonly Site[], civ: CivId | null): string[] {
  const keys = new Set<string>(SCAFFOLD_STAGES);
  for (const def of BUILDING_LIST) if (def.id !== 'wall') keys.add(textureFor(def.id, 1, civ));
  for (const s of sites) {
    if (s.type === 'wall') continue;
    const next = tierOf(Math.max(1, s.level)) + 1;
    if (next <= MAX_TIER) keys.add(textureFor(s.type, tierRange(next).from, civ));
  }
  for (const k of villageArtNow(sites, civ)) keys.delete(k);
  return [...keys];
}
