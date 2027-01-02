/** Tôn Ngộ Không ở Bảo vệ thành và Công thành: Cân Đẩu Vân, Biến Hoá xoay gậy, phân thân, Đại Náo. */
import type { DefenseSim } from '../../DefenseSim';
import * as laneMode from '../../defense/lane';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../../../config/wukong';
import { cloudPlan } from '../../../heroes/wukongArt';
import { COMMANDER, COMMANDER_KIND, FIELD, SIEGE_FIELD } from '../../../config/defense';
import { formMods } from '../../../config/allyKit';
import { rallyDamage } from '../../../config/counters';
import * as guards from '../../defense/guards';
import { BASTION_TARGET, ENEMY_CASTLE_TARGET, type DefenseClone, type DefenseUnit, type GuardFoe, LANE_MID } from '../../defense/types';
import type { DefenseHeroKit } from '../defenseKit';

export function castWukongCloud(sim: DefenseSim, target: DefenseUnit): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = WUKONG_TUNING.candau;
  st.cooldowns.cloud = sim.time + cfg.cooldown;
  const toX = Math.max(FIELD.gateX + 30, Math.min(sim.commanderReachX() + 90, target.x - 64));
  const toY = Math.max(sim.laneTop, Math.min(sim.laneBottom, target.y));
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

/** Thả phân thân quanh `by`: tướng đang cầm, hoặc Ngộ Không đang làm Phó tướng hay tướng địch. Phân thân phe địch nằm ở danh sách riêng. */
export function spawnWukongClones(sim: DefenseSim, count: number, lifeMs: number, by: GuardFoe = sim.commander!): void {
  const c = by;
  const cl = WUKONG_TUNING.clone;
  const foe = 'kind' in by && !!by.guard;
  const force = by === sim.commander ? cmd.commanderAtk(sim) : by.atk * formMods('kind' in by ? { ...by.guard!, hp: by.hp, maxHp: by.maxHp } : by, sim.time).atk * rallyDamage(by, sim.time);
  for (let i = 0; i < count; i++) {
    const offY = (i - (count - 1) / 2) * 38;
    (foe ? sim.foeClones : sim.clones).push({
      id: ++sim.seq,
      ownerId: by === sim.commander ? undefined : by.id,
      level: by.level,
      x: Math.max(FIELD.gateX + 20, c.x - 24 + (i % 2) * 32),
      y: Math.max(sim.laneTop + 8, Math.min(sim.laneBottom - 8, c.y + offY)),
      facing: c.facing,
      atk: Math.max(1, Math.round(force * cl.atkPct)),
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
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'havocSlam', x: c.x + c.facing * 260, y: sim.groundY(c.y), facing: c.facing });
    for (const e of sim.enemies()) {
      cmd.dealHeroDamage(sim, e, cfg.mult);
      e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + 1200);
    }
    siegeMode.splashEnemyStructures(sim, c.x - 160, c.x + 420, cfg.mult);
  });
}

/** Góc đứng của từng phân thân quanh mục tiêu, tính từ phía phe mình: con đầu chặn sau lưng, hai con kẹp hai bên, rồi tới các góc còn lại. */
const RING = [Math.PI, 0.9, -0.9, 2.2, -2.2, 0] as const;

/**
 * Tới lượt và vừa tầm thì đánh. Chưa tới lượt thì chạy về góc của mình quanh mục tiêu, để cả bọn vây địch chứ không đứng chồng lên nhau.
 * `settled`: nhịp trước đang đứng yên, chỉ chạy tiếp khi lệch góc khá xa, để không giẫm chân tại chỗ.
 */
function harry(sim: DefenseSim, cl: DefenseClone, tgt: GuardFoe, owner: GuardFoe, settled: boolean, dt: number): void {
  if (Math.abs(tgt.x - cl.x) > 2) cl.facing = tgt.x >= cl.x ? 1 : -1;
  const reach = cl.range + sim.bulkReach(owner, tgt);
  const near = Math.hypot(tgt.x - cl.x, (tgt.y - cl.y) * 1.4) <= reach;
  if (near && sim.time >= cl.next) {
    swingClone(sim, cl, tgt.id);
    return;
  }
  const angle = RING[cl.id % RING.length];
  const side = 'kind' in owner && owner.guard ? 1 : -1;
  const dx = tgt.x + side * Math.cos(angle) * reach * 0.8 - cl.x;
  const dy = tgt.y + (Math.sin(angle) * reach * 0.8) / 1.4 - cl.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= (near && settled ? 26 : 6)) return;
  const r = Math.min(1, (cl.speed * dt) / dist);
  cl.x = Math.max(FIELD.gateX, Math.min(sim.maxUnitX(), cl.x + dx * r));
  cl.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, cl.y + dy * r));
  cl.moving = true;
}

/** Người đang đánh dở mà còn ở gần thì đánh tiếp, không thì đổi sang người gần nhất. */
function cloneTarget<T extends GuardFoe>(cl: DefenseClone, foes: readonly T[]): T | undefined {
  const far = (f: T): number => Math.hypot(f.x - cl.x, (f.y - cl.y) * 1.4);
  const last = foes.find((f) => f.id === cl.target);
  return last && far(last) <= cl.range * 1.6 ? last : foes.reduce<T | undefined>((best, f) => (!best || far(f) < far(best) ? f : best), undefined);
}

export function tickClones(sim: DefenseSim, dt: number): void {
  for (let i = sim.clones.length - 1; i >= 0; i--) {
    // Phân thân trước vừa ra đòn kết thúc trận thì danh sách đã bị xóa.
    if (sim.ended) return;
    const cl = sim.clones[i];
    if (sim.time >= cl.expireAt) {
      sim.clones.splice(i, 1);
      continue;
    }
    const settled = !cl.moving;
    cl.moving = false;
    sim.lookFrom(cl);
    if (cl.impact && sim.time >= cl.impact) {
      cl.impact = 0;
      if (cl.target === BASTION_TARGET || cl.target === ENEMY_CASTLE_TARGET) {
        siegeMode.damageEnemyStructure(sim, cl.target, cl.atk);
        continue;
      }
      const tgt = sim.unit(cl.target);
      if (tgt && tgt.alive) {
        const dealt = combat.damageUnit(sim, tgt, cl.atk);
        if (cl.ownerId !== undefined) sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: cl.ownerId, heroId: 'wukong', fromX: cl.x, fromY: cl.y, x: tgt.x, y: tgt.y, damage: dealt });
        else sim.events.push({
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
    const tgt = cloneTarget(cl, sim.enemies().filter((e) => e.x <= limit));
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
            cl.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, cl.y + dy * r));
            cl.moving = true;
          }
        }
      }
      continue;
    }
    const owner = cl.ownerId === undefined ? sim.commander : sim.allyHeroes.find((a) => a.id === cl.ownerId);
    if (owner) harry(sim, cl, tgt, owner, settled, dt);
  }
}

/** Phân thân của Ngộ Không phe địch: chạy tới người gần nhất rồi đánh, hết giờ thì tan. */
export function tickFoeClones(sim: DefenseSim, dt: number): void {
  const list = sim.foeClones;
  for (let i = list.length - 1; i >= 0; i--) {
    if (sim.ended) return;
    const cl = list[i];
    const owner = sim.units.find((u) => u.id === cl.ownerId && u.alive);
    if (!owner || sim.time >= cl.expireAt) {
      list.splice(i, 1);
      continue;
    }
    const settled = !cl.moving;
    cl.moving = false;
    const foes = guards.guardFoes(sim).filter((f) => f.alive);
    if (cl.impact && sim.time >= cl.impact) {
      cl.impact = 0;
      const tgt = foes.find((f) => f.id === cl.target);
      if (!tgt) continue;
      const damage = guards.hurtGuardFoe(sim, tgt, cl.atk, owner);
      sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: owner.id, heroId: 'wukong', fromX: cl.x, fromY: cl.y, x: tgt.x, y: tgt.y, damage });
      continue;
    }
    if (sim.time < cl.actionEnd) continue;
    const tgt = cloneTarget(cl, foes);
    if (tgt) harry(sim, cl, tgt, owner, settled, dt);
  }
}

function swingClone(sim: DefenseSim, cl: DefenseClone, target: number): void {
  cl.target = target;
  cl.actionStart = sim.time;
  cl.impact = sim.time + cl.windupMs;
  cl.actionEnd = sim.time + cl.actionMs;
  cl.next = sim.time + cl.cooldownMs;
}

/** Ngộ Không vừa thả phân thân rời sân hoặc đổi vai: phân thân của riêng người đó tan. */
export function dropClonesOf(sim: DefenseSim, ownerId: number | undefined): void {
  for (let i = sim.clones.length - 1; i >= 0; i--) if (sim.clones[i].ownerId === ownerId) sim.clones.splice(i, 1);
}

export const defenseKit: DefenseHeroKit = {
  quick: ['cloud', 'spin'],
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
    else if ((!sim.hasCommanderSkill('dainao') || st.energy < 78) && !sim.clones.some((c) => c.ownerId === undefined) && sim.canUltimate().ok) {
      sim.requestUltimate();
    }
  },
  onSwapOut(sim) {
    dropClonesOf(sim, undefined);
  },
  onBecameCommander(sim, sub) {
    dropClonesOf(sim, sub.id);
  },
  onSideDown(sim, side) {
    if (side === 'ally') for (const a of sim.allyHeroes) if (a.heroId === 'wukong' && !a.alive) dropClonesOf(sim, a.id);
  },
};
