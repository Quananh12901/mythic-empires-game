/** Kael ở Đấu trường: Bách Liệt Quyền, Thiên Long, Long Hoá, Dã Long Huyết, Bá Long Trảo Quyền, Cuồng Long Loạn Vũ, Long Thần Nhất Quyền. */
import type { BattleSim } from '../../BattleSim';
import * as enemies from '../../arena/enemies';
import * as combat from '../../arena/combat';
import { SKILL_TUNING } from '../../../config/heroes';
import { COMBO, type Hand } from '../../../heroes/combo';
import { rampageBeats } from '../../../heroes/dragonMoves';
import { ARENA, type DragonFxKind, type Unit, ATTACK_DY } from '../../arena/types';
import type { ArenaHeroKit } from '../arenaKit';
import { FOE_DRAGON_HP } from '../../arena/types';

export function startCombo(sim: BattleSim, h: Unit, target: Unit): void {
  const a = sim.beginAction(h, 'combo', COMBO.duration, target.id);
  sim.comboHitsThisAction = 0;
  for (const hit of COMBO.hits) {
    sim.schedule(a.start + hit.at, a.token, () => {
      const t = combat.resolveTarget(sim, h, a);
      if (t) {
        combat.dealDamage(sim, h, t, hit.mult, hit.kind, hit.hand, hit.index);
        sim.comboHitsThisAction++;
        sim.maxComboHits = Math.max(sim.maxComboHits, sim.comboHitsThisAction);
      } else {
        sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: hit.kind, index: hit.index });
      }
    });
  }
  // hồi chiêu tính từ lúc chuỗi kết thúc
  h.cooldowns.combo = a.end + SKILL_TUNING.bachliet.cooldown;
  h.nextAttack = a.end + 200;
}

export function startUltimate(sim: BattleSim): void {
  const h = sim.hero;
  const tune = SKILL_TUNING.thienlong;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  h.energy -= tune.cost;
  h.cooldowns.ultimate = sim.time + tune.cooldown;
  const a = sim.beginAction(h, 'ultimate', tune.castTime, target?.id);
  sim.schedule(a.start + tune.hitAt, a.token, () => {
    // rồng vàng lao theo hướng mặt, trúng mọi đối thủ trong dải phía trước, mỗi đối thủ một lần
    for (const e of sim.foes(h)) {
      const dx = (e.x - h.x) * h.facing;
      if (dx > -30 && dx < tune.length && Math.abs(e.y - h.y) < tune.width / 2 + 30) combat.dealDamage(sim, h, e, tune.mult, 'ultimate');
    }
  });
  h.nextAttack = a.end;
}

export function startTransform(sim: BattleSim): void {
  const h = sim.hero;
  const tune = SKILL_TUNING.longhoa;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  const a = sim.beginAction(h, 'transform', tune.castTime);
  h.cooldowns.dragon = a.end + tune.toggleCooldown;
  // hiệu lực bắt đầu khi biến hình xong; mã riêng để huỷ hành động không làm mất hiệu lực
  const buffToken = ++sim.tokenSeq;
  sim.schedule(a.end, buffToken, () => {
    // Đổi sang tướng khác giữa lúc biến hình thì bỏ, đừng biến tướng mới thành rồng.
    if (sim.ended || !h.alive || sim.heroId !== 'kael') return;
    h.dragon = true;
    h.scale = tune.scale;
    sim.emit({ type: 'transform', t: sim.time, unit: h.id, on: true });
  });
  h.nextAttack = a.end;
}

/** Bấm Long Hóa khi đang là rồng: trở về hình người ngay, chờ một nhịp ngắn mới bấm lại được. */
export function toggleOffDragon(sim: BattleSim): void {
  revertTransform(sim);
  sim.hero.cooldowns.dragon = sim.time + SKILL_TUNING.longhoa.toggleCooldown;
}

export function revertTransform(sim: BattleSim): void {
  const h = sim.hero;
  if (!h.dragon) return;
  h.dragon = false;
  h.scale = 1;
  h.basicSwings = 0;
  if (h.frenzy) {
    h.frenzy = false;
    sim.emit({ type: 'dragonFx', t: sim.time, unit: h.id, fx: 'frenzyOff', x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
  }
  if (h.action?.kind === 'dragonRampage') {
    sim.cancelToken(h.action.token);
    h.action = null;
  }
  sim.emit({ type: 'transform', t: sim.time, unit: h.id, on: false });
}

/** Phần máu đã mất, 0 đến 1 (Dã Long Huyết). */
export function missingHp(u: Unit): number {
  return Math.max(0, Math.min(1, 1 - u.hp / u.maxHp));
}

/** Dã Long Huyết: rồng dưới ngưỡng máu thì Cuồng Bạo, gỡ mọi khống chế đang dính. */
export function updateFrenzy(sim: BattleSim): void {
  const h = sim.hero;
  const on = h.dragon && sim.can(h.level, 'huyetmach') && h.hp / h.maxHp < SKILL_TUNING.dalong.frenzyHp;
  if (on === h.frenzy) return;
  h.frenzy = on;
  if (on) {
    h.rootedUntil = 0;
    h.stunnedUntil = 0;
  }
  sim.emit({ type: 'dragonFx', t: sim.time, unit: h.id, fx: on ? 'frenzyOn' : 'frenzyOff', x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
}

/** Đối thủ mạnh nhất (máu tối đa lớn nhất, bằng nhau thì gần hơn): đích của Long Thần Nhất Quyền. */
export function strongestFoe(sim: BattleSim, h: Unit): Unit | null {
  let best: Unit | null = null;
  for (const o of sim.foes(h)) {
    if (!best || o.maxHp > best.maxHp || (o.maxHp === best.maxHp && sim.dist(h, o) < sim.dist(h, best))) best = o;
  }
  return best;
}

/** Bá Long Trảo Quyền: cú thứ 4 là đấm thẳng tay phải thật nặng, địch thường choáng. */
export function startUppercut(sim: BattleSim, h: Unit, target: Unit): void {
  const tune = SKILL_TUNING.balongtrao;
  const a = sim.beginAction(h, 'basic', tune.duration, target.id, 'R');
  a.variant = 'upper';
  h.nextHand = 'L';
  h.nextAttack = sim.time + tune.duration + 60;
  sim.schedule(a.start + tune.hitAt, a.token, () => {
    const t = combat.resolveTarget(sim, h, a);
    if (!t) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'cross' });
      return;
    }
    combat.dealDamage(sim, h, t, tune.mult, 'dragonUpper', 'R');
    // Boss nặng quá, không choáng.
    if (t.alive && !enemies.isBoss(t)) t.stunnedUntil = Math.max(t.stunnedUntil, sim.time + tune.airMs);
  });
}

/** Cuồng Long Loạn Vũ: mỗi nhịp đánh mọi địch quanh thân, càng đông càng nặng. */
export function startRampage(sim: BattleSim, h: Unit, target: Unit): void {
  const tune = SKILL_TUNING.cuonglong;
  const a = sim.beginAction(h, 'dragonRampage', tune.duration, target.id);
  sim.comboHitsThisAction = 0;
  rampageBeats().forEach((beat, i) => {
    const hand: Hand = i % 2 === 0 ? 'L' : 'R';
    sim.schedule(a.start + beat.at, a.token, () => {
      const radius = sim.reach(h) * tune.radius;
      const near = sim.foes(h).filter((e) => Math.abs(e.x - h.x) <= radius + Math.max(0, sim.bodyGap(h, e) - 58) && Math.abs(e.y - h.y) <= ATTACK_DY * 1.6);
      if (!near.length) {
        sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'flurry', index: i + 1 });
        return;
      }
      const crowd = Math.min(near.length, tune.crowdMax);
      const mult = beat.mult * (1 + tune.crowdBonus * (crowd - 1));
      // Quay mặt về phía đông địch hơn cho cú kế tiếp.
      const right = near.filter((e) => e.x >= h.x).length;
      sim.face(h, right * 2 >= near.length ? 1 : -1, 0);
      for (const e of near) combat.dealDamage(sim, h, e, mult, 'dragonRampage', hand, i + 1);
      sim.comboHitsThisAction++;
      sim.maxComboHits = Math.max(sim.maxComboHits, sim.comboHitsThisAction);
    });
  });
  h.cooldowns.combo = a.end + tune.cooldown;
  h.nextAttack = a.end + 150;
}

/**
 * Long Thần Nhất Quyền. Mốc (ms từ lúc bấm): Tĩnh 0, Mở mắt `still`, Lướt tới `still+eyes`, chạm ngực ở `contact`,
 * Ngưng tới `burst` (sát thương và sóng quyền), rồi hồi thế. Chiến trường đứng yên tới `burst`;
 * nếu cú đấm hạ gục đích thì dừng thêm `killPause`.
 */
export function startGodFist(sim: BattleSim): void {
  const h = sim.hero;
  const g = SKILL_TUNING.longthan;
  const target = strongestFoe(sim, h);
  if (!target) return;
  h.energy -= g.cost;
  h.cooldowns.ultimate = sim.time + g.cooldown;
  const dashAt = g.still + g.eyes;
  const contact = dashAt + g.dash;
  const burst = contact + g.freeze;
  const total = burst + g.recover;
  const facing: 1 | -1 = target.x >= h.x ? 1 : -1;
  h.facing = facing;
  const a = sim.beginAction(h, 'dragonGodFist', total, target.id);
  // Đứng sát trước mặt đích, phía Kael đang đứng; sát mép sân thì sang phía bên kia.
  const stand = sim.reachTo(h, target) - 18;
  let toX = target.x - facing * stand;
  if (toX < 40 || toX > ARENA.width - 40) toX = target.x + facing * stand;
  toX = Math.min(ARENA.width - 40, Math.max(40, toX));
  const toY = target.y;
  a.dash = { fromX: h.x, fromY: h.y, toX, toY, startOffset: dashAt, endOffset: contact };
  h.dodgeFrom = sim.time;
  h.dodgeUntil = a.end;
  sim.cinematicUntil = a.start + burst;
  sim.cinematicBy = h.id;
  const fx = (kind: DragonFxKind, x: number, y: number, tx: number, ty: number) =>
    sim.emit({ type: 'dragonFx', t: sim.time, unit: h.id, fx: kind, x, y, toX: tx, toY: ty, facing: h.facing, targetId: target.id });
  fx('godStill', h.x, h.y, h.x, h.y);
  sim.schedule(a.start + g.still, a.token, () => fx('godEyes', h.x, h.y, h.x, h.y));
  sim.schedule(a.start + dashAt, a.token, () => {
    const f: 1 | -1 = target.x >= h.x ? 1 : -1;
    h.facing = f;
    fx('godDash', h.x, h.y, toX, toY);
  });
  sim.schedule(a.start + contact, a.token, () => {
    h.facing = target.x >= h.x ? 1 : -1;
    fx('godFreeze', h.x, h.y, target.x, target.y);
  });
  sim.schedule(a.start + burst, a.token, () => {
    const f = h.facing;
    const ox = target.alive ? target.x : h.x + f * stand;
    const oy = target.alive ? target.y : h.y;
    fx('godBurst', ox, oy, ox + f * g.waveLength, oy);
    const struck: Unit[] = [];
    if (target.alive) {
      combat.dealDamage(sim, h, target, g.mult, 'dragonGodFist', 'R');
      struck.push(target);
    }
    for (const e of sim.foes(h)) {
      if (e === target) continue;
      const dx = (e.x - ox) * f;
      if (dx > -40 && dx < g.waveLength && Math.abs(e.y - oy) < g.waveWidth / 2 + 30) {
        combat.dealDamage(sim, h, e, g.waveMult, 'dragonGodWave', 'R');
        struck.push(e);
      }
    }
    for (const e of struck) if (e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + g.stunMs);
    if (!target.alive) {
      sim.cinematicUntil = sim.time + g.killPause;
      sim.cinematicBy = h.id;
      fx('godKill', h.x, h.y, ox, oy);
    }
  });
  h.nextAttack = a.end;
}

export const arenaKit: ArenaHeroKit = {
  // Bật Long Hóa ngay khi mở khoá (không tự tắt), tung tuyệt kỹ khi địch trong tầm, bấm Bách Liệt Quyền khi đối thủ ở gần.
  autoThink(sim, h, d) {
    if (!h.dragon && sim.canTransform().ok) sim.requestTransform();
    else if (d <= 480 && sim.canUltimate().ok) sim.requestUltimate();
    else if (d <= sim.reach(h) * 2 && sim.canCombo().ok) sim.requestCombo();
  },
  // Tướng địch: hóa rồng khi máu xuống thấp, tuyệt kỹ khi đủ năng lượng, Bách Liệt Quyền khi đối thủ ở gần.
  foeThink(sim, h, near) {
    if (!h.dragon && h.hp / h.maxHp < FOE_DRAGON_HP && sim.canTransform().ok) sim.requestTransform();
    else if (near && sim.canUltimate().ok) sim.requestUltimate();
    else if (near && sim.canCombo().ok) sim.requestCombo();
  },
  // Long Mạch Tuần Hoàn: đòn trúng ngoài chuỗi Bách Liệt / Cuồng Long rút ngắn hồi chiêu Bách Liệt và Thiên Long.
  onHitLanded(sim, ac, att) {
    if (!sim.canAt(ac, att.level, 'longmach')) return;
    const ak = att.action?.kind;
    if (ak !== 'combo' && ak !== 'dragonRampage') {
      const cut = SKILL_TUNING.longmach.cdCutMs;
      att.cooldowns.combo = Math.max(Math.min(att.cooldowns.combo, sim.time), att.cooldowns.combo - cut);
      att.cooldowns.ultimate = Math.max(Math.min(att.cooldowns.ultimate, sim.time), att.cooldowns.ultimate - cut);
    }
  },
};
