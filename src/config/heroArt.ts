import type { HeroId } from './heroes';

/** Tranh đồng bộ cho hồ sơ, bản đồ, tuyệt kỹ và màn thức tỉnh. */
export function heroPortrait(id: HeroId, dragon = false, tier = 5): string {
  if (tier < 5 && !(id === 'kael' && dragon)) return `assets/hero-art/ranks/${id}-${Math.max(1, Math.floor(tier))}.webp`;
  return 'assets/hero-art/' + (id === 'kael' && dragon ? 'kael-dragon' : id) + '.webp';
}

/** Tranh toàn thân (3:4) cho Đại sảnh tướng và Giếng Ước. Mỗi tướng một tranh, không đổi theo bậc. */
export const heroFullArt = (id: HeroId): string => `assets/hero-art/full/${id}.webp`;

export const HERO_LIGHT: Record<HeroId, { edge: number; core: number }> = {
  vanlong: { edge: 0x22ceff, core: 0xc9ffff },
  lubu: { edge: 0xff3526, core: 0xffcc76 },
  chucuoi: { edge: 0x27e5ad, core: 0xcaffec },
  wukong: { edge: 0xff7614, core: 0xffeb82 },
  diepham: { edge: 0xffbd2a, core: 0xfff9ce },
  kael: { edge: 0xf03826, core: 0xffcf88 },
  megumi: { edge: 0x9468ff, core: 0xd7ccff },
};

export const lightCss = (id: HeroId) => '#' + HERO_LIGHT[id].edge.toString(16).padStart(6, '0');
