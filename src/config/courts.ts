import type { HeroId } from './heroes';

export const COURTS = {
  dragon: { key: 'bg-arena', name: 'Thiên Long', art: 'dragon-court' },
  phoenix: { key: 'bg-phoenix', name: 'Phượng Hoàng', art: 'phoenix-court' },
  lotus: { key: 'bg-lotus', name: 'Liên Nguyệt', art: 'lotus-court' },
  shrine: { key: 'bg-taming', name: 'Ảnh Điện', art: 'shrine-court' },
  inferno: { key: 'bg-lava', name: 'Hỏa Ngục', art: 'inferno-court' },
} as const;
export type Court = keyof typeof COURTS;
export const courtIds = Object.keys(COURTS) as Court[];

// Chốt theo chủ tướng lúc vào sân, không đổi cảnh khi người chơi chuyển tướng giữa trận.
export function homeCourt(hero: HeroId): Court {
  if (hero === 'kael' || hero === 'wukong' || hero === 'lubu') return 'phoenix';
  if (hero === 'megumi' || hero === 'chucuoi') return 'lotus';
  return 'dragon';
}
