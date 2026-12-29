import { SUN, sunPower } from '../../../config/nhatthuc';
import type { BattleSim } from '../../BattleSim';
import * as combat from '../../arena/combat';
import type { Unit } from '../../arena/types';
import { aim, announce, fitX, fitY, gain, inCircle, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

function basic(sim: BattleSim, h: Unit, target: Unit) {
  const a = sim.beginAction(h, 'nhatthucBasic', SUN.basic.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + SUN.basic.hitAt, a.token, () => {
    const foe = combat.resolveTarget(sim, h, a);
    if (foe) combat.dealDamage(sim, h, foe, SUN.basic.mult, 'nhatthucBasic');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
  });
}

function cast(sim: BattleSim, slot: 1 | 2 | 3) {
  const h = sim.hero, e = aim(sim), s = SUN.skills[slot - 1];
  const target = e && sim.dist(h, e) <= s.range + sim.bodyExtra(h, e) ? e : null;
  const dash = slot === 1;
  const x = slot === 2 ? h.x : fitX(target ? target.x - (dash ? h.facing * (56 + sim.bodyExtra(h, target)) : 0) : h.x + h.facing * 240);
  const y = fitY(slot === 2 ? h.y : target?.y ?? h.y);
  h.cooldowns[slot === 3 ? 'ultimate' : slot === 2 ? 'skill2' : 'skill1'] = sim.time + s.cooldown;
  if (slot === 3) h.energy = Math.max(0, h.energy - SUN.cost);
  const kind = `nhatthucSkill${slot}` as const;
  const a = sim.beginAction(h, kind, s.duration, target?.id);
  h.nextAttack = a.end + 40;
  if (dash) {
    a.dash = { fromX: h.x, fromY: h.y, toX: x, toY: y, startOffset: 80, endOffset: 330 };
    h.dodgeFrom = sim.time;
    h.dodgeUntil = sim.time + s.at;
  }
  announce(sim, h, 'nhatthuc', slot, x, y);
  for (let i = 0; i < s.hits; i++) {
    sim.schedule(a.start + s.at + i * s.gap, a.token, () => {
      const foes = inCircle(sim, h, slot === 3 ? { x, y } : h, s.radius);
      for (const foe of foes) {
        const dealt = combat.dealDamage(sim, h, foe, s.mult, kind);
        if (dealt && s.stun && i === s.hits - 1) stun(sim, foe, s.stun);
      }
      if (foes.length && slot !== 3) gain(h, dash ? 10 : 3);
    });
  }
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => basic(sim, h, t), () => cast(sim, 1), () => cast(sim, 2), () => cast(sim, 3)),
  autoThink(sim, _h, d) {
    if (d <= SUN.skills[2].range && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= SUN.skills[1].range && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= SUN.skills[0].range && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  autoShield(sim, h) {
    if (sim.can(h.level, 'nhatgiap')) combat.raiseShield(sim, h, SUN.guard);
  },
  attackMods(_sim, _ctx, h, foe, _kind, hit) {
    hit.raw *= sunPower(h.level, h.hp / h.maxHp, foe.hp / foe.maxHp);
  },
};
