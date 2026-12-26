import type { HeroId } from './heroes';

export const COURTS = {
  dragon: { key: 'bg-arena', name: 'Thiên Long', art: 'dragon-court' },
  phoenix: { key: 'bg-phoenix', name: 'Phượng Hoàng', art: 'phoenix-court' },
  lotus: { key: 'bg-lotus', name: 'Liên Nguyệt', art: 'lotus-court' },
  shrine: { key: 'bg-taming', name: 'Ảnh Điện', art: 'shrine-court' },
  inferno: { key: 'bg-lava', name: 'Hỏa Ngục', art: 'inferno-court' },
  forest: { key: 'bg-forest', name: 'Linh Lâm', art: 'forest-court' },
  mine: { key: 'bg-mine', name: 'Tinh Quáng', art: 'mine-court' },
  desert: { key: 'bg-desert', name: 'Sa Mạc Cổ', art: 'desert-court' },
  frost: { key: 'bg-frost', name: 'Băng Quan', art: 'frost-court' },
  sky: { key: 'bg-sky', name: 'Thiên Đài', art: 'sky-court' },
  shadow: { key: 'bg-shadow', name: 'Phế Thành', art: 'shadow-court' },
} as const;
export type Court = keyof typeof COURTS;
export const courtIds = Object.keys(COURTS) as Court[];

// Chốt theo chủ tướng lúc vào sân, không đổi cảnh khi người chơi chuyển tướng giữa trận.
export function homeCourt(hero: HeroId): Court {
  if (hero === 'kael' || hero === 'wukong' || hero === 'lubu' || hero === 'nguumavuong' || hero === 'giacatluong') return 'phoenix';
  if (hero === 'megumi' || hero === 'chucuoi' || hero === 'hangnga') return 'lotus';
  return 'dragon';
}
