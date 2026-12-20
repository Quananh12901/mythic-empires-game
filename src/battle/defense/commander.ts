/** Tướng thống lĩnh phe ta: dựng trạng thái, chỉ số, năng lượng, gây sát thương, tự đánh, tự khiên và bắt đầu tung chiêu. */
import type { DefenseSim } from '../DefenseSim';
import * as kaelDef from '../heroes/kael/defense';
import * as wukongDef from '../heroes/wukong/defense';
import * as lubuDef from '../heroes/lubu/defense';
import * as chucuoiDef from '../heroes/chucuoi/defense';
import * as diephamDef from '../heroes/diepham/defense';
import * as vanlongDef from '../heroes/vanlong/defense';
import * as megumiDef from '../heroes/megumi/defense';
import * as laneMode from './lane';
import * as siegeMode from './siege';
import * as combat from './combat';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { heroStats, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { basicHitAt } from '../../config/triSkillHeroes';
import { LUBU_TUNING } from '../../config/lubu';
import { MEGUMI_CHANNEL } from '../../config/megumi';
import { type TeamSynergySummary } from '../../config/teamSynergy';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import { cloudFlight } from '../../heroes/wukongArt';
import { COMMANDER, COMMANDER_KIND, FIELD, SIEGE_FIELD, WAR_ORDER_TUNING } from '../../config/defense';
import { LANE } from '../../config/lane';
import { healFactor, rallyDamage } from '../../config/counters';
import { type CommanderSkillKind, type CommanderSkillCast, type CommanderState, type DefenseUnit, LANE_MID } from './types';

export function cmdReady(sim: DefenseSim): boolean {
  const c = sim.commander;
  const st = sim.cmdState;
  return !!c && !!st && !sim.ended && c.alive && (!st.cast || st.cast.kind === 'channel') && sim.time >= c.stunnedUntil;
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
  const u = sim.add({
    side: 'ally',
    kind: COMMANDER_KIND,
    hero: heroId,
    enemyType: null,
    look: '',
    name: '',
    x: FIELD.gateX + 120,
    y: LANE_MID,
    hp: Math.round(st.hp * COMMANDER.hpMult * (1 + syn.hpBonusPct / 100)),
    atk: Math.round(st.atk * COMMANDER.atkMult * (1 + syn.atkBonusPct / 100)),
    def: Math.round(st.def * (1 + syn.defBonusPct / 100)),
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
  if (st.heroId === 'kael' && !st.dragon && st.passiveStacks > 0) {
    atk *= 1 + st.passiveStacks * SKILL_TUNING.huyetmach.perStack;
  }
  if (st.heroId === 'lubu' && st.killStacks > 0 && sim.hasCommanderSkill('satthan')) {
    atk *= 1 + st.killStacks * LUBU_TUNING.satthan.atkPerStack;
  }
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
  return aspd;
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
  const real = Math.min(c.maxHp - c.hp, Math.round(amount * healFactor(c, sim.time)));
  if (real <= 0) return;
  c.hp += real;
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
  if (st.heroId === 'diepham' && sim.hasCommanderSkill('khihuyet') && c.hp / c.maxHp < DIEPHAM_TUNING.khihuyet.hpThreshold) {
    steal += DIEPHAM_TUNING.khihuyet.lifesteal;
  }
  if (steal > 0) healCommander(sim, dealt * steal);
}

/** Tính sát thương từ tướng thống lĩnh lên quái (kèm chí mạng, xuyên giáp, cộng thưởng nguyên tố). */
export function dealHeroDamage(sim: DefenseSim, foe: DefenseUnit, rawMult: number, opts: { forceCrit?: boolean; isLightning?: boolean; isWater?: boolean; gainPearl?: boolean } = {}): number {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || !foe.alive) return 0;
  let raw = commanderAtk(sim) * rawMult;
  let crit = !!opts.forceCrit;

  if (st.heroId === 'wukong' && sim.hasCommanderSkill('hoanhan')) {
    // Mọi quái Bảo vệ thành đều là quái Bóng tối -> cộng sát thương Hỏa Nhãn Kim Tinh.
    raw *= 1 + WUKONG_TUNING.hoanhan.illusionBonus;
    if (!crit && sim.heroRand() < WUKONG_TUNING.hoanhan.critChance) {
      crit = true;
      raw *= WUKONG_TUNING.hoanhan.critMult;
    }
  } else if (crit) {
    raw *= 1.5;
  }

  let effDef = foe.def;
  if (st.heroId === 'lubu' && sim.hasCommanderSkill('vosong')) {
    effDef *= 1 - LUBU_TUNING.vosong.armorIgnore;
    if (sim.time < foe.burnUntil || sim.time < foe.stunnedUntil) raw *= 1 + LUBU_TUNING.vosong.debuffBonus;
  }
  if (st.heroId === 'chucuoi' && sim.hasCommanderSkill('quanghan')) {
    if (sim.time < foe.slowedUntil || sim.isMoonDomainActive()) raw *= 1 + CHUCUOI_TUNING.quanghan.moonBonus;
  }
  if (st.heroId === 'vanlong') {
    if (opts.isWater && sim.hasCommanderSkill('thanlongchiuy')) foe.wetUntil = sim.time + VANLONG_TUNING.thanlongchiuy.wetMs;
    if (opts.isLightning && sim.time < foe.wetUntil && sim.hasCommanderSkill('thanlongchiuy')) {
      raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
    }
    if (opts.gainPearl && sim.hasCommanderSkill('longchau')) {
      st.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, st.pearl + 1);
    }
  }

  const dealt = combat.damageUnit(sim, foe, raw, effDef, c, `${st.heroId}:${st.cast?.kind ?? 'basic'}`);
  if (dealt <= 0) return 0;
  applyHeroLifesteal(sim, dealt);
  if (!foe.alive && st.heroId === 'lubu' && sim.hasCommanderSkill('satthan')) {
    // Sát Thần Chiến Ý: hạ một quái thì hồi năng lượng và cộng một tầng công.
    const cfg = LUBU_TUNING.satthan;
    gainEnergy(sim, cfg.energyPerKill);
    st.killStacks = Math.min(cfg.maxStacks, st.killStacks + 1);
  }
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
    st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + (SKILL_TUNING.energy.perSecond * dt) / 1000);
  }

  st.frenzy = st.dragon && sim.hasCommanderSkill('huyetmach') && c.hp / c.maxHp <= SKILL_TUNING.dalong.frenzyHp;

  // Khiên tự động theo ngưỡng máu
  checkAutoShield(sim);

  // Cập nhật vị trí nếu đang trong chiêu lướt / nhảy / Cân Đẩu Vân
  if (st.cast) {
    const cast = st.cast;
    if (sim.time >= cast.end) {
      c.x = Math.max(FIELD.gateX + 10, Math.min(sim.maxUnitX(), cast.toX));
      c.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cast.toY));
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
    // Tự đánh: đang Trấn Bóng mà gọi thêm được thức thần thì ngừng để gọi.
    if (sim.autoSkill && st.cast) {
      if (sim.canSkill3().ok) sim.requestSkill3();
      else if (sim.canSkill1().ok) sim.requestSkill1();
    }
  }
  if (sim.autoSkill && !st.cast) commanderAutoThink(sim);

  // Xử lý yêu cầu chiêu chủ động
  if (st.pending.combo && sim.time > st.pending.comboUntil) st.pending.combo = false;
  // Hết lượt lướt Hành Tự Bí lần hai: tính hồi chiêu đầy đủ từ lần lướt đầu.
  if (st.dashRecastUntil > 0 && sim.time >= st.dashRecastUntil) {
    st.dashRecastUntil = 0;
    st.cooldowns.skill1 = Math.max(st.cooldowns.skill1, st.dashCdEnd);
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
    if (sim.canTransform().ok) {
      if (st.heroId === 'wukong') wukongDef.castWukongHavoc(sim);
      else kaelDef.castKaelTransform(sim);
    }
  }
  if (st.pending.ultimate) {
    st.pending.ultimate = false;
    if (sim.canUltimate().ok) {
      if (st.heroId === 'wukong') wukongDef.castWukongClone(sim);
      else if (st.dragon) kaelDef.castKaelGodFist(sim);
      else kaelDef.castKaelUltimate(sim);
    }
  }
}

export function commanderAutoThink(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || !cmdReady(sim)) return;
  const foes = sim.enemies().filter((e) => e.x <= sim.commanderReachX() + 260);
  const structX = sim.mode === 'siege' ? (sim.bastion?.alive ? sim.bastion.x : SIEGE_FIELD.enemyGateX) : (laneMode.laneStructure(sim)?.x ?? null);
  const near = combat.nearest(c, foes);
  const dist = near ? Math.hypot(near.x - c.x, (near.y - c.y) * 1.4) : structX !== null ? Math.abs(structX - c.x) : Infinity;
  if (!near && (structX === null || dist > 280)) return;

  if (sim.isTriSkillCommander()) {
    if (st.heroId === 'diepham') {
      if (!st.saint && st.energy >= 35 && sim.canSkill3().ok) sim.requestSkill3();
      else if (dist <= 380 && sim.canSkill2().ok) sim.requestSkill2();
      else if (dist <= 340 && sim.canSkill1().ok) sim.requestSkill1();
      return;
    }
    if (st.heroId === 'megumi') {
      // Megumi: gọi thức thần trước, Đại Triệu Hồi khi quái đông hoặc đã áp sát, Hiệu Lệnh khi thức thần đang đánh.
      if ((foes.length >= 3 || dist <= 300) && sim.canSkill3().ok) sim.requestSkill3();
      else if (sim.canSkill1().ok) sim.requestSkill1();
      else if (dist <= 420 && sim.canSkill2().ok) sim.requestSkill2();
      else if (dist <= 600 && sim.canChannel().ok) megumiDef.startChannel(sim);
      return;
    }
    if (st.heroId === 'vanlong') {
      if (sim.canSkill3().ok) sim.requestSkill3();
      else if (dist <= VANLONG_TUNING.longchau.range && (st.pearl >= 2 || foes.length >= 2) && sim.canSkill2().ok) sim.requestSkill2();
      else if (dist <= VANLONG_TUNING.thuylongquyen.reach + 130 && sim.canSkill1().ok) sim.requestSkill1();
      return;
    }
    if ((st.heroId === 'chucuoi' || dist <= 360) && sim.canSkill3().ok) sim.requestSkill3();
    else if (dist <= 380 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 300 && sim.canSkill1().ok) sim.requestSkill1();
    return;
  }

  if (st.heroId === 'wukong') {
    if (sim.canTransform().ok) sim.requestTransform();
    else if ((!sim.hasCommanderSkill('dainao') || st.energy < 78) && !sim.clones.length && sim.canUltimate().ok) {
      sim.requestUltimate();
    }
    return;
  }

  // Kael: tự bật Long Hóa ngay khi mở khoá, dùng tuyệt kỹ khi có quái trong tầm sóng quyền,
  // bấm Bách Liệt Quyền khi quái ở gần.
  if (!st.dragon && sim.canTransform().ok) sim.requestTransform();
  else if (dist <= 520 && sim.canUltimate().ok) sim.requestUltimate();
  else if (near && dist <= c.range * 2.5 && sim.canCombo().ok) sim.requestCombo();
}

export function checkAutoShield(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || !c.alive || sim.time < st.cooldowns.shield) return;
  const ratio = c.hp / c.maxHp;
  if (st.heroId === 'kael' && !st.dragon && sim.hasCommanderSkill('longlan') && ratio <= SKILL_TUNING.longlan.hpThreshold) {
    st.shield = Math.round(c.maxHp * SKILL_TUNING.longlan.shieldPct);
    st.shieldUntil = sim.time + SKILL_TUNING.longlan.duration;
    st.cooldowns.shield = sim.time + SKILL_TUNING.longlan.cooldown;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
  } else if (st.heroId === 'lubu' && sim.hasCommanderSkill('chienthan') && ratio <= LUBU_TUNING.chienthan.hpThreshold) {
    st.shield = Math.round(c.maxHp * LUBU_TUNING.chienthan.shieldPct);
    st.shieldUntil = sim.time + LUBU_TUNING.chienthan.duration;
    st.cooldowns.shield = sim.time + LUBU_TUNING.chienthan.cooldown;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
  } else if (st.heroId === 'vanlong' && sim.hasCommanderSkill('vanlonghothe') && ratio <= VANLONG_TUNING.vanlonghothe.hpThreshold) {
    st.shield = Math.round(c.maxHp * VANLONG_TUNING.vanlonghothe.shieldPct);
    st.shieldUntil = sim.time + VANLONG_TUNING.vanlonghothe.duration;
    st.cooldowns.shield = sim.time + VANLONG_TUNING.vanlonghothe.cooldown;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
  }
}

export function beginCast(
  sim: DefenseSim,
  kind: CommanderSkillKind,
  duration: number,
  toX?: number,
  toY?: number,
  extra: Partial<Pick<CommanderSkillCast, 'dashStart' | 'dashEnd' | 'cloud'>> = {},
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
  const cast: Partial<Record<HeroId, (slot: 1 | 2 | 3) => void>> = {
    lubu: (s) => lubuDef.castLubuSkill(sim, s),
    chucuoi: (s) => chucuoiDef.castChucuoiSkill(sim, s),
    diepham: (s) => diephamDef.castDiephamSkill(sim, s),
    vanlong: (s) => vanlongDef.castVanlongSkill(sim, s),
    megumi: (s) => megumiDef.castMegumiSkill(sim, s),
  };
  const heroId = sim.cmdState!.heroId;
  const before = sim.cmdState!.cast?.token;
  cast[heroId]?.(slot);
  // Trận đường thẳng: kỹ năng của tướng 3 chiêu trúng cả Trụ Hộ Thành và nhà chính địch nếu nổ gần đó
  // (Cửu Thiên Lôi Vũ của Vân Long đã tự đánh công trình nên bỏ qua).
  const now = sim.cmdState?.cast;
  if (!sim.lane || !now || now.token === before || (heroId === 'vanlong' && slot === 3) || heroId === 'megumi') return;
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
    for (const e of sim.enemies()) {
      dealHeroDamage(sim, e, cfg.moonDotMult);
    }
  }
}
