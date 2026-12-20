/** Thức thần của Megumi ở Đấu trường: chọn mục tiêu, đánh, chiêu riêng từng con, Mahoraga và lúc người chơi lái Mahoraga. */
import type { BattleSim } from '../../BattleSim';
import * as megumiArena from './arena';
import * as movement from '../../arena/movement';
import * as troops from '../../arena/troops';
import * as enemies from '../../arena/enemies';
import * as combat from '../../arena/combat';
import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS } from '../../mahoragaFlurry';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_TUNING, SHIKIGAMI } from '../../../config/megumi';
import { mahoragaRegen } from '../../../systems/shikigami';
import { healFactor } from '../../../config/counters';
import { ARENA, type ShikiFxKind, type Unit, type AllyHeroUnit, type ShikiOwner } from '../../arena/types';

/** Hồi máu Mahoraga và máu chảy (Ngọc Khuyển) mỗi bước. */
export function shikiStatusTick(sim: BattleSim, dt: number): void {
  for (const c of sim.ctxs) if (c.hero.alive && c.hero.action?.kind === 'megumiChannel' && !megumiArena.empowerShikis(sim, c.hero, 100)) megumiArena.stopMegumiChannel(sim, c.hero);
  for (const u of sim.units) {
    if (!u.alive) continue;
    if (sim.time < u.empowerUntil) u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * MEGUMI_CHANNEL.regenPerSec * dt * healFactor(u, sim.time, true)) / 1000);
    if (u.shiki === 'mahoraga' && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + mahoragaRegen(dt) * healFactor(u, sim.time, true));
    if (u.bleedUntil > sim.time && sim.time >= u.bleedNext) {
      u.bleedNext = sim.time + 500;
      const src = sim.unit(u.bleedBy);
      if (src && src.alive) combat.dealDamage(sim, src, u, MEGUMI_TUNING.bleed.pctAtkPerSec * 0.5, 'shikiBleed');
    }
  }
}

export function shikiFx(sim: BattleSim, u: Unit, fx: ShikiFxKind, points: { x: number; y: number }[]): void {
  sim.emit({ type: 'shikiFx', t: sim.time, unit: u.id, shiki: u.shiki!, fx, points });
}

/** Bộ não của một thức thần (cả thức thần của Megumi lẫn boss ở Ải Thu Phục). */
export function shikiAct(sim: BattleSim, u: Unit, dt: number): void {
  if (u.action) {
    sim.setMoving(u, false);
    return;
  }
  const id = u.shiki!;
  const d = SHIKIGAMI[id];
  const owner = megumiArena.shikiOwner(sim, u);
  if (u.id === sim.pilotShikiId) {
    pilotShikiAct(sim, u, dt);
    return;
  }
  if (id === 'roundDeer' && owner) {
    deerAct(sim, u, owner, dt);
    return;
  }
  const target = sim.nearest(u);
  if (!target) {
    if (owner && owner.alive && sim.dist(u, owner) > 140) movement.moveTo(sim, u, owner.x - owner.facing * 60, owner.y, owner, dt);
    else sim.setMoving(u, false);
    return;
  }
  if (sim.time >= (u.skillReady.special ?? 0) && shikiSpecial(sim, u, target)) {
    u.skillReady.special = sim.time + d.specialEveryMs;
    return;
  }
  const ally = troops.nearerAlly(sim, u, target);
  if (ally) {
    if (troops.closeInOn(sim, u, ally, dt) && sim.time >= u.nextAttack) shikiStrikeAlly(sim, u, ally);
    return;
  }
  if (sim.dist(u, target) > sim.reachTo(u, target) - 4) {
    if (sim.time < u.rootedUntil) sim.setMoving(u, false);
    else movement.moveToward(sim, u, target, dt);
    return;
  }
  sim.setMoving(u, false);
  sim.face(u, target.x - u.x, 1);
  if (sim.time < u.nextAttack) return;
  if (id === 'mahoraga') mahoragaPunch(sim, u, target);
  else shikiAttack(sim, u, target);
}

export function shikiAttack(sim: BattleSim, u: Unit, target: Unit): void {
  const d = SHIKIGAMI[u.shiki!];
  const a = sim.beginAction(u, 'shikiAttack', d.attackMs, target.id);
  u.nextAttack = sim.time + u.attackInterval / sim.attackSpeed(u);
  sim.schedule(a.start + d.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, u, a);
    if (!tgt) return;
    switch (u.shiki) {
      case 'divineDogs':
        combat.dealDamage(sim, u, tgt, 1, 'shikiBite');
        if (tgt.alive) {
          tgt.bleedUntil = sim.time + MEGUMI_TUNING.bleed.durationMs;
          tgt.bleedBy = u.id;
          if (tgt.bleedNext < sim.time) tgt.bleedNext = sim.time + 500;
        }
        break;
      case 'nue':
        chainLightning(sim, u, tgt, 1, 0);
        break;
      case 'maxElephant': {
        const r = MEGUMI_TUNING.elephant.slamRadius;
        shikiFx(sim, u, 'stomp', [{ x: tgt.x, y: tgt.y }]);
        for (const e of sim.foes(u)) if (Math.hypot(e.x - tgt.x, (e.y - tgt.y) * 1.6) <= r) combat.dealDamage(sim, u, e, 1, 'shikiStomp');
        break;
      }
      default:
        combat.dealDamage(sim, u, tgt, 1, 'shikiHit');
    }
  });
}

/** Sét lan của Nue: trúng mục tiêu rồi nhảy sang địch gần nhất chưa trúng. */
export function chainLightning(sim: BattleSim, u: Unit, first: Unit, mult: number, stunMs: number): void {
  const c = MEGUMI_TUNING.chain;
  const hit = new Set<number>();
  const pts = [{ x: u.x, y: u.y - 120 }];
  let cur: Unit | undefined = first;
  let m = mult;
  for (let k = 0; k <= c.jumps && cur; k++) {
    hit.add(cur.id);
    pts.push({ x: cur.x, y: cur.y - 60 });
    combat.dealDamage(sim, u, cur, m, 'shikiBolt');
    if (stunMs > 0 && cur.alive && !enemies.isBoss(cur)) cur.stunnedUntil = Math.max(cur.stunnedUntil, sim.time + stunMs);
    m *= c.falloff;
    const from: Unit = cur;
    cur = sim.foes(u)
      .filter((e) => !hit.has(e.id) && sim.dist(from, e) <= c.radius)
      .sort((a, b) => sim.dist(from, a) - sim.dist(from, b))[0];
  }
  shikiFx(sim, u, 'chain', pts);
}

/** Chiêu riêng tự tung khi hồi xong. Trả về false nếu chưa có lý do dùng (giữ lại). */
export function shikiSpecial(sim: BattleSim, u: Unit, target: Unit): boolean {
  const id = u.shiki!;
  const d = SHIKIGAMI[id];
  const dist = sim.dist(u, target);
  if (id === 'divineDogs') {
    const a = sim.beginAction(u, 'shikiSpecial', 700);
    sim.schedule(a.start + 350, a.token, () => {
      shikiFx(sim, u, 'howl', [{ x: u.x, y: u.y }]);
      for (const o of sim.units) if (o.alive && o.shiki && o.team === u.team && o.ownerId === u.ownerId) o.buffUntil = Math.max(o.buffUntil, sim.time + 4000);
    });
    return true;
  }
  if (id === 'toad') {
    if (dist > 340) return false;
    const t = MEGUMI_TUNING.toadPull;
    sim.face(u, target.x - u.x, 1);
    const a = sim.beginAction(u, 'shikiSpecial', 760, target.id);
    sim.schedule(a.start + 300, a.token, () => {
      if (!target.alive) return;
      shikiFx(sim, u, 'tongue', [{ x: u.x + u.facing * 30, y: u.y - 50 }, { x: target.x, y: target.y - 50 }]);
      combat.dealDamage(sim, u, target, 1.2, 'shikiTongue');
      if (!target.alive) return;
      if (!enemies.isBoss(target)) {
        const side = Math.sign(target.x - u.x) || u.facing;
        const gap = Math.max(70, Math.abs(target.x - u.x) - t.distance);
        target.x = Math.min(ARENA.width - movement.edge(target), Math.max(movement.edge(target), u.x + side * gap));
      }
      target.rootedUntil = Math.max(target.rootedUntil, sim.time + t.rootMs);
    });
    sim.schedule(a.start + 620, a.token, () => {
      shikiFx(sim, u, 'wave', [{ x: u.x, y: u.y }]);
      for (const e of sim.foes(u)) {
        if (sim.dist(u, e) > t.waveRadius) continue;
        combat.dealDamage(sim, u, e, 0.8, 'shikiWave');
        if (e.alive && !enemies.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
    return true;
  }
  if (id === 'nue') {
    if (dist > 420) return false;
    sim.face(u, target.x - u.x, 1);
    const a = sim.beginAction(u, 'shikiSpecial', 720, target.id);
    sim.schedule(a.start + 380, a.token, () => {
      if (!target.alive) return;
      chainLightning(sim, u, target, 1.8, MEGUMI_TUNING.chain.stunMs);
    });
    return true;
  }
  if (id === 'maxElephant') {
    if (dist > 380) return false;
    const t = MEGUMI_TUNING.elephant;
    sim.face(u, target.x - u.x, 1);
    const dir = u.facing;
    const a = sim.beginAction(u, 'shikiSpecial', 1000, target.id);
    sim.schedule(a.start + 500, a.token, () => {
      shikiFx(sim, u, 'water', [{ x: u.x + dir * 60, y: u.y - 60 }, { x: u.x + dir * 380, y: u.y - 60 }]);
      for (const e of sim.foes(u)) {
        const fwd = (e.x - u.x) * dir;
        if (fwd < -10 || fwd > 380 || Math.abs(e.y - u.y) > 70) continue;
        combat.dealDamage(sim, u, e, t.waveMult, 'shikiWater');
        if (e.alive && !enemies.isBoss(e)) e.x = Math.min(ARENA.width - movement.edge(e), Math.max(movement.edge(e), e.x + dir * t.knockback));
      }
    });
    return true;
  }
  if (id === 'mahoraga') return mahoragaSkill(sim, u, target);
  if (id === 'roundDeer') {
    // Viên Lộc làm boss (không có chủ): tự hồi máu khi yếu.
    if (u.hp > u.maxHp * 0.85) return false;
    const a = sim.beginAction(u, 'shikiSpecial', 900);
    sim.schedule(a.start + 450, a.token, () => {
      const heal = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * MEGUMI_TUNING.deer.waveHealPct));
      u.hp += heal;
      cleanse(sim, u);
      shikiFx(sim, u, 'heal', [{ x: u.x, y: u.y }]);
      if (heal > 0) sim.emit({ type: 'heroHeal', t: sim.time, unit: u.id, amount: heal });
    });
    return true;
  }
  void d;
  return false;
}

/** Viên Lộc: đứng sau, hồi máu và giải hiệu ứng xấu cho đồng đội yếu nhất; sóng hồi máu khi hồi xong. */
export function deerAct(sim: BattleSim, u: Unit, owner: ShikiOwner | undefined, dt: number): void {
  const allies: ShikiOwner[] = sim.units.filter((o) => o.alive && o.team === u.team && !o.untargetable && (o === owner || (o.shiki && o.ownerId === u.ownerId)));
  if (owner?.alive && !('team' in owner)) allies.push(owner);
  const healed = (o: ShikiOwner, amount: number) => {
    if (amount <= 0) return;
    if ('team' in o) sim.emit({ type: 'heroHeal', t: sim.time, unit: o.id, amount });
    else sim.allyQueue.push({ type: 'heal', t: sim.time, x: o.x, y: o.y, amount });
  };
  const hurt = allies.filter((o) => o.hp < o.maxHp * 0.95).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const t = MEGUMI_TUNING.deer;
  const base = owner ? owner.maxHp : u.maxHp;
  if (sim.time >= (u.skillReady.special ?? 0) && allies.filter((o) => o.hp < o.maxHp * 0.8).length >= 2) {
    u.skillReady.special = sim.time + SHIKIGAMI.roundDeer.specialEveryMs;
    const a = sim.beginAction(u, 'shikiSpecial', 900);
    sim.schedule(a.start + 450, a.token, () => {
      shikiFx(sim, u, 'heal', [{ x: u.x, y: u.y }]);
      for (const o of allies) {
        if (!o.alive || sim.dist(u, o) > t.waveRadius * 2) continue;
        const heal = Math.min(o.maxHp - o.hp, Math.round(o.maxHp * t.waveHealPct));
        o.hp += heal;
        if ('team' in o) cleanse(sim, o);
        healed(o, heal);
      }
    });
    return;
  }
  if (hurt) {
    if (sim.dist(u, hurt) > u.range) {
      movement.moveTo(sim, u, hurt.x + (u.x <= hurt.x ? -1 : 1) * (u.range * 0.6), hurt.y, hurt, dt);
      return;
    }
    sim.setMoving(u, false);
    sim.face(u, hurt.x - u.x, 1);
    if (sim.time < u.nextAttack) return;
    const a = sim.beginAction(u, 'shikiAttack', SHIKIGAMI.roundDeer.attackMs, hurt.id);
    u.nextAttack = sim.time + u.attackInterval / sim.attackSpeed(u);
    sim.schedule(a.start + SHIKIGAMI.roundDeer.hitAt, a.token, () => {
      if (!hurt.alive) return;
      const heal = Math.min(hurt.maxHp - hurt.hp, Math.round(base * t.healPctOfMegumi));
      hurt.hp += heal;
      if ('team' in hurt) cleanse(sim, hurt);
      shikiFx(sim, u, 'heal', [{ x: hurt.x, y: hurt.y }]);
      healed(hurt, heal);
    });
    return;
  }
  // Không ai cần hồi: đứng sau lưng Megumi.
  if (owner && owner.alive) {
    const gx = owner.x - owner.facing * 90;
    if (Math.hypot(gx - u.x, owner.y - u.y) > 30) movement.moveTo(sim, u, gx, owner.y, owner, dt);
    else sim.setMoving(u, false);
  } else sim.setMoving(u, false);
}

export function cleanse(sim: BattleSim, o: Unit): void {
  o.stunnedUntil = Math.min(o.stunnedUntil, sim.time);
  o.rootedUntil = Math.min(o.rootedUntil, sim.time);
  o.slowedUntil = Math.min(o.slowedUntil, sim.time);
  o.burnUntil = Math.min(o.burnUntil, sim.time);
  o.bleedUntil = Math.min(o.bleedUntil, sim.time);
}

/** Mahoraga đấm chuỗi 3 đòn: tay phải gồng ra sau, tay trái, rồi đấm liên hoàn luân phiên hai tay. */
export function mahoragaPunch(sim: BattleSim, u: Unit, target: Unit): void {
  const d = SHIKIGAMI.mahoraga;
  const c = MEGUMI_TUNING.mahoragaCombo;
  const step = u.basicSwings % 3;
  u.basicSwings++;
  if (step < 2) {
    const a = sim.beginAction(u, 'shikiPunch', d.attackMs, target.id, step === 0 ? 'R' : 'L');
    u.nextAttack = sim.time + u.attackInterval / sim.attackSpeed(u);
    sim.schedule(a.start + d.hitAt, a.token, () => {
      const tgt = combat.resolveTarget(sim, u, a);
      if (tgt) combat.dealDamage(sim, u, tgt, c.punchMult, 'mahoragaPunch', step === 0 ? 'R' : 'L');
    });
    return;
  }
  const dur = MAHORAGA_FLURRY_MS;
  const a = sim.beginAction(u, 'shikiFlurry', dur, target.id);
  u.nextAttack = sim.time + dur + u.attackInterval / sim.attackSpeed(u);
  MAHORAGA_FLURRY.forEach((hit, k) => {
    sim.schedule(a.start + hit.at, a.token, () => {
      const tgt = combat.resolveTarget(sim, u, a);
      if (tgt) combat.dealDamage(sim, u, tgt, c.flurryMult, 'mahoragaFlurry', hit.hand, k);
    });
  });
}

/**
 * Mahoraga tự đánh: thử lần lượt ba chiêu (lao húc, dậm đất, đấm phán xét), chiêu nào hồi xong và hợp khoảng cách
 * thì dùng. Khi người chơi điều khiển thì không qua đây mà bấm từng chiêu (`requestMahoragaSkill`).
 */
export function mahoragaSkill(sim: BattleSim, u: Unit, target: Unit): boolean {
  const start = (u.skillReady.cycle ?? 0) % 3;
  const dist = sim.dist(u, target);
  for (let k = 0; k < 3; k++) {
    const slot = (((start + k) % 3) + 1) as 1 | 2 | 3;
    if (!mahoragaReady(sim, u, slot)) continue;
    const c = MAHORAGA_SKILLS;
    const fits = slot === 1 ? dist >= 120 && dist <= c.rush.maxDist : slot === 2 ? dist <= c.slam.radius + 10 : dist <= sim.reachTo(u, target) + 30;
    if (!fits) continue;
    castMahoraga(sim, u, slot, target);
    u.skillReady.cycle = slot;
    return true;
  }
  return false;
}

export function mahoragaReady(sim: BattleSim, u: Unit, slot: 1 | 2 | 3): boolean {
  return sim.time >= (u.skillReady[`m${slot}`] ?? 0);
}

/** Tung một chiêu của Mahoraga. `target` có thể null (người chơi bấm khi chưa có ai gần): chiêu vẫn ra. */
export function castMahoraga(sim: BattleSim, u: Unit, slot: 1 | 2 | 3, target: Unit | null): void {
  const c = MAHORAGA_SKILLS;
  if (slot === 1) {
    const t = c.rush;
    u.skillReady.m1 = sim.time + t.cooldown;
    const inRange = target && sim.dist(u, target) <= t.maxDist ? target : null;
    const side = inRange ? Math.sign(inRange.x - u.x) || u.facing : u.facing;
    sim.face(u, side, 0);
    const a = sim.beginAction(u, 'mahoRush', 760, inRange?.id);
    const fromX = u.x;
    const fromY = u.y;
    // Gồng thấp người (0..300 ms), lao đi trong 160 ms (8 bước), húc trúng ở 460 ms.
    let toX = u.x;
    let toY = u.y;
    sim.schedule(a.start + 300, a.token, () => {
      const goal = inRange && inRange.alive ? inRange : null;
      toX = Math.min(ARENA.width - 40, Math.max(40, goal ? goal.x - side * Math.max(70, sim.bodyGap(u, goal)) : u.x + side * t.freeDist));
      toY = goal ? goal.y : u.y;
      shikiFx(sim, u, 'rush', [{ x: fromX, y: fromY }, { x: toX, y: toY }]);
    });
    for (let i = 1; i <= 8; i++) {
      sim.schedule(a.start + 300 + i * 20, a.token, () => {
        u.x = fromX + (toX - fromX) * (i / 8);
        u.y = fromY + (toY - fromY) * (i / 8);
      });
    }
    sim.schedule(a.start + 460, a.token, () => {
      const goal = inRange && inRange.alive && sim.dist(u, inRange) < Math.max(160, sim.bodyGap(u, inRange) + 60) ? inRange : null;
      // Húc trúng mục tiêu, hoặc mọi địch quanh điểm dừng khi lao vào khoảng trống.
      const hits = goal ? [goal] : sim.foes(u).filter((e) => Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) <= 100);
      for (const e of hits) {
        combat.dealDamage(sim, u, e, t.mult, 'mahoragaRush');
        if (e.alive && !enemies.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
  } else if (slot === 2) {
    const t = c.slam;
    u.skillReady.m2 = sim.time + t.cooldown;
    if (target) sim.face(u, target.x - u.x, 1);
    const a = sim.beginAction(u, 'mahoSlam', 960, target?.id);
    sim.schedule(a.start + 560, a.token, () => {
      shikiFx(sim, u, 'slam', [{ x: u.x + u.facing * 50, y: u.y }]);
      for (const e of sim.foes(u)) {
        if (Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) > t.radius) continue;
        combat.dealDamage(sim, u, e, t.mult, 'mahoragaSlam');
        if (e.alive && !enemies.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
  } else {
    const t = c.judgement;
    u.skillReady.m3 = sim.time + t.cooldown;
    if (target) sim.face(u, target.x - u.x, 1);
    const a = sim.beginAction(u, 'mahoJudge', 1150, target?.id);
    shikiFx(sim, u, 'charge', [{ x: u.x, y: u.y }]);
    sim.schedule(a.start + 720, a.token, () => {
      const tgt = combat.resolveTarget(sim, u, a);
      if (!tgt) {
        shikiFx(sim, u, 'judgement', [{ x: u.x + u.facing * 80, y: u.y }]);
        return;
      }
      shikiFx(sim, u, 'judgement', [{ x: tgt.x, y: tgt.y }]);
      combat.dealDamage(sim, u, tgt, t.mult, 'mahoragaJudgement');
    });
  }
}

/** Mahoraga theo tay người chơi: di chuyển bằng phím hoặc chạm sân, tự đấm khi đứng yên cạnh địch. */
export function pilotShikiAct(sim: BattleSim, u: Unit, dt: number): void {
  if (sim.pilotPending) {
    const slot = sim.pilotPending;
    sim.pilotPending = null;
    if (mahoragaReady(sim, u, slot)) {
      castMahoraga(sim, u, slot, pilotTarget(sim, u));
      return;
    }
  }
  const rooted = sim.time < u.rootedUntil;
  const hasVec = Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05;
  const spd = (movement.effectiveMoveSpeed(sim, u) * 1.12 * dt) / 1000;
  const edge = movement.edge(u);
  if (hasVec && !rooted) {
    const len = Math.hypot(sim.moveVec.x, sim.moveVec.y) || 1;
    u.x = Math.min(ARENA.width - edge, Math.max(edge, u.x + (sim.moveVec.x / len) * spd));
    u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y + (sim.moveVec.y / len) * spd * 0.85));
    sim.face(u, sim.moveVec.x, 0.08);
    sim.setMoving(u, true);
    sim.holdUntil = sim.time + 1500;
    return;
  }
  if (sim.moveOrder && !rooted) {
    const dx = sim.moveOrder.x - u.x;
    const dy = sim.moveOrder.y - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      const r = Math.min(1, spd / dist);
      u.x += dx * r;
      u.y += dy * r;
      sim.face(u, dx, 1.5);
      sim.setMoving(u, true);
      sim.holdUntil = sim.time + 1500;
      return;
    }
    sim.moveOrder = null;
    sim.holdUntil = sim.time + 1500;
  }
  if (sim.autoSkill && sim.time >= (u.skillReady.special ?? 0)) {
    const t = pilotTarget(sim, u);
    if (t && mahoragaSkill(sim, u, t)) {
      u.skillReady.special = sim.time + SHIKIGAMI.mahoraga.specialEveryMs;
      return;
    }
  }
  const target = pilotTarget(sim, u);
  if (!target) {
    sim.setMoving(u, false);
    return;
  }
  if (sim.dist(u, target) > sim.reachTo(u, target) - 4) {
    // Vừa tự đi tới chỗ khác thì đứng yên chờ, hết lúc đó mới tự lao vào địch gần nhất (giống tướng).
    if (rooted || (sim.time < sim.holdUntil && sim.focusTargetId === null)) sim.setMoving(u, false);
    else movement.moveToward(sim, u, target, dt);
    return;
  }
  sim.setMoving(u, false);
  sim.face(u, target.x - u.x, 1);
  if (sim.time >= u.nextAttack) mahoragaPunch(sim, u, target);
}

/** Mục tiêu của Mahoraga đang điều khiển: địch người chơi chạm chọn, không thì địch gần nhất. */
export function pilotTarget(sim: BattleSim, u: Unit): Unit | null {
  if (sim.focusTargetId !== null) {
    const f = sim.unit(sim.focusTargetId);
    if (f && f.alive && f.team !== u.team && !f.untargetable) return f;
  }
  return sim.nearest(u);
}

/** Thức thần phe địch (boss Ải Thu Phục hoặc của Megumi địch) đánh thường Phó tướng. */
export function shikiStrikeAlly(sim: BattleSim, u: Unit, g: AllyHeroUnit): void {
  const d = SHIKIGAMI[u.shiki!];
  const far = sim.reach(u) * 1.7 + sim.wideExtra(u);
  const gap = u.attackInterval / sim.attackSpeed(u);
  if (u.shiki !== 'mahoraga') {
    const a = sim.beginAction(u, 'shikiAttack', d.attackMs);
    u.nextAttack = sim.time + gap;
    sim.schedule(a.start + d.hitAt, a.token, () => troops.hitAlly(sim, u, g, 1, far));
    return;
  }
  const c = MEGUMI_TUNING.mahoragaCombo;
  const step = u.basicSwings++ % 3;
  if (step < 2) {
    const a = sim.beginAction(u, 'shikiPunch', d.attackMs, undefined, step === 0 ? 'R' : 'L');
    u.nextAttack = sim.time + gap;
    sim.schedule(a.start + d.hitAt, a.token, () => troops.hitAlly(sim, u, g, c.punchMult, far));
    return;
  }
  const a = sim.beginAction(u, 'shikiFlurry', MAHORAGA_FLURRY_MS);
  u.nextAttack = sim.time + MAHORAGA_FLURRY_MS + gap;
  for (const hit of MAHORAGA_FLURRY) sim.schedule(a.start + hit.at, a.token, () => troops.hitAlly(sim, u, g, c.flurryMult, far));
}
