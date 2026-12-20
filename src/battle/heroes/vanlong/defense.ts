/** Vân Long ở Bảo vệ thành và Công thành: ba chiêu bấm. */
import type { DefenseSim } from '../../DefenseSim';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { VANLONG_TUNING } from '../../../config/vanlong';
import type { DefenseHeroKit } from '../defenseKit';
import { LANE_MID } from '../../defense/types';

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

export const defenseKit: DefenseHeroKit = {
  castSkill: castVanlongSkill,
  // Cửu Thiên Lôi Vũ đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  // Thần Long Chi Vũ: đòn nước làm ướt, đòn sét đánh mạnh hơn vào quái ướt. Long Châu: đòn thường nạp ngọc.
  beforeHit(sim, st, foe, hit, opts) {
    if (opts.isWater && sim.hasCommanderSkill('thanlongchiuy')) foe.wetUntil = sim.time + VANLONG_TUNING.thanlongchiuy.wetMs;
    if (opts.isLightning && sim.time < foe.wetUntil && sim.hasCommanderSkill('thanlongchiuy')) {
      hit.raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
    }
    if (opts.gainPearl && sim.hasCommanderSkill('longchau')) {
      st.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, st.pearl + 1);
    }
  },
  basicHit(sim, _st, u, tgt) {
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'waterJet', x: u.x, y: u.y, toX: tgt.x, toY: tgt.y, facing: u.facing });
    return VANLONG_TUNING.basic.mult;
  },
  basicHitOpts: { isWater: true, gainPearl: true },
  structureHit(sim, u, x) {
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'waterJet', x: u.x, y: u.y, toX: x, toY: LANE_MID, facing: 1 });
  },
  autoThink(sim, { st, foes, dist }) {
    if (sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= VANLONG_TUNING.longchau.range && (st.pearl >= 2 || foes.length >= 2) && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= VANLONG_TUNING.thuylongquyen.reach + 130 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Vân Long Hộ Thể: khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    if (!sim.hasCommanderSkill('vanlonghothe') || ratio > VANLONG_TUNING.vanlonghothe.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, VANLONG_TUNING.vanlonghothe);
    return true;
  },
  subAssist(sim, _a, foes, primary, hitFoe) {
    const chain = [...foes].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, 3);
    for (const e of chain) {
      e.wetUntil = Math.max(e.wetUntil, sim.time + VANLONG_TUNING.thanlongchiuy.wetMs);
      hitFoe(e, 1.9);
    }
    return true;
  },
};
