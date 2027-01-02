/** Giao tranh chung trên sân: chọn mục tiêu, hành động của từng đơn vị, ra đòn, nhận sát thương và thưởng hạ địch. */
import { BLESSING_TUNING } from '../../config/blessings';
import type { DefenseSim } from '../DefenseSim';
import * as kaelDef from '../heroes/kael/defense';
import * as megumiDef from '../heroes/megumi/defense';
import * as shikiDef from '../heroes/megumi/defenseShiki';
import * as guards from './guards';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as cmd from './commander';
import * as fortMode from './fort';
import * as outpostMode from './outposts';
import { WEAKEN_ATK_MULT } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { SKILL_TUNING } from '../../config/heroes';
import { applyAdapt, parryAdaptNotch, parryChanceVs } from '../../systems/shikigami';
import { formCap, formMods } from '../../config/allyKit';
import { dropForms } from '../../config/giant';
import { soloCut, soloSafe } from '../../config/soloTraits';
import * as solo from './solo';
import type { AllyHeroUnit } from '../BattleSim';
import { COMMANDER, ENEMY_TYPES, FIELD, SIEGE_FIELD, SIEGE_RAM_KIND, WAR_ORDER_TUNING } from '../../config/defense';
import { MINER_KIND, LANE } from '../../config/lane';
import { KILL_GOLD } from '../../config/battleGold';
import { absorbWard, adaptedDamage, applyMark, blinded, defFactor, exorciseDamageMult, FOE_COUNTERS, isDimmed, rallyDamage } from '../../config/counters';
import {
  SUB_ID_BASE,
  ENEMY_AGGRO_PX,
  CASTLE_TARGET,
  BASTION_TARGET,
  ENEMY_CASTLE_TARGET,
  FOE_CASTLE_TARGET,
  CAMP_TARGET,
  type DefenseSide,
  type DefenseUnit,
  type GuardFoe,
  LANE_MID,
} from './types';
import { defenseKitOf } from '../heroes/defenseKit';

export function towers(sim: DefenseSim): void {
  foeTower(sim);
  if (sim.time < sim.castle.nextArrow) return;
  const fromX = FIELD.castleX + 20;
  const fromY = FIELD.laneTop - 150;
  const foe = sim.enemies()
    .filter((e) => e.x - FIELD.castleX <= sim.arrow.arrowRange)
    .sort((a, b) => a.x - b.x)[0];
  if (!foe) return;
  const every = sim.isFortified() ? Math.round(sim.arrow.arrowEveryMs / WAR_ORDER_TUNING.fortify.arrowSpeedMult) : sim.arrow.arrowEveryMs;
  sim.castle.nextArrow = sim.time + every;
  const damage = damageUnit(sim, foe, sim.arrow.arrowDmg * (1 + BLESSING_TUNING.arrows * sim.bless('arrows')));
  sim.events.push({ type: 'arrow', t: sim.time, target: foe.id, damage, fromX, fromY, x: foe.x, y: foe.y });
}

/** Tháp tên trên nhà chính địch bắn phe ta (kể cả tướng và thợ mỏ) đứng gần. */
export function foeTower(sim: DefenseSim): void {
  const fc = sim.foeCastle;
  const arrow = sim.foeArrow;
  if (!fc || !arrow || sim.time < fc.nextArrow) return;
  const castleX = sim.fieldWidth - FIELD.castleX;
  const tgt = sim.allies()
    .filter((a) => castleX - a.x <= arrow.arrowRange)
    .sort((a, b) => b.x - a.x)[0];
  if (!tgt) return;
  fc.nextArrow = sim.time + arrow.arrowEveryMs;
  const damage = damageUnit(sim, tgt, arrow.arrowDmg);
  sim.events.push({ type: 'arrow', t: sim.time, target: tgt.id, damage, fromX: castleX - 20, fromY: FIELD.laneTop - 150, x: tgt.x, y: tgt.y });
}

/** Đơn vị bị thương nặng nhất của một phe (trừ người chỉ biết hồi máu). */
export function weakestOf(sim: DefenseSim, side: DefenseSide): DefenseUnit | undefined {
  return sim.units
    .filter((a) => a.side === side && a.alive && !a.struct && !sim.isBuilding(a) && a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

export function weakestAlly(sim: DefenseSim): DefenseUnit | undefined {
  return sim.allies()
    .filter((a) => a.hp < a.maxHp && !a.struct && !(a.heal > 0 && a.atk === 0))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

export function nearest<T extends { x: number; y: number }>(u: DefenseUnit, list: readonly T[]): T | undefined {
  let best: T | undefined;
  let bd = Infinity;
  for (const o of list) {
    // Công sự chỉ được chọn khi không có quân nào gần hơn hẳn.
    const d = Math.hypot(o.x - u.x, (o.y - u.y) * 1.4) + ('struct' in o && o.struct ? 110 : 0);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** Người đang khiêu khích quái `u` (tướng thống lĩnh hoặc Phó tướng còn sống), null nếu nó được tự chọn mục tiêu. */
export function taunter(sim: DefenseSim, u: DefenseUnit): GuardFoe | null {
  if (u.side !== 'enemy' || u.tauntUntil === undefined || sim.time >= u.tauntUntil) return null;
  const c = sim.commander;
  if (c && c.id === u.tauntBy) return c.alive ? c : null;
  return sim.allyHeroes.find((a) => a.id === u.tauntBy && a.alive) ?? null;
}

/**
 * Phó tướng còn sống trong `radius` và gần quái `u` hơn mục tiêu `target` nó vừa chọn: quái luôn đánh đối tượng gần nhất.
 * Mục tiêu có Khiêu khích (lính khiên, xe công thành) vẫn được ưu tiên như trước.
 */
export function nearerSub(sim: DefenseSim, u: DefenseUnit, target: DefenseUnit | null, radius: number): AllyHeroUnit | null {
  const by = u.heal > 0 && u.atk === 0 ? null : taunter(sim, u);
  if (by) return 'kind' in by ? null : by;
  if (u.side !== 'enemy' || u.kind === SIEGE_RAM_KIND || target?.taunt || (u.heal > 0 && u.atk === 0)) return null;
  let best: AllyHeroUnit | null = null;
  let bd = target ? sim.sdist(u, target) : radius;
  for (const a of sim.allyHeroes) {
    if (!a.alive) continue;
    const d = sim.sdist(u, a);
    if (d <= radius && d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/** Mã mục tiêu của một Phó tướng trong `DefenseUnit.target`: số âm để không trùng mã đơn vị. */
export function subByTarget(sim: DefenseSim, target: number): (AllyHeroUnit & { reviveAt: number }) | undefined {
  return target <= -SUB_ID_BASE ? sim.allyHeroes.find((a) => a.id === -target) : undefined;
}

/** Chọn mục tiêu: trả về đơn vị, hoặc null nếu quái đi đánh thành / quân ta tiến đánh Trụ & Thành Địch. */
export function pickTarget(sim: DefenseSim, u: DefenseUnit): DefenseUnit | null {
  if (u.kind === SIEGE_RAM_KIND) return null;
  if (u.side === 'enemy') {
    const by = taunter(sim, u);
    if (by && 'kind' in by) return by;
    const near = sim.allies().filter((a) => (a.struct ? fortMode.engagesStruct(u, a, 60) : !a.immune) && (!!a.struct || Math.hypot(a.x - u.x, a.y - u.y) <= (a.taunt ? 240 : ENEMY_AGGRO_PX)));
    const taunts = near.filter((a) => a.taunt);
    return nearest(u, taunts.length ? taunts : near) ?? null;
  }
  if (u.heal && u.atk === 0) return weakestAlly(sim) ?? null;
  if (u.hero) {
    const fId = sim.focusedTargetId();
    if (fId === BASTION_TARGET || fId === ENEMY_CASTLE_TARGET) return null;
    if (fId !== null) {
      const focused = sim.unit(fId);
      if (focused && focused.alive && focused.x <= sim.siegeWallX() + u.range) return focused;
    }
  }
  if (sim.mode === 'siege') {
    // Chỉ nhắm quân địch với tới được từ phía trước bức tường.
    const reach = Math.min(u.x + 480, sim.siegeWallX() + u.range);
    return nearest(u, sim.enemies().filter((e) => e.x <= reach)) ?? null;
  }
  if (u.hero) {
    // Trận đường thẳng: tướng tiến theo mặt trận. Thủ thành: chỉ đánh quái với tới được từ giới hạn đuổi,
    // không lấy chỗ mình đang đứng làm mốc, để tướng không nhích dần ra xa cổng.
    const limit = sim.lane ? Math.max(sim.commanderLeashX(), u.x + 260) : Math.max(sim.commanderReachX(), u.x) + u.range;
    return nearest(u, sim.enemies().filter((e) => e.x <= limit)) ?? null;
  }
  return nearest(u, sim.enemies()) ?? null;
}

export function act(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  u.moving = false;
  const isRam = u.kind === SIEGE_RAM_KIND;

  if (!isRam && sim.time < u.stunnedUntil && !(u.hero && cmd.commanderSteady(sim))) {
    u.impact = 0;
    return;
  }

  // Tướng thống lĩnh đang thi triển kỹ năng: vị trí và sát thương do commanderTick/scheduled điều khiển.
  if (u.hero && sim.cmdState?.cast) return;

  // Điều khiển di chuyển trực tiếp (phím mũi tên / joystick / chạm đất) của người chơi: ngắt đòn đánh thường đang vung để lách né ngay.
  // Đang điều khiển Mahoraga thì phím di chuyển dành cho Mahoraga, Megumi tự đánh.
  if (u.hero && sim.pilotShikiId === null) {
    const hasVec = Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05;
    if (hasVec || sim.moveOrder) {
      let sp = u.speed * 1.12;
      if (sim.cmdState?.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
      if (sim.cmdState && sim.time < sim.cmdState.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
      if (sim.isWarDrumActive()) sp *= 1 + WAR_ORDER_TUNING.drum.moveBonus;
      sp *= fortMode.chillMult(sim, u) * sim.rushMove(u.side);
      const maxX = Math.min(sim.maxUnitX(), sim.siegeWallX());
      if (hasVec) {
        u.impact = 0;
        u.actionEnd = 0;
        sim.moveOrder = null;
        const len = Math.hypot(sim.moveVec.x, sim.moveVec.y) || 1;
        u.x = Math.max(FIELD.gateX - 30, Math.min(maxX, u.x + (sim.moveVec.x / len) * sp * dt));
        u.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, u.y + (sim.moveVec.y / len) * sp * dt));
        u.moving = true;
        if (Math.abs(sim.moveVec.x) > 0.08) u.facing = sim.moveVec.x >= 0 ? 1 : -1;
        sim.holdUntil = sim.time + 1600;
        sim.manualAnchorX = u.x;
        return;
      }
      if (sim.moveOrder) {
        const gx = Math.max(FIELD.gateX - 30, Math.min(maxX, sim.moveOrder.x));
        const gy = Math.max(sim.laneTop, Math.min(sim.laneBottom, sim.moveOrder.y));
        const dx = gx - u.x;
        const dy = gy - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          u.impact = 0;
          u.actionEnd = 0;
          const r = Math.min(1, (sp * dt) / dist);
          u.x += dx * r;
          u.y += dy * r;
          u.moving = true;
          if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
          sim.holdUntil = sim.time + 1600;
          sim.manualAnchorX = u.x;
          return;
        }
        u.x = gx;
        u.y = gy;
        sim.moveOrder = null;
        sim.holdUntil = sim.time + 1600;
        sim.manualAnchorX = u.x;
      }
    }
  }

  if (u.impact) {
    if (sim.time >= u.impact) {
      u.impact = 0;
      resolve(sim, u);
    }
    return;
  }
  if (u.kind === MINER_KIND) {
    laneMode.minerAct(sim, u, dt);
    return;
  }
  if (sim.time < u.actionEnd) return;
  if (sim.lane && !u.hero) {
    laneMode.laneAct(sim, u, dt);
    return;
  }

  const effRange = u.hero && sim.cmdState ? cmd.commanderReach(sim) : u.range;
  const sc = sim.lane && u.hero ? laneMode.laneCommanderGoal(sim, u, effRange) : null;
  const target = sc ? sc.target : pickTarget(sim, u);
  const subT = nearerSub(sim, u, target, ENEMY_AGGRO_PX);
  const holdingManualPos = u.hero && sim.time < sim.holdUntil && sim.focusedTargetId() === null;

  // Kỹ năng tự động vốn có của Ngộ Không (Cân Đẩu Vân / Thất Thập Nhị Biến).
  // Chiêu 1 của Kael không đi qua đây: bấm rồi thì nó ra ngay ở móc `tick`.
  if (u.hero && target && sim.cmdState && !holdingManualPos) {
    const st = sim.cmdState;
    const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
    if (defenseKitOf(st.heroId).approach?.(sim, st, u, target, d)) return;
  }

  let goalX: number;
  let goalY: number;
  let inRange: boolean;
  let structureTarget: number | null = null;
  if (sc && !target) {
    goalX = sc.goalX;
    goalY = sc.goalY;
    inRange = sc.castle;
    if (sc.castle) u.facing = sc.tower && sim.bastion ? (sim.bastion.x >= u.x ? 1 : -1) : 1;
  } else if (subT) {
    inRange = sim.sdist(u, subT) <= effRange;
    goalX = subT.x + Math.min(effRange * 0.8, effRange - 8);
    goalY = subT.y;
    if (Math.abs(subT.x - u.x) > 2) u.facing = subT.x >= u.x ? 1 : -1;
  } else if (target) {
    const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
    const pad = Math.max(shikiDef.shikiPad(target), sim.bulkReach(u, target));
    inRange = d <= effRange + pad;
    const side = sc ? Math.sign(u.x - target.x) || -1 : u.side === 'ally' ? -1 : 1;
    goalX = target.x + side * (Math.min(effRange * 0.8, effRange - 8) + pad);
    // Tướng tự đi đánh thì không bước quá giới hạn đuổi (trừ khi người chơi vừa tự kéo tướng đi).
    if (u.hero && !sim.lane && sim.mode !== 'siege' && !holdingManualPos) goalX = Math.min(goalX, Math.max(sim.commanderReachX(), FIELD.gateX));
    goalY = target.y;
    if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
  } else if (u.side === 'enemy') {
    goalX = FIELD.gateX + u.range * 0.5;
    goalY = u.y;
    if (sim.fort) ({ x: goalX, y: goalY } = fortMode.routeGoal(u, goalX, -1));
    inRange = u.x <= FIELD.gateX + u.range;
    u.facing = -1;
  } else {
    const pureHealer = u.heal > 0 && u.atk === 0;
    if (sim.mode === 'siege' && !pureHealer) {
      structureTarget = sim.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
      const structX = sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX;
      goalX = structX - Math.min(effRange * 0.82, effRange - 8);
      goalY = u.hero || isRam ? LANE_MID : LANE_MID + ((u.id % 5) - 2) * 26;
      inRange = structX - u.x <= effRange + 14;
      u.facing = 1;
    } else {
      const front = sim.allies().filter((a) => !a.struct && !(a.heal > 0 && a.atk === 0)).sort((a, b) => b.x - a.x)[0];
      goalX = u.hero ? sim.commanderIdleX() : pureHealer && front ? Math.max(FIELD.gateX + 60, front.x - 140) : FIELD.gateX + 150 + (u.id % 4) * 34;
      goalY = u.hero ? LANE_MID : pureHealer && front ? front.y : LANE_MID + ((u.id % 5) - 2) * 30;
      inRange = false;
    }
  }

  // Megumi giữ thành: chỉ đánh kẻ đã vào tầm từ chỗ đang đứng, còn lại lùi về trước cổng thành mình.
  if (u.hero && !inRange && sim.megumiHolding()) {
    goalX = sim.megumiHomeX();
    goalY = LANE_MID;
  }

  if (inRange) {
    if (sim.time >= u.next) {
      u.target = subT ? -subT.id : target ? target.id : sc ? (sc.tower ? BASTION_TARGET : FOE_CASTLE_TARGET) : structureTarget !== null ? structureTarget : CASTLE_TARGET;
      u.actionStart = sim.time;
      let cd = u.cooldownMs;
      if (u.hero) {
        const aspd = cmd.commanderAspd(sim);
        cd = Math.max(240, Math.round(u.cooldownMs / aspd));
        u.swings++;
        if (target && sim.cmdState?.dragon && u.swings % SKILL_TUNING.balongtrao.every === 0) {
          // Bá Long Trảo Quyền: cú thứ 4 là cú đấm thẳng nặng, làm choáng quái
          const cast = cmd.beginCast(sim, 'upper', SKILL_TUNING.balongtrao.duration, u.x, u.y);
          sim.schedule(SKILL_TUNING.balongtrao.hitAt, cast.token, () => {
            if (!target) hitFoeCastle(sim, u, u.atk * SKILL_TUNING.balongtrao.mult);
            if (target && target.alive) {
              cmd.dealHeroDamage(sim, target, SKILL_TUNING.balongtrao.mult);
              target.stunnedUntil = Math.max(target.stunnedUntil, sim.time + SKILL_TUNING.balongtrao.airMs);
            }
          });
          u.next = sim.time + cd;
          return;
        }
        u.strike = u.swings % (COMMANDER.strikeEvery + 1) === 0;
      } else if (u.side === 'ally') {
        let allyAspd = 1;
        if (sim.isMoonDomainActive()) allyAspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
        if (sim.isWarDrumActive()) allyAspd += WAR_ORDER_TUNING.drum.aspdBonus;
        if (allyAspd > 1) cd = Math.max(220, Math.round(u.cooldownMs / allyAspd));
      } else if (u.side === 'enemy' && sim.isMoonDomainActive()) {
        cd = Math.round(u.cooldownMs / CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult);
      }
      const own = u.hero && sim.cmdState ? defenseKitOf(sim.cmdState.heroId).swing?.(sim.cmdState) : null;
      u.impact = sim.time + (own?.hitAt ?? u.windupMs);
      u.actionEnd = sim.time + Math.min(own?.ms ?? u.actionMs, cd);
      u.next = sim.time + cd;
    }
    return;
  }

  if (holdingManualPos) return;

  let sp = u.speed * sim.rushMove(u.side);
  if (u.hero && sim.cmdState?.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
  if (u.hero && sim.cmdState && sim.time < sim.cmdState.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
  if (u.side === 'ally' && sim.isWarDrumActive()) sp *= 1 + WAR_ORDER_TUNING.drum.moveBonus;
  if (u.side === 'enemy') {
    if (sim.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    if (sim.isMoonDomainActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
  }

  laneMode.stepToward(sim, u, goalX, goalY, sp, dt);
}

/** Đòn trúng nhà chính phe địch (chế độ công thành). */
export function hitFoeCastle(sim: DefenseSim, u: DefenseUnit | null, raw: number): number {
  const fc = sim.foeCastle;
  if (!fc || fc.hp <= 0 || raw <= 0) return 0;
  if (sim.fort) raw *= fortMode.structMult(u);
  if (sim.bastion?.alive) raw *= LANE.towerShieldTake;
  const dmg = Math.min(fc.hp, Math.max(1, Math.round((raw * 100) / (100 + fc.def))));
  fc.hp -= dmg;
  fc.hurtAt = sim.time;
  sim.events.push({ type: 'foeCastle', t: sim.time, attacker: u?.id ?? -1, damage: dmg, hp: fc.hp });
  return dmg;
}

export function resolve(sim: DefenseSim, u: DefenseUnit): void {
  if (fortMode.trebuchetFire(sim, u)) return;
  if (u.target === CAMP_TARGET) {
    outpostMode.hitCamp(sim, u.side, u.atk * (sim.inAura(u) ? 1 + COMMANDER.auraAtk : 1), u);
    return;
  }
  if (u.target === FOE_CASTLE_TARGET) {
    let raw = u.atk;
    if (u.hero) {
      raw = cmd.commanderAtk(sim) * (u.strike ? 1.45 : 1);
      cmd.gainEnergy(sim, SKILL_TUNING.energy.perHit);
    } else {
      if (u.weakenUntil > sim.time) raw *= WEAKEN_ATK_MULT;
      if (sim.inAura(u)) raw *= 1 + COMMANDER.auraAtk;
    }
    if (raw > 0) hitFoeCastle(sim, u, raw);
    return;
  }
  if (u.side === 'enemy' && u.target === CASTLE_TARGET) {
    let raw = u.atk;
    if (u.weakenUntil > sim.time) raw *= WEAKEN_ATK_MULT;
    if (sim.isFortified()) raw *= 1 - WAR_ORDER_TUNING.fortify.dmgReduce;
    raw *= (1 - BLESSING_TUNING.wallCut) ** sim.bless('wall');
    const dmg = Math.min(sim.castle.hp, Math.max(1, Math.round((raw * 100) / (100 + sim.castle.def))));
    sim.castle.hp -= dmg;
    sim.castle.hurtAt = sim.time;
    sim.events.push({ type: 'castle', t: sim.time, attacker: u.id, damage: dmg, hp: sim.castle.hp });
    return;
  }
  if (u.side === 'ally' && (u.target === BASTION_TARGET || u.target === ENEMY_CASTLE_TARGET)) {
    const sX = u.target === BASTION_TARGET && sim.bastion ? sim.bastion.x : SIEGE_FIELD.enemyGateX;
    let raw = u.atk;
    if (u.hero && sim.cmdState) {
      cmd.gainEnergy(sim, SKILL_TUNING.energy.perHit);
      kaelDef.gainKaelStack(sim);
      kaelDef.kaelLongMachHit(sim);
      raw = cmd.commanderAtk(sim) * (u.strike ? 1.45 : 1);
      defenseKitOf(sim.cmdState.heroId).structureHit?.(sim, u, sX);
    } else if (sim.inAura(u)) {
      raw *= 1 + COMMANDER.auraAtk;
    }
    const dealt = siegeMode.damageEnemyStructure(sim, u.target, raw, u);
    if (dealt > 0 && u.kind >= 0) {
      sim.events.push({
        type: 'hit',
        t: sim.time,
        attacker: u.id,
        target: u.target,
        damage: dealt,
        fromX: u.x,
        fromY: u.y,
        x: sX,
        y: LANE_MID,
        kind: u.kind,
        hits: [{ x: sX, y: LANE_MID }],
      });
    }
    return;
  }
  const sub = subByTarget(sim, u.target);
  if (sub) {
    if (sub.alive) strikeSub(sim, u, sub);
    return;
  }
  const tgt = sim.unit(u.target);
  if (!tgt || !tgt.alive) return;

  // Đòn đánh thường của Tướng thống lĩnh: áp dụng nội tại, năng lượng, sóng Thánh Thể, ngọc Vân Long
  if (u.hero && sim.cmdState) {
    const st = sim.cmdState;
    cmd.gainEnergy(sim, SKILL_TUNING.energy.perHit);
    const kit = defenseKitOf(st.heroId);
    let mult = kit.basicHit?.(sim, st, u, tgt) ?? 1;

    if (u.strike) mult *= COMMANDER.heavyMult;
    cmd.dealHeroDamage(sim, tgt, mult, kit.basicHitOpts ?? {});

    // Đòn thống lĩnh lan, hoặc đòn lan riêng của tướng (sóng quyền Thánh Thể của Diệp Phàm)
    if (kit.basicSplash?.(sim, st, u, tgt)) {
      // đã xử lý trong bộ chiêu của tướng
    } else if (u.strike) {
      for (const o of sim.enemies()) {
        if (o !== tgt && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= COMMANDER.strikeRadius) {
          cmd.dealHeroDamage(sim, o, COMMANDER.heavySplash);
        }
      }
    }
    return;
  }

  if (u.heal && u.atk === 0) {
    const amount = Math.min(tgt.maxHp - tgt.hp, u.heal);
    tgt.hp += amount;
    sim.events.push({ type: 'heal', t: sim.time, unit: u.id, target: tgt.id, amount, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y });
    return;
  }
  if (u.heal > 0 && u.atk > 0) {
    const ally = u.side === 'ally' ? weakestAlly(sim) : weakestOf(sim, u.side);
    if (ally) {
      const amount = Math.min(ally.maxHp - ally.hp, u.heal);
      ally.hp += amount;
      if (amount > 0) {
        sim.events.push({ type: 'heal', t: sim.time, unit: u.id, target: ally.id, amount, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y });
      }
    }
  }
  let raw = u.atk;
  if ((u.side === 'enemy' || sim.lane) && u.weakenUntil > sim.time) raw *= WEAKEN_ATK_MULT;
  if (sim.inAura(u)) raw *= 1 + COMMANDER.auraAtk;
  const radius = u.aoeRadius;
  const victims = radius
    ? sim.units.filter((o) => o.alive && o.side === tgt.side && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= radius)
    : [tgt];
  let total = 0;
  const hits: { x: number; y: number }[] = [];
  const ed = u.enemyType ? ENEMY_TYPES[u.enemyType] : null;
  for (const v of victims) {
    total += damageUnit(sim, v, raw, undefined, u);
    hits.push({ x: v.x, y: v.y });
    if (u.weakenMs && v.side !== u.side) v.weakenUntil = sim.time + u.weakenMs;
    if (ed && v.alive && v.kind !== SIEGE_RAM_KIND) {
      if (ed.stunMs) v.stunnedUntil = Math.max(v.stunnedUntil, sim.time + ed.stunMs);
      if (ed.burnMs) {
        v.burnUntil = Math.max(v.burnUntil, sim.time + ed.burnMs);
        v.burnTickAt = sim.time + 1000;
        v.burnDmg = Math.max(1, Math.round(raw * 0.22));
      }
    }
  }
  if (total > 0) {
    sim.events.push({ type: 'hit', t: sim.time, attacker: u.id, target: tgt.id, damage: total, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y, kind: u.kind, hits });
  }
}

/** Đòn của quái trúng Phó tướng; đòn lan trúng cả quân ta đứng quanh đó. */
export function strikeSub(sim: DefenseSim, u: DefenseUnit, sub: AllyHeroUnit & { reviveAt: number }): void {
  const raw = u.atk * (u.weakenUntil > sim.time ? WEAKEN_ATK_MULT : 1);
  const { x, y } = sub;
  const near = (o: { x: number; y: number }) => u.aoeRadius > 0 && Math.hypot(o.x - x, o.y - y) <= u.aoeRadius;
  const victims: GuardFoe[] = u.aoeRadius > 0 ? guards.guardFoes(sim).filter((f) => f === sub || near(f)) : [sub];
  let total = 0;
  const hits: { x: number; y: number }[] = [];
  for (const f of victims) {
    total += guards.hurtGuardFoe(sim, f, raw, u);
    hits.push({ x: f.x, y: f.y });
  }
  if (total > 0) sim.events.push({ type: 'hit', t: sim.time, attacker: u.id, target: u.target, damage: total, fromX: u.x, fromY: u.y, x, y, kind: u.kind, hits });
}

/** Mahoraga bị Long Bộ Tá Lực gạt: thích nghi thêm một nấc, báo khi vượt mốc. */
export function noteMahoragaParried(sim: DefenseSim, attacker: DefenseUnit): void {
  const b = attacker.shiki;
  if (!b?.adapt) return;
  const n = b.parryAdapt ?? 0;
  const notch = parryAdaptNotch(n);
  b.parryAdapt = n + 1;
  if (notch !== null) sim.events.push({ type: 'adapt', t: sim.time, unit: attacker.id, level: notch, parry: true });
}

/** Trừ máu theo phòng thủ của mục tiêu (kèm né/gạt/khiên/bất tử của tướng), gục thì phát sự kiện. `sure`: đòn không gạt được. `sub`: người đánh khi đó là Phó tướng. */
export function damageUnit(sim: DefenseSim, v: DefenseUnit, raw: number, overrideDef?: number, attacker?: DefenseUnit, move?: string, sure = false, sub?: AllyHeroUnit & { reviveAt: number }): number {
  if (!v.alive || v.immune) return 0;
  if (v.guard && soloSafe(v.guard, sim.time)) return 0;
  if (attacker && !sure && blinded(attacker, sim.time, () => sim.rand())) {
    // Lính đánh trượt thì thôi, chỉ hiện chữ khi có tướng trong đó.
    if (v.hero || v.guard || attacker.hero || attacker.guard) sim.events.push({ type: 'heroFx', t: sim.time, fx: 'miss', x: v.x, y: v.y });
    return 0;
  }
  if (v.struct) raw *= fortMode.structMult(attacker);
  // Lính (mã kind từ 0) và quái Thú triều phá công trình nhanh hơn. Tướng đánh đúng sức thật, tới khi làng vỡ.
  if (v.troopTaken !== undefined) raw *= sim.routMult() * (attacker && (attacker.kind >= 0 || attacker.beast) ? v.troopTaken : 1);
  if (v.guard) {
    // Tướng địch: giáp và nội tại đỡ đòn của dạng đang mang. Kael dạng rồng còn gạt đòn rồi phản khi kẻ đánh ở gần (Long Bộ Tá Lực).
    const m = formMods({ ...v.guard, hp: v.hp, maxHp: v.maxHp }, sim.time);
    const taluc = SKILL_TUNING.taluc;
    const by = attacker ?? sub;
    if (v.guard.dragon && by && !sure && !isDimmed(v, sim.time) && sim.heroRand() < parryChanceVs(taluc.chance, attacker?.shiki?.adapt ? (attacker.shiki.parryAdapt ?? 0) : undefined)) {
      sim.guardQueue.push({ type: 'parry', t: sim.time, allyId: v.id, x: v.x, y: v.y });
      if (attacker) noteMahoragaParried(sim, attacker);
      sim.schedule(taluc.counterDelay, 0, () => {
        if (v.alive && by.alive && sim.sdist(v, by) <= v.range * m.range * 1.8) guards.guardStrike(sim, v, by, taluc.counterMult, false);
      });
      return 0;
    }
    overrideDef = (overrideDef ?? v.def) * m.def;
    raw *= soloCut(v.guard, v, solo.worldOf(sim, solo.fighterOf(v)));
  }

  if (attacker && attacker.side !== v.side) {
    // Chiến ý (Chiến Cổ): lính, thức thần phe ta gây thêm sát thương. Công tướng thống lĩnh đã tính ở commanderAtk.
    if (!attacker.hero) raw *= rallyDamage(attacker, sim.time);
    if (sim.blessings && attacker.side === 'ally') raw *= attacker.hero ? 1 + BLESSING_TUNING.might * sim.bless('might') : 1 + BLESSING_TUNING.steelAtk * sim.bless('steel');
    // Trừ tà: thức thần bị đánh mạnh hơn. Boss và quái tinh anh khắc chế thức thần và hút máu.
    raw *= exorciseDamageMult(v, sim.time, !!v.shiki);
    if (FOE_COUNTERS.enabled && !attacker.shiki && attacker.side === 'enemy' && (sim.isBossUnit(attacker) || (attacker.eliteMult ?? 1) > 1)) {
      if (v.shiki) raw *= 1 + FOE_COUNTERS.shikiBonus;
      applyMark(v, 'grievous', sim.time + FOE_COUNTERS.grievousMs);
    }
  }

  // Phòng vệ đặc biệt của Tướng thống lĩnh
  if (v.hero && sim.cmdState) {
    const st = sim.cmdState;
    if (sim.time < st.invulnUntil || sim.time < st.dodgeUntil) {
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'dodge', x: v.x, y: v.y });
      return 0;
    }
    // Long Bộ Tá Lực: Kael dạng rồng có 60% gạt đòn và phản quyền ngay lập tức
    if (st.dragon && sim.hasCommanderSkill('longlan') && !isDimmed(v, sim.time) && sim.heroRand() < parryChanceVs(SKILL_TUNING.taluc.chance, attacker?.shiki?.adapt ? (attacker.shiki.parryAdapt ?? 0) : undefined)) {
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'parry', x: v.x, y: v.y, facing: v.facing });
      if (attacker) noteMahoragaParried(sim, attacker);
      if (attacker && attacker.alive) {
        cmd.dealHeroDamage(sim, attacker, SKILL_TUNING.taluc.counterMult);
      }
      return 0;
    }
    const kit = defenseKitOf(st.heroId);
    if (kit.hurtRaw) raw = kit.hurtRaw(sim, st, raw);
    cmd.gainEnergy(sim, SKILL_TUNING.energy.perHurt);
    if (attacker && attacker.side !== v.side) kit.onHurt?.(sim, st, attacker);
    const effDef = overrideDef ?? cmd.commanderDef(sim);
    let dmg = Math.max(1, Math.round((raw * 100) / (100 + effDef)));
    if (kit.hurtCap) dmg = kit.hurtCap(sim, st, v, dmg);
    dmg = absorbWard(v, dmg, sim.time);
    if (dmg <= 0) return 0;
    if (st.shield > 0) {
      const absorbed = Math.min(st.shield, dmg);
      st.shield -= absorbed;
      dmg -= absorbed;
      if (st.shield <= 0) sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: v.x, y: v.y, on: false });
      if (dmg <= 0) return 0;
    }
    dmg = Math.min(v.hp, dmg);
    v.hp -= dmg;
    v.hurtAt = sim.time;
    if (v.hp <= 0) {
      // Kim Huyết Bất Diệt của Diệp Phàm: hồi sinh ngay tại chỗ 1 lần mỗi trận với 30% máu
      if (kit.preventDeath?.(sim, st, v)) return dmg;
      if (st.cast) {
        sim.cancelToken(st.cast.token);
        st.cast = null;
      }
      st.dragon = false;
      st.saint = false;
      kit.onDown?.(sim);
      v.alive = false;
      v.deadAt = sim.time;
      v.impact = 0;
      v.reviveAt = sim.time + COMMANDER.reviveMs;
      sim.events.push({ type: 'death', t: sim.time, unit: v.id, side: v.side, x: v.x, y: v.y });
      sim.events.push({ type: 'commander', t: sim.time, unit: v.id, state: 'down', x: v.x, y: v.y });
    }
    return dmg;
  }

  const def = (overrideDef ?? v.def) * defFactor(v, sim.time);
  let dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
  if (v.shiki?.adapt) {
    // Thích Nghi của Mahoraga: mỗi loại kẻ đánh trúng nhiều lần thì giảm dần sát thương của loại đó.
    const ad = applyAdapt(v.shiki.adapt, move ?? attacker?.enemyType ?? attacker?.look ?? 'other', dmg);
    dmg = adaptedDamage(v, sim.time, dmg, ad.damage);
    if (ad.notch !== null) sim.events.push({ type: 'adapt', t: sim.time, unit: v.id, level: ad.notch });
  }
  if (v.guard) dmg = formCap(v.guard, v, dmg, sim.time);
  dmg = absorbWard(v, dmg, sim.time);
  if (dmg <= 0) return 0;
  dmg = Math.min(v.hp, dmg);
  // Sát Ấn: quái thường còn ít máu gục luôn.
  if (sim.blessings && v.side === 'enemy' && !sim.isBossUnit(v) && v.hp - dmg <= v.maxHp * BLESSING_TUNING.executeHp * sim.bless('execute')) dmg = v.hp;
  v.hp -= dmg;
  v.hurtAt = sim.time;
  if (v.guard) {
    solo.wasHit(sim, solo.fighterOf(v), attacker ?? sub);
    if (v.hp <= 0 && solo.rises(sim, solo.fighterOf(v))) return dmg;
  }
  if (v.hp <= 0) {
    v.alive = false;
    v.deadAt = sim.time;
    v.impact = 0;
    if (sim.outposts.length) outpostMode.bounty(sim, v);
    if (v.struct) fortMode.onStructDown(sim, v);
    else if (v.side === 'enemy') {
      sim.defeated++;
      killBounty(sim, v);
    }
    sim.events.push({ type: 'death', t: sim.time, unit: v.id, side: v.side, x: v.x, y: v.y });
    if (v.shiki) megumiDef.onShikiDeath(sim, v);
    if (v.guard) {
      dropForms(v.guard);
      defenseKitOf(v.guard.heroId).onSideDown?.(sim, 'enemy');
    }
  }
  return dmg;
}

/** Bảo vệ thành có mỏ: quái gục thưởng vàng (tinh anh gộp nhiều con thì nhân lên). */
export function killBounty(sim: DefenseSim, v: DefenseUnit): void {
  if (!sim.economy || !v.enemyType) return;
  const amount = Math.round(KILL_GOLD[v.enemyType] * (v.eliteMult ?? 1) * (1 + BLESSING_TUNING.goldKill * sim.bless('gold')));
  if (amount <= 0) return;
  sim.gold += amount;
  sim.goldFromKills += amount;
  sim.events.push({ type: 'gold', t: sim.time, side: 'ally', amount, x: v.x, y: v.y });
}
