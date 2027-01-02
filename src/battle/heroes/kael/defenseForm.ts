/** Kael trên sân làng: Long Huyết, Bão Quyền, Long Thần Truy Kích và Pháp Tướng Quyền. Cùng luật, cùng nhịp với `arenaForm.ts`. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as combat from '../../defense/combat';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { CommanderSkillCast, CommanderSkillKind, CommanderState, DefenseUnit } from '../../defense/types';
import { isSilenced } from '../../../config/counters';
import { SKILL_TUNING } from '../../../config/heroes';
import {
  avatarFists,
  avatarThrowAt,
  brand,
  CHASE_LEGS,
  chaseAt,
  chaseFace,
  chasePrey,
  chaseSpot,
  feedBlood,
  isBloodFull,
  KAEL,
  meteorSpot,
  mostMarked,
  sleepDragon,
  slideSpot,
  stormFront,
  stormSpot,
  sunderMult,
  thickest,
  throughSpot,
  wakeDragon,
  type BloodSource,
} from '../../../config/kael';
import { aim, breakFree, cue, daze, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';
import type { CanResult } from '../defenseKit';

type Spot = { x: number; y: number };

/** Chiêu nào tích Long Huyết. Gầm và Pháp Tướng Quyền thuộc về chính lần hóa rồng nên không tích. */
const SOURCE: Partial<Record<CommanderSkillKind, BloodSource>> = {
  combo: 'combo',
  rampage: 'combo',
  upper: 'basic',
  ultimate: 'thienlong',
  chase: 'combo',
  storm: 'storm',
};

/** Một đòn vừa trúng `foe`. */
export function fed(sim: DefenseSim, st: CommanderState, foe: DefenseUnit): void {
  if (!sim.hasCommanderSkill('longhoa')) return;
  const { cast } = st;
  const what = cast ? SOURCE[cast.kind] : 'basic';
  if (what) feedBlood(st, what === 'storm' && sim.time >= cast!.start + KAEL.storm.lastAt ? 'blast' : what, sim.time);
  if (!foe.alive && !foe.struct) feedBlood(st, 'kill', sim.time);
}

/** Chiêu đang dở lướt từ chỗ đang đứng tới `to` trong `travel` ms. Hết chiêu thì Kael đứng ở đó. */
export function dash(sim: DefenseSim, cast: CommanderSkillCast, to: Spot, travel: number): void {
  const c = sim.commander!;
  cast.fromX = c.x;
  cast.fromY = c.y;
  cast.toX = to.x;
  cast.toY = to.y;
  cast.dashStart = sim.time - cast.start;
  cast.dashEnd = cast.dashStart + travel;
}

/** Nút thứ ba bấm được không: Bão Quyền ở hình người, Pháp Tướng Quyền khi là rồng. */
export function canThird(sim: DefenseSim, st: CommanderState): CanResult {
  if (sim.time < st.cooldowns.transform) return { ok: false, reason: 'Đang hồi chiêu' };
  const near = combat.nearest(sim.commander!, sim.enemies());
  if (!near) return { ok: false, reason: 'Không có đối thủ' };
  return span(sim.commander!, near) <= (st.dragon ? KAEL.avatar.reach : KAEL.storm.far) ? { ok: true } : { ok: false, reason: 'Địch ở quá xa' };
}

/** Bão Quyền: lao tới một kẻ địch, lướt qua lại quanh nó đấm tám cú từ tám phía, lùi ra lấy đà rồi tung cú đấm nổ. */
export function castStorm(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const k = KAEL.storm;
  let prey = aim(sim);
  if (!prey) return;
  st.cooldowns.transform = sim.time + k.cooldown;
  const side: 1 | -1 = c.x < prey.x ? -1 : 1;
  const cast = cmd.beginCast(sim, 'storm', k.duration, c.x, c.y, { dashStart: k.duration, dashEnd: k.duration });
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.start + k.lastAt + 60);

  /** Đích gục giữa chừng thì chuyển sang kẻ gần nhất. */
  const mark = (): DefenseUnit | undefined => {
    if (prey?.alive) return prey;
    const next = combat.nearest(c, sim.enemies());
    prey = next && span(c, next) <= k.hop + sim.bulkReach(c, next) ? next : undefined;
    return prey;
  };
  /** Không còn ai quanh đây: thu quyền ngay, khỏi đấm vào khoảng không. */
  const stop = (): void => {
    sim.cancelToken(cast.token);
    st.cast = null;
    st.dodgeUntil = c.actionEnd = c.next = sim.time;
  };
  /** Lướt tới `spot` vừa kịp mốc `at`. */
  const dashTo = (at: number, travel: number, n: number, spot: (p: DefenseUnit) => Spot): void =>
    sim.schedule(at - travel, cast.token, () => {
      const p = mark();
      if (!p) return stop();
      const s = spot(p);
      const to = { x: fitX(sim, s.x), y: fitY(sim, s.y) };
      c.facing = p.x >= to.x ? 1 : -1;
      cue(sim, 'kael', 'gust', c, to, n, travel);
      dash(sim, cast, to, travel);
    });

  for (let i = 0; i < k.hits; i++) {
    const at = k.from + i * k.gap;
    dashTo(at, i ? k.travel : k.travel * 2, i, (p) => stormSpot(p, i, side, sim.bulkReach(c, p)));
    sim.schedule(at, cast.token, () => {
      const p = mark();
      if (!p) return stop();
      for (const e of inCircle(sim, p, k.radius)) {
        cmd.dealHeroDamage(sim, e, e === p ? k.mult : k.sideMult, { slot: 3 });
        aid.hinder(sim, c, e, { rootMs: k.gap * 2 });
      }
    });
  }
  dashTo(k.coilAt, k.travel, k.hits, (p) => stormFront(p, side, sim.bulkReach(c, p), 58));
  sim.schedule(k.coilAt, cast.token, () => {
    const p = mark();
    if (p) cue(sim, 'kael', 'gather', p, c, k.hits, k.lastAt - k.coilAt);
  });
  dashTo(k.lastAt, k.travel, k.hits + 1, (p) => stormFront(p, side, sim.bulkReach(c, p)));
  sim.schedule(k.lastAt, cast.token, () => {
    const p = mark();
    if (!p) return stop();
    cue(sim, 'kael', 'burst', p, c, k.lastRadius);
    for (const e of inCircle(sim, p, k.lastRadius)) {
      cmd.dealHeroDamage(sim, e, e === p ? k.lastMult : k.lastSideMult, { slot: 3 });
      daze(sim, e, k.stun);
    }
    siegeMode.splashEnemyStructures(sim, p.x - k.lastRadius, p.x + k.lastRadius, k.lastMult);
  });
}

/** Long Thần Truy Kích bấm được không: phải có địch để lao tới. */
export function canChase(sim: DefenseSim): CanResult {
  const near = combat.nearest(sim.commander!, sim.enemies());
  if (!near) return { ok: false, reason: 'Không có đối thủ' };
  return span(sim.commander!, near) <= KAEL.storm.far ? { ok: true } : { ok: false, reason: 'Địch ở quá xa' };
}

/**
 * Long Thần Truy Kích: bứt tốc tới đấm một cú, đổi chỗ, lại đấm. Đông địch thì mỗi người một cú rồi quay vòng, một địch thì đấm qua đấm lại
 * từ hai phía. Công trình chỉ bị đấm khi quanh đó không còn ai. Cuối cùng lao xuyên qua kẻ dính nhiều ám kình nhất, mọi vết nổ cùng lúc.
 */
export function castChase(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const k = KAEL.chase;
  const tune = SKILL_TUNING.longthan;
  const first = aim(sim);
  if (!first) return;
  st.energy = Math.max(0, st.energy - tune.cost);
  st.cooldowns.ultimate = sim.time + tune.cooldown;
  const cast = cmd.beginCast(sim, 'chase', k.duration, c.x, c.y, { dashStart: k.duration, dashEnd: k.duration });
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.start + k.burstAt + 60);

  const marks = new Map<DefenseUnit, number>();
  const fit = (p: Spot): Spot => ({ x: fitX(sim, p.x), y: fitY(sim, p.y) });
  const burst = (): void => {
    const hit = [...marks].filter(([e]) => e.alive);
    marks.clear();
    if (!hit.length) return;
    hit.forEach(([e, n], i) => {
      cue(sim, 'kael', 'sunder', e, c, n, i);
      cmd.dealHeroDamage(sim, e, sunderMult(n), { slot: 2, forceCrit: true });
      stun(sim, e, k.stun);
    });
    const at = hit.map(([e]) => e.x);
    siegeMode.splashEnemyStructures(sim, Math.min(...at) - k.radius, Math.max(...at) + k.radius, k.wreck);
  };
  /** Quanh đây không còn ai đứng: cho nổ nốt rồi thu quyền, khỏi đấm vào khoảng không. */
  const stop = (): void => {
    burst();
    sim.cancelToken(cast.token);
    st.cast = null;
    st.dodgeUntil = c.actionEnd = c.next = sim.time;
  };
  /** Chạy chặng thứ `n` tới `to`. `look`: hoành độ của đích. */
  const leg = (n: number, to: Spot, look: number): void => {
    c.facing = chaseFace(n, c, to, look);
    cue(sim, 'kael', 'chase', c, to, n, CHASE_LEGS[n].ms);
    dash(sim, cast, to, CHASE_LEGS[n].ms);
  };

  let prey: DefenseUnit | undefined = first;
  for (let i = 0; i < k.hops; i++) {
    sim.schedule(CHASE_LEGS[i].at, cast.token, () => {
      const near = sim.enemies().filter((e) => !i || span(c, e) <= k.range + sim.bulkReach(c, e));
      prey = !i && near.includes(first) ? first : chasePrey(near, c, marks, (e) => !!e.struct);
      if (!prey) return stop();
      leg(i, chaseSpot(prey, c, i, sim.bulkReach(c, prey), fit), prey.x);
    });
    sim.schedule(chaseAt(i), cast.token, () => {
      const p = prey;
      if (!p?.alive) return;
      c.facing = p.x >= c.x ? 1 : -1;
      brand(marks, p);
      for (const e of inCircle(sim, p, k.radius)) {
        cmd.dealHeroDamage(sim, e, e === p ? k.mult : k.sideMult, { slot: 2 });
        aid.hinder(sim, c, e, { rootMs: k.gap * 2 });
      }
      if (p.alive) cue(sim, 'kael', 'brand', p, c, p.id, cast.start + k.burstAt - sim.time);
    });
  }
  /** Kẻ bị lao xuyên qua: chọn lúc trượt lùi, gục rồi thì chọn lại. */
  let main: DefenseUnit | undefined;
  const heaviest = (): DefenseUnit | undefined => (main = main?.alive ? main : mostMarked(marks));
  sim.schedule(k.slideAt, cast.token, () => {
    const p = heaviest();
    if (!p) return stop();
    leg(k.hops, slideSpot(p, c, fit), p.x);
  });
  sim.schedule(k.dashAt, cast.token, () => {
    const p = heaviest();
    if (!p) return stop();
    const to = throughSpot(p, c, sim.bulkReach(c, p), fit);
    leg(k.hops + 1, to, p.x);
  });
  sim.schedule(k.lastAt, cast.token, () => {
    const p = heaviest();
    if (p) cmd.dealHeroDamage(sim, p, k.lastMult, { slot: 2 });
  });
  sim.schedule(k.burstAt, cast.token, burst);
}

/** Long Huyết đầy: hóa rồng, tiếng gầm đánh văng những kẻ đứng quanh. */
function awaken(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  const tune = SKILL_TUNING.longhoa;
  aim(sim);
  const cast = cmd.beginCast(sim, 'transform', tune.castTime, c.x, c.y, { anchored: true });
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.end);
  // Mã 0: động tác có bị ngắt thì vẫn hóa rồng xong. Đổi sang tướng khác giữa chừng thì bỏ.
  sim.schedule(tune.castTime, 0, () => {
    if (sim.ended || !c.alive || st.dragon || sim.cmdState !== st) return;
    wakeDragon(st, sim.time);
    breakFree(c);
    const cd = st.cooldowns;
    for (const k of ['combo', 'ultimate'] as const) cd[k] = Math.min(cd[k], sim.time);
    cd.transform = sim.time + KAEL.lockMs;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'transform', x: c.x, y: c.y, on: true });
    const r = KAEL.roar;
    st.bloodAt = sim.time;
    for (const e of inCircle(sim, c, r.radius)) {
      cmd.dealHeroDamage(sim, e, r.mult);
      daze(sim, e, r.stun);
      if (sim.controllable(e)) sim.pushUnit(e, e.x >= c.x ? r.push : -r.push);
    }
  });
}

/**
 * Pháp Tướng Quyền: nhảy lên, pháp tướng lửa sau lưng đấm luân phiên hai tay như mưa xuống sân, rồi nhập vào Kael để cùng lao xuống
 * chỗ đông nhất. Cú nện nổ vòng lửa, khói tan thì Kael đã về hình người.
 */
export function castAvatar(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const k = KAEL.avatar;
  const first = aim(sim);
  const fists = avatarFists(st);
  const cast = cmd.beginCast(sim, 'avatar', k.duration, c.x, c.y, { dashStart: k.diveAt, dashEnd: k.blastAt });
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.end);
  breakFree(c);
  cue(sim, 'kael', 'rise', c, first ?? c, fists, k.rainAt);

  /** Kẻ địch để đấm: người trước, công trình sau, gần trước xa sau. */
  const prey = (): DefenseUnit[] => {
    const hub = first?.alive ? first : c;
    const key = (e: DefenseUnit) => (e.struct ? 1e6 : 0) + span(c, e);
    return sim
      .enemies()
      .filter((e) => span(hub, e) <= k.reach)
      .sort((p, q) => key(p) - key(q));
  };
  sim.schedule(k.rainAt, cast.token, () => prey().forEach((e) => slow(sim, e, k.slow)));
  for (let i = 0; i < fists; i++) {
    sim.schedule(avatarThrowAt(i, fists), cast.token, () => {
      const list = prey();
      const spot = meteorSpot(list[i % Math.max(1, list.length)] ?? { x: c.x + c.facing * 190, y: c.y }, i);
      const at = { x: fitX(sim, spot.x), y: fitY(sim, spot.y) };
      cue(sim, 'kael', 'meteor', c, at, i, k.fallMs);
      sim.schedule(k.fallMs, cast.token, () => {
        for (const e of inCircle(sim, at, k.fistRadius)) cmd.dealHeroDamage(sim, e, k.fistMult, { slot: 3 });
      });
    });
  }
  sim.schedule(k.mergeAt, cast.token, () => {
    const p = thickest(prey(), k.radius / 2);
    if (p) c.facing = p.x >= c.x ? 1 : -1;
    cast.toX = fitX(sim, p ? p.x - c.facing * (50 + sim.bulkReach(c, p)) : c.x + c.facing * 120);
    cast.toY = fitY(sim, p?.y ?? c.y);
    cue(sim, 'kael', 'merge', c, { x: cast.toX, y: cast.toY }, fists, k.blastAt - k.mergeAt);
  });
  sim.schedule(k.blastAt, cast.token, () => {
    const land = { x: cast.toX, y: cast.toY };
    cue(sim, 'kael', 'burst', land, land, k.radius);
    for (const e of inCircle(sim, land, k.radius)) {
      cmd.dealHeroDamage(sim, e, k.mult, { slot: 3 });
      daze(sim, e, k.stun);
    }
    siegeMode.splashEnemyStructures(sim, land.x - k.radius, land.x + k.radius, k.mult);
    if (!c.alive) return;
    sleepDragon(st);
    st.frenzy = false;
    st.cooldowns.transform = Math.max(st.cooldowns.transform, sim.time + k.rest);
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'transform', x: land.x, y: land.y, on: false });
  });
}

/** Mỗi nhịp: Long Huyết đã đầy, người chơi đã bấm và đang rảnh tay thì hóa rồng, địch ở xa cũng được. Không có chỗ nào tự đưa Kael về hình người. */
export function keep(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  if (st.frenzy) c.stunnedUntil = c.rootedUntil = 0;
  // Chưa mở Nguyên Thủy Long Hóa mà mang Long Huyết sang từ vai khác thì cũng không hóa rồng.
  if (!st.wake || !isBloodFull(st) || !sim.hasCommanderSkill('longhoa')) return;
  if (st.cast || c.impact || sim.time < sim.cinematicUntil || sim.time < c.stunnedUntil || isSilenced(c, sim.time)) return;
  awaken(sim, c, st);
}
