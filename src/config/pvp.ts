/**
 * Đấu người chơi (PvP bày trận): mỗi người bày sẵn trận thủ, người khác đánh vào trận đó, máy điều khiển bên thủ.
 * File này là luật chung cho cả trò chơi và máy chủ (`server/pvp.ts`): kiểm tra trận hình, dựng bên thủ từ bản lưu,
 * điểm hạng, thưởng và phần bị cướp. Không import Phaser hay thứ gì chỉ có ở trình duyệt.
 */
import type { Resources } from '../core/types';
import { civTroops, TROOP_DEFS, TROOP_IDS, TROOP_MAX_LEVEL } from './army';
import { forgePower } from './buildings';
import { CIV_ORDER, type CivId } from './civilizations';
import { checkFort, FORT_FIELD, fortCell, planFort, type FortPiece } from './fort';
import { HEROES, type HeroId } from './heroes';
import { LANE_FIELD, type LaneFoe } from './lane';
import { DEFAULT_SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from './megumi';

const HOUR = 3600 * 1000;

export const PVP = {
  startRating: 1000,
  maxGuards: 3,
  maxTroops: 8,
  /** Lưới bày trận: cột 0 ở ngoài cùng (gần người công), cột cuối sát cổng. */
  cols: 5,
  rows: 3,
  /** Số lượt đánh trong 24 giờ gần nhất. */
  attacksPerDay: 10,
  dayMs: 24 * HOUR,
  /** Không đánh lại cùng một người trong khoảng này. */
  sameTargetMs: 12 * HOUR,
  /** Bị cướp xong thì không ai cướp được nữa trong khoảng này (vẫn bị đánh tính điểm). */
  shieldMs: 8 * HOUR,
  /** Đi cướp xong phải để Chế độ cướp bật thêm chừng này, để không ai cướp rồi tắt ngay. */
  raidLockMs: 24 * HOUR,
  /** Trận không báo kết quả sau chừng này thì tính là thua. */
  pendingMs: 30 * 60 * 1000,
  /** Báo thắng sớm hơn chừng này thì máy chủ không nhận. */
  minWinMs: 8000,
  /** Trận dài tối đa (thời gian mô phỏng). Hết giờ mà thành địch còn đứng là thua. */
  timeLimitMs: 6 * 60 * 1000,
  /** Phần bị cướp: 10% số vượt mức được giữ an toàn, có trần. Không cướp Tri thức. */
  lootShare: 0.1,
  lootSafe: 1000,
  lootCap: 5000,
  opponents: 3,
} as const;

export type PvpMode = 'ranked' | 'raid';
export type TowerSpot = 'near' | 'mid' | 'far';

/** Trụ Hộ Thành đứng ở ngả giữa, chiếm một cột ô công sự (`col`), cách mép sân phía địch `fromEdge`. */
export const TOWER_SPOTS: Record<TowerSpot, { label: string; col: number; fromEdge: number }> = {
  far: { label: 'Xa cổng', col: 5, fromEdge: FORT_FIELD.colFrom + 5 * FORT_FIELD.colStep },
  mid: { label: 'Giữa đường', col: 3, fromEdge: FORT_FIELD.colFrom + 3 * FORT_FIELD.colStep },
  near: { label: 'Gần cổng', col: 1, fromEdge: FORT_FIELD.colFrom + FORT_FIELD.colStep },
};
/** Ô công sự bị Trụ Hộ Thành chiếm. */
export const towerCell = (spot: TowerSpot): number => fortCell(TOWER_SPOTS[spot].col, 1);

/** Trận hình người chơi bày. Chỉ có lựa chọn, không có cấp: cấp luôn lấy từ bản lưu. */
export interface Formation {
  guards: { hero: HeroId; cell: number }[];
  troops: { kind: number; cell: number }[];
  tower: TowerSpot;
  /** Công sự (config/fort.ts). Trận hình lưu từ trước khi có công sự thì thiếu, lúc dựng trận dùng bộ dựng sẵn. */
  fort?: FortPiece[];
}

/** Bên thủ đã gắn cấp, gửi cho người công để dựng trận. */
export interface PvpDefense {
  castleLevel: number;
  guards: { heroId: HeroId; level: number; cell: number }[];
  troops: { kind: number; level: number; cell: number }[];
  troopPower: number;
  tower: TowerSpot;
  fort?: FortPiece[];
  /** Thức thần đã thu phục, chỉ có khi Megumi trấn thủ. */
  shikigami?: ShikigamiId[];
}

/** Một trận đấu người chơi. `id` null là trận đánh thử vào trận hình của chính mình. */
export interface PvpBattle {
  id: string | null;
  mode: PvpMode;
  name: string;
  bot: boolean;
  defense: PvpDefense;
  /** Điểm hạng được khi thắng và mất khi thua. */
  gain: number;
  loss: number;
  /** Tài nguyên cướp được nếu thắng (chỉ có ở kiểu cướp). */
  loot: Partial<Resources>;
}

/** Phần bản lưu cần để dựng bên thủ. Bản lưu trên máy chủ là dữ liệu thô nên mọi trường đều có thể thiếu hoặc sai. */
export interface PvpSource {
  civ: CivId;
  castleLevel: number;
  heroes: Partial<Record<HeroId, number>>;
  troopLevels: number[];
  troopPower: number;
  resources: Resources;
  shikigami?: ShikigamiId[];
}

const num = (v: unknown, min: number, max: number, fallback = min): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Đọc những gì PvP cần từ một bản lưu (bản đang chơi hoặc bản thô trên máy chủ). */
export function pvpSource(save: unknown): PvpSource {
  const s = obj(save);
  const roster = obj(obj(s.heroes).roster);
  const heroes: Partial<Record<HeroId, number>> = {};
  for (const id of Object.keys(HEROES) as HeroId[]) {
    if (id in roster) heroes[id] = num(obj(roster[id]).level, 1, HEROES[id].maxLevel);
  }
  const levels = obj(obj(s.army).levels);
  const buildings = Array.isArray(s.buildings) ? s.buildings.map(obj) : [];
  const highest = (type: string) => buildings.reduce((m, b) => (b.type === type ? Math.max(m, num(b.level, 0, 25)) : m), 0);
  const res = obj(s.resources);
  const first = (Object.keys(heroes) as HeroId[])[0];
  return {
    civ: (CIV_ORDER as unknown[]).includes(s.civ) ? (s.civ as CivId) : first ? HEROES[first].civ : 'longtoc',
    castleLevel: Math.max(1, highest('townhall')),
    heroes,
    troopLevels: TROOP_IDS.map((id) => num(levels[id], 1, TROOP_MAX_LEVEL)),
    troopPower: forgePower(highest('forge')),
    shikigami: SHIKIGAMI_IDS.filter((id) => id === DEFAULT_SHIKIGAMI || obj(obj(s.heroes).shikigami)[id] === true),
    resources: {
      gold: num(res.gold, 0, 1e12),
      wood: num(res.wood, 0, 1e12),
      stone: num(res.stone, 0, 1e12),
      knowledge: num(res.knowledge, 0, 1e12),
    },
  };
}

/** Kiểm tra trận hình gửi lên. Trả về bản sạch hoặc câu báo lỗi. */
export function checkFormation(raw: unknown, src: Pick<PvpSource, 'civ' | 'heroes'> & { castleLevel?: number }): Formation | string {
  const f = obj(raw);
  if (!Array.isArray(f.guards) || !Array.isArray(f.troops)) return 'Trận hình không đúng định dạng';
  if (f.guards.length > PVP.maxGuards) return `Chỉ đặt được ${PVP.maxGuards} tướng trấn thủ`;
  if (f.troops.length > PVP.maxTroops) return `Chỉ đặt được ${PVP.maxTroops} lính`;
  const used = new Set<number>();
  const cellOk = (c: unknown): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < PVP.cols * PVP.rows && !used.has(c as number);
  const guards: Formation['guards'] = [];
  for (const g of f.guards.map(obj)) {
    const hero = g.hero as HeroId;
    if (typeof hero !== 'string' || !src.heroes[hero] || guards.some((x) => x.hero === hero)) return 'Trận hình có tướng không hợp lệ';
    if (!cellOk(g.cell)) return 'Trận hình có ô bị trùng hoặc ngoài sân';
    used.add(g.cell);
    guards.push({ hero, cell: g.cell });
  }
  const kinds = civTroops(src.civ).map((d) => d.kind);
  const troops: Formation['troops'] = [];
  for (const t of f.troops.map(obj)) {
    if (!kinds.includes(t.kind as number)) return 'Trận hình có lính không thuộc nền văn minh của bạn';
    if (!cellOk(t.cell)) return 'Trận hình có ô bị trùng hoặc ngoài sân';
    used.add(t.cell);
    troops.push({ kind: t.kind as number, cell: t.cell });
  }
  if (!guards.length) return 'Đặt ít nhất một tướng trấn thủ';
  const tower: TowerSpot = typeof f.tower === 'string' && Object.hasOwn(TOWER_SPOTS, f.tower) ? (f.tower as TowerSpot) : 'mid';
  if (f.fort === undefined) return { guards, troops, tower };
  const fort = checkFort(f.fort, src.castleLevel ?? 1, [towerCell(tower)]);
  return typeof fort === 'string' ? fort : { guards, troops, tower, fort };
}

/** Trận hình gợi ý cho người chưa bày: ba tướng mạnh nhất, lính đỡ đòn ở ngoài, đánh xa ở trong. */
export function suggestFormation(src: Pick<PvpSource, 'civ' | 'heroes'> & { castleLevel?: number }): Formation {
  const heroes = (Object.keys(src.heroes) as HeroId[]).sort((a, b) => (src.heroes[b] ?? 0) - (src.heroes[a] ?? 0)).slice(0, PVP.maxGuards);
  const guardCells = [cellAt(2, 1), cellAt(3, 0), cellAt(3, 2)];
  const defs = civTroops(src.civ);
  const front = defs.find((d) => d.taunt) ?? defs[0];
  const melee = defs.find((d) => d.melee && d !== front) ?? front;
  const back = defs.find((d) => !d.melee && d.base.atk > 0) ?? front;
  const troops = [
    { kind: front.kind, cell: cellAt(0, 0) },
    { kind: front.kind, cell: cellAt(0, 2) },
    { kind: melee.kind, cell: cellAt(1, 0) },
    { kind: melee.kind, cell: cellAt(1, 2) },
    { kind: back.kind, cell: cellAt(2, 0) },
    { kind: back.kind, cell: cellAt(2, 2) },
  ];
  return { guards: heroes.map((hero, i) => ({ hero, cell: guardCells[i] })), troops, tower: 'mid', fort: planFort(0, src.castleLevel ?? 1, [towerCell('mid')]) };
}

export function cellAt(col: number, row: number): number {
  return row * PVP.cols + col;
}

/** Toạ độ sân của một ô trận hình: ba hàng là ba ngả, quân đứng chếch xuống dưới để không đè lên công sự. */
export function cellPos(cell: number): { x: number; y: number } {
  const col = cell % PVP.cols;
  const row = Math.floor(cell / PVP.cols);
  const gate = LANE_FIELD.width - LANE_FIELD.gateX;
  return { x: gate - 130 - (PVP.cols - 1 - col) * 170, y: FORT_FIELD.rowY[row] + 26 };
}

/** Gắn cấp hiện tại vào trận hình. Tướng hoặc lính không còn hợp lệ thì bỏ ra. */
export function buildDefense(f: Formation, src: PvpSource): PvpDefense {
  const kinds = civTroops(src.civ).map((d) => d.kind);
  const blocked = [towerCell(f.tower)];
  const fort = f.fort ? checkFort(f.fort, src.castleLevel, blocked) : '';
  return {
    castleLevel: src.castleLevel,
    guards: f.guards.filter((g) => src.heroes[g.hero]).map((g) => ({ heroId: g.hero, level: src.heroes[g.hero]!, cell: g.cell })),
    troops: f.troops.filter((t) => kinds.includes(t.kind)).map((t) => ({ kind: t.kind, level: src.troopLevels[t.kind] ?? 1, cell: t.cell })),
    troopPower: src.troopPower,
    tower: f.tower,
    fort: typeof fort === 'string' ? planFort(0, src.castleLevel, blocked) : fort,
    ...(f.guards.some((g) => g.hero === 'megumi' && src.heroes.megumi) ? { shikigami: src.shikigami } : {}),
  };
}

/** Chuyển bên thủ thành phe địch của trận đường thẳng (DefenseSim). */
export function pvpLaneFoe(d: PvpDefense): LaneFoe {
  const level = Math.max(1, ...d.guards.map((g) => g.level));
  const kinds = [...new Set(d.troops.map((t) => t.kind))];
  return {
    level,
    roster: kinds.map((troop) => ({ troop })),
    tower: true,
    towerFromEdge: TOWER_SPOTS[d.tower].fromEdge,
    guards: d.guards.map((g) => ({ heroId: g.heroId, level: g.level, ...cellPos(g.cell) })),
    pvp: {
      castleLevel: d.castleLevel,
      troopLevels: Object.fromEntries(d.troops.map((t) => [t.kind, t.level])),
      troopPower: d.troopPower,
      shikigami: d.shikigami,
      garrison: d.troops.map((t) => ({ kind: t.kind, ...cellPos(t.cell) })),
      timeLimitMs: PVP.timeLimitMs,
    },
  };
}

/** Công sự bên thủ cho DefenseSim. Trận do máy chủ bản cũ trả về chưa có `fort` thì dùng bộ dựng sẵn. */
export function pvpFortSetup(d: PvpDefense): { enemy: FortPiece[]; enemyLevel: number } {
  return { enemy: d.fort ?? planFort(0, d.castleLevel, [towerCell(d.tower)]), enemyLevel: d.castleLevel };
}

/** Điểm hạng: thắng người mạnh hơn được nhiều, thua người yếu hơn mất nhiều. Trận với máy được nửa điểm. */
export function ratingStakes(attacker: number, defender: number, bot = false): { gain: number; loss: number } {
  const expected = 1 / (1 + 10 ** ((defender - attacker) / 400));
  const gain = Math.max(4, Math.round(40 * (1 - expected)));
  const loss = Math.max(4, Math.round(30 * expected));
  return { gain: bot ? Math.ceil(gain / 2) : gain, loss: Math.min(loss, Math.max(0, attacker)) };
}

/** Thưởng của hệ thống khi công thắng, theo cấp tướng cao nhất bên thủ. Không lấy từ người thủ. */
export function pvpReward(d: PvpDefense): { resources: Partial<Resources>; heroXp: number } {
  const lv = Math.max(1, ...d.guards.map((g) => g.level));
  return { resources: { gold: 120 + lv * 8, wood: 60 + lv * 4, stone: 60 + lv * 4 }, heroXp: 20 + lv };
}

export function lootOf(r: Resources): Partial<Resources> {
  const part = (v: number) => Math.min(PVP.lootCap, Math.floor(Math.max(0, v - PVP.lootSafe) * PVP.lootShare));
  const out: Partial<Resources> = {};
  for (const k of ['gold', 'wood', 'stone'] as const) if (part(r[k]) > 0) out[k] = part(r[k]);
  return out;
}

/** Đối thủ máy, dùng khi chưa đủ người chơi. Cùng `level` và `seed` luôn cho cùng một trận hình. */
export function botDefense(level: number, seed: number): { name: string; defense: PvpDefense } {
  const lv = Math.min(100, Math.max(1, Math.floor(level)));
  const s = Math.abs(Math.floor(seed));
  // Kael là tướng độc quyền và Megumi chỉ có ở Giếng Ước nên máy không dùng.
  const pool = (Object.keys(HEROES) as HeroId[]).filter((id) => id !== 'kael' && id !== 'megumi');
  const n = lv < 15 ? 1 : lv < 40 ? 2 : 3;
  const picks = Array.from({ length: n }, (_, i) => pool[(s + i) % pool.length]);
  const civ = HEROES[picks[0]].civ;
  const heroes = Object.fromEntries(picks.map((id, i) => [id, Math.max(1, lv - i * 2)])) as Partial<Record<HeroId, number>>;
  const f = suggestFormation({ civ, heroes });
  const spots = Object.keys(TOWER_SPOTS) as TowerSpot[];
  const troopLevel = Math.max(1, Math.min(TROOP_MAX_LEVEL, Math.round(lv * 0.3)));
  const castleLevel = Math.max(1, Math.min(25, Math.round(lv / 4)));
  const tower = spots[s % spots.length];
  return {
    name: `Máy ${(s % 900) + 100}`,
    defense: buildDefense(
      { ...f, troops: f.troops.slice(0, lv < 15 ? 3 : 6), tower, fort: planFort(s % 5, castleLevel, [towerCell(tower)]) },
      {
        civ,
        heroes,
        castleLevel,
        troopLevels: TROOP_DEFS.map(() => troopLevel),
        troopPower: 0,
        resources: { gold: 0, wood: 0, stone: 0, knowledge: 0 },
      },
    ),
  };
}
