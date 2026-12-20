/** Giao tranh của tướng ở Đấu trường: ra đòn thường, khiên tự động, gây sát thương, hạ gục và trang bị gây hại. */
import type { BattleSim } from '../BattleSim';
import * as kaelArena from '../heroes/kael/arena';
import * as wukongArena from '../heroes/wukong/arena';
import * as megumiArena from '../heroes/megumi/arena';
import * as allies from './allies';
import * as troops from './troops';
import * as enemies from './enemies';
import { troopDef, WEAKEN_ATK_MULT } from '../../config/army';
import { ARENA_ECONOMY } from '../../config/battleGold';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { SKILL_TUNING } from '../../config/heroes';
import { MEGUMI_CHANNEL } from '../../config/megumi';
import { applyAdapt } from '../../systems/shikigami';
import { LUBU_TUNING } from '../../config/lubu';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import { BASIC_DURATION, type Hand } from '../../heroes/combo';
import { absorbWard, adaptedDamage, applyMark, defFactor, exorciseDamageMult, FOE_COUNTERS, healFactor, rallyDamage } from '../../config/counters';
import { type AnyHitKind, type UnitAction, type Unit } from './types';

export function heroAttack(sim: BattleSim, h: Unit, target: Unit): void {
  if (h.ownerId !== null) {
    // phân thân: chỉ đánh thường
    if (sim.time >= h.nextAttack) wukongArena.startStaff(sim, h, target);
    return;
  }
  if (sim.isWukong) {
    if (sim.can(h.level, 'bienhoa') && sim.time >= h.cooldowns.spin) wukongArena.startSpin(sim, h);
    else if (sim.time >= h.nextAttack) wukongArena.startStaff(sim, h, target);
    return;
  }
  const kit = sim.triKit();
  if (kit) {
    if (sim.time >= h.nextAttack) kit.basic(h, target);
    return;
  }
  // Bách Liệt Quyền chỉ ra khi người chơi (hoặc AI) đã bấm, không còn tự dùng khi hết hồi chiêu.
  if (sim.pending.combo && sim.can(h.level, 'bachliet') && sim.time >= h.cooldowns.combo) {
    sim.pending.combo = false;
    // Dạng rồng: Cuồng Long Loạn Vũ thay Bách Liệt Quyền, cùng hồi chiêu.
    if (h.dragon) kaelArena.startRampage(sim, h, target);
    else kaelArena.startCombo(sim, h, target);
    return;
  }
  if (sim.time >= h.nextAttack) startBasic(sim, h, target);
}

export function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  if (h.dragon) {
    h.basicSwings++;
    if (h.basicSwings % SKILL_TUNING.balongtrao.every === 0) {
      kaelArena.startUppercut(sim, h, target);
      return;
    }
  }
  const hand = h.nextHand;
  h.nextHand = hand === 'L' ? 'R' : 'L';
  const tune = SKILL_TUNING.basic;
  const a = sim.beginAction(h, 'basic', BASIC_DURATION, target.id, hand);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  const at = hand === 'L' ? tune.jabHitAt : tune.crossHitAt;
  const mult = hand === 'L' ? tune.jabMult : tune.crossMult;
  sim.schedule(a.start + at, a.token, () => {
    const t = resolveTarget(sim, h, a);
    if (t) dealDamage(sim, h, t, mult, hand === 'L' ? 'jab' : 'cross', hand);
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: hand === 'L' ? 'jab' : 'cross' });
  });
}

/** Mục tiêu ban đầu nếu còn sống và trong tầm; nếu mục tiêu cũ đã gục thì xoay mặt sang đối thủ gần nhất. */
export function resolveTarget(sim: BattleSim, u: Unit, a: UnitAction): Unit | null {
  const first = a.targetId ? sim.unit(a.targetId) : undefined;
  const reach = sim.reach(u) * 1.6;
  if (first && first.alive && sim.dist(u, first) <= reach) return first;
  const n = sim.nearest(u);
  if (!n || sim.dist(u, n) > reach) return null;
  if (n.id !== a.targetId) {
    a.targetId = n.id;
    sim.face(u, n.x - u.x, 1);
  }
  return n;
}

export function autoShield(sim: BattleSim): void {
  const h = sim.hero;
  if (h.shield > 0 && sim.time >= h.shieldUntil) {
    h.shield = 0;
    sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: 0, on: false });
  }
  if (sim.heroId === 'vanlong') {
    // Vân Long Hộ Thể: máu dưới ngưỡng thì cuộn mây che thân.
    if (!sim.can(h.level, 'vanlonghothe')) return;
    const vt = VANLONG_TUNING.vanlonghothe;
    if (sim.time < h.cooldowns.shield || h.hp / h.maxHp >= vt.hpThreshold) return;
    h.shield = Math.round(h.maxHp * vt.shieldPct);
    h.shieldUntil = sim.time + vt.duration;
    h.cooldowns.shield = sim.time + vt.cooldown;
    sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: h.shield, on: true });
    return;
  }
  if (sim.heroId === 'lubu') {
    if (!sim.can(h.level, 'chienthan')) return;
    const ct = LUBU_TUNING.chienthan;
    if (sim.time < h.cooldowns.shield || h.hp / h.maxHp >= ct.hpThreshold) return;
    h.shield = Math.round(h.maxHp * ct.shieldPct);
    h.shieldUntil = sim.time + ct.duration;
    h.cooldowns.shield = sim.time + ct.cooldown;
    sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: h.shield, on: true });
    return;
  }
  // Dạng rồng không có khiên: Long Bộ Tá Lực thay Long Lân Hộ Thể và luôn bật (xem parryActive).
  if (h.dragon) return;
  const tune = SKILL_TUNING.longlan;
  if (!sim.can(h.level, 'longlan')) return;
  if (sim.time < h.cooldowns.shield || h.hp / h.maxHp >= tune.hpThreshold) return;
  h.shield = Math.round(h.maxHp * tune.shieldPct);
  h.shieldUntil = sim.time + tune.duration;
  h.cooldowns.shield = sim.time + tune.cooldown;
  sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: h.shield, on: true });
}

/** Sát thương được tính đúng lúc sự kiện trúng chạy, theo trạng thái hiện tại (đã Long Hóa hay chưa). */
export function dealDamage(sim: BattleSim, att: Unit, tgt: Unit, mult: number, kind: AnyHitKind, hand?: Hand, index?: number): void {
  if (!tgt.alive || !att.alive) return;
  if (sim.time >= tgt.dodgeFrom && sim.time < tgt.dodgeUntil) {
    sim.emit({ type: 'dodge', t: sim.time, unit: tgt.id, attacker: att.id });
    return;
  }
  // Ngữ cảnh của người ra đòn và của tướng bị đánh: không phụ thuộc ngữ cảnh đang chạy.
  const ac = sim.ctxOf(att);
  const tc = sim.heroCtx(tgt);
  if (att.team !== tgt.team && sim.parryActive(tgt) && sim.rand() < SKILL_TUNING.taluc.chance) {
    // Long Bộ Tá Lực: gạt đòn, rồi phản một cú vào kẻ vừa đánh nếu nó còn trong tầm.
    sim.emit({ type: 'dodge', t: sim.time, unit: tgt.id, attacker: att.id, parry: true });
    sim.schedule(sim.time + SKILL_TUNING.taluc.counterDelay, 0, () => {
      if (!tgt.alive || !att.alive || !tgt.dragon) return;
      if (sim.dist(tgt, att) > sim.reachTo(tgt, att) * 1.8) return;
      sim.face(tgt, att.x - tgt.x, 1);
      dealDamage(sim, tgt, att, SKILL_TUNING.taluc.counterMult, 'dragonCounter', tgt.nextHand);
    });
    return;
  }
  const tune = SKILL_TUNING;
  let raw = att.atk * mult * rallyDamage(att, sim.time);
  if (sim.time < att.empowerUntil) raw *= 1 + MEGUMI_CHANNEL.dmg;
  if (tc && att.team !== tgt.team) {
    if ((sim.weakened.get(att.id) ?? 0) > sim.time) raw *= WEAKEN_ATK_MULT;
    if (tc.heroId === 'chucuoi' && sim.canAt(tc, tgt.level, 'hoithocayda')) {
      raw *= 1 - CHUCUOI_TUNING.hoithocayda.dmgReduce;
    }
    const myTroops = tc === sim.player ? sim.troops : [];
    const guard = myTroops.find((u) => troopDef(u.kind).taunt) ?? myTroops[0];
    if (guard) {
      // Lính đỡ một phần đòn đánh tướng; phần đỡ được giảm theo phòng thủ riêng của lính.
      raw -= troops.hurtTroop(sim, guard, Math.floor(raw * troopDef(guard.kind).guardShare));
    } else if (tc === sim.player) {
      const allyGuard = sim.allyHeroes.find((a) => a.alive);
      if (allyGuard && raw > 4) {
        const share = Math.floor(raw * 0.22);
        raw -= allies.hurtAllyHero(sim, allyGuard, share, att);
      }
    }
  }
  let crit = false;
  let armorFactor = 1;
  if (ac) {
    if (sim.canAt(ac, att.level, 'huyetmach')) {
      raw *= 1 + att.passiveStacks * tune.huyetmach.perStack;
      // Long Huyết bùng phát: cú Long Quyền kết combo luôn chí mạng.
      if (kind === 'finisher' && att.passiveStacks >= tune.huyetmach.maxStacks) {
        raw *= tune.huyetmach.finisherCrit;
        crit = true;
      }
    }
    if (att.dragon) raw *= 1 + tune.longhoa.dmg;
    // Long Thần Nhất Quyền luôn chí mạng.
    if (kind === 'dragonGodFist') {
      raw *= tune.longthan.critMult;
      crit = true;
    }
    if (sim.isSaint(att)) raw *= 1 + DIEPHAM_TUNING.hienhoa.dmg;
    if (ac.heroId === 'lubu' && att.killStacks > 0 && sim.canAt(ac, att.level, 'satthan')) {
      raw *= 1 + att.killStacks * LUBU_TUNING.satthan.atkPerStack;
    }
    if (ac.heroId === 'lubu' && sim.canAt(ac, att.level, 'vosong')) {
      armorFactor = 1 - LUBU_TUNING.vosong.armorIgnore;
      if (tgt.burnUntil > sim.time || tgt.stunnedUntil > sim.time) raw *= 1 + LUBU_TUNING.vosong.debuffBonus;
    }
    if (ac.heroId === 'vanlong' && sim.canAt(ac, att.level, 'thanlongchiuy')) {
      // Thần Long Chi Uy: sét đánh trúng đối thủ đang ướt mạnh hơn.
      const shock = kind === 'vanlongBolt' || kind === 'vanlongStorm';
      if (shock && tgt.wetUntil > sim.time) raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
    }
    if (ac.heroId === 'chucuoi' && sim.canAt(ac, att.level, 'quanghan')) {
      if (tgt.slowedUntil > sim.time || sim.domainOn(ac)) raw *= 1 + CHUCUOI_TUNING.quanghan.moonBonus;
    }
    if (sim.canAt(ac, att.level, 'hoanhan')) {
      const hn = WUKONG_TUNING.hoanhan;
      if (tgt.look.startsWith('shadow')) raw *= 1 + hn.illusionBonus;
      if (sim.rand() < hn.critChance) {
        raw *= hn.critMult;
        crit = true;
      }
    }
  }
  const def = tgt.def * (tgt.dragon ? 1 + tune.longhoa.def : 1) * (sim.isSaint(tgt) ? 1 + DIEPHAM_TUNING.hienhoa.def : 1) * armorFactor * defFactor(tgt, sim.time);
  const spread = sim.cfg.damageSpread ? 1 + (sim.spreadRand() * 2 - 1) * sim.cfg.damageSpread : 1;
  let dmg = Math.max(1, Math.round((raw * spread * 100) / (100 + def)));
  if (att.team !== tgt.team) {
    // Trừ tà: thức thần bị đánh mạnh hơn. Boss và tinh anh (không phải thức thần) khắc chế thức thần và hút máu.
    dmg = Math.round(dmg * exorciseDamageMult(tgt, sim.time, !!tgt.shiki));
    if (FOE_COUNTERS.enabled && !att.shiki && enemies.isBoss(att)) {
      if (tgt.shiki) dmg = Math.round(dmg * (1 + FOE_COUNTERS.shikiBonus));
      applyMark(tgt, 'grievous', sim.time + FOE_COUNTERS.grievousMs);
    }
  }
  if (tgt.adapt && att.team !== tgt.team) {
    // Thích Nghi của Mahoraga: mỗi chiêu bị giảm dần theo số lần đã trúng (Trừ tà làm giảm một nửa tác dụng).
    const ad = applyAdapt(tgt.adapt, kind, dmg);
    dmg = adaptedDamage(tgt, sim.time, dmg, ad.damage);
    if (ad.notch !== null) sim.emit({ type: 'adapt', t: sim.time, unit: tgt.id, key: kind, level: ad.notch });
  }
  // Khiên trang bị (Kim Thuẫn) chặn trước khiên của tướng.
  if (att.team !== tgt.team) dmg = absorbWard(tgt, dmg, sim.time);
  const absorbed = Math.min(tgt.shield, dmg);
  tgt.shield -= absorbed;
  const hpLoss = Math.min(tgt.hp, dmg - absorbed);
  tgt.hp -= hpLoss;
  const isDot = kind === 'lubuBurn' || kind === 'moonDot' || kind === 'shikiBleed';
  if (!isDot) tgt.hurtAt = sim.time;
  const actual = hpLoss + absorbed;
  let heal = 0;
  // Thức thần của Megumi phó tướng: tính thành tích cho tướng chính như mọi Phó tướng khác.
  const owner = att.ownerId !== null ? (sim.unit(att.ownerId) ?? (att.shiki ? sim.player.hero : undefined)) : undefined;
  if (owner) {
    // phân thân: cộng vào thành tích của bản thể, không cho năng lượng
    owner.dealt += actual;
    owner.hitsLanded++;
  } else if (ac) {
    att.dealt += actual;
    if (!isDot) {
      att.hitsLanded++;
      // Mưa sấm của tuyệt kỹ đánh trúng cả sân nhiều lần: không cho nó hoàn năng lượng hay nạp ngọc,
      // nếu không tuyệt kỹ tự trả giá của chính nó khi đánh đông đối thủ.
      const ultStorm = kind === 'vanlongStorm';
      if (!att.saint && !ultStorm) att.energy = Math.min(tune.energy.max, att.energy + tune.energy.perHit);
      if (ac.heroId === 'vanlong') {
        // Long Châu: mỗi đòn trúng (trừ tia sét và mưa sấm) nạp một tầng sấm vào ngọc.
        if (kind !== 'vanlongBolt' && !ultStorm && sim.canAt(ac, att.level, 'longchau')) att.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, att.pearl + 1);
        // Thần Long Chi Uy: đòn nước làm đối thủ ướt.
        if ((kind === 'vanlongBasic' || kind === 'vanlongVortex') && sim.canAt(ac, att.level, 'thanlongchiuy')) {
          tgt.wetUntil = Math.max(tgt.wetUntil, sim.time + VANLONG_TUNING.thanlongchiuy.wetMs);
        }
      }
      if (sim.canAt(ac, att.level, 'huyetmach') && att.passiveStacks < tune.huyetmach.maxStacks) {
        att.passiveStacks += 1;
        if (att.passiveStacks === tune.huyetmach.maxStacks) {
          sim.emit({ type: 'bloodline', t: sim.time, unit: att.id });
          // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
          if (sim.canAt(ac, att.level, 'longmach')) att.cooldowns.combo = Math.min(att.cooldowns.combo, sim.time);
        }
      }
      if (ac.heroId === 'kael' && sim.canAt(ac, att.level, 'longmach')) {
        // Long Mạch Tuần Hoàn: đòn trúng ngoài chuỗi Bách Liệt / Cuồng Long rút ngắn hồi chiêu Bách Liệt và Thiên Long.
        const ak = att.action?.kind;
        if (ak !== 'combo' && ak !== 'dragonRampage') {
          const cut = tune.longmach.cdCutMs;
          att.cooldowns.combo = Math.max(Math.min(att.cooldowns.combo, sim.time), att.cooldowns.combo - cut);
          att.cooldowns.ultimate = Math.max(Math.min(att.cooldowns.ultimate, sim.time), att.cooldowns.ultimate - cut);
        }
      }
    }
    if (att.dragon && !isDot) {
      const low = sim.canAt(ac, att.level, 'huyetmach') && att.hp / att.maxHp < tune.dalong.frenzyHp;
      const steal = low ? tune.dalong.lowHpLifesteal : tune.longhoa.lifesteal;
      heal = Math.min(att.maxHp - att.hp, Math.round(actual * steal * healFactor(att, sim.time)));
      att.hp += heal;
    }
    if (ac.heroId === 'diepham' && !isDot && sim.canAt(ac, att.level, 'khihuyet') && att.hp / att.maxHp < DIEPHAM_TUNING.khihuyet.hpThreshold) {
      // Khí Huyết Như Long: máu dưới 50% thì hồi theo sát thương gây ra.
      const kh = Math.min(att.maxHp - att.hp, Math.round(actual * DIEPHAM_TUNING.khihuyet.lifesteal * healFactor(att, sim.time)));
      att.hp += kh;
      heal += kh;
    }
  }
  if (tc && att.team !== tgt.team && !tgt.saint) tgt.energy = Math.min(tune.energy.max, tgt.energy + tune.energy.perHurt);
  const killed = tgt.hp <= 0;
  sim.emit({ type: 'hit', t: sim.time, attacker: att.id, target: tgt.id, damage: actual, absorbed, heal, kind, hand, index, killed, crit });
  if (killed) {
    kill(sim, tgt);
    if (!tgt.alive && ac && !owner && ac.heroId === 'lubu' && att.alive && att.team !== tgt.team && sim.canAt(ac, att.level, 'satthan')) {
      // Sát Thần Chiến Ý: hạ một kẻ địch thì hồi năng lượng và cộng một tầng công.
      const st = LUBU_TUNING.satthan;
      att.energy = Math.min(tune.energy.max, att.energy + st.energyPerKill);
      att.killStacks = Math.min(st.maxStacks, att.killStacks + 1);
    }
  }
}

export function kill(sim: BattleSim, u: Unit): void {
  const kc = sim.heroCtx(u);
  if (kc && kc.heroId === 'diepham' && !u.reviveUsed && !sim.ended && sim.canAt(kc, u.level, 'kimhuyet')) {
    // Kim Huyết Bất Diệt: mỗi trận một lần, gục thì đứng dậy với 30% máu và bất tử thoáng chốc.
    const kh = DIEPHAM_TUNING.kimhuyet;
    u.reviveUsed = true;
    u.hp = Math.max(1, Math.round(u.maxHp * kh.reviveHpPct));
    u.dodgeFrom = sim.time;
    u.dodgeUntil = sim.time + kh.invulnMs;
    if (u.action) {
      sim.cancelToken(u.action.token);
      u.action = null;
    }
    sim.emit({ type: 'revive', t: sim.time, unit: u.id, hp: u.hp });
    return;
  }
  u.alive = false;
  u.hp = 0;
  if (u.action) sim.cancelToken(u.action.token);
  u.action = null;
  u.moving = false;
  sim.emit({ type: 'death', t: sim.time, unit: u.id });
  if (u.shiki) megumiArena.onShikiDeath(sim, u);
  if (sim.crew && u.team === 'enemy' && u.ownerId === null) {
    sim.crew.bounty(sim.foe?.hero === u ? ARENA_ECONOMY.heroKillGold : ARENA_ECONOMY.killGold, u.x, u.y);
  }
  if (u === sim.player.hero) {
    sim.finish('defeat');
    return;
  }
  if (kc) {
    // Tướng địch gục: phân thân tan, lãnh địa tắt, công tắc biến hình trả về.
    for (const o of sim.units) if (o.ownerId === u.id) wukongArena.dismissClone(sim, o);
    sim.withCtx(kc, () => sim.endHeroState());
  }
  if (!sim.enemies().some((e) => e.alive && e.ownerId === null)) enemies.nextWaveOrWin(sim);
}

/** Sát thương của trang bị: không cộng năng lượng, tầng nội tại hay hút máu cho tướng mang. */
export function itemHurt(sim: BattleSim, att: Unit, tgt: Unit, raw: number): number {
  if (!tgt.alive || (sim.time >= tgt.dodgeFrom && sim.time < tgt.dodgeUntil)) return 0;
  const def = tgt.def * (tgt.dragon ? 1 + SKILL_TUNING.longhoa.def : 1) * (sim.isSaint(tgt) ? 1 + DIEPHAM_TUNING.hienhoa.def : 1) * defFactor(tgt, sim.time);
  let dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
  dmg = Math.round(dmg * exorciseDamageMult(tgt, sim.time, !!tgt.shiki));
  if (tgt.adapt) dmg = adaptedDamage(tgt, sim.time, dmg, applyAdapt(tgt.adapt, 'item', dmg).damage);
  dmg = absorbWard(tgt, dmg, sim.time);
  const absorbed = Math.min(tgt.shield, dmg);
  tgt.shield -= absorbed;
  const hpLoss = Math.min(tgt.hp, dmg - absorbed);
  tgt.hp -= hpLoss;
  tgt.hurtAt = sim.time;
  const killed = tgt.hp <= 0;
  sim.emit({ type: 'hit', t: sim.time, attacker: att.id, target: tgt.id, damage: hpLoss + absorbed, absorbed, heal: 0, kind: 'item', killed });
  if (killed) kill(sim, tgt);
  return hpLoss + absorbed;
}
