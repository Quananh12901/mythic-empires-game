/** Nhai Tí ở Đấu trường: song nhận hay chí mạng, tan vào bóng, lướt chém liên tiếp và nhát cắn kết liễu. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import type { Unit } from '../../arena/types';
import { healFactor } from '../../../config/counters';
import { LIENANH_MS, NHAITI_TUNING as T, tatbaoMult } from '../../../config/nhaiti';
import { aim, announce, cue, fitX, fitY, gain } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

type Spot = { x: number; y: number };

function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'nhaitiBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (tgt) combat.dealDamage(sim, h, tgt, t.mult, 'nhaitiBasic');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
  });
}

/** Chỗ hiện ra bên kia đích theo hướng `dir`; sát mép sân thì đứng lại bên này. */
function pastOf(sim: BattleSim, h: Unit, e: Unit, dir: number): Spot {
  const off = T.anhtap.behind + sim.bodyExtra(h, e);
  const x = e.x + dir * off;
  return { x: fitX(x) === x ? x : fitX(e.x - dir * off), y: fitY(e.y) };
}

/** Đích ban đầu nếu còn đánh được, không thì kẻ đứng ngay cạnh. */
function preyNear(sim: BattleSim, h: Unit, prey: Unit | null, reach: number): Unit | null {
  if (prey?.alive && !prey.untargetable) return prey;
  const n = sim.nearest(h);
  return n && sim.dist(h, n) <= reach + sim.bodyExtra(h, n) ? n : null;
}

/** Chiêu 1: Ảnh Tập. Tan thành khói, hiện ra sau lưng đích và chém một nhát chí mạng. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.anhtap;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= c.range + sim.bodyExtra(h, near) ? near : null;
  const dir = h.facing;
  const to = prey ? pastOf(sim, h, prey, dir) : { x: fitX(h.x + dir * 260), y: h.y };
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nhaitiSkill1', c.duration, prey?.id);
  const dash = (a.dash = { fromX: h.x, fromY: h.y, toX: to.x, toY: to.y, startOffset: c.vanishAt, endOffset: c.appearAt });
  h.dodgeFrom = a.start + c.vanishAt;
  h.dodgeUntil = a.start + c.hitAt;
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhaiti', 1, to.x, to.y);
  sim.schedule(a.start + c.vanishAt, a.token, () => {
    if (!prey?.alive) return;
    const p = pastOf(sim, h, prey, dir);
    dash.toX = p.x;
    dash.toY = p.y;
  });
  sim.schedule(a.start + c.appearAt, a.token, () => {
    if (prey?.alive) h.facing = prey.x >= dash.toX ? 1 : -1;
  });
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const tgt = preyNear(sim, h, prey, 150);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    sim.face(h, tgt.x - h.x, 1);
    combat.dealDamage(sim, h, tgt, c.mult, 'nhaitiSkill1');
    gain(h, c.energyGain);
    // Hạ được con mồi thì bóng lại sẵn sàng.
    if (tgt.alive) return;
    h.cooldowns.skill1 = sim.time + c.killReadyMs;
    aid.heal(sim, h, h.maxHp * c.killHealPct);
  });
}

/** Chiêu 2: Liên Ảnh Trảm. Năm nhát lướt qua lại, ưu tiên kẻ chưa bị chém; chỉ còn một kẻ thì nó ăn đủ năm nhát. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.lienanh;
  const near = aim(sim);
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nhaitiSkill2', LIENANH_MS, near?.id);
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.start + c.firstAt + c.hops * c.gap + 60;
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhaiti', 2, near ? near.x : fitX(h.x + h.facing * 200), near ? near.y : h.y);
  const cuts = new Map<Unit, number>();
  for (let i = 0; i < c.hops; i++) {
    sim.schedule(a.start + c.firstAt + i * c.gap, a.token, () => {
      const prey = sim
        .foes(h)
        .filter((e) => sim.dist(h, e) <= c.hopRange + sim.bodyExtra(h, e))
        .sort((p, q) => (cuts.get(p) ?? 0) - (cuts.get(q) ?? 0) || sim.dist(h, p) - sim.dist(h, q))[0];
      if (!prey) return;
      if (!cuts.size) gain(h, c.energyGain);
      cuts.set(prey, (cuts.get(prey) ?? 0) + 1);
      const dir = prey.x >= h.x ? 1 : -1;
      const to = pastOf(sim, h, prey, dir);
      to.y = fitY(prey.y + (i % 2 ? 12 : -12));
      const at = sim.time - a.start;
      a.dash = { fromX: h.x, fromY: h.y, toX: to.x, toY: to.y, startOffset: at, endOffset: at + c.hopMs };
      h.facing = dir;
      cue(sim, h, 'nhaiti', 'hop', { x: h.x, y: h.y }, to, i, c.hopMs);
      combat.dealDamage(sim, h, prey, c.mult, 'nhaitiSkill2');
    });
  }
}

/** Chiêu 3: Nhai Tí Tất Báo. Phóng tới rồi hàm rồng cắn xuống, con mồi càng ít máu càng đau. */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.tatbao;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= c.range + sim.bodyExtra(h, near) ? near : null;
  const dir = h.facing;
  const spot = (): Spot => (prey ? { x: fitX(prey.x - dir * (c.gap + sim.bodyExtra(h, prey))), y: fitY(prey.y) } : { x: fitX(h.x + dir * 200), y: h.y });
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const to = spot();
  const a = sim.beginAction(h, 'nhaitiSkill3', c.duration, prey?.id);
  const dash = (a.dash = { fromX: h.x, fromY: h.y, toX: to.x, toY: to.y, startOffset: c.leapStart, endOffset: c.leapEnd });
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.start + c.stealthMs;
  h.nextAttack = a.end + 60;
  announce(sim, h, 'nhaiti', 3, prey ? prey.x : to.x, to.y);
  sim.schedule(a.start + c.leapStart, a.token, () => {
    if (!prey?.alive) return;
    const p = spot();
    dash.toX = p.x;
    dash.toY = p.y;
  });
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const tgt = preyNear(sim, h, prey, 170);
    if (!tgt) return;
    combat.dealDamage(sim, h, tgt, tatbaoMult(tgt.hp / tgt.maxHp), 'nhaitiSkill3');
    if (tgt.alive) return;
    gain(h, c.refund);
    aid.heal(sim, h, h.maxHp * c.healPct);
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => startBasic(sim, h, t), () => startSkill1(sim), () => startSkill2(sim), () => startSkill3(sim)),
  autoThink(sim, h, d) {
    const prey = sim.nearest(h);
    // Để dành nhát cắn cho lúc con mồi đã yếu, trừ khi năng lượng sắp tràn.
    const ripe = !!prey && (prey.hp / prey.maxHp <= 0.65 || h.energy >= 90);
    if (d <= 430 && ripe && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 300 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 400 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  // Ẩn Nanh: máu thấp thì ẩn vào bóng, mọc khiên, chạy và đánh nhanh.
  autoShield(sim, h) {
    if (!sim.can(h.level, 'annanh')) return;
    const c = T.annanh;
    const before = h.cooldowns.shield;
    combat.raiseShield(sim, h, c);
    if (h.cooldowns.shield === before) return;
    h.dodgeFrom = sim.time;
    h.dodgeUntil = Math.max(h.dodgeUntil, sim.time + c.stealthMs);
    h.hasteUntil = Math.max(h.hasteUntil, sim.time + c.hasteMs);
    cue(sim, h, 'nhaiti', 'veil', h, h, 0, c.stealthMs);
  },
  aspd: (sim, _hc, u) => (sim.time < u.hasteUntil ? T.annanh.aspd : 0),
  attackMods(sim, ac, att, tgt, kind, hit) {
    if (tgt.grudgeUntil !== undefined && sim.time < tgt.grudgeUntil && sim.canAt(ac, att.level, 'thuan')) hit.raw *= 1 + T.thuan.bonus;
    const chance = T.basic.critChance + (sim.canAt(ac, att.level, 'khatmau') ? T.khatmau.critChance : 0);
    if (kind === 'nhaitiSkill1' || ((kind === 'nhaitiBasic' || kind === 'nhaitiSkill2') && sim.rand() < chance)) {
      hit.raw *= T.basic.critMult;
      hit.crit = true;
    }
  },
  // Khát Máu: đòn chí mạng hút máu.
  extraHeal(sim, ac, att, dealt, isDot, crit) {
    if (!crit || isDot || !sim.canAt(ac, att.level, 'khatmau')) return 0;
    const got = Math.min(att.maxHp - att.hp, Math.round(dealt * T.khatmau.heal * healFactor(att, sim.time)));
    att.hp += got;
    return got;
  },
  // Thù Ấn: ai đánh trúng Nhai Tí thì bị ghi thù.
  onHurt(sim, tc, tgt, att) {
    if (!sim.canAt(tc, tgt.level, 'thuan')) return;
    const fresh = att.grudgeUntil === undefined || sim.time >= att.grudgeUntil;
    att.grudgeUntil = sim.time + T.thuan.markMs;
    if (fresh) cue(sim, tgt, 'nhaiti', 'grudge', att, att, 0, T.thuan.markMs);
  },
};
