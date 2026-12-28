/** Dương Tiễn hóa Pháp Tướng ở Đấu trường: quét đao, xích cả đám về trước mặt, úp núi, thiên cẩu nuốt mặt trời. */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import * as enemies from '../../arena/enemies';
import { ARENA, type Unit } from '../../arena/types';
import { DUONGTIEN_TUNING as T, growGiant, isChop, isGiant, shrinkGiant } from '../../../config/duongtien';
import { aim, announce, cue, fitX, fitY, gain, inCircle, slow, stun } from '../arenaCast';

type Spot = { x: number; y: number };

export function breakFree(h: Unit): void {
  h.stunnedUntil = h.rootedUntil = h.slowedUntil = 0;
}

/** Pháp Thiên Tượng Địa: hóa Pháp Tướng, hai chiêu đầu của dạng này dùng được ngay. */
export function grow(sim: BattleSim, h: Unit): void {
  const c = T.phaptuong;
  const cd = h.cooldowns;
  growGiant(h, sim.time);
  h.scale = c.size;
  h.basicSwings = 0;
  cd.skill1 = Math.min(cd.skill1, sim.time);
  cd.skill2 = Math.min(cd.skill2, sim.time);
  cd.ultimate = sim.time + c.ultAfter;
  breakFree(h);
  cue(sim, h, 'duongtien', 'giant', h, h, 1, c.ms);
}

export function shrink(sim: BattleSim, h: Unit): void {
  if (!isGiant(h)) return;
  shrinkGiant(h, sim.time);
  h.scale = 1;
  h.cooldowns.ultimate = Math.max(h.cooldowns.ultimate, sim.time + T.phaptuong.rest);
  cue(sim, h, 'duongtien', 'giant', h);
}

/** Giữ dạng tới khi hết giờ. Đang ra dở một động tác thì đợi xong mới thu về. Trí Chiến thì giữ tới khi trả lời sai. */
export function keep(sim: BattleSim, h: Unit): void {
  if (!isGiant(h)) return;
  if (sim.wits) h.giantUntil = sim.time + T.phaptuong.ms;
  const busy = !!h.action && sim.time < h.action.end && h.action.kind.startsWith('duongtienGiant');
  if (sim.time < h.giantUntil! || busy) breakFree(h);
  else shrink(sim, h);
}

function whiff(sim: BattleSim, h: Unit): void {
  sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
}

/** Hoành Tảo Thiên Quân: quét cả hàng trước mặt. Cú thứ ba bổ từ trên xuống, nện sóng quanh đích. */
export function startSweep(sim: BattleSim, h: Unit, target: Unit): void {
  const c = T.hoanhtao;
  const chop = isChop(++h.basicSwings);
  const beat = chop ? c.chop : c;
  const a = sim.beginAction(h, chop ? 'duongtienGiantChop' : 'duongtienGiantBasic', beat.duration, target.id);
  // Chừa một khe sau mỗi nhát để máy tự đánh kịp tung chiêu.
  h.nextAttack = Math.max(sim.time + h.attackInterval / sim.attackSpeed(h), a.end + 40);
  sim.schedule(a.start + beat.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) return whiff(sim, h);
    const beside = chop
      ? inCircle(sim, h, tgt, c.chop.radius)
      : sim.foes(h).filter((e) => {
          const fwd = (e.x - h.x) * h.facing;
          return fwd > -30 && fwd <= sim.reachTo(h, e) * 1.15 && Math.abs(e.y - h.y) <= c.halfY;
        });
    combat.dealDamage(sim, h, tgt, beat.mult, chop ? 'duongtienChop' : 'duongtienGiantBasic');
    for (const e of beside) if (e !== tgt) combat.dealDamage(sim, h, e, chop ? c.chop.shockMult : c.sweepMult, chop ? 'duongtienShock' : 'duongtienSweep');
  });
}

/** Chiêu 1: Thiên La Địa Võng. Xích khóa mọi kẻ phía trước, giật cả đám về, tới nơi thì nện thêm một đòn và làm choáng. */
function startNet(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.thienla;
  const near = aim(sim);
  const dir = h.facing;
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'duongtienGiantSkill1', c.duration, near?.id);
  h.nextAttack = a.end + 40;
  announce(sim, h, 'duongtien', 1, fitX(h.x + dir * c.range), h.y, true);
  const caught: Unit[] = [];
  sim.schedule(a.start + c.bindAt, a.token, () => {
    for (const e of sim.foes(h)) {
      const fwd = (e.x - h.x) * dir;
      const extra = sim.bodyExtra(h, e);
      if (fwd <= -30 || fwd > c.range + extra || Math.abs(e.y - h.y) > c.halfY) continue;
      // Đang lướt né thì xích trượt qua.
      const slips = sim.time >= e.dodgeFrom && sim.time < e.dodgeUntil;
      combat.dealDamage(sim, h, e, c.mult, 'duongtienGiantSkill1');
      if (slips || !e.alive) continue;
      caught.push(e);
      stun(sim, e, c.landAt - c.bindAt + 40);
      cue(sim, h, 'duongtien', 'chain', h, e, e.id, c.landAt - c.bindAt);
      aid.yank(sim, h, e, { delayMs: c.yankAt - c.bindAt, ms: c.landAt - c.yankAt - 20, gap: c.gap + extra, spread: c.spread }, a.token);
    }
    if (caught.length) gain(h, c.energyGain);
    else whiff(sim, h);
  });
  sim.schedule(a.start + c.landAt, a.token, () => {
    for (const e of caught) {
      combat.dealDamage(sim, h, e, c.yankMult, 'duongtienYank');
      stun(sim, e, c.stunMs);
    }
  });
}

/** Chiêu 2: Di Sơn Trấn Yêu. Nhổ núi lên, ngắm lại lúc giơ quá đầu rồi úp xuống. */
function startMountain(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.dison;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= c.range + sim.bodyExtra(h, near) ? near : null;
  const from = { x: h.x, y: h.y };
  let at: Spot = { x: fitX(h.x + h.facing * 260), y: h.y };
  const track = (): void => {
    if (prey?.alive) at = { x: fitX(from.x + Math.max(-c.range - 60, Math.min(c.range + 60, prey.x - from.x))), y: fitY(prey.y) };
  };
  track();
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'duongtienGiantSkill2', c.duration, prey?.id);
  h.nextAttack = a.end + 60;
  announce(sim, h, 'duongtien', 2, at.x, at.y, true);
  sim.schedule(a.start + c.lockAt, a.token, () => {
    track();
    sim.face(h, at.x - h.x, 1);
    cue(sim, h, 'duongtien', 'mountain', h, at, c.radius, c.hitAt - c.lockAt);
  });
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const struck = inCircle(sim, h, at, c.radius);
    if (!struck.length) return whiff(sim, h);
    for (const e of struck) {
      combat.dealDamage(sim, h, e, c.mult, 'duongtienGiantSkill2');
      stun(sim, e, c.stunMs);
      slow(sim, e, c.slowMs);
    }
    gain(h, c.energyGain);
  });
}

/**
 * Chiêu 3: Thiên Cẩu Thực Nhật. Cả sân dừng hình tới `burstAt`: chó trời nuốt mặt trời, sân tối đen, hàm răng khép lại
 * rồi sát thương mới nổ. Không né và không gạt được. Quái còn ít máu thì bị nuốt luôn.
 */
function startEclipse(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.thucnhat;
  aim(sim);
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'duongtienGiantSkill3', c.duration);
  h.dodgeFrom = sim.time;
  h.dodgeUntil = a.end;
  h.nextAttack = a.end;
  sim.cinematicUntil = a.start + c.burstAt;
  sim.cinematicBy = h.id;
  announce(sim, h, 'duongtien', 3, h.facing > 0 ? ARENA.width : 0, h.y, true);
  sim.schedule(a.start + c.burstAt, a.token, () => {
    let felled = false;
    for (const e of sim.foes(h)) {
      combat.dealDamage(sim, h, e, c.mult, 'duongtienGiantSkill3');
      // Trí Chiến tính máu theo câu trả lời nên không ai bị nuốt.
      const prey = e.alive && !sim.wits && !enemies.isBoss(e) && !sim.heroCtx(e);
      if (prey && e.hp <= e.maxHp * c.devour) combat.dealDamage(sim, h, e, (e.maxHp * 20) / h.atk, 'duongtienDevour');
      stun(sim, e, c.stunMs);
      felled ||= !e.alive;
    }
    if (sim.ended || !h.alive || !felled) return;
    sim.cinematicUntil = sim.time + c.killPause;
    sim.cinematicBy = h.id;
  });
}

export const FORM_SKILLS = [startNet, startMountain, startEclipse] as const;

export function autoThink(sim: BattleSim, d: number): void {
  if (d <= 620 && sim.canSkill3().ok) sim.requestSkill3();
  else if (d <= T.thienla.range - 20 && sim.canSkill1().ok) sim.requestSkill1();
  else if (d <= T.dison.range && sim.canSkill2().ok) sim.requestSkill2();
}
