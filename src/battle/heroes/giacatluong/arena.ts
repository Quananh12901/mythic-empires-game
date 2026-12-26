/** Gia Cát Lượng ở Đấu trường: gió đông thổi lùi, Bát Trận Đồ trói chân, bảy ngọn đèn gọi sao. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import * as enemies from '../../arena/enemies';
import type { Unit } from '../../arena/types';
import { GIACAT_TUNING as T } from '../../../config/giacatluong';
import { aim, announce, cue, fitX, fitY, gain, inCircle, root, slow, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'giacatluongBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (tgt) combat.dealDamage(sim, h, tgt, t.mult, 'giacatluongBasic');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
  });
}

/** Cẩm Nang Diệu Kế: mỗi lần dùng chiêu, hai chiêu còn lại hồi nhanh hơn và thêm năng lượng. */
function camnang(sim: BattleSim, h: Unit, used: 'skill1' | 'skill2' | 'ultimate'): void {
  if (!sim.can(h.level, 'camnang')) return;
  for (const k of ['skill1', 'skill2', 'ultimate'] as const) if (k !== used) h.cooldowns[k] -= T.camnang.cdCutMs;
  gain(h, T.camnang.energy);
}

/** Chiêu 1: Mượn Gió Đông. Luồng gió loe dần thổi lùi mọi kẻ phía trước. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.giodong;
  const target = aim(sim);
  const dir = h.facing;
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'giacatluongSkill1', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'giacatluong', 1, h.x + dir * c.reach, h.y);
  camnang(sim, h, 'skill1');
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const blown: Unit[] = [];
    let hitAny = false;
    for (const e of sim.foes(h)) {
      const fwd = (e.x - h.x) * dir;
      if (fwd < -30 || fwd > c.reach + sim.bodyExtra(h, e)) continue;
      const half = c.nearHalfY + (c.farHalfY - c.nearHalfY) * Math.max(0, Math.min(1, fwd / c.reach));
      if (Math.abs(e.y - h.y) > half) continue;
      hitAny = true;
      combat.dealDamage(sim, h, e, c.mult, 'giacatluongSkill1');
      slow(sim, e, c.slowMs);
      if (!enemies.isBoss(e)) blown.push(e);
    }
    if (hitAny) gain(h, c.energyGain);
    for (let i = 1; i <= c.pushSteps; i++) {
      sim.schedule(sim.time + (i * c.pushMs) / c.pushSteps, 0, () => {
        for (const e of blown) if (e.alive) aid.push(e, (dir * c.pushPx) / c.pushSteps);
      });
    }
  });
}

/** Chiêu 2: Bát Trận Đồ. Trận đồ mở dưới chân đích: ai bước vào bị trói chân một lần, sau đó bị chậm và mất máu theo nhịp. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.battran;
  const target = aim(sim);
  const at = target && sim.dist(h, target) <= c.range + sim.bodyExtra(h, target) ? { x: fitX(target.x), y: fitY(target.y) } : { x: fitX(h.x + h.facing * 240), y: h.y };
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'giacatluongSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'giacatluong', 2, at.x, at.y);
  camnang(sim, h, 'skill2');
  sim.schedule(a.start + c.openAt, a.token, () => {
    cue(sim, h, 'giacatluong', 'trap', at, at, c.radius, c.lastMs);
    if (inCircle(sim, h, at, c.radius).length) gain(h, c.energyGain);
    const held = new Set<Unit>();
    for (let k = 0; k * c.tickMs < c.lastMs; k++) {
      // Trận đồ đứng tại chỗ sau khi thu thế, nên nhịp của nó không bị ngắt theo động tác.
      sim.schedule(sim.time + k * c.tickMs, 0, () => {
        if (sim.ended || !h.alive) return;
        for (const e of inCircle(sim, h, at, c.radius)) {
          if (!held.has(e)) {
            held.add(e);
            root(sim, e, c.rootMs);
          }
          slow(sim, e, c.slowMs);
          combat.dealDamage(sim, h, e, c.multPerTick, 'giacatluongTrap', undefined, undefined, !sim.wits);
        }
      });
    }
  });
}

/** Sao rơi xuống một kẻ địch, lần lượt đổi đích để rải đều. */
function star(sim: BattleSim, h: Unit, turn: number): void {
  const c = T.thattinh;
  const list = sim.foes(h).sort((p, q) => sim.dist(h, p) - sim.dist(h, q));
  if (!list.length) return;
  const prey = list[turn % Math.min(list.length, 4)];
  cue(sim, h, 'giacatluong', 'star', h, prey, turn, c.starFallMs);
  sim.schedule(sim.time + c.starFallMs, 0, () => {
    if (sim.ended || !h.alive) return;
    const tgt = prey.alive && !prey.untargetable ? prey : sim.foes(h).sort((p, q) => sim.dist(prey, p) - sim.dist(prey, q))[0];
    if (!tgt) return;
    for (const e of inCircle(sim, h, tgt, c.splashRadius)) {
      combat.dealDamage(sim, h, e, e === tgt ? c.mult : c.mult * c.splashMult, 'giacatluongStar');
      stun(sim, e, c.stunMs);
    }
  });
}

/** Một ngọn đèn tắt. `saved`: vừa tắt thay mạng cho Gia Cát Lượng. */
function putOut(sim: BattleSim, h: Unit, saved: boolean): void {
  h.lamps = (h.lamps ?? 1) - 1;
  cue(sim, h, 'giacatluong', 'lampOut', h, h, h.lamps, saved ? 1 : 0);
  star(sim, h, T.thattinh.lamps - 1 - h.lamps);
}

/** Chiêu 3: Thất Tinh Đăng. Bảy ngọn đèn tắt dần, mỗi ngọn gọi một ngôi sao. */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.thattinh;
  const target = aim(sim);
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'giacatluongSkill3', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  announce(sim, h, 'giacatluong', 3, h.x, h.y);
  camnang(sim, h, 'ultimate');
  sim.schedule(a.start + c.lightAt, a.token, () => {
    h.lamps = c.lamps;
    cue(sim, h, 'giacatluong', 'lamps', h, h, c.lamps, c.lamps * c.starEvery);
    const burn = () => {
      sim.schedule(sim.time + c.starEvery, 0, () => {
        if (sim.ended || !h.alive || !h.lamps) return;
        putOut(sim, h, false);
        if (h.lamps > 0) burn();
      });
    };
    burn();
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => startBasic(sim, h, t), () => startSkill1(sim), () => startSkill2(sim), () => startSkill3(sim)),
  autoThink(sim, _h, d) {
    if (d <= 440 && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 420 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 345 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  // Không Thành Kế: mở toang cổng, địch đứng gần ngần ngừ không dám đánh.
  autoShield(sim, h) {
    if (!sim.can(h.level, 'khongthanh')) return;
    const c = T.khongthanh;
    const before = h.cooldowns.shield;
    combat.raiseShield(sim, h, c);
    if (h.cooldowns.shield === before) return;
    cue(sim, h, 'giacatluong', 'hush', h, h, c.radius, c.hushMs);
    for (const e of inCircle(sim, h, h, c.radius)) {
      if (enemies.isBoss(e)) continue;
      combat.cutAction(sim, e);
      e.nextAttack = Math.max(e.nextAttack, sim.time + c.hushMs);
    }
  },
  // Liên Hoàn Kế: đánh mạnh hơn vào kẻ đang choáng, bị trói hoặc bị chậm.
  attackMods(sim, ac, att, tgt, _kind, hit) {
    if (!sim.canAt(ac, att.level, 'lienhoan')) return;
    const until = Math.max(tgt.stunnedUntil, tgt.rootedUntil, tgt.slowedUntil, tgt.snareUntil ?? 0);
    if (until > sim.time) hit.raw *= 1 + T.lienhoan.bonus;
  },
  // Còn đèn thì đòn chí tử chỉ làm tắt một ngọn.
  preventDeath(sim, _kc, u) {
    if (!u.lamps) return false;
    u.hp = Math.max(1, Math.round(u.maxHp * T.thattinh.saveHpPct));
    u.dodgeFrom = sim.time;
    u.dodgeUntil = Math.max(u.dodgeUntil, sim.time + T.thattinh.saveMs);
    putOut(sim, u, true);
    return true;
  },
  onSwapOut(sim) {
    sim.player.hero.lamps = undefined;
  },
};
