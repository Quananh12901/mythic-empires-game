/** Vân Long ở Đấu trường: đánh thường và ba chiêu bấm. */
import type { BattleSim } from '../../BattleSim';
import * as movement from '../../arena/movement';
import * as combat from '../../arena/combat';
import { SKILL_TUNING } from '../../../config/heroes';
import { longchauMult, VANLONG_TUNING } from '../../../config/vanlong';
import { ARENA, type Unit } from '../../arena/types';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';
import { HEROES, heroTierOf } from '../../../config/heroes';
import { vanlongGrow } from '../../../config/vanlong';

/** Đánh thường Thủy Tức: phun tia nước, trúng ở hitAt (tầm xa nên không lướt tới). */
export function startVanlongBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = VANLONG_TUNING.basic;
  const a = sim.beginAction(h, 'vanlongBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (tgt) combat.dealDamage(sim, h, tgt, t.mult, 'vanlongBasic');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
  });
}

/** Chiêu 1 Vân Long: Thủy Long Quyển. Vòi nước xoáy trước mặt, mỗi nhịp gây sát thương và kéo đối thủ về phía rồng. */
export function startVanlongSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = VANLONG_TUNING.thuylongquyen;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  // Tâm xoáy luôn cách rồng ít nhất một bán kính để vòi nước không đè lên chính rồng khi đối thủ đứng sát;
  // vùng trúng đòn vẫn phủ từ trước mặt rồng tới tâm xoáy nên đối thủ đứng sát vẫn bị cuốn.
  const gap = target && Math.abs(target.x - h.x) <= c.reach + c.radius ? Math.max(c.radius, Math.abs(target.x - h.x)) : c.reach;
  const cx = Math.min(ARENA.width - 40, Math.max(40, h.x + h.facing * gap));
  const cy = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, target.y)) : h.y;

  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'vanlongSkill1', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'vanlong', slot: 1, x: h.x, y: h.y, toX: cx, toY: cy, facing: h.facing });

  let hitAny = false;
  // Giữ hướng lúc thi triển: rồng có quay người giữa chừng thì vòi nước vẫn ở chỗ cũ.
  const dir = h.facing;
  for (let k = 0; k < c.ticks; k++) {
    sim.schedule(a.start + c.firstTickAt + k * c.tickEvery, a.token, () => {
      for (const e of sim.foes(h)) {
        // Vòi nước quét cả vùng trước mặt rồng (tới tâm xoáy + bán kính), nên đối thủ bị kéo lại gần vẫn còn trong xoáy.
        const fwd = (e.x - h.x) * dir;
        if (fwd < -20 || fwd > Math.abs(cx - h.x) + c.radius || Math.abs(e.y - cy) > c.radius * 0.6) continue;
        hitAny = true;
        combat.dealDamage(sim, h, e, c.multPerTick, 'vanlongVortex');
        if (!e.alive) continue;
        // Kéo về phía rồng nhưng không kéo qua rồng và không gần hơn minGap.
        const side = Math.sign(e.x - h.x) || dir;
        const gap = Math.abs(e.x - h.x);
        const pulled = Math.max(c.minGap, gap - c.pullPx);
        if (pulled < gap) e.x = Math.min(ARENA.width - movement.edge(e), Math.max(movement.edge(e), h.x + side * pulled));
      }
      if (k === c.ticks - 1 && hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }
}

/** Chiêu 2 Vân Long: Long Châu Lôi Kích. Ngọc phóng sét nhảy qua các đối thủ gần nhau, mạnh theo số tầng đã nạp. */
export function startVanlongSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = VANLONG_TUNING.longchau;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'vanlongSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  const toX = target ? target.x : h.x + h.facing * c.range;
  const toY = target ? target.y : h.y;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'vanlong', slot: 2, x: h.x, y: h.y, toX, toY, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    let mult = longchauMult(h.pearl);
    h.pearl = 0;
    let from: Unit = h;
    const struck = new Set<number>();
    for (let i = 0; i < c.chainTargets; i++) {
      let next: Unit | null = null;
      let bd = Infinity;
      for (const e of sim.foes(h)) {
        if (struck.has(e.id)) continue;
        const d = sim.dist(from, e);
        if (d <= (i === 0 ? c.range : c.chainRadius) && d < bd) {
          bd = d;
          next = e;
        }
      }
      if (!next) break;
      struck.add(next.id);
      combat.dealDamage(sim, h, next, mult, 'vanlongBolt');
      mult *= c.chainFalloff;
      from = next;
    }
    if (struck.size) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 3 (Tuyệt kỹ) Vân Long: Cửu Thiên Lôi Vũ. Mưa sấm trút từng đợt xuống mọi đối thủ trên chiến trường. */
export function startVanlongSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = VANLONG_TUNING.cuuthienloivu;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'vanlongSkill3', c.duration, target?.id);
  h.nextAttack = a.end + 100;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'vanlong', slot: 3, x: h.x, y: h.y, toX: ARENA.width / 2, toY: h.y, facing: h.facing });

  for (let k = 0; k < c.strikes; k++) {
    // Hẹn giờ không gắn token: mây sấm đã gọi thì vẫn trút xuống dù rồng bị ngắt động tác.
    sim.schedule(a.start + c.firstStrikeAt + k * c.strikeEvery, 0, () => {
      if (sim.ended || !h.alive) return;
      const last = k === c.strikes - 1;
      for (const e of sim.foes(h)) {
        combat.dealDamage(sim, h, e, c.multPerStrike, 'vanlongStorm');
        // Đợt sấm cuối làm choáng.
        if (last && e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + c.lastStrikeStunMs);
      }
    });
  }
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) =>
    makeTriKit(def, (h, t) => startVanlongBasic(sim, h, t), () => startVanlongSkill1(sim), () => startVanlongSkill2(sim), () => startVanlongSkill3(sim)),
  // Vân Long lớn dần theo bậc nên thân rộng hơn người thường.
  wideHalf: (level) => 52 * vanlongGrow(heroTierOf(level, HEROES.vanlong)),
  autoThink(sim, _h, d) {
    if (sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= VANLONG_TUNING.longchau.range && (sim.pearlStacks() >= 2 || d <= 320) && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= VANLONG_TUNING.thuylongquyen.reach + 130 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near),
  // Vân Long Hộ Thể: máu dưới ngưỡng thì cuộn mây che thân.
  autoShield(sim, h) {
    if (!sim.can(h.level, 'vanlonghothe')) return;
    combat.raiseShield(sim, h, VANLONG_TUNING.vanlonghothe);
  },
  // Thần Long Chi Uy: sét đánh trúng đối thủ đang ướt mạnh hơn.
  attackMods(sim, ac, att, tgt, kind, hit) {
    if (!sim.canAt(ac, att.level, 'thanlongchiuy')) return;
    const shock = kind === 'vanlongBolt' || kind === 'vanlongStorm';
    if (shock && tgt.wetUntil > sim.time) hit.raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
  },
  onHitLanded(sim, ac, att, tgt, kind) {
    const ultStorm = kind === 'vanlongStorm';
    // Long Châu: mỗi đòn trúng (trừ tia sét và mưa sấm) nạp một tầng sấm vào ngọc.
    if (kind !== 'vanlongBolt' && !ultStorm && sim.canAt(ac, att.level, 'longchau')) att.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, att.pearl + 1);
    // Thần Long Chi Uy: đòn nước làm đối thủ ướt.
    if ((kind === 'vanlongBasic' || kind === 'vanlongVortex') && sim.canAt(ac, att.level, 'thanlongchiuy')) {
      tgt.wetUntil = Math.max(tgt.wetUntil, sim.time + VANLONG_TUNING.thanlongchiuy.wetMs);
    }
  },
  allyAssist(sim, _a, foes, primary, hitFoe) {
    const chain = [...foes].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, 3);
    for (const e of chain) {
      e.wetUntil = Math.max(e.wetUntil, sim.time + VANLONG_TUNING.thanlongchiuy.wetMs);
      hitFoe(e, 1.85);
    }
    return true;
  },
};
