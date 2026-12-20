/** Lữ Bố ở Bảo vệ thành và Công thành: ba chiêu bấm. */
import type { DefenseSim } from '../../DefenseSim';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { LUBU_TUNING } from '../../../config/lubu';
import { FIELD } from '../../../config/defense';
import { triAutoThink, type DefenseHeroKit } from '../defenseKit';

export function castLubuSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  const limit = sim.commanderReachX() + 140;

  if (slot === 1) {
    const cfg = LUBU_TUNING.xichtho;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
    sim.schedule(cfg.hitAt, cast.token, () => {
      const minX = Math.min(cast.fromX, cast.toX) - 36;
      const maxX = Math.max(cast.fromX, cast.toX) + 56;
      let hitAny = false;
      for (const e of sim.enemies()) {
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          e.x = Math.min(sim.maxUnitX(), e.x + c.facing * cfg.knockbackPx);
          hitAny = true;
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else if (slot === 2) {
    const cfg = LUBU_TUNING.bavuong;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const endX = c.x + c.facing * cfg.waveRange;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, endX, c.y, {}, 2);
    // Giữ Lữ Bố đứng trụ tại chỗ khi vung kích
    cast.toX = c.x;
    sim.schedule(cfg.hitAt, cast.token, () => {
      let hitAny = false;
      for (const e of sim.enemies()) {
        const forward = (e.x - c.x) * c.facing;
        if (forward >= -24 && forward <= cfg.waveRange && Math.abs(e.y - c.y) <= cfg.waveHalfY + 24) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          e.burnUntil = sim.time + cfg.burnDuration;
          e.burnTickAt = sim.time + cfg.burnTickMs;
          e.burnDmg = Math.max(1, Math.round(cmd.commanderAtk(sim) * cfg.burnMultPerTick));
          hitAny = true;
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else {
    const cfg = LUBU_TUNING.mathan;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.slamAt + 80);
    const tgt = foe ?? sim.enemies()[0];
    const toX = tgt ? Math.max(FIELD.gateX + 30, Math.min(limit, c.x + Math.sign(tgt.x - c.x) * Math.min(cfg.maxLeapDist, Math.abs(tgt.x - c.x)))) : c.x;
    const toY = tgt ? Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, tgt.y)) : c.y;
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, toX, toY, { dashStart: cfg.chargeEnd, dashEnd: cfg.slamAt }, 3);
    sim.schedule(cfg.slamAt, cast.token, () => {
      for (const e of sim.enemies()) {
        if (Math.hypot(e.x - toX, (e.y - toY) * 1.25) <= cfg.radius) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + cfg.stunMs);
        }
      }
      siegeMode.splashEnemyStructures(sim, toX - cfg.radius, toX + cfg.radius, cfg.mult);
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill: castLubuSkill,
  // Sát Thần Chiến Ý: mỗi tầng hạ quái cộng công.
  atk: (sim, st, atk) => (st.killStacks > 0 && sim.hasCommanderSkill('satthan') ? atk * (1 + st.killStacks * LUBU_TUNING.satthan.atkPerStack) : atk),
  // Vô Song: xuyên giáp, đánh mạnh hơn vào quái đang cháy hoặc choáng.
  beforeHit(sim, _st, foe, hit) {
    if (!sim.hasCommanderSkill('vosong')) return;
    hit.effDef *= 1 - LUBU_TUNING.vosong.armorIgnore;
    if (sim.time < foe.burnUntil || sim.time < foe.stunnedUntil) hit.raw *= 1 + LUBU_TUNING.vosong.debuffBonus;
  },
  // Sát Thần Chiến Ý: hạ một quái thì hồi năng lượng và cộng một tầng công.
  afterHit(sim, st, foe) {
    if (foe.alive || !sim.hasCommanderSkill('satthan')) return;
    const cfg = LUBU_TUNING.satthan;
    cmd.gainEnergy(sim, cfg.energyPerKill);
    st.killStacks = Math.min(cfg.maxStacks, st.killStacks + 1);
  },
  basicHit: () => LUBU_TUNING.basic.mult,
  autoThink: (sim, { dist }) => triAutoThink(sim, dist),
  // Chiến Thần Bất Diệt: khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    if (!sim.hasCommanderSkill('chienthan') || ratio > LUBU_TUNING.chienthan.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, LUBU_TUNING.chienthan);
    return true;
  },
  subAssist(sim, a, foes, _primary, hitFoe) {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 410 && Math.abs(e.y - a.y) <= 110) {
        e.burnUntil = sim.time + 3000;
        e.burnTickAt = sim.time + 1000;
        e.burnDmg = Math.max(1, Math.round(a.atk * 0.35));
        hitFoe(e, 2.0);
      }
    }
    return true;
  },
};
