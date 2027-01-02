/** La Hầu ở Đấu trường: mặt trời đuổi theo sau cú lướt, vừa xoay vừa đi, hút địch vào Hắc Nhật, ăn hết mặt trời thì nuốt chửng rồi hóa Toàn Thực (`arenaForm.ts`). */
import type { BattleSim } from '../../BattleSim';
import * as aid from '../../arena/aid';
import * as combat from '../../arena/combat';
import * as enemies from '../../arena/enemies';
import { effectiveMoveSpeed } from '../../arena/movement';
import { STEP_MS, type Unit } from '../../arena/types';
import { dim, isSilenced, wardLeft } from '../../../config/counters';
import { dropGiant, moveGiant } from '../../../config/giant';
import { armShell, isFull, isTotal, NHATTHUC_DASH, soakShell, SUN, sunStage, undying } from '../../../config/nhatthuc';
import { aim, announce, cue, fitX, fitY, gain, inCircle, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';
import * as form from './arenaForm';
import { feast, fly, pullIn } from './arenaForm';

const [DASH, SPIN, DARK] = SUN.skills;

/** Chiêu 1: Xung Nhật. Lướt tới chém choáng. Mặt trời còn đứng ở chỗ cũ, một nhịp sau mới bay về sau lưng và đốt mọi kẻ trên đường. */
function startDash(sim: BattleSim): void {
  const h = sim.hero;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= DASH.range + sim.bodyExtra(h, near) ? near : null;
  const from = { x: h.x, y: h.y };
  const to = prey ? { x: fitX(prey.x - h.facing * (56 + sim.bodyExtra(h, prey))), y: fitY(prey.y) } : { x: fitX(h.x + h.facing * 300), y: h.y };
  h.cooldowns.skill1 = sim.time + DASH.cooldown;
  const a = sim.beginAction(h, 'nhatthucSkill1', DASH.duration, prey?.id);
  a.dash = { fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, startOffset: NHATTHUC_DASH.dashStart, endOffset: NHATTHUC_DASH.dashEnd };
  h.dodgeFrom = sim.time;
  h.dodgeUntil = sim.time + DASH.at;
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhatthuc', 1, to.x, to.y);
  sim.schedule(a.start + DASH.at, a.token, () => {
    const struck = inCircle(sim, h, h, DASH.radius);
    for (const e of struck) {
      combat.dealDamage(sim, h, e, DASH.mult, 'nhatthucSkill1');
      stun(sim, e, DASH.stun);
    }
    if (!struck.length) return;
    gain(h, 10);
    feast(sim, h, 'xungnhat');
  });
  const c = SUN.trail;
  sim.schedule(a.start + c.at, 0, () => {
    if (!h.alive || h.look !== 'nhatthuc') return;
    cue(sim, h, 'nhatthuc', 'trail', from, h, 0, c.ms);
    if (fly(sim, h, from, h, c, (e) => combat.dealDamage(sim, h, e, c.mult, 'nhatthucTrail'))) feast(sim, h, 'trail');
  });
}

/** Chiêu 2: Nhật Luân. Xoay lưỡi hái chém quanh mình, vừa xoay vừa đi được (`drift`). */
function startSpin(sim: BattleSim): void {
  const h = sim.hero;
  const near = aim(sim);
  h.cooldowns.skill2 = sim.time + SPIN.cooldown;
  const a = sim.beginAction(h, 'nhatthucSkill2', SPIN.duration, near?.id);
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhatthuc', 2, h.x, h.y);
  for (let i = 0; i < SPIN.hits; i++) {
    sim.schedule(a.start + SPIN.at + i * SPIN.gap, a.token, () => {
      const struck = inCircle(sim, h, h, SPIN.radius);
      for (const e of struck) combat.dealDamage(sim, h, e, SPIN.mult, 'nhatthucSkill2', undefined, i + 1);
      if (!struck.length) return;
      gain(h, 2);
      feast(sim, h, 'tuphach');
    });
  }
}

/** Đang xoay thì trôi theo hướng người chơi kéo. Không ai kéo thì trôi về kẻ địch gần nhất. */
function drift(sim: BattleSim, h: Unit): void {
  const a = h.action;
  if (a?.kind !== 'nhatthucSkill2' || sim.time < h.rootedUntil) return;
  const mine = h === sim.player.hero && sim.pilotShikiId === null;
  const { x: vx, y: vy } = sim.moveVec;
  let to: form.Spot | null = null;
  if (mine && Math.hypot(vx, vy) > 0.05) to = { x: h.x + vx * 100, y: h.y + vy * 85 };
  else if (mine && sim.moveOrder) to = sim.moveOrder;
  else if (!mine || sim.time >= sim.holdUntil) {
    const e = sim.nearest(h);
    if (e && sim.dist(h, e) > SUN.spin.near + sim.bodyExtra(h, e)) to = e;
  }
  if (!to) return;
  const d = Math.hypot(to.x - h.x, to.y - h.y);
  if (d < 6) return;
  const k = Math.min(1, (effectiveMoveSpeed(sim, h) * SUN.spin.move * STEP_MS) / 1000 / d);
  h.x = fitX(h.x + (to.x - h.x) * k);
  h.y = fitY(h.y + (to.y - h.y) * k);
}

/** Chiêu 3: Hắc Nhật. Mặt trời đen hút cả đám vào tâm rồi nổ ba đợt, đợt cuối làm choáng. */
function startDark(sim: BattleSim): void {
  const h = sim.hero;
  const near = aim(sim);
  const prey = near && sim.dist(h, near) <= DARK.range + sim.bodyExtra(h, near) ? near : null;
  const at = { x: fitX(prey?.x ?? h.x + h.facing * 240), y: fitY(prey?.y ?? h.y) };
  h.energy = Math.max(0, h.energy - SUN.cost);
  h.cooldowns.ultimate = sim.time + DARK.cooldown;
  const a = sim.beginAction(h, 'nhatthucSkill3', DARK.duration, prey?.id);
  h.nextAttack = a.end + 40;
  announce(sim, h, 'nhatthuc', 3, at.x, at.y);
  sim.schedule(a.start + SUN.pull.from, a.token, () => pullIn(sim, h, at, DARK.radius, SUN.pull, a.token));
  for (let i = 0; i < DARK.hits; i++) {
    sim.schedule(a.start + DARK.at + i * DARK.gap, a.token, () => {
      const struck = inCircle(sim, h, at, DARK.radius);
      for (const e of struck) {
        combat.dealDamage(sim, h, e, DARK.mult, 'nhatthucSkill3', undefined, i + 1);
        if (i === DARK.hits - 1) stun(sim, e, DARK.stun);
      }
      if (struck.length) feast(sim, h, 'hacnhat');
    });
  }
}

/** Ăn đủ: nuốt chửng mặt trời, lửa bung ra quanh mình và hồi máu. Cấp 100 thì hóa Toàn Thực ngay lúc đó, chưa tới thì ăn lại từ đầu. */
function startSwallow(sim: BattleSim, h: Unit): void {
  const c = SUN.swallow;
  const a = sim.beginAction(h, 'nhatthucSwallow', c.duration);
  h.dodgeFrom = sim.time;
  h.dodgeUntil = a.end;
  h.nextAttack = a.end + 40;
  cue(sim, h, 'nhatthuc', 'swallow', h, h, c.radius, c.at);
  sim.schedule(a.start + c.at, a.token, () => {
    for (const e of inCircle(sim, h, h, c.radius)) {
      combat.dealDamage(sim, h, e, c.mult, 'nhatthucSwallow');
      stun(sim, e, c.stun);
    }
    h.eaten = 0;
    if (sim.ended || !h.alive) return;
    aid.heal(sim, h, h.maxHp * c.heal);
    if (sim.can(h.level, 'toanthuc')) form.grow(sim, h);
  });
}

/** Nhật Giáp vỡ hoặc hết giờ: nổ ra đúng phần sát thương đã chặn. */
function burstShell(sim: BattleSim, h: Unit, soaked: number): void {
  const c = SUN.guard;
  cue(sim, h, 'nhatthuc', 'shell', h, h, c.radius);
  for (const e of inCircle(sim, h, h, c.radius)) {
    combat.dealDamage(sim, h, e, (soaked * c.back) / h.atk, 'nhatthucShell');
    stun(sim, e, c.stun);
  }
}

/** Vòng lửa quanh người từ nhật thực hình khuyên. Trí Chiến không có vòng này vì sát thương ở đó tính theo câu trả lời. */
function burnAround(sim: BattleSim, h: Unit): void {
  if (sunStage(h) < 2 || sim.wits || sim.time < (h.haloAt ?? 0) || sim.time < sim.cinematicUntil) return;
  const c = SUN.halo;
  h.haloAt = sim.time + c.every;
  for (const e of inCircle(sim, h, h, c.radius * h.scale ** 0.5)) combat.dealDamage(sim, h, e, c.mult, 'nhatthucHalo', undefined, undefined, true);
}

export const arenaKit: ArenaHeroKit = {
  triKit(sim, def) {
    const total = isTotal(sim.hero);
    const [one, two, three] = total ? form.FORM_SKILLS : [startDash, startSpin, startDark];
    const kit = makeTriKit(def, (h, t) => (total ? form.startFists : form.startReap)(sim, h, t), () => one(sim), () => two(sim), () => three(sim));
    // Toái Nhật Quyền trả bằng chính dạng Toàn Thực, không tốn năng lượng.
    return total ? { ...kit, skill3Cost: 0 } : kit;
  },
  queues: true,
  autoThink(sim, h, d) {
    if (isTotal(h)) form.autoThink(sim, h, d);
    else if (d <= DARK.range && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= SPIN.range && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= DASH.range && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink(sim, h, near) {
    const e = sim.nearest(h);
    if (isTotal(h)) form.autoThink(sim, h, e ? sim.dist(h, e) : Infinity);
    else triFoeThink(sim, near, near);
  },
  // Nhật Giáp. Ở dạng Toàn Thực thì Cam Lộ thay khiên.
  autoShield(sim, h) {
    if (isTotal(h) || !sim.can(h.level, 'nhatgiap')) return;
    const before = h.cooldowns.shield;
    combat.raiseShield(sim, h, SUN.guard);
    if (h.cooldowns.shield !== before) armShell(h, h.shield);
  },
  tick(sim, h) {
    drift(sim, h);
    const soaked = soakShell(h, h.shield, sim.time >= h.shieldUntil);
    if (soaked > 0) burstShell(sim, h, soaked);
    form.keep(sim, h);
    const free = !h.action && sim.time >= h.stunnedUntil && sim.time >= sim.cinematicUntil && !isSilenced(h, sim.time);
    if (isFull(h) && free && sim.nearest(h) && (!sim.wits || sim.wits.phase === 'hero')) startSwallow(sim, h);
    burnAround(sim, h);
  },
  onEnd: form.shrink,
  steadfast: (_sim, u) => isTotal(u) || u.action?.kind === 'nhatthucSwallow',
  reachMult: (_sim, u) => (isTotal(u) ? SUN.form.reach : 1),
  aspd: (_sim, _hc, u) => (isTotal(u) ? SUN.form.aspd : 0),
  attackMods(_sim, _ac, att, _tgt, _kind, hit) {
    if (isTotal(att)) hit.raw *= 1 + SUN.form.dmg;
  },
  // Phệ Quang: kẻ trúng đòn mờ mắt, máu nó hồi được trong lúc đó chảy bớt sang La Hầu. Boss không bị.
  onHitLanded(sim, ac, att, tgt) {
    if (!sim.canAt(ac, att.level, 'phequang') || enemies.isBoss(tgt)) return;
    const stolen = dim(tgt, sim.time);
    if (stolen >= 1) aid.heal(sim, att, stolen);
  },
  onKill: (sim, _ac, att) => feast(sim, att, 'kill'),
  // Cam Lộ: đòn chí tử ăn vào thời gian còn lại thay vì hạ được La Hầu.
  hurtCap(sim, _tc, tgt, dmg) {
    const left = tgt.giantUntil;
    const taken = undying(tgt, tgt.hp, tgt.maxHp, dmg, sim.time, tgt.shield + wardLeft(tgt, sim.time));
    if (tgt.giantUntil !== left) cue(sim, tgt, 'nhatthuc', 'nectar', tgt);
    return taken;
  },
  preventDeath(_sim, _kc, u) {
    if (!isTotal(u)) return false;
    u.hp = 1;
    return true;
  },
  // Đổi tướng: dạng này và phần mặt trời đã ăn đi theo La Hầu sang vai mới.
  onBecameSub(sim, _fromId, _from, to) {
    const h = sim.player.hero;
    if (to.alive) moveGiant(h, to);
    else dropGiant(h);
  },
  onBecameCommander(_sim, _fromId, from, to) {
    moveGiant(from, to);
    if (isTotal(to)) to.scale = SUN.form.size;
  },
};
