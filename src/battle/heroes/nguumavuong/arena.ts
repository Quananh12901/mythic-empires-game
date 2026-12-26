/** Ngưu Ma Vương ở Đấu trường: côn sắt quét rộng, húc, gầm khiêu khích và trâu trắng dậm đất. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import * as enemies from '../../arena/enemies';
import type { Unit } from '../../arena/types';
import { NGUU_TUNING as T } from '../../../config/nguumavuong';
import { announce, aim, cue, fitX, fitY, gain, giveShield, inCircle, slow, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

/** Nhịp kiểm va chạm lúc húc (ms). */
const CHARGE_STEP = 30;

const braced = (sim: BattleSim, u: Unit): boolean => u.braceUntil !== undefined && sim.time < u.braceUntil;

function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'nguumavuongBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    if (h.passiveStacks >= T.binhthien.hits && sim.can(h.level, 'binhthien')) {
      quake(sim, h, tgt);
      return;
    }
    const others = sim.foes(h).filter((e) => e !== tgt && sim.dist(tgt, e) <= t.cleaveRadius && (e.x - h.x) * h.facing > -30);
    combat.dealDamage(sim, h, tgt, t.mult, 'nguumavuongBasic');
    for (const e of others) combat.dealDamage(sim, h, e, t.mult * t.cleaveMult, 'nguumavuongCleave');
  });
}

/** Bình Thiên Đại Thánh: đã chịu đủ đòn, cú côn này nện nứt đất. */
function quake(sim: BattleSim, h: Unit, tgt: Unit): void {
  const c = T.binhthien;
  h.passiveStacks = 0;
  cue(sim, h, 'nguumavuong', 'quake', tgt, tgt, c.radius);
  for (const e of inCircle(sim, h, tgt, c.radius)) {
    combat.dealDamage(sim, h, e, c.mult, 'nguumavuongQuake');
    stun(sim, e, c.stunMs);
  }
  aid.heal(sim, h, h.maxHp * c.healPct);
}

/** Chiêu 1: Man Ngưu Xung Trận. Húc thẳng, kẻ trên đường bị sừng đẩy đi theo rồi choáng. Gặp boss thì dừng ngay trước mặt nó. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.manngu;
  const target = aim(sim);
  const dir = h.facing;
  const toX = fitX(h.x + dir * c.dashDist);
  const toY = target ? fitY(h.y + Math.max(-c.corridorHalfY, Math.min(c.corridorHalfY, target.y - h.y))) : h.y;
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nguumavuongSkill1', c.duration, target?.id);
  a.dash = { fromX: h.x, fromY: h.y, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
  h.nextAttack = a.end + 80;
  announce(sim, h, 'nguumavuong', 1, toX, toY);

  const caught = new Set<Unit>();
  for (let at = c.dashStart; at <= c.dashEnd; at += CHARGE_STEP) {
    sim.schedule(a.start + at, a.token, () => {
      if (!a.dash) return;
      for (const e of sim.foes(h)) {
        if (caught.has(e)) continue;
        const fwd = (e.x - h.x) * dir - sim.bodyExtra(h, e);
        if (fwd < -30 || fwd > c.carryGap + 22 || Math.abs(e.y - h.y) > c.corridorHalfY) continue;
        caught.add(e);
        combat.dealDamage(sim, h, e, c.mult, 'nguumavuongSkill1');
        stun(sim, e, c.dashEnd - at + c.stunMs);
        if (e.alive && enemies.isBoss(e)) a.dash = undefined;
      }
      for (const e of caught) {
        const ahead = h.x + dir * (c.carryGap + sim.bodyExtra(h, e)) - e.x;
        if (e.alive && !enemies.isBoss(e) && ahead * dir > 0) aid.push(e, ahead);
      }
    });
  }
  sim.schedule(a.start + c.dashEnd, a.token, () => {
    if (caught.size) gain(h, c.energyGain);
  });
}

/** Chiêu 2: Bình Thiên Hống. Quái trong tầm gầm bị kéo về đánh mình, còn mình giảm sát thương và dội đòn. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.binhthienhong;
  const target = aim(sim);
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nguumavuongSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'nguumavuong', 2, h.x + h.facing * c.radius, h.y);
  sim.schedule(a.start + c.hitAt, a.token, () => {
    h.braceUntil = sim.time + c.guardMs;
    const near = inCircle(sim, h, h, c.radius);
    for (const e of near) {
      combat.dealDamage(sim, h, e, c.mult, 'nguumavuongSkill2');
      aid.hinder(sim, h, e, { tauntMs: c.tauntMs });
    }
    if (near.length) gain(h, c.energyGain);
  });
}

/** Chiêu 3: Bạch Ngưu Pháp Tướng. Ba cú dậm, vòng sau rộng hơn vòng trước, cú cuối làm choáng và phủ khiên. */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.bachnguu;
  const target = aim(sim);
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nguumavuongSkill3', c.duration, target?.id);
  h.nextAttack = a.end + 100;
  announce(sim, h, 'nguumavuong', 3, h.x, h.y);
  c.stomps.forEach((s, i) => {
    const last = i === c.stomps.length - 1;
    sim.schedule(a.start + s.at, a.token, () => {
      for (const e of inCircle(sim, h, h, s.radius)) {
        combat.dealDamage(sim, h, e, s.mult, 'nguumavuongSkill3');
        slow(sim, e, c.slowMs);
        if (last) stun(sim, e, c.stunMs);
      }
      if (last) giveShield(sim, h, c.shieldPct, c.shieldMs);
    });
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => startBasic(sim, h, t), () => startSkill1(sim), () => startSkill2(sim), () => startSkill3(sim)),
  autoThink(sim, _h, d) {
    if (d <= 230 && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 240 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 320 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near),
  // Thiết Ngưu Giáp: khiên khi máu thấp.
  autoShield(sim, h) {
    if (sim.can(h.level, 'thietnguugiap')) combat.raiseShield(sim, h, T.thietnguugiap);
  },
  hurtRaw(sim, tc, tgt, raw) {
    if (braced(sim, tgt)) raw *= 1 - T.binhthienhong.guardCut;
    // Mình Đồng Da Trâu: càng nhiều địch vây quanh càng cứng, máu thấp thì cứng thêm.
    if (sim.canAt(tc, tgt.level, 'minhdong')) {
      const m = T.minhdong;
      raw *= 1 - m.cutPerFoe * Math.min(m.maxFoes, inCircle(sim, tgt, tgt, m.radius).length);
      if (tgt.hp / tgt.maxHp < m.lowHp) raw *= 1 - m.lowHpCut;
    }
    return raw;
  },
  onHurt(sim, tc, tgt, att, kind) {
    // Đòn dội của Ngưu Ma Vương bên kia không dội ngược lại lần nữa.
    if (kind === 'nguumavuongThorn' || tgt.hp <= 0) return;
    if (sim.canAt(tc, tgt.level, 'binhthien')) tgt.passiveStacks = Math.min(T.binhthien.hits, tgt.passiveStacks + 1);
    if (!braced(sim, tgt)) return;
    sim.schedule(sim.time + 60, 0, () => {
      if (!sim.ended && !att.untargetable) combat.dealDamage(sim, tgt, att, T.binhthienhong.thornMult, 'nguumavuongThorn', undefined, undefined, true);
    });
  },
  onSwapOut(sim) {
    sim.player.hero.braceUntil = undefined;
  },
};
