/** Tướng giữ thành của phe địch trong Công thành: ra sân, chọn đối thủ, đánh, hồi sinh và Lãnh Địa Mặt Trăng của Chú Cuội phe địch. */
import type { DefenseSim } from '../DefenseSim';
import * as megumiDef from '../heroes/megumi/defense';
import * as combat from './combat';
import { WEAKEN_ATK_MULT } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { HEROES, heroStats, SKILL_TUNING, type HeroId } from '../../config/heroes';
import {
  ALLY_SKILL_GAP_MS,
  allyKitFor,
  canSubDragon,
  dragonMods,
  subKitFor,
  allyKitTargets,
  engageOffset,
  settleMoving,
  spreadHeroes,
} from '../../config/allyKit';
import type { AllyHeroUnit } from '../BattleSim';
import { COMMANDER, FIELD } from '../../config/defense';
import { MINER_KIND, laneSide } from '../../config/lane';
import { absorbWard, healFactor, isSilenced, rallyDamage } from '../../config/counters';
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
      hp: Math.round(st.hp * COMMANDER.hpMult * 0.8 * sim.enemyBuff.hpMult),
      atk: Math.round(st.atk * COMMANDER.atkMult * 0.78 * sim.enemyBuff.atkMult),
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
      cd: [0, 1600 + i * 500, 4200 + i * 700, 7000 + i * 900],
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
  if (!f.alive) return 0;
  const taluc = SKILL_TUNING.taluc;
  if (f.dragon && sim.heroRand() < taluc.chance) {
    // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
    sim.allyQueue.push({ type: 'parry', t: sim.time, allyId: f.id, x: f.x, y: f.y });
    sim.schedule(taluc.counterDelay, 0, () => {
      if (f.alive && f.dragon && by.alive && sim.sdist(f, by) <= f.range * dragonMods(f).range * 1.8) subStrike(sim, f, by, taluc.counterMult, false);
    });
    return 0;
  }
  const loss = Math.min(f.hp, absorbWard(f, Math.max(1, Math.round((raw * 100) / (100 + f.def * dragonMods(f).def))), sim.time));
  f.hp -= loss;
  f.hurtAt = sim.time;
  if (f.hp <= 0) subDown(sim, f);
  return loss;
}

/** Phó tướng gục: chờ hồi sinh, Kael hết dạng rồng, thức thần của Megumi về bóng (trừ Mahoraga). */
export function subDown(sim: DefenseSim, a: AllyHeroUnit & { reviveAt: number }): void {
  a.alive = false;
  a.deadAt = sim.time;
  a.reviveAt = sim.time + 14_000;
  a.dragon = false;
  defenseKitOf(a.heroId).onSideDown?.(sim, 'ally');
}

/** Một đòn của Phó tướng lên một quái (kèm hệ số và hút máu dạng rồng). */
export function subStrike(sim: DefenseSim, a: AllyHeroUnit, e: DefenseUnit, mult: number, isAssist: boolean): void {
  const m = dragonMods(a);
  const dealt = combat.damageUnit(sim, e, a.atk * m.atk * mult * rallyDamage(a, sim.time), undefined, undefined, `${a.heroId}:${a.castSkill?.skillId ?? 'basic'}`);
  if (m.lifesteal > 0) a.hp = Math.min(a.maxHp, a.hp + Math.round(dealt * m.lifesteal * healFactor(a, sim.time)));
  sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dealt, isAssist });
}

export function tickGuards(sim: DefenseSim, dt: number): void {
  if (!sim.lane || sim.ended) return;
  const guards = sim.units.filter((u) => u.guard);
  if (!guards.length) return;
  const before = guards.map((u) => ({ x: u.x, y: u.y }));
  const castleUp = (sim.foeCastle?.hp ?? 0) > 0;
  const me = laneSide('enemy', sim.fieldWidth);
  // Đấu người chơi: tướng trấn thủ dùng bộ chiêu thật như Phó tướng (hóa rồng, thức thần, Lãnh Địa Mặt Trăng).
  const real = !!sim.lane.pvp;
  tickFoeMoon(sim, guards);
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
    if (g.action === 'transform') g.dragon = true;
    g.action = null;
    g.cast = null;
    const body = { heroId: g.heroId, level: u.level, dragon: g.dragon, hp: u.hp, maxHp: u.maxHp };
    const mods = dragonMods(body);
    const range = u.range * mods.range;

    const foes = guardFoes(sim).filter(
      (f) => Math.hypot(f.x - g.homeX, (f.y - g.homeY) * 1.4) <= GUARD_ZONE || Math.hypot(f.x - u.x, (f.y - u.y) * 1.4) <= range + 60,
    );
    const spd = u.speed * mods.move * (sim.time < u.slowedUntil ? 0.55 : 1);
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
    const silenced = isSilenced(u, sim.time);
    if (real && !silenced && canSubDragon(body)) {
      g.action = 'transform';
      u.actionStart = sim.time;
      u.actionEnd = sim.time + SKILL_TUNING.longhoa.castTime;
      sim.guardQueue.push({ type: 'transform', t: sim.time, allyId: u.id, heroId: g.heroId, x: u.x, y: u.y });
      continue;
    }

    if (!silenced && sim.time >= g.nextAssist) {
      const kit = real ? subKitFor(body) : allyKitFor(g.heroId, u.level);
      const sk = kit.find((k) => sim.time >= (g.cd[k.slot] ?? 0) && dist <= k.range && (!k.summon || megumiDef.canSubSummon(sim, k.summon, 'enemy')));
      if (sk) {
        g.cast = sk;
        g.hitsLeft = sk.hits ?? 1;
        g.action = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
        u.actionStart = sim.time;
        u.impact = sim.time + sk.impactMs;
        u.actionEnd = sim.time + sk.castMs;
        g.cd[sk.slot] = sim.time + sk.cooldownMs;
        g.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
        if (sk.dash) {
          const gap = Math.max(40, Math.abs(target.x - u.x) - sk.dash);
          u.x = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x - u.facing * gap));
          u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + (target.y - u.y) * 0.5));
        }
        continue;
      }
    }

    if (dist <= range + 14) {
      if (sim.time >= u.next) {
        g.action = 'basic';
        u.actionStart = sim.time;
        u.impact = sim.time + u.windupMs;
        u.actionEnd = sim.time + u.actionMs;
        u.next = sim.time + Math.round(u.cooldownMs / (mods.aspd + (sim.isFoeMoonActive() ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0)));
        u.swings++;
      }
    } else {
      const off = engageOffset(range, g.slot);
      const side = u.x <= target.x ? -1 : 1;
      const gx = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x + side * off.dx));
      const gy = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, target.y + off.dy));
      moveTo(gx, gy, 6);
    }
  }
  spreadHeroes(null, guards, { minX: FIELD.gateX, maxX: me.gateX + 20, minY: FIELD.laneTop, maxY: FIELD.laneBottom });
  settleMoving(guards, before, 0.012 * dt);
}

/** Lãnh Địa Mặt Trăng của Chú Cuội trấn thủ: mỗi giây hồi máu bên thủ, ánh trăng làm mất máu quân công (trừ thợ mỏ). */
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
  for (const f of guardFoes(sim)) {
    if ('kind' in f && f.kind === MINER_KIND) continue;
    const dealt = hurtGuardFoe(sim, f, caster.atk * cfg.moonDotMult, caster);
    if (dealt > 0) sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: caster.id, heroId: 'chucuoi', fromX: f.x, fromY: f.y, x: f.x, y: f.y, damage: dealt });
  }
}

/** Đòn của tướng trấn thủ chạm mục tiêu: đánh thường hoặc một chiêu trong bộ chiêu. */
export function resolveGuardAction(sim: DefenseSim, u: DefenseUnit): void {
  const g = u.guard!;
  const mods = dragonMods({ dragon: g.dragon, hp: u.hp, maxHp: u.maxHp });
  const atk = u.atk * mods.atk * (u.weakenUntil > sim.time ? WEAKEN_ATK_MULT : 1);
  const strike = (f: GuardFoe, raw: number): number => {
    const dealt = hurtGuardFoe(sim, f, raw, u);
    if (mods.lifesteal > 0) u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * mods.lifesteal * healFactor(u, sim.time)));
    return dealt;
  };
  if (g.cast?.summon && g.action !== 'basic') {
    megumiDef.subSummon(sim, u, g.cast, 'enemy');
    return;
  }
  const foes = guardFoes(sim);
  const primary = g.foe?.alive ? g.foe : foes.sort((p, q) => Math.abs(p.x - u.x) - Math.abs(q.x - u.x))[0];
  if (!primary) return;
  const sk = g.cast;
  if (!sk || g.action === 'basic') {
    if (Math.hypot(primary.x - u.x, (primary.y - u.y) * 1.4) > u.range * mods.range + 60) return;
    const dealt = strike(primary, atk);
    sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: u.id, heroId: g.heroId, fromX: u.x, fromY: u.y, x: primary.x, y: primary.y, damage: dealt });
    return;
  }
  if (sk.shape !== 'field') u.facing = primary.x >= u.x ? 1 : -1;
  const first = !sk.hits || g.hitsLeft === sk.hits;
  if (g.hitsLeft > 1) {
    g.hitsLeft--;
    u.impact = sim.time + (sk.hitGapMs ?? 200);
  }
  if (sim.lane?.pvp && sk.skillId === 'caydalentrang') {
    const cfg = CHUCUOI_TUNING.caydalentrang;
    if (!sim.isFoeMoonActive()) sim.foeMoonTickAt = sim.time + cfg.tickEveryMs;
    sim.foeMoonUntil = sim.time + cfg.domainDuration;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'moonDomain', x: u.x, y: u.y, on: true });
  }
  const hitTargets: { x: number; y: number }[] = [];
  for (const f of allyKitTargets(sk, u, primary, foes)) {
    if (!f.alive) continue;
    if ('kind' in f) {
      if (sk.wetMs) f.wetUntil = Math.max(f.wetUntil, sim.time + sk.wetMs);
      if (sk.burnMs && !f.hero) {
        f.burnUntil = sim.time + sk.burnMs;
        f.burnTickAt = sim.time + 1000;
        f.burnDmg = Math.max(1, Math.round(atk * 0.35));
      }
      if (sk.slowMs) f.slowedUntil = Math.max(f.slowedUntil, sim.time + sk.slowMs);
      // Không làm choáng tướng thống lĩnh của người chơi để tay điều khiển vẫn chạy.
      if (sk.stunMs && !f.hero) f.stunnedUntil = Math.max(f.stunnedUntil, sim.time + sk.stunMs);
    }
    const dealt = strike(f, atk * (f === primary ? sk.mult : (sk.splashMult ?? sk.mult)));
    hitTargets.push({ x: f.x, y: f.y });
    sim.guardQueue.push({ type: 'hit', t: sim.time, allyId: u.id, heroId: g.heroId, fromX: u.x, fromY: u.y, x: f.x, y: f.y, damage: dealt, isAssist: true });
  }
  // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
  if (!first) return;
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
