/**
 * Đánh làng: kéo quân sang làng địch, thả quân quanh rìa rồi phá công trình để lấy sao và của cải.
 * File này giữ luật, danh sách 25 làng, chỗ quân và phần thưởng. Cách dựng một làng ở systems/villageGen.ts,
 * mô phỏng trận ở battle/assault. Khoảng cách tính bằng ô lưới của làng (44×44), tốc độ bằng ô mỗi giây.
 */
import type { BuildingTypeId, Resources } from '../core/types';
import { troopDef, type TroopDef } from './army';
import { BUILDINGS } from './buildings';
import { CIV_ORDER, CIVS, type CivId } from './civilizations';
import { durability, MAX_LEVEL } from './evolution';
import type { HeroId } from './heroes';
import { CIV_SIEGE_HERO } from './siegeCivs';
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
  /** Máu công trình trong trận so với Độ bền ghi ở bảng công trình. */
  hp: { townhall: 1.5, defense: 1.15, wall: 1.5, other: 1 },
  /** Tướng, phó tướng và thức thần đánh công trình chỉ tính chừng này sát thương, để lính vẫn có việc. */
  heroVsBuilding: 0.5,
  /** Chiêu của tướng quét trúng tường gần đó, tính chừng này sát thương của một đòn. */
  skillVsWall: 1.6,
} as const;

export const VILLAGE_COUNT = ASSAULT.chapters * ASSAULT.perChapter;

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

/** Số lính giữ làng ở trong một Doanh trại, chạy ra khi địch tới gần. */
export const garrisonSize = (level: number): number => 2 + Math.floor(level / 4);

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

export function raidHp(type: BuildingTypeId, level: number): number {
  const role = buildingRole(type);
  const mult = role === 'townhall' ? ASSAULT.hp.townhall : role === 'defense' ? ASSAULT.hp.defense : role === 'wall' ? ASSAULT.hp.wall : ASSAULT.hp.other;
  return Math.round(durability(BUILDINGS[type].baseDurability, level) * mult);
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
  /** Tướng giữ làng cuối mỗi chương. */
  hero?: { heroId: HeroId; level: number };
}

interface VillageName {
  name: string;
  lore: string;
}

const BORDER: readonly VillageName[] = [
  { name: 'Trại Tiều Phu', lore: 'Vài nóc nhà ven rừng, một chòi tên và một khẩu pháo cũ.' },
  { name: 'Làng Chài Bến Vắng', lore: 'Dân chài dựng tường quanh Nhà chính, còn mỏ và nhà dân để trống.' },
  { name: 'Xóm Đá Xanh', lore: 'Thợ đá xây những khoang tường nhỏ, mỗi khoang giữ một góc làng.' },
  { name: 'Đồn Gác Biên Thùy', lore: 'Máy ném đá đặt giữa đồn, đừng dồn quân vào một chỗ.' },
  { name: 'Sơn Trại Hắc Phong', lore: 'Sào huyệt của giặc núi, hai lớp tường bọc quanh kho của.' },
];

const CIV_VILLAGES: Record<CivId, readonly VillageName[]> = {
  hoaquason: [
    { name: 'Bản Hầu Nhi', lore: 'Bầy khỉ nhỏ canh bản, chạy ra từ Doanh trại ngay khi thấy người lạ.' },
    { name: 'Xóm Cầu Mây', lore: 'Nhà cửa trải dài theo suối, tháp canh nằm hai đầu xóm.' },
    { name: 'Vườn Đào Cấm', lore: 'Mỗi vườn đào có tường riêng và một ổ phòng thủ.' },
    { name: 'Thôn Suối Bạc', lore: 'Bốn khoang tường chụm vào giữa, phá đúng khoang là tới Nhà chính.' },
    { name: 'Kinh Trại Mỹ Hầu', lore: 'Tôn Ngộ Không ở nhà. Tường dày, tháp dày, đánh từ từ.' },
  ],
  longtoc: [
    { name: 'Làng Vảy Đồng', lore: 'Long Vệ đi tuần quanh Doanh trại, giáp dày khó hạ.' },
    { name: 'Xóm Hang Lửa', lore: 'Nhà dựng dọc khe núi, Hỏa Pháo chặn hai đầu khe.' },
    { name: 'Bến Long Giang', lore: 'Kho của nằm trong các khoang tường sát bờ sông.' },
    { name: 'Thôn Nanh Rồng', lore: 'Nỏ Thần nhắm kẻ to nhất. Đừng để Khổng Lồ đi một mình.' },
    { name: 'Kinh Trại Long Vương', lore: 'Kael giữ trại. Hai lớp tường và đủ mọi loại tháp.' },
  ],
  tamquoc: [
    { name: 'Đồn Điền Hứa Xương', lore: 'Ruộng lúa bao quanh đồn, kho lương nằm sau tường.' },
    { name: 'Thôn Đào Viên', lore: 'Ba dãy nhà song song, tháp tên rải đều từng dãy.' },
    { name: 'Trại Lương Ô Sào', lore: 'Lương thảo chất trong các khoang tường, Đạo Tặc rất thích.' },
    { name: 'Bến Xích Bích', lore: 'Máy ném đá giữ bến, quân đông mà đi chậm là lãnh đủ.' },
    { name: 'Kinh Trại Lạc Dương', lore: 'Lữ Bố trấn giữ. Phá lớp tường ngoài trước khi mất hết quân.' },
  ],
  nguyettoc: [
    { name: 'Xóm Vườn Quế', lore: 'Xóm nhỏ dưới gốc quế, Trụ Băng làm quân đi chậm lại.' },
    { name: 'Làng Đèn Sao', lore: 'Đèn thắp sáng ba dãy phố, bẫy chông giấu dưới đất.' },
    { name: 'Thôn Thỏ Ngọc', lore: 'Mỗi khoang tường có một tháp canh và một bầy thỏ kiếm sĩ.' },
    { name: 'Bến Sông Ngân', lore: 'Tháp Sấm giữ bến, quân đứng gần nhau dễ trúng sét lan.' },
    { name: 'Kinh Trại Quảng Hàn', lore: 'Chú Cuội ngồi dưới gốc đa giữ trại. Mang theo lính hồi máu.' },
  ],
  hoangco: [
    { name: 'Làng Dược Cốc', lore: 'Vườn thuốc ở ngoài, lò luyện đan ở trong lớp tường.' },
    { name: 'Thôn Kiếm Trủng', lore: 'Ba dãy mộ kiếm, tháp dựng xen giữa các dãy.' },
    { name: 'Trại Đan Lô', lore: 'Mỗi khoang tường giữ một lò đan, tháp canh đặt sát lò.' },
    { name: 'Đồi Phù Văn', lore: 'Tháp Sấm và Trụ Băng đứng cạnh nhau, vào là chậm, chậm là trúng sét.' },
    { name: 'Kinh Trại Thánh Địa', lore: 'Diệp Phàm thủ trại. Đây là làng khó nhất, hãy đem hết quân.' },
  ],
};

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
  const text = (civ ? CIV_VILLAGES[civ] : BORDER)[idx];
  return {
    no: n,
    chapter,
    civ,
    ...text,
    level: villageLevel(n),
    layout: LAYOUTS[idx],
    seed: 1000 + n * 37 + (civ ? CIV_ORDER.indexOf(civ) * 7 : 0),
    ...(civ && idx === ASSAULT.perChapter - 1 ? { hero: { heroId: CIV_SIEGE_HERO[civ], level: villageHeroLevel(n) } } : {}),
  };
}

// ------------------------------------------------------------ sao, của cải, phần thưởng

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
