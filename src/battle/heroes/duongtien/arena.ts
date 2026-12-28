/** Dương Tiễn ở Đấu trường: đao ba mũi xuyên hàng, hóa ưng, bổ núi, Khai Thiên Nhãn dừng hình cả sân rồi hóa Pháp Tướng (`arenaForm.ts`). */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import { ARENA, type AnyHitKind, type Unit } from '../../arena/types';
import { healFactor } from '../../../config/counters';
import { DUONGTIEN_TUNING as T, dropGiant, feedGiant, giantCap, giantPower, isGiant, moveGiant } from '../../../config/duongtien';
import { aim, announce, cue, fitX, fitY, gain, inCircle, slow, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';
import * as form from './arenaForm';

type Spot = { x: number; y: number };

/** Đòn được đếm cho Thần Nhãn Thấu Thị. Tia mắt, mũi đao xuyên ra sau và tuyệt kỹ không tự đếm thêm cho mình. */
const COUNTED: ReadonlySet<AnyHitKind> = new Set<AnyHitKind>(['duongtienBasic', 'duongtienSkill1', 'duongtienSkill2', 'duongtienQuake']);
/** Đòn của kỹ năng: có Thần Nhãn Thấu Thị thì không gạt được. Tuyệt kỹ và tia mắt vốn đã vậy ở mọi cấp. */
const SKILL_HITS: ReadonlySet<AnyHitKind> = new Set<AnyHitKind>(['duongtienSkill1', 'duongtienSkill2', 'duongtienQuake', 'duongtienGiantSkill1', 'duongtienYank', 'duongtienGiantSkill2']);

/** Tam Tiêm Đao: đâm xuyên qua đích. */
function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'duongtienBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    const behind = sim.foes(h).filter((e) => {
      const past = (e.x - tgt.x) * h.facing;
      return e !== tgt && past > 0 && past <= t.pierceReach + sim.bodyExtra(h, e) && Math.abs(e.y - tgt.y) <= t.pierceHalfY;
    });
    combat.dealDamage(sim, h, tgt, t.mult, 'duongtienBasic');
    for (const e of behind) combat.dealDamage(sim, h, e, t.pierceMult, 'duongtienPierce');
  });
}

/** Chiêu 1: Hóa Ưng. Vọt lên thành chim ưng, bổ nhào xuống trước mặt đích và làm choáng cả vùng. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.hoaung;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= c.range + sim.bodyExtra(h, near) ? near : null;
  const dir = h.facing;
  const spot = (): Spot => (prey ? { x: fitX(prey.x - dir * (c.gap + sim.bodyExtra(h, prey))), y: fitY(prey.y) } : { x: fitX(h.x + dir * 300), y: h.y });
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const to = spot();
  const a = sim.beginAction(h, 'duongtienSkill1', c.duration, prey?.id);
  a.dash = { fromX: h.x, fromY: h.y, toX: to.x, toY: to.y, startOffset: c.riseAt, endOffset: c.hitAt };
  h.dodgeFrom = a.start + c.riseAt;
  h.dodgeUntil = a.start + c.hitAt + 60;
  h.nextAttack = a.end + 40;
  announce(sim, h, 'duongtien', 1, to.x, to.y);
  sim.schedule(a.start + c.riseAt, a.token, () => {
    if (!prey?.alive || !a.dash) return;
    const p = spot();
    a.dash.toX = p.x;
    a.dash.toY = p.y;
  });
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const struck = inCircle(sim, h, { x: h.x + dir * c.gap * 0.6, y: h.y }, c.radius);
    if (!struck.length) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    for (const e of struck) {
      combat.dealDamage(sim, h, e, c.mult, 'duongtienSkill1');
      stun(sim, e, c.stunMs);
    }
    gain(h, c.energyGain);
  });
}

/** Chiêu 2: Phách Sơn. Búa ánh sáng bổ nứt một đường dài, rồi đường nứt bùng lên hất choáng kẻ còn đứng trên đó. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.phachson;
  const near = aim(sim);
  const dir = h.facing;
  const y = near ? fitY(h.y + Math.max(-70, Math.min(70, near.y - h.y))) : h.y;
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'duongtienSkill2', c.duration, near?.id);
  h.nextAttack = a.end + 60;
  announce(sim, h, 'duongtien', 2, fitX(h.x + dir * c.reach, 10), y);
  const onCrack = (): Unit[] =>
    sim.foes(h).filter((e) => {
      const fwd = (e.x - h.x) * dir;
      return fwd > -30 && fwd <= c.reach + sim.bodyExtra(h, e) && Math.abs(e.y - y) <= c.halfY;
    });
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const struck = onCrack();
    for (const e of struck) {
      combat.dealDamage(sim, h, e, c.mult, 'duongtienSkill2');
      slow(sim, e, c.slowMs);
    }
    if (struck.length) gain(h, c.energyGain);
  });
  sim.schedule(a.start + c.quakeAt, a.token, () => {
    for (const e of onCrack()) {
      combat.dealDamage(sim, h, e, c.quakeMult, 'duongtienQuake');
      stun(sim, e, c.stunMs);
    }
  });
}

/**
 * Chiêu 3: Khai Thiên Nhãn. Cả sân dừng hình tới `burstAt`: mắt mở trên trời, tia sáng quét qua từng người,
 * mắt khép lại thành một nhát chém ngang sân, lặng một nhịp rồi sát thương mới nổ. Không né và không gạt được.
 */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.thiennhan;
  aim(sim);
  const dir = h.facing;
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'duongtienSkill3', c.duration);
  h.dodgeFrom = sim.time;
  h.dodgeUntil = a.end;
  h.nextAttack = a.end;
  sim.cinematicUntil = a.start + c.burstAt;
  sim.cinematicBy = h.id;
  const from = dir > 0 ? 0 : ARENA.width;
  announce(sim, h, 'duongtien', 3, ARENA.width - from, h.y);
  sim.schedule(a.start + c.sweepAt, a.token, () => {
    for (const e of sim.foes(h)) {
      const pass = sim.time + (Math.abs(e.x - from) / ARENA.width) * c.sweepMs;
      for (let i = 0; i < c.sweepHits; i++) {
        sim.schedule(pass + i * c.sweepGap, a.token, () => combat.dealDamage(sim, h, e, c.sweepMult, 'duongtienSkill3', undefined, i + 1));
      }
    }
  });
  sim.schedule(a.start + c.burstAt, a.token, () => {
    let felled = false;
    for (const e of sim.foes(h)) {
      combat.dealDamage(sim, h, e, c.cutMult, 'duongtienCut');
      stun(sim, e, c.stunMs);
      felled ||= !e.alive;
    }
    if (sim.ended || !h.alive) return;
    if (felled) {
      sim.cinematicUntil = sim.time + c.killPause;
      sim.cinematicBy = h.id;
    }
    if (sim.can(h.level, 'phaptuong')) form.grow(sim, h);
  });
}

/** Thần Nhãn Thấu Thị: mắt thứ ba phóng một tia vào kẻ vừa trúng đòn, nó gục rồi thì vào kẻ gần nhất. */
function ray(sim: BattleSim, h: Unit, first: Unit): void {
  if (sim.ended || !h.alive || h.look !== 'duongtien') return;
  const tgt = first.alive ? first : sim.nearest(h);
  if (!tgt) return;
  cue(sim, h, 'duongtien', 'ray', h, tgt);
  combat.dealDamage(sim, h, tgt, T.thauthi.mult, 'duongtienRay');
}

export const arenaKit: ArenaHeroKit = {
  triKit(sim, def) {
    const giant = isGiant(sim.hero);
    const [one, two, three] = giant ? form.FORM_SKILLS : [startSkill1, startSkill2, startSkill3];
    return makeTriKit(def, (h, t) => (giant ? form.startSweep : startBasic)(sim, h, t), () => one(sim), () => two(sim), () => three(sim));
  },
  autoThink(sim, h, d) {
    if (isGiant(h)) form.autoThink(sim, d);
    else if (d <= 620 && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 380 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 450 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  // Bát Cửu Huyền Công: gỡ khống chế, hồi máu và mọc khiên khi máu thấp.
  autoShield(sim, h) {
    if (isGiant(h) || !sim.can(h.level, 'huyencong')) return;
    const c = T.huyencong;
    const before = h.cooldowns.shield;
    combat.raiseShield(sim, h, c);
    if (h.cooldowns.shield === before) return;
    form.breakFree(h);
    aid.heal(sim, h, h.maxHp * c.healPct);
    cue(sim, h, 'duongtien', 'mystic', h, h, 0, c.duration);
  },
  tick: form.keep,
  steadfast: (_sim, u) => isGiant(u),
  queues: true,
  seesThrough: (sim, ac, att, kind) => SKILL_HITS.has(kind) && sim.canAt(ac, att.level, 'thauthi'),
  reachMult: (_sim, u) => (isGiant(u) ? T.phaptuong.reach : 1),
  aspd: (_sim, _hc, u) => (isGiant(u) ? T.phaptuong.aspd : 0),
  attackMods(sim, _ac, att, _tgt, kind, hit) {
    if (isGiant(att)) hit.raw *= giantPower(att, sim.time).dmg;
    if (kind === 'duongtienRay') hit.armorFactor *= 1 - T.thauthi.pierce;
  },
  hurtRaw: (_sim, _tc, tgt, raw) => (isGiant(tgt) ? raw * (1 - T.vanphap.cut) : raw),
  hurtCap(sim, _tc, tgt, dmg) {
    const most = giantCap(tgt, tgt.maxHp, dmg);
    if (most < dmg) cue(sim, tgt, 'duongtien', 'ward', tgt);
    return most;
  },
  extraHeal(sim, _ac, att, dealt) {
    const steal = isGiant(att) ? giantPower(att, sim.time).lifesteal : 0;
    const got = Math.min(att.maxHp - att.hp, Math.round(dealt * steal * healFactor(att, sim.time)));
    att.hp += got;
    return got;
  },
  onHitLanded(sim, ac, att, tgt, kind) {
    if (!COUNTED.has(kind) || !sim.canAt(ac, att.level, 'thauthi')) return;
    att.pearl++;
    if (att.pearl < T.thauthi.every) return;
    att.pearl = 0;
    sim.schedule(sim.time + T.thauthi.delayMs, 0, () => ray(sim, att, tgt));
  },
  // Phong Thần Bảng: hạ được một kẻ thì Pháp Tướng kéo dài thêm và hồi năng lượng.
  onKill(sim, _ac, att, tgt) {
    if (!isGiant(att)) return;
    feedGiant(att, sim.time);
    gain(att, T.phongthan.energy);
    cue(sim, att, 'duongtien', 'enroll', tgt, att);
  },
  // Đổi tướng giữa lúc hóa Pháp Tướng: dạng đó đi theo Dương Tiễn sang vai mới.
  onBecameSub(sim, _fromId, _from, to) {
    const h = sim.player.hero;
    if (to.alive) moveGiant(h, to);
    else dropGiant(h);
  },
  onBecameCommander(_sim, _fromId, from, to) {
    if (!isGiant(from)) return;
    moveGiant(from, to);
    to.scale = T.phaptuong.size;
  },
  onEnd: form.shrink,
};
