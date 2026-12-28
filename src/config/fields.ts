import type { CivId } from './civilizations';
import type { DefenseMode } from './defense';

/**
 * Nền chiến trường nhìn ngang (public/assets/backgrounds/<art>.webp).
 * Thủ thành và Công thành dùng nền `-lanes-field` có ba ngả đường khớp FORT_FIELD.
 */
export type FieldArt = 'valley-lanes-field' | 'dark-lanes-field' | 'peach-lanes-field' | 'plains-lanes-field' | 'moon-lanes-field' | 'desert-lanes-field';

const CIV_FIELD: Record<CivId, FieldArt> = {
  longtoc: 'valley-lanes-field',
  hoaquason: 'peach-lanes-field',
  tamquoc: 'plains-lanes-field',
  nguyettoc: 'moon-lanes-field',
  hoangco: 'desert-lanes-field',
};

/** `civ`: phe giữ thành ở Công thành, hoặc phe đang phản công ô đất ở Thủ thành. */
export function fieldArt(mode: DefenseMode, civ: CivId | null): FieldArt {
  if (civ) return CIV_FIELD[civ];
  return mode === 'siege' ? 'dark-lanes-field' : 'valley-lanes-field';
}

export const fieldKey = (art: FieldArt): string => `field-${art}`;
export const fieldUrl = (art: FieldArt): string => `assets/backgrounds/${art}.webp`;
