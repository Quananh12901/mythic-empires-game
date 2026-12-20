/** Tôn Ngộ Không ở Bảo vệ thành và Công thành: Cân Đẩu Vân, Biến Hoá xoay gậy, phân thân, Đại Náo. */
import type { DefenseSim } from '../../DefenseSim';
import * as laneMode from '../../defense/lane';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../../../config/wukong';
import { cloudPlan } from '../../../heroes/wukongArt';
import { COMMANDER, COMMANDER_KIND, FIELD, SIEGE_FIELD } from '../../../config/defense';
import { BASTION_TARGET, ENEMY_CASTLE_TARGET, type DefenseUnit, LANE_MID } from '../../defense/types';
import type { DefenseHeroKit } from '../defenseKit';

export function castWukongCloud(sim: DefenseSim, target: DefenseUnit): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = WUKONG_TUNING.candau;
  st.cooldowns.cloud = sim.time + cfg.cooldown;
  const toX = Math.max(FIELD.gateX + 30, Math.min(sim.commanderReachX() + 90, target.x - 64));
  const toY = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, target.y));
  const plan = cloudPlan(Math.hypot(toX - c.x, toY - c.y));
  const cast = cmd.beginCast(sim, 'cloud', plan.total, toX, toY, { cloud: plan });
  sim.schedule(plan.takeoff + plan.ride + cfg.landHitAt, cast.token, () => {
    const hitFoe = target.alive ? target : combat.nearest(c, sim.enemies());
    if (hitFoe && Math.hypot(hitFoe.x - c.x, (hitFoe.y - c.y) * 1.4) <= c.range + 85) {
      cmd.dealHeroDamage(sim, hitFoe, cfg.landMult);
      cmd.gainEnergy(sim, 6);
    }
  });
}

export function castWukongSpin(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = WUKONG_TUNING.bienhoa;
  const dur = animDuration(WUKONG_ANIMS.spin);
  st.cooldowns.spin = sim.time + cfg.cooldown;
  st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.dodgeTo);
  const cast = cmd.beginCast(sim, 'spin', dur, c.x, c.y);
  for (const at of cfg.spinHits) {
    sim.schedule(at, cast.token, () => {
      for (const e of sim.enemies()) {
        if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.radius) cmd.dealHeroDamage(sim, e, cfg.spinMult);
      }
    });
  }
  sim.schedule(cfg.slamAt, cast.token, () => {
    for (const e of sim.enemies()) {
      if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.slamRadius) cmd.dealHeroDamage(sim, e, cfg.slamMult);
    }
    cmd.gainEnergy(sim, 8);
  });
}

export function spawnWukongClones(sim: DefenseSim, count: number, lifeMs: number): void {
  const c = sim.commander!;
  const cl = WUKONG_TUNING.clone;
  for (let i = 0; i < count; i++) {
    const offY = (i - (count - 1) / 2) * 38;
    sim.clones.push({
      id: ++sim.seq,
      x: Math.max(FIELD.gateX + 20, c.x - 24 + (i % 2) * 32),
      y: Math.max(FIELD.laneTop + 8, Math.min(FIELD.laneBottom - 8, c.y + offY)),
      facing: c.facing,
      atk: Math.max(1, Math.round(cmd.commanderAtk(sim) * cl.atkPct)),
      range: cl.range,
      speed: cl.moveSpeed * COMMANDER.speedMult,
      cooldownMs: cl.attackInterval,
      windupMs: WUKONG_TUNING.basic.hitAt,
      actionMs: Math.min(540, cl.attackInterval),
      born: sim.time,
      expireAt: sim.time + lifeMs,
      next: sim.time + 150 + i * 90,
      impact: 0,
      actionStart: -1e9,
      actionEnd: 0,
      target: -1,
      moving: false,
    });
  }
}

export function castWukongClone(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = WUKONG_TUNING.phanthan;
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'clone', animDuration(WUKONG_ANIMS.clone), c.x, c.y);
  sim.schedule(cfg.spawnAt, cast.token, () => spawnWukongClones(sim, cfg.count, cfg.life));
}

export function castWukongHavoc(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = WUKONG_TUNING.dainao;
  const dur = animDuration(WUKONG_ANIMS.havoc);
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + dur);
  const cast = cmd.beginCast(sim, 'havoc', dur, c.x, c.y);
  sim.schedule(cfg.spawnAt, cast.token, () => spawnWukongClones(sim, cfg.count, cfg.life));
  sim.schedule(cfg.hitAt, cast.token, () => {
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'havocSlam', x: c.x + c.facing * 260, y: LANE_MID, facing: c.facing });
    for (const e of sim.enemies()) {
      cmd.dealHeroDamage(sim, e, cfg.mult);
      e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + 1200);
    }
    siegeMode.splashEnemyStructures(sim, c.x - 160, c.x + 420, cfg.mult);
  });
}

export function tickClones(sim: DefenseSim, dt: number): void {
  for (let i = sim.clones.length - 1; i >= 0; i--) {
    const cl = sim.clones[i];
    if (sim.time >= cl.expireAt) {
      sim.clones.splice(i, 1);
      continue;
    }
    cl.moving = false;
    if (cl.impact && sim.time >= cl.impact) {
      cl.impact = 0;
      if (cl.target === BASTION_TARGET || cl.target === ENEMY_CASTLE_TARGET) {
        siegeMode.damageEnemyStructure(sim, cl.target, cl.atk);
        continue;
      }
      const tgt = sim.unit(cl.target);
      if (tgt && tgt.alive) {
        const dealt = combat.damageUnit(sim, tgt, cl.atk);
        sim.events.push({
          type: 'hit',
          t: sim.time,
          attacker: sim.commander?.id ?? cl.id,
          target: tgt.id,
          damage: dealt,
          fromX: cl.x,
          fromY: cl.y,
          x: tgt.x,
          y: tgt.y,
          kind: COMMANDER_KIND,
          hits: [{ x: tgt.x, y: tgt.y }],
        });
      }
      continue;
    }
    if (sim.time < cl.actionEnd) continue;
    const limit = sim.commanderReachX() + 180;
    const foes = sim.enemies().filter((e) => e.x <= limit);
    const tgt = foes.sort((a, b) => Math.hypot(a.x - cl.x, a.y - cl.y) - Math.hypot(b.x - cl.x, b.y - cl.y))[0];
    if (!tgt) {
      const laneSt = sim.lane ? laneMode.laneStructureInReach(sim, cl.x, cl.range) : null;
      if (laneSt) {
        // Trận đường thẳng: phân thân đứng sát Trụ Hộ Thành hoặc cổng nhà chính địch thì đánh luôn.
        cl.facing = laneSt.x >= cl.x ? 1 : -1;
        if (sim.time >= cl.next) {
          cl.target = laneSt.id;
          cl.actionStart = sim.time;
          cl.impact = sim.time + cl.windupMs;
          cl.actionEnd = sim.time + cl.actionMs;
          cl.next = sim.time + cl.cooldownMs;
        }
        continue;
      }
      if (sim.mode === 'siege') {
        const sId = sim.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
        const sX = sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX;
        cl.facing = 1;
        if (sX - cl.x <= cl.range + 14) {
          if (sim.time >= cl.next) {
            cl.target = sId;
            cl.actionStart = sim.time;
            cl.impact = sim.time + cl.windupMs;
            cl.actionEnd = sim.time + cl.actionMs;
            cl.next = sim.time + cl.cooldownMs;
          }
        } else {
          const dx = sX - cl.range * 0.8 - cl.x;
          const dy = LANE_MID - cl.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            const r = Math.min(1, (cl.speed * dt) / dist);
            cl.x = Math.max(FIELD.gateX, Math.min(sim.maxUnitX(), cl.x + dx * r));
            cl.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cl.y + dy * r));
            cl.moving = true;
          }
        }
      }
      continue;
    }
    const d = Math.hypot(tgt.x - cl.x, (tgt.y - cl.y) * 1.4);
    if (Math.abs(tgt.x - cl.x) > 2) cl.facing = tgt.x >= cl.x ? 1 : -1;
    if (d <= cl.range) {
      if (sim.time >= cl.next) {
        cl.target = tgt.id;
        cl.actionStart = sim.time;
        cl.impact = sim.time + cl.windupMs;
        cl.actionEnd = sim.time + cl.actionMs;
        cl.next = sim.time + cl.cooldownMs;
      }
    } else {
      const goalX = tgt.x - Math.min(cl.range * 0.8, cl.range - 8);
      const dx = goalX - cl.x;
      const dy = tgt.y - cl.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const r = Math.min(1, (cl.speed * dt) / dist);
        cl.x = Math.max(FIELD.gateX, Math.min(sim.maxUnitX(), cl.x + dx * r));
        cl.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cl.y + dy * r));
        cl.moving = true;
      }
    }
  }
}

export const defenseKit: DefenseHeroKit = {
  ultimate: { skillId: 'phanthan', cost: () => WUKONG_TUNING.phanthan.cost, cast: (sim) => castWukongClone(sim) },
  transform: {
    skillId: 'dainao',
    check: (_sim, st) => (st.energy < WUKONG_TUNING.dainao.cost ? { ok: false, reason: 'Cần 100 năng lượng' } : { ok: true }),
    cast: (sim) => castWukongHavoc(sim),
  },
  // Hỏa Nhãn Kim Tinh: mọi quái Bảo vệ thành đều là quái Bóng tối nên được cộng sát thương, kèm chí mạng riêng.
  crit(sim, _st, hit) {
    if (!sim.hasCommanderSkill('hoanhan')) return false;
    hit.raw *= 1 + WUKONG_TUNING.hoanhan.illusionBonus;
    if (!hit.crit && sim.heroRand() < WUKONG_TUNING.hoanhan.critChance) {
      hit.crit = true;
      hit.raw *= WUKONG_TUNING.hoanhan.critMult;
    }
    return true;
  },
  // Kỹ năng tự động vốn có: Cân Đẩu Vân khi đích ở xa, Thất Thập Nhị Biến khi đích ở gần.
  approach(sim, st, _u, target, d) {
    if (sim.hasCommanderSkill('candau') && d > WUKONG_TUNING.candau.minDistance && sim.time >= st.cooldowns.cloud) {
      castWukongCloud(sim, target);
      return true;
    }
    if (sim.hasCommanderSkill('bienhoa') && d <= WUKONG_TUNING.bienhoa.radius && sim.time >= st.cooldowns.spin) {
      castWukongSpin(sim);
      return true;
    }
    return false;
  },
  autoThink(sim, { st }) {
    if (sim.canTransform().ok) sim.requestTransform();
    else if ((!sim.hasCommanderSkill('dainao') || st.energy < 78) && !sim.clones.length && sim.canUltimate().ok) {
      sim.requestUltimate();
    }
  },
  onSwapOut(sim) {
    sim.clones.length = 0;
  },
  subAssist(_sim, a, foes, _primary, hitFoe) {
    for (const e of foes) {
      if (Math.hypot(e.x - a.x, (e.y - a.y) * 1.3) <= 190) hitFoe(e, 1.95);
    }
    return true;
  },
};
