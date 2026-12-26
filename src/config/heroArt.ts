import type { HeroId } from './heroes';

/** Tướng chỉ có một bộ tranh dùng cho mọi bậc: chân dung, tấm hình trong trận và ngoài làng đều không đổi khi tiến hóa. */
export const ONE_LOOK_IDS = ['nguumavuong', 'nhaiti', 'giacatluong', 'hangnga', 'thanhsuong'] as const satisfies readonly HeroId[];
export type OneLookId = (typeof ONE_LOOK_IDS)[number];
const ONE_LOOK: ReadonlySet<HeroId> = new Set<HeroId>(ONE_LOOK_IDS);
export const oneLook = (id: HeroId): id is OneLookId => ONE_LOOK.has(id);

/** Bậc tranh cần lấy khi tướng ở bậc tiến hóa `tier` (1..5). */
export const artTierOf = (id: HeroId, tier: number): number => (ONE_LOOK.has(id) ? 1 : Math.min(5, Math.max(1, Math.floor(tier))));

/** Tranh đồng bộ cho hồ sơ, bản đồ, tuyệt kỹ và màn thức tỉnh. */
export function heroPortrait(id: HeroId, dragon = false, tier = 5): string {
  if (tier < 5 && !ONE_LOOK.has(id) && !(id === 'kael' && dragon)) return `assets/hero-art/ranks/${id}-${Math.max(1, Math.floor(tier))}.webp`;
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
  nguumavuong: { edge: 0xc8843f, core: 0xffdba6 },
  nhaiti: { edge: 0xa8f03c, core: 0xecffc0 },
  giacatluong: { edge: 0x4f7dff, core: 0xffe9b0 },
  hangnga: { edge: 0xff9ad5, core: 0xfff0fa },
  thanhsuong: { edge: 0xbfd4ff, core: 0xffffff },
};

export const lightCss = (id: HeroId) => '#' + HERO_LIGHT[id].edge.toString(16).padStart(6, '0');
