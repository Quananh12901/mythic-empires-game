/** Hằng Nga ở Bảo vệ thành, Công thành và trên sân làng. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as cmd from '../../defense/commander';
import type { GuardFoe } from '../../defense/types';
import { addWard, applyMark } from '../../../config/counters';
import { HANGNGA_TUNING as T } from '../../../config/hangnga';
import { aim, cue, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

/** Hồi `pct` máu tối đa cho một tướng, tính cả Hương Quế Cung Hằng và Trăng Tròn Viên Mãn. */
function mend(sim: DefenseSim, f: GuardFoe, pct: number): void {
  const low = f.hp / f.maxHp < T.quehoa.lowHp && sim.hasCommanderSkill('quehoa');
  const over = aid.heal(sim, f, f.maxHp * pct * (low ? 1 + T.quehoa.bonus : 1));
  if (over <= 0 || !sim.hasCommanderSkill('trangtron')) return;
  const cap = f.maxHp * T.trangtron.wardCapPct;
  const left = f.wardUntil !== undefined && f.wardUntil > sim.time ? (f.wardHp ?? 0) : 0;
  if (left < cap) addWard(f, Math.min(cap, left + over), sim.time + T.trangtron.wardMs, sim.time);
}

function mendSquad(sim: DefenseSim, pct: number): void {
  for (const f of aid.heroesOf(sim, 'ally')) mend(sim, f, pct);
  aid.healTroops(sim, 'ally', sim.commander!, pct);
}

/** Người yếu máu nhất trong cả tướng lẫn lính. */
function weakest(sim: DefenseSim): GuardFoe | undefined {
  return [...aid.heroesOf(sim, 'ally'), ...sim.army('ally')].sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
}

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = aim(sim);
  if (slot === 1) {
    const cfg = T.trangram;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const at = foe && span(c, foe) <= cfg.range ? { x: foe.x, y: foe.y } : { x: fitX(sim, c.x + c.facing * 250), y: fitY(sim, c.y) };
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, at.x, at.y, { anchored: true }, 1);
    sim.schedule(cfg.hitAt, cast.token, () => {
      const lit = inCircle(sim, at, cfg.radius);
      for (const e of lit) cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
      if (lit.length) cmd.gainEnergy(sim, cfg.energyGain);
      mendSquad(sim, cfg.healPct);
    });
  } else if (slot === 2) {
    const cfg = T.thongoc;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, c.x, c.y, {}, 2);
    cfg.pounds.forEach((at, i) => {
      sim.schedule(at, cast.token, () => {
        mendSquad(sim, cfg.healPct);
        const dusted = inCircle(sim, c, cfg.radius);
        for (const e of dusted) cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 2 });
        if (i === 0 && dusted.length) cmd.gainEnergy(sim, cfg.energyGain);
        if (i < cfg.pounds.length - 1) return;
        for (const f of aid.heroesOf(sim, 'ally')) {
          addWard(f, f.maxHp * cfg.wardPct, sim.time + cfg.wardMs, sim.time);
          cue(sim, 'hangnga', 'veilWard', f, f, f.id, cfg.wardMs);
        }
        for (const f of [...aid.heroesOf(sim, 'ally'), ...sim.army('ally')]) applyMark(f, 'rally', sim.time + cfg.rallyMs);
      });
    });
  } else {
    const cfg = T.linhduoc;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.fallAt + 60);
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x, c.y, {}, 3);
    sim.schedule(cfg.healAt, cast.token, () => {
      mendSquad(sim, cfg.healPct);
      const back = aid.revive(sim, cfg.reviveHpPct);
      if (back) cue(sim, 'hangnga', 'mend', c, back, 1);
    });
    sim.schedule(cfg.waveAt, cast.token, () => {
      for (const e of inCircle(sim, c, cfg.waveRadius)) {
        cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 3 });
        slow(sim, e, cfg.slowMs);
        stun(sim, e, cfg.stunMs);
      }
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Đánh thường: chút ánh trăng bay về người yếu máu nhất.
  basicHit(sim, _st, u, tgt) {
    const weak = weakest(sim);
    if (weak) {
      if (weak !== u && weak.hp < weak.maxHp) cue(sim, 'hangnga', 'mend', tgt, weak);
      mend(sim, weak, T.basic.healPct);
    }
    return T.basic.mult;
  },
  autoThink(sim, { st, dist }) {
    // Giữ linh dược cho lúc có người nguy hoặc đã gục, trừ khi năng lượng sắp tràn.
    const worst = Math.min(...aid.heroesOf(sim, 'ally').map((f) => f.hp / f.maxHp));
    const fallen = sim.allyHeroes.some((a) => !a.alive);
    if ((worst < 0.6 || fallen || (st.energy >= 90 && dist <= 330)) && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 420 && sim.canSkill1().ok) sim.requestSkill1();
    else if (dist <= 330 && sim.canSkill2().ok) sim.requestSkill2();
  },
  // Nghê Thường Vũ Y: khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    if (!sim.hasCommanderSkill('vuy') || ratio > T.vuy.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, T.vuy);
    return true;
  },
};
