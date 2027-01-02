/** Dương Tiễn ở Bảo vệ thành, Công thành và trên sân làng. Dạng Pháp Tướng ở `defenseForm.ts`. */
import type { DefenseSim } from '../../DefenseSim';
import * as combat from '../../defense/combat';
import * as cmd from '../../defense/commander';
import * as siegeMode from '../../defense/siege';
import type { DefenseUnit } from '../../defense/types';
import { DUONGTIEN_TUNING as T, feedGiant, giantCap, giantPower } from '../../../config/duongtien';
import { dropGiant, isGiant, moveGiant } from '../../../config/giant';
import { aim, breakFree, cue, daze, fitX, fitY, inCircle, slow, span, stun } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';
import * as form from './defenseForm';

type Spot = { x: number; y: number };

function castSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  if (isGiant(st)) return form.FORM_SKILLS[slot - 1](sim);
  const near = aim(sim);
  const dir = c.facing;
  if (slot === 1) {
    const cfg = T.hoaung;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const prey = near && span(c, near) <= cfg.range ? near : undefined;
    const spot = (): Spot => (prey ? { x: fitX(sim, prey.x - dir * cfg.gap), y: fitY(sim, prey.y) } : { x: fitX(sim, c.x + dir * 300), y: c.y });
    const to = spot();
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, to.x, to.y, { dashStart: cfg.riseAt, dashEnd: cfg.hitAt }, 1);
    c.facing = dir;
    st.dodgeUntil = Math.max(st.dodgeUntil, sim.time + cfg.hitAt + 60);
    sim.schedule(cfg.riseAt, cast.token, () => {
      if (!prey?.alive) return;
      const p = spot();
      cast.toX = p.x;
      cast.toY = p.y;
    });
    sim.schedule(cfg.hitAt, cast.token, () => {
      const struck = inCircle(sim, { x: cast.toX + dir * cfg.gap * 0.6, y: cast.toY }, cfg.radius);
      for (const e of struck) {
        cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 1 });
        daze(sim, e, cfg.stunMs);
        see(sim, e);
      }
      if (struck.length) cmd.gainEnergy(sim, cfg.energyGain);
    });
  } else if (slot === 2) {
    const cfg = T.phachson;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const from = c.x;
    const y = near ? fitY(sim, c.y + Math.max(-70, Math.min(70, near.y - c.y))) : c.y;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, from + dir * cfg.reach, y, { anchored: true }, 2);
    const onCrack = (): DefenseUnit[] =>
      sim.enemies().filter((e) => {
        const fwd = (e.x - from) * dir;
        return fwd > -30 && fwd <= cfg.reach && Math.abs(e.y - y) <= cfg.halfY;
      });
    sim.schedule(cfg.hitAt, cast.token, () => {
      const struck = onCrack();
      for (const e of struck) {
        cmd.dealHeroDamage(sim, e, cfg.mult, { slot: 2 });
        slow(sim, e, cfg.slowMs);
        see(sim, e);
      }
      if (struck.length) cmd.gainEnergy(sim, cfg.energyGain);
    });
    sim.schedule(cfg.quakeAt, cast.token, () => {
      for (const e of onCrack()) {
        cmd.dealHeroDamage(sim, e, cfg.quakeMult, { slot: 2 });
        daze(sim, e, cfg.stunMs);
        see(sim, e);
      }
    });
  } else openEye(sim, dir);
}

/** Khai Thiên Nhãn: cả sân dừng hình tới `burstAt`, tia mắt quét hết vùng quanh Dương Tiễn, nhát chém nổ ra rồi hóa Pháp Tướng. */
function openEye(sim: DefenseSim, dir: 1 | -1): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = T.thiennhan;
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x + dir * cfg.radius, c.y, { anchored: true }, 3);
  st.dodgeUntil = Math.max(st.dodgeUntil, cast.end);
  sim.cinematicUntil = sim.time + cfg.burstAt;
  const from = c.x - dir * cfg.radius;
  const sure = { slot: 3, sure: true } as const;
  sim.schedule(cfg.sweepAt, cast.token, () => {
    for (const e of inCircle(sim, c, cfg.radius)) {
      const pass = (Math.abs(e.x - from) / (cfg.radius * 2)) * cfg.sweepMs;
      for (let i = 0; i < cfg.sweepHits; i++) sim.schedule(pass + i * cfg.sweepGap, cast.token, () => cmd.dealHeroDamage(sim, e, cfg.sweepMult, sure));
    }
  });
  sim.schedule(cfg.burstAt, cast.token, () => {
    let felled = false;
    for (const e of inCircle(sim, c, cfg.radius)) {
      cmd.dealHeroDamage(sim, e, cfg.cutMult, sure);
      stun(sim, e, cfg.stunMs);
      felled ||= !e.alive;
    }
    siegeMode.splashEnemyStructures(sim, c.x - cfg.radius, c.x + cfg.radius, cfg.cutMult);
    if (sim.ended || !c.alive) return;
    if (felled) sim.cinematicUntil = sim.time + cfg.killPause;
    if (sim.hasCommanderSkill('phaptuong')) form.grow(sim, c, st);
  });
}

/** Thần Nhãn Thấu Thị: đếm đòn trúng, đủ số thì mắt thứ ba phóng một tia. */
function see(sim: DefenseSim, tgt: DefenseUnit): void {
  const st = sim.cmdState!;
  if (!sim.hasCommanderSkill('thauthi')) return;
  st.pearl++;
  if (st.pearl < T.thauthi.every) return;
  st.pearl = 0;
  sim.schedule(T.thauthi.delayMs, 0, () => ray(sim, tgt));
}

function ray(sim: DefenseSim, first: DefenseUnit): void {
  const c = sim.commander;
  if (sim.ended || !c?.alive || sim.cmdState?.heroId !== 'duongtien') return;
  const tgt = first.alive ? first : combat.nearest(c, inCircle(sim, first, 320));
  if (!tgt) return;
  cue(sim, 'duongtien', 'ray', c, tgt);
  cmd.dealHeroDamage(sim, tgt, T.thauthi.mult, { sure: true, pierce: T.thauthi.pierce });
}

export const defenseKit: DefenseHeroKit = {
  castSkill,
  // Hai tuyệt kỹ đã tự đánh công trình nên không lan thêm.
  skillSplashesStructures: (slot) => slot !== 3,
  atk: (sim, st, atk) => (isGiant(st) ? atk * giantPower(st, sim.time).dmg : atk),
  aspd: (_sim, st) => (isGiant(st) ? T.phaptuong.aspd : 0),
  lifesteal: (sim, _c, st) => (isGiant(st) ? giantPower(st, sim.time).lifesteal : 0),
  hurtRaw: (_sim, st, raw) => (isGiant(st) ? raw * (1 - T.vanphap.cut) : raw),
  hurtCap(sim, st, c, dmg) {
    const most = giantCap(st, c.maxHp, dmg);
    if (most < dmg) cue(sim, 'duongtien', 'ward', c);
    return most;
  },
  reachMult: (_sim, st) => (isGiant(st) ? T.phaptuong.reach : 1),
  steadfast: (_sim, st) => isGiant(st),
  queues: true,
  seesThrough: (sim, opts) => opts.slot !== undefined && sim.hasCommanderSkill('thauthi'),
  tick: form.keep,
  basicHit(sim, st, u, tgt) {
    if (isGiant(st)) return form.sweepMult(u.swings);
    see(sim, tgt);
    return T.basic.mult;
  },
  // Mũi đao xuyên ra sau đích. Pháp Tướng thì quét cả hàng.
  basicSplash(sim, st, u, tgt) {
    const strong = u.strike ? 1.45 : 1;
    if (isGiant(st)) {
      form.sweepOthers(sim, u, tgt, strong);
      return true;
    }
    const b = T.basic;
    for (const e of sim.enemies()) {
      const past = (e.x - tgt.x) * u.facing;
      if (e !== tgt && past > 0 && past <= b.pierceReach && Math.abs(e.y - tgt.y) <= b.pierceHalfY) cmd.dealHeroDamage(sim, e, b.pierceMult * strong);
    }
    return true;
  },
  // Phong Thần Bảng: hạ được một kẻ thì Pháp Tướng kéo dài thêm và hồi năng lượng.
  afterHit(sim, st, foe) {
    if (foe.alive || foe.struct || !isGiant(st)) return;
    feedGiant(st, sim.time);
    cmd.gainEnergy(sim, T.phongthan.energy);
    cue(sim, 'duongtien', 'enroll', foe, sim.commander!);
  },
  autoThink(sim, { dist }) {
    if (isGiant(sim.cmdState!)) form.autoThink(sim, dist);
    else if (dist <= 460 && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 380 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 450 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Bát Cửu Huyền Công: gỡ khống chế, hồi máu và mọc khiên khi máu thấp.
  autoShield(sim, c, st, ratio) {
    const cfg = T.huyencong;
    if (isGiant(st) || !sim.hasCommanderSkill('huyencong') || ratio > cfg.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, cfg);
    breakFree(c);
    cmd.healCommander(sim, c.maxHp * cfg.healPct);
    cue(sim, 'duongtien', 'mystic', c, c, 0, cfg.duration);
    return true;
  },
  onDown(sim) {
    dropGiant(sim.cmdState!);
  },
  // Đổi tướng giữa lúc hóa Pháp Tướng: dạng đó đi theo Dương Tiễn sang vai mới.
  onBecameSub(sim, _from, to) {
    const st = sim.heroBank.get('duongtien')!.state;
    if (to.alive) moveGiant(st, to);
    else dropGiant(st);
  },
  onBecameCommander(sim, from) {
    moveGiant(from, sim.cmdState!);
  },
};
