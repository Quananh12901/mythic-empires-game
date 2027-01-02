/** La Hầu trên sân làng: mặt trời đuổi theo sau cú lướt, vừa xoay vừa đi, hút địch vào Hắc Nhật, ăn hết mặt trời thì nuốt chửng rồi hóa Toàn Thực (`defenseForm.ts`). */
import type { DefenseSim } from '../../DefenseSim';
import * as combat from '../../defense/combat';
import * as cmd from '../../defense/commander';
import { chillMult } from '../../defense/fort';
import type { CommanderState, DefenseUnit } from '../../defense/types';
import { dim, isSilenced, wardLeft } from '../../../config/counters';
import { dropGiant, moveGiant } from '../../../config/giant';
import { armShell, isFull, isTotal, NHATTHUC_DASH, soakShell, SUN, sunStage, undying } from '../../../config/nhatthuc';
import { aim, breakFree, cue, daze, fitX, fitY, inCircle, span } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';
import type { Spot } from './arenaForm';
import * as form from './defenseForm';
import { feast, fly, pullIn } from './defenseForm';

const [DASH, SPIN, DARK] = SUN.skills;

/** Chiêu 1: Xung Nhật. Lướt tới chém choáng. Mặt trời còn đứng ở chỗ cũ, một nhịp sau mới bay về sau lưng và đốt mọi kẻ trên đường. */
function castDash(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const near = aim(sim);
  const prey = near && span(c, near) <= DASH.range ? near : undefined;
  const from = { x: c.x, y: c.y };
  const to = prey ? { x: fitX(sim, prey.x - c.facing * 56), y: fitY(sim, prey.y) } : { x: fitX(sim, c.x + c.facing * 300), y: c.y };
  const dir = c.facing;
  st.cooldowns.skill1 = sim.time + DASH.cooldown;
  const cast = cmd.beginCast(sim, 'skill1', DASH.duration, to.x, to.y, NHATTHUC_DASH, 1);
  c.facing = dir;
  st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + DASH.at);
  sim.schedule(DASH.at, cast.token, () => {
    const struck = inCircle(sim, c, DASH.radius);
    for (const e of struck) {
      cmd.dealHeroDamage(sim, e, DASH.mult, { slot: 1 });
      daze(sim, e, DASH.stun);
    }
    if (!struck.length) return;
    cmd.gainEnergy(sim, 10);
    feast(sim, 'xungnhat');
  });
  const t = SUN.trail;
  sim.schedule(t.at, 0, () => {
    if (!c.alive || sim.cmdState !== st) return;
    cue(sim, 'nhatthuc', 'trail', from, c, 0, t.ms);
    if (fly(sim, from, c, t, (e) => cmd.dealHeroDamage(sim, e, t.mult, { slot: 1 }))) feast(sim, 'trail');
  });
}

/** Chiêu 2: Nhật Luân. Xoay lưỡi hái chém quanh mình, vừa xoay vừa đi được (`drift`). */
function castSpin(sim: DefenseSim): void {
  const c = sim.commander!;
  aim(sim);
  sim.cmdState!.cooldowns.skill2 = sim.time + SPIN.cooldown;
  const cast = cmd.beginCast(sim, 'skill2', SPIN.duration, c.x, c.y, { anchored: true }, 2);
  for (let i = 0; i < SPIN.hits; i++) {
    sim.schedule(SPIN.at + i * SPIN.gap, cast.token, () => {
      const struck = inCircle(sim, c, SPIN.radius);
      for (const e of struck) cmd.dealHeroDamage(sim, e, SPIN.mult, { slot: 2 });
      if (!struck.length) return;
      cmd.gainEnergy(sim, 2);
      feast(sim, 'tuphach');
    });
  }
}

/** Đang xoay thì trôi theo hướng người chơi kéo. Không ai kéo thì trôi về kẻ địch gần nhất. */
function drift(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  if (st.cast?.kind !== 'skill2' || sim.time < (c.rootedUntil ?? 0)) return;
  const { x: vx, y: vy } = sim.moveVec;
  let to: Spot | null = null;
  if (sim.pilotShikiId === null && Math.hypot(vx, vy) > 0.05) to = { x: c.x + vx * 100, y: c.y + vy * 72 };
  else if (sim.moveOrder) to = sim.moveOrder;
  else if (sim.time >= sim.holdUntil) {
    const e = combat.nearest(c, sim.enemies());
    if (e && span(c, e) > SUN.spin.near) to = e;
  }
  if (!to) return;
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return;
  const k = Math.min(1, (c.speed * 1.12 * SUN.spin.move * chillMult(sim, c) * sim.stepMs) / d);
  sim.pushUnit(c, dx * k, dy * k);
  if (Math.abs(dx) > 4) c.facing = dx >= 0 ? 1 : -1;
}

/** Chiêu 3: Hắc Nhật. Mặt trời đen hút cả đám vào tâm rồi nổ ba đợt, đợt cuối làm choáng. Boss, tướng và công trình không bị hút. */
function castDark(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const near = aim(sim);
  const prey = near && span(c, near) <= DARK.range ? near : undefined;
  const at = { x: fitX(sim, prey?.x ?? c.x + c.facing * 240), y: fitY(sim, prey?.y ?? c.y) };
  st.energy = Math.max(0, st.energy - SUN.cost);
  st.cooldowns.ultimate = sim.time + DARK.cooldown;
  const cast = cmd.beginCast(sim, 'skill3', DARK.duration, at.x, at.y, { anchored: true }, 3);
  sim.schedule(SUN.pull.from, cast.token, () => pullIn(sim, at, DARK.radius, SUN.pull, cast.token));
  for (let i = 0; i < DARK.hits; i++) {
    sim.schedule(DARK.at + i * DARK.gap, cast.token, () => {
      const struck = inCircle(sim, at, DARK.radius);
      for (const e of struck) {
        cmd.dealHeroDamage(sim, e, DARK.mult, { slot: 3 });
        if (i === DARK.hits - 1) daze(sim, e, DARK.stun);
      }
      if (struck.length) feast(sim, 'hacnhat');
    });
  }
}

/** Ăn đủ: nuốt chửng mặt trời, lửa bung ra quanh mình và hồi máu. Cấp 100 thì hóa Toàn Thực ngay lúc đó, chưa tới thì ăn lại từ đầu. */
function castSwallow(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  const cfg = SUN.swallow;
  const cast = cmd.beginCast(sim, 'swallow', cfg.duration, c.x, c.y, { anchored: true });
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.end);
  cue(sim, 'nhatthuc', 'swallow', c, c, cfg.radius, cfg.at);
  sim.schedule(cfg.at, cast.token, () => {
    for (const e of inCircle(sim, c, cfg.radius)) {
      cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 3 });
      daze(sim, e, cfg.stun);
    }
    st.eaten = 0;
    if (sim.ended || !c.alive) return;
    cmd.healCommander(sim, c.maxHp * cfg.heal);
    if (sim.hasCommanderSkill('toanthuc')) form.grow(sim, c, st);
  });
}

/** Nhật Giáp vỡ hoặc hết giờ: nổ ra đúng phần sát thương đã chặn. */
function burstShell(sim: DefenseSim, c: DefenseUnit, soaked: number): void {
  const cfg = SUN.guard;
  cue(sim, 'nhatthuc', 'shell', c, c, cfg.radius);
  for (const e of inCircle(sim, c, cfg.radius)) {
    cmd.dealHeroDamage(sim, e, (soaked * cfg.back) / cmd.commanderAtk(sim), { slot: 2 });
    daze(sim, e, cfg.stun);
  }
}

/** Vòng lửa quanh người từ nhật thực hình khuyên. */
function burnAround(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void {
  if (sunStage(st) < 2 || sim.time < (st.haloAt ?? 0) || sim.time < sim.cinematicUntil) return;
  const cfg = SUN.halo;
  st.haloAt = sim.time + cfg.every;
  const radius = cfg.radius * (isTotal(st) ? SUN.form.size ** 0.5 : 1);
  for (const e of inCircle(sim, c, radius)) cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 2 });
}

const SKILLS = [castDash, castSpin, castDark] as const;

export const defenseKit: DefenseHeroKit = {
  castSkill(sim, slot) {
    (isTotal(sim.cmdState!) ? form.FORM_SKILLS : SKILLS)[slot - 1](sim);
  },
  // Toái Nhật Quyền đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  // Toái Nhật Quyền trả bằng chính dạng Toàn Thực, không tốn năng lượng.
  skill3Energy: (st) => (isTotal(st) || st.energy >= SUN.cost ? { ok: true } : { ok: false, reason: 'Chưa đủ năng lượng' }),
  queues: true,
  atk: (_sim, st, atk) => (isTotal(st) ? atk * (1 + SUN.form.dmg) : atk),
  aspd: (_sim, st) => (isTotal(st) ? SUN.form.aspd : 0),
  reachMult: (_sim, st) => (isTotal(st) ? SUN.form.reach : 1),
  steadfast: (_sim, st) => isTotal(st) || st.cast?.kind === 'swallow',
  tick(sim, c, st) {
    drift(sim, c, st);
    const soaked = soakShell(st, st.shield, sim.time >= st.shieldUntil);
    if (soaked > 0) burstShell(sim, c, soaked);
    form.keep(sim, c, st);
    const free = !st.cast && !c.impact && sim.time >= c.stunnedUntil && sim.time >= sim.cinematicUntil && !isSilenced(c, sim.time);
    if (isFull(st) && free) {
      const near = combat.nearest(c, sim.enemies());
      // Sân đang vắng thì để dành, đợt quân sau tới mới nuốt.
      if (near && span(c, near) <= SUN.toainhat.radius) castSwallow(sim, c, st);
    }
    burnAround(sim, c, st);
  },
  swing: (st) => (isTotal(st) ? { hitAt: SUN.songhoa.hits[0], ms: SUN.songhoa.duration } : null),
  basicHit: (_sim, st) => (isTotal(st) ? SUN.songhoa : SUN.basic).mult,
  basicSplash(sim, st, u, tgt) {
    (isTotal(st) ? form.oneTwo : form.sweep)(sim, u, tgt, u.strike ? 1.45 : 1);
    return true;
  },
  // Phệ Quang: kẻ trúng đòn mờ mắt, máu nó hồi được trong lúc đó chảy bớt sang La Hầu. Boss không bị.
  afterHit(sim, _st, foe) {
    if (!foe.alive) {
      if (!foe.struct) feast(sim, 'kill');
    } else if (sim.hasCommanderSkill('phequang') && sim.dimmable(foe)) {
      const stolen = dim(foe, sim.time);
      if (stolen >= 1) cmd.healCommander(sim, stolen);
    }
  },
  autoThink(sim, { dist }) {
    if (isTotal(sim.cmdState!)) form.autoThink(sim, dist);
    else if (dist <= DARK.range && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= SPIN.range && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= DASH.range && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Nhật Giáp. Ở dạng Toàn Thực thì Cam Lộ thay khiên.
  autoShield(sim, c, st, ratio) {
    if (isTotal(st) || ratio > SUN.guard.hpThreshold || !sim.hasCommanderSkill('nhatgiap')) return false;
    cmd.raiseAutoShield(sim, c, st, SUN.guard);
    armShell(st, st.shield);
    return true;
  },
  // Cam Lộ: đòn chí tử ăn vào thời gian còn lại thay vì hạ được La Hầu.
  hurtCap(sim, st, c, dmg) {
    const left = st.giantUntil;
    const taken = undying(st, c.hp, c.maxHp, dmg, sim.time, st.shield + wardLeft(c, sim.time));
    if (st.giantUntil !== left) cue(sim, 'nhatthuc', 'nectar', c);
    return taken;
  },
  preventDeath(_sim, st, c) {
    if (!isTotal(st)) return false;
    c.hp = 1;
    return true;
  },
  onDown(sim) {
    dropGiant(sim.cmdState!);
  },
  // Đổi tướng: dạng này và phần mặt trời đã ăn đi theo La Hầu sang vai mới.
  onBecameSub(sim, _from, to) {
    const st = sim.heroBank.get('nhatthuc')!.state;
    if (to.alive) moveGiant(st, to);
    else dropGiant(st);
  },
  onBecameCommander(sim, from, to) {
    moveGiant(from, sim.cmdState!);
    if (isTotal(sim.cmdState!)) breakFree(to);
  },
};
