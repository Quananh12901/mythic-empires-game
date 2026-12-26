/** Nhai Tí ở Bảo vệ thành, Công thành và trên sân làng. */
import type { DefenseSim } from '../../DefenseSim';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { DefenseUnit } from '../../defense/types';
import { LIENANH_MS, NHAITI_TUNING as T, tatbaoMult } from '../../../config/nhaiti';
import { aim, cue, fitX, fitY, span } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

type Spot = { x: number; y: number };

/** Chỗ hiện ra bên kia đích theo hướng `dir`; quá giới hạn sân thì đứng lại bên này. */
function pastOf(sim: DefenseSim, e: DefenseUnit, dir: number): Spot {
  const x = e.x + dir * T.anhtap.behind;
  return { x: fitX(sim, x) === x ? x : fitX(sim, e.x - dir * T.anhtap.behind), y: fitY(sim, e.y) };
}

/** Đích ban đầu nếu còn sống, không thì kẻ đứng ngay cạnh. */
function preyNear(sim: DefenseSim, prey: DefenseUnit | undefined, reach: number): DefenseUnit | undefined {
  if (prey?.alive) return prey;
  const c = sim.commander!;
  return sim.enemies().filter((e) => span(c, e) <= reach).sort((p, q) => span(c, p) - span(c, q))[0];
}

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const near = aim(sim);
  const dir = c.facing;
  if (slot === 1) {
    const cfg = T.anhtap;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const prey = near && span(c, near) <= cfg.range ? near : undefined;
    const to = prey ? pastOf(sim, prey, dir) : { x: fitX(sim, c.x + dir * 260), y: c.y };
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, to.x, to.y, { dashStart: cfg.vanishAt, dashEnd: cfg.appearAt }, 1);
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.hitAt);
    sim.schedule(cfg.vanishAt, cast.token, () => {
      if (!prey?.alive) return;
      const p = pastOf(sim, prey, dir);
      cast.toX = p.x;
      cast.toY = p.y;
    });
    sim.schedule(cfg.appearAt, cast.token, () => {
      if (prey?.alive) c.facing = prey.x >= cast.toX ? 1 : -1;
    });
    sim.schedule(cfg.hitAt, cast.token, () => {
      const tgt = preyNear(sim, prey, 150);
      if (!tgt) return;
      cmd.dealHeroDamage(sim, tgt, cfg.mult, { forceCrit: true, slot: 1 });
      cmd.gainEnergy(sim, cfg.energyGain);
      // Hạ được con mồi thì bóng lại sẵn sàng.
      if (tgt.alive) return;
      st.cooldowns.skill1 = sim.time + cfg.killReadyMs;
      cmd.healCommander(sim, c.maxHp * cfg.killHealPct);
    });
  } else if (slot === 2) {
    const cfg = T.lienanh;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill2', LIENANH_MS, c.x, c.y, {}, 2);
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.firstAt + cfg.hops * cfg.gap + 60);
    const cuts = new Map<DefenseUnit, number>();
    for (let i = 0; i < cfg.hops; i++) {
      sim.schedule(cfg.firstAt + i * cfg.gap, cast.token, () => {
        const prey = sim
          .enemies()
          .filter((e) => span(c, e) <= cfg.hopRange)
          .sort((p, q) => (cuts.get(p) ?? 0) - (cuts.get(q) ?? 0) || span(c, p) - span(c, q))[0];
        if (!prey) return;
        if (!cuts.size) cmd.gainEnergy(sim, cfg.energyGain);
        cuts.set(prey, (cuts.get(prey) ?? 0) + 1);
        const way = prey.x >= c.x ? 1 : -1;
        const to = pastOf(sim, prey, way);
        to.y = fitY(sim, prey.y + (i % 2 ? 10 : -10));
        const at = sim.time - cast.start;
        cast.fromX = c.x;
        cast.fromY = c.y;
        cast.toX = to.x;
        cast.toY = to.y;
        cast.dashStart = at;
        cast.dashEnd = at + cfg.hopMs;
        c.facing = way;
        cue(sim, 'nhaiti', 'hop', c, to, i, cfg.hopMs);
        cmd.dealHeroDamage(sim, prey, cfg.mult, { slot: 2 });
      });
    }
  } else {
    const cfg = T.tatbao;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const prey = near && span(c, near) <= cfg.range ? near : undefined;
    const spot = (): Spot => (prey ? { x: fitX(sim, prey.x - dir * cfg.gap), y: fitY(sim, prey.y) } : { x: fitX(sim, c.x + dir * 200), y: c.y });
    const to = spot();
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, to.x, to.y, { dashStart: cfg.leapStart, dashEnd: cfg.leapEnd }, 3);
    c.facing = dir;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.stealthMs);
    sim.schedule(cfg.leapStart, cast.token, () => {
      if (!prey?.alive) return;
      const p = spot();
      cast.toX = p.x;
      cast.toY = p.y;
    });
    sim.schedule(cfg.hitAt, cast.token, () => {
      const tgt = preyNear(sim, prey, 170);
      siegeMode.splashEnemyStructures(sim, c.x - 60, c.x + 180, cfg.mult);
      if (!tgt) return;
      cmd.dealHeroDamage(sim, tgt, tatbaoMult(tgt.hp / tgt.maxHp), { noCrit: true, slot: 3 });
      if (tgt.alive) return;
      cmd.gainEnergy(sim, cfg.refund);
      cmd.healCommander(sim, c.maxHp * cfg.healPct);
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Nhát cắn đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  aspd: (sim, st) => (sim.time < st.hasteUntil ? T.annanh.aspd : 0),
  crit(sim, _st, hit, opts) {
    const chance = T.basic.critChance + (sim.hasCommanderSkill('khatmau') ? T.khatmau.critChance : 0);
    hit.crit = !opts.noCrit && (!!opts.forceCrit || sim.heroRand() < chance);
    if (hit.crit) hit.raw *= T.basic.critMult;
    return true;
  },
  beforeHit(sim, _st, foe, hit) {
    if (foe.grudgeUntil !== undefined && sim.time < foe.grudgeUntil && sim.hasCommanderSkill('thuan')) hit.raw *= 1 + T.thuan.bonus;
  },
  // Khát Máu: đòn chí mạng hút máu.
  afterHit(sim, _st, _foe, dealt, crit) {
    if (crit && sim.hasCommanderSkill('khatmau')) cmd.healCommander(sim, dealt * T.khatmau.heal);
  },
  // Thù Ấn: ai đánh trúng Nhai Tí thì bị ghi thù.
  onHurt(sim, _st, attacker) {
    if (!sim.hasCommanderSkill('thuan')) return;
    const fresh = attacker.grudgeUntil === undefined || sim.time >= attacker.grudgeUntil;
    attacker.grudgeUntil = sim.time + T.thuan.markMs;
    if (fresh) cue(sim, 'nhaiti', 'grudge', attacker, attacker, 0, T.thuan.markMs);
  },
  basicHit: () => T.basic.mult,
  autoThink(sim, { st, near, dist }) {
    const ripe = !!near && (near.hp / near.maxHp <= 0.65 || st.energy >= 90);
    if (dist <= 430 && ripe && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 300 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 400 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Ẩn Nanh: máu thấp thì ẩn vào bóng, mọc khiên, chạy và đánh nhanh.
  autoShield(sim, c, st, ratio) {
    const cfg = T.annanh;
    if (!sim.hasCommanderSkill('annanh') || ratio > cfg.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, cfg);
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.stealthMs);
    st.hasteUntil = Math.max(st.hasteUntil, sim.time + cfg.hasteMs);
    cue(sim, 'nhaiti', 'veil', c, c, 0, cfg.stealthMs);
    return true;
  },
};
