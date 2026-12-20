/** Lữ Bố ở Đấu trường: đánh thường và ba chiêu bấm. */
import type { BattleSim } from '../../BattleSim';
import * as movement from '../../arena/movement';
import * as combat from '../../arena/combat';
import { SKILL_TUNING } from '../../../config/heroes';
import { LUBU_TUNING } from '../../../config/lubu';
import { ARENA, type Unit } from '../../arena/types';

export function startLubuBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = LUBU_TUNING.basic;
  const a = sim.beginAction(h, 'lubuBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (tgt) combat.dealDamage(sim, h, tgt, t.mult, 'lubuBasic');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
  });
}

/** Chiêu 1 Lữ Bố: Xích Thố Đột Kích — lao nhanh đâm xuyên Phương Thiên Họa Kích + đẩy lùi nhẹ. */
export function startLubuSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = LUBU_TUNING.xichtho;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  const fromX = h.x;
  const fromY = h.y;
  const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
  const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-55, Math.min(55, target.y - fromY)))) : fromY;

  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'lubuSkill1', c.duration, target?.id);
  a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
  h.nextAttack = a.end + 80;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'lubu', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    const minX = Math.min(fromX, toX) - 42;
    const maxX = Math.max(fromX, toX) + 68;
    let hitAny = false;
    for (const e of sim.foes(h)) {
      const midY = (fromY + toY) * 0.5;
      if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
        hitAny = true;
        combat.dealDamage(sim, h, e, c.mult, 'lubuSkill1');
        if (e.alive) {
          e.x = Math.min(ARENA.width - movement.edge(e), Math.max(movement.edge(e), e.x + h.facing * c.knockbackPx));
        }
      }
    }
    if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 2 Lữ Bố: Bá Vương Trảm — đứng đất vung kích phóng sóng trăng khuyết lửa + thiêu đốt. */
export function startLubuSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = LUBU_TUNING.bavuong;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'lubuSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  const endWaveX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.waveRange));
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'lubu', slot: 2, x: h.x, y: h.y, toX: endWaveX, toY: h.y, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    let hitAny = false;
    const ticks = Math.floor(c.burnDuration / c.burnTickMs);
    for (const e of sim.foes(h)) {
      const dx = (e.x - h.x) * h.facing;
      if (dx >= -25 && dx <= c.waveRange && Math.abs(e.y - h.y) <= c.waveHalfY) {
        hitAny = true;
        combat.dealDamage(sim, h, e, c.mult, 'lubuSkill2');
        if (e.alive) {
          e.burnUntil = Math.max(e.burnUntil, sim.time + c.burnDuration);
          for (let k = 1; k <= ticks; k++) {
            sim.schedule(sim.time + k * c.burnTickMs, 0, () => {
              if (!sim.ended && h.alive && e.alive) combat.dealDamage(sim, h, e, c.burnMultPerTick, 'lubuBurn');
            });
          }
        }
      }
    }
    if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 3 (Tuyệt kỹ) Lữ Bố: Ma Thần Giáng Thế — tụ hắc-huyết khí -> nhảy cao -> nện xuống gây choáng. */
export function startLubuSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = LUBU_TUNING.mathan;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const fromX = h.x;
  const fromY = h.y;
  let toX = fromX + h.facing * 150;
  let toY = fromY;
  if (target) {
    const rawDx = target.x - h.facing * 42 - fromX;
    const clampedDx = Math.max(-c.maxLeapDist, Math.min(c.maxLeapDist, rawDx));
    toX = Math.min(ARENA.width - 48, Math.max(48, fromX + clampedDx));
    toY = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, target.y));
  }

  const a = sim.beginAction(h, 'lubuSkill3', c.duration, target?.id);
  a.dash = { fromX, fromY, toX, toY, startOffset: c.chargeEnd, endOffset: c.slamAt };
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.start + c.slamAt + 80;
  h.nextAttack = a.end + 100;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'lubu', slot: 3, x: fromX, y: fromY, toX, toY, facing: h.facing });

  sim.schedule(a.start + c.slamAt, a.token, () => {
    for (const e of sim.foes(h)) {
      if (sim.dist(h, e) <= c.radius) {
        combat.dealDamage(sim, h, e, c.mult, 'lubuSkill3');
        if (e.alive) {
          e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + c.stunMs);
          if (e.action) {
            sim.cancelToken(e.action.token);
            e.action = null;
          }
          sim.setMoving(e, false);
        }
      }
    }
  });
}
