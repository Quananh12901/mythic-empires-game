/** Dương Tiễn hóa Pháp Tướng ở Bảo vệ thành, Công thành và trên sân làng. Cùng bộ chiêu với `arenaForm.ts`. */
import type { DefenseSim } from '../../DefenseSim';
import * as aid from '../../defense/aid';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { CommanderState, DefenseUnit } from '../../defense/types';
import { DUONGTIEN_TUNING as T, growGiant, isChop, isGiant, shrinkGiant } from '../../../config/duongtien';
import { aim, cue, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';

type Spot = { x: number; y: number };

/** Choáng quái và lính. Tướng trấn thủ, boss và công trình không bị. */
export function daze(sim: DefenseSim, e: DefenseUnit, ms: number): void {
  if (sim.controllable(e)) stun(sim, e, ms);
}

export function breakFree(c: DefenseUnit): void {
  c.stunnedUntil = c.rootedUntil = c.slowedUntil = 0;
}

/** Pháp Thiên Tượng Địa: hóa Pháp Tướng, hai chiêu đầu của dạng này dùng được ngay. */
export function grow(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  const { ms, ultAfter } = T.phaptuong;
  const cd = st.cooldowns;
  growGiant(st, sim.time);
  c.swings = 0;
  cd.skill1 = Math.min(cd.skill1, sim.time);
  cd.skill2 = Math.min(cd.skill2, sim.time);
  cd.ultimate = sim.time + ultAfter;
  breakFree(c);
  cue(sim, 'duongtien', 'giant', c, c, 1, ms);
}

/** Giữ dạng tới khi hết giờ. Đang ra dở một động tác thì đợi xong mới thu về. */
export function keep(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  if (!isGiant(st)) return;
  if (sim.time < st.giantUntil! || sim.time < c.actionEnd) return breakFree(c);
  shrinkGiant(st, sim.time);
  st.cooldowns.ultimate = Math.max(st.cooldowns.ultimate, sim.time + T.phaptuong.rest);
  cue(sim, 'duongtien', 'giant', c);
}

/** Hoành Tảo Thiên Quân: hệ số lên đích, và những kẻ khác cùng trúng (`strong`: đòn thống lĩnh). */
export const sweepMult = (swing: number): number => (isChop(swing) ? T.hoanhtao.chop.mult : T.hoanhtao.mult);

export function sweepOthers(sim: DefenseSim, u: DefenseUnit, tgt: DefenseUnit, strong: number): void {
  const c = T.hoanhtao;
  const chop = isChop(u.swings);
  const reach = u.range * T.phaptuong.reach * 1.15;
  const struck = chop
    ? inCircle(sim, tgt, c.chop.radius)
    : sim.enemies().filter((e) => {
        const fwd = (e.x - u.x) * u.facing;
        return fwd > -30 && fwd <= reach && Math.abs(e.y - u.y) <= c.halfY;
      });
  for (const e of struck) if (e !== tgt) cmd.dealHeroDamage(sim, e, (chop ? c.chop.shockMult : c.sweepMult) * strong);
}

/** Chiêu 1: Thiên La Địa Võng. Xích khóa mọi kẻ phía trước, giật cả đám về, tới nơi thì nện thêm một đòn và làm choáng. */
function castNet(sim: DefenseSim): void {
  const c = sim.commander!;
  const cfg = T.thienla;
  aim(sim);
  const dir = c.facing;
  sim.cmdState!.cooldowns.skill1 = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'saint1', cfg.duration, c.x + dir * cfg.range, c.y, { anchored: true }, 1);
  const hold = cfg.landAt - cfg.bindAt;
  const pull = { delayMs: cfg.yankAt - cfg.bindAt, ms: cfg.landAt - cfg.yankAt - 20, gap: cfg.gap + 34, spread: cfg.spread };
  const caught: DefenseUnit[] = [];
  sim.schedule(cfg.bindAt, cast.token, () => {
    for (const e of sim.enemies()) {
      const fwd = (e.x - c.x) * dir;
      if (fwd <= -30 || fwd > cfg.range || Math.abs(e.y - c.y) > cfg.halfY) continue;
      cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
      if (!e.alive) continue;
      caught.push(e);
      if (e.struct) continue;
      cue(sim, 'duongtien', 'chain', c, e, e.id, hold);
      daze(sim, e, hold + 40);
      aid.yank(sim, c, e, pull, cast.token);
    }
    if (caught.length) cmd.gainEnergy(sim, cfg.energyGain);
  });
  sim.schedule(cfg.landAt, cast.token, () => {
    for (const e of caught) {
      cmd.dealHeroDamage(sim, e, cfg.yankMult, { slot: 1 });
      daze(sim, e, cfg.stunMs);
    }
  });
}

/** Chiêu 2: Di Sơn Trấn Yêu. Nhổ núi lên, ngắm lại lúc giơ quá đầu rồi úp xuống. */
function castMountain(sim: DefenseSim): void {
  const c = sim.commander!;
  const cfg = T.dison;
  const near = aim(sim);
  const prey = near && span(c, near) <= cfg.range ? near : undefined;
  let at: Spot = { x: fitX(sim, c.x + c.facing * 260), y: c.y };
  const track = (): void => {
    if (prey?.alive) at = { x: fitX(sim, c.x + Math.max(-cfg.range - 60, Math.min(cfg.range + 60, prey.x - c.x))), y: fitY(sim, prey.y) };
  };
  track();
  sim.cmdState!.cooldowns.skill2 = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'saint2', cfg.duration, at.x, at.y, { anchored: true }, 2);
  sim.schedule(cfg.lockAt, cast.token, () => {
    track();
    if (Math.abs(at.x - c.x) > 4) c.facing = at.x >= c.x ? 1 : -1;
    cue(sim, 'duongtien', 'mountain', c, at, cfg.radius, cfg.hitAt - cfg.lockAt);
  });
  sim.schedule(cfg.hitAt, cast.token, () => {
    const struck = inCircle(sim, at, cfg.radius);
    for (const e of struck) {
      cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 2 });
      daze(sim, e, cfg.stunMs);
      slow(sim, e, cfg.slowMs);
    }
    if (struck.length) cmd.gainEnergy(sim, cfg.energyGain);
  });
}

/** Chiêu 3: Thiên Cẩu Thực Nhật. Cả sân dừng hình tới `burstAt`, hàm răng khép lại trên mọi kẻ địch quanh đó, quái còn ít máu bị nuốt luôn. */
function castEclipse(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = T.thucnhat;
  aim(sim);
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'saint3', cfg.duration, c.x + c.facing * cfg.radius, c.y, { anchored: true }, 3);
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.end);
  sim.cinematicUntil = sim.time + cfg.burstAt;
  const sure = { slot: 3, sure: true } as const;
  sim.schedule(cfg.burstAt, cast.token, () => {
    let felled = false;
    for (const e of inCircle(sim, c, cfg.radius)) {
      cmd.dealHeroDamage(sim, e, cfg.mult, sure);
      if (sim.controllable(e) && e.hp <= e.maxHp * cfg.devour) cmd.dealHeroDamage(sim, e, (e.maxHp * 20) / cmd.commanderAtk(sim), sure);
      daze(sim, e, cfg.stunMs);
      felled ||= !e.alive;
    }
    siegeMode.splashEnemyStructures(sim, c.x - cfg.radius, c.x + cfg.radius, cfg.mult);
    if (!sim.ended && c.alive && felled) sim.cinematicUntil = sim.time + cfg.killPause;
  });
}

export const FORM_SKILLS = [castNet, castMountain, castEclipse] as const;

export function autoThink(sim: DefenseSim, dist: number): void {
  if (dist <= 460 && sim.canSkill3().ok) sim.requestSkill3();
  else if (dist <= T.thienla.range - 40 && sim.canSkill1().ok) sim.requestSkill1();
  else if (dist <= T.dison.range - 40 && sim.canSkill2().ok) sim.requestSkill2();
}
