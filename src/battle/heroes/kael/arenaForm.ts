/**
 * Kael ở Đấu trường: Long Huyết đầy thì tự hóa rồng và là rồng mãi tới khi tung Pháp Tướng Quyền, gục hoặc hết trận.
 * Nút thứ ba là Bão Quyền khi còn hình người, là Pháp Tướng Quyền khi đã hóa rồng. Nút thứ hai của dạng rồng là Long Thần Truy Kích.
 * Số liệu ở config/kael.ts.
 */
import type { BattleSim } from '../../BattleSim';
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
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import * as enemies from '../../arena/enemies';
import type { AnyHitKind, Unit } from '../../arena/types';
import { aim, breakFree, cue, fitX, fitY, inCircle, root, slow, stun } from '../arenaCast';

type Spot = { x: number; y: number };

/** Các động tác lớn: đang dở thì không bấm chồng chiêu khác. */
export const BIG_ACTS: ReadonlySet<string> = new Set(['ultimate', 'transform', 'dragonChase', 'storm', 'dragonAvatar']);

/** Đòn nào tích Long Huyết. Ba đòn của chính lần hóa rồng (gầm, mưa đấm, cú nện cuối) thì không. */
const SOURCE: Partial<Record<AnyHitKind, BloodSource>> = {
  jab: 'basic',
  cross: 'basic',
  riposte: 'basic',
  flurry: 'combo',
  finisher: 'combo',
  ultimate: 'thienlong',
  storm: 'storm',
  stormLast: 'blast',
  dragonUpper: 'basic',
  dragonRampage: 'combo',
  dragonCounter: 'basic',
  dragonChase: 'combo',
  dragonBurst: 'thienlong',
};

/** Một đòn vừa trúng. Trí Chiến gọi với `times` lớn hơn vì cả trận chỉ có vài lượt. */
export function fed(sim: BattleSim, h: Unit, kind: AnyHitKind, times = 1): void {
  const what = SOURCE[kind];
  if (what) feedBlood(h, h.action?.kind === 'combo' ? 'combo' : what, sim.time, times);
}

/** Bão Quyền: lao tới một kẻ địch, lướt qua lại quanh nó đấm tám cú từ tám phía, lùi ra lấy đà rồi tung cú đấm nổ. */
export function startStorm(sim: BattleSim): void {
  const h = sim.hero;
  const c = KAEL.storm;
  let prey = aim(sim);
  if (!prey) return;
  h.cooldowns.dragon = sim.time + c.cooldown;
  const side: 1 | -1 = h.x < prey.x ? -1 : 1;
  const a = sim.beginAction(h, 'storm', c.duration, prey.id);
  h.nextAttack = a.end + 40;
  h.dodgeFrom = a.start + c.from - c.travel * 2;
  h.dodgeUntil = a.start + c.lastAt + 60;

  /** Đích gục giữa chừng thì chuyển sang kẻ gần nhất. */
  const mark = (): Unit | null => {
    if (prey?.alive && !prey.untargetable) return prey;
    const next = sim.nearest(h);
    prey = next && sim.dist(h, next) <= c.hop + sim.bodyExtra(h, next) ? next : null;
    if (prey) a.targetId = prey.id;
    return prey;
  };
  /** Không còn ai quanh đây: thu quyền ngay, khỏi đấm vào khoảng không. */
  const stop = (): void => {
    sim.cancelToken(a.token);
    h.action = null;
    h.dodgeUntil = h.nextAttack = sim.time;
  };
  /** Lướt tới `spot` vừa kịp mốc `at`. */
  const dashTo = (at: number, travel: number, n: number, spot: (p: Unit) => Spot): void =>
    sim.schedule(a.start + at - travel, a.token, () => {
      const p = mark();
      if (!p) return stop();
      const to = spot(p);
      a.dash = { fromX: h.x, fromY: h.y, toX: fitX(to.x), toY: fitY(to.y), startOffset: at - travel, endOffset: at };
      h.facing = p.x >= a.dash.toX ? 1 : -1;
      cue(sim, h, 'kael', 'gust', h, { x: a.dash.toX, y: a.dash.toY }, n, travel);
    });

  for (let i = 0; i < c.hits; i++) {
    const at = c.from + i * c.gap;
    dashTo(at, i ? c.travel : c.travel * 2, i, (p) => stormSpot(p, i, side, sim.bodyExtra(h, p)));
    sim.schedule(a.start + at, a.token, () => {
      const p = mark();
      if (!p) return stop();
      for (const e of inCircle(sim, h, p, c.radius)) {
        combat.dealDamage(sim, h, e, e === p ? c.mult : c.sideMult, 'storm', i % 2 ? 'R' : 'L', i + 1);
        root(sim, e, c.gap * 2);
      }
    });
  }
  dashTo(c.coilAt, c.travel, c.hits, (p) => stormFront(p, side, sim.bodyExtra(h, p), 58));
  sim.schedule(a.start + c.coilAt, a.token, () => {
    const p = mark();
    if (p) cue(sim, h, 'kael', 'gather', p, h, c.hits, c.lastAt - c.coilAt);
  });
  dashTo(c.lastAt, c.travel, c.hits + 1, (p) => stormFront(p, side, sim.bodyExtra(h, p)));
  sim.schedule(a.start + c.lastAt, a.token, () => {
    const p = mark();
    if (!p) return stop();
    cue(sim, h, 'kael', 'burst', p, h, c.lastRadius);
    for (const e of inCircle(sim, h, p, c.lastRadius)) {
      combat.dealDamage(sim, h, e, e === p ? c.lastMult : c.lastSideMult, 'stormLast', 'R', c.hits + 1);
      stun(sim, e, c.stun);
    }
  });
}

/**
 * Long Thần Truy Kích: bứt tốc tới đấm một cú, đổi chỗ, lại đấm. Đông địch thì mỗi người một cú rồi quay vòng, một địch thì đấm qua đấm lại
 * từ hai phía. Mỗi cú gài một vết ám kình. Cuối cùng trượt lùi lấy đà, lao xuyên qua kẻ dính nhiều nhất, mọi vết nổ cùng lúc.
 */
export function startChase(sim: BattleSim): void {
  const h = sim.hero;
  const c = KAEL.chase;
  const tune = SKILL_TUNING.longthan;
  const first = aim(sim);
  if (!first) return;
  h.energy -= tune.cost;
  h.cooldowns.ultimate = sim.time + tune.cooldown;
  const a = sim.beginAction(h, 'dragonChase', c.duration, first.id);
  h.nextAttack = a.end + 40;
  h.dodgeFrom = a.start + CHASE_LEGS[0].at;
  h.dodgeUntil = a.start + c.burstAt + 60;
  // Có sẵn từ đầu để vùng chiêu của boss và việc xô đẩy biết Kael đang lướt.
  a.dash = { fromX: h.x, fromY: h.y, toX: h.x, toY: h.y, startOffset: CHASE_LEGS[0].at, endOffset: c.from };

  const marks = new Map<Unit, number>();
  const fit = (p: Spot): Spot => ({ x: fitX(p.x), y: fitY(p.y) });
  const burst = (): void => {
    let n = 0;
    for (const [e, k] of marks) {
      if (!e.alive) continue;
      cue(sim, h, 'kael', 'sunder', e, h, k, n++);
      combat.dealDamage(sim, h, e, sunderMult(k), 'dragonBurst', 'R', c.hops + 2);
      stun(sim, e, c.stun);
    }
    marks.clear();
  };
  /** Quanh đây không còn ai đứng: cho nổ nốt rồi thu quyền, khỏi đấm vào khoảng không. */
  const stop = (): void => {
    burst();
    sim.cancelToken(a.token);
    h.action = null;
    h.dodgeUntil = h.nextAttack = sim.time;
  };
  /** Chạy chặng thứ `n` tới `to`. `look`: hoành độ của đích. */
  const leg = (n: number, to: Spot, look: number): void => {
    const { at, ms } = CHASE_LEGS[n];
    a.dash = { fromX: h.x, fromY: h.y, toX: to.x, toY: to.y, startOffset: at, endOffset: at + ms };
    h.facing = chaseFace(n, h, to, look);
    cue(sim, h, 'kael', 'chase', h, to, n, ms);
  };

  let prey: Unit | undefined = first;
  for (let i = 0; i < c.hops; i++) {
    sim.schedule(a.start + CHASE_LEGS[i].at, a.token, () => {
      const near = sim.foes(h).filter((e) => !e.untargetable && (!i || sim.dist(h, e) <= c.range + sim.bodyExtra(h, e)));
      prey = !i && near.includes(first) ? first : chasePrey(near, h, marks, (e) => !!e.prop);
      if (!prey) return stop();
      leg(i, chaseSpot(prey, h, i, sim.bodyExtra(h, prey), fit), prey.x);
    });
    sim.schedule(a.start + chaseAt(i), a.token, () => {
      const p = prey;
      if (!p?.alive) return;
      h.facing = p.x >= h.x ? 1 : -1;
      brand(marks, p);
      for (const e of inCircle(sim, h, p, c.radius)) {
        combat.dealDamage(sim, h, e, e === p ? c.mult : c.sideMult, 'dragonChase', i % 2 ? 'R' : 'L', i + 1);
        root(sim, e, c.gap * 2);
      }
      if (p.alive) cue(sim, h, 'kael', 'brand', p, h, p.id, a.start + c.burstAt - sim.time);
    });
  }
  /** Kẻ bị lao xuyên qua: chọn lúc trượt lùi, gục rồi thì chọn lại. */
  let main: Unit | undefined;
  const heaviest = (): Unit | undefined => (main = main?.alive ? main : mostMarked(marks));
  sim.schedule(a.start + c.slideAt, a.token, () => {
    const p = heaviest();
    if (!p) return stop();
    leg(c.hops, slideSpot(p, h, fit), p.x);
  });
  sim.schedule(a.start + c.dashAt, a.token, () => {
    const p = heaviest();
    if (!p) return stop();
    const to = throughSpot(p, h, sim.bodyExtra(h, p), fit);
    leg(c.hops + 1, to, p.x);
  });
  sim.schedule(a.start + c.lastAt, a.token, () => {
    const p = heaviest();
    if (p) combat.dealDamage(sim, h, p, c.lastMult, 'dragonChase', 'R', c.hops + 1);
  });
  sim.schedule(a.start + c.burstAt, a.token, burst);
}

/** Long Huyết đầy: hóa rồng, tiếng gầm đánh văng những kẻ đứng quanh. */
export function awaken(sim: BattleSim): void {
  const h = sim.hero;
  const tune = SKILL_TUNING.longhoa;
  aim(sim);
  const a = sim.beginAction(h, 'transform', tune.castTime);
  h.nextAttack = h.dodgeUntil = a.end;
  h.dodgeFrom = a.start;
  // Mã riêng: động tác có bị ngắt thì vẫn hóa rồng xong.
  sim.schedule(a.end, ++sim.tokenSeq, () => {
    // Đổi sang tướng khác giữa lúc biến hình thì bỏ, đừng biến tướng mới thành rồng.
    if (sim.ended || !h.alive || h.dragon || sim.heroId !== 'kael') return;
    wakeDragon(h, sim.time);
    h.scale = tune.scale;
    breakFree(h);
    const cd = h.cooldowns;
    for (const k of ['combo', 'ultimate'] as const) cd[k] = Math.min(cd[k], sim.time);
    cd.dragon = sim.time + KAEL.lockMs;
    sim.emit({ type: 'transform', t: sim.time, unit: h.id, on: true });
    const c = KAEL.roar;
    for (const e of inCircle(sim, h, h, c.radius)) {
      combat.dealDamage(sim, h, e, c.mult, 'dragonRoar');
      stun(sim, e, c.stun);
      if (!enemies.isBoss(e)) aid.push(e, e.x >= h.x ? c.push : -c.push);
    }
  });
}

/**
 * Pháp Tướng Quyền: nhảy lên, pháp tướng lửa sau lưng đấm luân phiên hai tay như mưa xuống sân, rồi nhập vào Kael để cùng lao xuống
 * chỗ đông nhất. Cú nện nổ vòng lửa, khói tan thì Kael đã về hình người.
 */
export function startAvatar(sim: BattleSim): void {
  const h = sim.hero;
  const c = KAEL.avatar;
  const first = aim(sim);
  const fists = avatarFists(h);
  const a = sim.beginAction(h, 'dragonAvatar', c.duration, first?.id);
  h.nextAttack = a.end + 40;
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.end;
  breakFree(h);
  // Có sẵn từ đầu để vùng chiêu của boss và việc xô đẩy biết Kael đang ở trên không. Chỗ đáp chọn lúc pháp tướng nhập vào.
  a.dash = { fromX: h.x, fromY: h.y, toX: h.x, toY: h.y, startOffset: c.diveAt, endOffset: c.blastAt };
  cue(sim, h, 'kael', 'rise', h, first ?? h, fists, c.rainAt);

  const prey = (): Unit[] => {
    const hub = first?.alive ? first : h;
    return sim
      .foes(h)
      .filter((e) => sim.dist(hub, e) <= c.reach)
      .sort((p, q) => sim.dist(h, p) - sim.dist(h, q));
  };
  sim.schedule(a.start + c.rainAt, a.token, () => prey().forEach((e) => slow(sim, e, c.slow)));
  for (let i = 0; i < fists; i++) {
    sim.schedule(a.start + avatarThrowAt(i, fists), a.token, () => {
      const list = prey();
      const spot = meteorSpot(list[i % Math.max(1, list.length)] ?? { x: h.x + h.facing * 190, y: h.y }, i);
      const at = { x: fitX(spot.x), y: fitY(spot.y) };
      cue(sim, h, 'kael', 'meteor', h, at, i, c.fallMs);
      sim.schedule(sim.time + c.fallMs, a.token, () => {
        for (const e of inCircle(sim, h, at, c.fistRadius)) combat.dealDamage(sim, h, e, c.fistMult, 'dragonMeteor', i % 2 ? 'R' : 'L', i + 1);
      });
    });
  }
  let land: Spot = h;
  sim.schedule(a.start + c.mergeAt, a.token, () => {
    const p = thickest(prey(), c.radius / 2);
    if (p) h.facing = p.x >= h.x ? 1 : -1;
    land = { x: fitX(p ? p.x - h.facing * (50 + sim.bodyExtra(h, p)) : h.x + h.facing * 120), y: fitY(p?.y ?? h.y) };
    a.dash!.toX = land.x;
    a.dash!.toY = land.y;
    cue(sim, h, 'kael', 'merge', h, land, fists, c.blastAt - c.mergeAt);
  });
  sim.schedule(a.start + c.blastAt, a.token, () => {
    cue(sim, h, 'kael', 'burst', land, land, c.radius);
    for (const e of inCircle(sim, h, land, c.radius)) {
      combat.dealDamage(sim, h, e, c.mult, 'dragonAvatar', 'R');
      stun(sim, e, c.stun);
    }
    revert(sim);
    h.cooldowns.dragon = Math.max(h.cooldowns.dragon, sim.time + c.rest);
  });
}

/** Trở về hình người ngay: sau Pháp Tướng Quyền, lúc hết trận, hoặc trả lời sai ở Trí Chiến. */
export function revert(sim: BattleSim): void {
  const h = sim.hero;
  if (!h.dragon) return;
  sleepDragon(h);
  h.scale = 1;
  h.basicSwings = 0;
  if (h.frenzy) {
    h.frenzy = false;
    sim.emit({ type: 'dragonFx', t: sim.time, unit: h.id, fx: 'frenzyOff' });
  }
  if (h.action?.kind === 'dragonRampage') {
    sim.cancelToken(h.action.token);
    h.action = null;
  }
  sim.emit({ type: 'transform', t: sim.time, unit: h.id, on: false });
}

/** Hóa rồng chờ lệnh: chỉ tướng người chơi đang cầm. Kael của máy và Trí Chiến (chỉ trả lời câu hỏi) thì tự hóa. */
export const asks = (sim: BattleSim, h: Unit): boolean => h === sim.player.hero && !sim.wits;

/** Mỗi nhịp: Long Huyết đã đầy (và người chơi đã bấm), trên sân còn địch và đang rảnh tay thì hóa rồng. Không có chỗ nào tự đưa Kael về hình người. */
export function keep(sim: BattleSim, h: Unit): void {
  if (!isBloodFull(h) || (sim.wits && !sim.wits.opening) || (asks(sim, h) && !h.wake)) return;
  const busy = !!h.action && h.action.kind !== 'basic';
  if (busy || sim.time < sim.cinematicUntil || sim.time < h.stunnedUntil || isSilenced(h, sim.time) || !sim.nearest(h)) return;
  awaken(sim);
}
