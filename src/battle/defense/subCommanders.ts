/** Phó tướng phe ta (ô 2–5 đội hình) trên sân Bảo vệ thành và Công thành: ra sân, di chuyển, đánh và tung chiêu trợ chiến. */
import type { DefenseSim } from '../DefenseSim';
import * as megumiDef from '../heroes/megumi/defense';
import * as guards from './guards';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as cmd from './commander';
import * as combat from './combat';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { heroStats, SKILL_TUNING } from '../../config/heroes';
import { ALLY_SKILL_GAP_MS, canSubDragon, dragonMods, subKitFor, allyKitTargets, engageOffset, settleMoving, spreadHeroes, type AllyKitSkill } from '../../config/allyKit';
import { type TeamMemberSpec, type TeamSynergySummary } from '../../config/teamSynergy';
import { VANLONG_TUNING } from '../../config/vanlong';
import type { AllyHeroUnit } from '../BattleSim';
import { COMMANDER, FIELD, SIEGE_FIELD, WAR_ORDER_TUNING } from '../../config/defense';
import { LANE, type LaneOrder } from '../../config/lane';
import { SUB_ID_BASE, BASTION_TARGET, ENEMY_CASTLE_TARGET, type DefenseUnit, LANE_MID } from './types';

export function spawnSubCommanders(sim: DefenseSim, list: readonly TeamMemberSpec[], syn: TeamSynergySummary): void {
  const offsetsY = [-44, 46, -24, 28];
  list.slice(0, 4).forEach((m, idx) => {
    const st = heroStats(m.heroId, m.level);
    const hp = Math.round(st.hp * COMMANDER.hpMult * 0.8 * (1 + syn.hpBonusPct / 100));
    sim.allyHeroes.push({
      id: SUB_ID_BASE + idx,
      heroId: m.heroId,
      level: Math.max(1, Math.floor(m.level)),
      x: FIELD.gateX + 86 - (idx >= 2 ? 28 : 0),
      y: Math.max(FIELD.laneTop + 12, Math.min(FIELD.laneBottom - 12, LANE_MID + (offsetsY[idx] ?? 0))),
      facing: 1,
      hp,
      maxHp: hp,
      atk: Math.round(st.atk * COMMANDER.atkMult * 0.78 * (1 + syn.atkBonusPct / 100)),
      def: Math.round(st.def * (1 + syn.defBonusPct / 100)),
      range: st.range,
      moveSpeed: st.moveSpeed * COMMANDER.speedMult,
      attackInterval: st.attackInterval,
      alive: true,
      moving: false,
      actionKind: null,
      actionStart: -1e9,
      actionEnd: 0,
      impact: 0,
      nextAttack: 400 + idx * 160,
      nextAssist: 1400 + idx * 450,
      skillCd: [0, 1400 + idx * 500, 3800 + idx * 700, 5500 + idx * 700],
      castSkill: null,
      targetId: -1,
      hurtAt: -1e9,
      deadAt: 0,
      swings: 0,
      reviveAt: 0,
    });
  });
}

export function tickSubCommanders(sim: DefenseSim, dt: number): void {
  if (!sim.allyHeroes.length || sim.ended) return;
  // Phó tướng tự do đi đánh khắp sân, không bám tướng thống lĩnh. Lệnh Phòng thủ và Giữ vị trí vẫn giữ họ lại.
  const limit = sim.maxUnitX();
  const order: LaneOrder = sim.ordersEnabled || sim.lane ? sim.order : 'attack';
  const moonBuff = sim.isMoonDomainActive();
  const before = sim.allyHeroes.map((a) => ({ x: a.x, y: a.y }));

  for (let idx = 0; idx < sim.allyHeroes.length; idx++) {
    const a = sim.allyHeroes[idx];
    if (!a.alive) {
      if (sim.time >= a.reviveAt) {
        a.alive = true;
        a.hp = a.maxHp;
        a.x = FIELD.gateX + 40;
        a.y = LANE_MID + (idx % 2 === 0 ? -32 : 32);
        a.actionKind = null;
        a.impact = 0;
      }
      continue;
    }

    if (moonBuff && a.hp < a.maxHp && sim.time % 1000 < dt) {
      a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
    }
    a.moving = false;

    if (a.impact && sim.time >= a.impact) {
      a.impact = 0;
      if (a.targetId === BASTION_TARGET || a.targetId === ENEMY_CASTLE_TARGET) {
        const sX = a.targetId === BASTION_TARGET && sim.bastion ? sim.bastion.x : sim.lane ? sim.fieldWidth - FIELD.gateX : SIEGE_FIELD.enemyGateX;
        const dealt = siegeMode.damageEnemyStructure(sim, a.targetId, a.atk * dragonMods(a).atk * (sim.commander?.alive ? 1 + COMMANDER.auraAtk : 1));
        if (dealt > 0) {
          sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: sX, y: LANE_MID, damage: dealt });
        }
      } else {
        const curFoes = sim.enemies();
        if (a.actionKind === 'assist') {
          resolveSubCommanderAssist(sim, a, curFoes);
        } else if (a.castSkill && a.actionKind !== 'basic') {
          const sk = a.castSkill;
          resolveSubCommanderKitSkill(sim, a, sk, curFoes);
          if ((a.hitsLeft ?? 0) > 1) {
            a.hitsLeft!--;
            a.impact = sim.time + (sk.hitGapMs ?? 200);
          }
        } else {
          const victim = sim.unit(a.targetId) ?? curFoes[0];
          if (victim?.alive) guards.subStrike(sim, a, victim, sim.commander?.alive ? 1 + COMMANDER.auraAtk : 1, false);
        }
      }
    }

    if (sim.time < a.actionEnd) continue;
    if (a.actionKind === 'transform') a.dragon = true;
    a.actionKind = null;
    a.castSkill = null;
    // Kael đủ cấp thì hóa rồng khi trận đã có địch, giữ dạng rồng tới khi gục.
    if (canSubDragon(a) && (sim.mode === 'siege' || sim.enemies().length > 0)) {
      a.actionKind = 'transform';
      a.actionStart = sim.time;
      a.actionEnd = sim.time + SKILL_TUNING.longhoa.castTime;
      sim.allyQueue.push({ type: 'transform', t: sim.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y });
      continue;
    }

    const mods = dragonMods(a);
    const range = a.range * mods.range;
    const drumOn = sim.isWarDrumActive();
    const moveSpd = a.moveSpeed * mods.move * (drumOn ? 1 + WAR_ORDER_TUNING.drum.moveBonus : 1);
    const aspdBonus = (moonBuff ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0) + (drumOn ? WAR_ORDER_TUNING.drum.aspdBonus : 0) + (mods.aspd - 1);

    const foes = sim.enemies().filter((e) => {
      if (order === 'defend') return e.x <= FIELD.gateX + LANE.defendZonePx;
      if (order === 'hold') return Math.abs(e.x - sim.holdX) <= LANE.holdAggroPx + range;
      // Trận đường thẳng: như lính, đánh địch quanh mình rồi tiến tiếp tới công trình địch.
      if (sim.lane) return sim.sdist(a, e) <= LANE.attackAggroPx + range;
      if (sim.mode === 'siege') return e.x <= Math.min(a.x + 480, sim.siegeWallX() + range);
      return true;
    });
    if (!foes.length) {
      const laneSt = sim.lane && order === 'attack' ? laneMode.laneStructureInReach(sim, a.x, range) : null;
      if (laneSt) {
        // Trận đường thẳng: tướng phụ đứng gần Trụ Hộ Thành hoặc cổng nhà chính địch thì đánh luôn.
        a.facing = laneSt.x >= a.x ? 1 : -1;
        if (sim.time >= a.nextAttack) {
          a.targetId = laneSt.id;
          a.actionKind = 'basic';
          a.actionStart = sim.time;
          a.impact = sim.time + 260;
          a.actionEnd = sim.time + 520;
          a.nextAttack = sim.time + Math.round(a.attackInterval / (1 + aspdBonus));
          a.swings++;
        }
        continue;
      }
      if (sim.mode === 'siege') {
        const sId = sim.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
        const sX = sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX;
        a.facing = 1;
        if (sX - a.x <= range + 16) {
          if (sim.time >= a.nextAttack) {
            a.targetId = sId;
            a.actionKind = 'basic';
            a.actionStart = sim.time;
            a.impact = sim.time + 260;
            a.actionEnd = sim.time + 520;
            a.nextAttack = sim.time + Math.round(a.attackInterval / (1 + aspdBonus));
            a.swings++;
          }
        } else {
          const goalX = Math.min(sim.maxUnitX(), sX - Math.min(range * 0.8, range - 8));
          const goalY = LANE_MID + (idx % 2 === 0 ? -28 : 28);
          const dx = goalX - a.x;
          const dy = goalY - a.y;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            const r = Math.min(1, (moveSpd * dt) / d);
            a.x += dx * r;
            a.y += dy * r;
            a.moving = true;
          }
        }
        continue;
      }
      const slotOff = engageOffset(120, idx);
      // Hết địch: đứng sau hàng lính đầu, hoặc tiến tới công trình địch ở trận đường thẳng.
      const front = Math.max(-Infinity, ...sim.troops().filter((t) => !t.heal).map((t) => t.x));
      let idleX = Math.max(FIELD.gateX + 240, front - 60) - (idx >= 2 ? 92 : 42);
      let idleY = LANE_MID + slotOff.dy * 1.2;
      const st = laneMode.laneStructure(sim);
      if (order === 'defend') {
        idleX = FIELD.gateX + 190 + (idx >= 2 ? 50 : 0);
      } else if (order === 'attack' && st) {
        idleX = st.x - range * 0.6;
      } else if (order === 'hold') {
        idleX = Math.max(FIELD.gateX + 60, sim.holdX - 30 - (idx >= 2 ? 50 : 0));
      }
      idleX = Math.max(FIELD.gateX - 20, Math.min(sim.maxUnitX(), idleX));
      idleY = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, idleY));
      const dx = idleX - a.x;
      const dy = idleY - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        const r = Math.min(1, (moveSpd * dt) / d);
        a.x += dx * r;
        a.y += dy * r;
        a.moving = true;
        a.facing = dx >= 0 ? 1 : -1;
      } else {
        a.facing = 1;
      }
      continue;
    }

    const target = foes.sort((p, q) => Math.hypot(p.x - a.x, (p.y - a.y) * 1.4) - Math.hypot(q.x - a.x, (q.y - a.y) * 1.4))[0];
    const dist = Math.hypot(target.x - a.x, (target.y - a.y) * 1.4);
    if (Math.abs(target.x - a.x) > 3) a.facing = target.x >= a.x ? 1 : -1;

    // Tướng phụ tự dùng đủ bộ chiêu của mình (tuyệt chiêu trước), cách nhau một khoảng nghỉ ngắn.
    if (sim.time >= a.nextAssist && startSubCommanderKitSkill(sim, a, target, dist, limit)) continue;

    if (dist <= range + 14) {
      if (sim.time >= a.nextAttack) {
        a.targetId = target.id;
        a.actionKind = 'basic';
        a.actionStart = sim.time;
        a.impact = sim.time + 260;
        a.actionEnd = sim.time + 520;
        a.nextAttack = sim.time + Math.round(a.attackInterval / (1 + aspdBonus));
        a.swings++;
      }
    } else {
      // Đứng trong tầm đánh của mục tiêu, phía đang đứng, lệch dọc theo ô để không chồng lên nhau.
      const off = engageOffset(range, idx);
      const side = a.x <= target.x ? -1 : 1;
      const cap = limit;
      const goalX = Math.max(FIELD.gateX + 20, Math.min(cap, target.x + side * off.dx));
      const goalY = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, target.y + off.dy));
      const dx = goalX - a.x;
      const dy = goalY - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        const r = Math.min(1, (moveSpd * dt) / d);
        a.x += dx * r;
        a.y += dy * r;
        a.moving = true;
      }
    }
  }
  // Giữ khoảng cách giữa các tướng cùng phe để hình không đè lên nhau.
  spreadHeroes(sim.commander ?? null, sim.allyHeroes, {
    minX: FIELD.gateX - 30,
    maxX: Math.max(FIELD.gateX - 30, Math.min(sim.maxUnitX(), sim.mode === 'siege' ? sim.siegeWallX() : sim.maxUnitX())),
    minY: FIELD.laneTop,
    maxY: FIELD.laneBottom,
  });
  settleMoving(sim.allyHeroes, before, 0.012 * dt);
}

/** Chọn và bắt đầu một chiêu trong bộ chiêu của tướng phụ. Trả true nếu đã ra chiêu. */
export function startSubCommanderKitSkill(sim: DefenseSim, a: AllyHeroUnit, target: DefenseUnit, dist: number, limit: number): boolean {
  const cds = a.skillCd;
  if (!cds) return false;
  const sk = subKitFor(a).find((k) => sim.time >= (cds[k.slot] ?? 0) && dist <= k.range && (!k.summon || megumiDef.canSubSummon(sim, k.summon)));
  if (!sk) return false;
  a.hitsLeft = sk.hits ?? 1;
  a.targetId = target.id;
  a.castSkill = sk;
  a.actionKind = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
  a.actionStart = sim.time;
  a.impact = sim.time + sk.impactMs;
  a.actionEnd = sim.time + sk.castMs;
  cds[sk.slot] = sim.time + sk.cooldownMs;
  a.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
  a.facing = target.x >= a.x ? 1 : -1;
  if (sk.dash) {
    // Lướt tới gần mục tiêu, chừa khoảng trống và không vượt quá giới hạn tiến quân.
    const gap = Math.max(40, Math.abs(target.x - a.x) - sk.dash);
    const maxX = Math.min(sim.maxUnitX(), sim.mode === 'siege' ? sim.siegeWallX() : limit + 80);
    a.x = Math.max(FIELD.gateX - 30, Math.min(maxX, target.x - a.facing * gap));
    a.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, a.y + (target.y - a.y) * 0.5));
  }
  return true;
}

export function resolveSubCommanderKitSkill(sim: DefenseSim, a: AllyHeroUnit, sk: AllyKitSkill, foes: DefenseUnit[]): void {
  if (sk.summon) {
    megumiDef.subSummon(sim, a, sk);
    return;
  }
  // Chú Cuội đi cùng cũng đưa cả trận lên Lãnh Địa Mặt Trăng như khi tự điều khiển.
  const st = sim.cmdState;
  if (sk.skillId === 'caydalentrang' && st) {
    const cfg = CHUCUOI_TUNING.caydalentrang;
    if (!sim.isMoonDomainActive()) st.moonTickAt = sim.time + cfg.tickEveryMs;
    st.moonDomainUntil = Math.max(st.moonDomainUntil, sim.time + cfg.domainDuration);
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'moonDomain', x: a.x, y: a.y, on: true });
  }
  const primary = (sim.unit(a.targetId)?.alive ? sim.unit(a.targetId) : undefined) ?? foes[0];
  if (!primary) return;
  if (sk.shape !== 'field') a.facing = primary.x >= a.x ? 1 : -1;
  const hitTargets: { x: number; y: number }[] = [];
  for (const e of allyKitTargets(sk, a, primary, foes)) {
    if (!e.alive) continue;
    if (sk.wetMs) e.wetUntil = Math.max(e.wetUntil, sim.time + sk.wetMs);
    if (sk.burnMs) {
      e.burnUntil = sim.time + sk.burnMs;
      e.burnTickAt = sim.time + 1000;
      e.burnDmg = Math.max(1, Math.round(a.atk * 0.35));
    }
    if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, sim.time + sk.slowMs);
    if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + sk.stunMs);
    hitTargets.push({ x: e.x, y: e.y });
    guards.subStrike(sim, a, e, e === primary ? sk.mult : (sk.splashMult ?? sk.mult), true);
  }
  // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
  if (sk.hits && (a.hitsLeft ?? sk.hits) < sk.hits) return;
  if (sk.selfHealPct && a.hp < a.maxHp) {
    const gain = Math.min(a.maxHp - a.hp, Math.max(1, Math.round(a.maxHp * sk.selfHealPct)));
    a.hp += gain;
    sim.allyQueue.push({ type: 'heal', t: sim.time, x: a.x, y: a.y, amount: gain });
  }
  if (sk.teamHealPct) {
    if (sim.commander?.alive) cmd.healCommander(sim, sim.commander.maxHp * sk.teamHealPct);
    for (const tr of sim.troops()) {
      if (tr.hp < tr.maxHp) tr.hp = Math.min(tr.maxHp, tr.hp + Math.max(1, Math.round(tr.maxHp * sk.teamHealPct)));
    }
  }
  sim.allyQueue.push({
    type: 'assist',
    t: sim.time,
    allyId: a.id,
    heroId: a.heroId,
    x: a.x,
    y: a.y,
    toX: primary.x,
    toY: primary.y,
    facing: a.facing,
    targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
    skillId: sk.skillId,
    slot: sk.slot,
  });
}

export function resolveSubCommanderAssist(sim: DefenseSim, a: AllyHeroUnit, foes: DefenseUnit[]): void {
  if (!foes.length) return;
  const primary = (sim.unit(a.targetId)?.alive ? sim.unit(a.targetId) : undefined) ?? foes[0];
  a.facing = primary.x >= a.x ? 1 : -1;
  const hitTargets: { x: number; y: number }[] = [];
  const hitFoe = (e: DefenseUnit, mult: number) => {
    if (!e.alive) return;
    const dealt = combat.damageUnit(sim, e, a.atk * mult);
    hitTargets.push({ x: e.x, y: e.y });
    sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dealt, isAssist: true });
  };

  if (a.heroId === 'vanlong') {
    const chain = [...foes].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, 3);
    for (const e of chain) {
      e.wetUntil = Math.max(e.wetUntil, sim.time + VANLONG_TUNING.thanlongchiuy.wetMs);
      hitFoe(e, 1.9);
    }
  } else if (a.heroId === 'lubu') {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 410 && Math.abs(e.y - a.y) <= 110) {
        e.burnUntil = sim.time + 3000;
        e.burnTickAt = sim.time + 1000;
        e.burnDmg = Math.max(1, Math.round(a.atk * 0.35));
        hitFoe(e, 2.0);
      }
    }
  } else if (a.heroId === 'chucuoi') {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 390 && Math.abs(e.y - a.y) <= 115) {
        e.slowedUntil = Math.max(e.slowedUntil, sim.time + 3000);
        hitFoe(e, 1.8);
      }
    }
    if (sim.commander?.alive) cmd.healCommander(sim, sim.commander.maxHp * 0.06);
    for (const tr of sim.troops()) {
      if (tr.hp < tr.maxHp) tr.hp = Math.min(tr.maxHp, tr.hp + Math.max(1, Math.round(tr.maxHp * 0.06)));
    }
  } else if (a.heroId === 'diepham') {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 340 && Math.abs(e.y - a.y) <= 105) {
        e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + 1000);
        hitFoe(e, 1.95);
      }
    }
  } else if (a.heroId === 'wukong') {
    for (const e of foes) {
      if (Math.hypot(e.x - a.x, (e.y - a.y) * 1.3) <= 190) hitFoe(e, 1.95);
    }
  } else {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 460 && Math.abs(e.y - a.y) <= 100) hitFoe(e, 2.05);
    }
  }

  sim.allyQueue.push({
    type: 'assist',
    t: sim.time,
    allyId: a.id,
    heroId: a.heroId,
    x: a.x,
    y: a.y,
    toX: primary.x,
    toY: primary.y,
    facing: a.facing,
    targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
  });
}
