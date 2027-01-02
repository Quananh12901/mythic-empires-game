/** La Hầu hóa Toàn Thực trên sân làng. Cùng bộ chiêu với `arenaForm.ts`; vật bay của hình người cũng ở đây vì hai dạng dùng chung. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as combat from '../../defense/combat';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { CommanderState, DefenseUnit } from '../../defense/types';
import { growGiant, shrinkGiant } from '../../../config/giant';
import { brand, breakMult, eat, FISTS, isTotal, justErupted, SUN, sunStage, type Bite, type Fist } from '../../../config/nhatthuc';
import { aim, breakFree, cue, daze, fitX, fitY, inCircle, span } from '../defenseCast';
import { ahead, type Spot } from './arenaForm';

/** La Hầu còn đang cầm trận: vật bay đã ném ra chỉ gây sát thương khi đúng chủ của nó còn đó. */
const present = (sim: DefenseSim): boolean => !sim.ended && !!sim.commander?.alive && sim.cmdState?.heroId === 'nhatthuc';

/** Ăn thêm một phần mặt trời, báo cho phần vẽ khi sang nấc mới. */
export function feast(sim: DefenseSim, what: Bite): void {
  const st = sim.cmdState!;
  const was = sunStage(st);
  eat(st, what);
  const now = sunStage(st);
  if (now > was) cue(sim, 'nhatthuc', 'eclipse', sim.commander!, sim.commander!, now);
}

/** Vật bay từ `from` tới `to`: gọi `land` với từng kẻ đúng lúc nó lướt qua. Trả về số kẻ trên đường bay. */
export function fly(sim: DefenseSim, from: Spot, to: Spot, c: { ms: number; halfY: number }, land: (e: DefenseUnit) => void): number {
  const dx = to.x - from.x;
  const dy = (to.y - from.y) * 1.25;
  const len2 = dx * dx + dy * dy || 1;
  let n = 0;
  for (const e of sim.enemies()) {
    const ex = e.x - from.x;
    const ey = (e.y - from.y) * 1.25;
    const at = Math.max(0, Math.min(1, (ex * dx + ey * dy) / len2));
    if (Math.hypot(ex - dx * at, ey - dy * at) > c.halfY) continue;
    n++;
    sim.schedule(at * c.ms, 0, () => {
      if (present(sim)) land(e);
    });
  }
  return n;
}

/** Đánh thường hình người, phần lan: quét cả hàng trước mặt, ăn mặt trời, và ném lưỡi lửa từ nhật thực một phần trở lên. */
export function sweep(sim: DefenseSim, u: DefenseUnit, tgt: DefenseUnit, strong: number): void {
  const c = SUN.basic;
  const reach = cmd.commanderReach(sim) * 1.15;
  for (const e of sim.enemies()) {
    const fwd = (e.x - u.x) * u.facing;
    if (e !== tgt && fwd > -30 && fwd <= reach && Math.abs(e.y - u.y) <= c.halfY) cmd.dealHeroDamage(sim, e, c.sideMult * strong);
  }
  feast(sim, 'basic');
  if (sunStage(sim.cmdState!) < 1) return;
  const blade = SUN.crescent;
  const from = { x: u.x, y: u.y };
  const to = ahead(from, tgt, u.facing, blade.reach);
  cue(sim, 'nhatthuc', 'crescent', from, to, 1, blade.ms);
  fly(sim, from, to, blade, (e) => cmd.dealHeroDamage(sim, e, blade.mult));
}

/** Hút những kẻ trong vòng về tâm `at`. Boss, tướng và công trình đứng yên. */
export function pullIn(sim: DefenseSim, at: Spot, radius: number, pull: { ms: number; spread: number }, token: number): void {
  const hole = { ...at, facing: 1 as const, alive: true };
  for (const e of inCircle(sim, at, radius)) aid.yank(sim, hole, e, { delayMs: 0, ms: pull.ms, gap: 0, spread: pull.spread }, token);
}

/** Một nắm đấm trúng `e`: gây sát thương rồi đóng ấn. Đòn bị gạt thì không dính ấn. */
function punch(sim: DefenseSim, e: DefenseUnit, mult: number, fist: Fist, slot?: 1 | 2 | 3): void {
  if (cmd.dealHeroDamage(sim, e, mult, { slot }) > 0 && e.alive && brand(e, fist, sim.time)) erupt(sim, e);
}

/** Giao Thực: kẻ vừa mang đủ hai ấn nổ thành nhật thực, lan sang người đứng cạnh. */
function erupt(sim: DefenseSim, e: DefenseUnit): void {
  const c = SUN.giaothuc;
  sim.schedule(c.delay, 0, () => {
    if (!present(sim) || !e.alive) return;
    cue(sim, 'nhatthuc', 'erupt', e, e, c.radius);
    for (const o of inCircle(sim, e, c.radius)) {
      if (o === e || !justErupted(o, sim.time)) cmd.dealHeroDamage(sim, o, o === e ? c.mult : c.splash);
    }
  });
}

/** Song Hỏa Quyền: nắm đấm thứ `i` (0 tay vàng, 1 tay đen) bay ra xuyên cả hàng. */
function throwFist(sim: DefenseSim, u: DefenseUnit, tgt: DefenseUnit, i: 0 | 1, strong: number): void {
  const c = SUN.songhoa;
  const from = { x: u.x, y: u.y };
  const to = ahead(from, tgt, u.facing, c.reach);
  cue(sim, 'nhatthuc', 'fist', from, to, i, c.ms);
  fly(sim, from, to, c, (e) => e !== tgt && punch(sim, e, c.sideMult * strong, FISTS[i], undefined));
}

/**
 * Một lần đánh thường đấm đủ hai tay. Tay vàng vừa trúng `tgt` (mã chung đã trừ máu), tay đen ra sau một nhịp.
 * Đang bung chiêu, bị choáng hay đã sang lượt đánh khác thì thôi tay đen.
 */
export function oneTwo(sim: DefenseSim, u: DefenseUnit, tgt: DefenseUnit, strong: number): void {
  const c = SUN.songhoa;
  const swing = u.actionStart;
  if (tgt.alive && brand(tgt, 'sun', sim.time)) erupt(sim, tgt);
  throwFist(sim, u, tgt, 0, strong);
  sim.schedule(c.hits[1] - c.hits[0], 0, () => {
    const st = sim.cmdState;
    if (!present(sim) || !isTotal(st!) || st!.cast || u.actionStart !== swing || sim.time < u.stunnedUntil) return;
    const near = tgt.alive ? tgt : combat.nearest(u, sim.enemies());
    if (!near || span(u, near) > c.reach) return;
    u.facing = near.x >= u.x ? 1 : -1;
    throwFist(sim, u, near, 1, strong);
    punch(sim, near, c.mult * strong, 'night');
  });
}

/** Nuốt chửng mặt trời xong: hóa Toàn Thực, cả ba chiêu của dạng này dùng được ngay. */
export function grow(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  const cd = st.cooldowns;
  growGiant(st, 'nhatthuc', sim.time);
  for (const k of ['skill1', 'skill2', 'ultimate'] as const) cd[k] = Math.min(cd[k], sim.time);
  breakFree(c);
  cue(sim, 'nhatthuc', 'giant', c, c, 1, SUN.form.ms);
}

/** Giữ dạng tới khi hết giờ thì tự đập mặt trời. */
export function keep(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  if (!isTotal(st)) return;
  breakFree(c);
  if (sim.time >= st.giantUntil! && !st.cast && !c.impact) castBreak(sim);
}

/** Chỗ chiêu rơi xuống: giữa chân kẻ địch gần nhất trong tầm, không có thì ngay trước mặt. */
function spotFor(sim: DefenseSim, range: number): Spot {
  const c = sim.commander!;
  const near = aim(sim);
  const prey = near && span(c, near) <= range ? near : undefined;
  return { x: fitX(sim, prey?.x ?? c.x + c.facing * 260), y: fitY(sim, prey?.y ?? c.y) };
}

/** Chiêu 1: Hợp Nhật Quyền. Hai nắm đấm khổng lồ từ hai phía ép cả đám vào giữa rồi đập vào nhau, ai ở giữa cũng dính đủ hai ấn. */
function castClash(sim: DefenseSim): void {
  const cfg = SUN.hopnhat;
  const at = spotFor(sim, cfg.range);
  sim.cmdState!.cooldowns.skill1 = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'saint1', cfg.duration, at.x, at.y, { anchored: true }, 1);
  sim.schedule(cfg.from, cast.token, () => pullIn(sim, at, cfg.radius, { ms: cfg.hitAt - cfg.from - 20, spread: cfg.spread }, cast.token));
  sim.schedule(cfg.hitAt, cast.token, () => {
    const struck = inCircle(sim, at, cfg.radius);
    for (const e of struck) {
      punch(sim, e, cfg.mult, 'both', 1);
      daze(sim, e, cfg.stun);
    }
    if (struck.length) cmd.gainEnergy(sim, 10);
  });
}

/** Chiêu 2: Cửu Nhật Quyền. Tám mặt trời đen vây kín đám địch, nắm đấm vàng đen lần lượt chui ra đấm vào giữa, mặt trời thứ chín giáng cú cuối bằng cả hai tay. */
function castNine(sim: DefenseSim): void {
  const cfg = SUN.cuunhat;
  const at = spotFor(sim, cfg.range);
  sim.cmdState!.cooldowns.skill2 = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'saint2', cfg.duration, at.x, at.y, { anchored: true }, 2);
  sim.schedule(cfg.openAt, cast.token, () => {
    for (const e of inCircle(sim, at, cfg.radius)) aid.hinder(sim, sim.commander!, e, { rootMs: cfg.lastAt - cfg.openAt });
  });
  for (let i = 0; i < cfg.fists; i++) {
    sim.schedule(cfg.from + i * cfg.gap, cast.token, () => {
      for (const e of inCircle(sim, at, cfg.radius)) punch(sim, e, cfg.mult, FISTS[i % 2], 2);
    });
  }
  sim.schedule(cfg.lastAt, cast.token, () => {
    const struck = inCircle(sim, at, cfg.radius);
    for (const e of struck) {
      punch(sim, e, cfg.lastMult, 'both', 2);
      daze(sim, e, cfg.stun);
    }
    if (struck.length) cmd.gainEnergy(sim, 10);
  });
}

/** Chiêu 3: Toái Nhật Quyền. Moi mặt trời trong ngực ra, đập nát bằng hai nắm đấm, nổ khắp vùng quanh mình rồi về hình người. Đập càng sớm càng mạnh. */
function castBreak(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = SUN.toainhat;
  aim(sim);
  const mult = breakMult(st, sim.time);
  const cast = cmd.beginCast(sim, 'saint3', cfg.duration, c.x, c.y, { anchored: true }, 3);
  sim.schedule(cfg.at, cast.token, () => {
    for (const e of inCircle(sim, c, cfg.radius)) {
      cmd.dealHeroDamage(sim, e, mult, { slot: 3 });
      daze(sim, e, cfg.stun);
    }
    siegeMode.splashEnemyStructures(sim, c.x - cfg.radius, c.x + cfg.radius, mult);
    if (sim.ended || !c.alive) return;
    cmd.healCommander(sim, c.maxHp * cfg.heal);
    shrinkGiant(st, sim.time);
    st.cooldowns.ultimate = Math.max(st.cooldowns.ultimate, sim.time + cfg.rest);
    cue(sim, 'nhatthuc', 'giant', c);
  });
}

export const FORM_SKILLS = [castClash, castNine, castBreak] as const;

/** Máy tự đánh: hai chiêu đầu dùng liên tục, sắp hết giờ thì đập mặt trời. */
export function autoThink(sim: DefenseSim, dist: number): void {
  if (sim.cmdState!.giantUntil! - sim.time < SUN.form.breakUnder && sim.canSkill3().ok) sim.requestSkill3();
  else if (dist <= SUN.cuunhat.range && sim.canSkill2().ok) sim.requestSkill2();
  else if (dist <= SUN.hopnhat.range && sim.canSkill1().ok) sim.requestSkill1();
}
