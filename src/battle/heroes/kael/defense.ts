/** Kael ở Bảo vệ thành và Công thành: Bách Liệt Quyền, cộng dồn Long Mạch, chiêu cuối, Long Thần Nhất Quyền, hoá rồng. */
import type { DefenseSim } from '../../DefenseSim';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { SKILL_TUNING } from '../../../config/heroes';
import { COMBO } from '../../../heroes/combo';
import { godFistBeats } from '../../../heroes/dragonMoves';
import { FIELD } from '../../../config/defense';
import { type DefenseUnit, type DefenseHeroFxKind } from '../../defense/types';
import type { DefenseHeroKit } from '../defenseKit';

export function castKaelCombo(sim: DefenseSim, target: DefenseUnit): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  c.facing = target.x >= c.x ? 1 : -1;
  if (st.dragon) {
    const cfg = SKILL_TUNING.cuonglong;
    st.cooldowns.combo = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'rampage', cfg.duration, c.x, c.y);
    for (let i = 0; i < cfg.hits; i++) {
      sim.schedule(cfg.firstAt + i * cfg.gap, cast.token, () => {
        const around = sim.enemies().filter((e) => Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= c.range * 1.75);
        const bonus = 1 + Math.min(cfg.crowdMax, around.length) * cfg.crowdBonus;
        for (const foe of around) cmd.dealHeroDamage(sim, foe, cfg.mult * bonus);
        cmd.gainEnergy(sim, 2);
      });
    }
    return;
  }
  st.cooldowns.combo = sim.time + SKILL_TUNING.bachliet.cooldown;
  const cast = cmd.beginCast(sim, 'combo', COMBO.duration, c.x, c.y);
  for (const h of COMBO.hits) {
    sim.schedule(h.at, cast.token, () => {
      const foes = sim.enemies().filter((e) => Math.abs(e.x - c.x) <= c.range + 65 && Math.abs(e.y - c.y) <= 75);
      const primary = combat.nearest(c, foes);
      if (!primary) return;
      const fullBlood = h.kind === 'finisher' && sim.hasCommanderSkill('huyetmach') && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks;
      if (h.kind === 'finisher') {
        for (const f of foes) cmd.dealHeroDamage(sim, f, h.mult, { forceCrit: fullBlood });
      } else {
        cmd.dealHeroDamage(sim, primary, h.mult);
      }
      gainKaelStack(sim);
      cmd.gainEnergy(sim, 1.5);
    });
  }
}

export function gainKaelStack(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || st.dragon || !sim.hasCommanderSkill('huyetmach')) return;
  const prev = st.passiveStacks;
  st.passiveStacks = Math.min(SKILL_TUNING.huyetmach.maxStacks, st.passiveStacks + 1);
  if (prev < SKILL_TUNING.huyetmach.maxStacks && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks) {
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'bloodline', x: c.x, y: c.y });
    // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
    if (sim.hasCommanderSkill('longmach')) st.cooldowns.combo = Math.min(st.cooldowns.combo, sim.time);
  }
}

/** Long Mạch Tuần Hoàn (Kael cấp 81): đòn đánh thường trúng rút ngắn hồi chiêu Bách Liệt Quyền và Thiên Long. */
export function kaelLongMachHit(sim: DefenseSim): void {
  const st = sim.cmdState;
  if (!st || st.heroId !== 'kael' || !sim.hasCommanderSkill('longmach')) return;
  const cut = SKILL_TUNING.longmach.cdCutMs;
  st.cooldowns.combo = Math.max(Math.min(st.cooldowns.combo, sim.time), st.cooldowns.combo - cut);
  st.cooldowns.ultimate = Math.max(Math.min(st.cooldowns.ultimate, sim.time), st.cooldowns.ultimate - cut);
}

export function castKaelUltimate(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = SKILL_TUNING.thienlong;
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  const cast = cmd.beginCast(sim, 'ultimate', cfg.castTime, c.x, c.y);
  sim.schedule(cfg.hitAt, cast.token, () => {
    const endX = c.x + c.facing * cfg.length;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'dragonWave', x: c.x, y: c.y, toX: endX, toY: c.y, facing: c.facing });
    for (const e of sim.enemies()) {
      const forward = (e.x - c.x) * c.facing;
      if (forward >= -30 && forward <= cfg.length && Math.abs(e.y - c.y) <= cfg.width * 0.75) {
        cmd.dealHeroDamage(sim, e, cfg.mult);
      }
    }
    siegeMode.splashEnemyStructures(sim, Math.min(c.x, endX) - 20, Math.max(c.x, endX) + 20, cfg.mult);
  });
}

export function castKaelGodFist(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = SKILL_TUNING.longthan;
  const beats = godFistBeats();
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  st.dodgeUntil = sim.time + beats.end;
  const limit = sim.commanderReachX() + 180;
  const pool = sim.enemies().filter((e) => e.x <= limit);
  const tgt = (pool.length ? pool : sim.enemies()).sort((a, b) => b.hp - a.hp)[0];
  const toX = tgt ? Math.max(FIELD.gateX + 40, Math.min(limit, tgt.x - 68)) : c.x;
  const toY = tgt ? tgt.y : c.y;
  const cast = cmd.beginCast(sim, 'godfist', beats.end, toX, toY, { dashStart: beats.dash, dashEnd: beats.contact });
  // Dừng thời gian: cả chiến trường đứng yên, chỉ Kael tụ lực, lướt tới và đấm (như ở Đấu trường).
  sim.cinematicUntil = sim.time + beats.burst;
  const fx = (kind: DefenseHeroFxKind, x: number, y: number, tx: number, ty: number) =>
    sim.events.push({ type: 'heroFx', t: sim.time, fx: kind, x, y, toX: tx, toY: ty, facing: c.facing });
  fx('godStill', c.x, c.y, c.x, c.y);
  sim.schedule(beats.eyes, cast.token, () => fx('godEyes', c.x, c.y, c.x, c.y));
  sim.schedule(beats.dash, cast.token, () => fx('godDash', c.x, c.y, toX, toY));
  sim.schedule(beats.contact, cast.token, () => fx('godFreeze', c.x, c.y, tgt?.x ?? c.x, tgt?.y ?? c.y));
  sim.schedule(beats.burst, cast.token, () => {
    sim.events.push({
      type: 'heroFx',
      t: sim.time,
      fx: 'dragonWave',
      x: c.x,
      y: c.y,
      toX: c.x + c.facing * cfg.waveLength,
      toY: c.y,
      facing: c.facing,
    });
    if (tgt && tgt.alive) {
      cmd.dealHeroDamage(sim, tgt, cfg.mult, { forceCrit: true });
      tgt.stunnedUntil = Math.max(tgt.stunnedUntil, sim.time + cfg.stunMs);
    }
    for (const e of sim.enemies()) {
      if (e === tgt) continue;
      const forward = (e.x - c.x) * c.facing;
      if (forward >= -30 && forward <= cfg.waveLength && Math.abs(e.y - c.y) <= cfg.waveWidth * 0.8) {
        cmd.dealHeroDamage(sim, e, cfg.waveMult);
        e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + cfg.stunMs);
      }
    }
    siegeMode.splashEnemyStructures(sim, c.x - 30, c.x + c.facing * cfg.waveLength + 40, cfg.mult);
  });
}

export function castKaelTransform(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = SKILL_TUNING.longhoa;
  st.cooldowns.transform = sim.time + cfg.toggleCooldown;
  if (st.dragon) {
    st.dragon = false;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'transform', x: c.x, y: c.y, on: false });
    return;
  }
  const cast = cmd.beginCast(sim, 'transform', cfg.castTime, c.x, c.y);
  sim.schedule(Math.round(cfg.castTime * 0.5), cast.token, () => {
    st.dragon = true;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'transform', x: c.x, y: c.y, on: true });
  });
}

export const defenseKit: DefenseHeroKit = {
  ultimate: {
    skillId: 'thienlong',
    cost: (st) => (st.dragon ? SKILL_TUNING.longthan.cost : SKILL_TUNING.thienlong.cost),
    cast: (sim) => (sim.cmdState?.dragon ? castKaelGodFist(sim) : castKaelUltimate(sim)),
  },
  transform: {
    skillId: 'longhoa',
    check: (sim, st) => (sim.time < st.cooldowns.transform ? { ok: false, reason: 'Đang hồi chiêu' } : { ok: true }),
    cast: (sim) => castKaelTransform(sim),
  },
  // Huyết Mạch: mỗi tầng cộng công khi chưa hóa rồng.
  atk: (_sim, st, atk) => (!st.dragon && st.passiveStacks > 0 ? atk * (1 + st.passiveStacks * SKILL_TUNING.huyetmach.perStack) : atk),
  basicHit(sim, _st, u) {
    const mult = u.swings % 2 === 1 ? SKILL_TUNING.basic.jabMult : SKILL_TUNING.basic.crossMult;
    gainKaelStack(sim);
    kaelLongMachHit(sim);
    return mult;
  },
  // Bách Liệt Quyền / Cuồng Long chỉ ra khi đã bấm (requestCombo) và áp sát đích.
  approach(sim, st, u, target, d) {
    if (st.pending.combo && sim.hasCommanderSkill('bachliet') && d <= u.range * (st.dragon ? 1.55 : 1.15) && sim.time >= st.cooldowns.combo) {
      st.pending.combo = false;
      castKaelCombo(sim, target);
      return true;
    }
    return false;
  },
  // Tự bật Long Hóa ngay khi mở khoá, dùng tuyệt kỹ khi có quái trong tầm sóng quyền, bấm Bách Liệt Quyền khi quái ở gần.
  autoThink(sim, { c, st, near, dist }) {
    if (!st.dragon && sim.canTransform().ok) sim.requestTransform();
    else if (dist <= 520 && sim.canUltimate().ok) sim.requestUltimate();
    else if (near && dist <= c.range * 2.5 && sim.canCombo().ok) sim.requestCombo();
  },
  // Long Lân Hộ Thể: khiên khi máu thấp (chỉ ở dạng người).
  autoShield(sim, c, st, ratio) {
    if (st.dragon || !sim.hasCommanderSkill('longlan') || ratio > SKILL_TUNING.longlan.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, SKILL_TUNING.longlan);
    return true;
  },
};
