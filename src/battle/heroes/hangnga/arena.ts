/** Hằng Nga ở Đấu trường: lụa trăng, trăng rằm, thỏ ngọc giã thuốc và linh dược trường sinh. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import type { Unit } from '../../arena/types';
import { addWard, applyMark } from '../../../config/counters';
import { HANGNGA_TUNING as T } from '../../../config/hangnga';
import { aim, announce, cue, fitX, fitY, gain, inCircle, slow, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

/** Hồi `pct` máu tối đa cho một đồng đội, tính cả Hương Quế Cung Hằng và Trăng Tròn Viên Mãn. */
function mend(sim: BattleSim, h: Unit, f: aid.Friend, pct: number): void {
  const low = f.hp / f.maxHp < T.quehoa.lowHp && sim.can(h.level, 'quehoa');
  const over = aid.heal(sim, f, f.maxHp * pct * (low ? 1 + T.quehoa.bonus : 1));
  if (over <= 0 || !sim.can(h.level, 'trangtron')) return;
  const cap = f.maxHp * T.trangtron.wardCapPct;
  const left = f.wardUntil !== undefined && f.wardUntil > sim.time ? (f.wardHp ?? 0) : 0;
  if (left < cap) addWard(f, Math.min(cap, left + over), sim.time + T.trangtron.wardMs, sim.time);
}

function mendSquad(sim: BattleSim, h: Unit, pct: number): void {
  for (const f of aid.friends(sim, h.team)) mend(sim, h, f, pct);
  if (h === sim.player.hero) aid.healTroops(sim, pct);
}

/** Đánh thường: quất lụa vào đích, chút ánh trăng bay về người yếu máu nhất. */
function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'hangngaBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    combat.dealDamage(sim, h, tgt, t.mult, 'hangngaBasic');
    const weak = aid.friends(sim, h.team).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
    if (!weak) return;
    if (weak !== h && weak.hp < weak.maxHp) cue(sim, h, 'hangnga', 'mend', tgt, weak);
    mend(sim, h, weak, t.healPct);
  });
}

/** Chiêu 1: Ánh Trăng Rằm. Cột trăng rọi xuống đích, cả đội hồi máu. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.trangram;
  const target = aim(sim);
  const at = target && sim.dist(h, target) <= c.range + sim.bodyExtra(h, target) ? { x: fitX(target.x), y: fitY(target.y) } : { x: fitX(h.x + h.facing * 250), y: h.y };
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'hangngaSkill1', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'hangnga', 1, at.x, at.y);
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const lit = inCircle(sim, h, at, c.radius);
    for (const e of lit) combat.dealDamage(sim, h, e, c.mult, 'hangngaSkill1');
    if (lit.length) gain(h, c.energyGain);
    mendSquad(sim, h, c.healPct);
  });
}

/** Chiêu 2: Thỏ Ngọc Giã Thuốc. Ba nhịp chày: hồi máu và bụi thuốc trúng địch, nhịp cuối phủ khiên và Chiến ý. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.thongoc;
  const target = aim(sim);
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'hangngaSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'hangnga', 2, h.x + h.facing * 120, h.y);
  c.pounds.forEach((at, i) => {
    sim.schedule(a.start + at, a.token, () => {
      mendSquad(sim, h, c.healPct);
      const dusted = inCircle(sim, h, h, c.radius);
      for (const e of dusted) combat.dealDamage(sim, h, e, c.mult, 'hangngaDust', undefined, undefined, !sim.wits);
      if (i === 0 && dusted.length) gain(h, c.energyGain);
      if (i < c.pounds.length - 1) return;
      for (const f of aid.friends(sim, h.team)) {
        addWard(f, f.maxHp * c.wardPct, sim.time + c.wardMs, sim.time);
        applyMark(f, 'rally', sim.time + c.rallyMs);
        cue(sim, h, 'hangnga', 'veilWard', f, f, f.id, c.wardMs);
      }
    });
  });
}

/** Chiêu 3: Linh Dược Trường Sinh. Bay lên trăng, rắc thuốc cho cả đội, gọi một Phó tướng đứng dậy rồi thả sóng trăng. */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.linhduoc;
  const target = aim(sim);
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'hangngaSkill3', c.duration, target?.id);
  h.dodgeFrom = a.start + c.riseStart;
  h.dodgeUntil = a.start + c.fallAt + 60;
  h.nextAttack = a.end + 80;
  announce(sim, h, 'hangnga', 3, h.x, h.y);
  sim.schedule(a.start + c.healAt, a.token, () => {
    mendSquad(sim, h, c.healPct);
    const back = h === sim.player.hero ? aid.revive(sim, c.reviveHpPct) : null;
    if (back) cue(sim, h, 'hangnga', 'mend', h, back, 1);
  });
  sim.schedule(a.start + c.waveAt, a.token, () => {
    for (const e of inCircle(sim, h, h, c.waveRadius)) {
      combat.dealDamage(sim, h, e, c.mult, 'hangngaSkill3');
      slow(sim, e, c.slowMs);
      stun(sim, e, c.stunMs);
    }
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => startBasic(sim, h, t), () => startSkill1(sim), () => startSkill2(sim), () => startSkill3(sim)),
  autoThink(sim, h, d) {
    // Giữ linh dược cho lúc có người nguy hoặc đã gục, trừ khi năng lượng sắp tràn.
    const worst = Math.min(...aid.friends(sim, h.team).map((f) => f.hp / f.maxHp));
    const fallen = h === sim.player.hero && sim.allyHeroes.some((a) => !a.alive);
    if ((worst < 0.6 || fallen || (h.energy >= 90 && d <= 330)) && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 420 && sim.canSkill1().ok) sim.requestSkill1();
    else if (d <= 330 && sim.canSkill2().ok) sim.requestSkill2();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  // Nghê Thường Vũ Y: khiên khi máu thấp.
  autoShield(sim, h) {
    if (sim.can(h.level, 'vuy')) combat.raiseShield(sim, h, T.vuy);
  },
};
