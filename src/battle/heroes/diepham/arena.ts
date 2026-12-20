/** Diệp Phàm ở Đấu trường: đánh thường, ba chiêu bấm và dạng Thánh Thể. */
import type { BattleSim } from '../../BattleSim';
import * as movement from '../../arena/movement';
import * as enemies from '../../arena/enemies';
import * as combat from '../../arena/combat';
import { DIEPHAM_TUNING } from '../../../config/diepham';
import { SKILL_TUNING } from '../../../config/heroes';
import { ARENA, type Unit } from '../../arena/types';
import { triFoeThink, type ArenaHeroKit } from '../arenaKit';
import { FOE_SAINT_ENERGY } from '../../arena/types';
import { healFactor } from '../../../config/counters';

/** Thánh Thể Quyền: chuỗi 3 đấm luân phiên hai tay, đòn 3 nặng và đẩy lùi. Ở dạng Thánh Thể mỗi cú có sóng vàng đánh lan. */
export function startDiephamBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = DIEPHAM_TUNING.basic;
  const step = h.basicSwings % 3;
  h.basicSwings++;
  const heavy = step === 2;
  const dur = heavy ? t.heavyDuration : t.duration;
  const hitAt = heavy ? t.heavyHitAt : t.hitAt;
  const a = sim.beginAction(h, 'diephamBasic', dur, target.id, step === 0 ? 'L' : 'R');
  if (heavy) {
    // Cú 3: lùi lấy đà rồi bật người lao tới, dừng ngay trước mục tiêu.
    sim.face(h, target.x - h.x, 1);
    const stopX = target.x - h.facing * Math.min(h.range * 0.72, 64);
    const dist = Math.max(0, Math.min(t.lungeMax, (stopX - h.x) * h.facing));
    const toX = Math.min(ARENA.width - 44, Math.max(44, h.x + h.facing * dist));
    a.dash = { fromX: h.x, fromY: h.y, toX, toY: h.y, startOffset: t.backEnd, endOffset: t.heavyHitAt - 20, windBack: t.backPx };
  }
  // Khung hình biết đòn thứ mấy qua basicSwings (đã tăng ở trên).
  h.nextAttack = sim.time + (heavy ? h.attackInterval * 1.25 : h.attackInterval * 0.78) / sim.attackSpeed(h);
  sim.schedule(a.start + hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: heavy ? 'cross' : 'jab' });
      return;
    }
    combat.dealDamage(sim, h, tgt, t.mults[step], heavy ? 'diephamHeavy' : 'diephamBasic', step === 0 ? 'L' : 'R', step);
    if (heavy && tgt.alive && !enemies.isBoss(tgt)) {
      tgt.x = Math.min(ARENA.width - movement.edge(tgt), Math.max(movement.edge(tgt), tgt.x + h.facing * t.knockbackPx));
    }
    if (sim.isSaint(h)) {
      // Thánh Quyền Băng Thiên: sóng vàng bay tiếp về phía trước, trúng mọi địch khác trên đường.
      const w = DIEPHAM_TUNING.bangthien;
      const fromX = h.x + h.facing * 40;
      const toX = Math.min(ARENA.width - 20, Math.max(20, fromX + h.facing * w.waveRange));
      sim.emit({ type: 'saintFx', t: sim.time, unit: h.id, fx: 'wave', x: fromX, y: h.y, toX, facing: h.facing, delay: 0 });
      for (const e of sim.foes(h)) {
        if (e === tgt) continue;
        const dx = (e.x - fromX) * h.facing;
        if (dx >= -30 && dx <= w.waveRange && Math.abs(e.y - h.y) <= w.waveHalfY) combat.dealDamage(sim, h, e, w.waveMult, 'diephamSplash');
      }
    }
  });
}

/** Chiêu 1: Hành Tự Bí — lướt chớp xuyên hàng địch, trúng mọi kẻ trên đường. */
export function startDiephamSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.hanhtubi;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  const fromX = h.x;
  const fromY = h.y;
  const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
  const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-60, Math.min(60, target.y - fromY)))) : fromY;

  if (sim.time < h.dashRecastUntil) {
    // Lướt lần hai: hết lượt, chờ hồi chiêu tính từ lần lướt đầu.
    h.dashRecastUntil = 0;
    h.cooldowns.skill1 = Math.max(sim.time + c.duration, h.dashCdEnd);
  } else {
    // Lướt lần đầu: được bấm lại trong recastMs sau khi lướt xong.
    h.dashCdEnd = sim.time + c.cooldown;
    h.dashRecastUntil = sim.time + c.duration + c.recastMs;
    h.cooldowns.skill1 = sim.time + c.duration;
  }
  const a = sim.beginAction(h, 'diephamSkill1', c.duration, target?.id);
  a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
  h.dodgeFrom = a.start + c.dashStart;
  h.dodgeUntil = a.start + c.dashEnd;
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'diepham', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    const minX = Math.min(fromX, toX) - 30;
    const maxX = Math.max(fromX, toX) + 40;
    const midY = (fromY + toY) * 0.5;
    let hitAny = false;
    for (const e of sim.foes(h)) {
      if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
        hitAny = true;
        combat.dealDamage(sim, h, e, c.mult, 'diephamSkill1');
      }
    }
    if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 2: Lục Đạo Luân Hồi Quyền — 6 cú đấm tại chỗ, cú cuối luân bàn lớn hất tung và choáng. */
export function startDiephamSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.lucdao;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'diephamSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  const endX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.range));
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'diepham', slot: 2, x: h.x, y: h.y, toX: endX, toY: h.y, facing: h.facing });

  const last = c.punchTimes.length - 1;
  c.punchTimes.forEach((at, i) => {
    sim.schedule(a.start + at, a.token, () => {
      let hitAny = false;
      if (i < last) {
        for (const e of sim.foes(h)) {
          const dx = (e.x - h.x) * h.facing;
          if (dx >= -20 && dx <= c.range && Math.abs(e.y - h.y) <= c.halfY) {
            hitAny = true;
            combat.dealDamage(sim, h, e, c.smallMult, 'diephamSkill2', i % 2 === 0 ? 'L' : 'R', i);
          }
        }
      } else {
        // Luân bàn lớn nổ ở mục tiêu gần nhất phía trước (hoặc giữa tầm đánh).
        const front = sim.foes(h).filter((e) => (e.x - h.x) * h.facing >= -20 && (e.x - h.x) * h.facing <= c.range && Math.abs(e.y - h.y) <= c.halfY);
        front.sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x));
        const cx = front[0]?.x ?? h.x + h.facing * c.range * 0.5;
        const cy = front[0]?.y ?? h.y;
        for (const e of sim.foes(h)) {
          if (Math.hypot(e.x - cx, (e.y - cy) * 2) <= c.finalRadius) {
            hitAny = true;
            combat.dealDamage(sim, h, e, c.finalMult, 'diephamFinal', 'R', i);
            if (e.alive) {
              e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + c.stunMs);
              if (!enemies.isBoss(e)) e.x = Math.min(ARENA.width - movement.edge(e), Math.max(movement.edge(e), e.x + h.facing * c.launchPx));
              if (e.action) {
                sim.cancelToken(e.action.token);
                e.action = null;
              }
              sim.setMoving(e, false);
            }
          }
        }
      }
      if (hitAny && i === last) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  });
}

/** Chiêu 3: Hoang Cổ Thánh Thể Hiển Hóa — khựng tụ khí, bùng sóng vàng, rồi ở dạng Thánh Thể tới khi bấm lại phím 3. */
export function startDiephamSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.hienhoa;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'diephamSkill3', c.castDuration, target?.id);
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.end;
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'diepham', slot: 3, x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });

  sim.schedule(a.start + c.burstAt, a.token, () => {
    h.saint = true;
    h.scale = c.sizeMult;
    h.cooldowns.skill1 = Math.min(h.cooldowns.skill1, sim.time);
    h.cooldowns.skill2 = Math.min(h.cooldowns.skill2, sim.time);
    sim.emit({ type: 'saint', t: sim.time, unit: h.id, on: true });
    for (const e of sim.foes(h)) {
      if (sim.dist(h, e) <= c.burstRadius) {
        combat.dealDamage(sim, h, e, c.burstMult, 'diephamSkill3');
        if (e.alive && !enemies.isBoss(e)) {
          const dir = e.x >= h.x ? 1 : -1;
          e.x = Math.min(ARENA.width - movement.edge(e), Math.max(movement.edge(e), e.x + dir * c.knockbackPx));
        }
      }
    }
  });
}

/** Hết năng lượng ở dạng Thánh Thể: chờ chiêu đang tung xong rồi tự trở về hình người. */
export function saintOutOfEnergy(sim: BattleSim): void {
  const h = sim.hero;
  const k = h.action?.kind;
  if (k === 'diephamRevert' || k === 'diephamStomp' || k === 'diephamFists' || sim.time < h.stunnedUntil) return;
  startDiephamRevert(sim);
}

/** Phím 3 lúc đang là Thánh Thể: hào quang tan dần rồi trở lại hình người. */
export function startDiephamRevert(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.hienhoa;
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'diephamRevert', c.revertDuration);
  h.nextAttack = Math.max(h.nextAttack, a.end + 40);
  sim.schedule(a.end - 1, a.token, () => endSaint(sim));
}

/** Phím 1 dạng Thánh Thể: Thánh Hư Đạp Bộ — bật lên, dậm xuống chỗ đông địch nhất, hố vàng gây choáng. */
export function startDiephamStomp(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.thanhhu;
  // Thánh Hư Đạp Bộ dùng chung ô phím 1: bỏ lượt lướt Hành Tự Bí lần hai còn chờ.
  h.dashRecastUntil = 0;
  // Chọn điểm đáp: kẻ địch có nhiều đồng đội đứng quanh nhất, trong tầm nhảy.
  const foes = sim.foes(h).filter((e) => Math.hypot(e.x - h.x, e.y - h.y) <= c.reach);
  let best: Unit | null = null;
  let bestCount = -1;
  for (const e of foes) {
    const n = foes.filter((o) => Math.hypot(o.x - e.x, (o.y - e.y) * 2) <= c.clusterRadius).length;
    if (n > bestCount || (n === bestCount && best && sim.dist(h, e) < sim.dist(h, best))) {
      best = e;
      bestCount = n;
    }
  }
  const fromX = h.x;
  const fromY = h.y;
  let toX = best ? best.x - Math.sign(best.x - h.x || h.facing) * 30 : h.x + h.facing * 160;
  toX = Math.min(ARENA.width - 44, Math.max(44, toX));
  const toY = best ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, best.y)) : fromY;
  sim.face(h, (best ? best.x : toX) - h.x, 1);

  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'diephamStomp', c.duration, best?.id);
  a.dash = { fromX, fromY, toX, toY, startOffset: c.jumpAt, endOffset: c.landAt };
  h.dodgeFrom = a.start + c.jumpAt;
  h.dodgeUntil = a.start + c.landAt;
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'saintFx', t: sim.time, unit: h.id, fx: 'leap', x: fromX, y: fromY, toX, facing: h.facing, delay: c.jumpAt });

  sim.schedule(a.start + c.landAt, a.token, () => {
    const cx = toX + h.facing * 20;
    sim.emit({ type: 'saintFx', t: sim.time, unit: h.id, fx: 'crater', x: cx, y: toY, toX: cx, facing: h.facing, delay: 0 });
    for (const e of sim.foes(h)) {
      if (Math.hypot(e.x - cx, (e.y - toY) * 2) > c.radius) continue;
      combat.dealDamage(sim, h, e, c.mult, 'diephamStomp');
      if (e.alive) {
        e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + c.stunMs);
        if (e.action) {
          sim.cancelToken(e.action.token);
          e.action = null;
        }
        sim.setMoving(e, false);
      }
    }
  });
}

/** Phím 2 dạng Thánh Thể: Lục Đạo Thánh Quyền Lâm — đứng đấm thẳng, mỗi cú phóng một nắm đấm vàng khổng lồ bay chéo xuống chỗ địch. */
export function startDiephamFists(sim: BattleSim): void {
  const h = sim.hero;
  const c = DIEPHAM_TUNING.quyenlam;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'diephamFists', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  sim.emit({ type: 'saintFx', t: sim.time, unit: h.id, fx: 'call', x: h.x, y: h.y, toX: h.x + h.facing * c.range, facing: h.facing, delay: 0 });

  // Điểm rơi: lần lượt nhắm vào các kẻ địch trong tầm (gần trước), thiếu thì rải đều về phía trước.
  const inRange = sim.foes(h)
    .filter((e) => (e.x - h.x) * h.facing >= -40 && (e.x - h.x) * h.facing <= c.range)
    .sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x));
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < c.fists; i++) {
    const e = inRange[i % Math.max(1, inRange.length)];
    if (e && i < inRange.length * 2) spots.push({ x: e.x + (i >= inRange.length ? h.facing * 26 : 0), y: e.y });
    else spots.push({ x: h.x + h.facing * (110 + (i * (c.range - 110)) / Math.max(1, c.fists - 1)), y: h.y + ((i % 3) - 1) * 40 });
  }
  spots.forEach((p, i) => {
    const x = Math.min(ARENA.width - 30, Math.max(30, p.x));
    const y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y));
    const at = c.firstImpact + i * c.interval;
    sim.emit({ type: 'saintFx', t: sim.time, unit: h.id, fx: 'fist', x, y, toX: x, facing: h.facing, delay: at - c.flyMs });
    // Nắm đấm đã gọi ra thì vẫn rơi dù tướng bị ngắt chiêu (token 0).
    sim.schedule(a.start + at, 0, () => {
      if (sim.ended || !h.alive) return;
      for (const e of sim.foes(h)) {
        if (Math.hypot(e.x - x, (e.y - y) * 2) <= c.radius) combat.dealDamage(sim, h, e, c.mult, 'diephamFist', undefined, i);
      }
    });
  });
}

/** Hết dạng Thánh Thể: trở lại hình người. */
export function endSaint(sim: BattleSim): void {
  const h = sim.hero;
  if (!h.saint) return;
  h.saint = false;
  h.scale = 1;
  sim.emit({ type: 'saint', t: sim.time, unit: h.id, on: false });
}

export const arenaKit: ArenaHeroKit = {
  // Đang ở dạng Thánh Thể thì ba phím là ba chiêu Thánh Thể; phím 3 trở về hình thường.
  triKit(sim, def) {
    const saint = sim.isSaint();
    return {
      ids: saint && def.saintIds ? def.saintIds : def.ids,
      skill3Cost: def.skill3Cost,
      basic: (h, t) => startDiephamBasic(sim, h, t),
      skill1: () => (saint ? startDiephamStomp(sim) : startDiephamSkill1(sim)),
      skill2: () => (saint ? startDiephamFists(sim) : startDiephamSkill2(sim)),
      skill3: () => (saint ? startDiephamRevert(sim) : startDiephamSkill3(sim)),
    };
  },
  skill3Check(sim, h, k) {
    // Phím 3 là công tắc: đang tung chiêu Thánh Thể thì chờ chiêu xong mới trở về.
    if (k === 'diephamStomp' || k === 'diephamFists') return { ok: false, reason: 'Đang thi triển' };
    if (!sim.isSaint(h) && h.energy < DIEPHAM_TUNING.hienhoa.minEnergy) return { ok: false, reason: 'Hết năng lượng' };
    return null;
  },
  autoThink(sim, h, d) {
    if (!sim.isSaint(h) && h.energy >= 35 && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 360 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 320 && sim.canSkill1().ok) sim.requestSkill1();
  },
  // Chiêu 3 là công tắc Thánh Thể; đã biến thì để tự trở về khi cạn năng lượng.
  foeThink: (sim, h, near) => triFoeThink(sim, near, !sim.isSaint(h) && h.energy >= FOE_SAINT_ENERGY),
  // Khí Huyết Như Long: máu dưới 50% thì hồi theo sát thương gây ra.
  extraHeal(sim, ac, att, dealt, isDot) {
    if (isDot || !sim.canAt(ac, att.level, 'khihuyet') || att.hp / att.maxHp >= DIEPHAM_TUNING.khihuyet.hpThreshold) return 0;
    const kh = Math.min(att.maxHp - att.hp, Math.round(dealt * DIEPHAM_TUNING.khihuyet.lifesteal * healFactor(att, sim.time)));
    att.hp += kh;
    return kh;
  },
  // Kim Huyết Bất Diệt: mỗi trận một lần, gục thì đứng dậy với 30% máu và bất tử thoáng chốc.
  preventDeath(sim, kc, u) {
    if (u.reviveUsed || !sim.canAt(kc, u.level, 'kimhuyet')) return false;
    const kh = DIEPHAM_TUNING.kimhuyet;
    u.reviveUsed = true;
    u.hp = Math.max(1, Math.round(u.maxHp * kh.reviveHpPct));
    u.dodgeFrom = sim.time;
    u.dodgeUntil = sim.time + kh.invulnMs;
    if (u.action) {
      sim.cancelToken(u.action.token);
      u.action = null;
    }
    sim.emit({ type: 'revive', t: sim.time, unit: u.id, hp: u.hp });
    return true;
  },
  allyAssist(sim, a, foes, _primary, hitFoe) {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 340 && Math.abs(e.y - a.y) <= 100) {
        e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + 1000);
        hitFoe(e, 1.95);
      }
    }
    return true;
  },
};
