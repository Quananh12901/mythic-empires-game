/**
 * Đánh làng: kéo quân sang làng địch, thả quân quanh rìa rồi phá công trình để lấy sao và của cải.
 * File này giữ luật, danh sách 25 làng, chỗ quân và phần thưởng. Cách dựng một làng ở systems/villageGen.ts,
 * mô phỏng trận ở battle/assault. Khoảng cách tính bằng ô lưới của làng (60×60), tốc độ bằng ô mỗi giây.
 */
import type { BuildingTypeId, Resources } from '../core/types';
import { troopDef, type TroopDef } from './army';
import { BUILDINGS } from './buildings';
import { CIV_ORDER, CIVS, type CivId } from './civilizations';
import { MAX_LEVEL } from './evolution';
import type { AfterBattle } from './expedition';
import type { HeroId } from './heroes';
import type { PvpBattle } from './pvp';
import { BASE_ARMY_SPACE, campSpace, isTower } from './towers';

export const ASSAULT = {
  /** Trận kéo dài chừng này kể từ lúc thả quân đầu tiên. */
  timeMs: 180_000,
  chapters: 5,
  perChapter: 5,
  /** Chỗ quân tối đa, để sân không quá đông trên điện thoại. */
  maxSpace: 80,
  /** Không được thả quân trong chừng này ô quanh công trình và tường còn đứng. */
  noDeploy: 1,
  /** Làng đã bị cướp thì những lần sau vẫn còn chừng này của cải. */
  lootFloor: 0.2,
  /** Lính (hai bên) và quái đánh công trình đau hơn chừng này lần, để lính vẫn có việc khi công trình nhiều máu. Tướng đánh đúng sức thật. */
  troopVsBuilding: 10,
  troopVsWall: 5,
  /** Chiêu của tướng quét trúng tường gần đó, tính chừng này sát thương của một đòn. */
  skillVsWall: 1.6,
} as const;

export const VILLAGE_COUNT = ASSAULT.chapters * ASSAULT.perChapter;

/** Một trận trên sân làng. */
export type RaidGoal =
  /** Đánh làng máy số `no`. */
  | { kind: 'hunt' }
  | { kind: 'village'; no: number }
  /** Giữ làng mình ở màn `stage`. */
  | { kind: 'hold'; stage: number }
  /** Thú triều: giữ làng mình trước quái và boss, không có đợt cuối. `from`: đợt mở đầu. */
  | { kind: 'tide'; from?: number }
  /** Giữ ô đất đang bị phản công. */
  | { kind: 'tile'; tile: string }
  /** Đánh làng của người chơi khác. */
  | { kind: 'pvp'; battle: PvpBattle }
  /** Xếp quân giữ làng, không có trận. `back`: trang mở lại khi xong. */
  | { kind: 'home'; back?: AfterBattle }
  /** Đem quân mình đánh thử làng mình. */
  | { kind: 'drill'; back?: AfterBattle }
  // ---- Trận trực diện trên sân trống, xem config/field.ts
  /** Ải số `no` của Vượt ải. */
  | { kind: 'stage'; no: number }
  /** Tầng `no` của Tháp. */
  | { kind: 'floor'; no: number }
  /** Đánh chiếm một ô đất chưa giữ. */
  | { kind: 'conquer'; tile: string }
  /** Thử trận. Không có `go`: xếp quân hai phe. `go`: đánh bằng hai đội hình vừa xếp. */
  | { kind: 'sandbox'; go?: true };

/** Giữ làng: địch đổ bộ theo đợt, Nhà chính còn đứng tới hết giờ hoặc tới khi hết địch là giữ được. */
export const HOLD = {
  timeMs: 210_000,
  /** Đợt đầu tới sau chừng này kể từ lúc bấm bắt đầu. */
  firstMs: 5000,
  /** Báo hướng đổ bộ trước chừng này. */
  warnMs: 4500,
  /** Hai đợt cách nhau tối đa chừng này; hết địch thì đợt sau tới sau `clearMs`. */
  gapMs: 34_000,
  clearMs: 6000,
  /** Dọn sạch một đợt trong chừng này thì mọi khoảng chờ tới đợt sau nhân với `hurry`. */
  swiftMs: 10_000,
  hurry: 0.45,
  /** Địch đổ bộ cách công trình ít nhất chừng này ô, để lính canh và tháp kịp chặn. */
  landGap: 5,
  /** Tướng gục thì chừng này sau đứng dậy ở chỗ gác với một phần máu. */
  reviveMs: 20_000,
  reviveHp: 0.6,
} as const;

/**
 * Viện binh của làng máy (battle/assault/relief.ts): người giữ làng đã ngã hết, hoặc làng đã mất chừng ấy nhà, thì quân các làng
 * bên kéo tới đánh giáp mặt. Quân đông theo số Phó tướng người chơi mang theo; đi một mình thì không có.
 */
export const RELIEF = {
  /** Từ làng số mấy thì có đợt thứ nhất, đợt thứ hai. */
  from: [3, 10],
  /** Làng mất chừng này phần trăm nhà thì đợt đó tới dù còn người giữ. Mất quá `over` thì không ai tới nữa. */
  at: [40, 68],
  over: 88,
  warnMs: 2600,
  /** Lệch chừng này (radian) so với hướng của đội tấn công. */
  flank: 0.9,
  /** Chỗ quân mỗi đợt: `space`, cộng `perMate` cho mỗi Phó tướng. Đánh nhẹ tay hơn bầy địch trên sân trống, vì còn tháp bắn giúp. */
  space: 3,
  perMate: 2.5,
  atk: 0.8,
  /** Tướng làng bên dẫn đợt cuối, từ làng số này trở đi. Mỗi Phó tướng của người chơi cho người đó thêm chừng này phần máu. */
  captainFrom: 10,
  captainHp: 0.35,
  /** Làng vỡ: lửa lan khắp làng, mỗi giây đốt chừng này phần máu của từng công trình, và mọi đòn lên công trình mạnh gấp `rout`. */
  burn: 0.05,
  rout: 2.5,
} as const;

// ------------------------------------------------------------ quân trong trận đánh làng

export type RaidPrefer = 'any' | 'defense' | 'resource' | 'wall';

/** Cách một loại lính đánh làng. */
export interface RaidTraits {
  /** Số chỗ quân một lính chiếm. */
  space: number;
  speed: number;
  /** Tầm đánh tính từ mép mục tiêu. */
  range: number;
  prefer: RaidPrefer;
  /** Nhân sát thương khi đánh đúng loại ưu tiên. */
  preferMult: number;
  /** Bán kính nổ lan; 0 là đánh một mục tiêu. */
  splash: number;
  /** Nổ một lần rồi mất. */
  blast?: boolean;
}

const plain = (t: Partial<RaidTraits>): RaidTraits => ({ space: 1, speed: 2.2, range: 0.8, prefer: 'any', preferMult: 1, splash: 0, ...t });

const TANK = plain({ space: 2, speed: 1.9 });
const MELEE = plain({ speed: 2.4 });
const RANGED = plain({ speed: 2.1, range: 4 });
const HEALER = plain({ space: 2, speed: 2, range: 4.5 });
const FLYER = plain({ space: 3, speed: 2.3, range: 2.6, splash: 1.4 });

const SIEGE_TRAITS: Record<number, RaidTraits> = {
  20: plain({ space: 2, speed: 3, range: 0.6, prefer: 'wall', preferMult: 40, splash: 1.3, blast: true }),
  21: plain({ space: 5, speed: 1.5, range: 1, prefer: 'defense' }),
  22: plain({ space: 1, speed: 4, prefer: 'resource', preferMult: 2 }),
  23: plain({ space: 5, speed: 1.4, range: 0.5, prefer: 'defense', splash: 1.2 }),
  24: plain({ space: 4, speed: 2, range: 3, splash: 1.2 }),
  25: plain({ space: 15, speed: 2, range: 2.6, splash: 1.7 }),
};

export function raidTraits(kind: number): RaidTraits {
  const special = SIEGE_TRAITS[kind];
  if (special) return special;
  const d: TroopDef = troopDef(kind);
  if (d.flying) return FLYER;
  if (d.base.heal > 0 && d.base.atk === 0) return HEALER;
  if (d.taunt) return TANK;
  return d.melee ? MELEE : RANGED;
}

/** Tổng chỗ quân theo cấp các Doanh trại đang có. */
export function armySpace(barracks: readonly number[]): number {
  return Math.min(ASSAULT.maxSpace, BASE_ARMY_SPACE + barracks.reduce((s, l) => s + campSpace(l), 0));
}

/** Chỗ quân giữ làng của người chơi: một nửa chỗ quân cộng thêm vài chỗ cho người mới, có trần để sân không quá đông. */
export const homeGuardSpace = (army: number): number => Math.min(40, Math.round(army / 2) + 3);

/** Lính Thuốc Nổ chỉ biết nổ tường nên không đứng gác. */
export const canGuard = (kind: number): boolean => !raidTraits(kind).blast;

/** Đội quân mang theo: mã loại lính → số lính. */
export type RaidArmy = Record<number, number>;

export const spaceUsed = (army: RaidArmy): number => Object.entries(army).reduce((s, [k, n]) => s + raidTraits(Number(k)).space * n, 0);

/** Bỏ loại lính không gọi được, số lẻ và phần vượt chỗ quân. */
export function fitArmy(army: RaidArmy, allowed: readonly number[], space: number): RaidArmy {
  const out: RaidArmy = {};
  let left = space;
  for (const kind of allowed) {
    const n = Math.min(Math.max(0, Math.floor(army[kind] ?? 0)), Math.floor(left / raidTraits(kind).space));
    if (!n) continue;
    out[kind] = n;
    left -= n * raidTraits(kind).space;
  }
  return out;
}

/** Đội quân xếp sẵn: một phần ba chỗ cho lính đỡ đòn, ít lính thuốc nổ mở tường, còn lại chia cho lính đánh. */
export function suggestArmy(allowed: readonly number[], space: number): RaidArmy {
  const out: RaidArmy = {};
  let left = space;
  const take = (kind: number | undefined, n: number) => {
    if (kind === undefined) return;
    const k = Math.min(Math.floor(n), Math.floor(left / raidTraits(kind).space));
    if (k <= 0) return;
    out[kind] = (out[kind] ?? 0) + k;
    left -= k * raidTraits(kind).space;
  };
  const has = (kind: number) => (allowed.includes(kind) ? kind : undefined);
  const pick = (f: (d: TroopDef) => boolean) => allowed.find((k) => k < 20 && f(troopDef(k)));
  const giant = has(21);
  const tank = pick((d) => !!d.taunt);
  if (giant !== undefined) take(giant, (space * 0.34) / raidTraits(giant).space);
  else take(tank, (space * 0.34) / 2);
  take(has(20), Math.min(4, Math.max(1, Math.round(space / 16))));
  take(pick((d) => d.base.heal > 0 && d.base.atk === 0), space >= 24 ? 1 + Math.floor(space / 45) : 0);
  take(has(24), space >= 40 ? Math.floor(space / 22) : 0);
  const ranged = pick((d) => !d.melee && d.base.atk > 0 && !d.flying);
  take(ranged, left * 0.55);
  take(pick((d) => d.melee && !d.taunt), left);
  take(ranged ?? tank, left);
  return out;
}

// ------------------------------------------------------------ công trình trong trận

export type BuildingRole = 'townhall' | 'defense' | 'resource' | 'wall' | 'trap' | 'other';

export function buildingRole(type: BuildingTypeId): BuildingRole {
  if (type === 'townhall' || type === 'wall') return type;
  if (type === 'spiketrap') return 'trap';
  if (isTower(type)) return 'defense';
  // Đạo Tặc nhắm nơi có của: mỏ, kho, nhà dân. Học viện chỉ có sách.
  const made = BUILDINGS[type].production?.resource;
  return (made && made !== 'knowledge') || type === 'goldvault' ? 'resource' : 'other';
}

// ------------------------------------------------------------ 25 làng

/** Kiểu xếp làng; mỗi chương dùng đủ năm kiểu. */
export type VillageLayout = 'ring' | 'cross' | 'lanes' | 'petals' | 'citadel';
const LAYOUTS: readonly VillageLayout[] = ['ring', 'lanes', 'petals', 'cross', 'citadel'];

export interface VillageSpec {
  /** Số thứ tự 1..25. */
  no: number;
  chapter: number;
  /** Phe của làng; chương đầu là làng tự do ở biên giới (null). */
  civ: CivId | null;
  name: string;
  lore: string;
  /** Cấp Nhà chính của làng, các công trình khác quanh mức này. */
  level: number;
  layout: VillageLayout;
  seed: number;
  /** Tướng lĩnh giữ làng. */
  hero: { heroId: HeroId; level: number };
  /** Quân giữ làng: mã loại lính → số lính. */
  guard: RaidArmy;
  /** Đội quân của làng gồm những loại lính nào, mỗi loại mấy phần. */
  mix: Readonly<Record<number, number>>;
}

/** Tên, lời kể, tướng lĩnh và quân riêng của một làng. `mix`: mỗi loại lính chiếm mấy phần chỗ quân giữ làng. */
interface VillageText {
  name: string;
  lore: string;
  hero: HeroId;
  mix: Readonly<Record<number, number>>;
}

const BORDER: readonly VillageText[] = [
  { name: 'Trại Tiều Phu', lore: 'Vân Long dạy dân đốn củi cầm thương giữ trại. Cả trại chỉ có một chòi tên và một khẩu pháo cũ.', hero: 'vanlong', mix: { 9: 2, 10: 1 } },
  { name: 'Làng Chài Bến Vắng', lore: 'Diệp Phàm giữ làng cùng hàng nỏ nấp sau khiên lớn. Mỏ và nhà dân nằm ngoài tường.', hero: 'diepham', mix: { 10: 2, 8: 1 } },
  { name: 'Xóm Đá Xanh', lore: 'Thợ đá cầm khiên chặn từng khoang tường. Chú Cuội đang nghỉ chân ở đây.', hero: 'chucuoi', mix: { 8: 2, 17: 1 } },
  { name: 'Đồn Gác Biên Thùy', lore: 'Lữ Bố giữ đồn với đủ khiên, thương và nỏ. Máy ném đá đặt giữa đồn, đừng dồn quân vào một chỗ.', hero: 'lubu', mix: { 8: 1, 9: 1, 10: 2 } },
  { name: 'Sơn Trại Hắc Phong', lore: 'Tôn Ngộ Không làm chúa trại, dưới tay là Đạo Tặc nhanh chân và vài gã Khổng Lồ.', hero: 'wukong', mix: { 22: 3, 21: 3, 17: 1 } },
];

const CIV_VILLAGES: Record<CivId, readonly VillageText[]> = {
  hoaquason: [
    { name: 'Bản Hầu Nhi', lore: 'Bầy Chiến Hầu lao ra ngay khi thấy người lạ, Chú Cuội đi sau hô hào.', hero: 'chucuoi', mix: { 1: 3, 2: 1 } },
    { name: 'Xóm Cầu Mây', lore: 'Đào Hầu ngồi hai đầu xóm ném đào đá. Vân Long canh cây cầu giữa.', hero: 'vanlong', mix: { 2: 3, 0: 1 } },
    { name: 'Vườn Đào Cấm', lore: 'Khiên Hầu đứng trước, Linh Hầu chữa thương phía sau. Diệp Phàm giữ vườn.', hero: 'diepham', mix: { 0: 2, 2: 2, 3: 1 } },
    { name: 'Thôn Suối Bạc', lore: 'Lữ Bố thuê Khổng Lồ về giữ suối. Hạ Linh Hầu trước thì chúng mới gục.', hero: 'lubu', mix: { 1: 2, 3: 1, 21: 2 } },
    { name: 'Kinh Trại Mỹ Hầu', lore: 'Tôn Ngộ Không ở nhà với đủ bốn loại Hầu binh. Tường dày, tháp dày, đánh từ từ.', hero: 'wukong', mix: { 0: 1, 1: 2, 2: 2, 3: 1 } },
  ],
  longtoc: [
    { name: 'Làng Vảy Đồng', lore: 'Long Vệ giáp dày đứng kín các lối vào. Vân Long chỉ huy từ sân Nhà chính.', hero: 'vanlong', mix: { 4: 3, 5: 1 } },
    { name: 'Xóm Hang Lửa', lore: 'Hỏa Long bay trên mái nhà, lính cận chiến với không tới. Lữ Bố giữ cửa hang.', hero: 'lubu', mix: { 6: 3, 7: 1 } },
    { name: 'Bến Long Giang', lore: 'Long Trảo phục hai bên bến, Long Pháp Sư yểm bùa từ trong tường. Tôn Ngộ Không giữ bến.', hero: 'wukong', mix: { 5: 2, 7: 2 } },
    { name: 'Thôn Nanh Rồng', lore: 'Nỏ Thần nhắm kẻ to nhất, bầy Long Trảo lo phần còn lại. Diệp Phàm giữ thôn.', hero: 'diepham', mix: { 5: 3, 6: 1, 21: 1 } },
    { name: 'Kinh Trại Long Vương', lore: 'Kael giữ trại với Long Vệ, Long Pháp Sư và một đàn Hỏa Long.', hero: 'kael', mix: { 4: 1, 5: 1, 6: 2, 7: 1 } },
  ],
  tamquoc: [
    { name: 'Đồn Điền Hứa Xương', lore: 'Trường Thương đứng quanh ruộng, Quân Sư hồi sức cho họ. Diệp Phàm coi kho lương.', hero: 'diepham', mix: { 9: 3, 11: 1 } },
    { name: 'Thôn Đào Viên', lore: 'Khiên và thương xếp thành ba hàng giữa ba dãy nhà. Chú Cuội giữ thôn.', hero: 'chucuoi', mix: { 8: 2, 9: 2 } },
    { name: 'Trại Lương Ô Sào', lore: 'Liên Nỏ Thủ bắn từ sau hàng khiên. Lương chất trong khoang tường, Vân Long đứng canh.', hero: 'vanlong', mix: { 8: 2, 10: 2 } },
    { name: 'Bến Xích Bích', lore: 'Nỏ và Pháp Sư Lửa giữ bến, quân đông mà đi chậm là lãnh đủ. Tôn Ngộ Không cầm quân.', hero: 'wukong', mix: { 10: 3, 24: 2 } },
    { name: 'Kinh Trại Lạc Dương', lore: 'Lữ Bố trấn giữ cùng đủ bốn loại quân. Phá lớp tường ngoài trước khi mất hết quân.', hero: 'lubu', mix: { 8: 1, 9: 2, 10: 2, 11: 1 } },
  ],
  nguyettoc: [
    { name: 'Xóm Vườn Quế', lore: 'Cổ Đa Hộ Vệ chắn lối, Tiên Nữ chữa thương phía sau. Lữ Bố canh gốc quế.', hero: 'lubu', mix: { 12: 2, 15: 1 } },
    { name: 'Làng Đèn Sao', lore: 'Nguyệt Cung Thủ đứng dọc ba dãy phố, bẫy chông giấu dưới đất. Diệp Phàm giữ làng.', hero: 'diepham', mix: { 14: 3, 13: 1 } },
    { name: 'Thôn Thỏ Ngọc', lore: 'Bầy Thỏ Ngọc Kiếm Sĩ đông và nhanh. Tôn Ngộ Không dẫn chúng đi tuần.', hero: 'wukong', mix: { 13: 4, 15: 1 } },
    { name: 'Bến Sông Ngân', lore: 'Khinh Khí Cầu lơ lửng trên bến, mang theo cung thủ mà bắn. Vân Long giữ bến.', hero: 'vanlong', mix: { 14: 2, 23: 2, 15: 1 } },
    { name: 'Kinh Trại Quảng Hàn', lore: 'Chú Cuội ngồi dưới gốc đa, đủ bốn loại quân đứng quanh. Mang theo lính hồi máu.', hero: 'chucuoi', mix: { 12: 1, 13: 2, 14: 2, 15: 1 } },
  ],
  hoangco: [
    { name: 'Làng Dược Cốc', lore: 'Đan Sư vừa đánh vừa chữa thương cho nhau, phải hạ thật nhanh. Tôn Ngộ Không giữ vườn thuốc.', hero: 'wukong', mix: { 19: 3, 16: 1 } },
    { name: 'Thôn Kiếm Trủng', lore: 'Kiếm Tu đứng giữa ba dãy mộ kiếm. Chú Cuội trông coi khu mộ.', hero: 'chucuoi', mix: { 17: 4, 18: 1 } },
    { name: 'Trại Đan Lô', lore: 'Pháp Sư Lửa đứng cạnh lò đan, Thể Tu chắn phía trước. Lữ Bố giữ trại.', hero: 'lubu', mix: { 16: 2, 19: 1, 24: 2 } },
    { name: 'Đồi Phù Văn', lore: 'Phù Sư, Tháp Sấm và Trụ Băng đứng cạnh nhau, vào là chậm, chậm là trúng sét. Vân Long giữ đồi.', hero: 'vanlong', mix: { 18: 3, 17: 1 } },
    { name: 'Kinh Trại Thánh Địa', lore: 'Diệp Phàm thủ trại với đủ bốn loại quân. Đây là làng khó nhất, hãy đem hết quân.', hero: 'diepham', mix: { 16: 1, 17: 2, 18: 2, 19: 1 } },
  ],
};

/** Chỗ quân giữ làng của làng số `no`. */
export const villageGuardSpace = (no: number): number => Math.round(5 + 1.2 * no);

/** Chia `space` chỗ quân theo tỉ lệ `mix`; phần lẻ dồn cho loại lính nhiều phần nhất còn vừa chỗ. */
export function mixArmy(mix: Readonly<Record<number, number>>, space: number): RaidArmy {
  const kinds = Object.keys(mix).map(Number).sort((a, b) => mix[b] - mix[a]);
  const total = kinds.reduce((s, k) => s + mix[k], 0);
  const out: RaidArmy = {};
  let left = space;
  for (const k of kinds) {
    const n = Math.min(Math.floor(left / raidTraits(k).space), Math.floor((space * mix[k]) / total / raidTraits(k).space));
    if (n > 0) out[k] = n;
    left -= n * raidTraits(k).space;
  }
  for (const k of kinds) {
    const n = Math.floor(left / raidTraits(k).space);
    if (n > 0) out[k] = (out[k] ?? 0) + n;
    left -= n * raidTraits(k).space;
  }
  return out;
}

/** Tướng lĩnh ở những làng đầu còn yếu, tới làng 14 mới đủ sức. */
export const keeperPower = (no: number): number => Math.min(1, 0.42 + 0.042 * no);

const CHAPTER_NAMES = ['Biên giới', 'Nước láng giềng', 'Vùng tranh chấp', 'Đất địch', 'Kinh kỳ'] as const;
export const chapterTitle = (chapter: number, civ: CivId | null): string => (civ ? CIVS[civ].name : CHAPTER_NAMES[chapter - 1]);

/** Cấp Nhà chính của làng số `no`. */
export const villageLevel = (no: number): number => Math.min(MAX_LEVEL, Math.max(1, no));

/** Cấp tướng hợp với làng số `no`, để nén chênh lệch cấp và để khuyên người chơi. */
export const villageHeroLevel = (no: number): number => Math.round(2 + 3 * no);

/** Cấp lính hợp với làng số `no`. */
export const villageTroopLevel = (no: number): number => Math.max(1, Math.round(1 + 1.1 * (no - 1)));

/** Phe của từng chương: chương 1 là vùng biên, bốn chương sau là bốn phe kia. */
export function chapterCivs(own: CivId | null): (CivId | null)[] {
  return [null, ...CIV_ORDER.filter((c) => c !== (own ?? 'longtoc'))];
}

export function villageSpec(no: number, own: CivId | null): VillageSpec {
  const n = Math.min(VILLAGE_COUNT, Math.max(1, Math.floor(no)));
  const chapter = Math.ceil(n / ASSAULT.perChapter);
  const idx = (n - 1) % ASSAULT.perChapter;
  const civ = chapterCivs(own)[chapter - 1];
  const { hero, mix, name, lore } = (civ ? CIV_VILLAGES[civ] : BORDER)[idx];
  return {
    no: n,
    chapter,
    civ,
    name,
    lore,
    level: villageLevel(n),
    layout: LAYOUTS[idx],
    seed: 1000 + n * 37 + (civ ? CIV_ORDER.indexOf(civ) * 7 : 0),
    hero: { heroId: hero, level: villageHeroLevel(n) },
    guard: mixArmy(mix, villageGuardSpace(n)),
    mix,
  };
}

/** Đối thủ máy ở Đấu người chơi có làng to như làng số mấy: làng có cấp tướng gần `level` nhất. */
export const botVillageNo = (level: number): number => Math.min(VILLAGE_COUNT, Math.max(1, Math.round((level - 2) / 3)));

/** Làng của đối thủ máy: to và mạnh theo cấp, phe và quân chọn theo `seed`. */
export function botSpec(level: number, seed: number): VillageSpec {
  const no = botVillageNo(level);
  const s = Math.abs(Math.floor(seed));
  const civ = CIV_ORDER[s % CIV_ORDER.length];
  // Kael là tướng độc quyền nên đối thủ máy không dùng.
  const pool = CIV_VILLAGES[civ].filter((v) => v.hero !== 'kael');
  const { hero, mix, lore } = pool[Math.floor(s / 5) % pool.length];
  return { ...villageSpec(no, null), civ, name: '', lore, layout: LAYOUTS[Math.floor(s / 25) % LAYOUTS.length], seed: s, hero: { heroId: hero, level }, guard: mixArmy(mix, villageGuardSpace(no)), mix };
}

// ------------------------------------------------------------ sao, của cải, phần thưởng

/** Ba mốc sao của một trận đánh làng. */
export const RAID_GOALS = ['Phá 50% làng', 'Hạ Nhà chính', 'Phá sạch làng'] as const;

/** Số sao: phá từ nửa làng, phá Nhà chính, phá sạch. */
export function starsFor(percent: number, townhallDown: boolean): number {
  return (percent >= 50 ? 1 : 0) + (townhallDown ? 1 : 0) + (percent >= 100 ? 1 : 0);
}

/** Của cải lấy được trong một trận. */
export interface RaidLoot {
  gold: number;
  wood: number;
  stone: number;
}

/** Của cải trong một làng còn nguyên. */
export function villageLoot(no: number): RaidLoot {
  const r = (v: number) => Math.round(v / 10) * 10;
  return { gold: r(320 + 190 * no), wood: r(220 + 120 * no), stone: r(180 + 125 * no) };
}

/** Phần của cải còn lại khi đã bị cướp `taken` (0..1). */
export const lootLeft = (taken: number): number => Math.max(ASSAULT.lootFloor, 1 - Math.min(1, Math.max(0, taken)));

export const starRewardId = (no: number, star: number): string => `assault:${no}:${star}`;

/** Thưởng lần đầu đạt sao thứ `star` (1..3) ở làng số `no`. */
export function starReward(no: number, star: number): { resources: Partial<Resources>; xp: number; heroXp: number } {
  const w = [0, 1, 1.3, 1.8][star] ?? 1;
  const r = (v: number) => Math.round((v * w) / 10) * 10;
  return {
    resources: { gold: r(160 + 75 * no), stone: r(90 + 42 * no), ...(star === 3 ? { knowledge: 2 + Math.floor(no / 2) } : {}) },
    xp: Math.round((18 + 7 * no) * w),
    heroXp: Math.round((45 + 20 * no) * w),
  };
}

/** Kinh nghiệm tướng mỗi trận, kể cả đánh lại: theo số sao vừa đạt. */
export const raidHeroXp = (no: number, stars: number): number => (stars > 0 ? Math.round((14 + 6 * no) * (0.5 + stars / 6)) : 0);
