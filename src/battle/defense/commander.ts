/** Tướng thống lĩnh phe ta: dựng trạng thái, chỉ số, năng lượng, gây sát thương, tự đánh, tự khiên và bắt đầu tung chiêu. */
import type { DefenseSim } from '../DefenseSim';
import * as megumiDef from '../heroes/megumi/defense';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as combat from './combat';
import * as guards from './guards';
import { allyKitFor } from '../../config/allyKit';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { heroStats, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { basicHitAt } from '../../config/triSkillHeroes';
import { MEGUMI_CHANNEL } from '../../config/megumi';
import { type TeamSynergySummary } from '../../config/teamSynergy';
import { BLESSING_TUNING } from '../../config/blessings';
import { WUKONG_TUNING } from '../../config/wukong';
import { cloudFlight } from '../../heroes/wukongArt';
import { COMMANDER, COMMANDER_KIND, FIELD, SIEGE_FIELD, WAR_ORDER_TUNING } from '../../config/defense';
import { LANE } from '../../config/lane';
import { isSilenced, mend, rallyDamage } from '../../config/counters';
import { type CommanderSkillKind, type CommanderSkillCast, type CommanderState, type DefenseUnit, LANE_MID } from './types';
import { fieldHeroStats } from './heroField';
import { defenseKitOf, type HeroHit, type HeroHitOpts } from '../heroes/defenseKit';

/** Tướng thống lĩnh tung chiêu được không. Cú đấm thứ tư của rồng (`upper`) là đòn đánh thường nên chiêu chen ngang được. */
export function cmdReady(sim: DefenseSim): boolean {
  const c = sim.commander;
  const st = sim.cmdState;
  return !!c && !!st && !sim.ended && c.alive && (!st.cast || st.cast.kind === 'channel' || st.cast.kind === 'upper') && sim.time >= c.stunnedUntil && !isSilenced(c, sim.time);
}

export function heroWindupMs(heroId: HeroId): number {
  return basicHitAt(heroId);
}

export function makeCommanderState(heroId: HeroId, level: number, energy: number, unlockAll: boolean): CommanderState {
  return {
    heroId,
    level: Math.max(1, Math.floor(level)),
    unlockAll,
    energy,
    shield: 0,
    shieldUntil: 0,
    dragon: false,
    saint: false,
    reviveUsed: false,
    invulnUntil: 0,
    dodgeUntil: 0,
    hasteUntil: 0,
    passiveStacks: 0,
    killStacks: 0,
    empoweredUntil: 0,
    dashRecastUntil: 0,
    dashCdEnd: 0,
    pearl: 0,
    frenzy: false,
    moonDomainUntil: 0,
    moonTickAt: 0,
    cooldowns: {
      combo: SKILL_TUNING.bachliet.firstAt,
      shield: 0,
      skill1: 0,
      skill2: 0,
      ultimate: 0,
      transform: 0,
      cloud: 0,
      spin: WUKONG_TUNING.bienhoa.firstAt,
    },
    cast: null,
    pending: { skill1: false, skill2: false, skill3: false, ultimate: false, transform: false, combo: false, comboUntil: 0 },
  };
}

/** Tướng thống lĩnh đứng trước cổng ngay từ đầu trận. */
export function addCommander(sim: DefenseSim, heroId: HeroId, level: number, syn: TeamSynergySummary): DefenseUnit {
  const st = heroStats(heroId, level);
  const field = fieldHeroStats(st, syn);
  const u = sim.add({
    side: 'ally',
    kind: COMMANDER_KIND,
    hero: heroId,
    enemyType: null,
    look: '',
    name: '',
    x: FIELD.gateX + 120,
    y: LANE_MID,
    hp: field.hp,
    atk: field.atk,
    def: field.def,
    heal: 0,
    level: Math.max(1, Math.floor(level)),
    speed: st.moveSpeed * COMMANDER.speedMult,
    range: st.range,
    cooldownMs: st.attackInterval,
    windupMs: heroWindupMs(heroId),
    actionMs: Math.min(COMMANDER.actionMs, st.attackInterval),
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  sim.events.push({ type: 'commander', t: sim.time, unit: u.id, state: 'enter', x: u.x, y: u.y });
  return u;
}

export function reviveCommander(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || c.alive || sim.time < c.reviveAt) return;
  c.alive = true;
  c.hp = c.maxHp;
  c.x = FIELD.gateX + 10;
  c.y = LANE_MID;
  sim.manualAnchorX = null;
  sim.anchorX = FIELD.gateX + 120;
  sim.anchorY = LANE_MID;
  c.impact = 0;
  c.actionEnd = 0;
  c.target = -1;
  c.next = sim.time + 300;
  c.facing = 1;
  if (st) {
    st.cast = null;
    st.shield = 0;
  }
  sim.events.push({ type: 'commander', t: sim.time, unit: c.id, state: 'revive', x: c.x, y: c.y });
}

export function commanderAtk(sim: DefenseSim): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st) return 0;
  let atk = c.atk;
  if (st.dragon) atk *= 1 + SKILL_TUNING.longhoa.dmg;
  if (st.saint) atk *= 1 + DIEPHAM_TUNING.hienhoa.dmg;
  atk = defenseKitOf(st.heroId).atk?.(sim, st, atk) ?? atk;
  atk *= rallyDamage(c, sim.time);
  return atk;
}

export function commanderDef(sim: DefenseSim): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st) return 0;
  let d = c.def;
  if (st.dragon) d *= 1 + SKILL_TUNING.longhoa.def;
  if (st.saint) d *= 1 + DIEPHAM_TUNING.hienhoa.def;
  return d;
}

/** Tầm đánh của tướng thống lĩnh ở dạng đang mang. */
export function commanderReach(sim: DefenseSim): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st) return 0;
  return c.range * (st.dragon ? 1.35 : st.saint ? 1.2 : (defenseKitOf(st.heroId).reachMult?.(sim, st) ?? 1));
}

/** Tướng thống lĩnh đang không bị khống chế: Kael Cuồng Bạo, hoặc móc `steadfast` của tướng. */
export function commanderSteady(sim: DefenseSim): boolean {
  const st = sim.cmdState;
  return !!st && (st.frenzy || !!defenseKitOf(st.heroId).steadfast?.(sim, st));
}

export function commanderAspd(sim: DefenseSim): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st) return 1;
  let aspd = 1;
  if (st.dragon) {
    const missing = Math.max(0, 1 - c.hp / c.maxHp);
    aspd += SKILL_TUNING.longhoa.aspd + (sim.hasCommanderSkill('huyetmach') ? SKILL_TUNING.dalong.aspdMax * missing : 0);
  }
  if (sim.isMoonDomainActive()) aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
  if (sim.isWarDrumActive()) aspd += WAR_ORDER_TUNING.drum.aspdBonus;
  aspd += defenseKitOf(st.heroId).aspd?.(sim, st) ?? 0;
  return aspd + sim.rushAspd('ally');
}

export function gainEnergy(sim: DefenseSim, amount: number): void {
  const st = sim.cmdState;
  if (!st || st.saint || amount <= 0) return;
  st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + amount);
}

export function healCommander(sim: DefenseSim, amount: number): void {
  const c = sim.commander;
  if (!c || !c.alive || amount <= 0) return;
  // Trọng thương (đòn của boss, quái tinh anh) giảm mọi lượng hồi của tướng thống lĩnh.
  const real = mend(c, amount, sim.time);
  if (real <= 0) return;
  sim.events.push({ type: 'heroFx', t: sim.time, fx: 'heal', x: c.x, y: c.y, amount: real });
}

export function applyHeroLifesteal(sim: DefenseSim, dealt: number): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || dealt <= 0) return;
  let steal = 0;
  if (st.dragon) {
    const low = sim.hasCommanderSkill('huyetmach') && c.hp / c.maxHp < SKILL_TUNING.dalong.frenzyHp;
    steal += low ? SKILL_TUNING.dalong.lowHpLifesteal : SKILL_TUNING.longhoa.lifesteal;
  }
  steal += BLESSING_TUNING.blood * sim.bless('blood');
  steal += defenseKitOf(st.heroId).lifesteal?.(sim, c, st) ?? 0;
  if (steal > 0) healCommander(sim, dealt * steal);
}

/** Tính sát thương từ tướng thống lĩnh lên quái (kèm chí mạng, xuyên giáp, cộng thưởng nguyên tố). */
export function dealHeroDamage(sim: DefenseSim, foe: DefenseUnit, rawMult: number, opts: HeroHitOpts = {}): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || !foe.alive) return 0;
  const kit = defenseKitOf(st.heroId);
  const hit: HeroHit = { raw: commanderAtk(sim) * rawMult, crit: !!opts.forceCrit, effDef: 0 };
  if (!kit.crit?.(sim, st, hit, opts) && hit.crit) hit.raw *= 1.5;
  hit.effDef = foe.def * (1 - (opts.pierce ?? 0));
  kit.beforeHit?.(sim, st, foe, hit, opts);
  const crit = hit.crit;

  const dealt = combat.damageUnit(sim, foe, hit.raw, hit.effDef, c, `${st.heroId}:${st.cast?.kind ?? 'basic'}`, opts.sure || !!kit.seesThrough?.(sim, opts));
  if (dealt <= 0) return 0;
  applyHeroLifesteal(sim, dealt);
  kit.afterHit?.(sim, st, foe, dealt, crit);
  sim.events.push({
    type: 'hit',
    t: sim.time,
    attacker: c.id,
    target: foe.id,
    damage: dealt,
    fromX: c.x,
    fromY: c.y,
    x: foe.x,
    y: foe.y,
    kind: COMMANDER_KIND,
    hits: [{ x: foe.x, y: foe.y }],
    strike: rawMult >= 1.8 || crit,
    crit,
    slot: opts.slot,
  });
  return dealt;
}

export function commanderTick(sim: DefenseSim, dt: number): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st) return;

  if (st.shield > 0 && sim.time >= st.shieldUntil) {
    st.shield = 0;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, on: false });
  }

  if (!c.alive) return;

  // Năng lượng mỗi giây
  if (st.saint) {
    st.energy = Math.max(0, st.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * dt) / 1000);
    if (st.energy <= 0 && st.cast?.kind !== 'saint3') {
      st.saint = false;
      sim.events.push({ type: 'heroFx', t: sim.time, fx: 'saint', x: c.x, y: c.y, on: false });
    }
  } else {
    st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + ((SKILL_TUNING.energy.perSecond + BLESSING_TUNING.spiritPerSec * sim.bless('spirit')) * dt) / 1000);
  }

  st.frenzy = st.dragon && sim.hasCommanderSkill('huyetmach') && c.hp / c.maxHp <= SKILL_TUNING.dalong.frenzyHp;
  defenseKitOf(st.heroId).tick?.(sim, c, st);

  // Khiên tự động theo ngưỡng máu
  checkAutoShield(sim);

  // Cập nhật vị trí nếu đang trong chiêu lướt / nhảy / Cân Đẩu Vân
  if (st.cast) {
    const cast = st.cast;
    if (sim.time >= cast.end) {
      if (!cast.anchored) {
        c.x = Math.max(FIELD.gateX + 10, Math.min(sim.maxUnitX(), cast.toX));
        c.y = Math.max(sim.laneTop, Math.min(sim.laneBottom, cast.toY));
      }
      st.cast = null;
      c.next = Math.max(c.next, sim.time + 120);
    } else if (cast.cloud) {
      const fl = cloudFlight(cast.cloud, sim.time - cast.start);
      c.x = cast.fromX + (cast.toX - cast.fromX) * fl.u;
      c.y = cast.fromY + (cast.toY - cast.fromY) * fl.u;
    } else if (cast.dashStart !== undefined && cast.dashEnd !== undefined) {
      const el = sim.time - cast.start;
      const u = el <= cast.dashStart ? 0 : el >= cast.dashEnd ? 1 : (el - cast.dashStart) / Math.max(1, cast.dashEnd - cast.dashStart);
      c.x = cast.fromX + (cast.toX - cast.fromX) * u;
      c.y = cast.fromY + (cast.toY - cast.fromY) * u;
    }
  }

  // AI tự động dùng chiêu chủ động nếu bật autoSkill
  if (st.cast?.kind === 'channel') {
    const moving = sim.pilotShikiId === null && (Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05 || !!sim.moveOrder);
    if (sim.time < c.stunnedUntil || (moving && sim.time - st.cast.start > MEGUMI_CHANNEL.moveGraceMs)) megumiDef.stopChannel(sim);
    else if (!sim.shikiUnits().length) megumiDef.stopChannel(sim);
    else megumiDef.empowerShikis(sim, 100);
    // Tự đánh (hoặc giữ thành): đang Trấn Bóng mà gọi thêm được thức thần thì ngừng để gọi.
    if ((sim.autoSkill || sim.megumiHolding()) && st.cast) {
      if (sim.canSkill3().ok) sim.requestSkill3();
      else if (sim.canSkill1().ok) sim.requestSkill1();
      // Máy tự kết ấn thì chỉ giữ một lúc như khi làm Phó tướng, rồi ra Hiệu Lệnh và tự đánh.
      else if (!sim.channelByHand && !sim.megumiHolding() && sim.time - st.cast.start >= MEGUMI_CHANNEL.subMs) megumiDef.stopChannel(sim);
    }
  }
  if (sim.megumiHolding()) {
    if (!st.cast && cmdReady(sim)) megumiDef.holdThink(sim);
  } else if (sim.autoSkill && !st.cast) commanderAutoThink(sim);

  // Xử lý yêu cầu chiêu chủ động
  if (st.pending.combo && sim.time > st.pending.comboUntil) st.pending.combo = false;
  // Hết lượt lướt Hành Tự Bí lần hai: tính hồi chiêu đầy đủ từ lần lướt đầu.
  if (st.dashRecastUntil > 0 && sim.time >= st.dashRecastUntil) {
    st.dashRecastUntil = 0;
    st.cooldowns.skill1 = Math.max(st.cooldowns.skill1, st.dashCdEnd);
  }
  if (st.pending.next && !st.cast) {
    st.pending[`skill${st.pending.next}`] = true;
    st.pending.next = undefined;
  }
  if (st.pending.skill3) {
    st.pending.skill3 = false;
    if (sim.canSkill3().ok) castTriSkill(sim, 3);
  }
  if (st.pending.skill2) {
    st.pending.skill2 = false;
    if (sim.canSkill2().ok) castTriSkill(sim, 2);
  }
  if (st.pending.skill1) {
    st.pending.skill1 = false;
    if (sim.canSkill1().ok) castTriSkill(sim, 1);
  }
  if (st.pending.transform) {
    st.pending.transform = false;
    if (sim.canTransform().ok) defenseKitOf(st.heroId).transform?.cast(sim);
  }
  if (st.pending.ultimate) {
    st.pending.ultimate = false;
    if (sim.canUltimate().ok) defenseKitOf(st.heroId).ultimate?.cast(sim);
  }
}

export function commanderAutoThink(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  // Cú đánh đang vung thì chờ nó chạm đích đã, để tự tung chiêu không nuốt mất đòn.
  if (!c || !st || c.impact || !cmdReady(sim)) return;
  const foes = sim.enemies().filter((e) => e.x <= sim.commanderReachX() + 260);
  const structX = sim.mode === 'siege' ? (sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX) : (laneMode.laneStructure(sim)?.x ?? null);
  const near = combat.nearest(c, foes);
  const dist = near ? Math.hypot(near.x - c.x, (near.y - c.y) * 1.4) : structX !== null ? Math.abs(structX - c.x) : Infinity;
  if (!near && (structX === null || dist > 280)) return;
  if (near && sim.dodging(near)) return;

  defenseKitOf(st.heroId).autoThink(sim, { c, st, foes, near, dist });
}

export function checkAutoShield(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || !c.alive || sim.time < st.cooldowns.shield) return;
  defenseKitOf(st.heroId).autoShield?.(sim, c, st, c.hp / c.maxHp);
}

/** Bật khiên tự động cho tướng thống lĩnh theo một bộ số khiên (phần trăm máu, thời gian, hồi chiêu). */
export function raiseAutoShield(sim: DefenseSim, c: DefenseUnit, st: CommanderState, tune: { shieldPct: number; duration: number; cooldown: number }): void {
  st.shield = Math.round(c.maxHp * tune.shieldPct);
  st.shieldUntil = sim.time + tune.duration;
  st.cooldowns.shield = sim.time + tune.cooldown;
  sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
}

export function beginCast(
  sim: DefenseSim,
  kind: CommanderSkillKind,
  duration: number,
  toX?: number,
  toY?: number,
  extra: Partial<Pick<CommanderSkillCast, 'dashStart' | 'dashEnd' | 'cloud' | 'anchored'>> = {},
  slot?: 1 | 2 | 3 | 4,
): CommanderSkillCast {
  const c = sim.commander!;
  const st = sim.cmdState!;
  c.impact = 0;
  c.moving = false;
  const tx = toX ?? c.x;
  const ty = toY ?? c.y;
  if (Math.abs(tx - c.x) > 4) c.facing = tx >= c.x ? 1 : -1;
  const token = ++sim.tokenSeq;
  const cast: CommanderSkillCast = {
    kind,
    start: sim.time,
    end: sim.time + duration,
    token,
    fromX: c.x,
    fromY: c.y,
    toX: tx,
    toY: ty,
    ...extra,
  };
  st.cast = cast;
  c.actionStart = sim.time;
  c.actionEnd = sim.time + duration;
  sim.events.push({
    type: 'heroSkill',
    t: sim.time,
    unit: c.id,
    heroId: st.heroId,
    kind,
    slot,
    x: c.x,
    y: c.y,
    toX: tx,
    toY: ty,
    facing: c.facing,
  });
  return cast;
}

export function castTriSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const kit = defenseKitOf(sim.cmdState!.heroId);
  const before = sim.cmdState!.cast?.token;
  kit.castSkill?.(sim, slot);
  // Trận đường thẳng: kỹ năng của tướng 3 chiêu trúng cả Trụ Hộ Thành và nhà chính địch nếu nổ gần đó
  // (Cửu Thiên Lôi Vũ của Vân Long đã tự đánh công trình nên bỏ qua).
  const now = sim.cmdState?.cast;
  if (!sim.lane || !now || now.token === before || kit.skillSplashesStructures?.(slot) === false) return;
  const c = sim.commander!;
  const pad = Math.max(140, c.range + 20);
  sim.schedule(Math.round((now.end - now.start) * 0.45), now.token, () => {
    const minX = Math.min(now.fromX, now.toX, c.x) - pad;
    const maxX = Math.max(now.fromX, now.toX, c.x) + pad;
    siegeMode.splashEnemyStructures(sim, minX, maxX, LANE.skillStructMult[slot - 1]);
  });
}

export function tickStatuses(sim: DefenseSim, _dt: number): void {
  // Thiêu đốt theo giây (áp dụng cho cả quái trúng lửa lẫn quân ta trúng Hỏa Tích Xà / Đại Pháo Hắc Hỏa)
  for (const u of sim.units) {
    if (!u.alive || u.burnUntil <= sim.time || u.burnTickAt <= 0 || sim.time < u.burnTickAt) continue;
    u.burnTickAt += 1000;
    const dealt = combat.damageUnit(sim, u, u.burnDmg);
    if (u.side === 'enemy' && sim.commander) {
      sim.events.push({
        type: 'hit',
        t: sim.time,
        attacker: sim.commander.id,
        target: u.id,
        damage: dealt,
        fromX: u.x,
        fromY: u.y,
        x: u.x,
        y: u.y,
        kind: COMMANDER_KIND,
        hits: [{ x: u.x, y: u.y }],
      });
    }
  }

  // Lãnh Địa Mặt Trăng của Chú Cuội: hồi máu lính & tướng, gây sát thương ánh trăng mỗi giây
  const st = sim.cmdState;
  const c = sim.commander;
  if (st && c && sim.isMoonDomainActive() && sim.time >= st.moonTickAt) {
    const cfg = CHUCUOI_TUNING.caydalentrang;
    st.moonTickAt += cfg.tickEveryMs;
    if (c.alive) healCommander(sim, c.maxHp * cfg.heroHealPctPerSec);
    for (const tr of sim.troops()) {
      if (tr.hp < tr.maxHp) {
        const amt = Math.min(tr.maxHp - tr.hp, Math.max(1, Math.round(tr.maxHp * cfg.troopHealPctPerSec)));
        tr.hp += amt;
        sim.events.push({ type: 'heal', t: sim.time, unit: c.id, target: tr.id, amount: amt, fromX: c.x, fromY: c.y, x: tr.x, y: tr.y });
      }
    }
    // Ánh trăng là đòn của Chú Cuội, dù đang được cầm hay đang làm Phó tướng.
    const cuoi = st.heroId === 'chucuoi' ? null : sim.allyHeroes.find((a) => a.heroId === 'chucuoi');
    for (const e of sim.enemies()) {
      if (cuoi === null) dealHeroDamage(sim, e, cfg.moonDotMult);
      else if (cuoi) guards.subStrike(sim, cuoi, e, cfg.moonDotMult, true, allyKitFor('chucuoi', cuoi.level)[0]);
    }
  }
}
