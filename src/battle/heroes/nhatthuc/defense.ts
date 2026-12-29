import { SUN, sunPower } from '../../../config/nhatthuc';
import * as cmd from '../../defense/commander';
import { aim, fitX, fitY, inCircle, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

export const defenseKit: DefenseHeroKit = {
  basicHit: () => SUN.basic.mult,
  beforeHit(sim, _st, foe, hit) {
    const c = sim.commander!;
    hit.raw *= sunPower(c.level, c.hp / c.maxHp, foe.hp / foe.maxHp);
  },
  autoShield(sim, c, st, ratio) {
    if (ratio > SUN.guard.hpThreshold || !sim.hasCommanderSkill('nhatgiap')) return false;
    cmd.raiseAutoShield(sim, c, st, SUN.guard);
    return true;
  },
  castSkill(sim, slot) {
    const c = sim.commander!, st = sim.cmdState!, s = SUN.skills[slot - 1];
    const e = aim(sim);
    const target = e && span(c, e) <= s.range ? e : null;
    const dash = slot === 1;
    const x = slot === 2 ? c.x : fitX(sim, target ? target.x - (dash ? c.facing * 56 : 0) : c.x + c.facing * 240);
    const y = fitY(sim, slot === 2 ? c.y : target?.y ?? c.y);
    const key = dash ? 'skill1' : slot === 2 ? 'skill2' : 'skill3';
    st.cooldowns[slot === 3 ? 'ultimate' : slot === 2 ? 'skill2' : 'skill1'] = sim.time + s.cooldown;
    if (slot === 3) st.energy = Math.max(0, st.energy - SUN.cost);
    if (dash) st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + s.at);
    const cast = cmd.beginCast(sim, key, s.duration, x, y, dash ? { dashStart: 80, dashEnd: 330 } : {}, slot);
    for (let i = 0; i < s.hits; i++) {
      sim.schedule(s.at + i * s.gap, cast.token, () => {
        const foes = inCircle(sim, slot === 3 ? { x, y } : c, s.radius);
        for (const foe of foes) {
          const dealt = cmd.dealHeroDamage(sim, foe, s.mult, { slot });
          if (dealt && s.stun && i === s.hits - 1) stun(sim, foe, s.stun);
        }
        if (foes.length && slot !== 3) cmd.gainEnergy(sim, dash ? 10 : 3);
      });
    }
  },
  autoThink(sim, { dist }) {
    if (dist <= SUN.skills[2].range && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= SUN.skills[1].range && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= SUN.skills[0].range && sim.canSkill1().ok) sim.requestSkill1();
  },
};
