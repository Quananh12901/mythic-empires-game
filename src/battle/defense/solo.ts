/** Nội tại, cú đánh thường và phần chiêu còn để lại của tướng tự đánh trên sân làng. Phó tướng phe ta và tướng phe địch dùng chung. */
import type { DefenseSim } from '../DefenseSim';
import { beatPrey, finishes, formMods, hurtFed, launchTimes, lingerHits, lingerPrey, pickSkill, swingHits, type AllyKitSkill, type KitCue } from '../../config/allyKit';
import { wardLeft } from '../../config/counters';
import { COMMANDER } from '../../config/defense';
import { soloCast, soloHurt, soloMend, soloRise, soloTick, type SoloForm, type SoloWorld } from '../../config/soloTraits';
import { span } from '../heroes/defenseCast';
import * as aid from './aid';
import * as guards from './guards';
import type { DefenseUnit, GuardFoe } from './types';

/** Sân làng, để đo vùng trúng của chiêu. */
export const FIELD = { field: true } as const;

/** Một tướng tự đánh: `u` là thân đứng trên sân, `f` giữ nội tại và dạng đang mang. */
export interface Fighter {
  side: 'ally' | 'enemy';
  u: GuardFoe;
  f: SoloForm;
}

/** Phó tướng phe ta tự giữ nội tại, tướng phe địch giữ trong `guard`. */
export const fighterOf = (u: GuardFoe): Fighter => ('kind' in u ? { side: 'enemy', u, f: u.guard! } : { side: 'ally', u, f: u });

const foesOf = (sim: DefenseSim, me: Fighter): GuardFoe[] => (me.side === 'ally' ? sim.enemies() : guards.guardFoes(sim));
const isStruct = (e: GuardFoe): boolean => 'kind' in e && !!e.struct;
/** Quái và lính thường: choáng, đẩy lùi, ngắt đòn được. Tướng, boss và công trình thì không. */
const isMinion = (sim: DefenseSim, e: GuardFoe): e is DefenseUnit => 'kind' in e && e.alive && sim.controllable(e);
const queueOf = (sim: DefenseSim, me: Fighter) => (me.side === 'ally' ? sim.allyQueue : sim.guardQueue);

/** Có bao nhiêu địch (không kể công trình) đứng trong vòng này quanh tướng. */
export const crowd = (sim: DefenseSim, me: Fighter, radius: number): number => foesOf(sim, me).filter((e) => e.alive && !isStruct(e) && span(me.u, e) <= radius).length;

/** Những điều nội tại của một tướng cần hỏi trận đấu. */
export const worldOf = (sim: DefenseSim, me: Fighter): SoloWorld => ({
  now: sim.time,
  field: true,
  moon: me.side === 'ally' ? sim.isMoonDomainActive() : sim.isFoeMoonActive(),
  cds: 'kind' in me.u ? me.u.guard!.cd : me.u.skillCd,
  near: (radius) => crowd(sim, me, radius),
  mendWeakest(pct) {
    const f = aid.heroesOf(sim, me.side).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
    if (f) aid.heal(sim, f, f.maxHp * pct * soloMend(me.f.heroId, me.u.level, f));
  },
});

/** Một đòn của tướng tự đánh lên `e`. `sk`: chiêu đang ra, thiếu là đòn đánh thường. */
export function strike(sim: DefenseSim, me: Fighter, e: GuardFoe, mult: number, isAssist: boolean, sk?: AllyKitSkill): void {
  if ('kind' in me.u) guards.guardStrike(sim, me.u, e, mult, isAssist, sk);
  else guards.subStrike(sim, me.u, e as DefenseUnit, mult, isAssist, sk);
}

/** Gọi mỗi nhịp khi tướng còn đứng: bật khiên lúc yếu máu, ngắt đòn quanh mình, tự giải khống chế, vòng lửa của La Hầu. */
export function tick(sim: DefenseSim, me: Fighter): void {
  const { u, f } = me;
  for (const act of soloTick(f, u, worldOf(sim, me))) {
    if (act.do === 'shield') queueOf(sim, me).push({ type: 'guard', t: sim.time, allyId: u.id, heroId: f.heroId, x: u.x, y: u.y, ms: act.ms });
    else if (act.do === 'free') {
      u.stunnedUntil = u.rootedUntil = 0;
      if ('kind' in u) u.slowedUntil = 0;
    } else if (act.do === 'hush') {
      for (const e of foesOf(sim, me)) {
        if (!isMinion(sim, e) || span(u, e) > act.radius) continue;
        e.impact = 0;
        e.next = Math.max(e.next, sim.time + act.ms);
      }
    } else {
      const mult = act.raw === undefined ? act.mult : act.raw / (u.atk * formMods({ ...f, hp: u.hp, maxHp: u.maxHp }, sim.time).atk);
      for (const e of foesOf(sim, me)) {
        if (!e.alive || span(u, e) > act.radius) continue;
        strike(sim, me, e, mult, true);
        if (act.stunMs && isMinion(sim, e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + act.stunMs);
      }
    }
  }
}

/** Cú đánh thường. Như khi được cầm, cứ năm cú có một cú mạnh hơn và lan ra quanh đích. */
export function swing(sim: DefenseSim, me: Fighter, victim: GuardFoe): void {
  const { u, f } = me;
  const foes = foesOf(sim, me);
  const heavy = u.swings % (COMMANDER.strikeEvery + 1) === 0;
  const hits = swingHits(f, u, u.swings, victim, foes, worldOf(sim, me));
  for (const s of hits) {
    strike(sim, me, s.foe, s.mult * (heavy ? COMMANDER.heavyMult : 1), false);
    if (!isMinion(sim, s.foe)) continue;
    if (s.stunMs) s.foe.stunnedUntil = Math.max(s.foe.stunnedUntil, sim.time + s.stunMs);
    if (s.pushPx) sim.pushUnit(s.foe, u.facing * s.pushPx);
  }
  // Tướng có đòn lan riêng thì cú đó đã lan rồi.
  if (!heavy || hits.length !== 1) return;
  for (const o of foes) if (o !== victim && o.alive && Math.hypot(o.x - victim.x, o.y - victim.y) <= COMMANDER.strikeRadius) strike(sim, me, o, COMMANDER.heavySplash, false);
}

/** Vừa mất máu vì đòn của `by`: tích Long Huyết, ghi thù, dội đòn. */
export function wasHit(sim: DefenseSim, me: Fighter, by?: GuardFoe): void {
  hurtFed(me.f, sim.time);
  const thorn = soloHurt(me.f, me.u, by, worldOf(sim, me));
  if (!by || thorn <= 0) return;
  sim.schedule(60, 0, () => {
    if (!sim.ended && me.u.alive && by.alive) strike(sim, me, by, thorn, false);
  });
}

/** Máu vừa về 0: nội tại kéo dậy được thì tướng đứng tiếp. */
export function rises(sim: DefenseSim, me: Fighter): boolean {
  const back = soloRise(me.f, me.u, worldOf(sim, me));
  if (back <= 0) return false;
  me.u.hp = back;
  queueOf(sim, me).push({ type: 'rise', t: sim.time, allyId: me.u.id, heroId: me.f.heroId, x: me.u.x, y: me.u.y, lamps: me.f.solo?.lamps });
  return true;
}

/** Trận chỉ còn `e`, không còn đợt nào sau, và chiêu kết liễu `sk` đủ sức hạ nó. */
function canFinish(sim: DefenseSim, me: Fighter, e: GuardFoe, sk: AllyKitSkill): boolean {
  if (!sim.finalBout(me.side) || foesOf(sim, me).some((o) => o !== e && o.alive && !isStruct(o))) return false;
  const { u, f } = me;
  const hurt = (u.atk * formMods({ ...f, hp: u.hp, maxHp: u.maxHp }, sim.time).atk * 100) / (100 + guards.armourOf(sim, e));
  return finishes(sk, hurt, e.hp + wardLeft(e, sim.time));
}

/** Chiêu máy tung lúc này. Phân Thân chỉ gọi khi bóng lần trước đã tan. */
export function choose(sim: DefenseSim, me: Fighter, kit: readonly AllyKitSkill[], target: GuardFoe, dist: number, ok: (sk: AllyKitSkill) => boolean): AllyKitSkill | undefined {
  const cds = ('kind' in me.u ? me.u.guard!.cd : me.u.skillCd) ?? [];
  const doubles = me.side === 'ally' ? sim.clones : sim.foeClones;
  return pickSkill(kit, me.f, cds, target, dist, sim.time, () => crowd(sim, me, 320), (k) => ok(k) && (!k.finisher || canFinish(sim, me, target, k)) && !(k.clones && !k.mult && doubles.some((c) => c.ownerId === me.u.id)));
}

/** Tướng này còn đứng trên sân trong đúng vai của mình: chưa gục, chưa được đổi lên cầm. */
const onDuty = (sim: DefenseSim, { side, u }: Fighter): boolean => !sim.ended && u.alive && (side === 'enemy' || sim.allyHeroes.some((a) => a === u));

/** Báo một nhịp giữa chiêu cho phần vẽ. Trận đồ nằm ở chỗ đã nhắm, các nhịp khác xuất phát từ tướng. */
function showCue(sim: DefenseSim, me: Fighter, cue: KitCue, to: { x: number; y: number }, n: number, ms: number): void {
  const from = cue === 'trap' ? to : me.u;
  queueOf(sim, me).push({ type: 'cue', t: sim.time, allyId: me.u.id, heroId: me.f.heroId, cue, x: from.x, y: from.y, toX: to.x, toY: to.y, n, ms });
}

/** Vừa ra chiêu: bật nội tại đi kèm và báo từng vật của chiêu bay đi. `fromX`: chỗ đứng trước khi lướt. */
export function begin(sim: DefenseSim, me: Fighter, sk: AllyKitSkill, target: GuardFoe, fromX: number): void {
  const { u, f } = me;
  soloCast(f, u, sk, worldOf(sim, me), fromX);
  let prey = target;
  launchTimes(sk).forEach((ms, i) => sim.schedule(ms, 0, () => {
    if (!onDuty(sim, me) || ('kind' in u ? u.guard!.cast : u.castSkill) !== sk) return;
    const to = beatPrey(sk, u, prey, foesOf(sim, me), i, FIELD);
    if (sk.lane) {
      // Mưa nắm đấm đổi đích thì cả thân quay theo.
      prey = to;
      if ('kind' in u) u.guard!.foe = to;
      else u.targetId = to.id;
      u.facing = to.x >= u.x ? 1 : -1;
    }
    showCue(sim, me, 'fist', to, i, sk.flyMs!);
  }));
}

/** Phần chiêu còn để lại trên sân sau khi tướng đã thu thế: trận đồ, sao rơi. Ánh trăng do đồng hồ của Lãnh Địa Mặt Trăng lo. */
export function linger(sim: DefenseSim, me: Fighter, sk: AllyKitSkill, at: { x: number; y: number }): void {
  const c = sk.after;
  if (!c || c.all) return;
  const { u, f } = me;
  const land = (i: number, prey?: GuardFoe) => {
    if (!onDuty(sim, me)) return;
    for (const { foe: e, mult } of lingerHits(c, u, at, foesOf(sim, me), i, FIELD, prey)) {
      strike(sim, me, e, mult, true, sk);
      if (!e.alive) continue;
      if (c.stunMs && me.side === 'enemy') guards.stunByGuard(sim, e, c.stunMs);
      else if (c.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil ?? 0, sim.time + c.stunMs);
      if (c.slowMs && 'kind' in e && !e.hero) e.slowedUntil = Math.max(e.slowedUntil, sim.time + c.slowMs);
    }
  };
  if (c.cue === 'trap') showCue(sim, me, 'trap', at, c.radius ?? 0, (c.times + 1) * c.everyMs);
  if (c.lamps) showCue(sim, me, 'lamps', u, c.times, c.times * c.everyMs);
  for (let i = 0; i < c.times; i++) {
    sim.schedule((i + 1) * c.everyMs, 0, () => {
      if (!onDuty(sim, me) || (c.lamps && (f.solo?.lamps ?? 0) <= 0)) return;
      if (c.lamps) showCue(sim, me, 'lampOut', u, --f.solo!.lamps, 0);
      const prey = lingerPrey(c, u, foesOf(sim, me), i, FIELD);
      if (prey && c.cue === 'star') showCue(sim, me, 'star', prey, i, c.fallMs ?? 0);
      if (c.fallMs) sim.schedule(c.fallMs, 0, () => land(i, prey));
      else land(i, prey);
    });
  }
}
