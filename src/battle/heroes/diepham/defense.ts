/** Diệp Phàm ở Bảo vệ thành và Công thành: ba chiêu bấm và dạng Thánh Thể. */
import type { DefenseSim } from '../../DefenseSim';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { DIEPHAM_TUNING } from '../../../config/diepham';
import { FIELD } from '../../../config/defense';
import { LANE_MID } from '../../defense/types';
import type { DefenseHeroKit } from '../defenseKit';

export function castDiephamSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  const limit = sim.commanderReachX() + 150;

  if (slot === 3) {
    const cfg = DIEPHAM_TUNING.hienhoa;
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    if (st.saint) {
      const cast = cmd.beginCast(sim, 'saint3', cfg.revertDuration, c.x, c.y, {}, 3);
      sim.schedule(cfg.revertDuration - 40, cast.token, () => {
        st.saint = false;
        sim.events.push({ type: 'heroFx', t: sim.time, fx: 'saint', x: c.x, y: c.y, on: false });
      });
      return;
    }
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.castDuration);
    const cast = cmd.beginCast(sim, 'skill3', cfg.castDuration, c.x, c.y, {}, 3);
    sim.schedule(cfg.burstAt, cast.token, () => {
      st.saint = true;
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'saint', x: c.x, y: c.y, on: true });
      for (const e of sim.enemies()) {
        if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.burstRadius) {
          cmd.dealHeroDamage(sim, e, cfg.burstMult);
          e.x = Math.min(sim.maxUnitX(), e.x + c.facing * cfg.knockbackPx);
        }
      }
    });
    return;
  }

  if (st.saint && slot === 1) {
    const cfg = DIEPHAM_TUNING.thanhhu;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    st.dashRecastUntil = 0;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.landAt + 60);
    // Tìm cụm đông quái nhất trong tầm nhảy
    const candidates = sim.enemies().filter((e) => Math.abs(e.x - c.x) <= cfg.reach && e.x <= limit);
    let best = foe;
    let bestScore = -1;
    for (const cand of candidates) {
      const cnt = candidates.filter((o) => Math.hypot(o.x - cand.x, o.y - cand.y) <= cfg.clusterRadius).length;
      if (cnt > bestScore) {
        bestScore = cnt;
        best = cand;
      }
    }
    const toX = best ? Math.max(FIELD.gateX + 30, Math.min(limit, best.x)) : c.x;
    const toY = best ? Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, best.y)) : c.y;
    const cast = cmd.beginCast(sim, 'saint1', cfg.duration, toX, toY, { dashStart: cfg.jumpAt, dashEnd: cfg.landAt }, 1);
    sim.schedule(cfg.landAt, cast.token, () => {
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'crater', x: toX, y: toY, facing: c.facing });
      for (const e of sim.enemies()) {
        if (Math.hypot(e.x - toX, (e.y - toY) * 1.25) <= cfg.radius) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + cfg.stunMs);
        }
      }
    });
    return;
  }

  if (st.saint && slot === 2) {
    const cfg = DIEPHAM_TUNING.quyenlam;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const totalDur = cfg.firstImpact + (cfg.fists - 1) * cfg.interval + 180;
    const cast = cmd.beginCast(sim, 'saint2', totalDur, c.x, c.y, {}, 2);
    for (let i = 0; i < cfg.fists; i++) {
      const impactAt = cfg.firstImpact + i * cfg.interval;
      const launchAt = Math.max(0, impactAt - cfg.flyMs);
      sim.schedule(launchAt, cast.token, () => {
        const pool = sim.enemies().filter((e) => Math.abs(e.x - c.x) <= cfg.range + 120);
        const pick = pool.length ? pool[i % pool.length] : null;
        const tx = pick ? pick.x : c.x + c.facing * (180 + (i % 3) * 80);
        const ty = pick ? pick.y : LANE_MID + ((i % 3) - 1) * 40;
        sim.events.push({ type: 'heroFx', t: sim.time, fx: 'fist', x: tx, y: ty, toX: c.x, toY: c.y, facing: c.facing, delay: 0 });
        sim.schedule(cfg.flyMs, cast.token, () => {
          for (const e of sim.enemies()) {
            if (Math.hypot(e.x - tx, (e.y - ty) * 1.25) <= cfg.radius) cmd.dealHeroDamage(sim, e, cfg.mult);
          }
        });
      });
    }
    return;
  }

  if (slot === 1) {
    const cfg = DIEPHAM_TUNING.hanhtubi;
    if (sim.time < st.dashRecastUntil) {
      // Lướt lần hai: hết lượt, chờ hồi chiêu tính từ lần lướt đầu.
      st.dashRecastUntil = 0;
      st.cooldowns.skill1 = Math.max(sim.time + cfg.duration, st.dashCdEnd);
    } else {
      // Lướt lần đầu: được bấm lại trong recastMs sau khi lướt xong.
      st.dashCdEnd = sim.time + cfg.cooldown;
      st.dashRecastUntil = sim.time + cfg.duration + cfg.recastMs;
      st.cooldowns.skill1 = sim.time + cfg.duration;
    }
    const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
    sim.schedule(cfg.hitAt, cast.token, () => {
      const minX = Math.min(cast.fromX, cast.toX) - 34;
      const maxX = Math.max(cast.fromX, cast.toX) + 52;
      let hitAny = false;
      for (const e of sim.enemies()) {
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
          cmd.dealHeroDamage(sim, e, cfg.mult);
          hitAny = true;
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else {
    const cfg = DIEPHAM_TUNING.lucdao;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const endX = c.x + c.facing * cfg.range;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, endX, c.y, {}, 2);
    cast.toX = c.x;
    cfg.punchTimes.forEach((at, idx) => {
      const isLast = idx === cfg.punchTimes.length - 1;
      sim.schedule(at, cast.token, () => {
        let hitAny = false;
        for (const e of sim.enemies()) {
          const forward = (e.x - c.x) * c.facing;
          if (forward >= -20 && forward <= cfg.range && Math.abs(e.y - c.y) <= (isLast ? cfg.finalRadius : cfg.halfY + 24)) {
            cmd.dealHeroDamage(sim, e, isLast ? cfg.finalMult : cfg.smallMult);
            if (isLast) {
              e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + cfg.stunMs);
              e.x = Math.min(sim.maxUnitX(), e.x + c.facing * cfg.launchPx);
            }
            hitAny = true;
          }
        }
        if (isLast && hitAny) cmd.gainEnergy(sim, cfg.energyGain);
      });
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill: castDiephamSkill,
  // Diệp Phàm không trừ năng lượng một lần mà tốn dần mỗi giây khi biến hình.
  skill3Energy: (st) =>
    !st.saint && st.energy < DIEPHAM_TUNING.hienhoa.minEnergy ? { ok: false, reason: 'Chưa đủ năng lượng' } : { ok: true },
  // Khí Huyết: hút máu khi máu thấp.
  lifesteal: (sim, c) =>
    sim.hasCommanderSkill('khihuyet') && c.hp / c.maxHp < DIEPHAM_TUNING.khihuyet.hpThreshold ? DIEPHAM_TUNING.khihuyet.lifesteal : 0,
  basicHit(sim, _st, u, tgt) {
    const step = (u.swings - 1) % 3;
    if (step === 2) tgt.x = Math.min(sim.maxUnitX(), tgt.x + u.facing * DIEPHAM_TUNING.basic.knockbackPx);
    return DIEPHAM_TUNING.basic.mults[step];
  },
  // Thánh Thể: mỗi đòn thường bắn sóng quyền trúng các quái phía trước.
  basicSplash(sim, st, u, tgt) {
    if (!st.saint) return false;
    const w = DIEPHAM_TUNING.bangthien;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'wave', x: u.x, y: u.y, toX: u.x + u.facing * w.waveRange, facing: u.facing });
    for (const o of sim.enemies()) {
      if (o !== tgt && (o.x - u.x) * u.facing > 0 && Math.abs(o.x - u.x) <= w.waveRange && Math.abs(o.y - u.y) <= w.waveHalfY + 24) {
        cmd.dealHeroDamage(sim, o, w.waveMult);
      }
    }
    return true;
  },
  autoThink(sim, { st, dist }) {
    if (!st.saint && st.energy >= 35 && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 380 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 340 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Kim Huyết Bất Diệt: hồi sinh ngay tại chỗ 1 lần mỗi trận.
  preventDeath(sim, st, v) {
    if (st.reviveUsed || !sim.hasCommanderSkill('kimhuyet')) return false;
    st.reviveUsed = true;
    v.hp = Math.max(1, Math.round(v.maxHp * DIEPHAM_TUNING.kimhuyet.reviveHpPct));
    st.invulnUntil = sim.time + DIEPHAM_TUNING.kimhuyet.invulnMs;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'revive', x: v.x, y: v.y, amount: v.hp });
    return true;
  },
  subAssist(sim, a, foes, _primary, hitFoe) {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 340 && Math.abs(e.y - a.y) <= 105) {
        e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + 1000);
        hitFoe(e, 1.95);
      }
    }
    return true;
  },
};
