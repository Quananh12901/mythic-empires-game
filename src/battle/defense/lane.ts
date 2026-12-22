/** Trận đường thẳng (Công Thành Chiến có mỏ vàng): thợ mỏ, kinh tế vàng, phe địch tự mua quân, lệnh quân và đường đi của lính. */
import type { DefenseSim } from '../DefenseSim';
import * as shikiDef from '../heroes/megumi/defenseShiki';
import * as combat from './combat';
import * as fortMode from './fort';
import * as outpostMode from './outposts';
import { OUTPOST } from '../../config/outposts';
import { FORT_FIELD } from '../../config/fort';
import { troopDef, troopStats } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { ENEMY_TYPES, FIELD, stageMult, TROOP_FIELD } from '../../config/defense';
import {
  MINER_KIND,
  LANE,
  laneFoeAi,
  laneFoeTroopLevel,
  laneFoeUnitCost,
  laneSide,
  type LaneFoeUnit,
  type LaneOrder,
} from '../../config/lane';
import { rallyAspd } from '../../config/counters';
import {
  CASTLE_TARGET,
  BASTION_TARGET,
  ENEMY_CASTLE_TARGET,
  FOE_CASTLE_TARGET,
  CAMP_TARGET,
  type DefenseSide,
  type DefenseUnit,
  POST_ZONE,
  LANE_MID,
  TAUNT_PULL,
} from './types';

/** Mốc đứng khi Giữ vị trí: lính đi đầu (theo hướng tiến của phe), chưa có lính thì trước cổng. */
export function holdLine(sim: DefenseSim, side: DefenseSide): number {
  const me = laneSide(side, sim.fieldWidth);
  const fighters = sim.army(side).filter((u) => !(u.heal > 0 && u.atk === 0));
  const front = fighters.length ? (me.dir === 1 ? Math.max(...fighters.map((u) => u.x)) : Math.min(...fighters.map((u) => u.x))) : me.gateX + me.dir * LANE.defendRallyPx;
  return Math.max(FIELD.gateX + 60, Math.min(sim.fieldWidth - FIELD.gateX - 60, front));
}

export function addMiner(sim: DefenseSim, side: DefenseSide): DefenseUnit {
  const me = laneSide(side, sim.fieldWidth);
  const u = sim.add({
    side,
    kind: MINER_KIND,
    hero: null,
    enemyType: null,
    look: 'miner',
    name: 'Thợ mỏ',
    x: me.gateX + me.dir * 10,
    y: sim.laneTop + 8 + (sim.seq % 3) * 10,
    hp: LANE.minerHp,
    atk: 0,
    def: LANE.minerDef,
    heal: 0,
    level: 1,
    speed: LANE.minerSpeed,
    range: 0,
    cooldownMs: 1000,
    windupMs: 0,
    actionMs: 0,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  u.job = { state: 'toMine', until: 0, carry: 0 };
  if (!sim.lane) u.immune = true;
  sim.events.push({ type: 'miner', t: sim.time, unit: u.id, side, x: u.x, y: u.y });
  return u;
}

/** Quân phe địch ra từ cổng nhà chính địch. */
export function foeSummon(sim: DefenseSim, pick: LaneFoeUnit): void {
  const lane = sim.lane!;
  const me = laneSide('enemy', sim.fieldWidth);
  const y = LANE_MID + (sim.rand() - 0.5) * (sim.laneBottom - sim.laneTop) * 0.8;
  if ('shadow' in pick) {
    const d = ENEMY_TYPES[pick.shadow];
    const m = stageMult(1 + Math.floor((lane.level - 1) / 5));
    const u = sim.add({
      side: 'enemy',
      kind: -1,
      hero: null,
      enemyType: pick.shadow,
      look: d.look,
      name: d.name,
      x: me.gateX - 10,
      y,
      hp: Math.round(d.hp * m * sim.enemyBuff.hpMult),
      atk: Math.round(d.atk * m * sim.enemyBuff.atkMult),
      def: d.def,
      heal: 0,
      level: lane.level,
      speed: d.speed,
      range: d.range,
      cooldownMs: d.cooldownMs,
      windupMs: d.windupMs,
      actionMs: d.actionMs,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    if (sim.fort) u.routeY = fortMode.pickRouteY(sim, 'enemy');
    u.next = sim.time + 300;
    sim.events.push({ type: 'spawn', t: sim.time, unit: u.id, enemyType: pick.shadow, x: u.x, y: u.y });
    return;
  }
  const u = foeTroop(sim, pick.troop, me.gateX - 10, y);
  u.next = sim.time + 300;
  sim.events.push({ type: 'foeSummon', t: sim.time, unit: u.id, kind: pick.troop, x: u.x, y: u.y });
}

/** Thêm một lính phe địch tại (x, y). Đấu người chơi dùng cấp lính và Lò rèn của người thủ. */
export function foeTroop(sim: DefenseSim, kind: number, x: number, y: number): DefenseUnit {
  const lane = sim.lane!;
  const def = troopDef(kind);
  const st = lane.pvp ? troopStats(kind, lane.pvp.troopLevels[kind] ?? 1, lane.pvp.troopPower) : troopStats(kind, laneFoeTroopLevel(lane.level));
  const pureHeal = def.base.heal > 0 && def.base.atk === 0;
  const range = pureHeal ? TROOP_FIELD.healRange : def.melee ? TROOP_FIELD.meleeRange : def.flying ? TROOP_FIELD.flyingRange : TROOP_FIELD.rangedRange;
  const u = sim.add({
    side: 'enemy',
    kind,
    hero: null,
    enemyType: null,
    look: `troop:${kind}`,
    name: def.name,
    x,
    y,
    hp: Math.round(st.hp * sim.enemyBuff.hpMult),
    atk: Math.round(st.atk * sim.enemyBuff.atkMult),
    def: st.def,
    heal: st.heal,
    level: st.level,
    speed: TROOP_FIELD.speed,
    range,
    cooldownMs: def.cooldownMs,
    windupMs: def.windupMs,
    actionMs: def.actionMs,
    aoeRadius: def.aoeRadius ?? 0,
    weakenMs: def.weakenMs ?? 0,
    taunt: !!def.taunt,
  });
  if (sim.fort) u.routeY = fortMode.pickRouteY(sim, 'enemy');
  return u;
}

/** Trụ Hộ Thành của phe địch bắn tên vào quân ta gần nhất trong tầm. */
export function laneTower(sim: DefenseSim): void {
  const b = sim.bastion;
  if (!b?.alive || sim.time < b.nextArrow) return;
  const victim = sim.allies()
    .filter((a) => !a.struct && Math.abs(a.x - b.x) <= LANE.towerRange)
    .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
  if (!victim) return;
  b.nextArrow = sim.time + LANE.towerArrowMs;
  const dealt = combat.damageUnit(sim, victim, b.arrowDmg);
  sim.events.push({ type: 'enemyArrow', t: sim.time, target: victim.id, damage: dealt, fromX: b.x, fromY: FIELD.laneTop - 115, x: victim.x, y: victim.y });
}

/** Quân ta (lính hoặc tướng) đứng đủ gần để đánh Trụ Hộ Thành của phe địch (tính từ mép trụ, không phải tâm trụ). */
export function towerInReach(sim: DefenseSim, u: { x: number }, range: number): boolean {
  const b = sim.bastion;
  return !!sim.lane && !!b?.alive && Math.abs(b.x - u.x) <= range + LANE.towerHalfWidth;
}

/** Trận đường thẳng: công trình địch trước mặt quân ta (Trụ Hộ Thành còn đứng thì là trụ, rồi tới nhà chính địch). */
export function laneStructure(sim: DefenseSim): { id: number; x: number } | null {
  if (!sim.lane) return null;
  if (sim.bastion?.alive) return { id: BASTION_TARGET, x: sim.bastion.x };
  if (sim.foeCastle && sim.foeCastle.hp > 0) return { id: ENEMY_CASTLE_TARGET, x: sim.fieldWidth - FIELD.gateX };
  return null;
}

/** Trận đường thẳng: đứng ở `x` với tầm `range` thì với tới công trình địch trước mặt không. */
export function laneStructureInReach(sim: DefenseSim, x: number, range: number): { id: number; x: number } | null {
  const st = laneStructure(sim);
  if (!st) return null;
  if (st.id === BASTION_TARGET) return towerInReach(sim, { x }, range) ? st : null;
  return st.x - x <= range + 10 ? st : null;
}

export function laneEconomy(sim: DefenseSim, dt: number): void {
  const lane = sim.lane!;
  const ai = laneFoeAi(lane.level);
  const passive = sim.outposts.length ? OUTPOST.passiveGoldPerSec : LANE.passiveGoldPerSec;
  sim.gold += (passive * dt) / 1000;
  sim.foeGold += (passive * (sim.outposts.length ? outpostMode.foeShare(sim) : ai.goldMult) * dt) / 1000;
  if (sim.time < sim.foeThinkAt) return;
  sim.foeThinkAt = sim.time + LANE.foeThinkMs;
  const me = laneSide('enemy', sim.fieldWidth);
  const army = sim.army('enemy').filter((u) => !u.post);
  const fighters = army.filter((u) => !(u.heal > 0 && u.atk === 0));
  // Kẻ địch (phe ta) đã vào sát nhà chính: dồn hết về phòng thủ.
  const threat = sim.allies().some((a) => (a.x - me.gateX) * me.dir <= LANE.defendZonePx);
  const miners = sim.miners('enemy').length;
  const roster = lane.roster.length ? lane.roster : [{ shadow: 'grunt' as const }];

  // Mua: thợ mỏ trước khi đủ (trừ lúc bị dồn), rồi quân. Có lúc để dành mua loại đắt.
  sim.foeThreat = threat;
  if (!sim.outposts.length && !threat && miners < ai.maxMiners && army.length >= miners - 1 && sim.foeGold >= LANE.minerCost) {
    sim.foeGold -= LANE.minerCost;
    addMiner(sim, 'enemy');
  } else if (sim.time >= sim.foeSummonAt && army.length < LANE.maxArmy) {
    if (!sim.foeSaveFor) sim.foeSaveFor = roster[Math.floor(sim.rand() * roster.length)];
    const cost = laneFoeUnitCost(sim.foeSaveFor);
    if (sim.foeGold >= cost) {
      sim.foeGold -= cost;
      foeSummon(sim, sim.foeSaveFor);
      sim.foeSaveFor = null;
      sim.foeSummonAt = sim.time + LANE.summonCooldownMs;
    }
  }

  let next: LaneOrder = sim.foeOrder;
  if (threat || fighters.length <= 1) next = 'defend';
  else if (fighters.length >= ai.attackAt) next = 'attack';
  if (next !== sim.foeOrder) {
    sim.foeOrder = next;
    sim.events.push({ type: 'order', t: sim.time, side: 'enemy', order: next });
  }
}

/** Thợ mỏ: đi tới mỏ của phe mình, đào, mang vàng về cổng. Không đánh ai. */
export function minerAct(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  const job = u.job!;
  const me = laneSide(u.side, sim.fieldWidth);
  const lane = sim.laneTop + 8 + (u.id % 3) * 10;
  const mineX = me.mineX + ((u.id % 4) - 1.5) * 22;
  if (job.state === 'mining') {
    if (sim.time >= job.until) {
      job.state = 'toBase';
      job.carry = LANE.minerLoad;
    }
    return;
  }
  const goalX = job.state === 'toMine' ? mineX : me.gateX + me.dir * 6;
  const dx = goalX - u.x;
  const dy = lane - u.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 4) {
    const r = Math.min(1, (u.speed * dt) / dist);
    u.x += dx * r;
    u.y += dy * r;
    u.moving = true;
    if (Math.abs(dx) > 1) u.facing = dx >= 0 ? 1 : -1;
    return;
  }
  if (job.state === 'toMine') {
    job.state = 'mining';
    job.until = sim.time + LANE.mineMs;
    u.actionStart = sim.time;
    u.actionEnd = job.until;
    u.facing = me.dir;
    return;
  }
  // về tới cổng: nộp vàng
  const amount = u.side === 'ally' || !sim.lane ? job.carry : Math.round(job.carry * laneFoeAi(sim.lane.level).goldMult);
  if (u.side === 'ally') {
    sim.gold += amount;
    sim.goldMined += amount;
  } else sim.foeGold += amount;
  sim.events.push({ type: 'gold', t: sim.time, side: u.side, amount, x: u.x, y: u.y });
  job.carry = 0;
  job.state = 'toMine';
}

/** Lính và quái trong trận công thành (cả hai phe), theo lệnh chung của phe mình. */
export function laneAct(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  if (sim.fort && fortMode.isEngine(u.kind)) {
    fortMode.engineAct(sim, u, dt);
    return;
  }
  const foeSide: DefenseSide = u.side === 'ally' ? 'enemy' : 'ally';
  const me = laneSide(u.side, sim.fieldWidth);
  const them = laneSide(foeSide, sim.fieldWidth);
  const post = u.post;
  // Phe địch chưa kéo quân đi đánh thì chia nhau ra giữ điểm tranh chấp trong ngả của mình.
  const station = u.side === 'enemy' && !post && sim.foeOrder === 'defend' && !sim.foeThreat ? outpostMode.postOf(sim, u.routeY ?? u.y) : null;
  const order = u.side === 'ally' ? sim.order : post || station ? 'hold' : sim.foeOrder;
  /** Điểm còn phải chiếm trên đường đi: dừng lại đó cho tới khi chiếm xong. */
  const claim = !post && (order === 'attack' || station) ? outpostMode.goalOf(sim, u.side, u.x, u.routeY ?? u.y) : null;
  const holdX = u.side === 'ally' ? sim.holdX : sim.foeHoldX;
  const opp = sim.units.filter((o) => o.side === foeSide && o.alive && (!o.struct || fortMode.engagesStruct(u, o, order === 'attack' ? LANE.attackAggroPx : 0)));
  const pureHealer = u.heal > 0 && u.atk === 0;
  const near = (o: DefenseUnit) => Math.hypot(o.x - u.x, (o.y - u.y) * 1.4);

  let target: DefenseUnit | null = null;
  let castle = false;
  let tower = false;
  let camp = false;
  if (pureHealer) {
    target =
      sim.units
        .filter((o) => o.side === u.side && o.alive && o !== u && !o.struct && o.hp < o.maxHp && !(o.heal > 0 && o.atk === 0) && near(o) <= u.range * 1.6)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? null;
  } else {
    let pool: DefenseUnit[];
    if (post) pool = opp.filter((o) => Math.hypot(o.x - post.x, (o.y - post.y) * 1.4) <= POST_ZONE || near(o) <= u.range);
    else if (order === 'defend') pool = opp.filter((o) => (o.x - me.gateX) * me.dir <= LANE.defendZonePx);
    else pool = opp.filter((o) => near(o) <= (order === 'hold' ? LANE.holdAggroPx : LANE.attackAggroPx) + u.range);
    const taunts = pool.filter((o) => o.taunt && near(o) <= TAUNT_PULL);
    target = combat.nearest(u, taunts.length ? taunts : pool) ?? null;
    if (!target && u.side === 'ally' && order === 'attack' && towerInReach(sim, u, u.range)) tower = true;
    else if (!target && order === 'attack') castle = (them.gateX - u.x) * me.dir <= u.range;
    if (!target && !tower && !castle && claim?.kind === 'camp') camp = near({ x: claim.x, y: claim.y } as DefenseUnit) <= u.range + 50;
  }

  const subT = combat.nearerSub(sim, u, target, order === 'defend' ? LANE.defendZonePx : (order === 'hold' ? LANE.holdAggroPx : LANE.attackAggroPx) + u.range);
  if (subT) castle = camp = false;

  let goalX: number;
  let goalY: number;
  let inRange = false;
  if (subT) {
    inRange = sim.sdist(u, subT) <= u.range;
    goalX = subT.x + (Math.sign(u.x - subT.x) || -me.dir) * Math.min(u.range * 0.8, u.range - 8);
    goalY = subT.y;
    if (Math.abs(subT.x - u.x) > 2) u.facing = subT.x >= u.x ? 1 : -1;
  } else if (target) {
    const d = near(target);
    const pad = shikiDef.shikiPad(target);
    inRange = d <= u.range + pad;
    const s = Math.sign(u.x - target.x) || -me.dir;
    goalX = target.x + s * (Math.min(u.range * 0.8, u.range - 8) + pad);
    goalY = target.y;
    if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
  } else if (castle || tower || camp) {
    inRange = true;
    goalX = u.x;
    goalY = u.y;
    u.facing = camp ? (claim!.x >= u.x ? 1 : -1) : tower ? (sim.bastion!.x >= u.x ? 1 : -1) : me.dir;
  } else {
    const slot = (u.id % 4) * 34;
    const fighters = sim.army(u.side).filter((o) => !(o.heal > 0 && o.atk === 0));
    const front = fighters.sort((a, b) => (b.x - a.x) * me.dir)[0];
    if (post) {
      goalX = post.x;
      goalY = post.y;
    } else if (pureHealer && front) {
      goalX = front.x - me.dir * 140;
      goalY = front.y;
    } else if (claim) {
      const g = fortMode.routeGoal(u, claim.x - me.dir * (claim.kind === 'camp' ? Math.max(30, u.range * 0.7) : slot * 0.8), me.dir);
      goalX = g.x;
      goalY = g.y + ((u.id % 3) - 1) * 14;
    } else if (station) {
      goalX = station.x - me.dir * (30 + slot);
      goalY = station.y + ((u.id % 3) - 1) * 14;
    } else if (order === 'attack') {
      const b = sim.bastion;
      goalX = u.side === 'ally' && sim.lane && b?.alive ? b.x - u.range * 0.6 : them.gateX - me.dir * u.range * 0.5;
      goalY = u.y;
      if (sim.fort) ({ x: goalX, y: goalY } = fortMode.routeGoal(u, goalX, me.dir));
    } else {
      const base = order === 'hold' ? holdX : me.gateX + me.dir * LANE.defendRallyPx;
      goalX = base - me.dir * slot;
      goalY = LANE_MID + ((u.id % 5) - 2) * 30;
      if (sim.fort) goalY = (u.routeY ?? LANE_MID) + ((u.id % 3) - 1) * 12;
    }
  }

  if (inRange) {
    if (sim.time >= u.next) {
      u.target = subT ? -subT.id : target ? target.id : camp ? CAMP_TARGET : tower ? BASTION_TARGET : u.side === 'ally' ? FOE_CASTLE_TARGET : CASTLE_TARGET;
      u.actionStart = sim.time;
      let cd = u.cooldownMs;
      if (sim.isMoonDomainActive()) {
        cd = u.side === 'ally' ? Math.round(u.cooldownMs / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus)) : Math.round(u.cooldownMs / CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult);
      }
      if (sim.isFoeMoonActive()) {
        cd = Math.round(cd / (u.side === 'enemy' ? 1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus : CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult));
      }
      cd = Math.round(cd / rallyAspd(u, sim.time));
      u.impact = sim.time + u.windupMs;
      u.actionEnd = sim.time + Math.min(u.actionMs, cd);
      u.next = sim.time + cd;
    }
    return;
  }

  let sp = u.speed;
  if (u.side === 'enemy') {
    if (sim.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    if (sim.isMoonDomainActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
  } else if (sim.isFoeMoonActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
  stepToward(sim, u, goalX, goalY, sp, dt);
}

/** Đi về phía (goalX, goalY), giữ trong sân giữa hai cổng. */
export function stepToward(sim: DefenseSim, u: DefenseUnit, goalX: number, goalY: number, sp: number, dt: number): void {
  if (u.rootedUntil !== undefined && sim.time < u.rootedUntil) return;
  sp *= fortMode.chillMult(sim, u);
  const dx = goalX - u.x;
  const dy = goalY - u.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 6) {
    const r = Math.min(1, (sp * dt) / dist);
    u.x = Math.max(FIELD.gateX - 20, Math.min(sim.maxUnitX(), u.x + dx * r));
    u.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, u.y + dy * r));
    u.moving = true;
    if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
  }
}

/** Tướng thống lĩnh trong trận công thành: đi theo phím bấm, thả tay thì đánh kẻ địch sát bên hoặc nhà chính địch. */
export function laneCommanderGoal(sim: DefenseSim, u: DefenseUnit, effRange: number): { target: DefenseUnit | null; castle: boolean; tower?: boolean; goalX: number; goalY: number } {
  if (sim.commanderMoving) {
    return { target: null, castle: false, goalX: u.x + sim.moveX * 200, goalY: u.y + sim.moveY * 200 };
  }
  // Người chơi chạm vào kẻ địch, Trụ Hộ Thành hoặc nhà chính địch: tướng đi tới đánh đúng mục tiêu đó.
  const fId = sim.focusedTargetId();
  if (fId === BASTION_TARGET || fId === ENEMY_CASTLE_TARGET) {
    const st = laneStructure(sim);
    const want = fId === BASTION_TARGET ? BASTION_TARGET : st?.id;
    if (st && st.id === want) {
      if (laneStructureInReach(sim, u.x, effRange)) {
        sim.anchorX = u.x;
        sim.anchorY = u.y;
        return { target: null, castle: true, tower: st.id === BASTION_TARGET, goalX: u.x, goalY: u.y };
      }
      const side = st.id === BASTION_TARGET && u.x > st.x ? 1 : -1;
      const pad = st.id === BASTION_TARGET ? LANE.towerHalfWidth : 0;
      const gx = st.x + side * (pad + effRange * 0.6);
      return { target: null, castle: false, goalX: gx, goalY: LANE_MID };
    }
  } else if (fId !== null) {
    const f = sim.unit(fId);
    if (f?.alive) {
      sim.anchorX = u.x;
      sim.anchorY = u.y;
      return { target: f, castle: false, goalX: f.x, goalY: f.y };
    }
  }
  if (sim.commanderAuto) {
    // Đi theo quân: ngay sau lính đi đầu, theo lệnh Tấn công thì tiến tới nhà chính địch.
    const front = Math.max(-Infinity, ...sim.troops().filter((t) => !(t.heal > 0 && t.atk === 0)).map((t) => t.x));
    const gate = sim.fieldWidth - FIELD.gateX;
    const stopAt = sim.bastion?.alive ? sim.bastion.x - LANE.towerHalfWidth : gate;
    sim.anchorX = sim.order === 'attack' ? stopAt - effRange * 0.6 : Number.isFinite(front) ? Math.max(FIELD.gateX + 120, front - 60) : FIELD.gateX + 240;
    sim.anchorY = sim.route === null ? LANE_MID : FORT_FIELD.rowY[sim.route];
    const o = sim.order === 'attack' ? outpostMode.goalOf(sim, 'ally', u.x, sim.anchorY) : null;
    if (o) sim.anchorX = Math.min(sim.anchorX, o.x - 40);
  }
  const reach = effRange + (sim.commanderAuto ? LANE.attackAggroPx : LANE.commanderEngagePx);
  const target =
    combat.nearest(u, sim.enemies().filter((e) => Math.hypot(e.x - sim.anchorX, (e.y - sim.anchorY) * 1.4) <= reach)) ?? null;
  if (target) return { target, castle: false, goalX: u.x, goalY: u.y };
  const inReach = laneStructureInReach(sim, u.x, effRange);
  if (inReach) return { target: null, castle: true, tower: inReach.id === BASTION_TARGET, goalX: u.x, goalY: u.y };
  return { target: null, castle: false, goalX: sim.anchorX, goalY: sim.anchorY };
}

/**
 * Quân ta (lính và tướng phụ) có được đánh kẻ địch này theo lệnh hiện tại ở Tử Thủ không.
 * Phòng thủ: chỉ quái đã vào gần cổng. Giữ vị trí: chỉ quái tới gần hàng đang giữ. Tấn công: mọi quái.
 */
export function orderAllows(sim: DefenseSim, e: DefenseUnit, range: number): boolean {
  if (!sim.ordersEnabled) return true;
  if (sim.order === 'defend') return e.x <= FIELD.gateX + LANE.defendZonePx;
  if (sim.order === 'hold') return Math.abs(e.x - sim.holdX) <= LANE.holdAggroPx + range;
  return true;
}

/** Chỗ đứng chờ của lính theo lệnh ở Tử Thủ (null: dùng chỗ chờ mặc định). */
export function orderRestX(sim: DefenseSim, u: DefenseUnit): number | null {
  if (!sim.ordersEnabled) return null;
  if (sim.order === 'hold') return Math.max(FIELD.gateX + 40, sim.holdX - (u.id % 4) * 30);
  if (sim.order === 'defend') return FIELD.gateX + 150 + (u.id % 4) * 34;
  return null;
}
