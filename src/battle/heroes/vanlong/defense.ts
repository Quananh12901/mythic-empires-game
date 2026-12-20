/** Vân Long ở Bảo vệ thành và Công thành: ba chiêu bấm. */
import type { DefenseSim } from '../../DefenseSim';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { VANLONG_TUNING } from '../../../config/vanlong';

export function castVanlongSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;

  if (slot === 1) {
    const cfg = VANLONG_TUNING.thuylongquyen;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const centerX = foe ? Math.min(c.x + c.facing * cfg.reach, foe.x) : c.x + c.facing * cfg.reach;
    const centerY = foe ? foe.y : c.y;
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, centerX, centerY, {}, 1);
    cast.toX = c.x;
    cast.toY = c.y;
    for (let i = 0; i < cfg.ticks; i++) {
      sim.schedule(cfg.firstTickAt + i * cfg.tickEvery, cast.token, () => {
        let hitAny = false;
        for (const e of sim.enemies()) {
          if (Math.hypot(e.x - centerX, (e.y - centerY) * 1.25) <= cfg.radius + 24) {
            cmd.dealHeroDamage(sim, e, cfg.multPerTick, { isWater: true, gainPearl: i === 0 });
            const dx = centerX - e.x;
            if (Math.abs(dx) > 10) e.x += Math.sign(dx) * Math.min(cfg.pullPx, Math.abs(dx));
            hitAny = true;
          }
        }
        if (i === 0 && hitAny) cmd.gainEnergy(sim, cfg.energyGain);
      });
    }
  } else if (slot === 2) {
    const cfg = VANLONG_TUNING.longchau;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const stacks = st.pearl;
    st.pearl = 0;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, c.x, c.y, {}, 2);
    sim.schedule(cfg.hitAt, cast.token, () => {
      const pool = sim.enemies().filter((e) => Math.hypot(e.x - c.x, e.y - c.y) <= cfg.range + 60);
      if (!pool.length) return;
      let cur = combat.nearest(c, pool)!;
      const hitIds = new Set<number>();
      let mult = cfg.baseMult + cfg.perPearl * stacks;
      for (let k = 0; k < cfg.chainTargets && cur; k++) {
        hitIds.add(cur.id);
        sim.events.push({ type: 'heroFx', t: sim.time, fx: 'bolt', x: cur.x, y: cur.y });
        cmd.dealHeroDamage(sim, cur, mult, { isLightning: true });
        mult *= cfg.chainFalloff;
        const next = sim.enemies()
          .filter((e) => !hitIds.has(e.id) && Math.hypot(e.x - cur.x, e.y - cur.y) <= cfg.chainRadius)
          .sort((a, b) => Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(b.x - cur.x, b.y - cur.y))[0];
        cur = next!;
      }
      cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else {
    const cfg = VANLONG_TUNING.cuuthienloivu;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x, c.y, {}, 3);
    for (let i = 0; i < cfg.strikes; i++) {
      const last = i === cfg.strikes - 1;
      sim.schedule(cfg.firstStrikeAt + i * cfg.strikeEvery, cast.token, () => {
        for (const e of sim.enemies()) {
          sim.events.push({ type: 'heroFx', t: sim.time, fx: 'storm', x: e.x, y: e.y });
          cmd.dealHeroDamage(sim, e, cfg.multPerStrike, { isLightning: true });
          // Đợt sấm cuối làm choáng.
          if (last && e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + cfg.lastStrikeStunMs);
        }
        siegeMode.splashEnemyStructures(sim, 0, sim.fieldWidth, cfg.multPerStrike * 0.65);
      });
    }
  }
}
