/** Chú Cuội ở Bảo vệ thành và Công thành: ba chiêu bấm. */
import type { DefenseSim } from '../../DefenseSim';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { CHUCUOI_TUNING } from '../../../config/chucuoi';
import { FIELD } from '../../../config/defense';

export function castChucuoiSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  const limit = sim.commanderReachX() + 140;

  if (slot === 1) {
    const cfg = CHUCUOI_TUNING.nguyetanh;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    st.hasteUntil = sim.time + cfg.hasteMs;
    st.empoweredUntil = sim.time + cfg.duration + cfg.empoweredMs;
    const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
    sim.schedule(cfg.hitAt, cast.token, () => {
      const minX = Math.min(cast.fromX, cast.toX) - 36;
      const maxX = Math.max(cast.fromX, cast.toX) + 54;
      let hitAny = false;
      for (const e of sim.enemies()) {
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          hitAny = true;
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else if (slot === 2) {
    const cfg = CHUCUOI_TUNING.tramcanhda;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, c.x + c.facing * cfg.fanRange, c.y, {}, 2);
    cast.toX = c.x;
    sim.schedule(cfg.hitAt, cast.token, () => {
      let hitAny = false;
      for (const e of sim.enemies()) {
        const forward = (e.x - c.x) * c.facing;
        if (forward < -20 || forward > cfg.fanRange) continue;
        const u = Math.max(0, forward / cfg.fanRange);
        const halfY = cfg.fanNearHalfY + (cfg.fanFarHalfY - cfg.fanNearHalfY) * u + 20;
        if (Math.abs(e.y - c.y) <= halfY) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          e.slowedUntil = Math.max(e.slowedUntil, sim.time + cfg.slowMs);
          hitAny = true;
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else {
    const cfg = CHUCUOI_TUNING.caydalentrang;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.castDuration);
    const cast = cmd.beginCast(sim, 'skill3', cfg.castDuration, c.x, c.y, {}, 3);
    sim.schedule(cfg.ascendStartAt, cast.token, () => {
      st.moonDomainUntil = sim.time + cfg.domainDuration;
      st.moonTickAt = sim.time + cfg.tickEveryMs;
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'moonDomain', x: c.x, y: c.y, on: true });
      for (const e of sim.enemies()) {
        if (Math.abs(e.x - c.x) <= 520) {
          cmd.dealHeroDamage(sim, e, cfg.openBurstMult);
          e.slowedUntil = Math.max(e.slowedUntil, sim.time + cfg.domainDuration);
        }
      }
    });
  }
}
