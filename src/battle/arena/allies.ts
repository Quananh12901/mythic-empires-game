/** Phó tướng phe ta (ô 2–5 đội hình) ở Đấu trường: ra sân, nhận đòn, di chuyển, đánh và tung chiêu trợ chiến. */
import type { BattleSim } from '../BattleSim';
import * as megumiArena from '../heroes/megumi/arena';
import * as aid from './aid';
import * as combat from './combat';
import * as enemies from './enemies';
import * as bosses from './bosses/core';
import { evadeAlly, mustStay, stepsIntoZone } from './bosses/zones';
import { parryChanceVs } from '../../systems/shikigami';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { heroStats, SKILL_TUNING } from '../../config/heroes';
import {
  ALLY_SKILL_GAP_MS,
  canSubDragon,
  hitGapOf,
  hitSkill,
  formHurt,
  formMods,
  keepGiant,
  subKitFor,
  swingHits,
  takeForm,
  allyKitTargets,
  engageOffset,
  primaryMult,
  settleMoving,
  spreadHeroes,
  type AllyKitSkill,
} from '../../config/allyKit';
import { dropGiant, feedGiant } from '../../config/duongtien';
import { type TeamMemberSpec } from '../../config/teamSynergy';
import { absorbWard, defFactor, healFactor, rallyAspd, rallyDamage } from '../../config/counters';
import { ARENA, type Unit, type AllyHeroUnit } from './types';
import { arenaKitOf } from '../heroes/arenaKit';

export function spawnAllyHeroes(sim: BattleSim, drop: { x: number; y: number }, list: readonly TeamMemberSpec[]): void {
  const offsets = [
    { dx: -48, dy: -46 },
    { dx: -48, dy: 48 },
    { dx: -86, dy: -24 },
    { dx: -86, dy: 28 },
  ];
  list.slice(0, 4).forEach((m, idx) => {
    const st = heroStats(m.heroId, m.level);
    const off = offsets[idx] ?? { dx: -54, dy: 0 };
    const hp = Math.round(st.hp * 0.72 * (1 + sim.synergy.hpBonusPct / 100));
    sim.allyHeroes.push({
      id: 1000 + idx,
      heroId: m.heroId,
      level: Math.max(1, Math.floor(m.level)),
      x: Math.max(46, Math.min(ARENA.dropMaxX, drop.x + off.dx)),
      y: Math.max(ARENA.floorTop + 12, Math.min(ARENA.floorBottom - 12, drop.y + off.dy)),
      facing: 1,
      hp,
      maxHp: hp,
      atk: Math.round(st.atk * 0.56 * (1 + sim.synergy.atkBonusPct / 100)),
      def: Math.round(st.def * (1 + sim.synergy.defBonusPct / 100)),
      range: st.range,
      moveSpeed: st.moveSpeed,
      attackInterval: st.attackInterval,
      alive: true,
      moving: false,
      actionKind: null,
      actionStart: -1e9,
      actionEnd: 0,
      impact: 0,
      nextAttack: 300 + idx * 140,
      nextAssist: 1200 + idx * 450,
      skillCd: [0, 1200 + idx * 500, 3500 + idx * 700, 5000 + idx * 700],
      castSkill: null,
      targetId: -1,
      hurtAt: -1e9,
      deadAt: 0,
      swings: 0,
    });
  });
}

export function hurtAllyHero(sim: BattleSim, a: AllyHeroUnit, incoming: number, att: Unit): number {
  if (!a.alive || incoming <= 0) return 0;
  const taluc = SKILL_TUNING.taluc;
  if (a.dragon && sim.rand() < parryChanceVs(taluc.chance, att.adapt ? (att.parryAdapt ?? 0) : undefined)) {
    // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
    sim.allyQueue.push({ type: 'parry', t: sim.time, allyId: a.id, x: a.x, y: a.y });
    combat.noteMahoragaParried(sim, att);
    sim.schedule(sim.time + taluc.counterDelay, 0, () => {
      if (!a.alive || !a.dragon || !att.alive) return;
      if (Math.hypot(att.x - a.x, (att.y - a.y) * 1.4) <= a.range * formMods(a, sim.time).range * 1.8) allyStrike(sim, a, att, taluc.counterMult, false);
    });
    return incoming;
  }
  const dmg = Math.min(a.hp, absorbWard(a, formHurt(a, incoming, sim.time), sim.time));
  a.hp -= dmg;
  a.hurtAt = sim.time;
  if (a.hp <= 0) {
    a.alive = false;
    a.deadAt = sim.time;
    a.impact = 0;
    a.actionKind = null;
    a.dragon = false;
    dropGiant(a);
    arenaKitOf(a.heroId).onAllyDown?.(sim, a);
    bosses.deathNear(sim, a);
    // Ải Thu Phục là nghi lễ của Megumi: Megumi gục (kể cả khi đang là Phó tướng) thì thua.
    if (sim.cfg.taming && a.heroId === 'megumi') sim.finish('defeat');
  }
  return incoming;
}

/** Một đòn của Phó tướng lên một đối thủ (kèm hệ số và hút máu của dạng đang mang). */
export function allyStrike(sim: BattleSim, a: AllyHeroUnit, e: Unit, mult: number, isAssist: boolean): void {
  if (!e.alive || enemies.isRising(sim, e)) return;
  const m = formMods(a, sim.time);
  const { hp, dealt: dmg } = bosses.soak(sim, e, Math.max(1, Math.round((a.atk * m.atk * mult * rallyDamage(a, sim.time) * 100) / (100 + e.def * defFactor(e, sim.time)))));
  e.hp -= hp;
  sim.player.hero.dealt += dmg;
  e.hurtAt = sim.time;
  if (m.lifesteal > 0) a.hp = Math.min(a.maxHp, a.hp + Math.round(dmg * m.lifesteal * healFactor(a, sim.time)));
  sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dmg, isAssist });
  if (e.hp <= 0) {
    combat.kill(sim, e);
    if (!e.alive && !e.prop) feedGiant(a, sim.time);
  } else if (e.boss) bosses.touched(sim, e, a, dmg);
}

export function marchAllyHeroes(sim: BattleSim, dt: number): void {
  if (!sim.allyHeroes.length || sim.ended) return;
  const foes = sim.enemies().filter((e) => e.alive);
  if (!foes.length) {
    for (const a of sim.allyHeroes) a.moving = false;
    return;
  }
  const h = sim.player.hero;
  const moonBuff = sim.isMoonDomainActive();
  const before = sim.allyHeroes.map((a) => ({ x: a.x, y: a.y }));

  for (let idx = 0; idx < sim.allyHeroes.length; idx++) {
    const a = sim.allyHeroes[idx];
    if (!a.alive) continue;
    if (moonBuff && a.hp < a.maxHp && sim.time % 1000 < dt) {
      a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
    }
    a.moving = false;
    const giant = keepGiant(a, sim.time, a.actionEnd, a.skillCd);
    if (sim.time < (a.stunnedUntil ?? 0) && !giant) {
      // Bị boss làm choáng hoặc đóng băng: bỏ đòn đang dở.
      a.impact = 0;
      a.actionKind = null;
      a.castSkill = null;
      a.actionEnd = sim.time;
      continue;
    }

    if (a.impact && sim.time >= a.impact) {
      a.impact = 0;
      const curFoes = sim.enemies().filter((e) => e.alive);
      if (a.castSkill && a.actionKind !== 'basic') {
        const sk = a.castSkill;
        resolveAllyKitSkill(sim, a, hitSkill(sk, a.hitsLeft ?? 0), curFoes);
        if ((a.hitsLeft ?? 0) > 1) {
          a.hitsLeft!--;
          a.impact = sim.time + hitGapOf(sk, a.hitsLeft!);
        }
      } else {
        const victim = sim.unit(a.targetId) ?? curFoes[0];
        if (victim) for (const s of swingHits(a, a, a.swings, victim, curFoes)) allyStrike(sim, a, s.foe, s.mult, false);
      }
    }

    if (sim.time < a.actionEnd) continue;
    takeForm(a, a.level, a.actionKind, a.castSkill, a.skillCd, sim.time);
    a.actionKind = null;
    a.castSkill = null;

    if (evadeAlly(sim, a, idx, dt)) continue;
    const liveFoes = sim.enemies().filter((e) => e.alive && !enemies.isRising(sim, e));
    if (!liveFoes.length) continue;
    // Kael đủ cấp thì hóa rồng ngay khi gặp địch, giữ dạng rồng tới hết trận.
    if (sim.autoSub && canSubDragon(a)) {
      a.actionKind = 'transform';
      a.actionStart = sim.time;
      a.actionEnd = sim.time + SKILL_TUNING.longhoa.castTime;
      sim.allyQueue.push({ type: 'transform', t: sim.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y });
      continue;
    }
    const mods = formMods(a, sim.time);
    const baseRange = a.range * mods.range;
    const target = liveFoes.sort((p, q) => Math.hypot(p.x - a.x, (p.y - a.y) * 1.4) - Math.hypot(q.x - a.x, (q.y - a.y) * 1.4))[0];
    const range = baseRange + sim.wideExtra(target);
    const dist = Math.hypot(target.x - a.x, (target.y - a.y) * 1.4);
    if (Math.abs(target.x - a.x) > 3) a.facing = target.x >= a.x ? 1 : -1;

    // Phó tướng tự dùng đủ bộ chiêu của mình (tuyệt chiêu trước), cách nhau một khoảng nghỉ ngắn.
    if (sim.time >= a.nextAssist && startAllyKitSkill(sim, a, target, dist)) continue;

    if (dist <= range + 16) {
      if (sim.time >= a.nextAttack) {
        const cdMult = moonBuff ? 1 / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus) : 1;
        a.targetId = target.id;
        a.actionKind = 'basic';
        a.actionStart = sim.time;
        a.impact = sim.time + 260;
        a.actionEnd = sim.time + 520;
        a.nextAttack = sim.time + Math.round((a.attackInterval * cdMult) / (mods.aspd * rallyAspd(a, sim.time)));
        a.swings++;
      }
    } else {
      const side = a.x <= target.x ? -1 : 1;
      const off = engageOffset(range, idx);
      const goalX = target.x + side * off.dx;
      const goalY = Math.max(ARENA.floorTop + 10, Math.min(ARENA.floorBottom - 10, target.y + off.dy));
      const dx = goalX - a.x;
      const dy = goalY - a.y;
      const d = Math.hypot(dx, dy);
      // Đang đứng trong vòng an toàn thì chờ chiêu nổ xong mới đuổi theo địch.
      if (d > 8 && (giant || sim.time >= (a.rootedUntil ?? 0)) && !mustStay(sim)) {
        const step = (a.moveSpeed * mods.move * dt) / 1000;
        const r = Math.min(1, step / d);
        if (sim.bossZones.length && stepsIntoZone(sim, a, { x: a.x + dx * r, y: a.y + dy * r })) continue;
        a.x = Math.max(30, Math.min(ARENA.width - 30, a.x + dx * r));
        a.y = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, a.y + dy * r));
        a.moving = true;
      }
    }
  }
  // Giữ khoảng cách giữa các tướng cùng phe để hình không đè lên nhau.
  // Đang chạy khỏi vùng chiêu của boss thì được đi xuyên qua đồng đội, không thì kẹt sau lưng nhau.
  const settled = sim.bossZones.length ? sim.allyHeroes.filter((a) => !(a.moving && sim.fleeing.has(a.id))) : sim.allyHeroes;
  spreadHeroes(h, settled, { minX: 30, maxX: ARENA.width - 30, minY: ARENA.floorTop, maxY: ARENA.floorBottom });
  settleMoving(sim.allyHeroes, before, 0.012 * dt);
}

/** Chọn và bắt đầu một chiêu trong bộ chiêu của Phó tướng. Trả true nếu đã ra chiêu. */
export function startAllyKitSkill(sim: BattleSim, a: AllyHeroUnit, target: Unit, dist: number): boolean {
  const cds = a.skillCd;
  if (!cds || !sim.autoSub) return false;
  const sk = subKitFor(a).find((k) => sim.time >= (cds[k.slot] ?? 0) && dist <= k.range && !(k.dash && mustStay(sim)) && (!k.summon || megumiArena.canSubSummon(sim, a, k.summon)));
  if (!sk) return false;
  a.hitsLeft = sk.hits ?? 1;
  a.targetId = target.id;
  a.castSkill = sk;
  a.aimX = target.x;
  a.aimY = target.y;
  a.actionKind = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
  a.actionStart = sim.time;
  a.impact = sim.time + sk.impactMs;
  a.actionEnd = sim.time + sk.castMs;
  cds[sk.slot] = sim.time + sk.cooldownMs;
  a.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
  a.facing = target.x >= a.x ? 1 : -1;
  if (sk.dash) {
    // Lướt tới sát mục tiêu nhưng chừa một khoảng để không đứng chồng lên nó.
    const gap = Math.max(sk.dashGap ?? 40, Math.abs(target.x - a.x) - sk.dash);
    a.x = Math.max(30, Math.min(ARENA.width - 30, target.x - a.facing * gap));
    a.y = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, a.y + (target.y - a.y) * 0.5));
    if (gap < 0) a.facing = a.facing === 1 ? -1 : 1;
  }
  return true;
}

export function resolveAllyKitSkill(sim: BattleSim, a: AllyHeroUnit, sk: AllyKitSkill, foes: Unit[]): void {
  const h = sim.player.hero;
  if (sk.summon) {
    megumiArena.subSummon(sim, a, sk);
    return;
  }
  // Chú Cuội đi cùng cũng đưa cả trận lên Lãnh Địa Mặt Trăng như khi tự điều khiển.
  if (sk.skillId === 'caydalentrang') {
    sim.player.moonDomainUntil = Math.max(sim.player.moonDomainUntil, sim.time + CHUCUOI_TUNING.caydalentrang.domainDuration);
  }
  const primary = sim.unit(a.targetId)?.alive ? sim.unit(a.targetId)! : foes[0];
  if (!primary) return;
  if (sk.shape !== 'field') a.facing = primary.x >= a.x ? 1 : -1;
  const hitTargets: { x: number; y: number }[] = [];
  for (const e of allyKitTargets(sk, a, primary, foes)) {
    if (!e.alive) continue;
    if (sk.wetMs) e.wetUntil = Math.max(e.wetUntil, sim.time + sk.wetMs);
    if (sk.burnMs) e.burnUntil = Math.max(e.burnUntil, sim.time + sk.burnMs);
    if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, sim.time + sk.slowMs);
    if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + sk.stunMs);
    aid.hinder(sim, a, e, sk);
    hitTargets.push({ x: e.x, y: e.y });
    allyStrike(sim, a, e, e === primary ? primaryMult(sk, e) : (sk.splashMult ?? sk.mult), true);
  }
  aid.squadAid(sim, a, sk);
  // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
  if (sk.hits && (a.hitsLeft ?? sk.hits) < sk.hits) return;
  if (sk.selfHealPct && a.hp < a.maxHp) {
    const gain = Math.min(a.maxHp - a.hp, Math.max(1, Math.round(a.maxHp * sk.selfHealPct)));
    a.hp += gain;
    sim.allyQueue.push({ type: 'heal', t: sim.time, x: a.x, y: a.y, amount: gain });
  }
  if (sk.teamHealPct && h.alive && h.hp < h.maxHp) {
    const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * sk.teamHealPct)));
    h.hp += gain;
    sim.allyQueue.push({ type: 'heal', t: sim.time, x: h.x, y: h.y, amount: gain });
  }
  sim.allyQueue.push({
    type: 'assist',
    t: sim.time,
    allyId: a.id,
    heroId: a.heroId,
    x: a.x,
    y: a.y,
    toX: primary.x,
    toY: primary.y,
    facing: a.facing,
    targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
    skillId: sk.skillId,
    slot: sk.slot,
  });
}

