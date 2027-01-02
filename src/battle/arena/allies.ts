/** Phó tướng phe ta (ô 2–5 đội hình) ở Đấu trường: ra sân, nhận đòn, di chuyển, đánh và tung chiêu trợ chiến. */
import type { BattleSim } from '../BattleSim';
import * as megumiArena from '../heroes/megumi/arena';
import * as wukongArena from '../heroes/wukong/arena';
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
  hitGapOf,
  hitSkill,
  castFed,
  dimStrike,
  hurtFed,
  killFed,
  finishes,
  formHurt,
  formMods,
  keepForm,
  subKitFor,
  swingHits,
  takeForm,
  engageOffset,
  kitHits,
  launchTimes,
  beatPrey,
  lingerHits,
  lingerPrey,
  pickSkill,
  settleMoving,
  showsNow,
  spreadHeroes,
  type AllyKitSkill,
  type KitCue,
  type Ground,
} from '../../config/allyKit';
import { DUONGTIEN_TUNING } from '../../config/duongtien';
import { dropForms, isGiant } from '../../config/giant';
import { chaseTick } from '../../config/kael';
import { isTotal, SUN } from '../../config/nhatthuc';
import { soloCast, soloCut, soloEdge, soloHurt, soloLanded, soloMend, soloRise, soloSafe, soloSlain, soloTick, type SoloAct, type SoloWorld } from '../../config/soloTraits';
import { type TeamMemberSpec } from '../../config/teamSynergy';
import { absorbWard, blinded, defFactor, isDimmed, mend, rallyAspd, rallyDamage } from '../../config/counters';
import { ARENA, type Unit, type AllyHeroUnit } from './types';
import { arenaKitOf } from '../heroes/arenaKit';

/** Thân phình ra khi biến hình: to gấp `size` lần thì rộng thêm chừng này, như `bodyGap` tính cho tướng chính. */
const grown = (size: number): number => Math.round(55 * (size - 1));

/** Hai bên to hơn người thường bao nhiêu, cộng lại: Phó tướng đứng lùi ra và chiêu với xa thêm đúng bấy nhiêu, như tướng chính. */
function bulk(sim: BattleSim, a: AllyHeroUnit, e: Unit): number {
  const mine = a.dragon ? grown(SKILL_TUNING.longhoa.scale) : isTotal(a) ? grown(SUN.form.size) : isGiant(a) ? grown(DUONGTIEN_TUNING.phaptuong.size) : 0;
  return mine + Math.max(sim.wideExtra(e), sim.plainHalf(e) - 30, 0);
}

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
    const hp = Math.round(st.hp * (1 + sim.synergy.hpBonusPct / 100));
    sim.allyHeroes.push({
      id: 1000 + idx,
      heroId: m.heroId,
      level: Math.max(1, Math.floor(m.level)),
      x: Math.max(46, Math.min(ARENA.dropMaxX, drop.x + off.dx)),
      y: Math.max(ARENA.floorTop + 12, Math.min(ARENA.floorBottom - 12, drop.y + off.dy)),
      facing: 1,
      hp,
      maxHp: hp,
      atk: Math.round(st.atk * (1 + sim.synergy.atkBonusPct / 100)),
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
      skillCd: [0, 1200 + idx * 500, 3500 + idx * 700, 5000 + idx * 700, 6000 + idx * 700],
      castSkill: null,
      targetId: -1,
      hurtAt: -1e9,
      deadAt: 0,
      swings: 0,
    });
  });
}

const around = (sim: BattleSim, a: AllyHeroUnit, radius: number): Unit[] => sim.enemies().filter((e) => e.alive && sim.dist(a, e) <= radius + bulk(sim, a, e));

const ground = (sim: BattleSim, a: AllyHeroUnit): Ground<Unit> => ({ field: false, bulk: (e) => bulk(sim, a, e) });

/** Những điều nội tại của một Phó tướng cần hỏi trận đấu. */
const worldOf = (sim: BattleSim, a: AllyHeroUnit): SoloWorld => ({
  now: sim.time,
  field: false,
  moon: sim.isMoonDomainActive(),
  cds: a.skillCd,
  near: (radius) => around(sim, a, radius).length,
  mendWeakest(pct) {
    const f = aid.friends(sim, 'hero').sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
    if (f) aid.heal(sim, f, f.maxHp * pct * soloMend(a.heroId, a.level, f));
  },
});

/** Làm những việc nội tại vừa nhờ: báo khiên, ngắt đòn quanh mình, tự giải khống chế, đánh vòng quanh. */
function doActs(sim: BattleSim, a: AllyHeroUnit, acts: readonly SoloAct[]): void {
  for (const act of acts) {
    if (act.do === 'shield') sim.allyQueue.push({ type: 'guard', t: sim.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y, ms: act.ms });
    else if (act.do === 'free') a.stunnedUntil = a.rootedUntil = 0;
    else if (act.do === 'hush') {
      for (const e of around(sim, a, act.radius)) {
        if (enemies.isBoss(e)) continue;
        combat.cutAction(sim, e);
        e.nextAttack = Math.max(e.nextAttack, sim.time + act.ms);
      }
    } else {
      const mult = act.raw === undefined ? act.mult : act.raw / (a.atk * formMods(a, sim.time).atk);
      for (const e of around(sim, a, act.radius)) {
        allyStrike(sim, a, e, mult, true);
        if (act.stunMs && !enemies.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + act.stunMs);
      }
    }
  }
}

export function hurtAllyHero(sim: BattleSim, a: AllyHeroUnit, incoming: number, att: Unit): number {
  if (!a.alive || incoming <= 0 || soloSafe(a, sim.time)) return 0;
  const taluc = SKILL_TUNING.taluc;
  if (a.dragon && !isDimmed(a, sim.time) && sim.rand() < parryChanceVs(taluc.chance, att.adapt ? (att.parryAdapt ?? 0) : undefined)) {
    // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
    sim.allyQueue.push({ type: 'parry', t: sim.time, allyId: a.id, x: a.x, y: a.y });
    combat.noteMahoragaParried(sim, att);
    sim.schedule(sim.time + taluc.counterDelay, 0, () => {
      if (!a.alive || !a.dragon || !att.alive) return;
      if (Math.hypot(att.x - a.x, (att.y - a.y) * 1.4) <= a.range * formMods(a, sim.time).range * 1.8) allyStrike(sim, a, att, taluc.counterMult, false);
    });
    return incoming;
  }
  const w = worldOf(sim, a);
  const dmg = Math.min(a.hp, absorbWard(a, formHurt(a, incoming * soloCut(a, a, w), sim.time), sim.time));
  a.hp -= dmg;
  a.hurtAt = sim.time;
  if (dmg > 0) hurtFed(a, sim.time);
  const thorn = soloHurt(a, a, att, w);
  if (thorn > 0) {
    sim.schedule(sim.time + 60, 0, () => {
      if (!sim.ended && a.alive && att.alive && !att.untargetable) allyStrike(sim, a, att, thorn, false);
    });
  }
  const back = a.hp <= 0 ? soloRise(a, a, w) : 0;
  if (back > 0) {
    a.hp = back;
    sim.allyQueue.push({ type: 'rise', t: sim.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y, lamps: a.solo?.lamps });
  }
  if (a.hp <= 0) {
    a.alive = false;
    a.deadAt = sim.time;
    a.impact = 0;
    a.actionKind = null;
    dropForms(a);
    arenaKitOf(a.heroId).onAllyDown?.(sim, a);
    bosses.deathNear(sim, a);
    // Ải Thu Phục là nghi lễ của Megumi: Megumi gục (kể cả khi đang là Phó tướng) thì thua.
    if (sim.cfg.taming && a.heroId === 'megumi') sim.finish('defeat');
  }
  return incoming;
}

/** Một đòn của Phó tướng lên một đối thủ, kèm nội tại, hệ số và hút máu của dạng đang mang. `sk`: chiêu đang ra, thiếu là đòn đánh thường. */
export function allyStrike(sim: BattleSim, a: AllyHeroUnit, e: Unit, mult: number, isAssist: boolean, sk?: AllyKitSkill): void {
  if (!e.alive || enemies.isRising(sim, e)) return;
  if (blinded(a, sim.time, () => sim.rand())) {
    sim.allyQueue.push({ type: 'miss', t: sim.time, x: e.x, y: e.y });
    return;
  }
  const m = formMods(a, sim.time);
  const w = worldOf(sim, a);
  const edge = soloEdge(a, a, e, sk, w);
  const raw = a.atk * m.atk * mult * edge.mult * rallyDamage(a, sim.time);
  const { hp, dealt: dmg } = bosses.soak(sim, e, Math.max(1, Math.round((raw * 100) / (100 + e.def * defFactor(e, sim.time) * (1 - edge.pierce)))));
  e.hp -= hp;
  sim.player.hero.dealt += dmg;
  e.hurtAt = sim.time;
  if (m.lifesteal > 0) mend(a, dmg * m.lifesteal, sim.time);
  const ray = soloLanded(a, a, e, dmg, edge.crit, sk, w);
  sim.allyQueue.push({ type: 'hit', t: sim.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dmg, isAssist, skillId: sk?.skillId });
  if (e.hp <= 0) {
    combat.kill(sim, e);
    if (!e.alive && !e.prop) {
      killFed(a, sim.time);
      soloSlain(a, a, sk, w);
    }
  } else if (enemies.isBoss(e)) {
    if (e.boss) bosses.touched(sim, e, a, dmg);
  } else dimStrike(a.heroId, a.level, a, e, sim.time);
  if (ray && e.alive) allyStrike(sim, a, e, ray.mult, isAssist, ray);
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
    const giant = keepForm(a, sim.time, a.actionEnd, a.castSkill, a.skillCd);
    if (sim.time < (a.stunnedUntil ?? 0) && !giant) {
      // Bị boss làm choáng hoặc đóng băng: bỏ đòn đang dở.
      a.impact = 0;
      a.actionKind = null;
      a.castSkill = null;
      a.actionEnd = sim.time;
      continue;
    }
    doActs(sim, a, soloTick(a, a, worldOf(sim, a)));
    if (sim.ended) return;

    if (a.castSkill?.chase && sim.time < a.actionEnd) chase(sim, a, foes);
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
        if (victim) {
          for (const s of swingHits(a, a, a.swings, victim, curFoes, worldOf(sim, a))) {
            allyStrike(sim, a, s.foe, s.mult, false);
            if (!s.foe.alive || enemies.isBoss(s.foe) || sim.heroCtx(s.foe)) continue;
            if (s.stunMs) s.foe.stunnedUntil = Math.max(s.foe.stunnedUntil, sim.time + s.stunMs);
            if (s.pushPx) aid.push(s.foe, a.facing * s.pushPx);
          }
        }
      }
    }

    if (sim.time < a.actionEnd) continue;
    takeForm(a, a.level, a.castSkill, a.skillCd, sim.time);
    a.actionKind = null;
    a.castSkill = null;

    if (evadeAlly(sim, a, idx, dt)) continue;
    const liveFoes = sim.enemies().filter((e) => e.alive && !enemies.isRising(sim, e));
    if (!liveFoes.length) continue;
    const mods = formMods(a, sim.time);
    const baseRange = a.range * mods.range;
    const target = liveFoes.sort((p, q) => Math.hypot(p.x - a.x, (p.y - a.y) * 1.4) - Math.hypot(q.x - a.x, (q.y - a.y) * 1.4))[0];
    const range = baseRange + bulk(sim, a, target);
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

/** Kael hóa rồng chạy Long Thần Truy Kích giữa hai nhịp đấm. Quanh đó hết người thì thu quyền. */
function chase(sim: BattleSim, a: AllyHeroUnit, foes: readonly Unit[]): void {
  const on = chaseTick(a, a, sim.time - a.actionStart, {
    foes: foes.filter((e) => e.alive && !e.untargetable && !enemies.isRising(sim, e)),
    wide: (e) => bulk(sim, a, e),
    fit: (p) => ({ x: Math.max(44, Math.min(ARENA.width - 44, p.x)), y: Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, p.y)) }),
    lock: (e) => (a.targetId = e.id),
    last: (e) => !!e.prop,
  });
  if (!on) {
    a.impact = 0;
    a.actionEnd = sim.time;
  }
}

/** Trận chỉ còn `e`, không còn đợt nào sau, và chiêu kết liễu `sk` đủ sức hạ nó. */
function canFinish(sim: BattleSim, a: AllyHeroUnit, e: Unit, sk: AllyKitSkill): boolean {
  const { wave, total } = sim.waveInfo;
  if (wave < total || sim.enemies().some((o) => o !== e && o.alive && !o.prop)) return false;
  const hurt = (a.atk * formMods(a, sim.time).atk * 100) / (100 + e.def * defFactor(e, sim.time));
  return finishes(sk, hurt, e.hp + e.shield);
}

/** Chọn và bắt đầu một chiêu trong bộ chiêu của Phó tướng. Trả true nếu đã ra chiêu. */
export function startAllyKitSkill(sim: BattleSim, a: AllyHeroUnit, target: Unit, dist: number): boolean {
  const cds = a.skillCd;
  if (!cds || !sim.autoSub) return false;
  const fits = (k: AllyKitSkill): boolean =>
    !((k.dash || k.chase) && mustStay(sim)) && (!k.finisher || canFinish(sim, a, target, k)) && (!k.summon || megumiArena.canSubSummon(sim, a, k.summon)) && !(k.clones && !k.mult && sim.units.some((u) => u.alive && u.ownerId === a.id));
  const sk = pickSkill(subKitFor(a, sim.time), a, cds, target, dist - bulk(sim, a, target), sim.time, () => around(sim, a, 320).length, fits);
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
  cds[sk.slot] = sim.time + sk.cooldownMs + (sk.coolAfter ? sk.castMs : 0);
  a.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
  // Như tướng chính: ra chiêu xong mới tính tới cú đánh thường kế tiếp.
  a.nextAttack = Math.max(a.nextAttack, a.actionEnd + 60);
  a.facing = target.x >= a.x ? 1 : -1;
  const from = a.x;
  if (sk.dash) {
    // Lướt tới sát mục tiêu nhưng chừa một khoảng để không đứng chồng lên nó.
    const gap = Math.max(sk.dashGap ?? 40, Math.abs(target.x - a.x) - sk.dash);
    a.x = Math.max(30, Math.min(ARENA.width - 30, target.x - a.facing * gap));
    a.y = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, a.y + (target.y - a.y) * 0.5));
    if (gap < 0) a.facing = a.facing === 1 ? -1 : 1;
  }
  soloCast(a, a, sk, worldOf(sim, a), from);
  let prey = target;
  launchTimes(sk).forEach((ms, i) => sim.schedule(sim.time + ms, 0, () => {
    if (!stillSub(sim, a) || a.castSkill !== sk) return;
    const to = beatPrey(sk, a, prey, sim.enemies(), i, ground(sim, a));
    if (sk.lane) {
      // Mưa nắm đấm đổi đích thì cả thân quay theo.
      prey = to;
      a.targetId = to.id;
      a.facing = to.x >= a.x ? 1 : -1;
    }
    showCue(sim, a, 'fist', to, i, sk.flyMs!);
  }));
  return true;
}

/** Phó tướng này còn đứng trên sân trong đúng vai của mình, chưa gục và chưa được đổi lên cầm. */
const stillSub = (sim: BattleSim, a: AllyHeroUnit): boolean => !sim.ended && a.alive && sim.allyHeroes.includes(a);

/** Báo một nhịp giữa chiêu cho phần vẽ. Trận đồ nằm ở chỗ đã nhắm, các nhịp khác xuất phát từ tướng. */
function showCue(sim: BattleSim, a: AllyHeroUnit, cue: KitCue, to: { x: number; y: number }, n: number, ms: number): void {
  const from = cue === 'trap' ? to : a;
  sim.allyQueue.push({ type: 'cue', t: sim.time, allyId: a.id, heroId: a.heroId, cue, x: from.x, y: from.y, toX: to.x, toY: to.y, n, ms });
}

/** Phần chiêu còn để lại trên sân sau khi tướng đã thu thế: trận đồ, sao rơi, ánh trăng. */
function linger(sim: BattleSim, a: AllyHeroUnit, sk: AllyKitSkill, at: { x: number; y: number }): void {
  const c = sk.after!;
  const land = (i: number, prey?: Unit) => {
    if (!stillSub(sim, a)) return;
    for (const { foe: e, mult } of lingerHits(c, a, at, sim.enemies(), i, ground(sim, a), prey)) {
      allyStrike(sim, a, e, mult, true, sk);
      if (c.slowMs) e.slowedUntil = Math.max(e.slowedUntil, sim.time + c.slowMs);
      if (c.stunMs && !enemies.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + c.stunMs);
    }
    if (sk.skillId === 'caydalentrang') moonlight(sim);
  };
  if (c.cue === 'trap') showCue(sim, a, 'trap', at, c.radius ?? 0, (c.times + 1) * c.everyMs);
  if (c.lamps) showCue(sim, a, 'lamps', a, c.times, c.times * c.everyMs);
  for (let i = 0; i < c.times; i++) {
    sim.schedule(sim.time + (i + 1) * c.everyMs, 0, () => {
      if (!stillSub(sim, a) || (c.lamps && (a.solo?.lamps ?? 0) <= 0)) return;
      if (c.lamps) showCue(sim, a, 'lampOut', a, --a.solo!.lamps, 0);
      const prey = lingerPrey(c, a, sim.enemies(), i, ground(sim, a));
      if (prey && c.cue === 'star') showCue(sim, a, 'star', prey, i, c.fallMs ?? 0);
      if (c.fallMs) sim.schedule(sim.time + c.fallMs, 0, () => land(i, prey));
      else land(i, prey);
    });
  }
}

/** Mỗi giây dưới Lãnh Địa Mặt Trăng do Phó tướng mở: tướng chính và quân đoàn hồi máu như khi chính người chơi mở. */
function moonlight(sim: BattleSim): void {
  const t = CHUCUOI_TUNING.caydalentrang;
  const h = sim.player.hero;
  if (h.alive) aid.heal(sim, h, h.maxHp * t.heroHealPctPerSec);
  aid.healTroops(sim, t.troopHealPctPerSec);
}

/** Vết cháy: mỗi giây một nhịp lên người đó. */
function burn(sim: BattleSim, a: AllyHeroUnit, e: Unit, sk: AllyKitSkill): void {
  e.burnUntil = Math.max(e.burnUntil, sim.time + sk.burnMs!);
  for (let k = 1; k * 1000 <= sk.burnMs!; k++) {
    sim.schedule(sim.time + k * 1000, 0, () => {
      if (stillSub(sim, a) && e.alive) allyStrike(sim, a, e, sk.burnMult!, true, sk);
    });
  }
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
  if (sk.clones) for (let i = 0; i < sk.clones.count; i++) wukongArena.spawnClone(sim, i, sk.clones.count, sk.clones.life, { ...a, team: h.team });
  const primary = sim.unit(a.targetId)?.alive ? sim.unit(a.targetId)! : foes[0];
  if (!primary) return;
  if (sk.shape !== 'field') a.facing = primary.x >= a.x ? 1 : -1;
  const beat = (sk.hits ?? 1) - (a.hitsLeft ?? 1);
  const hitTargets: { x: number; y: number }[] = [];
  for (const { foe: e, mult } of kitHits(sk, a, a, primary, foes, beat, ground(sim, a))) {
    if (!e.alive) continue;
    if (sk.burnMult) burn(sim, a, e, sk);
    if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, sim.time + sk.slowMs);
    if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + sk.stunMs);
    aid.hinder(sim, a, e, sk, primary);
    hitTargets.push({ x: e.x, y: e.y });
    allyStrike(sim, a, e, mult, true, sk);
    if (sk.devour && e.alive && !enemies.isBoss(e) && !sim.heroCtx(e) && e.hp <= e.maxHp * sk.devour) allyStrike(sim, a, e, (e.maxHp * 20) / a.atk, true, sk);
  }
  if (sk.after && beat === 0) linger(sim, a, sk, { x: primary.x, y: primary.y });
  if (hitTargets.length) castFed(a, sk, (a.hitsLeft ?? 1) <= 1, sim.time);
  aid.squadAid(sim, a, sk);
  if (!showsNow(sk, a.hitsLeft)) return;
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

