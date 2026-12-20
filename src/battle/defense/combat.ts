/** Giao tranh chung trên sân: chọn mục tiêu, hành động của từng đơn vị, ra đòn, nhận sát thương và thưởng hạ địch. */
import type { DefenseSim } from '../DefenseSim';
import * as kaelDef from '../heroes/kael/defense';
import * as wukongDef from '../heroes/wukong/defense';
import * as megumiDef from '../heroes/megumi/defense';
import * as shikiDef from '../heroes/megumi/defenseShiki';
import * as guards from './guards';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as cmd from './commander';
import { WEAKEN_ATK_MULT } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { SKILL_TUNING } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { applyAdapt } from '../../systems/shikigami';
import { dragonMods } from '../../config/allyKit';
import { VANLONG_TUNING } from '../../config/vanlong';
import type { AllyHeroUnit } from '../BattleSim';
import { WUKONG_TUNING } from '../../config/wukong';
import { COMMANDER, ENEMY_TYPES, FIELD, SIEGE_FIELD, SIEGE_RAM_KIND, WAR_ORDER_TUNING } from '../../config/defense';
import { MINER_KIND, LANE } from '../../config/lane';
import { KILL_GOLD } from '../../config/battleGold';
import { absorbWard, adaptedDamage, applyMark, defFactor, exorciseDamageMult, FOE_COUNTERS, rallyDamage } from '../../config/counters';
import { SUB_ID_BASE, ENEMY_AGGRO_PX, CASTLE_TARGET, BASTION_TARGET, ENEMY_CASTLE_TARGET, FOE_CASTLE_TARGET, type DefenseSide, type DefenseUnit, type GuardFoe, LANE_MID } from './types';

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
  const damage = damageUnit(sim, foe, sim.arrow.arrowDmg);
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
    .filter((a) => a.side === side && a.alive && a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

export function weakestAlly(sim: DefenseSim): DefenseUnit | undefined {
  return sim.allies()
    .filter((a) => a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

export function nearest<T extends { x: number; y: number }>(u: DefenseUnit, list: readonly T[]): T | undefined {
  let best: T | undefined;
  let bd = Infinity;
  for (const o of list) {
    const d = Math.hypot(o.x - u.x, (o.y - u.y) * 1.4);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/**
 * Phó tướng còn sống trong `radius` và gần quái `u` hơn mục tiêu `target` nó vừa chọn: quái luôn đánh đối tượng gần nhất.
 * Mục tiêu có Khiêu khích (lính khiên, xe công thành) vẫn được ưu tiên như trước.
 */
export function nearerSub(sim: DefenseSim, u: DefenseUnit, target: DefenseUnit | null, radius: number): AllyHeroUnit | null {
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
    const near = sim.allies().filter((a) => !a.immune && Math.hypot(a.x - u.x, a.y - u.y) <= (a.taunt ? 240 : ENEMY_AGGRO_PX));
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
    // Trận đường thẳng: tướng tiến theo mặt trận. Thủ thành / Tử Thủ: chỉ đánh quái với tới được từ giới hạn đuổi,
    // không lấy chỗ mình đang đứng làm mốc, để tướng không nhích dần ra xa cổng.
    const limit = sim.lane ? Math.max(sim.commanderLeashX(), u.x + 260) : Math.max(sim.commanderReachX(), u.x) + u.range;
    return nearest(u, sim.enemies().filter((e) => e.x <= limit)) ?? null;
  }
  if (sim.ordersEnabled) return nearest(u, sim.enemies().filter((e) => laneMode.orderAllows(sim, e, u.range))) ?? null;
  return nearest(u, sim.enemies()) ?? null;
}

export function act(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  u.moving = false;
  const isRam = u.kind === SIEGE_RAM_KIND;

  if (!isRam && sim.time < u.stunnedUntil && !(u.hero && sim.cmdState?.frenzy)) {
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
      const maxX = Math.min(sim.maxUnitX(), sim.siegeWallX());
      if (hasVec) {
        u.impact = 0;
        u.actionEnd = 0;
        sim.moveOrder = null;
        const len = Math.hypot(sim.moveVec.x, sim.moveVec.y) || 1;
        u.x = Math.max(FIELD.gateX - 30, Math.min(maxX, u.x + (sim.moveVec.x / len) * sp * dt));
        u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + (sim.moveVec.y / len) * sp * dt));
        u.moving = true;
        if (Math.abs(sim.moveVec.x) > 0.08) u.facing = sim.moveVec.x >= 0 ? 1 : -1;
        sim.holdUntil = sim.time + 1600;
        sim.manualAnchorX = u.x;
        return;
      }
      if (sim.moveOrder) {
        const gx = Math.max(FIELD.gateX - 30, Math.min(maxX, sim.moveOrder.x));
        const gy = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, sim.moveOrder.y));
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

  const effRangeS = u.hero && sim.cmdState ? u.range * (sim.cmdState.dragon ? 1.35 : sim.cmdState.saint ? 1.2 : 1) : u.range;
  const sc = sim.lane && u.hero ? laneMode.laneCommanderGoal(sim, u, effRangeS) : null;
  const target = sc ? sc.target : pickTarget(sim, u);
  const subT = nearerSub(sim, u, target, ENEMY_AGGRO_PX);
  const holdingManualPos = u.hero && sim.time < sim.holdUntil && sim.focusedTargetId() === null;

  // Kỹ năng tự động vốn có của Ngộ Không (Cân Đẩu Vân / Thất Thập Nhị Biến).
  // Bách Liệt Quyền / Cuồng Long của Kael chỉ ra khi đã bấm (requestCombo), không tự dùng nữa.
  if (u.hero && target && sim.cmdState && !holdingManualPos) {
    const st = sim.cmdState;
    const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
    if (st.heroId === 'wukong' && sim.hasCommanderSkill('candau') && d > WUKONG_TUNING.candau.minDistance && sim.time >= st.cooldowns.cloud) {
      wukongDef.castWukongCloud(sim, target);
      return;
    }
    if (st.heroId === 'wukong' && sim.hasCommanderSkill('bienhoa') && d <= WUKONG_TUNING.bienhoa.radius && sim.time >= st.cooldowns.spin) {
      wukongDef.castWukongSpin(sim);
      return;
    }
    if (st.heroId === 'kael' && st.pending.combo && sim.hasCommanderSkill('bachliet') && d <= u.range * (st.dragon ? 1.55 : 1.15) && sim.time >= st.cooldowns.combo) {
      st.pending.combo = false;
      kaelDef.castKaelCombo(sim, target);
      return;
    }
  }

  let goalX: number;
  let goalY: number;
  let inRange: boolean;
  let structureTarget: number | null = null;
  const effRange = u.hero && sim.cmdState ? u.range * (sim.cmdState.dragon ? 1.35 : sim.cmdState.saint ? 1.2 : 1) : u.range;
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
    const pad = shikiDef.shikiPad(target);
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
      const front = sim.allies().filter((a) => !(a.heal > 0 && a.atk === 0)).sort((a, b) => b.x - a.x)[0];
      const restX = u.hero || pureHealer ? null : laneMode.orderRestX(sim, u);
      goalX = u.hero ? sim.commanderIdleX() : pureHealer && front ? Math.max(FIELD.gateX + 60, front.x - 140) : (restX ?? FIELD.gateX + 150 + (u.id % 4) * 34);
      goalY = u.hero ? LANE_MID : pureHealer && front ? front.y : LANE_MID + ((u.id % 5) - 2) * 30;
      inRange = false;
    }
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
          // Bá Long Trảo Quyền: cú thứ 4 là đấm móc hất tung quái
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
      u.impact = sim.time + u.windupMs;
      u.actionEnd = sim.time + Math.min(u.actionMs, cd);
      u.next = sim.time + cd;
    }
    return;
  }

  if (holdingManualPos) return;

  let sp = u.speed;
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
  if (sim.bastion?.alive) raw *= LANE.towerShieldTake;
  const dmg = Math.min(fc.hp, Math.max(1, Math.round((raw * 100) / (100 + fc.def))));
  fc.hp -= dmg;
  fc.hurtAt = sim.time;
  sim.events.push({ type: 'foeCastle', t: sim.time, attacker: u?.id ?? -1, damage: dmg, hp: fc.hp });
  return dmg;
}

export function resolve(sim: DefenseSim, u: DefenseUnit): void {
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
      if (sim.cmdState.heroId === 'vanlong') {
        sim.events.push({ type: 'heroFx', t: sim.time, fx: 'waterJet', x: u.x, y: u.y, toX: sX, toY: LANE_MID, facing: 1 });
      }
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
    let mult = 1;
    if (st.heroId === 'kael') {
      mult = u.swings % 2 === 1 ? SKILL_TUNING.basic.jabMult : SKILL_TUNING.basic.crossMult;
      kaelDef.gainKaelStack(sim);
      kaelDef.kaelLongMachHit(sim);
    } else if (st.heroId === 'lubu') mult = LUBU_TUNING.basic.mult;
    else if (st.heroId === 'chucuoi') {
      mult = CHUCUOI_TUNING.basic.mult;
      // Đòn đầu tiên sau Nguyệt Ảnh Lướt mạnh hơn.
      if (sim.time <= st.empoweredUntil) {
        mult *= 1 + CHUCUOI_TUNING.nguyetanh.empoweredBonus;
        st.empoweredUntil = 0;
      }
      if (sim.hasCommanderSkill('hoithocayda') && u.swings % CHUCUOI_TUNING.hoithocayda.everyHits === 0) {
        cmd.healCommander(sim, u.maxHp * CHUCUOI_TUNING.hoithocayda.healPct);
      }
    } else if (st.heroId === 'diepham') {
      const step = (u.swings - 1) % 3;
      mult = DIEPHAM_TUNING.basic.mults[step];
      if (step === 2) tgt.x = Math.min(sim.maxUnitX(), tgt.x + u.facing * DIEPHAM_TUNING.basic.knockbackPx);
    } else if (st.heroId === 'vanlong') {
      mult = VANLONG_TUNING.basic.mult;
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'waterJet', x: u.x, y: u.y, toX: tgt.x, toY: tgt.y, facing: u.facing });
    }

    if (u.strike) mult *= 1.45;
    cmd.dealHeroDamage(sim, tgt, mult, { isWater: st.heroId === 'vanlong', gainPearl: st.heroId === 'vanlong' });

    // Đòn thống lĩnh lan hoặc sóng quyền Thánh Thể của Diệp Phàm
    if (st.heroId === 'diepham' && st.saint) {
      const w = DIEPHAM_TUNING.bangthien;
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'wave', x: u.x, y: u.y, toX: u.x + u.facing * w.waveRange, facing: u.facing });
      for (const o of sim.enemies()) {
        if (o !== tgt && (o.x - u.x) * u.facing > 0 && Math.abs(o.x - u.x) <= w.waveRange && Math.abs(o.y - u.y) <= w.waveHalfY + 24) {
          cmd.dealHeroDamage(sim, o, w.waveMult);
        }
      }
    } else if (u.strike) {
      for (const o of sim.enemies()) {
        if (o !== tgt && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= COMMANDER.strikeRadius) {
          cmd.dealHeroDamage(sim, o, 0.85);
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

/** Trừ máu theo phòng thủ của mục tiêu (kèm né/gạt/khiên/bất tử của tướng), gục thì phát sự kiện. */
export function damageUnit(sim: DefenseSim, v: DefenseUnit, raw: number, overrideDef?: number, attacker?: DefenseUnit, move?: string): number {
  if (!v.alive || v.immune) return 0;
  if (v.guard?.dragon) {
    // Kael trấn thủ dạng rồng: giáp của Long Hóa, và Long Bộ Tá Lực gạt đòn rồi phản khi kẻ đánh ở gần.
    const m = dragonMods({ dragon: true, hp: v.hp, maxHp: v.maxHp });
    const taluc = SKILL_TUNING.taluc;
    if (attacker && sim.heroRand() < taluc.chance) {
      sim.guardQueue.push({ type: 'parry', t: sim.time, allyId: v.id, x: v.x, y: v.y });
      sim.schedule(taluc.counterDelay, 0, () => {
        if (!v.alive || !attacker.alive || sim.sdist(v, attacker) > v.range * m.range * 1.8) return;
        const dealt = guards.hurtGuardFoe(sim, attacker, v.atk * m.atk * taluc.counterMult, v);
        sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: v.id, heroId: 'kael', fromX: v.x, fromY: v.y, x: attacker.x, y: attacker.y, damage: dealt });
      });
      return 0;
    }
    overrideDef = (overrideDef ?? v.def) * m.def;
  }

  if (attacker && attacker.side !== v.side) {
    // Chiến ý (Chiến Cổ): lính, thức thần phe ta gây thêm sát thương. Công tướng thống lĩnh đã tính ở commanderAtk.
    if (!attacker.hero) raw *= rallyDamage(attacker, sim.time);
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
    if (st.dragon && sim.hasCommanderSkill('longlan') && sim.heroRand() < SKILL_TUNING.taluc.chance) {
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'parry', x: v.x, y: v.y, facing: v.facing });
      if (attacker && attacker.alive) {
        cmd.dealHeroDamage(sim, attacker, SKILL_TUNING.taluc.counterMult);
      }
      return 0;
    }
    if (st.heroId === 'chucuoi' && sim.hasCommanderSkill('hoithocayda')) {
      raw *= 1 - CHUCUOI_TUNING.hoithocayda.dmgReduce;
    }
    cmd.gainEnergy(sim, SKILL_TUNING.energy.perHurt);
    const effDef = overrideDef ?? cmd.commanderDef(sim);
    let dmg = absorbWard(v, Math.max(1, Math.round((raw * 100) / (100 + effDef))), sim.time);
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
      if (st.heroId === 'diepham' && !st.reviveUsed && sim.hasCommanderSkill('kimhuyet')) {
        st.reviveUsed = true;
        v.hp = Math.max(1, Math.round(v.maxHp * DIEPHAM_TUNING.kimhuyet.reviveHpPct));
        st.invulnUntil = sim.time + DIEPHAM_TUNING.kimhuyet.invulnMs;
        sim.events.push({ type: 'heroFx', t: sim.time, fx: 'revive', x: v.x, y: v.y, amount: v.hp });
        return dmg;
      }
      if (st.cast) {
        sim.cancelToken(st.cast.token);
        st.cast = null;
      }
      st.dragon = false;
      st.saint = false;
      // Megumi gục: các thức thần khác về bóng, riêng Mahoraga ở lại sân đánh tiếp (vẫn chiếm ô, Megumi hồi sinh không gọi thêm được).
      if (st.heroId === 'megumi') megumiDef.recallAllShiki(sim, 'mahoraga');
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
  dmg = absorbWard(v, dmg, sim.time);
  if (dmg <= 0) return 0;
  dmg = Math.min(v.hp, dmg);
  v.hp -= dmg;
  v.hurtAt = sim.time;
  if (v.hp <= 0) {
    v.alive = false;
    v.deadAt = sim.time;
    v.impact = 0;
    if (v.side === 'enemy') {
      sim.defeated++;
      killBounty(sim, v);
    }
    sim.events.push({ type: 'death', t: sim.time, unit: v.id, side: v.side, x: v.x, y: v.y });
    if (v.shiki) megumiDef.onShikiDeath(sim, v);
    if (v.guard) {
      v.guard.dragon = false;
      if (v.guard.heroId === 'megumi') megumiDef.recallAllShiki(sim, 'mahoraga', 'enemy');
    }
  }
  return dmg;
}

/** Bảo vệ thành / Tử Thủ có mỏ: quái gục thưởng vàng (tinh anh gộp nhiều con thì nhân lên). */
export function killBounty(sim: DefenseSim, v: DefenseUnit): void {
  if (!sim.economy || !v.enemyType) return;
  const amount = Math.round(KILL_GOLD[v.enemyType] * (v.eliteMult ?? 1));
  if (amount <= 0) return;
  sim.gold += amount;
  sim.goldFromKills += amount;
  sim.events.push({ type: 'gold', t: sim.time, side: 'ally', amount, x: v.x, y: v.y });
}
