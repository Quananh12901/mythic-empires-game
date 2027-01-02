/**
 * Thú triều: quái và boss kéo từng đợt vào chính làng của người chơi, không có đợt cuối. Năm đợt là một chặng, mỗi chặng
 * một bầy quái, đợt thứ năm có boss. Chặng thứ bảy trở đi quay lại bầy đầu, mạnh hơn và có hai boss.
 * File này giữ luật, danh sách đợt, số liệu từng loài và phần thưởng. Mô phỏng ở battle/assault: tide.ts (đợt quái),
 * tideBoss.ts (boss), zones.ts (vùng chiêu). Khoảng cách tính bằng ô lưới của làng, tốc độ bằng ô mỗi giây.
 */
import type { Resources } from '../core/types';
import type { RaidLoot, RaidTraits } from './assault';
import type { BlessingId } from './blessings';
import type { BossId, BossSkillId } from './bosses';
import type { ForestUnitId } from './forest';

export const TIDE = {
  /** Đợt đầu tới sau chừng này, và mỗi đợt báo hướng trước chừng này. */
  firstMs: 5000,
  warnMs: 4500,
  /** Quét sạch đợt trước thì đợt sau tới sau `clearMs`, hạ xong boss thì được nghỉ `restMs`. */
  clearMs: 4500,
  restMs: 11_000,
  /** Quét sạch một đợt trong chừng này thì mọi khoảng chờ tới đợt sau nhân với `hurry`: đội mạnh khỏi đứng đợi. */
  swiftMs: 10_000,
  hurry: 0.45,
  /** Chưa quét sạch thì đợt sau vẫn tới sau chừng này. */
  gapMs: 42_000,
  bossGapMs: 75_000,
  /** Số đợt trong một chặng; đợt cuối chặng có boss. */
  legWaves: 5,
  /** Số quái sống cùng lúc trên sân. Đủ rồi thì con sau chờ ngoài bìa rừng. */
  fieldCap: 34,
  /** Máu và sức đánh của quái nhân chừng này sau mỗi đợt. */
  growth: 1.13,
  /** Công trình còn đứng hồi chừng này máu sau mỗi đợt, và sau khi hạ boss. */
  mend: 0.06,
  restMend: 0.4,
  /** Cứ chừng này đợt thì được chọn một Ân Điển. */
  blessEvery: 2,
  /** Được bắt đầu từ đầu một chặng khi kỷ lục hơn đợt đó ít nhất chừng này. */
  headStart: 5,
} as const;

/** Ân Điển dùng ở Thú triều, và mức cộng của những thẻ có nghĩa khác so với Thủ thành. */
export const TIDE_BLESSINGS: readonly BlessingId[] = ['steel', 'wall', 'arrows', 'might', 'blood', 'horn', 'execute', 'frost', 'spirit'];
export const TIDE_BLESS = { arrows: 0.35, wallHeal: 0.3, wallCut: 0.15, hornHp: 0.2 } as const;
/** Lời ghi trên thẻ khi khác bản gốc ở config/blessings.ts. */
export const TIDE_BLESSING_TEXT: Partial<Record<BlessingId, string>> = {
  steel: 'Lính gác gây thêm 25% sát thương.',
  wall: 'Công trình còn đứng hồi 30% máu ngay và nhận ít hơn 15% sát thương.',
  arrows: 'Tháp canh bắn mạnh hơn 35%.',
  horn: 'Lính gác đã gục quay lại ngay. Lính gác có thêm 20% máu.',
};

// ------------------------------------------------------------ các loài quái

export type BeastId = Exclude<ForestUnitId, BossId>;

export interface BeastDef {
  /** Số liệu ở đợt 1. */
  hp: number;
  atk: number;
  def: number;
  /** Tính nết trên sân; `space` là số chỗ một con chiếm trong đợt. */
  traits: RaidTraits;
  /** Lối đánh, hiện ở trang chuẩn bị. */
  text: string;
}

const beast = (hp: number, atk: number, def: number, t: Partial<RaidTraits>, text: string): BeastDef => ({
  hp,
  atk,
  def,
  traits: { space: 1, speed: 2.4, range: 0.8, prefer: 'any', preferMult: 1, splash: 0, ...t },
  text,
});

export const BEASTS: Record<BeastId, BeastDef> = {
  wolf: beast(170, 17, 4, { speed: 3.4 }, 'Chạy nhanh, cắn người đứng gần nhất.'),
  alphaWolf: beast(470, 30, 12, { space: 3, speed: 3, range: 0.9 }, 'Sói đầu đàn, dai gấp ba sói thường.'),
  salamander: beast(210, 20, 6, { speed: 3.1, prefer: 'resource', preferMult: 1.5 }, 'Chạy thẳng tới kho và mỏ.'),
  lavaGolem: beast(860, 40, 26, { space: 5, speed: 1.6, range: 1.1, prefer: 'defense', splash: 1.3 }, 'Da đá, đi chậm, tìm tháp canh mà đập.'),
  snowWolf: beast(195, 18, 5, { speed: 3.5 }, 'Cắn ai thì người đó đi chậm lại.'),
  iceSprite: beast(200, 24, 4, { space: 2, speed: 2.4, range: 4.2, prefer: 'defense' }, 'Bắn băng từ xa vào tháp canh. Tháp trúng băng bắn thưa hơn.'),
  yeti: beast(820, 42, 18, { space: 5, speed: 1.8, range: 1.1, prefer: 'defense', splash: 1.2 }, 'Đấm tháp canh, trúng cả nhà đứng cạnh.'),
  scarab: beast(120, 13, 8, { speed: 3.6, range: 0.7, prefer: 'resource', preferMult: 1.5 }, 'Đi cả đàn, gặm kho và mỏ.'),
  mummy: beast(270, 24, 10, { space: 2, speed: 2 }, 'Gục lần đầu sẽ đứng dậy với gần nửa máu.'),
  scorpion: beast(680, 34, 24, { space: 4, speed: 2.5, range: 1 }, 'Giáp dày, chích độc làm mất máu dần.'),
  shadowRunner: beast(160, 18, 4, { speed: 4, prefer: 'resource', preferMult: 1.5 }, 'Con nhanh nhất, chạy thẳng tới kho.'),
  shadowSoldier: beast(330, 32, 10, { space: 2, speed: 2.4, range: 0.9 }, 'Đánh người giữ làng trước rồi mới phá nhà.'),
  shadowBrute: beast(900, 44, 24, { space: 5, speed: 1.6, range: 1.1, prefer: 'defense', splash: 1.3 }, 'Mỗi cú đập trúng cả cụm nhà.'),
};

export const isBeast = (id: ForestUnitId): id is BeastId => id in BEASTS;

/** Quái và boss nhận hệ số này ở đợt `n`. */
export const tidePower = (n: number): number => TIDE.growth ** (Math.max(1, n) - 1);

// ------------------------------------------------------------ boss

export interface TideBossDef {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  /** Bộ chiêu ở Thú triều; tên, nhịp và tư thế lấy ở config/bosses.ts. */
  moves: readonly BossSkillId[];
  /** Cách đánh, hiện ở trang chuẩn bị. */
  tip: string;
  /** Cách đánh trên sân trống (Vượt ải, Tháp), khi lời ở trên có nhắc tới nhà và tháp canh. */
  fieldTip?: string;
}

export const TIDE_BOSSES: Record<BossId, TideBossDef> = {
  treantBoss: {
    hp: 2250,
    atk: 23,
    def: 24,
    speed: 1.15,
    moves: ['forestWrath', 'rootSlam', 'rootCage', 'sporeField', 'rootSpear'],
    tip: 'Rễ trồi lên dưới chân từng tướng. Từ nửa máu trở xuống, cả vùng quanh nó sẽ nổ, chỉ vòng lá xanh là an toàn.',
  },
  infernoLord: {
    hp: 2500,
    atk: 24,
    def: 30,
    speed: 1.1,
    moves: ['meteorRain', 'fireRings', 'lavaHammer', 'fireChain'],
    tip: 'Nện búa để lại vũng dung nham. Vòng lửa nổ từ ngoài vào trong, đợi vòng ngoài nổ xong thì bước ra đó.',
  },
  frostQueen: {
    hp: 2400,
    atk: 23,
    def: 26,
    speed: 1.15,
    moves: ['blizzardEye', 'iceBloom', 'iceLance', 'iceWall'],
    tip: 'Hoa băng làm tháp canh ngừng bắn. Khi bão nổi lên thì đứng sát Nữ Hoàng.',
    fieldTip: 'Hoa băng nở dưới chân từng tướng, rời chỗ đang đứng ngay. Khi bão nổi lên thì đứng sát Nữ Hoàng.',
  },
  pharaoh: {
    hp: 2050,
    atk: 24,
    def: 26,
    speed: 1.1,
    moves: ['raBeam', 'sunMark', 'sunSweep', 'quicksand', 'scarabCall'],
    tip: 'Mặt trời đặt trên đầu tướng sẽ nổ, hãy chạy xa nhà mình. Pharaoh gục lần đầu thì đứng dậy.',
    fieldTip: 'Mặt trời đặt trên đầu tướng sẽ nổ, hãy chạy xa đồng đội. Pharaoh gục lần đầu thì đứng dậy.',
  },
  shadowLord: {
    hp: 2650,
    atk: 25,
    def: 28,
    speed: 1.2,
    moves: ['blackHole', 'shadowStep', 'darkHammer', 'shadowLegion'],
    tip: 'Tan vào bóng tối rồi hiện ra cạnh tướng yếu máu nhất. Hố đen hút người vào giữa, chạy ngược ra ngoài.',
  },
  voMinh: {
    hp: 3000,
    atk: 26,
    def: 30,
    speed: 1.15,
    moves: ['memoryTide', 'hushBell', 'mindOrbs'],
    tip: 'Chuông Lặng làm tướng không tung được chiêu và tháp ngừng bắn. Sóng quên lãng lan từ trong ra ngoài.',
    fieldTip: 'Chuông Lặng làm tướng không tung được chiêu. Sóng quên lãng lan từ trong ra ngoài, đợi sóng qua rồi bước vào trong.',
  },
};

/** Lời nhắc cách né khi sân làng khác Đấu trường. Chiêu không có ở đây thì dùng lời gốc ở config/bosses.ts. */
export const TIDE_HINTS: Partial<Record<BossSkillId, string>> = {
  sunMark: 'Mang mặt trời ra xa nhà!',
  sunSweep: 'Bước vào tia vừa tắt!',
  memoryTide: 'Đợi sóng qua rồi bước vào trong!',
};

/** Số liệu chung của boss trên sân làng. */
export const TIDE_BOSS = {
  /** Tầm với và bán kính của cú đánh thường. */
  range: 1.7,
  splash: 1.3,
  /** Đánh thường vào công trình thì nhân chừng này. */
  vsBuilding: 4,
  /** Gặp người trong chừng này ô thì dừng lại đánh. */
  foeTiles: 4.2,
  /** Chỉ tung chiêu khi có ai hoặc nhà nào trong chừng này ô. */
  castTiles: 9.5,
  /** Khoảng nghỉ giữa hai chiêu và nhịp ra chiêu theo giai đoạn 1, 2, 3. */
  gap: [2800, 2200, 1700],
  haste: [1, 0.92, 0.82],
  /** Sang giai đoạn: đứng gồng, dựng khiên bằng phần máu này và đẩy người ra xa. */
  braceMs: 1300,
  braceShield: 0.06,
  roarTiles: 3.6,
  roarPush: 2.2,
  /** Choáng chỉ ăn chừng này phần, và sau đó boss miễn choáng một lúc. */
  stunKeep: 0.35,
  stunLockMs: 4000,
  /** Vùng chiêu trúng lính gác, Phó tướng, thức thần, công trình chỉ tính chừng này phần sát thương. */
  vsSoldier: 0.45,
  vsSub: 0.8,
  vsShiki: 0.6,
  vsHouse: 0.6,
  /** Chiêu lớn phủ cả vùng rộng thì công trình chỉ chịu chừng này phần. */
  vsHouseWide: 0.25,
} as const;

// ------------------------------------------------------------ các chặng

export interface TideLeg {
  /** Số chặng, từ 1. */
  no: number;
  name: string;
  /** Con nhỏ đi đông, con đánh kiểu riêng, con to. */
  light: readonly BeastId[];
  odd: readonly BeastId[];
  heavy: readonly BeastId[];
  bosses: readonly BossId[];
}

type LegPlan = Omit<TideLeg, 'no' | 'bosses'> & { boss: BossId };
const LEGS: readonly LegPlan[] = [
  { name: 'Bầy rừng nguyền', light: ['wolf'], odd: [], heavy: ['alphaWolf'], boss: 'treantBoss' },
  { name: 'Bầy hang lửa', light: ['salamander'], odd: ['wolf'], heavy: ['lavaGolem'], boss: 'infernoLord' },
  { name: 'Bầy băng nguyên', light: ['snowWolf'], odd: ['iceSprite'], heavy: ['yeti'], boss: 'frostQueen' },
  { name: 'Bầy lăng mộ', light: ['scarab'], odd: ['mummy'], heavy: ['scorpion'], boss: 'pharaoh' },
  { name: 'Bầy bóng tối', light: ['shadowRunner'], odd: ['shadowSoldier'], heavy: ['shadowBrute'], boss: 'shadowLord' },
  { name: 'Bầy quên lãng', light: ['snowWolf', 'scarab', 'shadowRunner'], odd: ['iceSprite', 'mummy', 'shadowSoldier'], heavy: ['yeti', 'scorpion', 'shadowBrute'], boss: 'voMinh' },
];
export const TIDE_LEGS = LEGS.length;

/** Chặng của đợt `n`. Từ chặng thứ bảy, boss của chặng đi cùng boss của chặng trước nó. */
export function tideLeg(n: number): TideLeg {
  const i = Math.floor((Math.max(1, Math.floor(n)) - 1) / TIDE.legWaves);
  const { boss, ...plan } = LEGS[i % LEGS.length];
  return { ...plan, no: i + 1, bosses: i < LEGS.length ? [boss] : [boss, LEGS[(i + LEGS.length - 1) % LEGS.length].boss] };
}

/** Đợt `n` có boss không. */
export const isBossWave = (n: number): boolean => n > 0 && n % TIDE.legWaves === 0;

/** Những đợt được chọn làm đợt mở đầu khi kỷ lục là `best`: đợt 1, và đầu các chặng đã qua đủ xa. */
export function tideStarts(best: number): number[] {
  const out = [1];
  for (let n = 1 + TIDE.legWaves; n + TIDE.headStart <= best; n += TIDE.legWaves) out.push(n);
  return out;
}

/** Số Ân Điển được chọn sẵn khi trận bắt đầu từ đợt `from`, bằng số đã có nếu đánh từ đợt 1. */
export const tideGifts = (from: number): number => Math.floor((from - 1) / TIDE.blessEvery);

export interface TidePack {
  /** Hướng tràn tới, tính từ tâm làng theo ô lưới (radian). */
  angle: number;
  /** Con to đi trước. */
  beasts: BeastId[];
  boss: BossId | null;
}

export interface TideWave {
  n: number;
  leg: TideLeg;
  bosses: readonly BossId[];
  packs: TidePack[];
}

/** Số của ngày hôm nay theo giờ máy, làm `seed` cho hướng quái tới. */
export function tideSeed(now: number): number {
  const d = new Date(now);
  return d.getMonth() * 31 + d.getDate();
}

/** Số chỗ quái của đợt `n`, chưa kể boss. Đo bằng người lái giả: làng mới trụ 4 đợt, làng Nhà chính cấp 10 khoảng 14, cuối game 25 tới 30. */
export const tideSpace = (n: number): number => Math.min(44, Math.round(6 + 1.4 * n));

/** Phần chỗ của con nhỏ, con lạ và con to trong từng đợt của chặng, kèm hệ số đông thưa. */
const SHARES = [
  { light: 1, odd: 0, heavy: 0, size: 1 },
  { light: 0.55, odd: 0.45, heavy: 0, size: 1 },
  { light: 0.45, odd: 0.1, heavy: 0.45, size: 1 },
  { light: 0.7, odd: 0.3, heavy: 0, size: 1.25 },
  { light: 0.6, odd: 0.4, heavy: 0, size: 0.5 },
] as const;

const roll = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Đợt `n` tới từ mấy phía. */
export const tideSides = (n: number): number => (n <= 3 ? 1 : n <= 12 ? 2 : 3);

/** Đợt quái số `n`. `seed` đổi theo ngày nên mỗi ngày bầy quái tới từ những hướng khác. */
export function tideWave(n: number, seed = 0): TideWave {
  const wave = Math.max(1, Math.floor(n));
  const leg = tideLeg(wave);
  const k = (wave - 1) % TIDE.legWaves;
  const share = SHARES[k];
  const bosses = isBossWave(wave) ? leg.bosses : [];
  let left = Math.max(3, Math.round(tideSpace(wave) * share.size));
  const total = left;
  const list: BeastId[] = [];
  const take = (pool: readonly BeastId[], space: number) => {
    // Bầy có nhiều loài thì xoay vòng cho con nào cũng có mặt.
    for (let i = 0; pool.length && left > 0; i++) {
      const id = pool[(i + wave) % pool.length];
      const s = BEASTS[id].traits.space;
      if (s > left || s > space + 0.5) break;
      space -= s;
      left -= s;
      list.push(id);
    }
  };
  // Mỗi đợt "con to" có ít nhất một con, dù đợt còn nhỏ.
  if (share.heavy) take(leg.heavy, Math.max(BEASTS[leg.heavy[wave % leg.heavy.length]].traits.space, total * share.heavy));
  take(leg.odd.length ? leg.odd : leg.light, total * share.odd);
  take(leg.light, left);

  const sides = Math.max(1, Math.min(tideSides(wave) - (k === 0 ? 1 : 0), list.length + bosses.length));
  // Góc vàng: hai đợt liền nhau luôn tới từ hai phía khác nhau.
  const base = roll(seed * 3.7 + 1) * Math.PI * 2 + wave * 2.4;
  const packs: TidePack[] = Array.from({ length: sides }, (_, i) => ({
    angle: (base + (i * Math.PI * 2) / sides + (roll(wave * 13 + i * 5 + seed) - 0.5) * 0.7) % (Math.PI * 2),
    beasts: [],
    boss: bosses[i] ?? null,
  }));
  list.forEach((id, i) => packs[(i + (bosses.length ? bosses.length : 0)) % sides].beasts.push(id));
  return { n: wave, leg, bosses, packs };
}

/** Các loài quái có thể gặp tới hết đợt `n`, để tải sẵn tranh. */
export function tideUnits(from: number, to: number): ForestUnitId[] {
  const out = new Set<ForestUnitId>();
  for (let n = from; n <= to; n++) {
    const w = tideWave(n);
    for (const p of w.packs) for (const b of p.beasts) out.add(b);
    for (const b of w.bosses) out.add(b);
    // Boss gọi thêm quân.
    if (w.bosses.includes('pharaoh')) out.add('scarab');
    if (w.bosses.includes('shadowLord')) out.add('shadowSoldier');
  }
  return [...out];
}

// ------------------------------------------------------------ phần thưởng

/** Mã thưởng lần đầu quét sạch đợt `n`. */
export const tideRewardId = (n: number): string => `tide:wave:${n}`;

export interface TideReward {
  resources: Partial<Resources>;
  xp: number;
  heroXp: number;
}

/** Thưởng lần đầu quét sạch đợt `n`. Đợt có boss được gấp đôi. */
export function tideReward(n: number): TideReward {
  const boss = isBossWave(n) ? 2 : 1;
  const r = (v: number) => Math.round((v * boss) / 5) * 5;
  return {
    resources: { gold: r(170 + 60 * n), wood: r(90 + 30 * n), stone: r(80 + 28 * n), knowledge: (2 + Math.floor(n / 3)) * boss },
    xp: Math.round((16 + 6 * n) * boss),
    heroXp: Math.round((30 + 12 * n) * boss),
  };
}

/** Của nhặt được trong trận có `cleared` đợt đã quét sạch, trận nào cũng có. */
export function tideLoot(cleared: number): RaidLoot & { heroXp: number } {
  const n = Math.max(0, Math.floor(cleared));
  return { gold: 90 * n, wood: 40 * n, stone: 36 * n, heroXp: 18 * n };
}
