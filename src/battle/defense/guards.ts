/** Tướng phe địch: trấn thủ ở Công thành (ra sân, chọn đối thủ, đánh, hồi sinh), và phần ra đòn dùng chung với trận đánh làng. */
import type { DefenseSim } from '../DefenseSim';
import * as megumiDef from '../heroes/megumi/defense';
import * as combat from './combat';
import * as aid from './aid';
import { commanderDef } from './commander';
import * as solo from './solo';
import { spawnWukongClones } from '../heroes/wukong/defense';
import { WEAKEN_ATK_MULT } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { HEROES, SKILL_TUNING, type HeroId } from '../../config/heroes';
import {
  ALLY_SKILL_GAP_MS,
  allyKitFor,
  castFed,
  dimStrike,
  formHurt,
  formMods,
  engageOffset,
  killFed,
  kitHits,
  settleMoving,
  showsNow,
  spreadHeroes,
  hitGapOf,
  hitSkill,
  type AllyKitSkill,
} from '../../config/allyKit';
import { dropForms } from '../../config/giant';
import { soloCut, soloEdge, soloLanded, soloSafe, soloSlain } from '../../config/soloTraits';
import { heroStats } from '../../config/heroes';
import type { AllyHeroUnit } from '../BattleSim';
import { COMMANDER, FIELD } from '../../config/defense';
import { laneSide } from '../../config/lane';
import { absorbWard, blinded, defFactor, isDimmed, isSilenced, mend, rallyDamage } from '../../config/counters';
import { type DefenseUnit, type GuardFoe, GUARD_ZONE, GUARD_REVIVE_MS, LANE_MID } from './types';
import { defenseKitOf } from '../heroes/defenseKit';

/** Công thành: tướng trấn thủ đứng sau cổng địch, ra đánh khi quân ta tới gần. */
export function spawnGuards(sim: DefenseSim, list: readonly { heroId: HeroId; level: number; x?: number; y?: number }[]): void {
  const me = laneSide('enemy', sim.fieldWidth);
  const dy = [0, -50, 50];
  list.slice(0, 3).forEach((g, i) => {
    const st = heroStats(g.heroId, g.level);
    const homeX = g.x ?? me.gateX - 150 - i * 70;
    const homeY = g.y ?? LANE_MID + (dy[i] ?? 0);
    const u = sim.add({
      side: 'enemy',
      kind: -1,
      hero: null,
      enemyType: null,
      look: `hero:${g.heroId}`,
      name: `${HEROES[g.heroId].name} trấn thủ`,
      x: homeX,
      y: homeY,
      hp: Math.round(st.hp * sim.enemyBuff.hpMult),
      atk: Math.round(st.atk * sim.enemyBuff.atkMult),
      def: st.def,
      heal: 0,
      level: g.level,
      speed: st.moveSpeed * COMMANDER.speedMult,
      range: st.range,
      cooldownMs: st.attackInterval,
      windupMs: 260,
      actionMs: 520,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    u.guard = {
      heroId: g.heroId,
      slot: i,
      homeX,
      homeY,
      cd: [0, 1600 + i * 500, 4200 + i * 700, 7000 + i * 900, 8000 + i * 900],
      cast: null,
      action: null,
      nextAssist: 1800 + i * 500,
      reviveAt: 0,
      foe: null,
      dragon: false,
      hitsLeft: 0,
    };
  });
}

/** Mọi thứ của phe ta mà tướng trấn thủ đánh được: tướng thống lĩnh, lính, thợ mỏ và Phó tướng. */
export function guardFoes(sim: DefenseSim): GuardFoe[] {
  const out: GuardFoe[] = sim.allies();
  for (const sub of sim.allyHeroes) if (sub.alive) out.push(sub);
  return out;
}

export function hurtGuardFoe(sim: DefenseSim, f: GuardFoe, raw: number, by: DefenseUnit): number {
  if ('kind' in f) return combat.damageUnit(sim, f, raw, undefined, by);
  if (!f.alive || soloSafe(f, sim.time)) return 0;
  if (blinded(by, sim.time, () => sim.rand())) {
    sim.allyQueue.push({ type: 'miss', t: sim.time, x: f.x, y: f.y });
    return 0;
  }
  const taluc = SKILL_TUNING.taluc;
  if (f.dragon && !isDimmed(f, sim.time) && sim.heroRand() < taluc.chance) {
    // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
    sim.allyQueue.push({ type: 'parry', t: sim.time, allyId: f.id, x: f.x, y: f.y });
    sim.schedule(taluc.counterDelay, 0, () => {
      if (f.alive && f.dragon && by.alive && sim.sdist(f, by) <= f.range * formMods(f, sim.time).range * 1.8) subStrike(sim, f, by, taluc.counterMult, false);
    });
    return 0;
  }
  const me = solo.fighterOf(f);
  const loss = Math.min(f.hp, absorbWard(f, formHurt(f, raw * rallyDamage(by, sim.time) * soloCut(f, f, solo.worldOf(sim, me)), sim.time), sim.time));
  f.hp -= loss;
  f.hurtAt = sim.time;
  if (loss > 0) solo.wasHit(sim, me, by);
  if (f.hp <= 0 && !solo.rises(sim, me)) subDown(sim, f);
  return loss;
}

/** Phó tướng gục: chờ hồi sinh, Kael hết dạng rồng, thức thần của Megumi về bóng (trừ Mahoraga). */
export function subDown(sim: DefenseSim, a: AllyHeroUnit & { reviveAt: number }): void {
  a.alive = false;
  a.deadAt = sim.time;
  a.reviveAt = sim.time + 14_000;
  dropForms(a);
  defenseKitOf(a.heroId).onSideDown?.(sim, 'ally');
}

/** Một đòn của Phó tướng lên một quái, kèm nội tại, hệ số và hút máu của dạng đang mang. `sk`: chiêu đang ra, thiếu là đòn đánh thường. */
export function subStrike(sim: DefenseSim, a: AllyHeroUnit & { reviveAt: number }, e: DefenseUnit, mult: number, isAssist: boolean, sk?: AllyKitSkill): void {
  if (!e.alive) return;
  if (blinded(a, sim.time, () => sim.rand())) {
    sim.allyQueue.push({ type: 'miss', t: sim.time, x: e.x, y: e.y });
    return;
  }
  const m = formMods(a, sim.time);
  const w = solo.worldOf(sim, solo.fighterOf(a));
  const edge = soloEdge(a, a, e, sk, w);
  const raw = a.atk * m.atk * mult * edge.mult * rallyDamage(a, sim.time);
  const dealt = combat.damageUnit(sim, e, raw, edge.pierce ? e.def * (1 - edge.pierce) : undefined, undefined, `${a.heroId}:${sk?.skillId ?? 'basic'}`, false, a);
  if (m.lifesteal > 0) mend(a, dealt * m.lifesteal, sim.time);
  const ray = dealt > 0 ? soloLanded(a, a, e, dealt, edge.crit, sk, w) : null;
  if (!e.alive && !e.struct) {
    killFed(a, sim.time);
    soloSlain(a, a, sk, w);
  } else if (e.alive && sim.dimmable(e)) dimStrike(a.heroId, a.level, a, e, sim.time);
  sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dealt, isAssist, skillId: sk?.skillId });
  if (ray && e.alive) subStrike(sim, a, e, ray.mult, isAssist, ray);
}

/** Giáp thật của một đích, để tính phần giáp bị xuyên qua và ước lượng đòn kết liễu. */
export const armourOf = (sim: DefenseSim, f: GuardFoe): number =>
  ('kind' in f ? (f.hero ? commanderDef(sim) : f.def) : f.def * formMods(f, sim.time).def) * defFactor(f, sim.time);

/** Một đòn của tướng phe địch lên một đích phe ta. Cùng nội tại và hệ số với Phó tướng. */
export function guardStrike(sim: DefenseSim, u: DefenseUnit, f: GuardFoe, mult: number, isAssist: boolean, sk?: AllyKitSkill): void {
  if (!f.alive) return;
  const g = u.guard!;
  const m = formMods({ ...g, hp: u.hp, maxHp: u.maxHp }, sim.time);
  const w = solo.worldOf(sim, solo.fighterOf(u));
  const edge = soloEdge(g, u, f, sk, w);
  const armour = edge.pierce ? armourOf(sim, f) : 0;
  const through = (100 + armour) / (100 + armour * (1 - edge.pierce));
  const dealt = hurtGuardFoe(sim, f, u.atk * m.atk * (u.weakenUntil > sim.time ? WEAKEN_ATK_MULT : 1) * mult * edge.mult * through, u);
  if (m.lifesteal > 0) mend(u, dealt * m.lifesteal, sim.time);
  const ray = dealt > 0 ? soloLanded(g, u, f, dealt, edge.crit, sk, w) : null;
  if (!f.alive) {
    killFed(g, sim.time);
    soloSlain(g, u, sk, w);
  } else if (!('kind' in f) || sim.dimmable(f)) dimStrike(g.heroId, u.level, u, f, sim.time);
  sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: u.id, heroId: g.heroId, fromX: u.x, fromY: u.y, x: f.x, y: f.y, damage: dealt, isAssist, skillId: sk?.skillId });
  if (ray && f.alive) guardStrike(sim, u, f, ray.mult, isAssist, ray);
}

export function tickGuards(sim: DefenseSim, dt: number): void {
  if (!sim.lane || sim.ended) return;
  const guards = sim.units.filter((u) => u.guard);
  if (!guards.length) return;
  const before = guards.map((u) => ({ x: u.x, y: u.y }));
  const castleUp = (sim.foeCastle?.hp ?? 0) > 0;
  const me = laneSide('enemy', sim.fieldWidth);
  for (const u of guards) {
    const g = u.guard!;
    if (!u.alive) {
      if (!g.reviveAt) g.reviveAt = sim.time + GUARD_REVIVE_MS;
      if (castleUp && sim.time >= g.reviveAt) {
        u.alive = true;
        u.hp = u.maxHp;
        u.x = g.homeX;
        u.y = g.homeY;
        u.impact = 0;
        u.actionEnd = 0;
        u.born = sim.time;
        u.stunnedUntil = 0;
        u.burnUntil = 0;
        u.slowedUntil = 0;
        u.wetUntil = 0;
        u.weakenUntil = 0;
        g.action = null;
        g.cast = null;
        g.foe = null;
        g.reviveAt = 0;
        g.nextAssist = sim.time + 1200;
      }
      continue;
    }
    u.moving = false;
    solo.tick(sim, solo.fighterOf(u));
    if (u.impact && sim.time >= u.impact) {
      u.impact = 0;
      resolveGuardAction(sim, u);
    }
    if (sim.time < u.stunnedUntil) {
      u.impact = 0;
      u.actionEnd = 0;
      g.action = null;
      continue;
    }
    if (sim.time < u.actionEnd) continue;
    g.action = null;
    g.cast = null;
    const range = u.range;

    const foes = guardFoes(sim).filter(
      (f) => Math.hypot(f.x - g.homeX, (f.y - g.homeY) * 1.4) <= GUARD_ZONE || Math.hypot(f.x - u.x, (f.y - u.y) * 1.4) <= range + 60,
    );
    const spd = u.speed * (sim.time < u.slowedUntil ? 0.55 : 1);
    const moveTo = (gx: number, gy: number, stop: number) => {
      const dx = gx - u.x;
      const dy = gy - u.y;
      const d = Math.hypot(dx, dy);
      if (d <= stop) return;
      const r = Math.min(1, (spd * dt) / d);
      u.x += dx * r;
      u.y += dy * r;
      u.moving = true;
      if (Math.abs(dx) > 3) u.facing = dx >= 0 ? 1 : -1;
    };
    if (!foes.length) {
      moveTo(g.homeX, g.homeY, 8);
      if (!u.moving) u.facing = -1;
      continue;
    }
    const target = foes.sort((p, q) => Math.hypot(p.x - u.x, (p.y - u.y) * 1.4) - Math.hypot(q.x - u.x, (q.y - u.y) * 1.4))[0];
    const dist = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
    if (Math.abs(target.x - u.x) > 3) u.facing = target.x >= u.x ? 1 : -1;
    g.foe = target;

    // Câm lặng (trang bị Mộng Hồ Tiêu): tướng trấn thủ chỉ đánh thường.
    if (!isSilenced(u, sim.time) && sim.time >= g.nextAssist) {
      const self = solo.fighterOf(u);
      const sk = solo.choose(sim, self, allyKitFor(g.heroId, u.level), target, dist, () => true);
      if (sk) {
        g.cast = sk;
        g.hitsLeft = sk.hits ?? 1;
        g.action = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
        u.actionStart = sim.time;
        u.impact = sim.time + sk.impactMs;
        u.actionEnd = sim.time + sk.castMs;
        g.cd[sk.slot] = sim.time + sk.cooldownMs;
        g.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
        const from = u.x;
        if (sk.dash) {
          const gap = Math.max(sk.dashGap ?? 40, Math.abs(target.x - u.x) - sk.dash);
          u.x = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x - u.facing * gap));
          u.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, u.y + (target.y - u.y) * 0.5));
          if (gap < 0) u.facing = u.facing === 1 ? -1 : 1;
        }
        solo.begin(sim, self, sk, target, from);
        continue;
      }
    }

    if (dist <= range + 14) {
      if (sim.time >= u.next) {
        g.action = 'basic';
        u.actionStart = sim.time;
        u.impact = sim.time + u.windupMs;
        u.actionEnd = sim.time + u.actionMs;
        u.next = sim.time + Math.round(u.cooldownMs);
        u.swings++;
      }
    } else {
      const off = engageOffset(range, g.slot);
      const side = u.x <= target.x ? -1 : 1;
      const gx = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x + side * off.dx));
      const gy = Math.max(sim.laneTop + 10, Math.min(sim.laneBottom - 10, target.y + off.dy));
      moveTo(gx, gy, 6);
    }
  }
  spreadHeroes(null, guards, { minX: FIELD.gateX, maxX: me.gateX + 20, minY: sim.laneTop, maxY: sim.laneBottom });
  settleMoving(guards, before, 0.012 * dt);
}

/** Lãnh Địa Mặt Trăng của Chú Cuội phe địch: mỗi giây hồi máu phe địch, ánh trăng làm mất máu quân ta. */
export function tickFoeMoon(sim: DefenseSim, guards: readonly DefenseUnit[]): void {
  if (!sim.isFoeMoonActive() || sim.time < sim.foeMoonTickAt) return;
  const cfg = CHUCUOI_TUNING.caydalentrang;
  sim.foeMoonTickAt += cfg.tickEveryMs;
  const heal = (o: DefenseUnit, pct: number) => {
    if (o.alive) o.hp = Math.min(o.maxHp, o.hp + Math.max(1, Math.round(o.maxHp * pct)));
  };
  for (const o of guards) heal(o, cfg.heroHealPctPerSec);
  for (const o of sim.army('enemy')) heal(o, cfg.troopHealPctPerSec);
  const caster = guards.find((o) => o.guard!.heroId === 'chucuoi');
  if (!caster) return;
  for (const f of guardFoes(sim)) guardStrike(sim, caster, f, cfg.moonDotMult, true, allyKitFor('chucuoi', caster.level)[0]);
}

/**
 * Chiêu của tướng địch làm choáng `f`. Tướng thống lĩnh của người chơi không bị, để tay điều khiển vẫn chạy.
 * Phó tướng chỉ bị khi tướng địch dùng đủ bộ chiêu (Thử trận), vì ở đó hai phe phải như nhau.
 */
export function stunByGuard(sim: DefenseSim, f: GuardFoe, ms: number): void {
  if ('kind' in f ? f.hero : !sim.cfg.foeFullKit) return;
  f.stunnedUntil = Math.max(f.stunnedUntil ?? 0, sim.time + ms);
}

/** Đòn của tướng trấn thủ chạm mục tiêu: đánh thường hoặc một chiêu trong bộ chiêu. */
export function resolveGuardAction(sim: DefenseSim, u: DefenseUnit): void {
  const g = u.guard!;
  const me = solo.fighterOf(u);
  if (g.cast?.summon && g.action !== 'basic') {
    megumiDef.subSummon(sim, u, g.cast, 'enemy');
    return;
  }
  const foes = guardFoes(sim);
  const primary = g.foe?.alive ? g.foe : foes.sort((p, q) => Math.abs(p.x - u.x) - Math.abs(q.x - u.x))[0];
  if (!primary) return;
  const whole = g.cast;
  const sk = whole && hitSkill(whole, g.hitsLeft);
  if (!sk || g.action === 'basic') {
    if (Math.hypot(primary.x - u.x, (primary.y - u.y) * 1.4) <= u.range * formMods({ ...g, hp: u.hp, maxHp: u.maxHp }, sim.time).range + 60) solo.swing(sim, me, primary);
    return;
  }
  if (sk.shape !== 'field') u.facing = primary.x >= u.x ? 1 : -1;
  const beat = (sk.hits ?? 1) - g.hitsLeft;
  const first = beat <= 0;
  const last = g.hitsLeft <= 1;
  const show = showsNow(sk, g.hitsLeft);
  if (g.hitsLeft > 1) {
    g.hitsLeft--;
    u.impact = sim.time + hitGapOf(sk, g.hitsLeft);
  }
  if (sim.cfg.foeFullKit && sk.skillId === 'caydalentrang') {
    const cfg = CHUCUOI_TUNING.caydalentrang;
    if (!sim.isFoeMoonActive()) sim.foeMoonTickAt = sim.time + cfg.tickEveryMs;
    sim.foeMoonUntil = sim.time + cfg.domainDuration;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'moonDomain', x: u.x, y: u.y, on: true });
  }
  if (sk.clones) spawnWukongClones(sim, sk.clones.count, sk.clones.life, u);
  const hitTargets: { x: number; y: number }[] = [];
  for (const { foe: f, mult } of kitHits(sk, g, u, primary, foes, beat, solo.FIELD)) {
    if (!f.alive) continue;
    if ('kind' in f) {
      if (sk.burnMs && !f.hero) {
        f.burnUntil = sim.time + sk.burnMs;
        f.burnTickAt = sim.time + 1000;
        f.burnDmg = Math.max(1, Math.round(u.atk * formMods({ ...g, hp: u.hp, maxHp: u.maxHp }, sim.time).atk * sk.burnMult!));
      }
      if (sk.slowMs) f.slowedUntil = Math.max(f.slowedUntil, sim.time + sk.slowMs);
      if (sk.rootMs || sk.pushPx || sk.yank) aid.hinder(sim, u, f, { rootMs: sk.rootMs, pushPx: sk.pushPx, yank: sk.yank }, primary);
    }
    if (sk.stunMs) stunByGuard(sim, f, sk.stunMs);
    hitTargets.push({ x: f.x, y: f.y });
    guardStrike(sim, u, f, mult, true, sk);
    if (sk.devour && 'kind' in f && f.alive && sim.controllable(f) && f.hp <= f.maxHp * sk.devour) guardStrike(sim, u, f, (f.maxHp * 20) / u.atk, true, sk);
  }
  if (first) solo.linger(sim, me, sk, { x: primary.x, y: primary.y });
  if (hitTargets.length) castFed(g, sk, last, sim.time);
  aid.squadAid(sim, 'enemy', u, sk, first, last);
  if (!show) return;
  const healPct = (sk.selfHealPct ?? 0) + (sk.teamHealPct ?? 0);
  if (healPct > 0 && u.hp < u.maxHp) {
    const gain = Math.min(u.maxHp - u.hp, Math.max(1, Math.round(u.maxHp * healPct)));
    u.hp += gain;
    sim.guardQueue.push({ type: 'heal', t: sim.time, x: u.x, y: u.y, amount: gain });
  }
  if (sk.teamHealPct) {
    for (const e of sim.army('enemy')) {
      if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + Math.max(1, Math.round(e.maxHp * sk.teamHealPct)));
    }
  }
  sim.guardQueue.push({
    type: 'assist',
    t: sim.time,
    allyId: u.id,
    heroId: g.heroId,
    x: u.x,
    y: u.y,
    toX: primary.x,
    toY: primary.y,
    facing: u.facing,
    targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
    skillId: sk.skillId,
    slot: sk.slot,
  });
}
