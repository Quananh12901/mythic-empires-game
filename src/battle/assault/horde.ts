/**
 * Bầy địch kéo thêm ở trận trên sân trống. Các ải, tầng tháp và ô đất được soạn cho một tướng; mang thêm Phó tướng thì địch
 * cũng đông lên cho xứng: nhiều con nhỏ dễ quét, có con đầu đàn, chia nhiều đợt, đợt sau tràn ra cả ở hai bên sườn.
 * Đi một mình thì ải thường chỉ thêm một bầy nhỏ, ải có boss giữ nguyên. Số liệu ở `HORDE` (config/field.ts). Không dùng số
 * ngẫu nhiên: cùng đội thì cùng một bầy, để người chơi xếp quân theo những gì đã thấy.
 */
import { troopStats } from '../../config/army';
import { isBossId } from '../../config/bosses';
import { FIELD, HORDE, type FieldSpot } from '../../config/field';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { heroStats } from '../../config/heroes';
import type { BeastId } from '../../config/tide';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import type { FieldBeast, FieldStats, FieldWave } from './field';

interface Pack {
  /** Con nhỏ chạy thành bầy, và loài đi xen vào. */
  small: BeastId;
  mixed?: BeastId;
  /** Con đầu đàn. */
  lead: BeastId;
}

const WOLVES: Pack = { small: 'wolf', lead: 'alphaWolf' };
const SHADOWS: Pack = { small: 'shadowRunner', mixed: 'shadowSoldier', lead: 'shadowBrute' };
const EMBERS: Pack = { small: 'salamander', lead: 'lavaGolem' };
const FROSTS: Pack = { small: 'snowWolf', mixed: 'iceSprite', lead: 'yeti' };
const SANDS: Pack = { small: 'scarab', mixed: 'mummy', lead: 'scorpion' };

/** Mỗi loài kéo theo bầy nào. */
const PACK_OF: Record<ForestUnitId, Pack> = {
  wolf: WOLVES,
  alphaWolf: WOLVES,
  treantBoss: WOLVES,
  shadowRunner: SHADOWS,
  shadowSoldier: SHADOWS,
  shadowBrute: SHADOWS,
  shadowLord: SHADOWS,
  voMinh: SHADOWS,
  salamander: EMBERS,
  lavaGolem: EMBERS,
  infernoLord: EMBERS,
  snowWolf: FROSTS,
  iceSprite: FROSTS,
  yeti: FROSTS,
  frostQueen: FROSTS,
  scarab: SANDS,
  mummy: SANDS,
  scorpion: SANDS,
  pharaoh: SANDS,
};

/**
 * Cả nhóm Phó tướng mạnh bằng mấy tướng đúng cấp đề xuất. Phó tướng thấp cấp vừa đánh yếu vừa mau gục nên tính ít đi nhiều,
 * để đem theo tướng đang nuôi không làm trận khó hơn. Cao cấp hơn vẫn tính là một.
 */
export const teamWeight = (mates: readonly TeamMemberSpec[], level: number): number =>
  mates.slice(0, 4).reduce((s, m) => s + Math.min(1, heroStats(m.heroId, m.level).atk / heroStats(m.heroId, Math.max(1, level)).atk) ** HORDE.young, 0);

/** Số đợt bầy ra trước đội địch đã soạn. */
const vanguards = (weight: number): number => HORDE.waves.filter((w) => weight >= w).length;

// ------------------------------------------------------------ chỗ đứng

const lane = (v: number): number => Math.max(-HORDE.wide, Math.min(HORDE.wide, v));

/** `n` con đứng thành hàng so le, hàng đầu cách giữa sân `from` ô. Chỗ đứng lệch nhẹ để không thẳng tắp như lính duyệt binh. */
function ranks(n: number, from: number, per: number): FieldSpot[] {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / per);
    const inRow = Math.min(per, n - r * per);
    const across = ((i % per) - (inRow - 1) / 2) * HORDE.gap + (r % 2 ? HORDE.gap / 2 : 0);
    return { along: from + r * HORDE.step + 0.5 * Math.sin(i * 2.4), across: lane(across + 0.45 * Math.sin(i * 4.1 + 1)) };
  });
}

/** Bầy tràn ra từ ngoài rìa: một nửa xông thẳng từ cuối sân, phần còn lại ập vào hai bên sườn. */
function flood(n: number): FieldSpot[] {
  const side = n >= HORDE.flankFrom ? Math.floor(n / 4) : 0;
  const out = ranks(n - side * 2, HORDE.door, 6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < side; i++) out.push({ along: 3 + (i % 3) * 2.2 + 0.6 * Math.sin(i * 3.3 + s), across: s * (HORDE.flank + Math.floor(i / 3) * HORDE.step) });
  }
  return out;
}

// ------------------------------------------------------------ một bầy

/** Trận ở cấp `level` đã đi được bao xa từ cấp 1 tới cấp 100, phần lớn dồn về các cấp cuối. */
const late = (level: number): number => ((level - 1) / 99) ** HORDE.curve;
/** Bầy đánh mạnh gấp mấy lần con cùng loài ở ải, theo cấp trận và số Phó tướng. */
const fury = (level: number, weight: number): number => ((HORDE.atk[0] + (HORDE.atk[1] - HORDE.atk[0]) * late(level)) * weight) / 4;
/** Bầy ở cấp cao dai hơn chừng này lần. */
const tough = (level: number): number => 1 + (HORDE.hpLate - 1) * late(level);

/** Chia phần máu `budget` (đơn vị hpMult) cho một bầy: mấy con đầu đàn, còn lại là con nhỏ. */
function muster(pack: Pack, budget: number, weight: number, s: HordeScale): (FieldStats & { id: BeastId })[] {
  const big = FOREST_UNITS[pack.lead];
  const leadHp = big.hpMult * HORDE.leadHp;
  const leads = Math.min(HORDE.leads, Math.round((budget * HORDE.leadShare) / leadHp));
  const ids: BeastId[] = [];
  const size = (id: BeastId) => FOREST_UNITS[id].hpMult * HORDE.hp;
  let rest = Math.max(0, budget - leads * leadHp);
  const each = size(pack.small);
  const n = Math.max(HORDE.min, Math.min(HORDE.max, Math.round(rest / each)));
  // Loài đi xen chiếm một phần bầy, thay cho phần máu tương ứng của con nhỏ.
  for (let i = 0; i < n; i++) ids.push(pack.mixed && i % HORDE.mixEvery === HORDE.mixEvery - 1 ? pack.mixed : pack.small);
  rest /= ids.reduce((sum, id) => sum + size(id), 0);
  const k = Math.max(HORDE.stretch[0], Math.min(HORDE.stretch[1], rest));
  const atk = fury(s.level, weight);
  const hard = tough(s.level);
  const of = (id: BeastId, hp: number, k2: number) => ({ id, ...s.stats(id, FOREST_UNITS[id].hpMult * hp * hard, FOREST_UNITS[id].atkMult * atk * k2) });
  return [...Array.from({ length: leads }, () => of(pack.lead, HORDE.leadHp, HORDE.leadAtk)), ...ids.map((id) => of(id, HORDE.hp * k, 1))];
}

export interface HordeScale {
  level: number;
  stats: (id: ForestUnitId, hpMult: number, atkMult: number) => FieldStats;
}
/** Quái đã soạn, kèm máu tính bằng `hpMult`. */
export type MadeBeast = FieldBeast & { hpMult: number };

const isBossWave = (foes: readonly MadeBeast[]): boolean => foes.some((f) => isBossId(f.id));
const packsOf = (foes: readonly MadeBeast[]): Pack[] => [...new Set(foes.map((f) => PACK_OF[f.id]))];
/** Phần máu của bầy kéo theo đội `foes`. */
function budget(foes: readonly MadeBeast[], weight: number): number {
  const own = foes.reduce((s, f) => s + (isBossId(f.id) ? 0 : f.hpMult), 0);
  return HORDE.size * weight ** HORDE.grow * Math.max(HORDE.normal[0], Math.min(HORDE.normal[1], own)) * (isBossWave(foes) ? HORDE.bossShare : 1);
}

/** Đội đã soạn ra sau, bầy chạy quanh. */
function escorted(foes: readonly MadeBeast[], guard: readonly (FieldStats & { id: BeastId })[]): FieldBeast[] {
  const ring = flood(guard.length);
  return [
    ...foes.map(({ hpMult: _, ...b }) => ({ ...b, along: HORDE.door + (b.along - 5) * 0.4 })),
    ...guard.map((b, j) => ({ ...b, ...ring[j], along: ring[j].along + (Math.abs(ring[j].across) < HORDE.flank ? 2.5 : 0) })),
  ];
}

/**
 * Các đợt của một trận với đội quái đã soạn `foes`. `mates`: sức cả nhóm Phó tướng (`teamWeight`). Bầy ra trước, đội đã soạn
 * (hoặc boss) ra sau cùng cùng với ít quân hộ vệ.
 */
export function hordeWaves(foes: readonly MadeBeast[], mates: number, s: HordeScale): FieldWave[] {
  const boss = isBossWave(foes);
  const weight = mates + (boss ? 0 : HORDE.solo);
  const early = vanguards(weight);
  if (!early) return [{ beasts: foes.map(({ hpMult: _, ...b }) => b) }];
  const packs = packsOf(foes);
  const total = budget(foes, weight);
  const waves: FieldWave[] = [];
  for (let i = 0; i < early; i++) {
    const body = muster(packs[i % packs.length], total * HORDE.split[early - 1][i], weight, s);
    const spots = i ? flood(body.length) : ranks(body.length, FIELD.gap + 2, 5);
    waves.push({ beasts: body.map((b, j) => ({ ...b, ...spots[j] })), ...(i && { rush: HORDE.rush, heal: HORDE.heal }) });
  }
  waves.push({
    beasts: escorted(foes, muster(packs[early % packs.length], total * HORDE.split[early - 1][early], weight, s)),
    rush: boss ? 0 : HORDE.rush,
    heal: boss ? FIELD.waveHeal : HORDE.heal,
  });
  return waves;
}

/** Ô đất vùng hoang vốn đã có nhiều đợt: mỗi đợt thêm một bầy chạy quanh, đợt đầu thì đứng thành hàng phía sau. */
export function tileHorde(waves: readonly { foes: readonly MadeBeast[]; heal?: number }[], weight: number, s: HordeScale): FieldWave[] {
  return waves.map(({ foes, heal }, i) => {
    const plain: FieldWave = { beasts: foes.map(({ hpMult: _, ...b }) => b), heal };
    if (weight < HORDE.from) return plain;
    const packs = packsOf(foes);
    const pack = muster(packs[i % packs.length], budget(foes, weight) * HORDE.tileShare, weight, s);
    if (i) return { beasts: escorted(foes, pack), rush: isBossWave(foes) ? 0 : HORDE.rush, heal: heal ?? HORDE.heal };
    const spots = ranks(pack.length, FIELD.gap + 6, 5);
    return { beasts: [...plain.beasts!, ...pack.map((b, j) => ({ ...b, ...spots[j] }))] };
  });
}

/**
 * Hệ số máu và sức đánh cho một bầy lính, để trung bình cả bầy đúng sức của trận. Nhân đều cho mọi người nên lính khiên vẫn dai
 * hơn lính bắn.
 */
export function troopPower(troops: readonly { kind: number; level: number }[], weight: number, s: HordeScale): { hp: number; atk: number } {
  const want = s.stats('wolf', HORDE.troopHp * tough(s.level), HORDE.troopAtk * fury(s.level, weight));
  const own = troops.map((t) => troopStats(t.kind, t.level));
  const mean = (k: 'hp' | 'atk') => own.reduce((sum, t) => sum + t[k], 0) / own.length;
  return { hp: want.hp / mean('hp'), atk: want.atk / Math.max(1, mean('atk')) };
}

/** Lính địch kéo thêm vào một đợt quân của nền văn minh khác: cùng loại lính với đợt đó, mạnh theo cấp của trận. */
export function troopHorde(wave: FieldWave, weight: number, flank: boolean, s: HordeScale): FieldWave {
  const troops = wave.troops ?? [];
  const n = Math.min(HORDE.max, Math.round(weight * HORDE.troopsPerMate));
  if (!troops.length || weight < HORDE.from || n < 1) return wave;
  const { hp, atk } = troopPower(troops, weight, s);
  const more = (flank ? flood(n) : ranks(n, FIELD.gap + 5, 6)).map((spot, i) => ({ ...troops[i % troops.length], hp, atk, ...spot }));
  const led = flank ? troops.map((t) => ({ ...t, along: HORDE.door + (t.along - 5) * 0.4 })) : troops;
  return { ...wave, troops: [...led, ...more], ...(flank && { rush: HORDE.rush, heal: wave.heal ?? HORDE.heal }) };
}
