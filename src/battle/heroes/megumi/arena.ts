/** Megumi ở Đấu trường: gọi, ra lệnh, truyền sức và chuyển giao thức thần; điều khiển Mahoraga. */
import type { BattleSim } from '../../BattleSim';
import * as combat from '../../arena/combat';
import { HEROES, heroTierOf } from '../../../config/heroes';
import {
  DEFAULT_SHIKIGAMI,
  MEGUMI_CHANNEL,
  MEGUMI_SKILLS,
  MEGUMI_TUNING,
  SHIKIGAMI,
  SHIKIGAMI_IDS,
  type ShikigamiId,
} from '../../../config/megumi';
import {
  activeIds,
  canSummonShiki,
  createRoster,
  recallShiki,
  shikiDied,
  slotStatus,
  summonShiki,
  totalityMult,
  type ShikiRoster,
} from '../../../systems/shikigami';
import { type AllyKitSkill } from '../../../config/allyKit';
import { ARENA, type Unit, type AllyHeroUnit, type ShikiOwner } from '../../arena/types';
import { makeTriKit, triAutoThink, triFoeThink, type ArenaHeroKit } from '../arenaKit';

/** Megumi làm chủ một thức thần: đơn vị tướng trên sân, hoặc Phó tướng. */
export function shikiOwner(sim: BattleSim, u: Unit): ShikiOwner | undefined {
  if (u.ownerId === null) return undefined;
  return sim.unit(u.ownerId) ?? sim.allyHeroes.find((a) => a.id === u.ownerId);
}

/** Đổi chủ thức thần khi Megumi chuyển giữa tướng chính và Phó tướng, chỉnh máu và công theo chỉ số vai mới. */
export function transferShikis(sim: BattleSim, fromId: number, from: { atk: number; maxHp: number }, to: ShikiOwner): void {
  const kAtk = to.atk / Math.max(1, from.atk);
  const kHp = to.maxHp / Math.max(1, from.maxHp);
  for (const u of sim.units) {
    if (!u.alive || !u.shiki || u.ownerId !== fromId) continue;
    const frac = u.hp / u.maxHp;
    u.ownerId = to.id;
    u.atk = Math.round(u.atk * kAtk * 10) / 10;
    u.maxHp = Math.max(1, Math.round(u.maxHp * kHp));
    u.hp = Math.max(1, Math.round(u.maxHp * frac));
  }
}

export function canSubSummon(sim: BattleSim, a: AllyHeroUnit, kind: 'next' | 'command' | 'grand' | 'channel'): boolean {
  const r = rosterOf(sim, a);
  const full = activeIds(r).length >= r.maxActive;
  if (kind === 'next') return !full && !!nextShiki(sim, a);
  if (kind === 'command' || kind === 'channel') return activeIds(r).length > 0;
  slotStatus(r, 'mahoraga', sim.time);
  return canSummonShiki(r, 'mahoraga', sim.time).ok || (!full && !!nextShiki(sim, a));
}

/** Megumi phó tướng ra chiêu: cùng luật với khi tự điều khiển, chỉ khác là máy tự bấm. */
export function subSummon(sim: BattleSim, a: AllyHeroUnit, sk: AllyKitSkill): void {
  if (sk.summon === 'next') {
    const id = nextShiki(sim, a);
    if (id) summonShikiUnit(sim, a, id);
  } else if (sk.summon === 'command') commandShikis(sim, a);
  else if (sk.summon === 'channel') empowerShikis(sim, a, MEGUMI_CHANNEL.subMs);
  else grandSummon(sim, a);
  const toX = a.x + a.facing * 80;
  sim.allyQueue.push({ type: 'assist', t: sim.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y, toX, toY: a.y, facing: a.facing, targets: [{ x: toX, y: a.y }], skillId: sk.skillId, slot: sk.slot });
}

export function rosterOf(sim: BattleSim, h: ShikiOwner): ShikiRoster {
  // Megumi phe ta chỉ có một bộ, dùng chung khi là tướng chính lẫn khi là Phó tướng.
  const key = 'team' in h ? h.id : sim.player.hero.id;
  let r = sim.shikiRosters.get(key);
  if (!r) {
    const tier = heroTierOf(h.level, HEROES.megumi);
    let unlocked: Partial<Record<ShikigamiId, boolean>>;
    if (sim.trial) unlocked = Object.fromEntries(SHIKIGAMI_IDS.map((id) => [id, true]));
    else if (sim.cur === sim.player || sim.cfg.duel) unlocked = sim.cfg.shikigami ?? { [DEFAULT_SHIKIGAMI]: true };
    // Megumi phe địch: thu phục theo bậc, không có Mahoraga.
    else unlocked = Object.fromEntries(SHIKIGAMI_IDS.slice(0, Math.min(5, tier + 1)).map((id) => [id, true]));
    r = createRoster(unlocked, tier);
    sim.shikiRosters.set(key, r);
  }
  return r;
}

export function shikiUnitOf(sim: BattleSim, owner: ShikiOwner, id: ShikigamiId): Unit | undefined {
  return sim.units.find((u) => u.alive && u.shiki === id && u.ownerId === owner.id);
}

/** Thức thần sẵn sàng kế tiếp cho phím 1 (Mahoraga để dành cho Đại Triệu Hồi hoặc bấm riêng). */
export function nextShiki(sim: BattleSim, h: ShikiOwner): ShikigamiId | null {
  const r = rosterOf(sim, h);
  for (const id of SHIKIGAMI_IDS) {
    if (id === 'mahoraga') continue;
    slotStatus(r, id, sim.time);
    if (canSummonShiki(r, id, sim.time).ok) return id;
  }
  return null;
}

export function summonShikiUnit(sim: BattleSim, h: ShikiOwner, id: ShikigamiId): Unit | null {
  if (!h.alive || sim.ended) return null;
  const r = rosterOf(sim, h);
  slotStatus(r, id, sim.time);
  const res = summonShiki(r, id, sim.time, (rid) => {
    const u = shikiUnitOf(sim, h, rid);
    return u ? u.hp / u.maxHp : 1;
  });
  if (!res) return null;
  if (res.recalled) {
    const old = shikiUnitOf(sim, h, res.recalled);
    if (old) vanishShiki(sim, old);
  }
  const d = SHIKIGAMI[id];
  const tm = totalityMult(r.totality);
  const maxHp = Math.max(1, Math.round(h.maxHp * d.hpMult * tm.hp));
  const n = activeIds(r).length;
  const offsets = [
    [h.facing * 80, -40],
    [h.facing * 80, 44],
    [h.facing * 130, 0],
  ];
  const [ox, oy] = offsets[(n - 1) % offsets.length];
  const u = sim.addUnit({
    team: 'team' in h ? h.team : 'hero',
    name: d.name,
    look: `shiki:${id}`,
    x: Math.min(ARENA.width - 40, Math.max(40, h.x + ox)),
    y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, h.y + oy)),
    hp: maxHp,
    atk: Math.round(h.atk * d.atkMult * tm.atk * 10) / 10,
    def: d.def + Math.round(h.level * 0.25),
    range: d.range,
    moveSpeed: d.moveSpeed,
    attackInterval: d.attackInterval,
    level: h.level,
  });
  u.hp = Math.max(1, Math.round(maxHp * res.hpFrac));
  u.ownerId = h.id;
  u.shiki = id;
  u.facing = h.facing;
  if (id === 'mahoraga') u.adapt = new Map();
  u.nextAttack = sim.time + 450;
  u.skillReady.special = sim.time + d.specialEveryMs * 0.5;
  sim.beginAction(u, 'shikiSpawn', 450);
  sim.emit({ type: 'shiki', t: sim.time, unit: u.id, owner: h.id, shiki: id, on: true });
  return u;
}

/** Thức thần rời sân mà không chết (thu về bóng, nhường ô, đổi tướng). */
export function vanishShiki(sim: BattleSim, u: Unit): void {
  if (!u.alive) return;
  if (u.id === sim.pilotShikiId) setPilot(sim, null);
  if (u.action) sim.cancelToken(u.action.token);
  u.action = null;
  u.alive = false;
  u.moving = false;
  sim.emit({ type: 'shiki', t: sim.time, unit: u.id, owner: u.ownerId ?? 0, shiki: u.shiki!, on: false });
}

/** Thu một thức thần đang trên sân về bóng, giữ máu. */
export function recallShikiUnit(sim: BattleSim, u: Unit): void {
  const owner = shikiOwner(sim, u);
  if (owner && u.shiki) recallShiki(rosterOf(sim, owner), u.shiki, sim.time, u.hp / u.maxHp);
  vanishShiki(sim, u);
}

/** Thức thần chết: hồi chiêu bắt đầu, cộng tầng Kế Thừa cho các con còn lại. */
export function onShikiDeath(sim: BattleSim, u: Unit): void {
  if (u.id === sim.pilotShikiId) setPilot(sim, null);
  const owner = shikiOwner(sim, u);
  if (!owner || !u.shiki) return;
  const r = rosterOf(sim, owner);
  const before = totalityMult(r.totality);
  shikiDied(r, u.shiki, sim.time);
  const after = totalityMult(r.totality);
  if (after.atk === before.atk) return;
  for (const o of sim.units) {
    if (!o.alive || o.ownerId !== owner.id || !o.shiki) continue;
    const add = Math.round((o.maxHp * after.hp) / before.hp) - o.maxHp;
    o.maxHp += add;
    o.hp += add;
    o.atk = Math.round(((o.atk * after.atk) / before.atk) * 10) / 10;
  }
  sim.emit({ type: 'totality', t: sim.time, unit: owner.id, stacks: r.totality });
}

/** Đánh thường của Megumi: bắn cầu bóng bay tới mục tiêu. */
export function startMegumiBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = MEGUMI_TUNING.basic;
  const a = sim.beginAction(h, 'megumiBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) return;
    const fromX = h.x + h.facing * 40;
    const fromY = h.y - 90;
    const travel = Math.round((Math.hypot(tgt.x - fromX, tgt.y - 70 - fromY) / t.projectileSpeed) * 1000);
    sim.emit({ type: 'orb', t: sim.time, unit: h.id, x: fromX, y: fromY, toX: tgt.x, toY: tgt.y - 70, travel });
    // Cầu bóng đã bay thì vẫn tới đích dù Megumi bị ngắt động tác.
    sim.schedule(sim.time + travel, 0, () => {
      if (tgt.alive && h.alive) combat.dealDamage(sim, h, tgt, t.mult, 'megumiOrb');
    });
  });
}

export function startMegumiSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = MEGUMI_SKILLS.summon;
  const id = nextShiki(sim, h);
  if (!id) return;
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'megumiSkill1', c.duration);
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'megumi', slot: 1, x: h.x, y: h.y, toX: h.x + h.facing * 80, toY: h.y, facing: h.facing });
  sim.schedule(a.start + c.at, a.token, () => summonShikiUnit(sim, h, id));
}

export function startMegumiSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = MEGUMI_SKILLS.command;
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'megumiSkill2', c.duration);
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'megumi', slot: 2, x: h.x, y: h.y, toX: h.x + h.facing * 120, toY: h.y, facing: h.facing });
  sim.schedule(a.start + c.at, a.token, () => {
    commandShikis(sim, h);
  });
}

/** Hiệu Lệnh Bóng: thức thần tung ngay chiêu riêng và đánh nhanh hơn. */
export function commandShikis(sim: BattleSim, h: ShikiOwner): void {
  for (const u of sim.units) {
    if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
    u.buffUntil = sim.time + MEGUMI_SKILLS.command.buffMs;
    u.skillReady.special = sim.time;
  }
}

/** Cường hóa mọi thức thần của `h` thêm `ms`. Trả về số con được cường hóa. */
export function empowerShikis(sim: BattleSim, h: ShikiOwner, ms: number): number {
  let n = 0;
  for (const u of sim.units) {
    if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
    u.empowerUntil = Math.max(u.empowerUntil, sim.time + ms);
    n++;
  }
  return n;
}

export function startMegumiChannel(sim: BattleSim): void {
  const h = sim.hero;
  h.skillReady.channel = sim.time + MEGUMI_CHANNEL.cooldown;
  if (h === sim.player.hero) sim.channelByHand = false;
  if (h === sim.player.hero && sim.pilotShikiId === null) sim.moveOrder = null;
  sim.beginAction(h, 'megumiChannel', MEGUMI_CHANNEL.duration);
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'megumi', slot: 4, x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
}

export function stopMegumiChannel(sim: BattleSim, h: Unit): void {
  if (h.action?.kind !== 'megumiChannel') return;
  sim.cancelToken(h.action.token);
  h.action = null;
}

export function startMegumiSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = MEGUMI_SKILLS.grand;
  h.energy -= c.cost;
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'megumiSkill3', c.duration);
  h.nextAttack = a.end + 60;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'megumi', slot: 3, x: h.x, y: h.y, toX: h.x + h.facing * 120, toY: h.y, facing: h.facing });
  sim.schedule(a.start + c.at, a.token, () => {
    grandSummon(sim, h);
  });
}

/** Đại Triệu Hồi: gọi Mahoraga nếu được, lấp đầy các ô, hồi máu mọi thức thần. */
export function grandSummon(sim: BattleSim, h: ShikiOwner): void {
  const r = rosterOf(sim, h);
  slotStatus(r, 'mahoraga', sim.time);
  if (canSummonShiki(r, 'mahoraga', sim.time).ok) summonShikiUnit(sim, h, 'mahoraga');
  while (activeIds(r).length < r.maxActive) {
    const id = nextShiki(sim, h);
    if (!id || !summonShikiUnit(sim, h, id)) break;
  }
  for (const u of sim.units) {
    if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
    const heal = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * MEGUMI_SKILLS.grand.healPct));
    if (heal > 0) {
      u.hp += heal;
      sim.emit({ type: 'heroHeal', t: sim.time, unit: u.id, amount: heal });
    }
  }
}

export function canMegumiSkill(sim: BattleSim, slot: 1 | 2): { ok: boolean; reason?: string } {
  const h = sim.hero;
  if (slot === 1) {
    const r = rosterOf(sim, h);
    // Đủ ô thì phím 1 (và tự đánh) không gọi thêm, để không đẩy con đang đánh về bóng. Đổi con thì bấm ở thanh bóng.
    if (activeIds(r).length >= r.maxActive) return { ok: false, reason: 'Đã đủ thức thần trên sân' };
    if (!nextShiki(sim, h)) return { ok: false, reason: activeIds(r).length ? 'Không còn thức thần sẵn sàng' : 'Thức thần đang hồi' };
  }
  if (slot === 2 && !sim.units.some((u) => u.alive && u.ownerId === h.id && u.shiki)) return { ok: false, reason: 'Chưa có thức thần trên sân' };
  return { ok: true };
}

export function playerMahoraga(sim: BattleSim): Unit | undefined {
  if (sim.player.heroId !== 'megumi') return undefined;
  return shikiUnitOf(sim, sim.player.hero, 'mahoraga');
}

export function setPilot(sim: BattleSim, m: Unit | null): void {
  const was = sim.pilotShikiId;
  sim.pilotShikiId = m ? m.id : null;
  sim.pilotPending = null;
  sim.moveOrder = null;
  sim.holdUntil = 0;
  if (was !== sim.pilotShikiId) sim.emit({ type: 'pilot', t: sim.time, unit: m?.id ?? was ?? 0, on: !!m });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) =>
    makeTriKit(def, (h, t) => startMegumiBasic(sim, h, t), () => startMegumiSkill1(sim), () => startMegumiSkill2(sim), () => startMegumiSkill3(sim)),
  canSkillExtra: (sim, slot) => canMegumiSkill(sim, slot),
  // Như tướng 3 chiêu khác; không còn gì để bấm thì Trấn Bóng truyền sức cho thức thần.
  autoThink(sim, _h, d) {
    if (!triAutoThink(sim, d) && !sim.canSkill1().ok && d <= 600 && sim.canChannel().ok) startMegumiChannel(sim);
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near),
  onSwapOut: (sim) => setPilot(sim, null),
  // Thức thần ở lại sân, đi theo Megumi sang vai mới.
  onBecameSub: (sim, fromId, from, to) => transferShikis(sim, fromId, from, to),
  onBecameCommander: (sim, fromId, from, to) => transferShikis(sim, fromId, from, to),
  // Megumi gục khi làm Phó tướng: thức thần về bóng, riêng Mahoraga ở lại sân đánh tiếp.
  onAllyDown(sim, a) {
    for (const u of sim.units) if (u.alive && u.shiki && u.shiki !== 'mahoraga' && u.ownerId === a.id) recallShikiUnit(sim, u);
  },
};
