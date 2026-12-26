/** Ngưu Ma Vương ở Bảo vệ thành, Công thành và trên sân làng. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { DefenseUnit } from '../../defense/types';
import { NGUU_TUNING as T } from '../../../config/nguumavuong';
import { aim, cue, fitX, giveShield, inCircle, slow, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

const CHARGE_STEP = 32;

const braced = (sim: DefenseSim): boolean => {
  const until = sim.commander!.braceUntil;
  return until !== undefined && sim.time < until;
};

const quakeReady = (sim: DefenseSim): boolean => sim.cmdState!.passiveStacks >= T.binhthien.hits && sim.hasCommanderSkill('binhthien');

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  aim(sim);
  if (slot === 1) {
    const cfg = T.manngu;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const dir = c.facing;
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, fitX(sim, c.x + dir * cfg.dashDist), c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
    const caught = new Set<DefenseUnit>();
    let stopped = false;
    for (let at = cfg.dashStart; at <= cfg.dashEnd; at += CHARGE_STEP) {
      sim.schedule(at, cast.token, () => {
        if (stopped) return;
        for (const e of sim.enemies()) {
          const fwd = (e.x - c.x) * dir;
          if (caught.has(e) || fwd < -26 || fwd > cfg.carryGap + 26 || Math.abs(e.y - c.y) > cfg.corridorHalfY) continue;
          caught.add(e);
          cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
          if (e.alive && sim.isBossUnit(e)) stopped = true;
          if (sim.controllable(e)) stun(sim, e, cfg.dashEnd - at + cfg.stunMs);
        }
        for (const e of caught) {
          const ahead = c.x + dir * cfg.carryGap - e.x;
          if (ahead * dir > 0 && sim.controllable(e)) sim.pushUnit(e, ahead);
        }
        // Húc trúng boss hoặc tướng địch thì dừng ngay trước mặt nó.
        if (stopped) {
          cast.fromX = cast.toX = c.x;
          cast.fromY = cast.toY = c.y;
        }
      });
    }
    sim.schedule(cfg.dashEnd, cast.token, () => {
      if (caught.size) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else if (slot === 2) {
    const cfg = T.binhthienhong;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, c.x, c.y, {}, 2);
    sim.schedule(cfg.hitAt, cast.token, () => {
      c.braceUntil = sim.time + cfg.guardMs;
      const near = inCircle(sim, c, cfg.radius);
      for (const e of near) {
        cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 2 });
        aid.hinder(sim, c, e, { tauntMs: cfg.tauntMs });
      }
      if (near.length) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else {
    const cfg = T.bachnguu;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x, c.y, {}, 3);
    cfg.stomps.forEach((s, i) => {
      const last = i === cfg.stomps.length - 1;
      sim.schedule(s.at, cast.token, () => {
        for (const e of inCircle(sim, c, s.radius)) {
          cmd.dealHeroDamage(sim, e, s.mult, { slot: 3 });
          slow(sim, e, cfg.slowMs);
          if (last) stun(sim, e, cfg.stunMs);
        }
        siegeMode.splashEnemyStructures(sim, c.x - s.radius, c.x + s.radius, s.mult);
        if (last) giveShield(sim, cfg.shieldPct, cfg.shieldMs);
      });
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Ba cú dậm đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  hurtRaw(sim, _st, raw) {
    const c = sim.commander!;
    if (braced(sim)) raw *= 1 - T.binhthienhong.guardCut;
    if (sim.hasCommanderSkill('minhdong')) {
      const m = T.minhdong;
      const near = sim.enemies().filter((e) => !e.struct && !sim.isBuilding(e) && span(c, e) <= m.radius).length;
      raw *= 1 - m.cutPerFoe * Math.min(m.maxFoes, near);
      if (c.hp / c.maxHp < m.lowHp) raw *= 1 - m.lowHpCut;
    }
    return raw;
  },
  onHurt(sim, st, attacker) {
    if (sim.hasCommanderSkill('binhthien')) st.passiveStacks = Math.min(T.binhthien.hits, st.passiveStacks + 1);
    if (!braced(sim)) return;
    sim.schedule(60, 0, () => {
      if (!sim.ended && sim.commander?.alive && attacker.alive) cmd.dealHeroDamage(sim, attacker, T.binhthienhong.thornMult);
    });
  },
  basicHit: (sim) => (quakeReady(sim) ? T.binhthien.mult : T.basic.mult),
  basicSplash(sim, st, u, tgt) {
    const strong = u.strike ? 1.45 : 1;
    if (quakeReady(sim)) {
      // Bình Thiên Đại Thánh: đã chịu đủ đòn, cú côn này nện nứt đất.
      const q = T.binhthien;
      st.passiveStacks = 0;
      cue(sim, 'nguumavuong', 'quake', tgt, tgt, q.radius);
      for (const e of inCircle(sim, tgt, q.radius)) {
        if (e !== tgt) cmd.dealHeroDamage(sim, e, q.mult * strong);
        if (sim.controllable(e)) stun(sim, e, q.stunMs);
      }
      cmd.healCommander(sim, u.maxHp * q.healPct);
      return true;
    }
    for (const e of inCircle(sim, tgt, T.basic.cleaveRadius)) {
      if (e !== tgt && (e.x - u.x) * u.facing > -30) cmd.dealHeroDamage(sim, e, T.basic.mult * T.basic.cleaveMult * strong);
    }
    return true;
  },
  autoThink(sim, { dist }) {
    if (dist <= 250 && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 260 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 330 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Thiết Ngưu Giáp: khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    if (!sim.hasCommanderSkill('thietnguugiap') || ratio > T.thietnguugiap.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, T.thietnguugiap);
    return true;
  },
  onDown(sim) {
    sim.commander!.braceUntil = undefined;
    sim.cmdState!.passiveStacks = 0;
  },
  onSwapOut(sim) {
    sim.commander!.braceUntil = undefined;
  },
};
