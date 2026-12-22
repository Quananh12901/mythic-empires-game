import type { CivId } from './civilizations';
import type { DefenseMode } from './defense';

/** Nền chiến trường nhìn ngang của Thủ thành, Tử Thủ và Công thành (public/assets/backgrounds/<art>.webp). */
export type FieldArt = 'valley-gate' | 'blood-moon-field' | 'dark-field' | 'peach-field' | 'plains-field' | 'moon-field' | 'desert-field';

const CIV_FIELD: Record<CivId, FieldArt> = {
  longtoc: 'valley-gate',
  hoaquason: 'peach-field',
  tamquoc: 'plains-field',
  nguyettoc: 'moon-field',
  hoangco: 'desert-field',
};

/** `civ`: phe giữ thành ở Công thành, hoặc phe đang phản công ô đất ở Thủ thành. */
export function fieldArt(mode: DefenseMode, civ: CivId | null, pvp = false): FieldArt {
  if (mode === 'endless') return 'blood-moon-field';
  if (civ) return CIV_FIELD[civ];
  return mode === 'siege' && !pvp ? 'dark-field' : 'valley-gate';
}

export const fieldKey = (art: FieldArt): string => `field-${art}`;
export const fieldUrl = (art: FieldArt): string => `assets/backgrounds/${art}.webp`;
