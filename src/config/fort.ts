/**
 * Công sự: phần chiến thuật chung của Thủ thành, Công thành và Đấu người chơi.
 * Sân chia ba ngả đường (trên, giữa, dưới), mỗi ngả sáu ô đặt. Bên thủ bày công sự lên ô trong giới hạn điểm,
 * bên công trinh sát rồi chọn ngả đánh và gọi khí tài. Sức công sự theo cấp Thành chính, không theo tướng.
 * File dùng chung cho trò chơi và máy chủ nên không import Phaser hay thứ gì chỉ có ở trình duyệt.
 */
import { packEndlessWave, waveEnemies, type EnemyType } from './defense';
import { heroStats, type HeroId, type HeroStats } from './heroes';

export type FortType = 'arrow' | 'ballista' | 'catapult' | 'frost' | 'wall' | 'trap';
export type FortAim = 'front' | 'strong' | 'weak' | 'crowd';
export type FortRoute = 0 | 1 | 2;

export const FORT_FIELD = {
  cols: 6,
  rows: 3,
  /** Biên trên và dưới của dải đi được ở sân ba ngả (giữa sân vẫn ở 500 như sân cũ). */
  laneTop: 370,
  laneBottom: 632,
  rowY: [425, 512, 599] as const,
  /** Ô cột 0 cách mép sân bên thủ chừng này, mỗi cột sau xa thêm colStep. */
  colFrom: 430,
  colStep: 120,
  /** Nửa bề ngang một ngả: tường chắn kín đúng ngả của nó. */
  halfRow: 44,
};
export const FORT_CELLS = FORT_FIELD.cols * FORT_FIELD.rows;
export const ROUTE_LABEL = ['Ngả trên', 'Ngả giữa', 'Ngả dưới'] as const;

export const FORT_AIM: Record<FortAim, { label: string; note: string }> = {
  front: { label: 'Gần thành nhất', note: 'Bắn kẻ đã tiến sâu nhất' },
  strong: { label: 'Nhiều máu nhất', note: 'Bắn kẻ còn nhiều máu nhất' },
  weak: { label: 'Ít máu nhất', note: 'Kết liễu kẻ sắp gục' },
  crowd: { label: 'Đám đông nhất', note: 'Bắn vào chỗ đông quân nhất' },
};
export const FORT_AIMS = Object.keys(FORT_AIM) as FortAim[];

export interface FortDef {
  name: string;
  /** Điểm công sự khi bày trước trận. */
  points: number;
  /** Vàng trong trận khi dựng thêm lúc đang đánh. */
  gold: number;
  /** Số cái tối đa trên sân. */
  max: number;
  hp: number;
  dmg: number;
  everyMs: number;
  range: number;
  minRange?: number;
  /** Bán kính nổ của đá, hoặc nửa bề ngang đường tên của nỏ. */
  radius?: number;
  aim: FortAim | null;
  desc: string;
  counter: string;
}

/** Chỉ số ở Thành chính cấp 1. Máu và sát thương nhân thêm theo cấp Thành chính (fortScale) và bậc trong trận. */
export const FORT_DEFS: Record<FortType, FortDef> = {
  arrow: { name: 'Tháp Tên', points: 3, gold: 90, max: 5, hp: 900, dmg: 40, everyMs: 850, range: 400, aim: 'front', desc: 'Bắn nhanh từng mục tiêu ở cả ba ngả.', counter: 'Yếu trước kẻ nhiều máu.' },
  ballista: { name: 'Nỏ Thần', points: 4, gold: 140, max: 4, hp: 800, dmg: 130, everyMs: 2400, range: 620, radius: 46, aim: 'strong', desc: 'Mũi tên xuyên cả hàng trong ngả của nó và bỏ qua phần lớn giáp.', counter: 'Chỉ bắn được một ngả.' },
  catapult: { name: 'Máy Ném Đá', points: 4, gold: 150, max: 4, hp: 800, dmg: 110, everyMs: 3000, range: 640, minRange: 170, radius: 115, aim: 'crowd', desc: 'Đá nổ lan, hợp với đám đông đi chậm.', counter: 'Đá rơi chậm, không bắn được kẻ áp sát.' },
  frost: { name: 'Trụ Băng', points: 3, gold: 110, max: 3, hp: 900, dmg: 14, everyMs: 1000, range: 240, aim: null, desc: 'Làm chậm mọi kẻ địch quanh trụ.', counter: 'Sát thương thấp, cần tháp khác đi kèm.' },
  wall: { name: 'Tường Lũy', points: 1, gold: 40, max: 6, hp: 2600, dmg: 0, everyMs: 0, range: 0, aim: null, desc: 'Chặn kín một ngả, kẻ địch phải phá mới qua được.', counter: 'Khí tài phá thành húc rất nhanh.' },
  trap: { name: 'Bẫy Chông', points: 1, gold: 30, max: 4, hp: 0, dmg: 150, everyMs: 6000, range: 56, aim: null, desc: 'Ẩn dưới đất, giữ chân và đâm kẻ giẫm phải. Sập được 3 lần.', counter: 'Xe Khiên cán qua thì bẫy hỏng.' },
};
export const FORT_TYPES = Object.keys(FORT_DEFS) as FortType[];

export const FORT = {
  trapCharges: 3,
  trapRootMs: 1500,
  chillMs: 1400,
  chillMult: 0.55,
  stoneFlightMs: 750,
  /** Nỏ chỉ tính chừng này phần phòng thủ của mục tiêu. */
  ballistaDefTake: 0.4,
  maxLevel: 3,
  levelMult: [1, 1.5, 2.1] as const,
  /** Giá nâng lên bậc 2 và 3 so với giá dựng. */
  upgradeCost: [0.9, 1.5] as const,
  /** Sửa đầy một công sự gần sập tốn chừng này giá dựng; hư ít thì trả ít. */
  repairCost: 0.6,
  refund: 0.5,
  buildCooldownMs: 1500,
  /** Thủ thành: giờ chuẩn bị trước đợt đầu và giữa hai đợt. */
  firstWaveMs: 6000,
  waveGapMs: 8000,
  spawnGapMs: 850,
  /** Tướng, Phó tướng và thức thần gây chừng này phần sát thương lên công trình. */
  heroVsStruct: 0.3,
  /** Sức tướng trong trận có công sự, sau khi nén chênh lệch cấp. */
  heroPower: 0.7,
  /** Phần chênh lệch cấp tướng còn giữ lại (số mũ): 1 là nguyên vẹn, 0 là mọi cấp như nhau. */
  heroGap: 0.25,
  /** Máu nhà chính và Trụ Hộ Thành nhân chừng này ở Công thành và đấu người chơi. */
  siegeCastleHp: 2,
  pvpCastleHp: 3,
  /** Sức quái Thủ thành và quân địch Công thành ở sân này (đấu người chơi thì hai bên đúng chỉ số của mình). */
  waveFoe: { hp: 2.5, atk: 2.5 },
  siegeFoe: { hp: 1.5, atk: 1.6 },
  /** Công sự phe địch mạnh thêm chừng này, vì máy không biết dựng thêm hay sửa chữa giữa trận như người. */
  siegeFort: { dmg: 2, hp: 1.5 },
  pvpFort: { dmg: 2.6, hp: 1.8 },
  /** Quái nặng phá công trình nhanh, quái nhanh thì chậm. */
  foeVsStruct: { grunt: 1, runner: 0.6, brute: 2, salamander: 1, golem: 2.4, treantBoss: 2.4, infernoBoss: 2.4 } as Record<EnemyType, number>,
};

/** Hệ số theo cấp Thành chính (1..25). */
export function fortScale(castleLevel: number): { dmg: number; hp: number } {
  const L = Math.max(1, Math.min(25, castleLevel)) - 1;
  return { dmg: 1 + 0.375 * L, hp: 1 + 0.32 * L };
}

export function fortBudget(castleLevel: number): number {
  return 12 + Math.floor(Math.max(1, Math.min(25, castleLevel)) * 0.6);
}

export interface FortPiece {
  type: FortType;
  cell: number;
  aim?: FortAim;
}

export type FortEventAct = 'build' | 'upgrade' | 'repair' | 'remove' | 'fall' | 'bolt' | 'frost' | 'trap';

/** Một công sự đang có trên sân. */
export interface FortBuild {
  id: number;
  type: FortType;
  cell: number;
  side: 'ally' | 'enemy';
  x: number;
  y: number;
  level: number;
  aim: FortAim;
  /** Mã đơn vị trong DefenseSim (0 với bẫy vì bẫy không bị nhắm được). */
  unitId: number;
  /** Lần sập còn lại của bẫy. */
  charges: number;
  next: number;
  lastShot: number;
  /** Hướng vừa bắn, để vẽ nòng. */
  aimX: number;
}

export const fortPoints = (list: readonly FortPiece[]): number => list.reduce((n, p) => n + FORT_DEFS[p.type].points, 0);
export const fortCell = (col: number, row: number): number => row * FORT_FIELD.cols + col;
export const fortRow = (cell: number): FortRoute => Math.floor(cell / FORT_FIELD.cols) as FortRoute;
export const fortCol = (cell: number): number => cell % FORT_FIELD.cols;

/** Toạ độ sân của một ô. Bên thủ ở phải (`fieldWidth` có giá trị) thì lật theo mép phải. */
export function fortPos(cell: number, fieldWidth?: number): { x: number; y: number } {
  const d = FORT_FIELD.colFrom + fortCol(cell) * FORT_FIELD.colStep;
  return { x: fieldWidth === undefined ? d : fieldWidth - d, y: FORT_FIELD.rowY[fortRow(cell)] };
}

export function routeOf(y: number): FortRoute {
  const r = FORT_FIELD.rowY;
  return y < (r[0] + r[1]) / 2 ? 0 : y < (r[1] + r[2]) / 2 ? 1 : 2;
}

/** Kiểm tra bố phòng. Trả về bản sạch hoặc câu báo lỗi. `blocked` là các ô đã có Trụ Hộ Thành. */
export function checkFort(raw: unknown, castleLevel: number, blocked: readonly number[] = []): FortPiece[] | string {
  if (!Array.isArray(raw)) return 'Bố phòng không đúng định dạng';
  if (raw.length > FORT_CELLS) return 'Bố phòng có quá nhiều công sự';
  const used = new Set<number>(blocked);
  const count: Partial<Record<FortType, number>> = {};
  const out: FortPiece[] = [];
  for (const it of raw) {
    const p = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
    const type = p.type as FortType;
    if (typeof type !== 'string' || !Object.hasOwn(FORT_DEFS, type)) return 'Bố phòng có công sự lạ';
    const cell = p.cell as number;
    if (!Number.isInteger(cell) || cell < 0 || cell >= FORT_CELLS || used.has(cell)) return 'Bố phòng có ô bị trùng hoặc ngoài sân';
    used.add(cell);
    count[type] = (count[type] ?? 0) + 1;
    if (count[type]! > FORT_DEFS[type].max) return `Chỉ đặt được ${FORT_DEFS[type].max} ${FORT_DEFS[type].name}`;
    const aim = typeof p.aim === 'string' && FORT_DEFS[type].aim && Object.hasOwn(FORT_AIM, p.aim) ? (p.aim as FortAim) : undefined;
    out.push(aim ? { type, cell, aim } : { type, cell });
  }
  if (fortPoints(out) > fortBudget(castleLevel)) return `Bố phòng vượt quá ${fortBudget(castleLevel)} điểm công sự`;
  return out;
}

/** Thứ tự xây của các kiểu bố phòng dựng sẵn: lấy lần lượt tới khi hết điểm. */
const PLANS: { name: string; note: string; order: [FortType, number, number][] }[] = [
  {
    name: 'Cân bằng',
    note: 'Tháp chia đều ba ngả',
    order: [['arrow', 1, 1], ['ballista', 0, 0], ['ballista', 0, 2], ['wall', 4, 0], ['wall', 4, 2], ['catapult', 0, 1], ['arrow', 2, 0], ['arrow', 2, 2], ['frost', 2, 1], ['trap', 5, 0], ['trap', 5, 2], ['wall', 4, 1], ['arrow', 1, 0]],
  },
  {
    name: 'Nút thắt giữa',
    note: 'Tường bịt hai cánh, hỏa lực dồn vào ngả giữa',
    order: [['wall', 3, 0], ['wall', 3, 2], ['frost', 2, 1], ['arrow', 1, 0], ['arrow', 1, 2], ['ballista', 0, 1], ['wall', 4, 0], ['wall', 4, 2], ['catapult', 0, 0], ['trap', 5, 1], ['catapult', 0, 2], ['trap', 4, 1]],
  },
  {
    name: 'Pháo sau lũy',
    note: 'Máy ném đá nấp sau tường, sợ kẻ nhanh áp sát',
    order: [['catapult', 0, 0], ['catapult', 0, 2], ['wall', 4, 1], ['wall', 4, 0], ['wall', 4, 2], ['frost', 3, 1], ['catapult', 0, 1], ['arrow', 1, 1], ['trap', 5, 1], ['arrow', 2, 0], ['wall', 3, 2]],
  },
  {
    name: 'Lệch cánh trên',
    note: 'Ngả trên dày đặc, ngả dưới mỏng',
    order: [['ballista', 1, 0], ['frost', 3, 0], ['arrow', 2, 0], ['arrow', 1, 1], ['wall', 4, 0], ['trap', 5, 2], ['catapult', 0, 0], ['wall', 3, 2], ['arrow', 2, 1], ['ballista', 0, 1], ['trap', 4, 2]],
  },
  {
    name: 'Lệch cánh dưới',
    note: 'Ngả dưới dày đặc, ngả trên mỏng',
    order: [['ballista', 1, 2], ['frost', 3, 2], ['arrow', 2, 2], ['arrow', 1, 1], ['wall', 4, 2], ['trap', 5, 0], ['catapult', 0, 2], ['wall', 3, 0], ['arrow', 2, 1], ['ballista', 0, 1], ['trap', 4, 0]],
  },
];
export const FORT_PLANS = PLANS.map((p, i) => ({ id: i, name: p.name, note: p.note }));

export function planFort(plan: number, castleLevel: number, blocked: readonly number[] = []): FortPiece[] {
  let left = fortBudget(castleLevel);
  const out: FortPiece[] = [];
  for (const [type, col, row] of PLANS[Math.abs(Math.floor(plan)) % PLANS.length].order) {
    const cell = fortCell(col, row);
    if (blocked.includes(cell) || FORT_DEFS[type].points > left) continue;
    left -= FORT_DEFS[type].points;
    out.push({ type, cell });
  }
  return out;
}

// ---------------------------------------------------------------- khí tài bên công

export type EngineType = 'ram' | 'trebuchet' | 'mantlet';

export interface EngineDef {
  name: string;
  key: string;
  gold: number;
  hp: number;
  atk: number;
  def: number;
  speed: number;
  range: number;
  cooldownMs: number;
  windupMs: number;
  desc: string;
}

/** Mã kind trong DefenseSim: công sự, máy bắn đá và xe khiên. Xe công thành dùng lại SIEGE_RAM_KIND (-3). */
export const STRUCT_KIND = -7;
export const TREBUCHET_KIND = -8;
export const MANTLET_KIND = -9;
export const ENGINE_KIND: Record<EngineType, number> = { ram: -3, trebuchet: TREBUCHET_KIND, mantlet: MANTLET_KIND };
export const ENGINE_MAX = 3;
export const ENGINE_COOLDOWN_MS = 5000;

/** Khí tài chỉ đánh công trình trong ngả đang chọn. Chỉ số ở Thành chính cấp 1. */
export const ENGINE_DEFS: Record<EngineType, EngineDef> = {
  ram: { name: 'Xe Công Thành', key: 'U', gold: 160, hp: 3000, atk: 100, def: 70, speed: 0.062, range: 84, cooldownMs: 1500, windupMs: 420, desc: 'Húc tường và cổng rất mạnh, phải áp sát.' },
  trebuchet: { name: 'Máy Bắn Đá', key: 'I', gold: 210, hp: 800, atk: 200, def: 10, speed: 0.05, range: 680, cooldownMs: 3600, windupMs: 700, desc: 'Phá công sự từ ngoài tầm bắn của tháp. Yếu máu, cần lính giữ.' },
  mantlet: { name: 'Xe Khiên', key: 'O', gold: 120, hp: 5200, atk: 0, def: 110, speed: 0.08, range: 60, cooldownMs: 2000, windupMs: 0, desc: 'Hút tên về mình, phá bẫy và che quân đi sát phía sau.' },
};
export const ENGINE_TYPES = Object.keys(ENGINE_DEFS) as EngineType[];
/** Quân đứng trong bán kính này quanh Xe Khiên chỉ chịu chừng này phần sát thương từ công sự. */
export const MANTLET_COVER = { radius: 170, take: 0.5 };

// ---------------------------------------------------------------- tướng và đợt quái

/** Mức tăng sức địch: Thủ thành theo màn (màn đầu nhẹ để làm quen), Công thành cố định. */
export function fortFoeBuff(stage: number | null): { hpMult: number; atkMult: number } {
  const f = stage === null ? FORT.siegeFoe : FORT.waveFoe;
  const ease = stage === null ? 1 : stage < 5 ? 0.55 + 0.09 * stage : Math.min(1.2, 1 + (stage - 5) * 0.012);
  return { hpMult: f.hp * ease, atkMult: f.atk * ease };
}

/** Cấp tướng chuẩn của một màn Thủ thành, dùng để nén chênh lệch cấp. */
export function stageHeroLevel(stage: number): number {
  return Math.max(1, Math.min(100, 8 + (Math.max(1, Math.floor(stage)) - 1) * 6));
}

/**
 * Chỉ số tướng trong trận có công sự: phần hơn (hoặc kém) so với cấp chuẩn của trận bị nén theo FORT.heroGap,
 * rồi nhân FORT.heroPower. Tướng gấp 4 lần sức chuẩn chỉ còn mạnh khoảng gấp 1,4.
 */
export function fortHeroStats(id: HeroId, level: number, refLevel: number): HeroStats {
  const s = heroStats(id, level);
  const r = heroStats(id, refLevel);
  const mix = (a: number, b: number) => b * (a / Math.max(1, b)) ** FORT.heroGap;
  return { ...s, hp: Math.round(mix(s.hp, r.hp) * FORT.heroPower), atk: Math.round(mix(s.atk, r.atk) * FORT.heroPower), def: Math.round(mix(s.def, r.def)) };
}

export interface FortSpawn {
  type: EnemyType;
  power: number;
  route: FortRoute;
}

/** Số con tối đa một đợt; đông hơn thì gộp thành tinh anh như Tử Thủ. */
export const FORT_WAVE_CAP = 24;

/** Đợt quái của Thủ thành kèm ngả đường. Cùng màn và đợt luôn cho cùng kết quả, nên người chơi trinh sát trước được. */
export function fortWave(stage: number, wave: number, totalWaves: number): FortSpawn[] {
  const s = Math.max(1, Math.floor(stage));
  const list = waveEnemies(s, wave, totalWaves);
  if (s >= 3 && wave >= 2) for (let i = 0; i < Math.min(4, 1 + Math.floor(s / 5)); i++) list.splice(2 + i * 2, 0, 'salamander');
  if (s >= 5 && wave >= 3) for (let i = 0; i < Math.min(3, 1 + Math.floor(s / 10)); i++) list.push('golem');
  const h = (s * 7 + wave * 5 + ((s * wave) % 4)) % 6;
  const main = (h % 3) as FortRoute;
  const flank = ((main + 1 + Math.floor(h / 3)) % 3) as FortRoute;
  const rest = (3 - main - flank) as FortRoute;
  let grunt = 0;
  return packEndlessWave(list, FORT_WAVE_CAP).map((u) => {
    let route = main;
    if (u.type === 'runner') route = flank;
    else if (u.type === 'salamander') route = wave >= 4 ? rest : flank;
    else if (u.type === 'grunt' && wave >= 3 && grunt++ % 3 === 2) route = wave >= 4 ? rest : flank;
    return { ...u, route };
  });
}

/** Tóm tắt đợt theo ngả: số con mỗi loại. */
export function scoutWave(stage: number, wave: number, totalWaves: number): Partial<Record<EnemyType, number>>[] {
  const out: Partial<Record<EnemyType, number>>[] = [{}, {}, {}];
  for (const u of fortWave(stage, wave, totalWaves)) out[u.route][u.type] = (out[u.route][u.type] ?? 0) + u.power;
  return out;
}

/** Công sự của pháo đài máy: mỗi pháo đài một kiểu bày cố định để người chơi trinh sát rồi chọn ngả đánh. */
export function fortOfSiege(level: number, power: number): { plan: number; enemy: FortPiece[]; enemyLevel: number; towerFromEdge: number } {
  const plan = (Math.max(1, Math.floor(power)) + Math.floor(level)) % PLANS.length;
  const enemyLevel = Math.max(1, Math.min(25, 1 + (level - 1) / 4));
  const col = 3;
  return { plan, enemy: planFort(plan, enemyLevel, [fortCell(col, 1)]), enemyLevel, towerFromEdge: FORT_FIELD.colFrom + col * FORT_FIELD.colStep };
}
