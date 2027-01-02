/**
 * Long Huyết, tầm của chiêu 1, Bão Quyền, Long Thần Truy Kích và Pháp Tướng Quyền của Kael (01/01/2027).
 *
 * Chủ game yêu cầu: không còn bấm một cái là hóa rồng. Kael đánh để tích Long Huyết, đầy rồi thì người chơi bấm vào Kael để hóa rồng, không bấm thì vẫn là người (yêu cầu ngày 02/01/2027).
 * Phó tướng và Kael của máy đầy là tự hóa. Nút thứ ba là Bão Quyền ở hình người;
 * khi là rồng thì nút đó là Pháp Tướng Quyền, tung xong là trở về hình người. Dạng rồng không có giới hạn giờ (yêu cầu ngày 02/01/2027):
 * người chơi không bấm nút đó thì Kael là rồng tới khi gục hoặc hết trận. Máy không bao giờ bấm thay cho tướng đang được cầm.
 *
 * La Hầu đập mặt trời càng sớm càng mạnh. Kael thì ngược lại: càng đánh trúng nhiều trong lúc là rồng, pháp tướng lửa càng đấm nhiều cú.
 *
 * Số liệu các chiêu có từ trước ở SKILL_TUNING (config/heroes.ts). Tệp này chỉ có phần dùng chung cho mọi loại trận.
 */
export const KAEL = {
  blood: {
    /** Hình người: mỗi lần ra đòn trúng thì thêm chừng này, không nhân theo số kẻ trúng. Đủ 100 là hóa rồng. */
    feed: { basic: 4, combo: 1.8, thienlong: 9, storm: 5, blast: 12, hurt: 1.2, kill: 5 },
    /** Bị đánh dồn dập thì mỗi quãng này (ms) chỉ tính một lần. */
    hurtEvery: 300,
    /** Trí Chiến chỉ có vài lượt nên tích nhanh gấp bấy nhiêu. */
    witsFeed: 2,
  },
  /** Tiếng gầm lúc hóa rồng: đánh văng và làm choáng kẻ đứng quanh. */
  roar: { radius: 230, mult: 1.3, stun: 600, push: 46 },
  /** Hóa rồng xong thì chờ chừng này mới tung được Pháp Tướng Quyền, kẻo đang bấm dồn Bão Quyền lại mất luôn dạng rồng. */
  lockMs: 2500,
  /**
   * Tầm của chiêu 1: Bách Liệt Quyền ở hình người, Cuồng Long Loạn Vũ ở dạng rồng. Chủ game yêu cầu 02/01/2027: bấm là ra đòn, không phải chờ áp sát.
   * Khoảng cách đo tới mép thân địch. Địch ở trong `call` thì ra chiêu ngay lúc bấm. Còn xa hơn `stand` thì trong `slideMs` đầu chiêu Kael trượt tới đó.
   * Xa hơn `call` thì lệnh được giữ, chạy tới trong `call` là ra. Máy tự bấm khi địch ở trong `think`. Đứng yên một chỗ thì đấm tới `reach`.
   */
  flurry: {
    slideMs: 90,
    human: { call: 420, stand: 62, think: 160, reach: 110 },
    dragon: {
      call: 900,
      stand: 360,
      think: 220,
      /** Mưa nắm đấm bay xa chừng này về phía kẻ bị nhắm, đường bay rộng `half` mỗi bên. */
      reach: 420,
      half: 80,
      /** Kẻ ở xa, chỉ đứng trên đường bay, ăn chừng này phần sát thương. Kẻ bị nhắm và kẻ đứng sát quanh thân ăn đủ. */
      spill: 0.5,
      /** Nắm đấm rời tay trước lúc trúng chừng này (ms). Chỉ để vẽ. */
      flyMs: 60,
    },
  },
  /**
   * Bão Quyền (ms). Lao tới, lướt qua lại quanh một kẻ địch theo hình sao tám cánh, tới mỗi đầu cánh thì đấm vào giữa (`hits` cú từ `from`, cách nhau `gap`).
   * Tới `coilAt` đứng lại trước mặt lấy đà, tới `lastAt` tung cú đấm nổ. Từ lúc lao đi tới cú đấm nổ không trúng đòn.
   */
  storm: {
    cooldown: 9000,
    /** Máy tự tung khi địch ở trong chừng này. Người chơi bấm thì trên sân làng lao xa được tới `far`, ở Đấu trường chỗ nào cũng tới. */
    range: 620,
    far: 900,
    from: 300,
    gap: 125,
    hits: 8,
    travel: 70,
    coilAt: 1240,
    lastAt: 1520,
    duration: 1960,
    /** Vòng tròn Kael chạy quanh đích, và vùng trúng đòn quanh đích. */
    ring: 122,
    radius: 165,
    mult: 0.42,
    sideMult: 0.26,
    lastRadius: 200,
    lastMult: 2.5,
    lastSideMult: 1.6,
    stun: 900,
    /** Đích gục giữa chừng thì chuyển sang kẻ gần nhất trong chừng này. */
    hop: 340,
  },
  /**
   * Long Thần Truy Kích (ms), chiêu 2 của dạng rồng. Chùn gối rồi bứt tốc tới, đấm một cú là đổi chỗ, tới chỗ mới lại đấm:
   * `hops` cú từ `from`, cách nhau `gap`. Mỗi cú gài một vết ám kình vào kẻ bị đấm thẳng. Tới `slideAt` trượt lùi lấy đà,
   * từ `dashAt` lao xuyên qua kẻ dính nhiều nhất (đấm trúng ở `lastAt`), tới `burstAt` mọi vết nổ cùng lúc.
   * Từ lúc bứt tốc tới lúc nổ không trúng đòn.
   */
  chase: {
    /** Cú đầu lao xa bao nhiêu cũng tới. Từ cú thứ hai chỉ tìm người trong chừng này. */
    range: 560,
    from: 240,
    rush: 110,
    gap: 155,
    travel: 85,
    hops: 10,
    slideAt: 1705,
    slideMs: 130,
    dashAt: 1860,
    lastAt: 1950,
    dashEnd: 2010,
    burstAt: 2090,
    duration: 2350,
    /** Đứng cách đích chừng này khi đấm. Mỗi lần đổi chỗ phải đi ít nhất `minHop`. */
    stand: 74,
    minHop: 110,
    slide: 80,
    /** Mỗi cú đấm lan tới những kẻ đứng quanh đích. */
    radius: 112,
    mult: 0.46,
    sideMult: 0.16,
    /** Cú đấm lúc lao xuyên qua. */
    lastMult: 0.8,
    /** Ám kình nổ: `burst` cộng thêm `perMark` cho mỗi vết, luôn chí mạng. */
    burst: 0.6,
    perMark: 0.2,
    crit: 1.5,
    stun: 2000,
    /** Lúc nổ làm hỏng công trình ở gần. */
    wreck: 6,
  },
  /**
   * Pháp Tướng Quyền (ms). Nhảy lên, sau lưng hiện pháp tướng lửa của chính mình; từ `rainAt`, trong `rainMs`, nó đấm luân phiên hai tay,
   * mỗi nắm đấm lửa rơi xuống sau `fallMs`. Tới `mergeAt` pháp tướng nhập vào Kael, `diveAt` lao xuống, `blastAt` nổ vòng lửa rồi về hình người.
   */
  avatar: {
    leapAt: 200,
    leapEnd: 520,
    rainAt: 680,
    rainMs: 1300,
    fallMs: 200,
    mergeAt: 2140,
    diveAt: 2400,
    blastAt: 2580,
    duration: 3200,
    /** Số nắm đấm: có sẵn `base`, cứ `per` lần đánh trúng khi là rồng thì thêm một, nhiều nhất `max`. */
    base: 8,
    per: 4,
    max: 16,
    /** Chọn người để đấm trong chừng này quanh đích, và mỗi nắm đấm trúng những ai đứng quanh chỗ nó rơi. */
    reach: 620,
    fistRadius: 105,
    fistMult: 0.42,
    /** Cả sân chùn chân trong lúc mưa đấm. */
    slow: 1700,
    radius: 420,
    mult: 3.6,
    stun: 1400,
    /** Về hình người rồi thì Bão Quyền chờ chừng này. */
    rest: 4000,
  },
} as const;

type Spot = { x: number; y: number };

/** Một lượt Long Thần Truy Kích của Kael tự đánh (Phó tướng, tướng địch trên sân): đang ở chặng nào, từ đâu tới đâu, nhắm ai, ai mang mấy vết ám kình. */
export interface ChaseRun {
  leg: number;
  from: Spot;
  to: Spot;
  prey?: object;
  /** Tới nơi thì quay mặt về phía này. */
  look?: 1 | -1;
  marks: Map<object, number>;
}

/** Phần trạng thái riêng của Kael, nằm cùng chỗ với dạng khổng lồ của các tướng khác để đi theo tướng khi đổi người điều khiển. */
export interface BloodState {
  /** Long Huyết, 0 tới 100. Chỉ hình người mới tích, hóa rồng là dùng hết. */
  blood?: number;
  /** Người chơi đã bấm hóa rồng, chờ rảnh tay là hóa. */
  wake?: boolean;
  /** Trong lần hóa rồng này đã ra đòn trúng bao nhiêu lần. */
  dragonHits?: number;
  /** Lần gần nhất tính một đòn trúng và tính một lần bị đánh. */
  bloodAt?: number;
  woundAt?: number;
  chase?: ChaseRun;
}

export type Blooded = BloodState & { dragon?: boolean };
export type BloodSource = keyof typeof KAEL.blood.feed;

/** Hình người: Long Huyết tăng vì `what`, lúc `now`. Dạng rồng: đếm thêm một đòn trúng. Nhiều kẻ trúng cùng một lúc chỉ tính một lần. `times`: nhân lượng tích. */
export function feedBlood(f: Blooded, what: BloodSource, now: number, times = 1): void {
  const c = KAEL.blood;
  if (what === 'hurt') {
    if (f.dragon || now < (f.woundAt ?? -1e9) + c.hurtEvery) return;
    f.woundAt = now;
  } else if (what !== 'kill') {
    if (f.bloodAt === now) return;
    f.bloodAt = now;
  }
  if (!f.dragon) f.blood = Math.min(100, (f.blood ?? 0) + c.feed[what] * times);
  else if (what !== 'kill') f.dragonHits = (f.dragonHits ?? 0) + 1;
}

/** Đủ Long Huyết và còn ở hình người: tới lúc hóa rồng. */
export const isBloodFull = (f: Blooded): boolean => !f.dragon && (f.blood ?? 0) >= 100;

/** Vừa hóa rồng: dùng hết Long Huyết, bắt đầu đếm đòn trúng. Tiếng gầm trúng ngay lúc này không tính. */
export function wakeDragon(f: Blooded, now: number): void {
  f.dragon = true;
  f.wake = false;
  f.blood = f.dragonHits = 0;
  f.bloodAt = now;
}

/** Trở về hình người, hoặc gục: tích lại từ đầu. */
export function sleepDragon(f: Blooded): void {
  f.dragon = f.wake = false;
  f.blood = f.dragonHits = undefined;
}

/** Đổi tướng giữa trận: Long Huyết và số đòn trúng của dạng rồng đi theo Kael sang thân mới. Thân cũ trống. */
export function moveBlood(from: Blooded, to: Blooded): void {
  to.blood = from.blood;
  to.dragonHits = from.dragonHits;
  to.bloodAt = from.bloodAt;
  from.blood = from.dragonHits = from.wake = undefined;
}

const F = KAEL.flurry;
/** Số liệu tầm của chiêu 1 theo dạng đang mang. */
export const flurryOf = (dragon: boolean): { call: number; stand: number; think: number; reach: number } => (dragon ? F.dragon : F.human);

/**
 * Chỗ Kael trượt tới lúc mở chiêu 1 cho địch vừa tầm đấm, null khi đã vừa tầm. `gap`: khoảng cách tới mép thân địch, `far`: tới giữa thân.
 * Hình người đấm tay không nên vào đứng cạnh địch, ngang hàng với nó. Dạng rồng chỉ cần tới gần thêm theo đường thẳng.
 */
export function flurrySlide(by: Spot, foe: Spot, gap: number, far: number, dragon: boolean): Spot | null {
  const { stand } = flurryOf(dragon);
  const need = gap - stand;
  // Lệch ít thì đứng nguyên, khỏi giật chân.
  if (need < 20) return null;
  if (!dragon) return { x: foe.x + (by.x <= foe.x ? -1 : 1) * (stand + far - gap), y: foe.y };
  const k = need / Math.max(1, far);
  return { x: by.x + (foe.x - by.x) * k, y: by.y + (foe.y - by.y) * k };
}

/** Sân đang đánh: chiều sâu nén bao nhiêu lần, và phần thân địch lồi ra so với người thường. */
export interface FlurryField<T> {
  flat: number;
  bulk(e: T): number;
}
const gapTo = <T extends Spot>(by: Spot, e: T, g: FlurryField<T>): number => Math.hypot(e.x - by.x, (e.y - by.y) * g.flat) - g.bulk(e);
/** Công trình và đồ vật trên sân. */
const isThing = (e: object): boolean => ('struct' in e && !!e.struct) || ('prop' in e && !!e.prop);

/**
 * Mỗi nhịp mưa nắm đấm nhắm vào ai: kẻ đang bị nhắm `held`. Nó gục hoặc ra khỏi tầm thì chuyển sang kẻ gần nhất trong tầm, hết người mới tới đồ vật.
 * `foes`: những kẻ còn đánh được.
 */
export function flurryPrey<T extends Spot>(by: Spot, held: T | undefined, foes: readonly T[], g: FlurryField<T>): T | undefined {
  const rank = (e: T): number => {
    const gap = gapTo(by, e, g);
    return gap + (gap > F.dragon.reach ? 1e6 : 0) + (isThing(e) ? 1e4 : 0);
  };
  if (held && foes.includes(held) && gapTo(by, held, g) <= F.dragon.reach) return held;
  return foes.reduce<T | undefined>((best, e) => (!best || rank(e) < rank(best) ? e : best), undefined);
}

/**
 * Một nhịp mưa nắm đấm trúng những ai, mỗi người ăn mấy phần. `near`: kẻ đứng sát quanh thân. Người ăn đủ (`share` là 1) mới tính vào phần thưởng đông địch.
 */
export function flurryHits<T extends Spot>(by: Spot & { facing: number }, prey: T | undefined, foes: readonly T[], near: (e: T) => boolean, g: FlurryField<T>): { foe: T; share: number }[] {
  const c = F.dragon;
  const aim = prey ? { x: prey.x - by.x, y: (prey.y - by.y) * g.flat } : { x: by.facing, y: 0 };
  const len = Math.hypot(aim.x, aim.y);
  const ux = len > 1 ? aim.x / len : by.facing;
  const uy = len > 1 ? aim.y / len : 0;
  const onPath = (e: T): boolean => {
    const dx = e.x - by.x;
    const dy = (e.y - by.y) * g.flat;
    const along = dx * ux + dy * uy;
    return along >= 0 && along <= c.reach + g.bulk(e) && Math.abs(dx * uy - dy * ux) <= c.half + g.bulk(e) / 2;
  };
  return foes.flatMap((foe) => (near(foe) ? [{ foe, share: 1 }] : onPath(foe) ? [{ foe, share: foe === prey ? 1 : c.spill }] : []));
}

/** Pháp tướng lửa sẽ đấm bao nhiêu cú. */
export const avatarFists = (f: BloodState): number => Math.min(KAEL.avatar.max, KAEL.avatar.base + Math.floor((f.dragonHits ?? 0) / KAEL.avatar.per));

/**
 * Chỗ Kael đứng khi tung cú thứ `i` của Bão Quyền: bước 135 độ mỗi lần nên đường chạy vẽ thành ngôi sao tám cánh.
 * `side`: Kael tới từ bên nào của đích. `wide`: phần thân đích rộng hơn người thường.
 */
export function stormSpot(at: Spot, i: number, side: 1 | -1, wide = 0): Spot {
  const a = ((22.5 + 135 * i) * Math.PI) / 180;
  const r = KAEL.storm.ring + wide;
  return { x: at.x + side * Math.cos(a) * r, y: at.y - Math.sin(a) * r * 0.46 };
}

/** Chỗ tung cú đấm nổ: ngay trước mặt đích, cùng bên với lúc lao tới. Trước đó lùi ra `back` px lấy đà. */
export const stormFront = (at: Spot, side: 1 | -1, wide = 0, back = 0): Spot => ({ x: at.x + side * (64 + wide + back), y: at.y });

const C = KAEL.chase;

/** Lúc cú đấm thứ `i` của Long Thần Truy Kích chạm đích (ms từ đầu chiêu). */
export const chaseAt = (i: number): number => C.from + i * C.gap;

/** Các chặng đường của Long Thần Truy Kích: mỗi cú đấm một chặng, rồi trượt lùi lấy đà, rồi lao xuyên qua. */
export const CHASE_LEGS: readonly { at: number; ms: number }[] = [
  ...Array.from({ length: C.hops }, (_, i) => ({ at: chaseAt(i) - (i ? C.travel : C.rush), ms: i ? C.travel : C.rush })),
  { at: C.slideAt, ms: C.slideMs },
  { at: C.dashAt, ms: C.dashEnd - C.dashAt },
];

/**
 * Ai ăn cú đấm kế tiếp: người mang ít ám kình nhất, bằng nhau thì người gần hơn. Đông địch thì mỗi người một cú rồi mới quay vòng.
 * `last`: thứ chỉ đấm khi không còn ai khác (công trình, vật boss dựng).
 */
export function chasePrey<T extends Spot>(foes: readonly T[], from: Spot, marks: ReadonlyMap<object, number>, last: (e: T) => boolean = () => false): T | undefined {
  const rank = (e: T) => (last(e) ? 1e6 : 0) + (marks.get(e) ?? 0) * 1e4 + Math.hypot(e.x - from.x, (e.y - from.y) * 1.4);
  return foes.reduce<T | undefined>((best, e) => (!best || rank(e) < rank(best) ? e : best), undefined);
}

/** Mỗi lần đổi chỗ đứng cao thấp khác nhau, để một địch thì cũng không chạy qua lại trên một đường thẳng. */
const LANES = [0, -44, 40, 0, -30, 48] as const;

/**
 * Chỗ đứng để tung cú thứ `i` vào `at`: phía gần hơn. Gần quá (vẫn là kẻ vừa đấm) thì sang phía bên kia.
 * Bên kia hết sân thì vẫn đổi chỗ, lên hoặc xuống xa nhất có thể. `wide`: phần thân đích rộng hơn người thường. `fit`: giữ trong sân.
 */
export function chaseSpot(at: Spot, from: Spot, i: number, wide: number, fit: (p: Spot) => Spot): Spot {
  const near = from.x <= at.x ? -1 : 1;
  const stand = C.stand + wide;
  let best = { x: from.x, y: from.y };
  let most = 0;
  for (const side of [near, -near])
    for (let k = 0; k < LANES.length; k++) {
      const p = fit({ x: at.x + side * stand, y: at.y + LANES[(i + k) % LANES.length] });
      if (Math.abs(p.x - at.x) < stand * 0.7) continue;
      const hop = Math.hypot(p.x - from.x, p.y - from.y);
      if (hop >= C.minHop) return p;
      if (hop > most) {
        most = hop;
        best = p;
      }
    }
  return best;
}

/** Trượt lùi ra xa `at` để lấy đà lao xuyên qua. */
export const slideSpot = (at: Spot, from: Spot, fit: (p: Spot) => Spot): Spot => fit({ x: from.x + (from.x <= at.x ? -C.slide : C.slide), y: (from.y + at.y) / 2 });

/** Chỗ dừng sau khi lao xuyên qua `at`. Sau lưng đích hết chỗ thì dừng ngay trước mặt. */
export function throughSpot(at: Spot, from: Spot, wide: number, fit: (p: Spot) => Spot): Spot {
  const dir = from.x <= at.x ? 1 : -1;
  const past = fit({ x: at.x + dir * (C.stand + wide + 46), y: at.y });
  return Math.abs(past.x - at.x) >= (C.stand + wide) * 0.7 ? past : fit({ x: at.x - dir * (C.stand + wide), y: at.y });
}

/** Kẻ còn sống mang nhiều ám kình nhất: bị lao xuyên qua. */
export function mostMarked<T extends { alive: boolean }>(marks: ReadonlyMap<T, number>): T | undefined {
  let best: T | undefined;
  for (const [e, n] of marks) if (e.alive && (!best || n > marks.get(best)!)) best = e;
  return best;
}

/** Mặt quay về đâu trong lúc chạy chặng `n`: nhìn theo hướng chạy, riêng lúc trượt lùi thì vẫn nhìn đích. */
export const chaseFace = (n: number, from: Spot, to: Spot, preyX: number): 1 | -1 => {
  const run = to.x - from.x;
  return (n === C.hops || Math.abs(run) < 24 ? preyX - to.x : run) >= 0 ? 1 : -1;
};

/** Gài thêm một vết ám kình. */
export const brand = <T extends object>(marks: Map<T, number>, e: T): void => void marks.set(e, (marks.get(e) ?? 0) + 1);

/** Hệ số sát thương lúc `n` vết ám kình trên một người cùng nổ, chưa tính chí mạng. */
export const sunderMult = (n: number): number => C.burst + C.perMark * n;

/** Sân và luật chọn người của một Kael tự đánh. */
export interface ChaseField<T> {
  foes: readonly T[];
  /** Phần thân đích rộng hơn người thường. */
  wide(foe: T): number;
  fit(p: Spot): Spot;
  /** Từ giờ nhắm vào người này. */
  lock(foe: T): void;
  last?(foe: T): boolean;
}

/**
 * Kael tự đánh chạy Long Thần Truy Kích: gọi mỗi nhịp, `t` là số ms từ đầu chiêu. Hàm này lo việc chọn người, đổi chỗ và quay mặt.
 * Sát thương do bên gọi tính vào đúng mốc `chaseAt(i)` và `burstAt`. Trả false khi quanh đó không còn ai: thu quyền.
 */
export function chaseTick<T extends Spot & { alive: boolean }>(f: BloodState, by: Spot & { facing: number }, t: number, field: ChaseField<T>): boolean {
  if (t < CHASE_LEGS[0].at) {
    f.chase = undefined;
    return true;
  }
  const run: ChaseRun = (f.chase ??= { leg: -1, from: { x: by.x, y: by.y }, to: { x: by.x, y: by.y }, marks: new Map() });
  const marks = run.marks as Map<T, number>;
  while (run.leg + 1 < CHASE_LEGS.length && t >= CHASE_LEGS[run.leg + 1].at) {
    const n = ++run.leg;
    const from = { x: by.x, y: by.y };
    const prey =
      n < C.hops
        ? chasePrey(n ? field.foes.filter((e) => Math.hypot(e.x - by.x, (e.y - by.y) * 1.4) <= C.range + field.wide(e)) : field.foes, by, marks, field.last)
        : mostMarked(marks);
    run.prey = prey;
    if (!prey) {
      if (!mostMarked(marks)) return false;
      run.from = run.to = from;
      continue;
    }
    field.lock(prey);
    const wide = field.wide(prey);
    run.from = from;
    run.to = n < C.hops ? chaseSpot(prey, from, n, wide, field.fit) : n === C.hops ? slideSpot(prey, from, field.fit) : throughSpot(prey, from, wide, field.fit);
    run.look = n > C.hops ? undefined : prey.x >= run.to.x ? 1 : -1;
    by.facing = chaseFace(n, from, run.to, prey.x);
  }
  const { at, ms } = CHASE_LEGS[run.leg];
  if (run.look && t >= at + ms) by.facing = run.look;
  const k = 1 - Math.pow(1 - Math.min(1, (t - at) / ms), 2.4);
  by.x = run.from.x + (run.to.x - run.from.x) * k;
  by.y = run.from.y + (run.to.y - run.from.y) * k;
  return true;
}

/** Lúc nắm đấm thứ `i` trong `n` nắm đấm của pháp tướng được tung ra (ms từ đầu chiêu). */
export const avatarThrowAt = (i: number, n: number): number => Math.round((KAEL.avatar.rainAt + (KAEL.avatar.rainMs * i) / n) / 10) * 10;

/** Chỗ nắm đấm thứ `i` rơi quanh đích: lệch mỗi cú một hướng để mưa đấm trải ra chứ không dồn vào một điểm. */
export function meteorSpot(at: Spot, i: number): Spot {
  const a = i * 2.4;
  const r = 12 + (i % 4) * 11;
  return { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.5 };
}

/** Chọn chỗ đông nhất trong `foes` để Kael lao xuống: kẻ có nhiều đồng bọn đứng quanh nhất, bằng nhau thì lấy người đứng trước. */
export function thickest<T extends Spot>(foes: readonly T[], radius: number): T | undefined {
  let best: T | undefined;
  let most = -1;
  for (const e of foes) {
    const n = foes.filter((o) => Math.hypot(o.x - e.x, (o.y - e.y) * 1.5) <= radius).length;
    if (n > most) {
      most = n;
      best = e;
    }
  }
  return best;
}
