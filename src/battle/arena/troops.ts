/** Lính hai phe ở Đấu trường: di chuyển, chọn đối thủ, đánh, hồi máu, đỡ đòn và quái đánh phe ta. */
import type { BattleSim } from '../BattleSim';
import * as movement from './movement';
import * as allies from './allies';
import * as enemies from './enemies';
import * as combat from './combat';
import * as bosses from './bosses/core';
import { troopDef, troopStats, WEAKEN_ATK_MULT } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { blinded } from '../../config/counters';
import { FOREST_UNITS, forestIdOf } from '../../config/forest';
import { ARENA, type Unit, type TroopUnit, type AllyHeroUnit, ENEMY_PUNCH, ATTACK_DY, TAUNT_RADIUS } from './types';

/** Đồng minh (tướng chính hoặc lính quân đoàn) đang có tỉ lệ máu thấp nhất để Linh Hầu hồi máu. */
export function weakestAlly(sim: BattleSim): { x: number; y: number; hp: number; maxHp: number } {
  const allies: { x: number; y: number; hp: number; maxHp: number }[] = [sim.hero, ...sim.troops];
  allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  return allies[0];
}

export function march(sim: BattleSim, dt: number): void {
  const h = sim.hero;
  const moonBuff = sim.domainOn(sim.player);
  for (const [i, u] of sim.troops.entries()) {
    if (sim.ended) return;
    const def = troopDef(u.kind);
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const melee = def.melee;
    const foes = sim.enemies().filter((e) => e.alive);
    const distance = (p: { x: number; y: number }) => Math.hypot(p.x - u.x, p.y - u.y);
    const posTarget = pureHeal ? h : foes.sort((a, b) => distance(a) - distance(b))[0];
    if (!posTarget) continue;
    u.moving = false;

    if (u.impact) {
      const liveAim = pureHeal ? weakestAlly(sim) : sim.unit(u.target);
      if (liveAim) {
        u.aimX = liveAim.x;
        u.aimY = liveAim.y;
        if (Math.abs(liveAim.x - u.x) > 2) u.facing = liveAim.x >= u.x ? 1 : -1;
      }
      if (sim.time < u.impact) continue;
      u.impact = 0;
      if (pureHeal) {
        const ally = weakestAlly(sim);
        const gain = Math.min(ally.maxHp - ally.hp, u.heal);
        ally.hp = Math.min(ally.maxHp, ally.hp + gain);
        u.aimX = ally.x;
        u.aimY = ally.y;
        sim.troopQueue.push({ type: 'heal', t: sim.time, troopId: u.id, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y, amount: gain });
      } else {
        if (u.heal > 0) {
          // Tiên Nữ Quảng Hàn: vừa đánh xa vừa hồi máu nhẹ cho đồng minh yếu nhất
          const ally = weakestAlly(sim);
          const gain = Math.min(ally.maxHp - ally.hp, u.heal);
          if (gain > 0) {
            ally.hp = Math.min(ally.maxHp, ally.hp + gain);
            sim.troopQueue.push({ type: 'heal', t: sim.time, troopId: u.id, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y, amount: gain });
          }
        }
        const victim = sim.unit(u.target);
        if (victim?.alive) {
          if (def.weakenMs) sim.weakened.set(victim.id, sim.time + def.weakenMs);
          const hitPositions: { x: number; y: number }[] = [];
          for (const e of foes) {
            if (e !== victim && (!def.aoeRadius || Math.hypot(e.x - victim.x, e.y - victim.y) > def.aoeRadius)) continue;
            if (enemies.isRising(sim, e)) continue;
            const { hp, dealt: dmg } = bosses.soak(sim, e, Math.max(1, Math.round((u.atk * 100) / (100 + e.def))));
            e.hp -= hp;
            h.dealt += dmg;
            e.hurtAt = sim.time;
            hitPositions.push({ x: e.x, y: e.y });
            if (!e.hp) combat.kill(sim, e);
          }
          sim.troopQueue.push({
            type: 'impact',
            t: sim.time,
            troopId: u.id,
            kind: u.kind,
            fromX: u.x,
            fromY: u.y,
            x: victim.x,
            y: victim.y,
            facing: u.facing,
            hitPositions,
          });
        }
      }
      continue;
    }

    const wide = 'shiki' in posTarget && posTarget !== h ? sim.wideExtra(posTarget) : 0;
    const dx = posTarget.x + (h.x <= posTarget.x ? -1 : 1) * ((melee ? 50 : 160 + (i % 2) * 52) + wide) - u.x;
    const dy = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, posTarget.y + ((i % 3) - 1) * 46 + (i >= 3 ? 20 : 0))) - u.y;
    const d = Math.hypot(dx, dy);
    if (sim.time >= u.actionEnd && d > 14) {
      const r = Math.min(1, (dt * 0.29) / d);
      u.x = Math.max(24, Math.min(ARENA.width - 24, u.x + dx * r));
      u.y += dy * r;
      u.moving = true;
      if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
    } else if (!pureHeal && Math.abs(posTarget.x - u.x) > 2) {
      u.facing = posTarget.x >= u.x ? 1 : -1;
    }

    if (sim.time >= u.next && distance(posTarget) < (melee ? 113 : 335) + wide) {
      const aim = pureHeal ? weakestAlly(sim) : posTarget;
      const cdMult = moonBuff ? 1 / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus) : 1;
      u.target = posTarget.id;
      u.aimX = aim.x;
      u.aimY = aim.y;
      if (Math.abs(aim.x - u.x) > 2) u.facing = aim.x >= u.x ? 1 : -1;
      u.actionStart = sim.time;
      u.impact = sim.time + def.windupMs;
      u.actionEnd = sim.time + def.actionMs;
      u.next = sim.time + Math.round(def.cooldownMs * cdMult);
      u.moving = false;
    }
  }
}

/**
 * Lính đỡ đòn gần nhất kéo đối thủ thường về phía mình: phải trong `TAUNT_RADIUS` và gần đối thủ hơn
 * mục tiêu nó đang nhắm (tướng hoặc phân thân). Boss luôn nhắm tướng.
 */
export function tauntGuardFor(sim: BattleSim, u: Unit, target: { x: number; y: number }): TroopUnit | null {
  if (enemies.isBoss(u) || taunter(sim, u)) return null;
  const floor = (p: { x: number; y: number }) => Math.hypot(p.x - u.x, (p.y - u.y) * 2);
  const toTarget = sim.dist(u, target);
  let best: TroopUnit | null = null;
  let bd = Infinity;
  for (const g of sim.troops) {
    if (g.hp <= 0 || !troopDef(g.kind).taunt) continue;
    const d = floor(g);
    if (d <= TAUNT_RADIUS && d < toTarget && d < bd) {
      bd = d;
      best = g;
    }
  }
  return best;
}

/** Người đang khiêu khích `u` (tướng hoặc Phó tướng còn sống), null nếu nó được tự chọn mục tiêu. */
export function taunter(sim: BattleSim, u: Unit): Unit | AllyHeroUnit | null {
  if (u.tauntUntil === undefined || sim.time >= u.tauntUntil) return null;
  const by = sim.unit(u.tauntBy!) ?? sim.allyHeroes.find((a) => a.id === u.tauntBy);
  return by?.alive && !('untargetable' in by && by.untargetable) ? by : null;
}

/** Phó tướng còn sống đứng gần kẻ địch `u` hơn mục tiêu nó đang nhắm: quái luôn đánh đối tượng gần nhất. */
export function nearerAlly(sim: BattleSim, u: Unit, target: { x: number; y: number }): AllyHeroUnit | null {
  if (u.team !== 'enemy') return null;
  const by = taunter(sim, u);
  if (by) return 'team' in by ? null : by;
  let best: AllyHeroUnit | null = null;
  let bd = sim.dist(u, target);
  for (const a of sim.allyHeroes) {
    if (!a.alive) continue;
    const d = sim.dist(u, a);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/** Đi tới đứng cạnh Phó tướng, lệch sâu theo mã để cả nhóm không dồn vào một điểm. Trả true khi đã vào tầm. */
export function closeInOn(sim: BattleSim, u: Unit, a: AllyHeroUnit, dt: number): boolean {
  const pad = Math.max(0, (sim.wideHalf(u) ?? 28 * sim.bodySize(u)) - 28);
  const side = u.x >= a.x ? 1 : -1;
  const inReach = Math.abs(a.x - u.x) <= sim.reach(u) + pad + 8 && Math.abs(a.y - u.y) <= ATTACK_DY;
  if (!inReach) {
    if (sim.time < u.rootedUntil) sim.setMoving(u, false);
    else movement.moveTo(sim, u, a.x + side * (Math.max(52, sim.reach(u) - 10) + pad), a.y + ((u.id % 3) - 1) * 20, a, dt);
    return false;
  }
  sim.setMoving(u, false);
  sim.face(u, a.x - u.x, 1);
  return true;
}

/** Quái đánh thường Phó tướng. */
export function enemyStrikeAlly(sim: BattleSim, u: Unit, g: AllyHeroUnit): void {
  const fid = forestIdOf(u.look);
  const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
  const a = sim.beginAction(u, 'enemyPunch', p.duration);
  u.nextAttack = sim.time + enemyAttackGap(sim, u);
  sim.schedule(a.start + p.hitAt, a.token, () => hitAlly(sim, u, g, 1, sim.reach(u) * 1.7));
  enemies.announceShot(sim, u, a.start, a.token, () => (g.alive ? g : null));
}

/** Nhịp nghỉ giữa hai đòn của quái, dài ra khi bị làm chậm. */
export function enemyAttackGap(sim: BattleSim, u: Unit): number {
  let aspdDiv = 1;
  if (sim.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
  if (sim.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
  return (u.attackInterval / aspdDiv) * (0.9 + sim.rand() * 0.3);
}

/** Một đòn của địch trúng Phó tướng nếu còn trong tầm `maxDist`. */
export function hitAlly(sim: BattleSim, u: Unit, g: AllyHeroUnit, mult: number, maxDist = Infinity): void {
  if (!u.alive || !g.alive || sim.dist(u, g) > maxDist) return;
  if (blinded(u, sim.time, () => sim.rand())) {
    sim.allyQueue.push({ type: 'miss', t: sim.time, x: g.x, y: g.y });
    return;
  }
  let raw = u.atk * mult;
  if ((sim.weakened.get(u.id) ?? 0) > sim.time) raw *= WEAKEN_ATK_MULT;
  if (!u.boss) {
    allies.hurtAllyHero(sim, g, raw, u);
    return;
  }
  // Nội tại boss (ấn nguyền, tầng lạnh...) chỉ tính khi đòn thật sự trúng, không tính lúc bị gạt.
  const before = g.hp;
  allies.hurtAllyHero(sim, g, raw * bosses.outgoing(sim, u, { kind: 'ally', u: g }), u);
  if (g.alive && g.hp < before) bosses.landed(sim, u, { kind: 'ally', u: g }, false);
}

/** Đối thủ đi tới đứng cạnh lính đỡ đòn rồi đánh nó. */
export function fightGuard(sim: BattleSim, u: Unit, g: TroopUnit, dt: number): void {
  const side = u.x >= g.x ? 1 : -1;
  const gx = g.x + side * Math.max(48, sim.reach(u) - 10);
  const gy = g.y;
  const inReach = Math.abs(g.x - u.x) <= sim.reach(u) + 8 && Math.abs(g.y - u.y) <= ATTACK_DY;
  if (inReach) {
    sim.setMoving(u, false);
    sim.face(u, g.x - u.x, 1);
    if (sim.time >= u.nextAttack) enemyStrikeGuard(sim, u, g);
  } else movement.moveTo(sim, u, gx, gy, g, dt);
}

export function enemyStrikeGuard(sim: BattleSim, u: Unit, g: TroopUnit): void {
  const fid = forestIdOf(u.look);
  const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
  const a = sim.beginAction(u, 'enemyPunch', p.duration);
  let aspdDiv = 1;
  if (sim.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
  if (sim.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
  u.nextAttack = sim.time + (u.attackInterval / aspdDiv) * (0.9 + sim.rand() * 0.3);
  sim.schedule(a.start + p.hitAt, a.token, () => {
    if (!u.alive || !sim.troops.includes(g)) return;
    if (Math.abs(g.x - u.x) > sim.reach(u) * 1.7 || Math.abs(g.y - u.y) > ATTACK_DY * 2) return;
    let raw = u.atk;
    if ((sim.weakened.get(u.id) ?? 0) > sim.time) raw *= WEAKEN_ATK_MULT;
    hurtTroop(sim, g, raw);
  });
  enemies.announceShot(sim, u, a.start, a.token, () => (g.hp > 0 ? g : null));
}

/**
 * Lính nhận `raw` sát thương, giảm theo phòng thủ riêng. Trả về phần sát thương gốc đã đỡ được.
 * Lính hết máu thì tan biến và rời trận.
 */
export function hurtTroop(sim: BattleSim, g: TroopUnit, raw: number): number {
  if (raw <= 0) return 0;
  const loss = Math.min(g.hp, Math.max(1, Math.round((raw * 100) / (100 + g.def))));
  const blocked = Math.min(raw, Math.ceil((loss * (100 + g.def)) / 100));
  g.hp -= loss;
  g.hurtAt = sim.time;
  if (troopDef(g.kind).taunt) g.blockAt = sim.time;
  const died = g.hp <= 0;
  sim.troopQueue.push({ type: 'block', t: sim.time, troopId: g.id, kind: g.kind, x: g.x, y: g.y, blocked, died });
  if (died) {
    sim.troopQueue.push({ type: 'dissolve', t: sim.time, troopId: g.id, kind: g.kind, x: g.x, y: g.y, facing: g.facing });
    sim.troops.splice(sim.troops.indexOf(g), 1);
    bosses.deathNear(sim, g);
  }
  return blocked;
}

/** Đồng minh cùng phe (không tính phân thân) đang có tỉ lệ máu thấp nhất. */
export function weakestTeammate(sim: BattleSim, u: Unit): Unit | null {
  let best: Unit | null = null;
  for (const o of sim.units) {
    if (!o.alive || o.team !== u.team || o.untargetable) continue;
    if (!best || o.hp / o.maxHp < best.hp / best.maxHp) best = o;
  }
  return best;
}

/** Lính địch hồi máu cho đồng minh yếu nhất cùng phe. */
export function troopHeal(sim: BattleSim, u: Unit, amount: number): void {
  const ally = weakestTeammate(sim, u);
  if (!ally) return;
  const gain = Math.min(ally.maxHp - ally.hp, Math.round(amount));
  if (gain <= 0) return;
  ally.hp += gain;
  sim.emit({ type: 'heroHeal', t: sim.time, unit: ally.id, amount: gain });
}

/**
 * Lính địch: cận chiến đứng vào chỗ quanh mục tiêu như quái thường, đánh xa giữ cự ly gần hết tầm,
 * lính chỉ hồi máu đứng sau và hồi cho đồng minh yếu nhất. Nhịp đòn và lúc chạm theo loại lính.
 */
export function enemyTroopAct(sim: BattleSim, u: Unit, target: Unit, dt: number): void {
  const def = troopDef(u.troopKind!);
  const pureHeal = def.base.heal > 0 && def.base.atk === 0;
  const ally = nearerAlly(sim, u, target);
  if (def.melee) {
    const guard = tauntGuardFor(sim, u, ally ?? target);
    if (guard) {
      fightGuard(sim, u, guard, dt);
      return;
    }
    if (ally) {
      if (closeInOn(sim, u, ally, dt) && sim.time >= u.nextAttack) troopStrike(sim, u, ally, def, false);
      return;
    }
    const slot = movement.slotFor(sim, u, target);
    const inReach = Math.abs(target.x - u.x) <= sim.reachTo(u, target) + 8 && Math.abs(target.y - u.y) <= ATTACK_DY;
    if (inReach && Math.hypot(slot.x - u.x, (slot.y - u.y) * 1.4) < 22) {
      sim.setMoving(u, false);
      sim.face(u, target.x - u.x, 1);
      if (sim.time >= u.nextAttack) troopStrike(sim, u, target, def, false);
    } else movement.moveTo(sim, u, slot.x, slot.y, target, dt);
    return;
  }
  // Đánh xa và hồi máu: đứng phía mình, cách mục tiêu gần hết tầm, mỗi lính một hàng sâu khác nhau.
  const aim = ally ?? target;
  const side = u.x >= aim.x ? 1 : -1;
  const stand = pureHeal ? u.range * 0.8 : u.range - 40;
  const gx = Math.min(ARENA.width - 40, Math.max(40, aim.x + side * stand));
  const gy = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, aim.y + ((u.id % 3) - 1) * 40));
  const inRange = Math.abs(aim.x - u.x) <= u.range + 8 && Math.abs(aim.y - u.y) <= 90;
  if (inRange && Math.abs(gx - u.x) < 60) {
    sim.setMoving(u, false);
    sim.face(u, aim.x - u.x, 1);
    if (sim.time >= u.nextAttack) troopStrike(sim, u, aim, def, pureHeal);
  } else movement.moveTo(sim, u, gx, gy, aim, dt);
}

export function troopStrike(sim: BattleSim, u: Unit, target: Unit | AllyHeroUnit, def: ReturnType<typeof troopDef>, pureHeal: boolean): void {
  const a = sim.beginAction(u, 'enemyPunch', def.actionMs, target.id);
  let aspdDiv = 1;
  if (sim.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
  if (sim.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
  u.nextAttack = sim.time + (u.attackInterval / aspdDiv) * (0.9 + sim.rand() * 0.3);
  const heal = troopStats(u.troopKind!, u.level).heal;
  sim.schedule(a.start + def.windupMs, a.token, () => {
    if (!u.alive) return;
    if (heal > 0) troopHeal(sim, u, heal);
    if (pureHeal) return;
    const t = target;
    if (!t.alive) return;
    if (def.melee && sim.dist(u, t) > sim.reach(u) * 1.7) return;
    const victims = def.aoeRadius
      ? sim.foes(u).filter((o) => o === t || Math.hypot(o.x - t.x, o.y - t.y) <= def.aoeRadius!)
      : 'team' in t
        ? [t]
        : [];
    for (const v of victims) combat.dealDamage(sim, u, v, 1, 'enemy');
    for (const a of sim.allyHeroes) if (a === t || (def.aoeRadius && a.alive && Math.hypot(a.x - t.x, a.y - t.y) <= def.aoeRadius)) hitAlly(sim, u, a, 1);
    if (def.aoeRadius) {
      for (const g of [...sim.troops]) if (Math.hypot(g.x - t.x, g.y - t.y) <= def.aoeRadius) hurtTroop(sim, g, u.atk);
    }
  });
}
