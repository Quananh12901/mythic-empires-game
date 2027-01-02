/** Phó tướng phe ta (ô 2–5 đội hình) trên sân Bảo vệ thành và Công thành: ra sân, di chuyển, đánh và tung chiêu trợ chiến. */
import type { DefenseSim } from '../DefenseSim';
import * as megumiDef from '../heroes/megumi/defense';
import { spawnWukongClones } from '../heroes/wukong/defense';
import * as guards from './guards';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as cmd from './commander';
import * as fortMode from './fort';
import * as aid from './aid';
import * as solo from './solo';
import { fieldHeroStats } from './heroField';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { heroStats } from '../../config/heroes';
import {
  ALLY_SKILL_GAP_MS,
  hitGapOf,
  hitSkill,
  castFed,
  formMods,
  keepForm,
  subKitFor,
  takeForm,
  engageOffset,
  kitHits,
  settleMoving,
  showsNow,
  spreadHeroes,
  type AllyKitSkill,
} from '../../config/allyKit';
import { dropForms } from '../../config/giant';
import { chaseTick } from '../../config/kael';
import { type TeamMemberSpec, type TeamSynergySummary } from '../../config/teamSynergy';
import { COMMANDER, FIELD, SIEGE_FIELD, WAR_ORDER_TUNING } from '../../config/defense';
import { FORT_FIELD } from '../../config/fort';
import { LANE, type LaneOrder } from '../../config/lane';
import { SUB_ID_BASE, BASTION_TARGET, ENEMY_CASTLE_TARGET, type DefenseUnit, LANE_MID } from './types';

export function spawnSubCommanders(sim: DefenseSim, list: readonly TeamMemberSpec[], syn: TeamSynergySummary): void {
  const offsetsY = [-44, 46, -24, 28];
  list.slice(0, 4).forEach((m, idx) => {
    const st = heroStats(m.heroId, m.level);
    const field = fieldHeroStats(st, syn);
    const hp = field.hp;
    sim.allyHeroes.push({
      id: SUB_ID_BASE + idx,
      heroId: m.heroId,
      level: Math.max(1, Math.floor(m.level)),
      x: FIELD.gateX + 86 - (idx >= 2 ? 28 : 0),
      y: Math.max(sim.laneTop + 12, Math.min(sim.laneBottom - 12, LANE_MID + (offsetsY[idx] ?? 0))),
      facing: 1,
      hp,
      maxHp: hp,
      atk: field.atk,
      def: field.def,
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
      skillCd: [0, 1400 + idx * 500, 3800 + idx * 700, 5500 + idx * 700, 6500 + idx * 700],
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
  const order: LaneOrder = sim.lane ? sim.order : 'attack';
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
        dropForms(a);
      }
      continue;
    }

    if (moonBuff && a.hp < a.maxHp && sim.time % 1000 < dt) {
      a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
    }
    a.moving = false;
    keepForm(a, sim.time, a.actionEnd, a.castSkill, a.skillCd);
    solo.tick(sim, solo.fighterOf(a));
    if (sim.ended) return;

    chaseOn(sim, a);
    if (a.impact && sim.time >= a.impact) {
      a.impact = 0;
      if (a.targetId === BASTION_TARGET || a.targetId === ENEMY_CASTLE_TARGET) {
        const sX = a.targetId === BASTION_TARGET && sim.bastion ? sim.bastion.x : sim.lane ? sim.fieldWidth - FIELD.gateX : SIEGE_FIELD.enemyGateX;
        const dealt = siegeMode.damageEnemyStructure(sim, a.targetId, a.atk * formMods(a, sim.time).atk * (sim.commander?.alive ? 1 + COMMANDER.auraAtk : 1));
        if (dealt > 0) {
          sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: sX, y: LANE_MID, damage: dealt });
        }
      } else {
        const curFoes = sim.enemies();
        if (a.castSkill && a.actionKind !== 'basic') {
          const sk = a.castSkill;
          resolveSubCommanderKitSkill(sim, a, hitSkill(sk, a.hitsLeft ?? 0), curFoes);
          if ((a.hitsLeft ?? 0) > 1) {
            a.hitsLeft!--;
            a.impact = sim.time + hitGapOf(sk, a.hitsLeft!);
          }
        } else {
          const victim = sim.unit(a.targetId) ?? curFoes[0];
          if (victim?.alive) solo.swing(sim, solo.fighterOf(a), victim);
        }
      }
    }

    if (sim.time < a.actionEnd) continue;
    takeForm(a, a.level, a.castSkill, a.skillCd, sim.time);
    a.actionKind = null;
    a.castSkill = null;

    const mods = formMods(a, sim.time);
    const range = a.range * mods.range;
    const drumOn = sim.isWarDrumActive();
    const moveSpd = a.moveSpeed * mods.move * fortMode.chillMult(sim, a) * (drumOn ? 1 + WAR_ORDER_TUNING.drum.moveBonus : 1);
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
      let idleY = (sim.route === null ? LANE_MID : FORT_FIELD.rowY[sim.route]) + slotOff.dy * 1.2;
      const st = laneMode.laneStructure(sim);
      if (order === 'defend') {
        idleX = FIELD.gateX + 190 + (idx >= 2 ? 50 : 0);
      } else if (order === 'attack' && st) {
        idleX = st.x - range * 0.6;
      } else if (order === 'hold') {
        idleX = Math.max(FIELD.gateX + 60, sim.holdX - 30 - (idx >= 2 ? 50 : 0));
      }
      idleX = Math.max(FIELD.gateX - 20, Math.min(sim.maxUnitX(), idleX));
      idleY = Math.max(sim.laneTop + 10, Math.min(sim.laneBottom - 10, idleY));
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
      const goalY = Math.max(sim.laneTop + 10, Math.min(sim.laneBottom - 10, target.y + off.dy));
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
    minY: sim.laneTop,
    maxY: sim.laneBottom,
  });
  settleMoving(sim.allyHeroes, before, 0.012 * dt);
}

/** Kael hóa rồng chạy Long Thần Truy Kích giữa hai nhịp đấm. Quanh đó hết người thì thu quyền. Trả về false khi không chạy chiêu này. */
export function chaseOn(sim: DefenseSim, a: DefenseSim['allyHeroes'][number]): boolean {
  if (!a.castSkill?.chase || sim.time >= a.actionEnd) return false;
  const on = chaseTick(a, a, sim.time - a.actionStart, {
    foes: sim.enemies(),
    wide: (e) => sim.bulkReach(a, e),
    fit: (p) => fitField(sim, p),
    lock: (e) => (a.targetId = e.id),
    last: (e) => !!e.struct,
  });
  if (!on) a.impact = a.actionEnd = 0;
  return true;
}

/** Giữ một chỗ đứng trong sân. */
export const fitField = (sim: DefenseSim, p: { x: number; y: number }): { x: number; y: number } => ({
  x: Math.max(FIELD.gateX + 20, Math.min(sim.maxUnitX(), p.x)),
  y: Math.max(sim.laneTop, Math.min(sim.laneBottom, p.y)),
});

type Sub = DefenseSim['allyHeroes'][number];

/** Chọn và bắt đầu một chiêu trong bộ chiêu của tướng phụ. Trả true nếu đã ra chiêu. */
export function startSubCommanderKitSkill(sim: DefenseSim, a: Sub, target: DefenseUnit, dist: number, limit: number): boolean {
  const cds = a.skillCd;
  if (!cds || !sim.autoSub) return false;
  const me = solo.fighterOf(a);
  const sk = solo.choose(sim, me, subKitFor(a, sim.time), target, dist, (k) => !k.summon || megumiDef.canSubSummon(sim, k.summon));
  if (!sk) return false;
  a.hitsLeft = sk.hits ?? 1;
  a.targetId = target.id;
  a.castSkill = sk;
  a.aimX = target.x;
  a.aimY = target.y;
  a.actionKind = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
  a.actionStart = sim.time;
  a.impact = sim.time + sk.impactMs;
  a.actionEnd = sim.time + sk.castMs;
  cds[sk.slot] = sim.time + sk.cooldownMs;
  a.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
  a.facing = target.x >= a.x ? 1 : -1;
  const from = a.x;
  if (sk.dash) {
    // Lướt tới gần mục tiêu, chừa khoảng trống và không vượt quá giới hạn tiến quân.
    const gap = Math.max(sk.dashGap ?? 40, Math.abs(target.x - a.x) - sk.dash);
    const maxX = Math.min(sim.maxUnitX(), sim.mode === 'siege' ? sim.siegeWallX() : limit + 80);
    a.x = Math.max(FIELD.gateX - 30, Math.min(maxX, target.x - a.facing * gap));
    a.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, a.y + (target.y - a.y) * 0.5));
    if (gap < 0) a.facing = a.facing === 1 ? -1 : 1;
  }
  solo.begin(sim, me, sk, target, from);
  return true;
}

export function resolveSubCommanderKitSkill(sim: DefenseSim, a: Sub, sk: AllyKitSkill, foes: DefenseUnit[]): void {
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
  if (sk.clones) spawnWukongClones(sim, sk.clones.count, sk.clones.life, a);
  const beat = (sk.hits ?? 1) - (a.hitsLeft ?? 1);
  const hitTargets: { x: number; y: number }[] = [];
  for (const { foe: e, mult } of kitHits(sk, a, a, primary, foes, beat, solo.FIELD)) {
    if (!e.alive) continue;
    if (sk.burnMs) {
      e.burnUntil = sim.time + sk.burnMs;
      e.burnTickAt = sim.time + 1000;
      e.burnDmg = Math.max(1, Math.round(a.atk * formMods(a, sim.time).atk * sk.burnMult!));
    }
    if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, sim.time + sk.slowMs);
    if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + sk.stunMs);
    aid.hinder(sim, a, e, sk, primary);
    hitTargets.push({ x: e.x, y: e.y });
    guards.subStrike(sim, a, e, mult, true, sk);
    if (sk.devour && e.alive && sim.controllable(e) && e.hp <= e.maxHp * sk.devour) guards.subStrike(sim, a, e, (e.maxHp * 20) / a.atk, true, sk);
  }
  if (beat === 0) solo.linger(sim, solo.fighterOf(a), sk, { x: primary.x, y: primary.y });
  if (hitTargets.length) castFed(a, sk, (a.hitsLeft ?? 1) <= 1, sim.time);
  aid.squadAid(sim, 'ally', a, sk, !sk.hits || (a.hitsLeft ?? 1) >= sk.hits, (a.hitsLeft ?? 1) <= 1);
  if (!showsNow(sk, a.hitsLeft)) return;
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

