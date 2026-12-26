/** Gia Cát Lượng ở Bảo vệ thành, Công thành và trên sân làng. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as cmd from '../../defense/commander';
import type { DefenseUnit } from '../../defense/types';
import { GIACAT_TUNING as T } from '../../../config/giacatluong';
import { SKILL_TUNING } from '../../../config/heroes';
import { aim, cue, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';

/** Cẩm Nang Diệu Kế: mỗi lần dùng chiêu, hai chiêu còn lại hồi nhanh hơn và thêm năng lượng. */
function camnang(sim: DefenseSim, used: 'skill1' | 'skill2' | 'ultimate'): void {
  if (!sim.hasCommanderSkill('camnang')) return;
  const st = sim.cmdState!;
  for (const k of ['skill1', 'skill2', 'ultimate'] as const) if (k !== used) st.cooldowns[k] -= T.camnang.cdCutMs;
  st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + T.camnang.energy);
}

/** Tướng đang ở trên sân có còn là Gia Cát Lượng và còn đứng được không. */
const onField = (sim: DefenseSim): boolean => !sim.ended && !!sim.commander?.alive && sim.cmdState?.heroId === 'giacatluong';

function openTrap(sim: DefenseSim, at: { x: number; y: number }): void {
  const cfg = T.battran;
  cue(sim, 'giacatluong', 'trap', at, at, cfg.radius, cfg.lastMs);
  if (inCircle(sim, at, cfg.radius).length) cmd.gainEnergy(sim, cfg.energyGain);
  const held = new Set<DefenseUnit>();
  for (let k = 0; k * cfg.tickMs < cfg.lastMs; k++) {
    // Trận đồ đứng tại chỗ sau khi thu thế, nên nhịp của nó không bị ngắt theo động tác.
    sim.schedule(k * cfg.tickMs, 0, () => {
      if (sim.ended || !sim.commander?.alive) return;
      for (const e of inCircle(sim, at, cfg.radius)) {
        if (!held.has(e)) {
          held.add(e);
          aid.hinder(sim, sim.commander, e, { rootMs: cfg.rootMs });
        }
        slow(sim, e, cfg.slowMs);
        cmd.dealHeroDamage(sim, e, cfg.multPerTick, { slot: 2 });
      }
    });
  }
}

/** Sao rơi xuống một quái, lần lượt đổi đích để rải đều. Hết quái thì sao rơi trước mặt. */
function star(sim: DefenseSim, turn: number): void {
  const cfg = T.thattinh;
  const c = sim.commander!;
  const list = sim.enemies().filter((e) => span(c, e) <= 620).sort((p, q) => span(c, p) - span(c, q));
  if (!list.length) return;
  const prey = list[turn % Math.min(list.length, 5)];
  cue(sim, 'giacatluong', 'star', c, prey, turn, cfg.starFallMs);
  sim.schedule(cfg.starFallMs, 0, () => {
    if (!onField(sim)) return;
    const tgt = prey.alive ? prey : sim.enemies().sort((p, q) => span(prey, p) - span(prey, q))[0];
    if (!tgt || span(prey, tgt) > 160) return;
    for (const e of inCircle(sim, tgt, cfg.splashRadius)) {
      cmd.dealHeroDamage(sim, e, e === tgt ? cfg.mult : cfg.mult * cfg.splashMult, { slot: 3 });
      stun(sim, e, cfg.stunMs);
    }
  });
}

/** Một ngọn đèn tắt. `saved`: vừa tắt thay mạng cho Gia Cát Lượng. */
function putOut(sim: DefenseSim, saved: boolean): void {
  const st = sim.cmdState!;
  st.lamps = (st.lamps ?? 1) - 1;
  cue(sim, 'giacatluong', 'lampOut', sim.commander!, sim.commander!, st.lamps, saved ? 1 : 0);
  star(sim, T.thattinh.lamps - 1 - st.lamps);
}

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = aim(sim);
  const dir = c.facing;
  if (slot === 1) {
    const cfg = T.giodong;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, c.x + dir * cfg.reach, c.y, { anchored: true }, 1);
    camnang(sim, 'skill1');
    sim.schedule(cfg.hitAt, cast.token, () => {
      const blown: DefenseUnit[] = [];
      let hitAny = false;
      for (const e of sim.enemies()) {
        const fwd = (e.x - c.x) * dir;
        const half = cfg.nearHalfY + (cfg.farHalfY - cfg.nearHalfY) * Math.max(0, Math.min(1, fwd / cfg.reach));
        if (fwd < -30 || fwd > cfg.reach || Math.abs(e.y - c.y) > half) continue;
        hitAny = true;
        cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
        slow(sim, e, cfg.slowMs);
        if (sim.controllable(e)) blown.push(e);
      }
      if (hitAny) cmd.gainEnergy(sim, cfg.energyGain);
      for (let i = 1; i <= cfg.pushSteps; i++) {
        sim.schedule((i * cfg.pushMs) / cfg.pushSteps, 0, () => {
          for (const e of blown) if (e.alive) sim.pushUnit(e, (dir * cfg.pushPx) / cfg.pushSteps);
        });
      }
    });
  } else if (slot === 2) {
    const cfg = T.battran;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const at = foe && span(c, foe) <= cfg.range ? { x: foe.x, y: foe.y } : { x: fitX(sim, c.x + dir * 240), y: fitY(sim, c.y) };
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, at.x, at.y, { anchored: true }, 2);
    camnang(sim, 'skill2');
    sim.schedule(cfg.openAt, cast.token, () => openTrap(sim, at));
  } else {
    const cfg = T.thattinh;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x, c.y, {}, 3);
    camnang(sim, 'ultimate');
    sim.schedule(cfg.lightAt, cast.token, () => {
      st.lamps = cfg.lamps;
      cue(sim, 'giacatluong', 'lamps', c, c, cfg.lamps, cfg.lamps * cfg.starEvery);
      const burn = () => {
        sim.schedule(cfg.starEvery, 0, () => {
          if (!onField(sim) || !st.lamps) return;
          putOut(sim, false);
          if (st.lamps > 0) burn();
        });
      };
      burn();
    });
  }
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Liên Hoàn Kế: đánh mạnh hơn vào kẻ đang choáng, bị trói hoặc bị chậm.
  beforeHit(sim, _st, foe, hit) {
    if (!sim.hasCommanderSkill('lienhoan')) return;
    if (Math.max(foe.stunnedUntil, foe.slowedUntil, foe.rootedUntil ?? 0) > sim.time) hit.raw *= 1 + T.lienhoan.bonus;
  },
  basicHit: () => T.basic.mult,
  autoThink(sim, { dist }) {
    if (dist <= 450 && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 420 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 350 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Không Thành Kế: mở toang cổng, địch đứng gần ngần ngừ không dám đánh.
  autoShield(sim, c, st, ratio) {
    const cfg = T.khongthanh;
    if (!sim.hasCommanderSkill('khongthanh') || ratio > cfg.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, cfg);
    cue(sim, 'giacatluong', 'hush', c, c, cfg.radius, cfg.hushMs);
    for (const e of inCircle(sim, c, cfg.radius)) {
      if (!sim.controllable(e)) continue;
      e.impact = 0;
      e.next = Math.max(e.next, sim.time + cfg.hushMs);
    }
    return true;
  },
  // Còn đèn thì đòn chí tử chỉ làm tắt một ngọn.
  preventDeath(sim, st, v) {
    if (!st.lamps) return false;
    v.hp = Math.max(1, Math.round(v.maxHp * T.thattinh.saveHpPct));
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + T.thattinh.saveMs);
    putOut(sim, true);
    return true;
  },
  onDown(sim) {
    sim.cmdState!.lamps = undefined;
  },
  onSwapOut(sim) {
    sim.cmdState!.lamps = undefined;
  },
};
