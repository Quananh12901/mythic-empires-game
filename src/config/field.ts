/**
 * Sân đánh trực diện: sân làng trống, không công trình, hai phe đứng hai bên rồi cùng lao vào nhau.
 * Vượt ải, Tháp, đánh chiếm ô Lãnh thổ và Thử trận (sandbox) đều đánh ở đây.
 *
 * Chỗ đứng trên sân ghi theo hai trục, tính bằng ô làng: `along` là xa giữa sân bao nhiêu về phía địch (bên mình là số âm),
 * `across` là lệch sang hai bên. Nhờ vậy cùng một đội hình dùng được cho màn ngang (địch bên phải) và màn dọc (địch phía trên).
 */
import { MAP_TILES } from './constants';
import type { HeroId } from './heroes';
import { HEROES, heroStats } from './heroes';
import { troopDef } from './army';
import { raidTraits, spaceUsed, type RaidArmy } from './assault';

export const FIELD = {
  /** Dải trống ở giữa: mỗi phe đứng cách đường giữa ít nhất chừng này ô. */
  gap: 2.5,
  /** Bề sâu và nửa bề ngang của vùng đặt quân mỗi phe. */
  depth: 12,
  half: 9.5,
  /** Quét sạch một đợt thì đợt sau ra sau chừng này. */
  waveMs: 1800,
  /** Một bên hết quân thì chờ chừng này rồi khép trận, cho kịp cảnh ngã. */
  endMs: 900,
  /** Thời gian một trận thường, và trận có boss. Lãnh thổ tính theo số đợt. */
  timeMs: 120_000,
  bossMs: 210_000,
  /** Mỗi đợt bầy kéo thêm thì trận được đánh thêm chừng này. */
  extraMs: 20_000,
  /** Mỗi Phó tướng mang theo làm boss trên sân này trâu thêm chừng này. */
  bossPerMate: 0.5,
  /** Tướng còn đứng hồi chừng này máu trước mỗi đợt tiếp viện của địch, vì lính đã ngã không gọi thêm được giữa trận. */
  waveHeal: 0.3,
  /** Đợt tiếp viện của địch ra từ dải cuối sân. */
  back: 11,
} as const;

/**
 * Bầy địch kéo thêm theo số Phó tướng (battle/assault/horde.ts). Các trận trên sân này soạn cho một tướng; năm tướng cùng vào
 * mà giữ nguyên số địch thì trận xong trong chưa tới 20 giây. Máu tính bằng `hpMult` như ở config/forest.ts.
 */
export const HORDE = {
  /** Nhóm Phó tướng yếu hơn chừng này (một tướng đúng cấp là 1) thì địch không kéo thêm. */
  from: 0.3,
  /** Phó tướng thấp cấp: lấy tỉ số sức đánh so với lúc đúng cấp, mũ chừng này. */
  young: 1.6,
  /** Từ mức này thì có một, hai, rồi ba đợt bầy ra trước đội địch đã soạn. */
  waves: [0.3, 1.5, 2.6],
  /** Ải thường soạn cho một tướng chỉ đánh chừng mười giây là xong, nên đi một mình cũng gặp một bầy nhỏ cỡ này. Ải có boss thì không. */
  solo: 0.5,
  /**
   * Tổng máu của bầy bằng `size` × (sức nhóm Phó tướng mũ `grow`) lần đội địch đã soạn. Đội đã soạn ít hoặc nhiều
   * máu quá thì kéo về khoảng `normal`.
   * Thêm một tướng thì đội vừa đánh mạnh hơn vừa chịu đòn lâu hơn, nên sức đội tăng nhanh hơn số người.
   */
  size: 2.5,
  grow: 1.35,
  normal: [46, 60],
  /** Ải có boss: phần của bầy, vì riêng boss đã trâu thêm theo số Phó tướng. */
  bossShare: 0.8,
  /** Chia bầy cho các đợt; phần cuối là hộ vệ đi cùng đội đã soạn. */
  split: [[0.62, 0.38], [0.34, 0.42, 0.24], [0.22, 0.27, 0.31, 0.2]],
  /** Máu của con nhỏ và con đầu đàn so với con cùng loài ở ải, ở cấp 1. Lên cấp 100 thì nhân thêm `hpLate`. */
  hp: 1.3,
  leadHp: 2,
  hpLate: 1.6,
  /**
   * Sức đánh của con nhỏ so với con cùng loài khi đủ bốn Phó tướng, ở cấp 1 và cấp 100; ít Phó tướng hơn thì giảm theo. Con đầu
   * đàn nhân thêm `leadAtk`. Tướng cấp cao có hút máu, khiên và chiêu quét cả bầy, nên đội năm tướng cấp 100 chỉ thấy đau khi
   * bầy đánh mạnh hơn hẳn lúc cấp thấp. Phần mạnh thêm dồn về các cấp cuối (`curve`), lúc tướng đã đủ chiêu và dạng biến hình.
   */
  atk: [1.5, 6.5],
  curve: 2.2,
  leadAtk: 1.25,
  /** Phần máu dành cho con đầu đàn, và số con đầu đàn tối đa mỗi đợt. */
  leadShare: 0.34,
  leads: 2,
  /** Số con nhỏ mỗi đợt. Chạm trần thì mỗi con dai hơn, trong khoảng `stretch`. */
  min: 5,
  max: 15,
  stretch: [0.7, 2.2],
  /** Cứ chừng này con thì có một con thuộc loài đi xen. */
  mixEvery: 4,
  /** Đợt trước còn chừng này phần quân thì đợt sau đã kéo tới, báo trước `warnMs`, để trận không bị ngắt quãng. */
  rush: 0.35,
  warnMs: 900,
  /** Tướng hồi chừng này máu trước mỗi đợt bầy. */
  heal: 0.12,
  /** Chỗ đứng (ô): khoảng cách ngang và dọc giữa hai con, nửa bề ngang của bầy, chỗ tràn ra ở cuối sân và hai bên sườn. */
  gap: 2.3,
  step: 1.9,
  wide: 9,
  door: 14.5,
  flank: 15,
  /** Bầy ít hơn chừng này thì không chia ra đánh sườn. */
  flankFrom: 8,
  /** Ô đất vùng hoang đã sẵn 3 tới 5 đợt nên bầy của mỗi đợt chỉ bằng chừng này. */
  tileShare: 0.35,
  /**
   * Lính của nền văn minh khác: thêm mấy người cho mỗi Phó tướng, máu và sức đánh tính như quái (theo sức đánh của tướng cùng
   * cấp, sức đánh còn nhân đường cong `atk` ở trên). Lính lên cấp chậm hơn tướng nhiều, lấy nguyên chỉ số thì cấp cao chỉ chạm là tan.
   */
  troopsPerMate: 2.5,
  troopHp: 11,
  troopAtk: 0.14,
} as const;

/**
 * Khí thế và Xung phong của mọi trận trên sân làng (battle/assault/charge.ts). Khí thế tính theo phần quân địch đã hạ chứ không
 * theo số máu, nên trận cấp nào cũng được Xung phong vài lần.
 */
export const CHARGE = {
  max: 100,
  /** Vào trận đã có sẵn chừng này. */
  start: 30,
  perSecond: 1,
  /** Hạ trọn một đợt quái hay lính được chừng này; đợt toàn boss hoặc tướng thì được `leadPack`. */
  pack: 60,
  leadPack: 140,
  /** Đánh làng: phá trọn ngôi làng. Một nửa nằm ở công trình, mỗi cái như nhau, một nửa ở quân canh và tướng giữ làng. */
  village: 220,
  /** Một đợt viện binh của làng, và tướng dẫn đợt đó. */
  relief: 40,
  reliefCaptain: 30,
  /** Thú triều: một đợt quái, và mỗi boss. */
  tide: 34,
  tideBoss: 50,
  /** Săn boss: rút cạn máu La Hầu. */
  hunt: 260,
  /** Một tướng, một lính phe mình vừa ngã. */
  heroFall: 25,
  troopFall: 2,
  everyMs: 100,
  /** Xung phong kéo dài chừng này; chạy nhanh gấp `move`, mỗi giây ra thêm `aspd` phần đòn, và có Chiến ý (thêm 25% sát thương). */
  ms: 6000,
  move: 1.35,
  aspd: 0.3,
  /** Tiếng hô hất lùi và làm choáng địch trong chừng này ô quanh mỗi người. */
  shoutTiles: 2.6,
  pushPx: 80,
  stunMs: 600,
  /** Máy bấm giúp khi số địch trong chừng này ô đáng giá ít nhất `crowd` phần của một đợt, hoặc có tướng hay boss ở đó. */
  nearTiles: 5,
  crowd: 0.3,
} as const;

/** Số tướng và số chỗ quân tối đa của mỗi phe ở Thử trận. */
export const SANDBOX = { heroes: 5, space: 60, timeMs: 180_000 } as const;

/**
 * Boss trên sân này nhận thêm máu và sức đánh so với Đấu trường: sân rộng nên cả đội vây được boss và dồn đòn sớm hơn.
 * Cấp thấp thì cộng ít, vì lúc đó người chơi thường chỉ có một tướng. Quái thường và quân địch giữ nguyên sức cũ.
 * Đo bằng cách cho cùng một đội đánh cùng một ải ở cả hai sân.
 */
export function fieldBoss(level: number): { hp: number; atk: number } {
  const k = Math.max(0, Math.min(1, (level - 25) / 35));
  return { hp: 1.12 + 0.28 * k, atk: 1 + 0.05 * k };
}

/**
 * Bù sức cho tướng phe đỏ ở Thử trận. Tướng nào cũng mạnh như nhau dù làm thống lĩnh hay không, nhưng tướng thống lĩnh của phe
 * xanh không bị choáng và cổ vũ quân quanh mình. Qua cấp 60 tướng mở thêm chiêu làm choáng nên phần lợi đó mới đáng kể.
 * Đo bằng hai đội giống hệt nhau, đứng đối xứng: mỗi bên thắng khoảng một nửa.
 */
export const sandboxFoe = (level: number): number => 1 + 0.07 * Math.max(0, Math.min(1, (level - 60) / 3));

export type FieldSide = 'ally' | 'enemy';

/** Một chỗ trên sân, tính theo trục của trận. */
export interface FieldSpot {
  along: number;
  across: number;
}

export interface FieldLayout {
  heroes: ({ heroId: HeroId } & FieldSpot)[];
  troops: ({ kind: number } & FieldSpot)[];
}

/** Hướng từ phe mình tới phe địch theo ô lưới: màn ngang thì địch ở bên phải, màn dọc thì địch ở phía trên. */
export const fieldAngle = (portrait: boolean): number => (portrait ? -0.75 : -0.25) * Math.PI;

const MID = MAP_TILES / 2;

export function spotTile(angle: number, s: FieldSpot): { x: number; y: number } {
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  return { x: MID + c * s.along - n * s.across, y: MID + n * s.along + c * s.across };
}

export function tileSpot(angle: number, p: { x: number; y: number }): FieldSpot {
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const dx = p.x - MID;
  const dy = p.y - MID;
  return { along: dx * c + dy * n, across: -dx * n + dy * c };
}

/** Chỗ này thuộc vùng đặt quân của phe nào; giữa sân và ngoài rìa thì không thuộc phe nào. */
export function sideAt(s: FieldSpot): FieldSide | null {
  const d = Math.abs(s.along);
  if (d < FIELD.gap || d > FIELD.gap + FIELD.depth || Math.abs(s.across) > FIELD.half) return null;
  return s.along < 0 ? 'ally' : 'enemy';
}

/** Lật một chỗ qua đường giữa sân. */
export const mirror = <T extends FieldSpot>(s: T): T => ({ ...s, along: -s.along });

const half = (v: number): number => Math.round(v * 2) / 2;

/** Hai tướng đứng cạnh nhau trong đội hình xếp sẵn cách nhau chừng này ô. */
const HERO_GAP = 3.5;

/** Chia `n` người thành hàng ngang đều nhau quanh giữa sân. */
const row = (n: number, i: number, gap: number): number => half((i - (n - 1) / 2) * gap);

/**
 * Đội hình xếp sẵn của phe mình: lính đỡ đòn và cận chiến hàng trước, tướng đánh gần, rồi lính bắn xa, tướng đánh xa và
 * lính hồi máu ở sau cùng. Hàng dài quá thì gập xuống hàng dưới.
 */
export function fieldFormation(heroes: readonly HeroId[], army: RaidArmy): FieldLayout {
  const out: FieldLayout = { heroes: [], troops: [] };
  const lines: { kinds: number[]; heroes: HeroId[] }[] = Array.from({ length: 5 }, () => ({ kinds: [], heroes: [] }));
  for (const [k, n] of Object.entries(army)) {
    const kind = Number(k);
    const d = troopDef(kind);
    const line = d.base.heal > 0 && d.base.atk === 0 ? 4 : d.flying || !d.melee ? 2 : d.taunt || raidTraits(kind).prefer === 'defense' ? 0 : 1;
    for (let i = 0; i < n; i++) lines[line].kinds.push(kind);
  }
  for (const id of heroes) lines[heroStats(id, 1).range > 140 ? 3 : 1].heroes.push(id);
  let along = -(FIELD.gap + 1);
  for (const l of lines) {
    // Nhìn nghiêng nên người đứng sau bị che nhiều hơn ta tưởng: giãn ngang rộng để thấy rõ từng người.
    const wide = l.kinds.some((k) => raidTraits(k).space >= 4) ? 3 : 2;
    // Tướng đứng giữa hàng, lính chia hai cánh.
    l.heroes.forEach((heroId, i) => out.heroes.push({ heroId, along: half(along), across: row(l.heroes.length, i, HERO_GAP) }));
    const clear = l.heroes.length ? (l.heroes.length * HERO_GAP) / 2 : 0;
    const per = Math.max(2, Math.floor(((FIELD.half - clear) * 2) / wide / 2) * 2);
    for (let i = 0; i < l.kinds.length; i++) {
      const line = Math.floor(i / per);
      const n = Math.min(per, l.kinds.length - line * per);
      const k = i % per;
      const across = clear ? (k % 2 ? 1 : -1) * (clear + 0.5 + Math.floor(k / 2) * wide) : row(n, k, wide);
      out.troops.push({ kind: l.kinds[i], along: half(along - line * 1.5), across: half(across) });
    }
    const deep = Math.ceil(l.kinds.length / per);
    if (deep || l.heroes.length) along -= Math.max(1, deep) * 1.5 + 0.75;
  }
  // Đông quá thì các hàng ép sát lại cho vừa bề sâu của vùng.
  const front = FIELD.gap + 1;
  const deepest = Math.max(front, ...[...out.heroes, ...out.troops].map((s) => -s.along));
  const k = (FIELD.depth - 1.5) / (deepest - front);
  if (k < 1) for (const s of [...out.heroes, ...out.troops]) s.along = -(front + Math.floor((-s.along - front) * k * 2) / 2);
  return out;
}

/** Chỗ quân của phe mình ở Vượt ải, Tháp và Lãnh thổ: ít hơn hẳn lúc giữ làng, để tướng vẫn là chính. */
export const fieldSpace = (army: number): number => Math.max(6, Math.min(20, 4 + Math.round(army / 6)));

/** Đọc lại đội hình đã nhớ: bỏ người không còn dùng được, chỗ đứng sai bên, và phần lính vượt chỗ quân. */
export function cleanLayout(raw: unknown, side: FieldSide, heroes: readonly HeroId[], kinds: readonly number[], space: number, maxHeroes: number = SANDBOX.heroes): FieldLayout | null {
  if (!raw || typeof raw !== 'object') return null;
  const { heroes: hs, troops: ts } = raw as Partial<Record<keyof FieldLayout, unknown>>;
  if (!Array.isArray(hs) || !Array.isArray(ts)) return null;
  const ok = <T extends Partial<FieldSpot>>(s: T | null): s is T & FieldSpot => !!s && Number.isFinite(s.along) && Number.isFinite(s.across) && sideAt(s as FieldSpot) === side;
  const out: FieldLayout = { heroes: [], troops: [] };
  for (const h of hs as Partial<FieldLayout['heroes'][number]>[]) {
    if (!ok(h) || !h.heroId || !(h.heroId in HEROES) || !heroes.includes(h.heroId) || out.heroes.length >= maxHeroes || out.heroes.some((o) => o.heroId === h.heroId)) continue;
    out.heroes.push({ heroId: h.heroId, along: h.along, across: h.across });
  }
  let used = 0;
  for (const t of ts as Partial<FieldLayout['troops'][number]>[]) {
    if (!ok(t) || t.kind === undefined || !kinds.includes(t.kind)) continue;
    const { space: s } = raidTraits(t.kind);
    if (used + s > space) continue;
    used += s;
    out.troops.push({ kind: t.kind, along: t.along, across: t.across });
  }
  return out;
}

export const armyOf = (l: Pick<FieldLayout, 'troops'>): RaidArmy => {
  const out: RaidArmy = {};
  for (const t of l.troops) out[t.kind] = (out[t.kind] ?? 0) + 1;
  return out;
};
export const layoutSpace = (l: Pick<FieldLayout, 'troops'>): number => spaceUsed(armyOf(l));
