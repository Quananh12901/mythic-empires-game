import type { BuildingTypeId } from '../core/types';

/** Lưới ô của ba tấm tranh trong public/assets/village (tools/cut_sheets.py tạo ra, đổi cỡ ô thì sửa cả hai nơi). `art` là bề rộng tối đa của hình trong ô. */
export const FOLK_SHEET = { key: 'village-folk', url: 'assets/village/folk.webp', w: 128, h: 170, foot: 166 / 170 };
export const PROP_SHEET = { key: 'village-props', url: 'assets/village/props.webp', w: 146, h: 128, foot: 0.98, art: 128 };
export const AGE_SHEET = { key: 'village-ages', url: 'assets/village/ages.webp', w: 204, h: 256, foot: 0.98, art: 204 };

/** Số ô của từng vật trong tấm `props`. */
export const PROP = {
  flowersYellow: 0,
  flowersRed: 1,
  flowersBlue: 2,
  grass: 3,
  bush: 4,
  stones: 5,
  mushrooms: 6,
  pond: 7,
  well: 8,
  hay: 9,
  cart: 10,
  logs: 11,
  signpost: 12,
  scarecrow: 13,
  sheep: 14,
  sheepEat: 15,
  hen: 16,
  henPeck: 17,
  cat: 18,
  dog: 19,
  lantern: 20,
  doveUp: 21,
  doveMid: 22,
  doveDown: 23,
  butterflyBlue: 24,
  butterflyOrange: 25,
  bench: 26,
} as const;

export interface DecorSpec {
  frame: number;
  /** Bề ngang trên bản đồ (px thế giới). */
  width: number;
  /** Cách tường công trình bao nhiêu ô. */
  gap: number;
  /** Vị trí muốn đặt trên vòng quanh công trình, 0..1 theo chiều kim đồng hồ từ góc trên: 0,25 góc phải, 0,5 góc dưới, 0,75 góc trái. */
  from: number;
  /** Vùng trống cần có quanh vật (ô). */
  room?: number;
  /** Đèn: đêm xuống thì tỏa sáng. */
  lit?: boolean;
}

/** Đồ vật đặt cạnh từng loại công trình. Vật tự nhường đất khi người chơi xây vào. */
export const DECOR_BY_BUILDING: Partial<Record<BuildingTypeId, readonly DecorSpec[]>> = {
  townhall: [
    { frame: PROP.lantern, width: 24, gap: 0, from: 0.36, lit: true },
    { frame: PROP.lantern, width: 24, gap: 0, from: 0.64, lit: true },
    { frame: PROP.well, width: 40, gap: 1, from: 0.78, room: 2 },
    { frame: PROP.signpost, width: 27, gap: 1, from: 0.52 },
    { frame: PROP.bench, width: 32, gap: 1, from: 0.31 },
  ],
  farm: [
    { frame: PROP.scarecrow, width: 30, gap: 0, from: 0.66 },
    { frame: PROP.hay, width: 32, gap: 0, from: 0.4 },
    { frame: PROP.cart, width: 40, gap: 1, from: 0.55, room: 2 },
  ],
  sawmill: [
    { frame: PROP.logs, width: 38, gap: 0, from: 0.6 },
    { frame: PROP.mushrooms, width: 18, gap: 1, from: 0.9 },
  ],
  quarry: [
    { frame: PROP.stones, width: 36, gap: 0, from: 0.4 },
    { frame: PROP.stones, width: 24, gap: 1, from: 0.7 },
  ],
  house: [
    { frame: PROP.flowersYellow, width: 27, gap: 0, from: 0.36 },
    { frame: PROP.bush, width: 24, gap: 0, from: 0.82 },
  ],
  academy: [
    { frame: PROP.lantern, width: 22, gap: 0, from: 0.4, lit: true },
    { frame: PROP.bench, width: 31, gap: 0, from: 0.62 },
    { frame: PROP.flowersBlue, width: 27, gap: 1, from: 0.5 },
  ],
  goldvault: [{ frame: PROP.lantern, width: 22, gap: 0, from: 0.62, lit: true }],
  herohall: [
    { frame: PROP.lantern, width: 22, gap: 0, from: 0.38, lit: true },
    { frame: PROP.lantern, width: 22, gap: 0, from: 0.62, lit: true },
    { frame: PROP.flowersRed, width: 27, gap: 1, from: 0.5 },
  ],
  forge: [{ frame: PROP.logs, width: 30, gap: 0, from: 0.7 }],
};

/** Hai vật trưng trước Nhà chính ở mỗi kỷ nguyên (cột của tấm `ages`), đặt hai bên cửa. */
export const AGE_DECOR: readonly DecorSpec[] = [
  { frame: 0, width: 62, gap: 2, from: 0.45, room: 3, lit: true },
  { frame: 5, width: 58, gap: 2, from: 0.6, room: 3 },
];

/** Hoa cỏ mọc rải trên đồng: ô tranh, bề ngang và độ hay gặp. */
export const MEADOW: readonly { frame: number; width: number; weight: number }[] = [
  { frame: PROP.grass, width: 20, weight: 5 },
  { frame: PROP.flowersYellow, width: 22, weight: 3 },
  { frame: PROP.flowersBlue, width: 22, weight: 2 },
  { frame: PROP.flowersRed, width: 22, weight: 2 },
  { frame: PROP.stones, width: 22, weight: 1.4 },
  { frame: PROP.mushrooms, width: 14, weight: 0.8 },
  { frame: PROP.bush, width: 24, weight: 1 },
];
