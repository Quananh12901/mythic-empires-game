/** Sân ba ngả có công sự (config/fort.ts): tháp bắn, tường chặn, bẫy, khí tài bên công và thao tác xây, nâng, sửa trong trận. */
import type { DefenseSim } from '../DefenseSim';
import * as combat from './combat';
import * as guards from './guards';
import * as laneMode from './lane';
import * as outpostMode from './outposts';
import { troopDef } from '../../config/army';
import { BLESSING_TUNING } from '../../config/blessings';
import { FIELD, SIEGE_RAM_KIND, WAR_ORDER_TUNING } from '../../config/defense';
import {
  ENGINE_COOLDOWN_MS,
  ENGINE_DEFS,
  ENGINE_KIND,
  ENGINE_MAX,
  FORT,
  FORT_DEFS,
  FORT_FIELD,
  fortPos,
  fortScale,
  MANTLET_COVER,
  MANTLET_KIND,
  routeOf,
  STRUCT_KIND,
  TREBUCHET_KIND,
  type EngineType,
  type FortAim,
  type FortBuild,
  type FortRoute,
  type FortType,
} from '../../config/fort';
import { MINER_KIND } from '../../config/lane';
import type { CounterMarks } from '../../config/counters';
import { BASTION_TARGET, FOE_CASTLE_TARGET, type DefenseSide, type DefenseUnit, type FortSetup, type GuardFoe, LANE_MID } from './types';

/** Nửa bề dày tường: kẻ địch dừng cách tâm tường chừng này. */
const WALL_PAD = 34;
/** Quân đi trong ngả đánh công trình của ngả đó khi lệch dọc không quá chừng này. */
const ROW_REACH = FORT_FIELD.halfRow + 6;
/** Đá của Máy Bắn Đá bay chừng này rồi mới nổ, lan trong bán kính này. */
const TREB = { flightMs: 900, radius: 90 };

export const isEngine = (kind: number): boolean => kind === SIEGE_RAM_KIND || kind === TREBUCHET_KIND || kind === MANTLET_KIND;

export function setupFort(sim: DefenseSim, cfg: FortSetup): void {
  for (const p of cfg.ally ?? []) place(sim, 'ally', p.type, p.cell, p.aim);
  for (const p of cfg.enemy ?? []) place(sim, 'enemy', p.type, p.cell, p.aim);
  sim.route = cfg.route ?? null;
}

/** Cấp Thành chính của một bên, quyết định sức công sự và khí tài. */
function sideScale(sim: DefenseSim, side: DefenseSide): { dmg: number; hp: number } {
  if (side === 'ally') return fortScale(sim.cfg.castleLevel);
  const k = fortScale(sim.cfg.fort?.enemyLevel ?? sim.cfg.castleLevel);
  return { dmg: k.dmg * FORT.siegeFort.dmg, hp: k.hp * FORT.siegeFort.hp };
}

export function fortMaxHp(sim: DefenseSim, side: DefenseSide, type: FortType, level: number): number {
  return Math.round(FORT_DEFS[type].hp * FORT.structHp * sideScale(sim, side).hp * FORT.levelMult[level - 1]);
}

export function fortDamage(sim: DefenseSim, b: Pick<FortBuild, 'side' | 'type' | 'level'>): number {
  const bless = b.side === 'ally' ? 1 + BLESSING_TUNING.arrows * sim.bless('arrows') : 1;
  return FORT_DEFS[b.type].dmg * sideScale(sim, b.side).dmg * FORT.levelMult[b.level - 1] * bless;
}

function place(sim: DefenseSim, side: DefenseSide, type: FortType, cell: number, aim?: FortAim): FortBuild {
  const def = FORT_DEFS[type];
  const { x, y } = fortPos(cell, side === 'enemy' ? sim.fieldWidth : undefined);
  const b: FortBuild = {
    id: ++sim.fortSeq,
    type,
    cell,
    side,
    x,
    y,
    level: 1,
    aim: aim ?? def.aim ?? 'front',
    unitId: 0,
    charges: type === 'trap' ? FORT.trapCharges : 0,
    // Lệch nhịp nhau một chút để các tháp không bắn cùng lúc.
    next: sim.time + 600 + ((cell * 137) % 500),
    lastShot: -1e9,
    aimX: side === 'ally' ? x + 100 : x - 100,
  };
  if (type !== 'trap') {
    const u = sim.add({
      side,
      kind: STRUCT_KIND,
      hero: null,
      enemyType: null,
      look: `fort:${type}`,
      name: def.name,
      x,
      y,
      hp: fortMaxHp(sim, side, type, 1),
      atk: 0,
      def: 20,
      heal: 0,
      level: 1,
      speed: 0,
      range: 0,
      cooldownMs: 1000,
      windupMs: 0,
      actionMs: 0,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    u.struct = b;
    b.unitId = u.id;
  }
  sim.forts.push(b);
  return b;
}

const emit = (sim: DefenseSim, b: FortBuild, act: 'build' | 'upgrade' | 'repair' | 'remove' | 'fall' | 'bolt' | 'frost' | 'trap', more: { toX?: number; toY?: number; radius?: number } = {}): void => {
  sim.events.push({ type: 'fort', t: sim.time, act, site: b.id, fort: b.type, side: b.side, x: b.x, y: b.y, ...more });
};

// ---------------------------------------------------------------- sát thương lên công trình, làm chậm, chắn tường

/** Hệ số sát thương lên công trình theo kẻ đánh. Công trình nhiều máu nên lính, quái và khí tài được nhân thêm; tướng đánh đúng sức thật. */
export function structMult(attacker: DefenseUnit | null | undefined): number {
  if (!attacker || attacker.hero || attacker.shiki || attacker.guard) return 1;
  if (attacker.kind === SIEGE_RAM_KIND) return WAR_ORDER_TUNING.ram.buildingMult * FORT.troopVsStruct;
  if (attacker.enemyType) return FORT.foeVsStruct[attacker.enemyType] * FORT.troopVsStruct;
  return FORT.troopVsStruct;
}

export function chillMult(sim: DefenseSim, u: CounterMarks): number {
  return u.chillUntil !== undefined && sim.time < u.chillUntil ? FORT.chillMult : 1;
}

/** Quân bay qua tường được. */
function flies(u: DefenseUnit): boolean {
  return u.kind >= 0 && !!troopDef(u.kind).flying;
}

/** Tường còn đứng chặn đường của phe đối diện. */
function wallsAgainst(sim: DefenseSim, side: DefenseSide): FortBuild[] {
  return sim.forts.filter((b) => b.type === 'wall' && b.side !== side);
}

/** Sau mỗi nhịp: công sự bị đẩy thì về chỗ cũ, ai vượt tường thì bị giữ lại trước tường (kể cả khi lướt bằng chiêu). */
export function settleFort(sim: DefenseSim): void {
  for (const b of sim.forts) {
    if (!b.unitId) continue;
    const u = sim.unit(b.unitId);
    if (u) {
      u.x = b.x;
      u.y = b.y;
    }
  }
  const hold = (u: { id: number; x: number; y: number }, side: DefenseSide, walls: FortBuild[]) => {
    const prev = sim.fortPrevX.get(u.id);
    if (prev !== undefined) {
      for (const w of walls) {
        if (Math.abs(u.y - w.y) >= FORT_FIELD.halfRow) continue;
        const stop = side === 'enemy' ? w.x + WALL_PAD : w.x - WALL_PAD;
        if (side === 'enemy' ? prev >= stop && u.x < stop : prev <= stop && u.x > stop) u.x = stop;
      }
    }
    sim.fortPrevX.set(u.id, u.x);
  };
  const vsAlly = wallsAgainst(sim, 'ally');
  const vsEnemy = wallsAgainst(sim, 'enemy');
  for (const u of sim.units) if (u.alive && !u.struct && !flies(u)) hold(u, u.side, u.side === 'ally' ? vsAlly : vsEnemy);
  for (const a of sim.allyHeroes) if (a.alive) hold(a, 'ally', vsAlly);
}

/** Đơn vị `u` có để ý tới công sự `s` không: công sự trong ngả đang đi, hoặc đã nằm trong tầm đánh. */
export function engagesStruct(u: DefenseUnit, s: DefenseUnit, aggro: number): boolean {
  const dist = Math.hypot(s.x - u.x, (s.y - u.y) * 1.4);
  const wall = s.struct!.type === 'wall';
  // Bóng tốc bỏ qua tháp, chỉ dừng lại khi bị tường chặn.
  if (u.enemyType === 'runner' && !wall) return false;
  if (wall && flies(u)) return false;
  const sameRow = Math.abs(s.y - u.y) < ROW_REACH;
  // Tường ở ngả khác không cản đường nên không cần phá.
  if (wall && !sameRow) return false;
  return dist <= u.range || (sameRow && dist <= u.range + aggro);
}

/** Công sự gục: xoá khỏi sân. */
export function onStructDown(sim: DefenseSim, u: DefenseUnit): void {
  const i = sim.forts.indexOf(u.struct!);
  if (i < 0) return;
  emit(sim, sim.forts[i], 'fall');
  sim.forts.splice(i, 1);
}

// ---------------------------------------------------------------- tháp và bẫy

function hurt(sim: DefenseSim, b: FortBuild, f: GuardFoe, raw: number, defTake = 1): number {
  const isUnit = 'kind' in f;
  if (!isUnit || f.kind !== MANTLET_KIND) {
    const covered = sim.units.some((m) => m.kind === MANTLET_KIND && m.alive && m.side !== b.side && Math.hypot(m.x - f.x, m.y - f.y) <= MANTLET_COVER.radius);
    if (covered) raw *= MANTLET_COVER.take;
  }
  if (isUnit) return combat.damageUnit(sim, f, raw, defTake < 1 ? f.def * defTake : undefined);
  const by = sim.unit(b.unitId);
  return by ? guards.hurtGuardFoe(sim, f, raw, by) : 0;
}

/** Kẻ địch mà công sự của một bên bắn được (không bắn thợ mỏ và công trình). */
function foesOf(sim: DefenseSim, side: DefenseSide): GuardFoe[] {
  if (side === 'ally') return sim.enemies().filter((u) => !u.struct && u.kind !== MINER_KIND);
  return guards.guardFoes(sim).filter((f) => !('kind' in f) || (!f.struct && !f.immune && f.kind !== MINER_KIND));
}

function pickByAim(b: FortBuild, list: GuardFoe[]): GuardFoe {
  const crowd = (f: GuardFoe) => list.filter((o) => Math.hypot(o.x - f.x, o.y - f.y) <= (FORT_DEFS.catapult.radius ?? 100)).length;
  // Phe ta giữ mép trái, phe địch giữ mép phải.
  const depth = (f: GuardFoe) => (b.side === 'ally' ? -f.x : f.x);
  const score = (f: GuardFoe): number => (b.aim === 'strong' ? f.hp : b.aim === 'weak' ? -f.hp : b.aim === 'crowd' ? crowd(f) * 1e5 + depth(f) : depth(f));
  let best = list[0];
  let bs = -Infinity;
  for (const f of list) {
    const s = score(f);
    if (s > bs) {
      bs = s;
      best = f;
    }
  }
  return best;
}

export function tickFort(sim: DefenseSim): void {
  const foes: Record<DefenseSide, GuardFoe[] | null> = { ally: null, enemy: null };
  for (const b of [...sim.forts]) {
    const def = FORT_DEFS[b.type];
    if (!def.everyMs || sim.time < b.next) continue;
    const all = (foes[b.side] ??= foesOf(sim, b.side));
    if (b.type === 'trap') {
      springTrap(sim, b, all);
      continue;
    }
    const inRange = all.filter((f) => {
      if (!f.alive) return false;
      if (b.type === 'ballista' && Math.abs(f.y - b.y) > def.radius!) return false;
      const d = Math.hypot(f.x - b.x, f.y - b.y);
      return d <= def.range && d >= (def.minRange ?? 0);
    });
    if (!inRange.length) continue;
    // Bên thủ được Gia Cố Thành thì công sự cũng bắn nhanh hơn.
    const every = b.side === 'ally' && sim.isFortified() ? def.everyMs / WAR_ORDER_TUNING.fortify.arrowSpeedMult : def.everyMs;
    b.next = sim.time + Math.round(every);
    b.lastShot = sim.time;
    if (b.type === 'frost') {
      for (const f of inRange) {
        f.chillUntil = sim.time + FORT.chillMs;
        hurt(sim, b, f, fortDamage(sim, b));
      }
      emit(sim, b, 'frost', { radius: def.range });
      continue;
    }
    // Xe Khiên hút tên của tháp bắn thẳng.
    const decoy = b.type === 'catapult' ? undefined : inRange.find((f) => 'kind' in f && f.kind === MANTLET_KIND);
    const tgt = decoy ?? pickByAim(b, inRange);
    b.aimX = tgt.x;
    if (b.type === 'arrow') {
      const { x, y } = tgt;
      const damage = hurt(sim, b, tgt, fortDamage(sim, b));
      sim.events.push({ type: b.side === 'ally' ? 'arrow' : 'enemyArrow', t: sim.time, target: tgt.id, damage, fromX: b.x, fromY: b.y - 96, x, y });
    } else if (b.type === 'ballista') {
      const dir = tgt.x >= b.x ? 1 : -1;
      for (const f of inRange) if ((f.x - b.x) * dir >= 0) hurt(sim, b, f, fortDamage(sim, b), FORT.ballistaDefTake);
      emit(sim, b, 'bolt', { toX: b.x + dir * def.range, toY: b.y });
    } else lob(sim, b, tgt.x, tgt.y);
  }
}

/** Máy Ném Đá: đá rơi xuống chỗ đã nhắm sau một nhịp bay, kẻ chạy nhanh né được. */
function lob(sim: DefenseSim, b: FortBuild, x: number, y: number): void {
  const radius = FORT_DEFS.catapult.radius!;
  const raw = fortDamage(sim, b);
  const shot = { fromX: b.x, fromY: b.y - 80, x, y, radius, flightMs: FORT.stoneFlightMs };
  sim.events.push({ type: 'cannon', t: sim.time, phase: 'fire', ...shot });
  sim.schedule(FORT.stoneFlightMs, ++sim.tokenSeq, () => {
    sim.events.push({ type: 'cannon', t: sim.time, phase: 'boom', ...shot, damage: Math.round(raw) });
    for (const f of foesOf(sim, b.side)) if (Math.hypot(f.x - x, (f.y - y) * 1.25) <= radius) hurt(sim, b, f, raw);
  });
}

function springTrap(sim: DefenseSim, b: FortBuild, all: GuardFoe[]): void {
  const def = FORT_DEFS.trap;
  const on = (f: GuardFoe, r: number) => f.alive && Math.abs(f.y - b.y) < FORT_FIELD.halfRow && Math.abs(f.x - b.x) <= r && !('kind' in f && flies(f));
  const first = all.find((f) => on(f, 26));
  if (!first) return;
  const crushed = all.some((f) => 'kind' in f && f.kind === MANTLET_KIND && on(f, def.range));
  b.charges = crushed ? 0 : b.charges - 1;
  b.next = sim.time + def.everyMs;
  b.lastShot = sim.time;
  if (!crushed) {
    for (const f of all) {
      if (!on(f, def.range)) continue;
      if ('kind' in f && !f.hero) f.rootedUntil = sim.time + FORT.trapRootMs;
      combatHurtTrap(sim, b, f);
    }
  }
  emit(sim, b, 'trap', { radius: def.range });
  if (b.charges <= 0) {
    emit(sim, b, 'fall');
    sim.forts.splice(sim.forts.indexOf(b), 1);
  }
}

/** Bẫy không có đơn vị trên sân nên Phó tướng trúng bẫy trừ máu thẳng. */
function combatHurtTrap(sim: DefenseSim, b: FortBuild, f: GuardFoe): void {
  const raw = fortDamage(sim, b);
  if ('kind' in f) {
    combat.damageUnit(sim, f, raw);
    return;
  }
  f.hp = Math.max(0, f.hp - Math.max(1, Math.round((raw * 100) / (100 + f.def))));
  f.hurtAt = sim.time;
  if (f.hp <= 0) guards.subDown(sim, f);
}

// ---------------------------------------------------------------- đường đi ba ngả

/** Toạ độ y của ngả mà quân mới ra sẽ đi. Bên ta theo ngả đang chọn, bên địch và "cả ba ngả" thì chia đều. */
export function pickRouteY(sim: DefenseSim, side: DefenseSide, index = sim.routeSeq++): number {
  const r = side === 'ally' ? sim.route : null;
  return FORT_FIELD.rowY[r ?? ((index % 3) as FortRoute)];
}

export function setRoute(sim: DefenseSim, route: FortRoute | null): void {
  sim.route = route;
  let i = 0;
  for (const u of sim.units) if (u.side === 'ally' && u.alive && u.routeY !== undefined) u.routeY = pickRouteY(sim, 'ally', i++);
}

/** Điểm đi tới khi tiến theo ngả: về đúng ngả trước rồi mới đi thẳng. */
export function routeGoal(u: DefenseUnit, goalX: number, dir: 1 | -1): { x: number; y: number } {
  const y = u.routeY ?? routeRowY(u.y);
  const off = Math.abs(y - u.y);
  return { x: off > 10 ? (dir === 1 ? Math.min(goalX, u.x + off + 20) : Math.max(goalX, u.x - off - 20)) : goalX, y };
}

const routeRowY = (y: number): number => FORT_FIELD.rowY[routeOf(y)];

// ---------------------------------------------------------------- khí tài bên công

export function engines(sim: DefenseSim): DefenseUnit[] {
  return sim.units.filter((u) => u.side === 'ally' && u.alive && isEngine(u.kind));
}

export function engineBlock(sim: DefenseSim, type: EngineType): string | null {
  if (!sim.fort || !sim.lane || sim.ended) return 'Trận này không dùng khí tài';
  if (engines(sim).length >= ENGINE_MAX) return `Tối đa ${ENGINE_MAX} khí tài cùng lúc`;
  if (sim.time < sim.engineAt) return 'Xưởng đang lắp khí tài';
  if (sim.gold < ENGINE_DEFS[type].gold) return 'Chưa đủ vàng trong trận';
  return null;
}

export function callEngine(sim: DefenseSim, type: EngineType): boolean {
  if (engineBlock(sim, type)) return false;
  const d = ENGINE_DEFS[type];
  const k = sideScale(sim, 'ally');
  const y = pickRouteY(sim, 'ally', engines(sim).length + 1);
  sim.gold -= d.gold;
  sim.engineAt = sim.time + ENGINE_COOLDOWN_MS;
  const u = sim.add({
    side: 'ally',
    kind: ENGINE_KIND[type],
    hero: null,
    enemyType: null,
    look: `engine:${type}`,
    name: d.name,
    x: FIELD.gateX + 20,
    y,
    hp: Math.round(d.hp * k.hp),
    atk: Math.round(d.atk * k.dmg),
    def: d.def,
    heal: 0,
    level: 1,
    speed: d.speed,
    range: d.range,
    cooldownMs: d.cooldownMs,
    windupMs: d.windupMs,
    actionMs: d.windupMs + 340,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: type === 'mantlet',
  });
  u.routeY = y;
  u.next = sim.time + 300;
  sim.events.push({ type: 'engine', t: sim.time, unit: u.id, x: u.x, y: u.y });
  return true;
}

/** Khí tài không đánh quân: đi theo ngả, gặp công trình trong tầm thì dừng lại phá. */
export function engineAct(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  const structs = sim.enemies().filter((o) => o.struct);
  const treb = u.kind === TREBUCHET_KIND;
  const ahead = structs.filter((s) => {
    const same = Math.abs(s.y - u.y) < ROW_REACH;
    return (same || treb) && s.x >= u.x - 20 && s.x - u.x <= u.range;
  });
  // Cùng ngả trước, gần trước.
  ahead.sort((a, b) => Number(Math.abs(a.y - u.y) >= ROW_REACH) - Number(Math.abs(b.y - u.y) >= ROW_REACH) || a.x - b.x);
  const target = ahead[0] ?? null;
  const bastion = !target && laneMode.towerInReach(sim, u, u.range);
  const gate = sim.fieldWidth - FIELD.gateX;
  const castle = !target && !sim.bastion?.alive && gate - u.x <= u.range;
  u.facing = 1;
  if (target || bastion || castle) {
    if (u.atk > 0 && sim.time >= u.next) {
      u.target = target ? target.id : bastion ? BASTION_TARGET : FOE_CASTLE_TARGET;
      u.actionStart = sim.time;
      u.impact = sim.time + u.windupMs;
      u.actionEnd = sim.time + u.actionMs;
      u.next = sim.time + u.cooldownMs;
    }
    return;
  }
  // Chờ quân đi cùng chiếm xong điểm tranh chấp trong ngả rồi mới tiến tiếp.
  const o = outpostMode.goalOf(sim, 'ally', u.x, u.routeY ?? u.y);
  if (o && u.x >= o.x - 110 && sim.army('ally').some((a) => !isEngine(a.kind) && Math.abs(a.x - o.x) < 260 && routeOf(a.y) === routeOf(o.y))) return;
  const g = routeGoal(u, gate, 1);
  laneMode.stepToward(sim, u, g.x, g.y, u.speed, dt);
}

/** Máy Bắn Đá thả đá: đá bay rồi nổ lan lên các công trình đứng gần. Trả về true nếu đã xử lý đòn. */
export function trebuchetFire(sim: DefenseSim, u: DefenseUnit): boolean {
  if (u.kind !== TREBUCHET_KIND) return false;
  const targetId = u.target;
  const s = targetId > 0 ? sim.unit(targetId) : undefined;
  if (targetId > 0 && !s?.alive) return true;
  const x = s ? s.x : targetId === BASTION_TARGET ? sim.bastion!.x : sim.fieldWidth - FIELD.gateX;
  const y = s ? s.y : LANE_MID;
  const shot = { fromX: u.x, fromY: u.y - 90, x, y, radius: TREB.radius, flightMs: TREB.flightMs };
  sim.events.push({ type: 'cannon', t: sim.time, phase: 'fire', ...shot });
  sim.schedule(TREB.flightMs, ++sim.tokenSeq, () => {
    sim.events.push({ type: 'cannon', t: sim.time, phase: 'boom', ...shot, damage: u.atk });
    if (s) {
      for (const o of sim.enemies()) if (o.struct && Math.hypot(o.x - x, o.y - y) <= TREB.radius) combat.damageUnit(sim, o, u.atk * (o === s ? 1 : 0.5), undefined, u);
    } else if (targetId === BASTION_TARGET) sim.hitStructure(BASTION_TARGET, u.atk, u);
    else combat.hitFoeCastle(sim, u, u.atk);
  });
  return true;
}

// ---------------------------------------------------------------- người chơi xây, nâng, sửa trong trận (Thủ thành)

export const buildCost = (type: FortType): number => FORT_DEFS[type].gold;
export const upgradeCost = (b: FortBuild): number => (b.level >= FORT.maxLevel || b.type === 'trap' ? 0 : Math.round(FORT_DEFS[b.type].gold * FORT.upgradeCost[b.level - 1]));

export function repairCost(sim: DefenseSim, b: FortBuild): number {
  const u = sim.unit(b.unitId);
  if (!u) return 0;
  const lost = 1 - u.hp / u.maxHp;
  return lost <= 0 ? 0 : Math.max(5, Math.ceil(FORT_DEFS[b.type].gold * FORT.repairCost * lost * FORT.levelMult[b.level - 1]));
}

const mine = (sim: DefenseSim, id: number): FortBuild | undefined => sim.forts.find((b) => b.id === id && b.side === 'ally');
/** Bên công ở trận có nhà chính địch không xây công sự, chỉ gọi khí tài. */
const canEdit = (sim: DefenseSim): boolean => sim.fort && !sim.lane && !sim.ended;

/** Lý do chưa dựng được, null nếu dựng được. `cell` bỏ trống thì chỉ xét vàng và số lượng. */
export function buildBlock(sim: DefenseSim, type: FortType, cell?: number): string | null {
  if (!canEdit(sim)) return 'Trận này không xây được công sự';
  const own = sim.forts.filter((b) => b.side === 'ally');
  if (own.filter((b) => b.type === type).length >= FORT_DEFS[type].max) return `Đã đủ ${FORT_DEFS[type].max} ${FORT_DEFS[type].name}`;
  if (sim.gold < buildCost(type)) return 'Chưa đủ vàng trong trận';
  if (sim.time < sim.fortBuildAt) return 'Thợ đang dựng công sự khác';
  if (cell !== undefined) {
    if (own.some((b) => b.cell === cell)) return 'Ô này đã có công sự';
    const p = fortPos(cell);
    if (sim.enemies().some((e) => Math.hypot(e.x - p.x, e.y - p.y) < 90)) return 'Địch đang đứng sát ô này';
  }
  return null;
}

export function buildFort(sim: DefenseSim, type: FortType, cell: number, aim?: FortAim): boolean {
  if (buildBlock(sim, type, cell)) return false;
  sim.gold -= buildCost(type);
  sim.fortBuildAt = sim.time + FORT.buildCooldownMs;
  emit(sim, place(sim, 'ally', type, cell, aim), 'build');
  return true;
}

export function upgradeFort(sim: DefenseSim, id: number): boolean {
  const b = mine(sim, id);
  const cost = b ? upgradeCost(b) : 0;
  if (!b || !cost || !canEdit(sim) || sim.gold < cost) return false;
  sim.gold -= cost;
  b.level++;
  const u = sim.unit(b.unitId);
  if (u) {
    const max = fortMaxHp(sim, 'ally', b.type, b.level);
    u.hp += max - u.maxHp;
    u.maxHp = max;
    u.level = b.level;
  }
  emit(sim, b, 'upgrade');
  return true;
}

export function repairFort(sim: DefenseSim, id: number): boolean {
  const b = mine(sim, id);
  const cost = b ? repairCost(sim, b) : 0;
  if (!b || !cost || !canEdit(sim) || sim.gold < cost) return false;
  sim.gold -= cost;
  const u = sim.unit(b.unitId)!;
  u.hp = u.maxHp;
  emit(sim, b, 'repair');
  return true;
}

export function removeFort(sim: DefenseSim, id: number): boolean {
  const b = mine(sim, id);
  if (!b || !canEdit(sim)) return false;
  const u = sim.unit(b.unitId);
  sim.gold += Math.round(FORT_DEFS[b.type].gold * FORT.refund * (u ? u.hp / u.maxHp : 1));
  if (u) sim.units.splice(sim.units.indexOf(u), 1);
  sim.forts.splice(sim.forts.indexOf(b), 1);
  emit(sim, b, 'remove');
  return true;
}

export function aimFort(sim: DefenseSim, id: number, aim: FortAim): boolean {
  const b = mine(sim, id);
  if (!b || !FORT_DEFS[b.type].aim || !canEdit(sim)) return false;
  b.aim = aim;
  return true;
}
