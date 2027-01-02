/**
 * La Hầu trong trận Săn boss: chọn chiêu, đi lại, vùng sát thương và ba pha nhật thực. Từng chiêu nằm ở huntMoves.ts.
 * Mọi mốc giờ theo `clock`. Đồng hồ này chỉ chạy khi trận chạy, nên tuyệt kỹ dừng hình của Dương Tiễn dừng được cả boss.
 * `at` là tâm boss. `unit.x/y` là điểm nhận đòn: lúc một người ra tay thì nằm trên mép thân gần người đó nhất (`face`),
 * nên người đánh gần đứng quanh chân boss chứ không chui vào giữa hình.
 */
import { WEAKEN_ATK_MULT } from '../../config/army';
import { MAP_TILES } from '../../config/constants';
import { isSilenced } from '../../config/counters';
import { bossTeamHp } from '../../config/enemyBuff';
import { HUNT, SUN_FIGHT, type SunMoveId } from '../../config/hunt';
import type { AllyHeroUnit } from '../arena/types';
import { hurtGuardFoe } from '../defense/guards';
import { mulberry32, type DefenseUnit, type GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { pace, targetId } from './defenders';
import { STEP_X, STEP_Y, toField, toTile, type Pt } from './grid';
import { SUN_CAST, totality } from './huntMoves';
import type { SunAct, SunActId, SunBlade, SunEvent, SunZone } from './huntTypes';
import type { HazardBook, TideShove, ZoneShape } from './tideTypes';
import { drag, free, heroesUp, inZone, place, shove, spotOf, tickShoves, turnOf } from './zones';

const MID = MAP_TILES / 2;
/** Áp sát mục tiêu tới chừng này ô thì thôi bước. */
const CLOSE = 2.8;
/** Đã tới lượt ra chiêu mà còn đứng vướng người thì nán lại tối đa chừng này để tìm chỗ. */
const SETTLE_MS = 420;
/** Đuổi mãi chưa tới tầm chém thì lao thẳng vào. */
const CHASE_MS = 1300;
/** Người lọt vào trong thân boss bị đẩy ra với tốc độ này (ô mỗi ms). */
const CROWD = 0.012;
/** Tướng tự đánh đang tung chiêu mà khuất sau lưng boss thì trượt vòng ra với tốc độ này (ô mỗi ms). */
const ROUND = 0.0036;
/** Hướng thẳng lên trên màn hình, tính trong hệ ô. */
const UP = -0.75 * Math.PI;

export const gapOf = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Lưỡi hái đang ở đâu lúc `t`. */
export function bladeAt(b: SunBlade, t: number): Pt {
  const [t0, t1, t2, t3] = b.at;
  const out = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
  const home = Math.max(0, Math.min(1, (t - t2) / (t3 - t2)));
  const k = t < t2 ? 1 - (1 - out) ** 2 : 1 - home * home;
  return { x: b.from.x + (b.to.x - b.from.x) * k, y: b.from.y + (b.to.y - b.from.y) * k };
}

export class Eclipse implements HazardBook {
  /** 0, 1, 2: nhật thực một phần, hình khuyên, toàn phần. */
  phase = 0;
  clock = 0;
  /** Giờ của trận ở nhịp vừa tính, để phần vẽ đổi giờ trận sang đồng hồ này. */
  stamp = 0;
  readonly at: Pt = { x: MID, y: MID };
  act: SunAct | null = null;
  zones: SunZone[] = [];
  blades: SunBlade[] = [];
  shoves: TideShove[] = [];
  readonly fleeing = new Map<number, Pt>();
  /** Đang ở trên trời: không ai đánh trúng. */
  aloft = false;
  /** Kiệt sức tới lúc này: giáp mỏng, không ra đòn. */
  openUntil = 0;
  /** Khiên Toàn Thực lúc mới dựng. */
  wardMax = 0;
  readonly rand: () => number;
  /** Việc đã hẹn trong động tác đang làm. */
  private plan: { at: number; act: SunAct; run: () => void }[] = [];
  private glide: { from: Pt; to: Pt; start: number; ms: number } | null = null;
  private next = 0;
  private turn = 0;
  private prey: GuardFoe | null = null;
  /** Chỗ boss đang đi tới, tính lại sau mỗi quãng ngắn. */
  private goal: { p: Pt; until: number } | null = null;
  private stunFree = 0;
  private wasOpen = false;
  private seq = 0;
  private events: SunEvent[] = [];

  constructor(
    readonly unit: DefenseUnit,
    seed: number,
    /** Số Phó tướng người chơi mang theo. */
    mates = 0,
  ) {
    unit.hp = unit.maxHp = Math.round(HUNT.hp * bossTeamHp(mates));
    unit.atk = HUNT.atk;
    unit.def = HUNT.def;
    unit.name = 'La Hầu';
    unit.facing = -1;
    this.rand = mulberry32((seed ^ 0x2c1b3c6d) >>> 0);
    this.home();
  }

  get open(): boolean {
    return this.clock < this.openUntil;
  }

  /** Khiên còn lại, 0..1. */
  wardLeft(now: number): number {
    const { wardHp, wardUntil } = this.unit;
    return wardHp && wardUntil && now < wardUntil && this.wardMax ? Math.min(1, wardHp / this.wardMax) : 0;
  }

  get tempo(): number {
    return SUN_FIGHT.pace[this.phase];
  }

  consume(): SunEvent[] {
    if (!this.events.length) return this.events;
    const out = this.events;
    this.events = [];
    return out;
  }

  emit(e: SunEvent): void {
    this.events.push(e);
  }

  // ------------------------------------------------------------ chỗ đứng

  /** Dời điểm nhận đòn tới mép thân gần `who` (toạ độ sân) nhất. */
  face(who: Pt): void {
    const c = toField(this.at.x, this.at.y);
    const w = SUN_FIGHT.body * Math.SQRT2;
    const dx = who.x - c.x;
    const dy = who.y - c.y;
    const d = Math.hypot(dx / (w * STEP_X), dy / (w * STEP_Y));
    const k = d > 1 ? 1 / d : 1;
    this.unit.x = c.x + dx * k;
    this.unit.y = c.y + dy * k;
  }

  /** Trả điểm nhận đòn về tâm boss. */
  home(): void {
    place(this.unit, this.at);
  }

  toward(p: Pt): number {
    return Math.atan2(p.y - this.at.y, p.x - this.at.x);
  }

  /** Quay mặt về phía ô `p`. */
  turnTo(p: Pt): void {
    const side = p.x - this.at.x - (p.y - this.at.y);
    if (Math.abs(side) > 0.15) this.unit.facing = side > 0 ? 1 : -1;
  }

  /** Giữ một điểm trong phạm vi boss được đi. */
  leash(p: Pt): Pt {
    const d = Math.hypot(p.x - MID, p.y - MID);
    const k = d > SUN_FIGHT.leash ? SUN_FIGHT.leash / d : 1;
    return { x: MID + (p.x - MID) * k, y: MID + (p.y - MID) * k };
  }

  moveTo(p: Pt): void {
    Object.assign(this.at, this.leash(p));
  }

  /** Lướt tới `to` trong `ms`. */
  slideTo(to: Pt, ms: number): void {
    this.glide = { from: { ...this.at }, to: this.leash(to), start: this.clock, ms };
  }

  /** Nửa góc phía sau lưng, ở khoảng cách `r` ô, bị hình boss cao gấp mấy lần che mất. */
  private blind(r: number): number {
    return Math.asin(Math.min(0.92, SUN_FIGHT.hide / r));
  }

  /** Boss đứng ở `at` thì người ở ô `p` có bị hình boss che không. */
  hides(p: Pt, at: Pt = this.at): boolean {
    const d = Math.max(SUN_FIGHT.body, gapOf(p, at));
    return Math.abs(turnOf(Math.atan2(p.y - at.y, p.x - at.x), UP)) < this.blind(d) - 0.12;
  }

  /** Boss đứng ở `at` thì vướng tới mức nào: ai lọt vào trong thân, ai bị hình che. Tướng người chơi lái tính gấp ba. */
  private clash(sim: AssaultSim, at: Pt): number {
    const room = SUN_FIGHT.body + 0.35;
    let sum = 0;
    for (const f of heroesUp(sim, at)) {
      const p = toTile(f.x, f.y);
      const d = gapOf(p, at);
      const k = f === sim.commander ? 3 : 1;
      if (d < room) sum += k * (1 + room - d);
      else if (d < 7 && this.hides(p, at)) sum += k;
    }
    return sum;
  }

  /** Trong các chỗ `spots`, lấy chỗ ít vướng người nhất rồi tới chỗ gần `from` nhất. */
  private clearest(sim: AssaultSim, spots: Pt[], from: Pt, far: number): Pt {
    let best = from;
    let least = Infinity;
    for (const s of spots) {
      const p = this.leash(s);
      const cost = this.clash(sim, p) + far * gapOf(p, from);
      if (cost < least) [best, least] = [p, cost];
    }
    return best;
  }

  /** Chỗ rơi xuống trong vùng `z`: không đáp lên đầu ai, không che ai. */
  landing(sim: AssaultSim, z: Pt): Pt {
    const spots = [{ x: z.x, y: z.y }];
    for (const d of [1.1, 2.1]) for (let i = 0; i < 12; i++) spots.push({ x: z.x + Math.cos((i / 12) * 6.283) * d, y: z.y + Math.sin((i / 12) * 6.283) * d });
    return this.clearest(sim, spots, z, 0.3);
  }

  /** Bước tới được bao nhiêu mà không đứng đè lên tướng nào, nhiều nhất `most` ô. */
  stride(sim: AssaultSim, most: number): number {
    const near = Math.min(...heroesUp(sim, this.at).map((f) => gapOf(toTile(f.x, f.y), this.at)));
    return Math.max(0, Math.min(most, near - SUN_FIGHT.body - 0.5));
  }

  /**
   * Chỗ đứng đánh cho một người: quanh thân boss, cách `reach` ô, gần chỗ đang đứng nhất, không ở sau lưng boss.
   * `apart`: tránh cả chỗ các tướng khác đang đứng, để cả đội vây quanh boss thay vì dồn một phía.
   */
  berth(sim: AssaultSim, who: Pt, reach: number, apart = true): Pt {
    const p = toTile(who.x, who.y);
    const r = SUN_FIGHT.body + reach;
    const gap = Math.min(1.15, 1.9 / r);
    const from = this.toward(p);
    const taken = !apart ? [] : heroesUp(sim, p).filter((h) => (h as Pt) !== who).map((h) => toTile(h.x, h.y)).filter((q) => gapOf(q, this.at) <= r + 2).map((q) => this.toward(q));
    const edge = this.blind(r);
    let best = from;
    let least = Infinity;
    for (let i = 0; i <= 40; i++) {
      const a = UP + edge + (i / 40) * 2 * (Math.PI - edge);
      let cost = Math.abs(turnOf(a, from));
      for (const b of taken) cost += 4 * Math.max(0, gap - Math.abs(turnOf(a, b)));
      if (cost < least) [best, least] = [a, cost];
    }
    return { x: this.at.x + Math.cos(best) * r, y: this.at.y + Math.sin(best) * r };
  }

  // ------------------------------------------------------------ động tác

  /** Bắt đầu một động tác. `beats` là việc phải làm, tính từ lúc bắt đầu. */
  perform(id: SunActId, ms: number, poses: SunAct['poses'], beats: readonly (readonly [number, () => void])[] = [], air?: SunAct['air']): void {
    const act: SunAct = { id, start: this.clock, end: this.clock + ms, poses, air };
    this.act = act;
    this.glide = null;
    for (const [after, run] of beats) this.plan.push({ at: act.start + after, act, run });
    this.plan.sort((p, q) => p.at - q.at);
    this.emit({ type: 'act', id });
  }

  /** Đặt một vùng báo trước `warn` ms rồi nổ. */
  zone(move: SunMoveId, part: SunZone['part'], shape: ZoneShape, warn: number, mult: number, more: Partial<SunZone> = {}): SunZone {
    const warnAt = more.warnAt ?? this.clock;
    const hitAt = warnAt + warn;
    const z: SunZone = {
      ...shape,
      act: this.act,
      push: 0,
      stun: 0,
      side: 1,
      tickMult: 0,
      struck: false,
      ...more,
      id: ++this.seq,
      move,
      part,
      mult,
      warnAt,
      hitAt,
      endAt: Math.max(hitAt, more.endAt ?? 0),
      ticks: 0,
      nextTick: hitAt + (more.every ?? 0),
    };
    this.zones.push(z);
    return z;
  }

  /** Bỏ dở mọi việc: chiêu đang gồng, vùng chưa nổ, lưỡi hái đang bay. */
  private drop(): void {
    this.act = null;
    this.plan = [];
    this.glide = null;
    this.zones = [];
    this.blades = [];
    this.touchDown();
  }

  touchDown(): void {
    this.aloft = false;
    this.unit.immune = false;
  }

  /** Quỵ xuống trong `ms`: giáp mỏng, để cả đội dồn chiêu. */
  weaken(ms: number, hard = false): void {
    this.openUntil = this.clock + ms;
    this.perform('weak', ms, hard ? [[0, 'fall0'], [240, 'fall1'], [620, 'fall2'], [ms - 760, 'fall1'], [ms - 330, 'roar0']] : [[0, 'fall0'], [200, 'fall1'], [ms - 330, 'roar0']]);
  }

  /** Người đầu tiên xuống sân: La Hầu thức dậy. */
  start(sim: AssaultSim): void {
    const ms = SUN_FIGHT.awaken;
    this.perform('awaken', ms, [[0, 'idle0'], [340, 'roar0'], [760, 'roar1'], [1040, 'roar2'], [ms - 420, 'roar3']], [[1040, () => this.repel(sim)]]);
  }

  /** Tiếng gầm đẩy mọi người đứng sát ra xa. */
  repel(sim: AssaultSim): void {
    const { near, push } = SUN_FIGHT.totality;
    for (const f of sim.raiders()) {
      const p = toTile(f.x, f.y);
      if (gapOf(p, this.at) <= near) this.knock(sim, f, this.at, push, 380);
    }
  }

  private knock(sim: AssaultSim, f: GuardFoe, from: Pt, tiles: number, ms = 230): void {
    const p = toTile(f.x, f.y);
    const a = gapOf(p, from) < 0.05 ? f.id : Math.atan2(p.y - from.y, p.x - from.x);
    shove(sim, f, { x: p.x + Math.cos(a) * tiles, y: p.y + Math.sin(a) * tiles }, ms);
  }

  // ------------------------------------------------------------ mỗi nhịp

  tick(sim: AssaultSim, dt: number): void {
    const u = this.unit;
    this.home();
    u.moving = false;
    this.clock += dt;
    this.stamp = sim.time;
    if (!u.alive) return this.drop();
    this.checkPhase(sim);
    while (this.plan.length && this.plan[0].at <= this.clock) {
      const p = this.plan.shift()!;
      if (p.act === this.act) p.run();
    }
    this.follow();
    this.tickZones(sim, dt);
    this.tickBlades(sim);
    tickShoves(sim);
    if (!u.alive || sim.ended) return this.home();
    if (this.act && this.clock >= this.act.end) {
      this.act = null;
      this.prey = null;
      this.next = this.clock + SUN_FIGHT.rest * this.tempo;
    }
    if (!this.act) this.roam(sim, dt);
    this.crowd(sim, dt);
    if (this.open !== this.wasOpen) this.emit({ type: 'open', on: (this.wasOpen = this.open) });
    u.def = this.open ? HUNT.openDef : HUNT.def;
    this.home();
  }

  private checkPhase(sim: AssaultSim): void {
    const u = this.unit;
    if (this.act?.id === 'totality') {
      // Khiên vỡ trước khi trời tối hẳn: La Hầu ngã quỵ.
      if (this.wardLeft(sim.time) > 0 || !this.wardMax) return;
      this.wardMax = 0;
      this.drop();
      this.emit({ type: 'ward', up: false });
      this.weaken(SUN_FIGHT.totality.broken, true);
    } else if (this.phase < 2 && !this.aloft && this.act?.id !== 'awaken' && u.hp <= u.maxHp * HUNT.levels[this.phase]) {
      this.drop();
      this.openUntil = 0;
      this.phase++;
      this.turn = 0;
      totality(this, sim);
    }
  }

  private follow(): void {
    const g = this.glide;
    if (!g) return;
    const u = Math.min(1, (this.clock - g.start) / g.ms);
    const k = 1 - (1 - u) ** 2;
    this.at.x = g.from.x + (g.to.x - g.from.x) * k;
    this.at.y = g.from.y + (g.to.y - g.from.y) * k;
    if (u >= 1) this.glide = null;
  }

  /** Người boss nhắm trong chiêu tới: một nửa số lần là tướng người chơi đang lái, còn lại là tướng gần nhất. */
  target(sim: AssaultSim): GuardFoe | null {
    if (this.prey?.alive) return this.prey;
    const heroes = heroesUp(sim, this.at);
    const lead = sim.commander!;
    this.prey = lead.alive && this.rand() < 0.5 ? lead : (heroes[0] ?? null);
    if (!this.prey) {
      const near = (f: GuardFoe) => gapOf(toTile(f.x, f.y), this.at);
      this.prey = sim.raiders().sort((a, b) => near(a) - near(b))[0] ?? null;
    }
    return this.prey;
  }

  private roam(sim: AssaultSim, dt: number): void {
    const u = this.unit;
    const foe = this.target(sim);
    if (!foe) return;
    const p = toTile(foe.x, foe.y);
    this.turnTo(p);
    if (sim.time < u.stunnedUntil) {
      if (this.clock >= this.stunFree) this.stunFree = this.clock + SUN_FIGHT.stunRest;
      if (this.stunFree - this.clock > SUN_FIGHT.stunRest - SUN_FIGHT.stun) return;
    }
    const mute = isSilenced(u, sim.time);
    const deck = SUN_FIGHT.decks[this.phase];
    const move: SunMoveId = mute ? 'cleave' : deck[this.turn % deck.length];
    const reach = move === 'cleave' ? SUN_FIGHT.cleave.r - 0.7 : move === 'quick' ? SUN_FIGHT.quick.r - 0.6 : Infinity;
    const far = gapOf(this.at, p);
    const late = this.clock - this.next;
    const rooted = sim.time < (u.rootedUntil ?? 0);
    const tangled = this.clash(sim, this.at) >= 1;
    if (late >= (tangled && !rooted ? SETTLE_MS : 0) && (far <= reach || (late > CHASE_MS && !mute))) {
      this.goal = null;
      if (far > reach) return SUN_CAST.rush(this, sim, p);
      this.turn++;
      return SUN_CAST[move](this, sim, p);
    }
    if (rooted || (far <= CLOSE + 0.2 && !tangled)) {
      this.goal = null;
      return;
    }
    // Áp sát từ phía không che ai: đi vòng quanh người bị nhắm nếu cần, để hai hình không chồng lên nhau.
    if (!this.goal || this.clock >= this.goal.until) {
      const ring = Array.from({ length: 24 }, (_, i) => ({ x: p.x + Math.cos((i / 24) * 6.283) * CLOSE, y: p.y + Math.sin((i / 24) * 6.283) * CLOSE }));
      this.goal = { p: this.clearest(sim, ring, this.at, 0.3), until: this.clock + 260 };
    }
    const to = this.goal.p;
    const left = gapOf(this.at, to);
    if (left < 0.12) return;
    const k = Math.min(1, (SUN_FIGHT.walk * pace(sim, u) * dt) / 1000 / left);
    this.moveTo({ x: this.at.x + (to.x - this.at.x) * k, y: this.at.y + (to.y - this.at.y) * k });
    u.moving = true;
  }

  /** Thân boss là vật cản. Người đang lướt theo chiêu thì đi hết đoạn lướt đã. */
  private crowd(sim: AssaultSim, dt: number): void {
    if (this.aloft || this.glide) return;
    const room = SUN_FIGHT.body + 0.25;
    for (const f of sim.raiders()) {
      if ('kind' in f && sim.flies(f.kind)) continue;
      const p = toTile(f.x, f.y);
      const d = gapOf(p, this.at);
      const loose = free(sim, f);
      // Tung chiêu nối nhau thì không tự bước được: trượt vòng quanh thân boss cho tới khi hết bị che.
      const veiled = !loose && !sim.steered && d < 4.5 && this.hides(p);
      if (d >= room && !veiled) continue;
      let a = d < 0.05 ? f.id : this.toward(p);
      if (veiled) a += ((turnOf(a, UP) < 0 ? -1 : 1) * ROUND * dt) / Math.max(1, d);
      const r = Math.max(d, Math.min(room, d + CROWD * dt));
      const to = { x: this.at.x + Math.cos(a) * r, y: this.at.y + Math.sin(a) * r };
      if (loose) place(f, to);
      else this.nudge(sim, f, toField(to.x, to.y));
    }
  }

  /** Dời tướng đang tung chiêu tại chỗ: dời luôn mốc của chiêu, không thì chiêu kéo tướng về chỗ cũ. */
  private nudge(sim: AssaultSim, c: Pt, to: Pt): void {
    const cast = sim.cmdState!.cast!;
    if (cast.cloud) return;
    const age = sim.time - cast.start;
    const { dashStart = 0, dashEnd = 0 } = cast;
    if (dashEnd && age > dashStart && age < dashEnd) return;
    const [dx, dy] = [to.x - c.x, to.y - c.y];
    if (!dashEnd || age <= dashStart) {
      cast.fromX += dx;
      cast.fromY += dy;
    }
    if (!dashEnd || age >= dashEnd) {
      cast.toX += dx;
      cast.toY += dy;
    }
    c.x = to.x;
    c.y = to.y;
  }

  // ------------------------------------------------------------ sát thương

  private force(sim: AssaultSim): number {
    const u = this.unit;
    return u.atk * SUN_FIGHT.power[this.phase] * (sim.time < u.weakenUntil ? WEAKEN_ATK_MULT : 1);
  }

  /** Một người trúng đòn. Trả về false khi đã né hoặc gạt được. */
  private wound(sim: AssaultSim, f: GuardFoe, mult: number, tick: boolean): boolean {
    const { sub, soldier, shiki } = SUN_FIGHT.share;
    const share = !('kind' in f) ? sub : f.hero ? 1 : f.shiki ? shiki : soldier;
    const { x, y } = f;
    const damage = hurtGuardFoe(sim, f, this.force(sim) * mult * share, this.unit);
    if (damage <= 0) return false;
    this.emit({ type: 'hit', x, y, damage, hero: !('kind' in f) || !!f.hero, tick });
    return true;
  }

  private strike(sim: AssaultSim, z: SunZone): void {
    const tick = z.ticks;
    let hits = 0;
    for (const f of sim.raiders()) {
      if (!f.alive || !inZone(z, toTile(f.x, f.y))) continue;
      if (!this.wound(sim, f, tick ? z.tickMult : z.mult, tick > 0)) continue;
      hits++;
      if (tick || !f.alive) continue;
      if (z.push) this.knock(sim, f, z.shape === 'line' ? this.beside(z, toTile(f.x, f.y)) : z, z.push);
      if (z.stun) (f as DefenseUnit | AllyHeroUnit).stunnedUntil = Math.max((f as AllyHeroUnit).stunnedUntil ?? 0, sim.time + z.stun);
    }
    this.emit({ type: 'strike', zone: z, tick, hits });
  }

  /** Điểm trên trục của vệt thẳng ngang với `p`: bị húc thì văng sang hai bên. */
  private beside(z: SunZone, p: Pt): Pt {
    const c = Math.cos(z.angle!);
    const s = Math.sin(z.angle!);
    const along = (p.x - z.x) * c + (p.y - z.y) * s;
    return { x: z.x + c * along, y: z.y + s * along };
  }

  private tickZones(sim: AssaultSim, dt: number): void {
    const { clock } = this;
    for (const z of [...this.zones]) {
      if (!z.struck && z.act && z.act !== this.act) {
        z.endAt = 0;
        continue;
      }
      if (clock < z.warnAt) continue;
      if (z.chase) {
        const to = spotOf(sim, z.chase.key, z);
        const d = to ? gapOf(z, to) : 0;
        if (to && d > 0.01) {
          const k = Math.min(1, (z.chase.speed * dt) / 1000 / d);
          Object.assign(z, this.leash({ x: z.x + (to.x - z.x) * k, y: z.y + (to.y - z.y) * k }));
        }
      }
      for (const s of z.safe ?? []) if (s.onBoss) Object.assign(s, this.at);
      if (z.pull && !z.struck) for (const f of sim.raiders()) if (gapOf(toTile(f.x, f.y), z) <= z.pull.reach) drag(sim, f, z, (z.pull.speed * dt) / 1000);
      if (z.part === 'flight') continue;
      if (!z.struck) {
        if (clock < z.hitAt) continue;
        z.struck = true;
        this.strike(sim, z);
      } else if (z.every && clock >= z.nextTick && clock < z.endAt) {
        z.ticks++;
        z.nextTick += z.every;
        this.strike(sim, z);
      }
      if (!this.unit.alive || sim.ended) return;
    }
    this.zones = this.zones.filter((z) => clock < z.endAt);
  }

  private tickBlades(sim: AssaultSim): void {
    if (!this.blades.length) return;
    const { clock } = this;
    const w = SUN_FIGHT.wheel;
    for (const b of this.blades) {
      const [t0, t1, t2, t3] = b.at;
      if (clock < t0) continue;
      const p = bladeAt(b, clock);
      const resting = clock >= t1 && clock < t2;
      if (clock >= t2 && !b.back) {
        b.back = true;
        b.seen.clear();
      }
      const spin = resting && clock >= b.nextSpin;
      if (spin) b.nextSpin = clock + w.spinEvery;
      if (resting && !spin) continue;
      for (const f of sim.raiders()) {
        const q = toTile(f.x, f.y);
        if (!f.alive || gapOf(p, q) > w.half + (resting ? 0.55 : 0.15)) continue;
        const key = targetId(f);
        if (!resting && b.seen.has(key)) continue;
        if (!resting) b.seen.add(key);
        this.wound(sim, f, resting ? w.spinMult : w.mult, resting);
      }
      if (clock >= t3) this.emit({ type: 'catch', blade: b });
    }
    this.blades = this.blades.filter((b) => clock < b.at[3]);
  }
}

export function setupHunt(sim: AssaultSim): Eclipse {
  return new Eclipse(sim.units.find((u) => u.guard?.heroId === 'nhatthuc')!, sim.raid.seed ?? 5, sim.squadOrder.length - 1);
}
