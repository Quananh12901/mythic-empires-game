/** La Hầu hóa Toàn Thực ở Đấu trường: bỏ lưỡi hái, đấm luân phiên hai nắm đấm lửa. Đánh thường và vật bay của hình người cũng ở đây vì hai dạng dùng chung. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import type { AnyHitKind, Unit } from '../../arena/types';
import { growGiant, shrinkGiant } from '../../../config/giant';
import { brand, breakMult, eat, FISTS, isTotal, justErupted, SUN, sunStage, type Bite, type Fist } from '../../../config/nhatthuc';
import { aim, announce, breakFree, cue, fitX, fitY, gain, inCircle, root, stun } from '../arenaCast';

export type Spot = { x: number; y: number };

/** Điểm cách `from` một quãng `reach` về phía `to`. Hai điểm trùng nhau thì lấy hướng đang quay mặt. */
export function ahead(from: Spot, to: Spot, facing: 1 | -1, reach: number): Spot {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  return d < 8 ? { x: from.x + facing * reach, y: from.y } : { x: from.x + (dx / d) * reach, y: from.y + (dy / d) * reach };
}

/** Ăn thêm một phần mặt trời, báo cho phần vẽ khi sang nấc mới. */
export function feast(sim: BattleSim, h: Unit, what: Bite): void {
  const was = sunStage(h);
  eat(h, what, sim.wits ? SUN.witsFeed : 1);
  const now = sunStage(h);
  if (now > was) cue(sim, h, 'nhatthuc', 'eclipse', h, h, now);
}

/** Những kẻ một vật bay từ `from` tới `to` quét trúng, và lúc nó lướt qua từng người (0 lúc đi, 1 lúc tới). */
export function swept(sim: BattleSim, h: Unit, from: Spot, to: Spot, halfY: number): { e: Unit; at: number }[] {
  const dx = to.x - from.x;
  const dy = (to.y - from.y) * 2;
  const len2 = dx * dx + dy * dy || 1;
  const out: { e: Unit; at: number }[] = [];
  for (const e of sim.foes(h)) {
    const ex = e.x - from.x;
    const ey = (e.y - from.y) * 2;
    const at = Math.max(0, Math.min(1, (ex * dx + ey * dy) / len2));
    if (Math.hypot(ex - dx * at, ey - dy * at) <= halfY + sim.bodyExtra(h, e)) out.push({ e, at });
  }
  return out;
}

/** Vật bay từ `from` tới `to`: gọi `land` với từng người đúng lúc nó lướt qua. Trả về số người trên đường bay. */
export function fly(sim: BattleSim, h: Unit, from: Spot, to: Spot, c: { ms: number; halfY: number }, land: (e: Unit) => void): number {
  const struck = swept(sim, h, from, to, c.halfY);
  for (const { e, at } of struck) {
    sim.schedule(sim.time + at * c.ms, 0, () => {
      if (h.look === 'nhatthuc') land(e);
    });
  }
  return struck.length;
}

const whiff = (sim: BattleSim, h: Unit): void => sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });

/** Chỗ xa nhất vật bay ném về phía `tgt` tới được, trong `reach` px. */
function flightEnd(h: Unit, tgt: Spot, reach: number): Spot {
  const to = ahead(h, tgt, h.facing, reach);
  return { x: fitX(to.x, 10), y: fitY(to.y) };
}

/** Đánh thường hình người: quét cả hàng trước mặt. Từ nhật thực một phần trở lên thì mỗi nhát ném thêm một lưỡi lửa. */
export function startReap(sim: BattleSim, h: Unit, target: Unit): void {
  const c = SUN.basic;
  const a = sim.beginAction(h, 'nhatthucBasic', c.duration, target.id);
  h.nextAttack = Math.max(sim.time + h.attackInterval / sim.attackSpeed(h), a.end);
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) return whiff(sim, h);
    const beside = sim.foes(h).filter((e) => {
      const fwd = (e.x - h.x) * h.facing;
      return e !== tgt && fwd > -30 && fwd <= sim.reachTo(h, e) * 1.15 && Math.abs(e.y - h.y) <= c.halfY;
    });
    combat.dealDamage(sim, h, tgt, c.mult, 'nhatthucBasic');
    for (const e of beside) combat.dealDamage(sim, h, e, c.sideMult, 'nhatthucSweep');
    feast(sim, h, 'basic');
    if (sunStage(h) >= 1) throwCrescent(sim, h, tgt);
  });
}

/** Lưỡi lửa bay về phía đích, xuyên qua mọi kẻ trên đường. */
function throwCrescent(sim: BattleSim, h: Unit, tgt: Spot): void {
  const c = SUN.crescent;
  const from = { x: h.x, y: h.y };
  const to = flightEnd(h, tgt, c.reach);
  cue(sim, h, 'nhatthuc', 'crescent', from, to, h.scale, c.ms);
  fly(sim, h, from, to, c, (e) => combat.dealDamage(sim, h, e, c.mult, 'nhatthucCrescent'));
}

/** Hút những kẻ trong vòng về tâm `at`. Boss đứng yên, kẻ đang lướt né thì không bị hút. */
export function pullIn(sim: BattleSim, h: Unit, at: Spot, radius: number, pull: { ms: number; spread: number }, token: number): void {
  const hole = { ...at, facing: 1 as const, alive: true };
  for (const e of inCircle(sim, h, at, radius)) {
    if (sim.time < e.dodgeFrom || sim.time >= e.dodgeUntil) aid.yank(sim, hole, e, { delayMs: 0, ms: pull.ms, gap: 0, spread: pull.spread }, token);
  }
}

/** Một nắm đấm trúng `e`: gây sát thương rồi đóng ấn. Đòn bị né hay gạt thì không dính ấn. */
function punch(sim: BattleSim, h: Unit, e: Unit, mult: number, fist: Fist, kind: AnyHitKind, index?: number): void {
  const landed = h.hitsLanded;
  combat.dealDamage(sim, h, e, mult, kind, undefined, index);
  if (e.alive && h.hitsLanded > landed && brand(e, fist, sim.time)) erupt(sim, h, e);
}

/** Giao Thực: kẻ vừa mang đủ hai ấn nổ thành nhật thực, lan sang người đứng cạnh. Trí Chiến chỉ vẽ vì sát thương ở đó tính theo câu trả lời. */
function erupt(sim: BattleSim, h: Unit, e: Unit): void {
  const c = SUN.giaothuc;
  sim.schedule(sim.time + c.delay, 0, () => {
    if (h.look !== 'nhatthuc' || !h.alive || !e.alive) return;
    cue(sim, h, 'nhatthuc', 'erupt', e, e, c.radius);
    if (sim.wits) return;
    for (const o of inCircle(sim, h, e, c.radius)) {
      if (o === e || !justErupted(o, sim.time)) combat.dealDamage(sim, h, o, o === e ? c.mult : c.splash, 'nhatthucErupt', undefined, undefined, true);
    }
  });
}

/** Song Hỏa Quyền: một lần đánh đấm đủ hai tay, tay vàng trước tay đen sau. Mỗi cú phóng một nắm đấm lửa bay xuyên cả hàng. */
export function startFists(sim: BattleSim, h: Unit, target: Unit): void {
  const c = SUN.songhoa;
  const a = sim.beginAction(h, 'nhatthucGiantBasic', c.duration, target.id);
  // Chừa một khe sau mỗi lượt để máy tự đánh kịp tung chiêu.
  h.nextAttack = Math.max(sim.time + h.attackInterval / sim.attackSpeed(h), a.end + 40);
  FISTS.forEach((fist, i) => {
    sim.schedule(a.start + c.hits[i], a.token, () => {
      const tgt = combat.resolveTarget(sim, h, a);
      if (!tgt) return whiff(sim, h);
      const from = { x: h.x, y: h.y };
      const to = flightEnd(h, tgt, c.reach);
      cue(sim, h, 'nhatthuc', 'fist', from, to, i, c.ms);
      punch(sim, h, tgt, c.mult, fist, 'nhatthucGiantBasic', i + 1);
      fly(sim, h, from, to, c, (e) => e !== tgt && punch(sim, h, e, c.sideMult, fist, 'nhatthucGiantBasic', i + 1));
    });
  });
}

/** Nuốt chửng mặt trời xong: hóa Toàn Thực, cả ba chiêu của dạng này dùng được ngay. */
export function grow(sim: BattleSim, h: Unit): void {
  const cd = h.cooldowns;
  growGiant(h, 'nhatthuc', sim.time);
  h.scale = SUN.form.size;
  for (const k of ['skill1', 'skill2', 'ultimate'] as const) cd[k] = Math.min(cd[k], sim.time);
  breakFree(h);
  cue(sim, h, 'nhatthuc', 'giant', h, h, 1, SUN.form.ms);
}

export function shrink(sim: BattleSim, h: Unit): void {
  if (!isTotal(h)) return;
  shrinkGiant(h, sim.time);
  h.scale = 1;
  h.cooldowns.ultimate = Math.max(h.cooldowns.ultimate, sim.time + SUN.toainhat.rest);
  cue(sim, h, 'nhatthuc', 'giant', h);
}

/** Giữ dạng tới khi hết giờ thì tự đập mặt trời. Trí Chiến thì giữ tới khi trả lời sai. */
export function keep(sim: BattleSim, h: Unit): void {
  if (!isTotal(h)) return;
  if (sim.wits) h.giantUntil = sim.time + SUN.form.ms;
  breakFree(h);
  if (sim.time >= h.giantUntil! && !sim.busyWithHeroSkill()) startBreak(sim);
}

/** Chỗ chiêu rơi xuống: giữa chân kẻ địch gần nhất trong tầm, không có thì ngay trước mặt. */
function spotFor(sim: BattleSim, h: Unit, range: number): { prey: Unit | null; at: Spot } {
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= range + sim.bodyExtra(h, near) ? near : null;
  return { prey, at: { x: fitX(prey?.x ?? h.x + h.facing * 260), y: fitY(prey?.y ?? h.y) } };
}

/** Chiêu 1: Hợp Nhật Quyền. Hai nắm đấm khổng lồ từ hai phía ép cả đám vào giữa rồi đập vào nhau, ai ở giữa cũng dính đủ hai ấn. */
function startClash(sim: BattleSim): void {
  const h = sim.hero;
  const c = SUN.hopnhat;
  const { prey, at } = spotFor(sim, h, c.range);
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nhatthucGiantSkill1', c.duration, prey?.id);
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhatthuc', 1, at.x, at.y, true);
  sim.schedule(a.start + c.from, a.token, () => pullIn(sim, h, at, c.radius, { ms: c.hitAt - c.from - 20, spread: c.spread }, a.token));
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const struck = inCircle(sim, h, at, c.radius);
    for (const e of struck) {
      punch(sim, h, e, c.mult, 'both', 'nhatthucGiantSkill1');
      stun(sim, e, c.stun);
    }
    if (struck.length) gain(h, 10);
  });
}

/**
 * Chiêu 2: Cửu Nhật Quyền. Tám mặt trời đen mở ra vây kín đám địch nên không ai chạy ra được. La Hầu đấm luân phiên vào một mặt trời đen trước mặt,
 * nắm đấm chui ra từ tám mặt trời kia, rồi mặt trời thứ chín trên cao giáng cú cuối bằng cả hai tay.
 */
function startNine(sim: BattleSim): void {
  const h = sim.hero;
  const c = SUN.cuunhat;
  const { prey, at } = spotFor(sim, h, c.range);
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'nhatthucGiantSkill2', c.duration, prey?.id);
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhatthuc', 2, at.x, at.y, true);
  sim.schedule(a.start + c.openAt, a.token, () => {
    for (const e of inCircle(sim, h, at, c.radius)) root(sim, e, c.lastAt - c.openAt);
  });
  const kind = 'nhatthucGiantSkill2';
  for (let i = 0; i < c.fists; i++) {
    sim.schedule(a.start + c.from + i * c.gap, a.token, () => {
      for (const e of inCircle(sim, h, at, c.radius)) punch(sim, h, e, c.mult, FISTS[i % 2], kind, i + 1);
    });
  }
  sim.schedule(a.start + c.lastAt, a.token, () => {
    const struck = inCircle(sim, h, at, c.radius);
    for (const e of struck) {
      punch(sim, h, e, c.lastMult, 'both', kind, c.fists + 1);
      stun(sim, e, c.stun);
    }
    if (struck.length) gain(h, 10);
  });
}

/** Chiêu 3: Toái Nhật Quyền. Moi mặt trời trong ngực ra, đập nát bằng hai nắm đấm, nổ khắp vùng quanh mình rồi về hình người. Đập càng sớm càng mạnh. */
function startBreak(sim: BattleSim): void {
  const h = sim.hero;
  const c = SUN.toainhat;
  aim(sim);
  const mult = breakMult(h, sim.time);
  const a = sim.beginAction(h, 'nhatthucGiantSkill3', c.duration);
  h.nextAttack = a.end;
  announce(sim, h, 'nhatthuc', 3, h.x, h.y, true);
  sim.schedule(a.start + c.at, a.token, () => {
    for (const e of inCircle(sim, h, h, c.radius)) {
      combat.dealDamage(sim, h, e, mult, 'nhatthucGiantSkill3');
      stun(sim, e, c.stun);
    }
    if (sim.ended || !h.alive) return;
    aid.heal(sim, h, h.maxHp * c.heal);
    shrink(sim, h);
  });
}

export const FORM_SKILLS = [startClash, startNine, startBreak] as const;

/** Máy tự đánh: hai chiêu đầu dùng liên tục, sắp hết giờ thì đập mặt trời. */
export function autoThink(sim: BattleSim, h: Unit, d: number): void {
  if (h.giantUntil! - sim.time < SUN.form.breakUnder && sim.canSkill3().ok) sim.requestSkill3();
  else if (d <= SUN.cuunhat.range && sim.canSkill2().ok) sim.requestSkill2();
  else if (d <= SUN.hopnhat.range && sim.canSkill1().ok) sim.requestSkill1();
}
