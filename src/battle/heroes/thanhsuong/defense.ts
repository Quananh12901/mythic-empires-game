/** Thanh Sương ở Bảo vệ thành, Công thành và trên sân làng. */
import type { DefenseSim } from '../../DefenseSim';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import { kiemtrieuMult, THANHSUONG_TUNING as T } from '../../../config/thanhsuong';
import { aim, cue, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

const FLIGHT_MS_PER_PX = 0.45;

const addStack = (sim: DefenseSim): void => {
  const st = sim.cmdState!;
  if (st.heroId === 'thanhsuong') st.pearl = Math.min(T.kiemy.max, st.pearl + 1);
};

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = aim(sim);
  const dir = c.facing;
  if (slot === 1) {
    const cfg = T.hoiphong;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, fitX(sim, c.x - dir * cfg.backDist), c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
    // `beginCast` quay mặt theo hướng lướt; nhảy lùi thì mặt vẫn hướng về phía địch.
    c.facing = dir;
    const said = sim.events[sim.events.length - 1];
    if (said?.type === 'heroSkill') said.facing = dir;
    sim.schedule(cfg.hitAt, cast.token, () => {
      const x0 = c.x;
      const y0 = c.y;
      let hitAny = false;
      for (let s = -1; s <= 1; s++) {
        for (const e of sim.enemies()) {
          const fwd = (e.x - x0) * dir;
          if (fwd < -20 || fwd > cfg.reach || Math.abs(e.y - y0 - (s * cfg.spreadY * fwd) / cfg.reach) > cfg.halfY) continue;
          hitAny = true;
          sim.schedule(Math.max(0, fwd) * FLIGHT_MS_PER_PX, 0, () => {
            if (sim.ended || !c.alive || !e.alive) return;
            cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
            slow(sim, e, cfg.slowMs);
            addStack(sim);
          });
        }
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else if (slot === 2) {
    const cfg = T.kiemtrieu;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const stacks = Math.floor(st.pearl);
    const mult = kiemtrieuMult(stacks);
    st.pearl = 0;
    const end = { x: c.x + dir * cfg.reach, y: foe ? fitY(sim, c.y + Math.max(-70, Math.min(70, foe.y - c.y))) : c.y };
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, end.x, end.y, { anchored: true }, 2);
    cue(sim, 'thanhsuong', 'swarm', c, end, cfg.baseSwords + stacks);
    [cfg.outAt, cfg.backAt].forEach((at, i) => {
      sim.schedule(at, cast.token, () => {
        let hitAny = false;
        for (const e of sim.enemies()) {
          const fwd = (e.x - c.x) * dir;
          if (fwd < -25 || fwd > cfg.reach || Math.abs(e.y - end.y) > cfg.halfY) continue;
          hitAny = true;
          cmd.dealHeroDamage(sim, e, mult, { slot: 2 });
        }
        if (i === 0 && hitAny) cmd.gainEnergy(sim, cfg.energyGain);
      });
    });
  } else {
    const cfg = T.vankiem;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const at = foe && span(c, foe) <= cfg.range ? { x: foe.x, y: foe.y } : { x: fitX(sim, c.x + dir * 260), y: fitY(sim, c.y) };
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, at.x, at.y, { anchored: true }, 3);
    for (let i = 0; i < cfg.hits; i++) {
      sim.schedule(cfg.firstAt + i * cfg.every, cast.token, () => {
        for (const e of inCircle(sim, at, cfg.radius)) cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 3 });
      });
    }
    sim.schedule(cfg.finalAt, cast.token, () => {
      for (const e of inCircle(sim, at, cfg.finalRadius)) {
        cmd.dealHeroDamage(sim, e, cfg.finalMult, { slot: 3 });
        stun(sim, e, cfg.stunMs);
      }
      siegeMode.splashEnemyStructures(sim, at.x - cfg.radius, at.x + cfg.radius, cfg.finalMult + cfg.mult * cfg.hits * 0.5);
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Mưa kiếm đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  // Kiếm Ý: mỗi tầng đánh nhanh hơn.
  aspd: (_sim, st) => st.pearl * T.kiemy.aspdPerStack,
  basicHit: () => T.basic.mult,
  basicSplash(sim, st, u, tgt) {
    const full = st.pearl >= T.kiemy.max && sim.hasCommanderSkill('kiemtam');
    addStack(sim);
    // Song Kiếm Hợp Bích: cứ ba đòn thường thì thêm một thanh kiếm bay theo.
    if (u.swings % T.songkiem.every === 0 && sim.hasCommanderSkill('songkiem')) {
      sim.schedule(T.songkiem.delayMs, 0, () => {
        if (!sim.ended && u.alive && tgt.alive) cmd.dealHeroDamage(sim, tgt, T.songkiem.mult);
      });
    }
    // Kiếm Tâm Thông Minh: Kiếm Ý đầy thì phi kiếm xuyên tiếp qua mọi kẻ đứng sau đích.
    if (full) {
      const cfg = T.kiemtam;
      const dir = tgt.x >= u.x ? 1 : -1;
      cue(sim, 'thanhsuong', 'pierce', tgt, { x: u.x + dir * cfg.reach, y: tgt.y });
      for (const e of sim.enemies()) {
        const fwd = (e.x - u.x) * dir;
        if (e !== tgt && fwd > 0 && fwd <= cfg.reach && Math.abs(e.y - tgt.y) <= cfg.halfY) cmd.dealHeroDamage(sim, e, cfg.mult);
      }
    }
    return false;
  },
  autoThink(sim, { st, dist }) {
    if (dist <= 450 && sim.canSkill3().ok) sim.requestSkill3();
    // Kiếm Triều tiêu hết Kiếm Ý nên chờ gom được vài tầng.
    else if (dist <= 430 && st.pearl >= 5 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 240 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Kiếm Cương Hộ Thể: khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    if (!sim.hasCommanderSkill('kiemcuong') || ratio > T.kiemcuong.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, T.kiemcuong);
    return true;
  },
};
