/** Công thành vào thành địch: tháp, pháo, quân đồn trú, trùm thành và sát thương lên công trình địch. */
import type { DefenseSim } from '../DefenseSim';
import * as guards from './guards';
import * as waveMode from './waves';
import * as cmd from './commander';
import * as combat from './combat';
import * as fortMode from './fort';
import { dragonMods } from '../../config/allyKit';
import {
  FIELD,
  SIEGE_FIELD,
  SIEGE_RAM_KIND,
  siegeFortress,
  siegeGarrisonWave,
  WAR_ORDER_TUNING,
  type EnemyType,
} from '../../config/defense';
import { LANE } from '../../config/lane';
import { BASTION_TARGET, ENEMY_CASTLE_TARGET, type DefenseUnit, LANE_MID } from './types';

/** Nhịp hoạt động của Pháo Đài Địch & Trụ Hộ Thành trong chế độ Công Thành Chiến. */
export function siegeTick(sim: DefenseSim): void {
  while (sim.spawnQueue.length && sim.spawnQueue[0].t <= sim.time) {
    const item = sim.spawnQueue.shift()!;
    waveMode.spawnEnemy(sim, item.type, item.spawnX);
  }
  const ec = sim.enemyCastle;
  if (!ec) return;

  // 1. Đợt viện binh thủ thành định kỳ xuất phát từ Pháo Đài Địch (đợt 1 có lính gác ngay trước Trụ Hộ Thành)
  if (sim.time >= ec.nextGarrison && sim.enemies().length < 18) {
    ec.garrisonWave++;
    sim.wave = ec.garrisonWave;
    const list = siegeGarrisonWave(sim.power, ec.garrisonWave);
    const originX = ec.garrisonWave === 1 && sim.bastion?.alive ? sim.bastion.x - 30 : ec.gateX - 18;
    list.forEach((type, i) => sim.spawnQueue.push({ t: sim.time + i * 760, type, wave: ec.garrisonWave, spawnX: originX }));
    ec.nextGarrison = sim.time + ec.garrisonEveryMs;
    sim.events.push({ type: 'wave', t: sim.time, wave: ec.garrisonWave });
  }

  const allies = sim.allies();
  if (!allies.length) return;

  // 2. Trụ Hộ Thành Ngoại Vi bắn tiễn hắc ám vào quân tiên phong
  const b = sim.bastion;
  if (b?.alive && sim.time >= b.nextArrow) {
    const victim = allies
      .filter((a) => Math.abs(a.x - b.x) <= 470)
      .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
    if (victim) {
      b.nextArrow = sim.time + 1150;
      const dealt = combat.damageUnit(sim, victim, b.arrowDmg);
      sim.events.push({ type: 'enemyArrow', t: sim.time, target: victim.id, damage: dealt, fromX: b.x, fromY: FIELD.laneTop - 115, x: victim.x, y: victim.y });
    }
  }

  // 3. Tháp tiễn trên Pháo Đài Địch
  if (sim.time >= ec.nextArrow) {
    const victim = allies
      .filter((a) => ec.gateX - a.x <= 560)
      .sort((p, q) => q.x - p.x)[0];
    if (victim) {
      ec.nextArrow = sim.time + ec.arrowEveryMs;
      const dealt = combat.damageUnit(sim, victim, ec.arrowDmg);
      sim.events.push({ type: 'enemyArrow', t: sim.time, target: victim.id, damage: dealt, fromX: ec.castleX - 24, fromY: FIELD.laneTop - 155, x: victim.x, y: victim.y });
    }
  }

  // 4. Đại Pháo Hắc Hỏa nã đạn cầu vồng diện rộng xuống cụm quân công thành
  if (sim.time >= ec.nextCannon) {
    const inRange = allies.filter((a) => ec.castleX - a.x <= 1120);
    if (inRange.length) {
      ec.nextCannon = sim.time + ec.cannonEveryMs;
      let pick = inRange[0];
      let bestCnt = -1;
      for (const cand of inRange) {
        const cnt = inRange.filter((o) => Math.hypot(o.x - cand.x, o.y - cand.y) <= ec.cannonRadius).length;
        if (cnt > bestCnt || (cnt === bestCnt && cand.x > pick.x)) {
          bestCnt = cnt;
          pick = cand;
        }
      }
      const tx = pick.x;
      const ty = pick.y;
      const flightMs = 620;
      const fromX = ec.castleX - 28;
      const fromY = FIELD.laneTop - 170;
      sim.events.push({ type: 'cannon', t: sim.time, phase: 'fire', fromX, fromY, x: tx, y: ty, radius: ec.cannonRadius, flightMs });
      sim.schedule(flightMs, ++sim.tokenSeq, () => {
        if (sim.ended) return;
        sim.events.push({ type: 'cannon', t: sim.time, phase: 'boom', fromX, fromY, x: tx, y: ty, radius: ec.cannonRadius, flightMs, damage: ec.cannonDmg });
        for (const a of sim.allies()) {
          if (Math.hypot(a.x - tx, (a.y - ty) * 1.25) <= ec.cannonRadius) {
            combat.damageUnit(sim, a, ec.cannonDmg);
            if (a.kind !== SIEGE_RAM_KIND && !a.hero) {
              a.burnUntil = Math.max(a.burnUntil, sim.time + 2200);
              a.burnTickAt = sim.time + 1000;
              a.burnDmg = Math.max(1, Math.round(ec.cannonDmg * 0.18));
            }
          }
        }
        for (const sub of sim.allyHeroes) {
          if (sub.alive && Math.hypot(sub.x - tx, (sub.y - ty) * 1.25) <= ec.cannonRadius) {
            const loss = Math.min(sub.hp, Math.max(1, Math.round((ec.cannonDmg * 100) / (100 + sub.def * dragonMods(sub).def))));
            sub.hp -= loss;
            sub.hurtAt = sim.time;
            if (sub.hp <= 0) guards.subDown(sim, sub);
          }
        }
      });
    }
  }
}

export function spawnSiegeBoss(sim: DefenseSim, phase: 1 | 2): void {
  const ec0 = sim.enemyCastle!;
  if (sim.foeCiv && phase === 2) {
    // Mặt trận văn minh chỉ có một tướng trấn thủ; lần hai là đội cấm vệ tinh nhuệ.
    const gx = ec0.gateX - 18;
    sim.spawnQueue.push(
      { t: sim.time, type: 'golem', wave: sim.wave, spawnX: gx },
      { t: sim.time + 300, type: 'grunt', wave: sim.wave, spawnX: gx },
      { t: sim.time + 600, type: 'salamander', wave: sim.wave, spawnX: gx },
      { t: sim.time + 900, type: 'grunt', wave: sim.wave, spawnX: gx },
    );
    sim.spawnQueue.sort((a, b) => a.t - b.t);
    return;
  }
  const def = siegeFortress(sim.power);
  const bossType: EnemyType =
    def.bossGuard === 'dual'
      ? phase === 1
        ? 'treantBoss'
        : 'infernoBoss'
      : def.bossGuard;
  const ec = sim.enemyCastle!;
  waveMode.spawnEnemy(sim, bossType, ec.gateX - 24);
  // Cận vệ tinh anh hộ tống Đại Boss
  sim.spawnQueue.push(
    { t: sim.time + 350, type: 'golem', wave: sim.wave, spawnX: ec.gateX - 18 },
    { t: sim.time + 700, type: 'salamander', wave: sim.wave, spawnX: ec.gateX - 18 },
  );
}

/** Trừ máu Trụ Hộ Thành hoặc Pháo Đài Chính của địch trong Công Thành Chiến. */
export function damageEnemyStructure(sim: DefenseSim, targetId: number, raw: number, attacker?: DefenseUnit): number {
  if ((sim.mode !== 'siege' && !sim.lane) || sim.ended || raw <= 0) return 0;
  const isRam = attacker?.kind === SIEGE_RAM_KIND;
  if (sim.fort) {
    if (targetId === BASTION_TARGET) raw *= fortMode.structMult(attacker);
  } else if (isRam) raw *= WAR_ORDER_TUNING.ram.buildingMult;

  if (targetId === BASTION_TARGET && sim.bastion?.alive) {
    const b = sim.bastion;
    const dmg = Math.min(b.hp, Math.max(1, Math.round((raw * 100) / (100 + b.def))));
    b.hp -= dmg;
    b.hurtAt = sim.time;
    sim.events.push({ type: 'enemyStructure', t: sim.time, target: 'bastion', damage: dmg, hp: b.hp, maxHp: b.maxHp, x: b.x, y: LANE_MID, ram: isRam });
    if (b.hp <= 0) {
      b.alive = false;
      sim.waveCleared = Math.max(sim.waveCleared, 1);
      sim.events.push({ type: 'bastionFall', t: sim.time, x: b.x, y: LANE_MID });
    }
    return dmg;
  }

  if (targetId === ENEMY_CASTLE_TARGET && sim.lane) return combat.hitFoeCastle(sim, attacker ?? sim.commander, raw);

  if (targetId === ENEMY_CASTLE_TARGET && sim.enemyCastle && sim.enemyCastle.hp > 0) {
    const ec = sim.enemyCastle;
    const shielded = !!sim.bastion?.alive;
    if (shielded) raw *= 1 - SIEGE_FIELD.bastionShieldReduce;
    const dmg = Math.min(ec.hp, Math.max(1, Math.round((raw * 100) / (100 + ec.def))));
    ec.hp -= dmg;
    ec.hurtAt = sim.time;
    sim.events.push({
      type: 'enemyStructure',
      t: sim.time,
      target: 'castle',
      damage: dmg,
      hp: ec.hp,
      maxHp: ec.maxHp,
      x: ec.gateX,
      y: LANE_MID,
      shielded,
      ram: isRam,
    });
    const ratio = ec.hp / ec.maxHp;
    if (!ec.boss65Spawned && ratio <= 0.65 && ec.hp > 0) {
      ec.boss65Spawned = true;
      spawnSiegeBoss(sim, 1);
    }
    if (!ec.boss30Spawned && ratio <= 0.3 && ec.hp > 0) {
      ec.boss30Spawned = true;
      spawnSiegeBoss(sim, 2);
    }
    if (ec.hp <= 0) {
      sim.waveCleared = Math.max(sim.waveCleared, 2);
      sim.finish('victory');
    }
    return dmg;
  }
  return 0;
}

/** Kỹ năng diện rộng của Tướng thống lĩnh nếu nổ trùm lên Trụ Hộ Thành hoặc Cổng Thành Địch cũng gây sát thương phá thành. */
export function splashEnemyStructures(sim: DefenseSim, minX: number, maxX: number, rawMult: number): void {
  if ((sim.mode !== 'siege' && !sim.lane) || !sim.commander) return;
  const raw = cmd.commanderAtk(sim) * rawMult;
  if (sim.lane) {
    // Trận đường thẳng: kỹ năng nổ trùm lên Trụ Hộ Thành (cả thân trụ) hoặc cổng nhà chính địch.
    const b = sim.bastion;
    if (b?.alive && b.x + LANE.towerHalfWidth >= minX && b.x - LANE.towerHalfWidth <= maxX) {
      damageEnemyStructure(sim, BASTION_TARGET, raw, sim.commander);
    }
    const gate = sim.fieldWidth - FIELD.gateX;
    if (gate >= minX - 10 && gate <= maxX + 60) combat.hitFoeCastle(sim, sim.commander, raw);
    return;
  }
  if (sim.bastion?.alive && sim.bastion.x >= minX && sim.bastion.x <= maxX) {
    damageEnemyStructure(sim, BASTION_TARGET, raw, sim.commander);
  }
  if (sim.enemyCastle && sim.enemyCastle.hp > 0 && sim.enemyCastle.gateX >= minX && sim.enemyCastle.gateX <= maxX) {
    damageEnemyStructure(sim, ENEMY_CASTLE_TARGET, raw, sim.commander);
  }
}
