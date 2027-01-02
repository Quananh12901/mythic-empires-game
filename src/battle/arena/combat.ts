/** Giao tranh của tướng ở Đấu trường: ra đòn thường, khiên tự động, gây sát thương, hạ gục và trang bị gây hại. */
import { GUARD } from './Guard';
import type { BattleSim } from '../BattleSim';
import * as kaelArena from '../heroes/kael/arena';
import * as wukongArena from '../heroes/wukong/arena';
import * as megumiArena from '../heroes/megumi/arena';
import * as allies from './allies';
import * as troops from './troops';
import * as enemies from './enemies';
import * as bosses from './bosses/core';
import { troopDef, WEAKEN_ATK_MULT } from '../../config/army';
import { ARENA_ECONOMY } from '../../config/battleGold';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { hasSkill, SKILL_TUNING } from '../../config/heroes';
import { MEGUMI_CHANNEL } from '../../config/megumi';
import { applyAdapt, parryAdaptNotch, parryChanceVs } from '../../systems/shikigami';
import { WUKONG_TUNING } from '../../config/wukong';
import { BASIC_DURATION, type Hand } from '../../heroes/combo';
import {
  absorbWard,
  adaptedDamage,
  applyMark,
  blinded,
  defFactor,
  exorciseDamageMult,
  FOE_COUNTERS,
  mend,
  rallyDamage,
} from '../../config/counters';
import { KAEL } from '../../config/kael';
import { type AnyHitKind, type UnitAction, type Unit } from './types';
import { arenaKitOf, type ArenaHitMods } from '../heroes/arenaKit';

/** Sát thương theo thời gian: không làm khựng, không cho năng lượng, không bị thế đỡ chặn. */
const DOT_KINDS: ReadonlySet<AnyHitKind> = new Set<AnyHitKind>(['lubuBurn', 'moonDot', 'shikiBleed', 'giacatluongTrap', 'nhatthucHalo']);
/** Tuyệt kỹ nhiều nhịp, đòn dội và đòn lan nhỏ: trúng nhưng không hoàn năng lượng. */
const NO_ENERGY: ReadonlySet<AnyHitKind> = new Set<AnyHitKind>([
  'vanlongStorm',
  'nguumavuongSkill3',
  'nguumavuongThorn',
  'nguumavuongCleave',
  'nhaitiSkill3',
  'giacatluongStar',
  'hangngaDust',
  'hangngaSkill3',
  'thanhsuongRain',
  'thanhsuongSkill3',
  'thanhsuongPierce',
  'duongtienPierce',
  'duongtienSkill3',
  'duongtienCut',
  'duongtienRay',
  'duongtienSweep',
  'duongtienShock',
  'duongtienGiantSkill3',
  'duongtienDevour',
  'nhatthucSkill2',
  'nhatthucSkill3',
  'nhatthucSweep',
  'nhatthucCrescent',
  'nhatthucTrail',
  'nhatthucSwallow',
  'nhatthucShell',
  'nhatthucErupt',
  'nhatthucGiantSkill1',
  'nhatthucGiantSkill2',
  'nhatthucGiantSkill3',
  'storm',
  'dragonChase',
  'dragonRoar',
  'dragonMeteor',
  'dragonAvatar',
]);
/** Thiên Nhãn và Thiên Cẩu Thực Nhật (Dương Tiễn): không né và không gạt được. Đỡ tay vẫn chặn. */
const SURE_HIT: ReadonlySet<AnyHitKind> = new Set<AnyHitKind>(['duongtienSkill3', 'duongtienCut', 'duongtienRay', 'duongtienGiantSkill3', 'duongtienDevour']);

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
  // Tầm lúc đòn trúng: rộng hơn tầm đánh một chút, và với đối thủ thân to (Kael hóa rồng, thức thần lớn)
  // tính cả phần thân thừa ra như lúc đứng đánh (reachTo), không thì đứng đúng chỗ mà đấm vào khoảng không.
  const reachOf = (t: Unit) => Math.max(sim.reach(u) * 1.6, sim.reachTo(u, t) * 1.15);
  if (first && first.alive && sim.dist(u, first) <= reachOf(first)) return first;
  const n = sim.nearest(u);
  if (!n || sim.dist(u, n) > reachOf(n)) return null;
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
  const own = arenaKitOf(sim.heroId).autoShield;
  if (own) {
    own(sim, h);
    return;
  }
  // Long Lân Hộ Thể (khiên chung theo kỹ năng). Dạng rồng không có khiên: Long Bộ Tá Lực thay Long Lân Hộ Thể
  // và luôn bật (xem parryActive).
  if (h.dragon) return;
  if (!sim.can(h.level, 'longlan')) return;
  raiseShield(sim, h, SKILL_TUNING.longlan);
}

/** Bật khiên tự động cho tướng khi máu dưới ngưỡng và đã hết hồi khiên. */
export function raiseShield(sim: BattleSim, h: Unit, tune: { hpThreshold: number; shieldPct: number; duration: number; cooldown: number }): void {
  if (sim.time < h.cooldowns.shield || h.hp / h.maxHp >= tune.hpThreshold) return;
  h.shield = Math.round(h.maxHp * tune.shieldPct);
  h.shieldUntil = sim.time + tune.duration;
  h.cooldowns.shield = sim.time + tune.cooldown;
  sim.emit({ type: 'shield', t: sim.time, unit: h.id, amount: h.shield, on: true });
}

/** Mahoraga bị Long Bộ Tá Lực gạt: thích nghi thêm một nấc, báo khi vượt mốc. */
export function noteMahoragaParried(sim: BattleSim, att: Unit): void {
  if (!att.adapt) return;
  const n = att.parryAdapt ?? 0;
  const notch = parryAdaptNotch(n);
  att.parryAdapt = n + 1;
  if (notch !== null) sim.emit({ type: 'adapt', t: sim.time, unit: att.id, key: 'parry', level: notch, parry: true });
}

/** Sát thương được tính đúng lúc sự kiện trúng chạy, theo trạng thái hiện tại (đã Long Hóa hay chưa). */
export function dealDamage(sim: BattleSim, att: Unit, tgt: Unit, mult: number, kind: AnyHitKind, hand?: Hand, index?: number, lingering = false): 'guarded' | void {
  if (!tgt.alive || !att.alive) return;
  // Trí Chiến: sát thương do câu trả lời quyết định, không tính theo công và thủ.
  if (sim.wits) return sim.wits.hit(att, tgt, kind, hand, index, lingering);
  // Thao tác đỡ tay chặn một đòn trực tiếp, trước khi trừ khiên hoặc chia sát thương cho đồng đội.
  if (!lingering && tgt === sim.player.hero && att.team === 'enemy' && !DOT_KINDS.has(kind)) {
    const block = sim.guard.intercept(sim.time);
    if (block) {
      const perfect = block === 'perfect';
      sim.emit({ type: 'guard', t: sim.time, unit: tgt.id, attacker: att.id, perfect });
      if (perfect) {
        const heroId = sim.player.heroId;
        sim.ctxRun('player', () => sim.schedule(sim.time + 120, 0, () => {
          if (tgt.alive && att.alive && sim.player.heroId === heroId) dealDamage(sim, tgt, att, GUARD.counter, 'riposte');
        }));
        if (att.boss) bosses.parried(sim, att, tgt);
      }
      return 'guarded';
    }
  }
  const sure = SURE_HIT.has(kind);
  if (!sure && sim.time >= tgt.dodgeFrom && sim.time < tgt.dodgeUntil) {
    sim.emit({ type: 'dodge', t: sim.time, unit: tgt.id, attacker: att.id });
    return;
  }
  if (!sure && !lingering && !DOT_KINDS.has(kind) && blinded(att, sim.time, () => sim.rand())) {
    sim.emit({ type: 'dodge', t: sim.time, unit: tgt.id, attacker: att.id, miss: true });
    return;
  }
  // Ngữ cảnh của người ra đòn và của tướng bị đánh: không phụ thuộc ngữ cảnh đang chạy.
  const ac = sim.ctxOf(att);
  const tc = sim.heroCtx(tgt);
  const seen = sure || (!!ac && !!arenaKitOf(ac.heroId).seesThrough?.(sim, ac, att, kind));
  if (!seen && att.team !== tgt.team && sim.parryActive(tgt) && sim.rand() < parryChanceVs(SKILL_TUNING.taluc.chance, att.adapt ? (att.parryAdapt ?? 0) : undefined)) {
    // Long Bộ Tá Lực: gạt đòn, rồi phản một cú vào kẻ vừa đánh nếu nó còn trong tầm.
    sim.emit({ type: 'dodge', t: sim.time, unit: tgt.id, attacker: att.id, parry: true });
    noteMahoragaParried(sim, att);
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
  if (att.boss) raw *= bosses.outgoing(sim, att, { kind: 'unit', u: tgt });
  if (tc && att.team !== tgt.team) {
    if ((sim.weakened.get(att.id) ?? 0) > sim.time) raw *= WEAKEN_ATK_MULT;
    const hurt = arenaKitOf(tc.heroId).hurtRaw;
    if (hurt) raw = hurt(sim, tc, tgt, raw);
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
    // Ám kình của Long Thần Truy Kích nổ thì luôn chí mạng.
    if (kind === 'dragonBurst') {
      raw *= KAEL.chase.crit;
      crit = true;
    }
    if (sim.isSaint(att)) raw *= 1 + DIEPHAM_TUNING.hienhoa.dmg;
    const mods = arenaKitOf(ac.heroId).attackMods;
    if (mods) {
      const hit: ArenaHitMods = { raw, armorFactor };
      mods(sim, ac, att, tgt, kind, hit);
      raw = hit.raw;
      armorFactor = hit.armorFactor;
      if (hit.crit) crit = true;
    }
  }
  // Phân thân của Ngộ Không đang làm Phó tướng không có ngữ cảnh riêng, nhưng vẫn mang Hoả Nhãn.
  if (ac ? sim.canAt(ac, att.level, 'hoanhan') : att.look === 'wukongClone' && hasSkill('wukong', att.level, 'hoanhan')) {
    const hn = WUKONG_TUNING.hoanhan;
    if (tgt.look.startsWith('shadow')) raw *= 1 + hn.illusionBonus;
    if (sim.rand() < hn.critChance) {
      raw *= hn.critMult;
      crit = true;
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
  if (tgt.boss) dmg = bosses.armor(sim, tgt, dmg);
  if (tc && att.team !== tgt.team) dmg = arenaKitOf(tc.heroId).hurtCap?.(sim, tc, tgt, dmg) ?? dmg;
  // Khiên trang bị (Kim Thuẫn) chặn trước khiên của tướng.
  if (att.team !== tgt.team) dmg = absorbWard(tgt, dmg, sim.time);
  const absorbed = Math.min(tgt.shield, dmg);
  tgt.shield -= absorbed;
  const hpLoss = Math.min(tgt.hp, dmg - absorbed);
  tgt.hp -= hpLoss;
  const isDot = DOT_KINDS.has(kind);
  if (!isDot) tgt.hurtAt = sim.time;
  const actual = hpLoss + absorbed;
  let heal = 0;
  // Thức thần và phân thân của Phó tướng: tính thành tích cho tướng chính như mọi Phó tướng khác.
  const owner = att.ownerId !== null ? (sim.unit(att.ownerId) ?? sim.player.hero) : undefined;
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
      if (!att.saint && !NO_ENERGY.has(kind)) att.energy = Math.min(tune.energy.max, att.energy + tune.energy.perHit);
      if (sim.canAt(ac, att.level, 'huyetmach') && att.passiveStacks < tune.huyetmach.maxStacks) {
        att.passiveStacks += 1;
        if (att.passiveStacks === tune.huyetmach.maxStacks) {
          sim.emit({ type: 'bloodline', t: sim.time, unit: att.id });
          // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
          if (sim.canAt(ac, att.level, 'longmach')) att.cooldowns.combo = Math.min(att.cooldowns.combo, sim.time);
        }
      }
      arenaKitOf(ac.heroId).onHitLanded?.(sim, ac, att, tgt, kind);
    }
    if (att.dragon && !isDot) {
      const low = sim.canAt(ac, att.level, 'huyetmach') && att.hp / att.maxHp < tune.dalong.frenzyHp;
      const steal = low ? tune.dalong.lowHpLifesteal : tune.longhoa.lifesteal;
      heal = mend(att, actual * steal, sim.time);
    }
    const extra = arenaKitOf(ac.heroId).extraHeal;
    if (extra) heal += extra(sim, ac, att, actual, isDot, crit);
  }
  if (tc && att.team !== tgt.team && !tgt.saint) tgt.energy = Math.min(tune.energy.max, tgt.energy + tune.energy.perHurt);
  if (tc && att.team !== tgt.team && !isDot) arenaKitOf(tc.heroId).onHurt?.(sim, tc, tgt, att, kind);
  if (att === sim.player.hero && att.team !== tgt.team && !isDot && actual > 0) sim.guard.recordStrike(sim.time);
  const killed = tgt.hp <= 0;
  sim.emit({ type: 'hit', t: sim.time, attacker: att.id, target: tgt.id, damage: actual, absorbed, heal, kind, hand, index, killed, crit });
  if (killed) {
    kill(sim, tgt);
    if (!tgt.alive && ac && !owner && att.alive && att.team !== tgt.team && !tgt.prop) arenaKitOf(ac.heroId).onKill?.(sim, ac, att, tgt);
  }
  if (tgt.boss) {
    if (absorbed > 0 && tgt.shield <= 0 && tgt.alive) bosses.shieldBroken(sim, tgt);
    if (!isDot && kind !== 'enemy') bosses.touched(sim, tgt, att, actual);
  }
  if (att.boss && !killed && att.team !== tgt.team) bosses.landed(sim, att, { kind: 'unit', u: tgt }, lingering);
}

/** Đòn choáng mạnh cắt luôn động tác đang dở. Riêng boss thì choáng chỉ bào Thế (`bosses.steady`), vỡ Thế mới ngắt được chiêu. */
export function cutAction(sim: BattleSim, e: Unit): void {
  if (e.boss || sim.steadfast(e)) return;
  if (e.action) {
    sim.cancelToken(e.action.token);
    e.action = null;
  }
  sim.setMoving(e, false);
}

export function kill(sim: BattleSim, u: Unit): void {
  const kc = sim.heroCtx(u);
  if (kc && !sim.ended && arenaKitOf(kc.heroId).preventDeath?.(sim, kc, u)) return;
  if (!kc && enemies.tryRise(sim, u)) return;
  u.alive = false;
  u.hp = 0;
  if (u.action) sim.cancelToken(u.action.token);
  u.action = null;
  u.moving = false;
  sim.emit({ type: 'death', t: sim.time, unit: u.id });
  if (u.shiki) megumiArena.onShikiDeath(sim, u);
  bosses.onDeath(sim, u);
  if (sim.crew && u.team === 'enemy' && u.ownerId === null && !u.prop) {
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
  if (!enemies.foesLeft(sim)) enemies.nextWaveOrWin(sim);
}

/** Sát thương của trang bị: không cộng năng lượng, tầng nội tại hay hút máu cho tướng mang. */
export function itemHurt(sim: BattleSim, att: Unit, tgt: Unit, raw: number): number {
  if (!tgt.alive || (sim.time >= tgt.dodgeFrom && sim.time < tgt.dodgeUntil)) return 0;
  const def = tgt.def * (tgt.dragon ? 1 + SKILL_TUNING.longhoa.def : 1) * (sim.isSaint(tgt) ? 1 + DIEPHAM_TUNING.hienhoa.def : 1) * defFactor(tgt, sim.time);
  let dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
  dmg = Math.round(dmg * exorciseDamageMult(tgt, sim.time, !!tgt.shiki));
  if (tgt.adapt) dmg = adaptedDamage(tgt, sim.time, dmg, applyAdapt(tgt.adapt, 'item', dmg).damage);
  if (tgt.boss) dmg = bosses.armor(sim, tgt, dmg);
  const tc = sim.heroCtx(tgt);
  if (tc) dmg = arenaKitOf(tc.heroId).hurtCap?.(sim, tc, tgt, dmg) ?? dmg;
  dmg = absorbWard(tgt, dmg, sim.time);
  const absorbed = Math.min(tgt.shield, dmg);
  tgt.shield -= absorbed;
  if (tgt.boss && absorbed > 0 && tgt.shield <= 0) bosses.shieldBroken(sim, tgt);
  const hpLoss = Math.min(tgt.hp, dmg - absorbed);
  tgt.hp -= hpLoss;
  tgt.hurtAt = sim.time;
  const killed = tgt.hp <= 0;
  sim.emit({ type: 'hit', t: sim.time, attacker: att.id, target: tgt.id, damage: hpLoss + absorbed, absorbed, heal: 0, kind: 'item', killed });
  if (killed) kill(sim, tgt);
  return hpLoss + absorbed;
}
