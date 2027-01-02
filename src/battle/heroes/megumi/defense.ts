/** Megumi ở Bảo vệ thành và Công thành: gọi, ra lệnh, truyền sức và chuyển giao thức thần; điều khiển Mahoraga. */
import type { DefenseSim } from '../../DefenseSim';
import * as shikiDef from './defenseShiki';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { HEROES, heroTierOf } from '../../../config/heroes';
import {
  DEFAULT_SHIKIGAMI,
  MEGUMI_CHANNEL,
  MEGUMI_HOLD,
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
import type { AllyHeroUnit } from '../../BattleSim';
import { COMMANDER, FIELD } from '../../../config/defense';
import { SHIKI_KIND, type DefenseSide, type DefenseUnit } from '../../defense/types';
import type { DefenseHeroKit } from '../defenseKit';

/**
 * Megumi ở Bảo vệ thành và Công thành dùng đúng bộ chiêu Vượt ải: thức thần đứng trên sân.
 * Phím 1 gọi thức thần sẵn sàng kế tiếp, phím 2 Hiệu Lệnh Bóng, phím 3 Đại Triệu Hồi (gọi Mahoraga nếu đã thu phục,
 * lấp đầy ô và hồi máu thức thần). Thanh bóng gọi ra / thu về từng con. Logic thức thần chép theo BattleSim,
 * chỉ thay khoảng cách và mục tiêu theo sân này. Người chơi nắm được Mahoraga bằng phím F như ở Vượt ải.
 * Megumi gục thì Mahoraga vẫn ở lại sân đánh tiếp (và vẫn điều khiển được), các con khác về bóng.
 */
export function castMegumiSkill(sim: DefenseSim, slot: 1 | 2 | 3): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  if (slot === 1) {
    const cfg = MEGUMI_SKILLS.summon;
    const id = nextShiki(sim);
    if (!id) return;
    st.cooldowns.skill1 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill1', cfg.duration, c.x + c.facing * 80, c.y, { anchored: true }, 1);
    sim.schedule(cfg.at, cast.token, () => summonShikiUnit(sim, id));
  } else if (slot === 2) {
    const cfg = MEGUMI_SKILLS.command;
    st.cooldowns.skill2 = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill2', cfg.duration, c.x + c.facing * 120, c.y, { anchored: true }, 2);
    sim.schedule(cfg.at, cast.token, () => {
      commandShikis(sim);
    });
  } else {
    const cfg = MEGUMI_SKILLS.grand;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = sim.time + cfg.cooldown;
    const cast = cmd.beginCast(sim, 'skill3', cfg.duration, c.x + c.facing * 120, c.y, { anchored: true }, 3);
    sim.schedule(cfg.at, cast.token, () => {
      grandSummon(sim, c);
    });
  }
}

/** Hiệu Lệnh Bóng: thức thần tung ngay chiêu riêng và đánh nhanh hơn. */
export function commandShikis(sim: DefenseSim, side: DefenseSide = 'ally'): void {
  for (const u of sim.shikiUnits(side)) {
    u.shiki!.buffUntil = sim.time + MEGUMI_SKILLS.command.buffMs;
    u.shiki!.specialAt = sim.time;
  }
}

export function empowerShikis(sim: DefenseSim, ms: number, side: DefenseSide = 'ally'): void {
  for (const u of sim.shikiUnits(side)) u.shiki!.empowerUntil = Math.max(u.shiki!.empowerUntil, sim.time + ms);
}

export function startChannel(sim: DefenseSim): void {
  const c = sim.commander!;
  sim.channelReadyAt = sim.time + MEGUMI_CHANNEL.cooldown;
  sim.channelByHand = false;
  if (sim.pilotShikiId === null) sim.moveOrder = null;
  cmd.beginCast(sim, 'channel', MEGUMI_CHANNEL.duration, c.x, c.y, {}, 4);
}

export function stopChannel(sim: DefenseSim): void {
  const st = sim.cmdState;
  if (st?.cast?.kind !== 'channel') return;
  sim.cancelToken(st.cast.token);
  st.cast = null;
  if (sim.commander) sim.commander.actionEnd = sim.time;
}

/** Đại Triệu Hồi: gọi Mahoraga nếu được, lấp đầy các ô, hồi máu mọi thức thần. */
export function grandSummon(sim: DefenseSim, from: DefenseUnit | AllyHeroUnit, side: DefenseSide = 'ally'): void {
  const r = shikiRoster(sim, side);
  slotStatus(r, 'mahoraga', sim.time);
  if (canSummonShiki(r, 'mahoraga', sim.time).ok) summonShikiUnit(sim, 'mahoraga', side);
  while (activeIds(r).length < r.maxActive) {
    const id = nextShiki(sim, side);
    if (!id || !summonShikiUnit(sim, id, side)) break;
  }
  for (const u of sim.shikiUnits(side)) shikiDef.healShiki(sim, from, u, Math.round(u.maxHp * MEGUMI_SKILLS.grand.healPct));
}

/** Megumi của một phe: tướng thống lĩnh hoặc Phó tướng bên ta, tướng trấn thủ bên địch. */
export function megumiBody(sim: DefenseSim, side: DefenseSide = 'ally'): DefenseUnit | AllyHeroUnit | undefined {
  if (side === 'enemy') return sim.units.find((u) => u.guard?.heroId === 'megumi');
  return isMegumiCommander(sim) ? (sim.commander ?? undefined) : sim.allyHeroes.find((a) => a.heroId === 'megumi');
}

/** Megumi đổi vai: thức thần theo chủ mới, chỉnh máu và công theo chỉ số vai mới. */
export function transferShikis(sim: DefenseSim, from: { atk: number; maxHp: number }, to: DefenseUnit | AllyHeroUnit): void {
  const kAtk = to.atk / Math.max(1, from.atk);
  const kHp = to.maxHp / Math.max(1, from.maxHp);
  for (const u of sim.shikiUnits()) {
    const frac = u.hp / u.maxHp;
    u.shiki!.ownerId = to.id;
    u.atk = Math.round(u.atk * kAtk * 10) / 10;
    u.maxHp = Math.max(1, Math.round(u.maxHp * kHp));
    u.hp = Math.max(1, Math.round(u.maxHp * frac));
  }
}

export function canSubSummon(sim: DefenseSim, kind: 'next' | 'command' | 'grand' | 'channel', side: DefenseSide = 'ally'): boolean {
  if (kind === 'next') return canMegumiSkill(sim, 1, side).ok;
  if (kind === 'command' || kind === 'channel') return canMegumiSkill(sim, 2, side).ok;
  const r = shikiRoster(sim, side);
  slotStatus(r, 'mahoraga', sim.time);
  return canSummonShiki(r, 'mahoraga', sim.time).ok || canMegumiSkill(sim, 1, side).ok;
}

/** Megumi phó tướng hoặc trấn thủ ra chiêu: cùng luật với khi tự điều khiển, chỉ khác là máy tự bấm. */
export function subSummon(sim: DefenseSim, a: AllyHeroUnit | DefenseUnit, sk: AllyKitSkill, side: DefenseSide = 'ally'): void {
  if (sk.summon === 'next') {
    const id = nextShiki(sim, side);
    if (id) summonShikiUnit(sim, id, side);
  } else if (sk.summon === 'command') commandShikis(sim, side);
  else if (sk.summon === 'channel') empowerShikis(sim, MEGUMI_CHANNEL.subMs, side);
  else grandSummon(sim, a, side);
  const toX = a.x + a.facing * 80;
  const queue = side === 'ally' ? sim.allyQueue : sim.guardQueue;
  queue.push({ type: 'assist', t: sim.time, allyId: a.id, heroId: 'megumi', x: a.x, y: a.y, toX, toY: a.y, facing: a.facing, targets: [{ x: toX, y: a.y }], skillId: sk.skillId, slot: sk.slot });
}

export function shikiRoster(sim: DefenseSim, side: DefenseSide = 'ally'): ShikiRoster {
  if (side === 'enemy') {
    const tier = heroTierOf(megumiBody(sim, 'enemy')?.level ?? 1, HEROES.megumi);
    const owned = sim.cfg.foeShikigami ?? [DEFAULT_SHIKIGAMI];
    return (sim.foeRoster ??= createRoster(Object.fromEntries(owned.map((id) => [id, true])), tier));
  }
  if (!sim.megumiRoster) {
    const lv = megumiBody(sim)?.level ?? 1;
    sim.megumiRoster = createRoster(sim.cfg.shikigami ?? { [DEFAULT_SHIKIGAMI]: true }, heroTierOf(lv, HEROES.megumi));
  }
  return sim.megumiRoster;
}

export function isMegumiCommander(sim: DefenseSim): boolean {
  return sim.cmdState?.heroId === 'megumi';
}

export function shikiUnitOf(sim: DefenseSim, id: ShikigamiId, side: DefenseSide = 'ally'): DefenseUnit | undefined {
  return sim.units.find((u) => u.alive && u.side === side && u.shiki?.id === id);
}

/** Thức thần sẵn sàng kế tiếp cho phím 1 (Mahoraga để dành cho Đại Triệu Hồi hoặc bấm riêng). */
export function nextShiki(sim: DefenseSim, side: DefenseSide = 'ally'): ShikigamiId | null {
  const r = shikiRoster(sim, side);
  for (const id of SHIKIGAMI_IDS) {
    if (id === 'mahoraga') continue;
    slotStatus(r, id, sim.time);
    if (canSummonShiki(r, id, sim.time).ok) return id;
  }
  return null;
}

export function canMegumiSkill(sim: DefenseSim, slot: 1 | 2, side: DefenseSide = 'ally'): { ok: boolean; reason?: string } {
  if (slot === 1) {
    const r = shikiRoster(sim, side);
    // Đủ ô thì phím 1 (và tự đánh) không gọi thêm, để không đẩy con đang đánh về bóng. Đổi con thì bấm ở thanh bóng.
    if (activeIds(r).length >= r.maxActive) return { ok: false, reason: 'Đã đủ thức thần trên sân' };
    if (!nextShiki(sim, side)) return { ok: false, reason: activeIds(r).length ? 'Không còn thức thần sẵn sàng' : 'Thức thần đang hồi' };
  }
  if (slot === 2 && !sim.shikiUnits(side).length) return { ok: false, reason: 'Chưa có thức thần trên sân' };
  return { ok: true };
}

export function summonShikiUnit(sim: DefenseSim, id: ShikigamiId, side: DefenseSide = 'ally'): DefenseUnit | null {
  const c = megumiBody(sim, side);
  if (!c || !c.alive || sim.ended) return null;
  const r = shikiRoster(sim, side);
  slotStatus(r, id, sim.time);
  const res = summonShiki(r, id, sim.time, (rid) => {
    const u = shikiUnitOf(sim, rid, side);
    return u ? u.hp / u.maxHp : 1;
  });
  if (!res) return null;
  if (res.recalled) {
    const old = shikiUnitOf(sim, res.recalled, side);
    if (old) vanishShiki(sim, old);
  }
  const d = SHIKIGAMI[id];
  const tm = totalityMult(r.totality);
  const ds = MEGUMI_TUNING.defenseShiki;
  const maxHp = Math.max(1, Math.round(c.maxHp * d.hpMult * tm.hp * ds.hp));
  const n = activeIds(r).length;
  const offsets = [
    [c.facing * 80, -40],
    [c.facing * 80, 44],
    [c.facing * 130, 0],
  ];
  const [ox, oy] = offsets[(n - 1) % offsets.length];
  const u = sim.add({
    side,
    kind: SHIKI_KIND,
    hero: null,
    enemyType: null,
    look: `shiki:${id}`,
    name: d.name,
    x: Math.max(FIELD.gateX - 20, Math.min(sim.maxUnitX(), c.x + ox)),
    y: Math.max(sim.laneTop, Math.min(sim.laneBottom, c.y + oy)),
    hp: maxHp,
    atk: Math.round(c.atk * d.atkMult * tm.atk * ds.atk * 10) / 10,
    def: d.def + Math.round(c.level * 0.25),
    heal: 0,
    level: c.level,
    speed: d.moveSpeed * COMMANDER.speedMult,
    range: d.range,
    cooldownMs: d.attackInterval,
    windupMs: d.hitAt,
    actionMs: d.attackMs,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  u.hp = Math.max(1, Math.round(maxHp * res.hpFrac));
  u.facing = c.facing;
  u.shiki = {
    id,
    ownerId: c.id,
    action: null,
    moveSince: sim.time,
    nextAttack: sim.time + 450,
    attackInterval: d.attackInterval,
    specialAt: sim.time + d.specialEveryMs * 0.5,
    mReady: [0, 0, 0],
    cycle: 0,
    swings: 0,
    buffUntil: 0,
    empowerUntil: 0,
    adapt: id === 'mahoraga' ? new Map() : null,
  };
  shikiDef.beginShikiAction(sim, u, 'shikiSpawn', 450);
  sim.events.push({ type: 'shiki', t: sim.time, unit: u.id, shiki: id, on: true });
  return u;
}

/** Thức thần rời sân mà không chết (thu về bóng, nhường ô, đổi tướng, Megumi gục). */
export function vanishShiki(sim: DefenseSim, u: DefenseUnit): void {
  const b = u.shiki;
  if (!u.alive || !b) return;
  if (u.id === sim.pilotShikiId) setPilot(sim, null);
  if (b.action) sim.cancelToken(b.action.token);
  b.action = null;
  u.alive = false;
  u.deadAt = sim.time;
  u.moving = false;
  u.impact = 0;
  sim.events.push({ type: 'shiki', t: sim.time, unit: u.id, shiki: b.id, on: false });
}

/** Thu một thức thần về bóng, giữ máu. */
export function recallShikiUnit(sim: DefenseSim, u: DefenseUnit): void {
  if (u.shiki) recallShiki(shikiRoster(sim, u.side), u.shiki.id, sim.time, u.hp / u.maxHp);
  vanishShiki(sim, u);
}

export function recallAllShiki(sim: DefenseSim, keep?: ShikigamiId, side: DefenseSide = 'ally'): void {
  for (const u of sim.shikiUnits(side)) if (u.shiki?.id !== keep) recallShikiUnit(sim, u);
}

/** Thức thần chết: hồi chiêu bắt đầu, cộng tầng Kế Thừa cho các con còn lại. */
export function onShikiDeath(sim: DefenseSim, u: DefenseUnit): void {
  const b = u.shiki;
  if (!b) return;
  if (u.id === sim.pilotShikiId) setPilot(sim, null);
  if (b.action) sim.cancelToken(b.action.token);
  b.action = null;
  const r = shikiRoster(sim, u.side);
  const before = totalityMult(r.totality);
  shikiDied(r, b.id, sim.time);
  const after = totalityMult(r.totality);
  if (after.atk === before.atk) return;
  for (const o of sim.shikiUnits(u.side)) {
    const add = Math.round((o.maxHp * after.hp) / before.hp) - o.maxHp;
    o.maxHp += add;
    o.hp += add;
    o.atk = Math.round(((o.atk * after.atk) / before.atk) * 10) / 10;
  }
  sim.events.push({ type: 'totality', t: sim.time, unit: b.ownerId, stacks: r.totality });
}

export function playerMahoraga(sim: DefenseSim): DefenseUnit | undefined {
  if (!isMegumiCommander(sim)) return undefined;
  return shikiUnitOf(sim, 'mahoraga');
}

export function setPilot(sim: DefenseSim, m: DefenseUnit | null): void {
  const was = sim.pilotShikiId;
  sim.pilotShikiId = m ? m.id : null;
  sim.pilotPending = null;
  sim.pilotMoveOrder = null;
  sim.pilotHoldUntil = 0;
  sim.moveOrder = null;
  sim.holdUntil = 0;
  // Công thành: nắm Mahoraga thì Megumi đứng giữ chỗ hiện tại và tự đánh.
  if (m && sim.lane) sim.setCommanderMove(0, 0);
  if (was !== sim.pilotShikiId) sim.events.push({ type: 'pilot', t: sim.time, unit: m?.id ?? was ?? 0, on: !!m });
}

/**
 * Megumi giữ thành tự nghĩ (chạy cả khi tắt Tự chiêu tướng): Đại Triệu Hồi khi địch đông, gọi thêm thức thần,
 * về tới chỗ đứng thì giữ Trấn Bóng cho thức thần mạnh hơn và hồi máu.
 */
export function holdThink(sim: DefenseSim): void {
  const c = sim.commander!;
  if (sim.enemies().length >= MEGUMI_HOLD.grandFoes && sim.canSkill3().ok) sim.requestSkill3();
  else if (sim.canSkill1().ok) sim.requestSkill1();
  else if (Math.abs(c.x - sim.megumiHomeX()) <= MEGUMI_HOLD.channelNear && sim.shikiUnits().length && sim.canChannel().ok) startChannel(sim);
}

export const defenseKit: DefenseHeroKit = {
  castSkill: castMegumiSkill,
  // Thức thần tự đánh công trình nên chiêu của Megumi không lan sang công trình.
  skillSplashesStructures: () => false,
  canSkillExtra: (sim, slot) => canMegumiSkill(sim, slot),
  // Gọi thức thần trước, Đại Triệu Hồi khi quái đông hoặc đã áp sát, Hiệu Lệnh khi thức thần đang đánh.
  autoThink(sim, { foes, dist }) {
    if ((foes.length >= 3 || dist <= 300) && sim.canSkill3().ok) sim.requestSkill3();
    else if (sim.canSkill1().ok) sim.requestSkill1();
    else if (dist <= 420 && sim.canSkill2().ok) sim.requestSkill2();
    else if (dist <= 600 && sim.canChannel().ok) startChannel(sim);
  },
  // Megumi gục: các thức thần khác về bóng, riêng Mahoraga ở lại sân đánh tiếp (vẫn chiếm ô, Megumi hồi sinh không gọi thêm được).
  onDown: (sim) => recallAllShiki(sim, 'mahoraga'),
  onSideDown: (sim, side) => recallAllShiki(sim, 'mahoraga', side),
  onSwapOut: (sim) => setPilot(sim, null),
  // Thức thần ở lại sân, đi theo Megumi sang vai mới.
  onBecameSub: (sim, from, to) => transferShikis(sim, from, to),
  onBecameCommander: (sim, from, to) => transferShikis(sim, from, to),
};
