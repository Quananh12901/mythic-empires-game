/** Thức thần của Megumi trên sân Bảo vệ thành và Công thành: chọn mục tiêu, đánh, chiêu riêng từng con, Mahoraga và lúc người chơi lái Mahoraga. */
import type { DefenseSim } from '../../DefenseSim';
import * as megumiDef from './defense';
import * as guards from '../../defense/guards';
import * as laneMode from '../../defense/lane';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS } from '../../mahoragaFlurry';
import { CHUCUOI_TUNING } from '../../../config/chucuoi';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, MEGUMI_TUNING, SHIKIGAMI } from '../../../config/megumi';
import { mahoragaRegen } from '../../../systems/shikigami';
import type { AllyHeroUnit, ShikiFxKind } from '../../BattleSim';
import { COMMANDER, SIEGE_FIELD, WAR_ORDER_TUNING } from '../../../config/defense';
import { healFactor } from '../../../config/counters';
import {
  DEFENSE_SHIKI_SIZE,
  BASTION_TARGET,
  ENEMY_CASTLE_TARGET,
  SHIKI_KIND,
  type DefenseUnit,
  type ShikiBrain,
  type GuardFoe,
} from '../../defense/types';

export function beginShikiAction(sim: DefenseSim, u: DefenseUnit, kind: string, duration: number, targetId = -1, hand?: 'L' | 'R'): NonNullable<ShikiBrain['action']> {
  const b = u.shiki!;
  if (b.action) sim.cancelToken(b.action.token);
  const a = { kind, start: sim.time, end: sim.time + duration, token: ++sim.tokenSeq, targetId, hand };
  b.action = a;
  u.actionStart = a.start;
  u.actionEnd = a.end;
  u.moving = false;
  return a;
}

export function shikiFx(sim: DefenseSim, u: DefenseUnit, fx: ShikiFxKind, points: { x: number; y: number }[]): void {
  sim.events.push({ type: 'shikiFx', t: sim.time, unit: u.id, shiki: u.shiki!.id, fx, points });
}

/** Đối thủ của một thức thần: quái và quân địch, hoặc quân ta (kể cả Phó tướng) khi là thức thần phe địch. */
export function shikiFoes(sim: DefenseSim, u: DefenseUnit): GuardFoe[] {
  return u.side === 'enemy' ? guards.guardFoes(sim) : sim.enemies();
}

/** Bước về phía (x, y), vòng qua vật cản nếu sân có. */
function stepTo(sim: DefenseSim, u: DefenseUnit, x: number, y: number, speed: number, dt: number): void {
  const p = sim.shikiWay(u, x, y);
  laneMode.stepToward(sim, u, p.x, p.y, speed, dt);
}

export function shikiSpeed(sim: DefenseSim, u: DefenseUnit): number {
  return u.speed * (sim.time < u.shiki!.empowerUntil ? 1 + MEGUMI_CHANNEL.move : 1);
}

export function shikiAtk(sim: DefenseSim, u: DefenseUnit): number {
  return u.atk * (u.shiki && sim.time < u.shiki.empowerUntil ? 1 + MEGUMI_CHANNEL.dmg : 1);
}

/**
 * Phần thân thức thần rộng hơn người thường (px ở sân này). Cả thức thần lẫn kẻ đánh nó cộng phần này vào tầm,
 * nên hai bên dừng lại xa hơn và hình không đè lên nhau. Đơn vị thường: 0.
 */
export function shikiPad(u: DefenseUnit): number {
  return u.shiki ? Math.max(0, SHIKIGAMI[u.shiki.id].body * DEFENSE_SHIKI_SIZE - 29) : 0;
}

export function shikiAspd(sim: DefenseSim, u: DefenseUnit): number {
  let aspd = 1;
  if (sim.time < u.shiki!.buffUntil) aspd += MEGUMI_SKILLS.command.aspd;
  if (sim.time < u.shiki!.empowerUntil) aspd += MEGUMI_CHANNEL.aspd;
  if (u.side === 'enemy' ? sim.isFoeMoonActive() : sim.isMoonDomainActive()) aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
  if (u.side === 'ally' && sim.isWarDrumActive()) aspd += WAR_ORDER_TUNING.drum.aspdBonus;
  return aspd;
}

/** Đòn của thức thần lên một đối thủ (hiện số sát thương như đòn tướng). */
export function shikiDamage(sim: DefenseSim, u: DefenseUnit, tgt: GuardFoe, mult: number): number {
  if (!tgt.alive || mult <= 0) return 0;
  const dealt = guards.hurtGuardFoe(sim, tgt, shikiAtk(sim, u) * mult, u);
  sim.events.push({
    type: 'hit',
    t: sim.time,
    attacker: u.id,
    target: tgt.id,
    damage: dealt,
    fromX: u.x,
    fromY: u.y,
    x: tgt.x,
    y: tgt.y,
    kind: SHIKI_KIND,
    hits: [{ x: tgt.x, y: tgt.y }],
  });
  return dealt;
}

export function healShiki(sim: DefenseSim, from: DefenseUnit | AllyHeroUnit, o: DefenseUnit | AllyHeroUnit, amount: number): void {
  if (!o.alive || amount <= 0) return;
  if (!('kind' in o)) {
    // Megumi phó tướng không nằm trong danh sách đơn vị: báo hồi máu qua hàng đợi của Phó tướng.
    const gain = Math.min(o.maxHp - o.hp, Math.round(amount));
    if (gain <= 0) return;
    o.hp += gain;
    sim.allyQueue.push({ type: 'heal', t: sim.time, x: o.x, y: o.y, amount: gain });
    return;
  }
  if (o === sim.commander) {
    cmd.healCommander(sim, amount);
    return;
  }
  const real = Math.min(o.maxHp - o.hp, Math.round(amount));
  if (real <= 0) return;
  o.hp += real;
  // Máu thức thần có phần lẻ (Trấn Bóng hồi theo từng bước) nên số hiện ra làm tròn.
  sim.events.push({ type: 'heal', t: sim.time, unit: from.id, target: o.id, amount: Math.max(1, Math.round(real)), fromX: from.x, fromY: from.y, x: o.x, y: o.y });
}

export function cleanseUnit(sim: DefenseSim, o: DefenseUnit | AllyHeroUnit): void {
  if (!('kind' in o)) return;
  o.stunnedUntil = Math.min(o.stunnedUntil, sim.time);
  o.slowedUntil = Math.min(o.slowedUntil, sim.time);
  o.burnUntil = Math.min(o.burnUntil, sim.time);
  if (o.rootedUntil !== undefined) o.rootedUntil = Math.min(o.rootedUntil, sim.time);
  if (o.bleedUntil !== undefined) o.bleedUntil = Math.min(o.bleedUntil, sim.time);
}

/** Mỗi bước: máu chảy (Ngọc Khuyển), hồi máu Mahoraga và bộ não từng thức thần. */
export function tickShiki(sim: DefenseSim, dt: number): void {
  for (const u of sim.units) {
    if (!u.alive) continue;
    if (u.bleedUntil !== undefined && u.bleedUntil > sim.time && sim.time >= (u.bleedNext ?? 0)) {
      u.bleedNext = sim.time + 500;
      const src = sim.unit(u.bleedBy ?? -1);
      if (src && src.alive) shikiDamage(sim, src, u, MEGUMI_TUNING.bleed.pctAtkPerSec * 0.5);
      if (!u.alive) continue;
    }
    if (!u.shiki) continue;
    // Hồi máu cố định của Mahoraga theo tỉ lệ máu tướng ở sân này (tướng thống lĩnh có COMMANDER.hpMult máu so với Đấu trường).
    const regen = healFactor(u, sim.time, true);
    if (sim.time < u.shiki.empowerUntil) u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * MEGUMI_CHANNEL.regenPerSec * dt * regen) / 1000);
    if (u.shiki.id === 'mahoraga' && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + mahoragaRegen(dt) * COMMANDER.hpMult * regen);
    const was = u.moving;
    u.moving = false;
    sim.lookFrom(u);
    shikiAct(sim, u, dt);
    if (u.moving && !was) u.shiki.moveSince = sim.time;
  }
}

/** Quái thức thần được đuổi: theo giới hạn đuổi của tướng (Bảo vệ thành), quanh Megumi (Công thành) hoặc trước tường. */
export function shikiTarget(sim: DefenseSim, u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined): GuardFoe | null {
  let pool = sim.shikiPrey(u, shikiFoes(sim, u));
  const holding = holdsHome(sim, u);
  if (sim.mode === 'siege') {
    const wall = sim.siegeWallX();
    pool = pool.filter((e) => e.x <= wall + u.range);
  } else if (sim.lane && holding) {
    // Megumi giữ thành: thức thần không cần ở quanh Megumi, đi đánh khắp đường.
  } else if (sim.lane) {
    const ox = owner?.alive ? owner.x : u.x;
    pool = pool.filter((e) => Math.abs(e.x - ox) <= 520 || sim.sdist(u, e) <= u.range + 60);
  } else {
    const limit = sim.commanderReachX() + 180;
    pool = pool.filter((e) => e.x <= limit);
  }
  if (holding) {
    // Giữ thành: có tướng địch trong tầm đuổi thì nhắm tướng trước.
    const heroes = pool.filter(isFoeHero);
    if (heroes.length) return combat.nearest(u, heroes) ?? null;
  }
  return combat.nearest(u, pool) ?? null;
}

/** Thức thần phe mình khi Megumi (tướng thống lĩnh) đang giữ thành. */
function holdsHome(sim: DefenseSim, u: DefenseUnit): boolean {
  return u.side === 'ally' && sim.megumiHolding();
}

/** Kẻ địch là tướng: tướng trấn thủ, tướng phe địch ở Công Thành Chiến hoặc Phó tướng địch. */
function isFoeHero(e: GuardFoe): boolean {
  if (!('kind' in e)) return true;
  return !!e.guard || !!e.hero || e.look.startsWith('hero:');
}

/** Công trình địch thức thần đánh khi hết quái và Megumi đã tới gần (Công thành, Công Thành Chiến). */
export function shikiStructure(sim: DefenseSim, u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined): { id: number; x: number; inReach: boolean } | null {
  if (u.side === 'enemy') return null;
  // Giữ thành: thức thần tự đi phá công trình, không chờ Megumi tới gần.
  const ox = holdsHome(sim, u) ? Infinity : owner?.alive ? owner.x : u.x;
  if (sim.lane) {
    const s = laneMode.laneStructure(sim);
    if (!s || s.x - ox > 420) return null;
    return { ...s, inReach: !!laneMode.laneStructureInReach(sim, u.x, u.range) };
  }
  if (sim.mode === 'siege') {
    const id = sim.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
    const x = sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX;
    if (x - ox > 420) return null;
    return { id, x, inReach: x - u.x <= u.range + 14 };
  }
  return null;
}

/** Bộ não một thức thần. */
export function shikiAct(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  const b = u.shiki!;
  if (b.action && sim.time >= b.action.end) b.action = null;
  if (b.action || sim.time < u.stunnedUntil) return;
  if (u.id === sim.pilotShikiId) {
    pilotShikiAct(sim, u, dt);
    return;
  }
  const owner = megumiDef.megumiBody(sim, u.side);
  const d = SHIKIGAMI[b.id];
  if (b.id === 'roundDeer') {
    deerAct(sim, u, owner, dt);
    return;
  }
  const target = shikiTarget(sim, u, owner);
  if (!target) {
    const s = shikiStructure(sim, u, owner);
    if (s) {
      u.facing = s.x >= u.x ? 1 : -1;
      if (!s.inReach) {
        stepTo(sim, u, s.x - Math.min(u.range * 0.8, u.range - 8), u.y, shikiSpeed(sim, u), dt);
        return;
      }
      if (sim.time < b.nextAttack) return;
      const mahoraga = b.id === 'mahoraga';
      const step = b.swings++ % 2;
      const a = beginShikiAction(sim, u, mahoraga ? 'shikiPunch' : 'shikiAttack', d.attackMs, -1, mahoraga ? (step ? 'L' : 'R') : undefined);
      b.nextAttack = sim.time + b.attackInterval / shikiAspd(sim, u);
      sim.schedule(d.hitAt, a.token, () => {
        if (u.alive) siegeMode.damageEnemyStructure(sim, s.id, shikiAtk(sim, u), u);
      });
      return;
    }
    if (owner && owner.alive && sim.sdist(u, owner) > 140) stepTo(sim, u, owner.x + owner.facing * 60, owner.y, shikiSpeed(sim, u), dt);
    return;
  }
  if (sim.time >= b.specialAt && shikiSpecial(sim, u, target)) {
    b.specialAt = sim.time + d.specialEveryMs;
    return;
  }
  if (sim.sdist(u, target) > u.range + shikiPad(u) - 4) {
    const side = Math.sign(u.x - target.x) || -1;
    stepTo(sim, u, target.x + side * (Math.min(u.range * 0.8, u.range - 8) + shikiPad(u)), target.y, shikiSpeed(sim, u), dt);
    return;
  }
  if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
  if (sim.time < b.nextAttack) return;
  if (b.id === 'mahoraga') mahoragaPunch(sim, u, target);
  else shikiAttack(sim, u, target);
}

export function shikiAttack(sim: DefenseSim, u: DefenseUnit, target: GuardFoe): void {
  const b = u.shiki!;
  const d = SHIKIGAMI[b.id];
  const a = beginShikiAction(sim, u, 'shikiAttack', d.attackMs, target.id);
  b.nextAttack = sim.time + b.attackInterval / shikiAspd(sim, u);
  sim.schedule(d.hitAt, a.token, () => {
    if (!u.alive || !target.alive) return;
    switch (b.id) {
      case 'divineDogs':
        shikiDamage(sim, u, target, 1);
        if (target.alive && 'kind' in target) {
          target.bleedUntil = sim.time + MEGUMI_TUNING.bleed.durationMs;
          target.bleedBy = u.id;
          if ((target.bleedNext ?? 0) < sim.time) target.bleedNext = sim.time + 500;
        }
        break;
      case 'nue':
        chainLightning(sim, u, target, 1, 0);
        break;
      case 'maxElephant': {
        const r = MEGUMI_TUNING.elephant.slamRadius;
        shikiFx(sim, u, 'stomp', [{ x: target.x, y: target.y }]);
        for (const e of shikiFoes(sim, u)) if (Math.hypot(e.x - target.x, (e.y - target.y) * 1.6) <= r) shikiDamage(sim, u, e, 1);
        break;
      }
      default:
        shikiDamage(sim, u, target, 1);
    }
  });
}

/** Sét lan của Nue: trúng mục tiêu rồi nhảy sang quái gần nhất chưa trúng. */
export function chainLightning(sim: DefenseSim, u: DefenseUnit, first: GuardFoe, mult: number, stunMs: number): void {
  const cfg = MEGUMI_TUNING.chain;
  const hit = new Set<number>();
  const pts = [{ x: u.x, y: u.y - 120 }];
  let cur: GuardFoe | undefined = first;
  let m = mult;
  for (let k = 0; k <= cfg.jumps && cur; k++) {
    hit.add(cur.id);
    pts.push({ x: cur.x, y: cur.y - 60 });
    shikiDamage(sim, u, cur, m);
    if (stunMs > 0 && sim.controllable(cur)) cur.stunnedUntil = Math.max(cur.stunnedUntil, sim.time + stunMs);
    m *= cfg.falloff;
    const from: GuardFoe = cur;
    cur = shikiFoes(sim, u)
      .filter((e) => !hit.has(e.id) && sim.sdist(from, e) <= cfg.radius)
      .sort((a, b) => sim.sdist(from, a) - sim.sdist(from, b))[0];
  }
  shikiFx(sim, u, 'chain', pts);
}

/** Chiêu riêng tự tung khi hồi xong. Trả về false nếu chưa có lý do dùng (giữ lại). */
export function shikiSpecial(sim: DefenseSim, u: DefenseUnit, target: GuardFoe): boolean {
  const b = u.shiki!;
  const dist = sim.sdist(u, target);
  const face = () => {
    if (Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
  };
  if (b.id === 'divineDogs') {
    const a = beginShikiAction(sim, u, 'shikiSpecial', 700);
    sim.schedule(350, a.token, () => {
      shikiFx(sim, u, 'howl', [{ x: u.x, y: u.y }]);
      for (const o of sim.shikiUnits(u.side)) o.shiki!.buffUntil = Math.max(o.shiki!.buffUntil, sim.time + 4000);
    });
    return true;
  }
  if (b.id === 'toad') {
    if (dist > 340) return false;
    const t = MEGUMI_TUNING.toadPull;
    face();
    const a = beginShikiAction(sim, u, 'shikiSpecial', 760, target.id);
    sim.schedule(300, a.token, () => {
      if (!target.alive) return;
      shikiFx(sim, u, 'tongue', [{ x: u.x + u.facing * 30, y: u.y - 50 }, { x: target.x, y: target.y - 50 }]);
      shikiDamage(sim, u, target, 1.2);
      if (!target.alive) return;
      if (sim.controllable(target)) {
        const side = Math.sign(target.x - u.x) || u.facing;
        const gap = Math.max(70, Math.abs(target.x - u.x) - t.distance);
        target.x = sim.clampFieldX(u.x + side * gap);
      }
      if ('kind' in target && !target.hero) target.rootedUntil = Math.max(target.rootedUntil ?? 0, sim.time + t.rootMs);
    });
    sim.schedule(620, a.token, () => {
      shikiFx(sim, u, 'wave', [{ x: u.x, y: u.y }]);
      for (const e of shikiFoes(sim, u)) {
        if (sim.sdist(u, e) > t.waveRadius) continue;
        shikiDamage(sim, u, e, 0.8);
        if (sim.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
    return true;
  }
  if (b.id === 'nue') {
    if (dist > 420) return false;
    face();
    const a = beginShikiAction(sim, u, 'shikiSpecial', 720, target.id);
    sim.schedule(380, a.token, () => {
      if (target.alive) chainLightning(sim, u, target, 1.8, MEGUMI_TUNING.chain.stunMs);
    });
    return true;
  }
  if (b.id === 'maxElephant') {
    if (dist > 380) return false;
    const t = MEGUMI_TUNING.elephant;
    face();
    const dir = u.facing;
    const a = beginShikiAction(sim, u, 'shikiSpecial', 1000, target.id);
    sim.schedule(500, a.token, () => {
      shikiFx(sim, u, 'water', [{ x: u.x + dir * 60, y: u.y - 60 }, { x: u.x + dir * 380, y: u.y - 60 }]);
      for (const e of shikiFoes(sim, u)) {
        const fwd = (e.x - u.x) * dir;
        if (fwd < -10 || fwd > 380 || Math.abs(e.y - u.y) > 70) continue;
        shikiDamage(sim, u, e, t.waveMult);
        if (sim.controllable(e)) e.x = sim.clampFieldX(e.x + dir * t.knockback);
      }
    });
    return true;
  }
  if (b.id === 'mahoraga') return mahoragaSkill(sim, u, target);
  return false;
}

/** Viên Lộc: đứng sau, hồi máu và giải hiệu ứng xấu cho Megumi và thức thần yếu nhất; sóng hồi máu khi hồi xong. */
export function deerAct(sim: DefenseSim, u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined, dt: number): void {
  const b = u.shiki!;
  const t = MEGUMI_TUNING.deer;
  const d = SHIKIGAMI.roundDeer;
  const team = [...(owner && owner.alive ? [owner] : []), ...sim.shikiUnits(u.side)];
  const hurt = team.filter((o) => o.hp < o.maxHp * 0.95).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
  const base = owner ? owner.maxHp : u.maxHp;
  if (sim.time >= b.specialAt && team.filter((o) => o.hp < o.maxHp * 0.8).length >= 2) {
    b.specialAt = sim.time + d.specialEveryMs;
    const a = beginShikiAction(sim, u, 'shikiSpecial', 900);
    sim.schedule(450, a.token, () => {
      shikiFx(sim, u, 'heal', [{ x: u.x, y: u.y }]);
      for (const o of team) {
        if (!o.alive || sim.sdist(u, o) > t.waveRadius * 2) continue;
        healShiki(sim, u, o, Math.round(o.maxHp * t.waveHealPct));
        cleanseUnit(sim, o);
      }
    });
    return;
  }
  if (hurt) {
    if (sim.sdist(u, hurt) > u.range) {
      stepTo(sim, u, hurt.x - (hurt.facing || 1) * Math.min(u.range * 0.6, 160), hurt.y, shikiSpeed(sim, u), dt);
      return;
    }
    if (Math.abs(hurt.x - u.x) > 2) u.facing = hurt.x >= u.x ? 1 : -1;
    if (sim.time < b.nextAttack) return;
    const a = beginShikiAction(sim, u, 'shikiAttack', d.attackMs, hurt.id);
    b.nextAttack = sim.time + b.attackInterval / shikiAspd(sim, u);
    sim.schedule(d.hitAt, a.token, () => {
      if (!hurt.alive) return;
      healShiki(sim, u, hurt, Math.round(base * t.healPctOfMegumi));
      cleanseUnit(sim, hurt);
      shikiFx(sim, u, 'heal', [{ x: hurt.x, y: hurt.y }]);
    });
    return;
  }
  // Không ai cần hồi: đứng sau lưng Megumi.
  if (owner && owner.alive) {
    const gx = owner.x - owner.facing * 90;
    if (Math.hypot(gx - u.x, owner.y - u.y) > 30) stepTo(sim, u, gx, owner.y, shikiSpeed(sim, u), dt);
  }
}

/** Mahoraga đấm chuỗi 3 đòn: tay phải, tay trái, rồi đấm liên hoàn luân phiên hai tay. */
export function mahoragaPunch(sim: DefenseSim, u: DefenseUnit, target: GuardFoe): void {
  const b = u.shiki!;
  const d = SHIKIGAMI.mahoraga;
  const cfg = MEGUMI_TUNING.mahoragaCombo;
  const step = b.swings % 3;
  b.swings++;
  if (step < 2) {
    const a = beginShikiAction(sim, u, 'shikiPunch', d.attackMs, target.id, step === 0 ? 'R' : 'L');
    b.nextAttack = sim.time + b.attackInterval / shikiAspd(sim, u);
    sim.schedule(d.hitAt, a.token, () => {
      if (u.alive && target.alive) shikiDamage(sim, u, target, cfg.punchMult);
    });
    return;
  }
  const dur = MAHORAGA_FLURRY_MS;
  const a = beginShikiAction(sim, u, 'shikiFlurry', dur, target.id);
  b.nextAttack = sim.time + dur + b.attackInterval / shikiAspd(sim, u);
  for (const hit of MAHORAGA_FLURRY) {
    sim.schedule(hit.at, a.token, () => {
      if (u.alive && target.alive) shikiDamage(sim, u, target, cfg.flurryMult);
    });
  }
}

/** Mahoraga tự đánh: thử lần lượt lao húc, dậm đất, đấm phán xét; chiêu nào hồi xong và hợp khoảng cách thì dùng. */
export function mahoragaSkill(sim: DefenseSim, u: DefenseUnit, target: GuardFoe): boolean {
  const b = u.shiki!;
  const c = MAHORAGA_SKILLS;
  const dist = sim.sdist(u, target);
  for (let k = 0; k < 3; k++) {
    const slot = (((b.cycle + k) % 3) + 1) as 1 | 2 | 3;
    if (sim.time < b.mReady[slot - 1]) continue;
    const fits = slot === 1 ? dist >= 120 && dist <= c.rush.maxDist : slot === 2 ? dist <= c.slam.radius + 10 : dist <= u.range + 30;
    if (!fits) continue;
    castMahoraga(sim, u, slot, target);
    b.cycle = slot % 3;
    return true;
  }
  return false;
}

export function castMahoraga(sim: DefenseSim, u: DefenseUnit, slot: 1 | 2 | 3, target: GuardFoe | null): void {
  const b = u.shiki!;
  const c = MAHORAGA_SKILLS;
  if (slot === 1) {
    const t = c.rush;
    b.mReady[0] = sim.time + t.cooldown;
    const side = (target ? Math.sign(target.x - u.x) : 0) || u.facing;
    u.facing = side >= 0 ? 1 : -1;
    const a = beginShikiAction(sim, u, 'mahoRush', 760, target?.id ?? -1);
    const fromX = u.x;
    const fromY = u.y;
    let toX = u.x;
    let toY = u.y;
    // Gồng thấp người (0..300 ms), lao đi trong 160 ms (8 bước), húc trúng ở 460 ms.
    sim.schedule(300, a.token, () => {
      toX = sim.clampFieldX(target?.alive ? target.x - side * (70 + shikiPad(u)) : u.x + side * t.freeDist);
      toY = target?.alive ? target.y : u.y;
      shikiFx(sim, u, 'rush', [{ x: fromX, y: fromY }, { x: toX, y: toY }]);
    });
    for (let i = 1; i <= 8; i++) {
      sim.schedule(300 + i * 20, a.token, () => {
        u.x = fromX + (toX - fromX) * (i / 8);
        u.y = fromY + (toY - fromY) * (i / 8);
      });
    }
    sim.schedule(460, a.token, () => {
      const goal = target?.alive && sim.sdist(u, target) < 160 ? target : null;
      const hits = goal ? [goal] : shikiFoes(sim, u).filter((e) => Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) <= 100);
      for (const e of hits) {
        shikiDamage(sim, u, e, t.mult);
        if (sim.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
  } else if (slot === 2) {
    const t = c.slam;
    b.mReady[1] = sim.time + t.cooldown;
    if (target && Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
    const a = beginShikiAction(sim, u, 'mahoSlam', 960, target?.id ?? -1);
    sim.schedule(560, a.token, () => {
      shikiFx(sim, u, 'slam', [{ x: u.x + u.facing * 50, y: u.y }]);
      for (const e of shikiFoes(sim, u)) {
        if (Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) > t.radius) continue;
        shikiDamage(sim, u, e, t.mult);
        if (sim.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, sim.time + t.stunMs);
      }
    });
  } else {
    const t = c.judgement;
    b.mReady[2] = sim.time + t.cooldown;
    if (target && Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
    const a = beginShikiAction(sim, u, 'mahoJudge', 1150, target?.id ?? -1);
    shikiFx(sim, u, 'charge', [{ x: u.x, y: u.y }]);
    sim.schedule(720, a.token, () => {
      if (!target?.alive) {
        shikiFx(sim, u, 'judgement', [{ x: u.x + u.facing * 80, y: u.y }]);
        return;
      }
      shikiFx(sim, u, 'judgement', [{ x: target.x, y: target.y }]);
      shikiDamage(sim, u, target, t.mult);
    });
  }
}

/** Mahoraga theo tay người chơi: di chuyển bằng phím hoặc chạm sân, tự đấm khi đứng yên cạnh địch. */
export function pilotShikiAct(sim: DefenseSim, u: DefenseUnit, dt: number): void {
  const b = u.shiki!;
  if (sim.pilotPending) {
    const slot = sim.pilotPending;
    sim.pilotPending = null;
    if (sim.time >= b.mReady[slot - 1]) {
      castMahoraga(sim, u, slot, pilotTarget(sim, u));
      return;
    }
  }
  const rooted = u.rootedUntil !== undefined && sim.time < u.rootedUntil;
  const hasVec = Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05;
  const sp = shikiSpeed(sim, u) * 1.12 * (sim.isWarDrumActive() ? 1 + WAR_ORDER_TUNING.drum.moveBonus : 1);
  if (hasVec && !rooted) {
    const len = Math.hypot(sim.moveVec.x, sim.moveVec.y) || 1;
    u.x = sim.clampFieldX(u.x + (sim.moveVec.x / len) * sp * dt);
    u.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, u.y + (sim.moveVec.y / len) * sp * dt));
    if (Math.abs(sim.moveVec.x) > 0.08) u.facing = sim.moveVec.x >= 0 ? 1 : -1;
    u.moving = true;
    sim.pilotHoldUntil = sim.time + 1500;
    return;
  }
  if (sim.pilotMoveOrder && !rooted) {
    const dx = sim.pilotMoveOrder.x - u.x;
    const dy = sim.pilotMoveOrder.y - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      const r = Math.min(1, (sp * dt) / dist);
      u.x += dx * r;
      u.y += dy * r;
      if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
      u.moving = true;
      sim.pilotHoldUntil = sim.time + 1500;
      return;
    }
    sim.pilotMoveOrder = null;
    sim.pilotHoldUntil = sim.time + 1500;
  }
  const target = pilotTarget(sim, u);
  if (sim.autoSkill && target && sim.time >= b.specialAt && mahoragaSkill(sim, u, target)) {
    b.specialAt = sim.time + SHIKIGAMI.mahoraga.specialEveryMs;
    return;
  }
  if (!target) return;
  if (sim.sdist(u, target) > u.range + shikiPad(u) - 4) {
    // Vừa tự đi tới chỗ khác thì đứng yên chờ, hết lúc đó mới tự lao vào địch gần nhất (giống tướng).
    if (rooted || (sim.time < sim.pilotHoldUntil && sim.focusTargetId === null)) return;
    const side = Math.sign(u.x - target.x) || -1;
    stepTo(sim, u, target.x + side * (Math.min(u.range * 0.8, u.range - 8) + shikiPad(u)), target.y, shikiSpeed(sim, u) * 1.12, dt);
    return;
  }
  if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
  if (sim.time >= b.nextAttack) mahoragaPunch(sim, u, target);
}

/** Mục tiêu của Mahoraga đang điều khiển: địch người chơi chạm chọn, không thì địch gần nhất. */
export function pilotTarget(sim: DefenseSim, u: DefenseUnit): DefenseUnit | null {
  if (sim.focusTargetId !== null && sim.focusTargetId >= 0) {
    const f = sim.unit(sim.focusTargetId);
    if (f && f.alive && f.side === 'enemy') return f;
  }
  return combat.nearest(u, sim.enemies()) ?? null;
}
