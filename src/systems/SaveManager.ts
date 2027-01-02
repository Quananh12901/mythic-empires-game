import { ALL_TROOP_IDS, TROOP_MAX_LEVEL } from '../config/army';
import { BUILDINGS, LEGACY_TYPE_ORDER } from '../config/buildings';
import { LEGACY_SAVE_KEY, MAP_GROW, MAP_TILES, SAVE_BACKUP_KEY, SAVE_KEY } from '../config/constants';
import { ASSAULT, VILLAGE_COUNT } from '../config/assault';
import { CIV_ORDER, CIVS, type CivId } from '../config/civilizations';
import { sanitizeStars } from '../config/campaignStars';
import { checkFort } from '../config/fort';
import { heroUsable } from '../config/exclusive';
import { anyCivHeroes, HEROES, heroesOfCiv, mustWish, TEAM_SIZE, type HeroId } from '../config/heroes';
import { DEFAULT_SHIKIGAMI, SHIKIGAMI_IDS } from '../config/megumi';
import { STARTING_RESOURCES } from '../config/resources';
import { buildTerritoryMap, type FactionId } from '../config/territory';
import { bus } from '../core/EventBus';
import { sanitizeHuntPass } from './huntPass';
import {
  RESOURCE_TYPES,
  type ArmySave,
  type AssaultSave,
  type BuildingInstance,
  type BuildingTypeId,
  type ChapterTestRecord,
  type DailyQuestsSave,
  type DrillProgress,
  type ExamRecord,
  type GachaSave,
  type HeroesSave,
  type LearningStats,
  type TerritorySave,
  type Resources,
  type SaveData,
  type SubjectId,
} from '../core/types';
import { makeId } from '../utils/id';
import { trimRewardLog } from './learning/RewardService';
import { sanitizeCards } from './learning/recall';
import { defaultGacha, sanitizeGacha } from './GachaManager';
import { defaultEquipment, sanitizeEquipment } from './EquipmentManager';
import { readGuardSave } from './garrison';
import { widenSave } from './widerVillage';
import { sanitizeLayouts } from './layoutEditor';

export type LoadSource = 'v2' | 'migrated-v1' | 'new' | 'recovered';

export interface LoadResult {
  data: SaveData;
  source: LoadSource;
  warning?: string;
}

/** Bố cục cho vương quốc mới, chừa lối đi giữa các công trình: [chỉ số loại, x, y]. */
const DEFAULT_LAYOUT: [number, number, number][] = [
  [0, 19, 19],
  [1, 29, 21],
  [2, 10, 20],
  [3, 20, 10],
  [4, 28, 13],
  [5, 12, 28],
  [6, 10, 10],
  [7, 29, 29],
];

export function createDefaultSave(now = Date.now(), civ: CivId | null = null): SaveData {
  return {
    version: 2,
    grid: MAP_TILES,
    createdAt: now,
    updatedAt: now,
    resources: { ...STARTING_RESOURCES },
    buildings: DEFAULT_LAYOUT.map(([t, x, y]) => ({
      id: makeId(),
      type: LEGACY_TYPE_ORDER[t],
      x: x + MAP_GROW,
      y: y + MAP_GROW,
      level: 1,
      lastCollect: now,
    })),
    player: { name: 'Lãnh chúa', xp: 0 },
    learning: { answered: 0, correct: 0, correctIds: [], streak: 0, bestStreak: 0, lessons: {}, tests: {}, qbox: {}, cards: {}, subject: 'ttnh', exams: [], drills: {} },
    rewardLog: [],
    heroes: defaultHeroes(civ),
    army: defaultArmy(),
    territory: defaultTerritory(),
    dailyQuests: defaultDailyQuests(),
    gacha: defaultGacha(),
    huntPass: { base: 0, used: 0 },
    equipment: defaultEquipment(),
    civ,
    origin: 'new',
  };
}

/**
 * Tướng có sẵn khi chọn nền văn minh (chưa chọn thì của mọi nền) mà người đang chơi được dùng. Tướng phải quay ở Giếng Ước
 * (`mustWish`) không bao giờ có sẵn. Tướng độc quyền xem `config/exclusive.ts`.
 */
export function heroesFor(civ: CivId | null): HeroId[] {
  return (civ ? [...heroesOfCiv(civ), ...anyCivHeroes()] : (Object.keys(HEROES) as HeroId[])).filter((id) => !mustWish(id) && !HEROES[id].bossOnly && heroUsable(id));
}

/**
 * Tướng khởi đầu miễn phí ở cấp 1. Đã chọn nền văn minh thì chỉ có tướng của phe đó (Long Tộc: Kael và Vân Long,
 * Hoa Quả Sơn: Ngộ Không), tướng đầu tiên đứng ô đầu đội hình.
 * Chưa chọn (bản lưu cũ, chế độ nhà phát triển): có đủ tướng, Kael dẫn đầu như trước.
 */
export function defaultHeroes(civ: CivId | null = null): HeroesSave {
  const ids = heroesFor(civ);
  return {
    roster: Object.fromEntries(ids.map((id) => [id, { level: 1, xp: 0 }])),
    team: [ids[0] ?? null, ...Array(TEAM_SIZE - 1).fill(null)],
    shikigami: { [DEFAULT_SHIKIGAMI]: true },
  };
}

/** Thức thần đã thu phục: chỉ giữ mã hợp lệ có giá trị true; Ngọc Khuyển luôn có. */
export function sanitizeShikigami(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = { [DEFAULT_SHIKIGAMI]: true };
  if (raw && typeof raw === 'object') {
    for (const id of SHIKIGAMI_IDS) if ((raw as Record<string, unknown>)[id] === true) out[id] = true;
  }
  return out;
}

/**
 * Sửa dữ liệu tướng: bỏ tướng không tồn tại hoặc khác phe, giới hạn cấp, đội hình không trùng.
 * `gachaUnlocked`: tướng mở từ Giếng Ước, được giữ dù khác phe.
 */
export function sanitizeHeroes(raw: unknown, civ: CivId | null = null, gachaUnlocked: readonly string[] = []): HeroesSave {
  const out = defaultHeroes(civ);
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Partial<HeroesSave>;
  if (o.roster && typeof o.roster === 'object') {
    for (const [id, p] of Object.entries(o.roster)) {
      const def = HEROES[id as keyof typeof HEROES];
      if (!def || !p || typeof p !== 'object' || !heroUsable(id)) continue;
      const fromWish = gachaUnlocked.includes(id);
      // Tướng phải quay ở Giếng Ước: chưa quay ra thì bỏ (bản ngày 18/12/2026 lỡ tặng sẵn Megumi, bản 0.17.0 tặng năm tướng `wishOnly`).
      // Tướng săn được giữ nguyên khi đổi phe, độc lập với Giếng Ước.
      if (!def.bossOnly && !fromWish && (mustWish(def.id) || (civ && def.civ !== civ && !def.anyCiv))) continue;
      out.roster[id] = {
        // Tướng có cấp khởi đầu (La Hầu) chưa bao giờ thấp hơn cấp đó, kể cả bản lưu nhận tướng này lúc còn về đội ở cấp 1.
        level: Math.min(def.maxLevel, Math.max(def.startLevel ?? 1, int((p as { level?: unknown }).level, 1))),
        xp: Math.max(0, int((p as { xp?: unknown }).xp, 0)),
      };
    }
  }
  if (Array.isArray(o.team)) {
    const seen = new Set<string>();
    out.team = Array.from({ length: TEAM_SIZE }, (_, i) => {
      const id = o.team![i];
      if (typeof id !== 'string' || !out.roster[id] || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
    // Đổi sang phe khác làm đội trống: tướng khởi đầu của phe vào ô đầu.
    if (civ && !out.team.some(Boolean)) out.team[0] = Object.keys(out.roster)[0] ?? null;
    // Tướng dẫn đầu vừa bị bỏ (tặng ở bản 0.17.0): tướng kế trong đội lên thay. Ô đầu người chơi tự để trống thì giữ nguyên.
    const next = out.team.findIndex(Boolean);
    if (next > 0 && typeof o.team[0] === 'string') {
      out.team[0] = out.team[next];
      out.team[next] = null;
    }
  }
  out.shikigami = sanitizeShikigami(o.shikigami);
  return out;
}

/**
 * Bản 0.17.0 tặng sẵn tướng `wishOnly` khi chọn phe. Tướng nào người chơi đã nuôi (lên cấp hoặc có XP) thì ghi như đã quay ra
 * để không mất công; tướng chưa đụng tới thì `sanitizeHeroes` bỏ, muốn có phải quay.
 */
function keepRaisedHeroes(heroes: unknown, civ: CivId | null, gacha: GachaSave): void {
  const roster = isObj(heroes) && isObj(heroes.roster) ? heroes.roster : {};
  for (const [id, p] of Object.entries(roster)) {
    const def = HEROES[id as HeroId];
    if (!def?.wishOnly || (civ && def.civ !== civ) || gacha.unlocked.includes(id) || !isObj(p)) continue;
    if (int(p.level, 1) > 1 || int(p.xp, 0) > 0) gacha.unlocked.push(id);
  }
}

/** Kiểm tra mã nền văn minh đọc từ bản lưu. */
export function sanitizeCiv(v: unknown): CivId | null {
  return typeof v === 'string' && v in CIVS ? (v as CivId) : null;
}

/**
 * Gắn nền văn minh vào bản lưu (khi tài khoản vừa chọn phe): bỏ tướng phe khác, giữ cấp và XP của tướng cùng phe,
 * thêm tướng khởi đầu nếu còn thiếu. Công trình, tài nguyên, lính giữ nguyên.
 */
export function applyCiv(save: SaveData, civ: CivId): SaveData {
  save.civ = civ;
  save.heroes = sanitizeHeroes(save.heroes, civ, save.gacha?.unlocked);
  return save;
}

/** Mọi loại lính khởi đầu ở cấp 1, chưa qua màn bảo vệ thành nào. Bản lưu cũ đi qua sanitizeArmy nên tự có mục này. */
export function defaultArmy(): ArmySave {
  return { levels: Object.fromEntries(ALL_TROOP_IDS.map((id) => [id, 1])), bestStage: 0, bestEndlessWave: 0, bestSiegeStage: 0, civSiege: {}, assault: defaultAssault() };
}

/** Chưa đánh làng nào, đội quân để trống nên lúc vào trận dùng đội xếp sẵn. */
export function defaultAssault(): AssaultSave {
  return { stars: {}, taken: {}, army: {} };
}

/** Sửa tiến độ Đánh làng, Giữ làng và Thú triều: bỏ làng không có, kẹp số sao và phần của cải, bỏ loại lính lạ. Hạn chỗ quân xét lại lúc vào trận. */
export function sanitizeAssault(raw: unknown): AssaultSave {
  const out = defaultAssault();
  if (!isObj(raw)) return out;
  const at = (v: unknown, key: string): unknown => (isObj(v) ? v[key] : undefined);
  for (let no = 1; no <= VILLAGE_COUNT; no++) {
    const stars = Math.min(3, int(at(raw.stars, String(no)), 0));
    if (stars > 0) out.stars[no] = stars;
    const taken = Math.min(1, num(at(raw.taken, String(no)), 0));
    if (taken > 0) out.taken[no] = taken;
  }
  for (const id of ALL_TROOP_IDS) {
    const n = Math.min(ASSAULT.maxSpace, int(at(raw.army, id), 0));
    if (n > 0) out.army[id] = n;
  }
  const guard = readGuardSave(raw.guard);
  if (guard) out.guard = guard;
  const hold = int(raw.hold, 0);
  if (hold > 0) out.hold = hold;
  const tide = int(raw.tide, 0);
  if (tide > 0) out.tide = tide;
  return out;
}

export function sanitizeArmy(raw: unknown): ArmySave {
  const out = defaultArmy();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Partial<ArmySave>;
  if (o.levels && typeof o.levels === 'object') {
    for (const id of ALL_TROOP_IDS) {
      const v = (o.levels as Record<string, unknown>)[id];
      out.levels[id] = Math.min(TROOP_MAX_LEVEL, Math.max(1, int(v, 1)));
    }
  }
  out.bestStage = Math.max(0, int(o.bestStage, 0));
  out.bestEndlessWave = Math.max(0, int(o.bestEndlessWave, 0));
  out.bestSiegeStage = Math.max(0, int(o.bestSiegeStage, 0));
  out.civSiege = {};
  if (o.civSiege && typeof o.civSiege === 'object') {
    for (const [civ, v] of Object.entries(o.civSiege as Record<string, unknown>)) {
      if ((CIV_ORDER as string[]).includes(civ)) out.civSiege[civ] = Math.max(0, Math.min(5, int(v, 0)));
    }
  }
  // Hạn điểm theo cấp Thành chính được xét lại lúc vào trận, ở đây chỉ loại bố phòng hỏng.
  const fort = o.fort === undefined ? '' : checkFort(o.fort, 25);
  if (typeof fort !== 'string') out.fort = fort;
  out.assault = sanitizeAssault(o.assault);
  return out;
}

/** Chưa có tiến độ nhiệm vụ trong ngày. */
export function defaultDailyQuests(): DailyQuestsSave {
  return { date: '', learn: 0, build: 0, win: 0 };
}

export function sanitizeDailyQuests(raw: unknown): DailyQuestsSave {
  if (!isObj(raw)) return defaultDailyQuests();
  return {
    date: typeof raw.date === 'string' ? raw.date.slice(0, 16) : '',
    learn: Math.max(0, int(raw.learn, 0)),
    build: Math.max(0, int(raw.build, 0)),
    win: Math.max(0, int(raw.win, 0)),
  };
}

/** Chưa chiếm ô nào. */
export function defaultTerritory(): TerritorySave {
  return { held: {}, raid: null, nextRaidAt: 0, raidSeq: 0, lastLoss: null };
}

/**
 * Sửa dữ liệu lãnh thổ: bỏ ô không có trên bản đồ của nền văn minh, mốc thời gian không vượt `now`,
 * phản công phải nhắm một ô đang giữ. Thiếu trường (bản lưu cũ) thì bắt đầu trống.
 */
export function sanitizeTerritory(raw: unknown, civ: CivId | null, now = Date.now()): TerritorySave {
  const out = defaultTerritory();
  if (!isObj(raw)) return out;
  const map = buildTerritoryMap(civ);
  if (isObj(raw.held)) {
    for (const [id, r] of Object.entries(raw.held)) {
      if (!map.tiles[id] || !isObj(r)) continue;
      const since = Math.min(now, Math.max(0, num(r.since, now)));
      out.held[id] = { since, lastCollect: Math.min(now, Math.max(since, num(r.lastCollect, since))) };
    }
  }
  out.nextRaidAt = Math.max(0, num(raw.nextRaidAt, 0));
  out.raidSeq = Math.max(0, int(raw.raidSeq, 0));
  const rd = raw.raid;
  if (isObj(rd) && typeof rd.tileId === 'string' && out.held[rd.tileId]) {
    const from = typeof rd.from === 'string' && (rd.from === 'wild' || rd.from in CIVS) ? (rd.from as FactionId) : 'wild';
    const startedAt = Math.max(0, num(rd.startedAt, now));
    out.raid = { tileId: rd.tileId, from, startedAt, expiresAt: Math.max(startedAt, num(rd.expiresAt, startedAt)) };
  }
  const ll = raw.lastLoss;
  if (isObj(ll) && typeof ll.tileId === 'string' && map.tiles[ll.tileId]) out.lastLoss = { tileId: ll.tileId, at: Math.max(0, num(ll.at, 0)) };
  return out;
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const int = (v: unknown, fallback: number) => Math.floor(num(v, fallback));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Sửa tiến độ học: số đếm không âm, điểm bài 0..1, điểm chương 0..15, hộp thuộc 0..4.
 * Mục sai kiểu bị bỏ. Không lọc theo danh sách bài ở đây (xem Curriculum.prune).
 */
export function sanitizeLearning(raw: unknown): LearningStats {
  const o = isObj(raw) ? raw : {};
  const lessons: LearningStats['lessons'] = {};
  if (isObj(o.lessons)) {
    for (const [id, r] of Object.entries(o.lessons)) {
      if (isObj(r)) lessons[id] = { at: Math.max(0, num(r.at, 0)), score: clamp(num(r.score, 0), 0, 1) };
    }
  }
  const tests: LearningStats['tests'] = {};
  if (isObj(o.tests)) {
    for (const [id, r] of Object.entries(o.tests)) {
      if (!isObj(r)) continue;
      const rec: ChapterTestRecord = { best: clamp(int(r.best, 0), 0, 15) };
      if (typeof r.passedAt === 'number' && Number.isFinite(r.passedAt)) rec.passedAt = r.passedAt;
      tests[id] = rec;
    }
  }
  const qbox: LearningStats['qbox'] = {};
  if (isObj(o.qbox)) {
    for (const [id, v] of Object.entries(o.qbox)) {
      if (typeof v === 'number' && Number.isFinite(v)) qbox[id] = clamp(Math.floor(v), 0, 4);
    }
  }
  return {
    answered: Math.max(0, int(o.answered, 0)),
    correct: Math.max(0, int(o.correct, 0)),
    // Bản lưu cũ chưa có danh sách: ước lượng bằng các câu đang ở hộp thuộc 1 trở lên.
    correctIds: Array.isArray(o.correctIds)
      ? [...new Set(o.correctIds.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64))]
      : Object.keys(qbox).filter((id) => qbox[id] > 0),
    streak: Math.max(0, int(o.streak, 0)),
    bestStreak: Math.max(0, int(o.bestStreak, 0)),
    lessons,
    tests,
    qbox,
    // Bản cũ chưa có thẻ. Hộp 0 là câu trả lời sai lần gần nhất, đưa vào lượt ôn đầu tiên.
    cards: sanitizeCards(o.cards ?? Object.fromEntries(Object.keys(qbox)
      .filter(id => qbox[id] === 0).map(id => [id, { correct: false, level: 0, due: 0 }]))),
    subject: isSubject(o.subject) ? o.subject : 'ttnh',
    exams: sanitizeExams(o.exams),
    drills: sanitizeDrills(o.drills),
  };
}

const SUBJECT_KEYS: readonly SubjectId[] = ['ttnh', 'vimo', 'lhp', 'triet'];
const isSubject = (v: unknown): v is SubjectId => SUBJECT_KEYS.includes(v as SubjectId);

/** Số lần thi thử giữ lại trong bản lưu. */
export const EXAM_HISTORY_LIMIT = 30;

/** Giữ mã câu hợp lệ, bỏ trùng. Câu vừa đúng vừa sai thì tính là sai để người chơi làm lại. */
function sanitizeDrills(raw: unknown): Record<string, DrillProgress> {
  const out: Record<string, DrillProgress> = {};
  if (!isObj(raw)) return out;
  const ids = (v: unknown) => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])];
  for (const [key, r] of Object.entries(raw)) {
    if (!isObj(r)) continue;
    const wrong = ids(r.wrong);
    out[key] = { right: ids(r.right).filter((id) => !wrong.includes(id)), wrong };
  }
  return out;
}

function sanitizeExams(raw: unknown): ExamRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: ExamRecord[] = [];
  for (const r of raw) {
    if (!isObj(r) || !isSubject(r.subject)) continue;
    const scope = r.scope === 'full' ? 'full' : int(r.scope, 0);
    const total = int(r.total, 0);
    if ((scope !== 'full' && scope < 1) || total < 1) continue;
    out.push({ subject: r.subject, scope, correct: clamp(int(r.correct, 0), 0, total), total, at: Math.max(0, num(r.at, 0)) });
  }
  return out.slice(-EXAM_HISTORY_LIMIT);
}

/**
 * Chuyển dữ liệu bản v1 ({ r: [vàng, gỗ, đá, tri thức], b: [{ t, x, y, l }] }) sang v2.
 * Giữ nguyên tài nguyên, vị trí và cấp. Trả null nếu dữ liệu không đúng dạng.
 */
export function migrateV1(raw: unknown, now = Date.now()): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const v1 = raw as { r?: unknown; b?: unknown };
  if (!Array.isArray(v1.r) || !Array.isArray(v1.b)) return null;
  // V1 chưa có lịch ôn. Dùng bộ thẻ trống của bản mới, không suy ra từ tài nguyên.
  const save = createDefaultSave(now);
  RESOURCE_TYPES.forEach((t, i) => {
    save.resources[t] = Math.max(0, int((v1.r as unknown[])[i], save.resources[t]));
  });
  const buildings: BuildingInstance[] = [];
  for (const item of v1.b as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const type = LEGACY_TYPE_ORDER[int(o.t, -1)];
    if (!type) continue;
    const def = BUILDINGS[type];
    buildings.push({
      id: makeId(),
      type,
      x: clampCoord(int(o.x, 0) + MAP_GROW, def.size),
      y: clampCoord(int(o.y, 0) + MAP_GROW, def.size),
      level: Math.min(def.maxLevel, Math.max(1, int(o.l, 1))),
      lastCollect: now,
    });
  }
  if (!buildings.some((b) => b.type === 'townhall')) {
    buildings.unshift({ id: makeId(), type: 'townhall', x: 19 + MAP_GROW, y: 19 + MAP_GROW, level: 1, lastCollect: now });
  }
  save.buildings = buildings;
  save.origin = 'migrated-v1';
  return save;
}

function clampCoord(v: number, size: number) {
  return Math.min(MAP_TILES - size, Math.max(0, v));
}

/** Kiểm tra và sửa dữ liệu v2. Trường hỏng được thay bằng giá trị mặc định thay vì bỏ cả bản lưu. */
export function sanitizeV2(raw: unknown, now = Date.now()): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = widenSave(raw) as Partial<SaveData> & Record<string, unknown>;
  if (o.version !== 2 || !Array.isArray(o.buildings)) return null;
  const base = createDefaultSave(now);
  const resources = {} as Resources;
  for (const t of RESOURCE_TYPES) resources[t] = Math.max(0, int(o.resources?.[t], base.resources[t]));
  const buildings: BuildingInstance[] = [];
  for (const b of o.buildings as unknown[]) {
    if (!b || typeof b !== 'object') continue;
    const r = b as Partial<BuildingInstance>;
    const type = r.type as BuildingTypeId;
    const def = BUILDINGS[type];
    if (!def) continue;
    const task =
      r.task && (r.task.kind === 'build' || r.task.kind === 'upgrade')
        ? { kind: r.task.kind, start: num(r.task.start, now), end: num(r.task.end, now) }
        : undefined;
    buildings.push({
      id: typeof r.id === 'string' && r.id ? r.id : makeId(),
      type,
      x: clampCoord(int(r.x, 0), def.size),
      y: clampCoord(int(r.y, 0), def.size),
      level: Math.min(def.maxLevel, Math.max(task?.kind === 'build' ? 0 : 1, int(r.level, 1))),
      task,
      lastCollect: Math.min(now, num(r.lastCollect, now)),
    });
  }
  const learning = o.learning ?? base.learning;
  const civ = sanitizeCiv(o.civ);
  const gacha = sanitizeGacha(o.gacha);
  keepRaisedHeroes(o.heroes, civ, gacha);
  const layouts = sanitizeLayouts(o.layouts);
  const learned = sanitizeLearning(learning);
  return {
    version: 2,
    grid: MAP_TILES,
    createdAt: num(o.createdAt, now),
    updatedAt: num(o.updatedAt, now),
    resources,
    buildings,
    player: {
      name: typeof o.player?.name === 'string' && o.player.name.trim() ? o.player.name.slice(0, 24) : base.player.name,
      xp: Math.max(0, int(o.player?.xp, 0)),
    },
    learning: learned,
    huntPass: sanitizeHuntPass(o.huntPass, learned.correct),
    rewardLog: Array.isArray(o.rewardLog) ? trimRewardLog(o.rewardLog) : [],
    heroes: sanitizeHeroes(o.heroes, civ, gacha.unlocked),
    army: sanitizeArmy(o.army),
    territory: sanitizeTerritory(o.territory, civ, now),
    dailyQuests: sanitizeDailyQuests(o.dailyQuests),
    gacha,
    equipment: sanitizeEquipment(o.equipment),
    ...(o.prologueSeen === true ? { prologueSeen: true } : {}),
    campaignStars: sanitizeStars(o.campaignStars),
    ...(layouts ? { layouts } : {}),
    civ,
    origin: typeof o.origin === 'string' ? o.origin : 'v2',
  };
}

/** Bộ nhớ dự phòng khi localStorage bị chặn (chế độ ẩn danh của một số trình duyệt). */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface SaveOptions {
  /** Khoá lưu. Mặc định là khoá chơi thật. */
  key?: string;
  /** Khi khoá chưa có dữ liệu: chép (chỉ đọc) từ khoá này làm điểm bắt đầu. */
  seedFrom?: string;
  /** Có đọc dữ liệu bản v1 không. Tắt cho chế độ nhà phát triển. */
  migrateLegacy?: boolean;
}

function detectStorage(): { storage: StorageLike; persistent: boolean } {
  try {
    const s = window.localStorage;
    const k = '__me_probe__';
    s.setItem(k, '1');
    s.removeItem(k);
    return { storage: s, persistent: true };
  } catch {
    return { storage: new MemoryStorage(), persistent: false };
  }
}

/* ---------- Tài khoản ----------
 * Chỉ SaveManager chạm vào localStorage, nên phiên đăng nhập và bản lưu riêng của từng tài khoản cũng đọc ghi ở đây. */

const SESSION_KEY = 'mythicEmpires.session';
/** Tài khoản đã nhận tiến trình chơi trên máy này từ trước khi có tài khoản. Chỉ một tài khoản được nhận. */
const DEVICE_CLAIM_KEY = 'mythicEmpires.deviceSaveClaimedBy';

/** Khoá lưu trên máy của một tài khoản: bản sao để vào game nhanh và chơi tiếp khi mạng chập chờn. */
export function accountSaveKey(username: string): string {
  return `mythicEmpires.save.v2.u.${username.toLowerCase()}`;
}

export interface StoredSession {
  token: string;
  username: string;
}

/** Nội dung bản lưu không kể mốc giờ ghi. */
function bodyOf(data: SaveData): string {
  return JSON.stringify({ ...data, updatedAt: 0 });
}

export const sessionStore = {
  read(): StoredSession | null {
    try {
      const o = JSON.parse(detectStorage().storage.getItem(SESSION_KEY) ?? 'null');
      return o && typeof o.token === 'string' && typeof o.username === 'string' ? { token: o.token, username: o.username } : null;
    } catch {
      return null;
    }
  },
  write(s: StoredSession): void {
    detectStorage().storage.setItem(SESSION_KEY, JSON.stringify(s));
  },
  clear(): void {
    detectStorage().storage.removeItem(SESSION_KEY);
  },
};

/**
 * Tiến trình chơi trên máy này từ trước khi có tài khoản (khoá chơi thật, nếu không có thì bản v1).
 * Chỉ đọc, không sửa khoá cũ. Trả null nếu không có hoặc đã có tài khoản khác nhận.
 */
export function readDeviceSave(now = Date.now()): SaveData | null {
  const { storage } = detectStorage();
  if (storage.getItem(DEVICE_CLAIM_KEY)) return null;
  const parse = (k: string) => {
    try {
      return JSON.parse(storage.getItem(k) ?? 'null') as unknown;
    } catch {
      return null;
    }
  };
  const v2 = sanitizeV2(parse(SAVE_KEY), now);
  if (v2) return v2;
  return migrateV1(parse(LEGACY_SAVE_KEY), now);
}

export function claimDeviceSave(username: string): void {
  detectStorage().storage.setItem(DEVICE_CLAIM_KEY, username.toLowerCase());
}

/** Số mốc đã gửi được nhớ lại. */
const SENT_LIMIT = 10;

export class SaveManager {
  readonly persistent: boolean;
  private storage: StorageLike;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private data: SaveData | null = null;
  /** Nội dung lần ghi gần nhất (không tính mốc `updatedAt`), để không đóng dấu giờ mới khi chẳng có gì thay đổi. */
  private lastBody: string | null = null;
  /** Mốc của bản mà thẻ này nạp hoặc ghi lần cuối. Khoá lưu có mốc khác nghĩa là thẻ khác vừa ghi. */
  private lastAt = 0;
  /** Thẻ khác đã ghi khoá lưu: thẻ này không ghi nữa để khỏi đè bản của thẻ kia. */
  private blocked = false;
  readonly key: string;
  private seedFrom?: string;
  private migrateLegacy: boolean;

  constructor(storage?: StorageLike, opts: SaveOptions = {}) {
    this.key = opts.key ?? SAVE_KEY;
    this.seedFrom = opts.seedFrom;
    this.migrateLegacy = opts.migrateLegacy ?? true;
    if (storage) {
      this.storage = storage;
      this.persistent = true;
    } else {
      const d = detectStorage();
      this.storage = d.storage;
      this.persistent = d.persistent;
    }
  }

  load(now = Date.now()): LoadResult {
    const warning = this.persistent ? undefined : 'Trình duyệt chặn lưu trữ. Tiến trình sẽ mất khi đóng trang.';
    const rawV2 = this.read(this.key);
    if (rawV2 !== undefined) {
      const data = sanitizeV2(rawV2, now);
      if (data) return this.bind({ data, source: 'v2', warning });
      // Bản lưu hỏng: giữ lại để có thể khôi phục thủ công.
      this.storage.setItem(`${this.key}.corrupt.${now}`, JSON.stringify(rawV2));
    }
    if (this.seedFrom) {
      const seed = sanitizeV2(this.read(this.seedFrom), now);
      if (seed) {
        seed.origin = 'dev-seed';
        this.bind({ data: seed, source: 'new' });
        this.saveNow();
        return { data: seed, source: 'new', warning };
      }
    }
    const rawV1 = this.migrateLegacy ? this.read(LEGACY_SAVE_KEY) : undefined;
    if (rawV1 !== undefined) {
      const data = migrateV1(rawV1, now);
      if (data) {
        // Khoá cũ được giữ nguyên làm bản sao lưu.
        this.bind({ data, source: 'migrated-v1' });
        this.saveNow();
        return { data, source: 'migrated-v1', warning };
      }
    }
    const fresh = createDefaultSave(now);
    return this.bind({ data: fresh, source: rawV2 !== undefined ? 'recovered' : 'new', warning });
  }

  /** Mốc `updatedAt` của bản đang nằm ở khoá lưu (0 nếu chưa có hoặc hỏng). */
  storedUpdatedAt(): number {
    const raw = this.read(this.key) as { updatedAt?: unknown } | null | undefined;
    return raw && typeof raw.updatedAt === 'number' ? raw.updatedAt : 0;
  }

  /** Đặt dữ liệu vào khoá lưu trước khi load() (bản tải về từ tài khoản, hoặc tiến trình cũ được nhận). */
  seed(data: unknown): void {
    this.storage.setItem(this.key, JSON.stringify(data));
  }

  /** Bản đang chơi, để gửi lên tài khoản. */
  current(): SaveData | null {
    return this.data;
  }

  /** Lưu sau một khoảng ngắn, gộp nhiều thay đổi liên tiếp thành một lần ghi. */
  schedule(delayMs = 400): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.saveIfChanged(), delayMs);
  }

  /**
   * Ghi khi nội dung khác lần ghi trước. Dùng cho tự lưu và lúc rời trang: một thẻ để mở mà không chơi
   * thì không đóng dấu giờ mới, nên không trông như "mới hơn" bản ở thiết bị khác.
   */
  saveIfChanged(): void {
    this.saveNow(false);
  }

  /** Ghi ngay. Mặc định ghi cả khi nội dung không đổi (lưu chủ động, trước khi đăng xuất). */
  saveNow(force = true): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.data) return;
    const body = bodyOf(this.data);
    if (!force && body === this.lastBody) return;
    if (this.blocked) return;
    const stored = this.storedUpdatedAt();
    if (stored && this.lastAt && stored !== this.lastAt) {
      this.blocked = true;
      bus.emit('save:otherTab');
      return;
    }
    this.data.updatedAt = Date.now();
    try {
      this.storage.setItem(this.key, JSON.stringify(this.data));
      this.lastBody = body;
      this.lastAt = this.data.updatedAt;
      bus.emit('save:written', { at: this.data.updatedAt });
    } catch (err) {
      console.error('[SaveManager] không ghi được dữ liệu', err);
    }
  }

  /**
   * Mốc `updatedAt` của bản trên máy chủ mà bản trên máy này dựa vào (lần tải về hoặc gửi lên thành công gần nhất).
   * null khi chưa từng ghi (bản game cũ hơn).
   */
  syncedBase(): number | null {
    const v = Number(this.storage.getItem(`${this.key}.synced`));
    return this.storage.getItem(`${this.key}.synced`) !== null && Number.isFinite(v) ? v : null;
  }

  setSyncedBase(updatedAt: number): void {
    try {
      this.storage.setItem(`${this.key}.synced`, String(updatedAt));
    } catch {
      // Không ghi được thì lần sau so theo giờ như cũ.
    }
  }

  /** Mốc của những bản máy này đã gửi đi gần đây, kể cả bản chưa nhận được phản hồi. */
  sentMarks(): number[] {
    const raw = this.read(`${this.key}.sent`);
    return Array.isArray(raw) ? raw.filter((v): v is number => typeof v === 'number') : [];
  }

  /** Ghi trước khi gửi: phản hồi bị rớt thì lần sau vẫn biết bản trên máy chủ là của máy này. */
  noteSent(updatedAt: number): void {
    const marks = this.sentMarks().filter((v) => v !== updatedAt);
    try {
      this.storage.setItem(`${this.key}.sent`, JSON.stringify([...marks, updatedAt].slice(-SENT_LIMIT)));
    } catch {
      // Không ghi được thì chỉ mất khả năng nhận ra bản của mình sau khi tải lại trang.
    }
  }

  /** Bản đang nằm ở khoá lưu, để cho người chơi so với bản trên máy chủ. */
  stored(): SaveData | null {
    return sanitizeV2(this.read(this.key));
  }

  /** Giữ một bản bất kỳ ở khoá sao lưu (bản trên máy chủ mà người chơi chọn thay). */
  backup(data: unknown): void {
    this.storage.setItem(this.backupKey(), JSON.stringify(data));
  }

  /** Chép bản đang nằm ở khoá lưu sang khoá sao lưu (trước khi thay bằng bản từ thiết bị khác). */
  backupStored(): void {
    const current = this.storage.getItem(this.key);
    if (current) this.storage.setItem(this.backupKey(), current);
  }

  private backupKey(): string {
    return this.key === SAVE_KEY ? SAVE_BACKUP_KEY : `${this.key}.bak`;
  }

  /** Ngừng lưu (trước khi xoá khoá và tải lại trang). */
  discard(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.data = null;
  }

  /** Tạo vương quốc mới. Bản hiện tại được chép sang khoá sao lưu trước khi ghi đè. */
  reset(keepCiv = false): SaveData {
    this.backupStored();
    // Cho phép chọn lại nền văn minh khi người chơi bấm Bắt đầu lại.
    const fresh = createDefaultSave(Date.now(), keepCiv ? (this.data?.civ ?? null) : null);
    this.data = fresh;
    this.saveNow();
    return fresh;
  }

  private bind(result: LoadResult): LoadResult {
    this.data = result.data;
    this.lastBody = bodyOf(result.data);
    this.lastAt = this.storedUpdatedAt();
    return result;
  }

  private read(key: string): unknown | undefined {
    const text = this.storage.getItem(key);
    if (text == null) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
}
