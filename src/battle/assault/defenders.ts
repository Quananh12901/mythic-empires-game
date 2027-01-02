/** Quân và tướng giữ làng: lính đứng gác đúng chỗ đã xếp, địch tới gần thì xông ra; tướng lĩnh canh quanh Nhà chính. */
import { troopDef, troopStats } from '../../config/army';
import { ALLY_SKILL_GAP_MS, allyKitFor, formMods, keepForm, settleMoving, subKitFor, takeForm } from '../../config/allyKit';
import { raidTraits } from '../../config/assault';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { isSilenced } from '../../config/counters';
import { chaseTick } from '../../config/kael';
import { heroSpots, type GuardLayout, type GuardPost } from '../../systems/garrison';
import * as combat from '../defense/combat';
import { chillMult } from '../defense/fort';
import * as guards from '../defense/guards';
import * as solo from '../defense/solo';
import { fitField } from '../defense/subCommanders';
import type { DefenseSide, DefenseUnit, GuardFoe } from '../defense/types';
import * as megumiDef from '../heroes/megumi/defense';
import type { AssaultSim } from './AssaultSim';
import { tilesBetween, toField, toTile, type Pt } from './grid';
import { guardWay, unstick, walkTo } from './move';
import { isAirborne } from './towers';
import { lastWaveIn } from './waves';

/** Lính giữ làng đuổi kẻ địch tối đa chừng này ô quanh chỗ gác, tướng lĩnh quanh chỗ đứng của mình. */
const CHASE_TILES = 9;
const KEEPER_TILES = 11;

/** Đặt toàn bộ quân giữ làng vào chỗ đã xếp. */
export function setupGarrison(sim: AssaultSim): void {
  for (const p of sim.raid.garrison.posts) placeGuard(sim, p);
}

/** Đặt một lính gác. Chỗ đó vướng công trình thì đứng ở ô trống gần nhất. */
export function placeGuard(sim: AssaultSim, p: GuardPost): DefenseUnit {
  const at = sim.flies(p.kind) ? { x: p.x, y: p.y } : sim.grid.nearestOpen(p.x, p.y);
  const g = sim.raid.garrison;
  const u = spawnSoldier(sim, sim.homeSide, p.kind, g.levels?.[p.kind] ?? g.level, g.power ?? 0, at);
  sim.mind(u.id).home = at;
  u.facing = sim.outward(u.x);
  return u;
}

/** Nhấc một lính gác khỏi sân (lúc đang xếp quân). */
export function removeGuard(sim: AssaultSim, id: number): void {
  const i = sim.units.findIndex((u) => u.id === id);
  if (i >= 0) sim.units.splice(i, 1);
  sim.forgetMind(id);
}

/** Ai đang đứng gác ở đâu, theo chỗ đã xếp. */
export function layoutNow(sim: AssaultSim): GuardLayout {
  const troops: GuardPost[] = [];
  for (const u of sim.units) {
    if (!u.alive || u.side !== sim.homeSide || u.kind < 0 || u.shiki || sim.structs.has(u.id)) continue;
    const p = sim.mind(u.id).home ?? toTile(u.x, u.y);
    troops.push({ kind: u.kind, x: p.x, y: p.y });
  }
  return { heroes: [...sim.homeOf].map(([heroId, p]) => ({ heroId, x: p.x, y: p.y })), troops };
}

/** Đặt tướng giữ làng của làng địch: đứng theo chỗ đã xếp, không có thì vây quanh Nhà chính. */
export function setupKeepers(sim: AssaultSim): void {
  const list = sim.raid.keepers ?? [];
  if (!list.length) return;
  const spots = heroSpots(sim.raid.plan.buildings, list.length);
  const from = sim.units.length;
  // spawnGuards nhận tối đa ba người một lần.
  for (let i = 0; i < list.length; i += 3) {
    guards.spawnGuards(
      sim,
      list.slice(i, i + 3).map((k, j) => {
        const p = sim.grid.nearestOpen(k.x ?? spots[i + j].x, k.y ?? spots[i + j].y);
        return { heroId: k.heroId, level: k.level, ...toField(p.x, p.y) };
      }),
    );
  }
  const power = sim.raid.keeperPower ?? 1;
  for (const u of sim.units.slice(from)) {
    u.name = u.name.replace('trấn thủ', 'giữ làng');
    u.facing = u.x >= sim.midX ? 1 : -1;
    if (power === 1) continue;
    u.maxHp = Math.round(u.maxHp * power);
    u.hp = u.maxHp;
    u.atk = Math.round(u.atk * power);
  }
}

/** Dựng một lính của phe `side` tại ô `at`. */
export function spawnSoldier(sim: AssaultSim, side: DefenseSide, kind: number, level: number, power: number, at: Pt): DefenseUnit {
  const def = troopDef(kind);
  const st = troopStats(kind, level, power);
  const p = toField(at.x, at.y);
  const u = sim.add({
    side,
    kind,
    hero: null,
    enemyType: null,
    look: `troop:${kind}`,
    name: def.name,
    x: p.x,
    y: p.y,
    hp: st.hp,
    atk: st.atk,
    def: st.def,
    heal: st.heal,
    level: st.level,
    speed: 0,
    range: 0,
    cooldownMs: def.cooldownMs,
    windupMs: def.windupMs,
    actionMs: def.actionMs,
    aoeRadius: def.aoeRadius ?? 0,
    weakenMs: def.weakenMs ?? 0,
    taunt: !!def.taunt,
  });
  u.next = sim.time + 350;
  return u;
}

/** Lãnh Địa Mặt Trăng của Chú Cuội phe này đang mở. */
const moonOf = (sim: AssaultSim, side: DefenseSide): boolean => (side === 'ally' ? sim.isMoonDomainActive() : sim.isFoeMoonActive());
const against = (side: DefenseSide): DefenseSide => (side === 'ally' ? 'enemy' : 'ally');

/** Lãnh Địa Mặt Trăng: phe mở trăng ra đòn nhanh hơn, phe kia ra đòn và đi chậm lại. Đang Xung phong cũng ra đòn nhanh hơn. */
export function moonCooldown(sim: AssaultSim, u: DefenseUnit, cd: number): number {
  const t = CHUCUOI_TUNING.caydalentrang;
  const rush = sim.rushAspd(u.side);
  if (rush) cd = Math.max(220, Math.round(cd / (1 + rush)));
  if (moonOf(sim, u.side)) cd = Math.max(220, Math.round(cd / (1 + t.allyAspdBonus)));
  return moonOf(sim, against(u.side)) ? Math.round(cd / t.enemyAtkSpeedMult) : cd;
}

/** Hệ số bước chân: bị làm chậm, nhiễm lạnh, đêm trăng của phe kia, và lúc Xung phong. */
export function pace(sim: AssaultSim, u: DefenseUnit): number {
  const slow = sim.time < u.slowedUntil ? CHUCUOI_TUNING.tramcanhda.slowFactor : 1;
  const moon = moonOf(sim, against(u.side)) ? CHUCUOI_TUNING.caydalentrang.enemyMoveMult : 1;
  return slow * moon * chillMult(sim, u) * sim.rushMove(u.side);
}

/** Mã mục tiêu trong `DefenseUnit.target`: Phó tướng là số âm. */
export const targetId = (f: GuardFoe): number => ('kind' in f ? f.id : -f.id);

/** Kẻ tấn công gần nhất mà người này đánh được, trong `leash` ô quanh chỗ gác. */
export function nearestRaider(sim: AssaultSim, u: { x: number; y: number }, home: Pt, leash: number, reach: number, hitsAir: boolean): GuardFoe | null {
  let best: GuardFoe | null = null;
  let bd = Infinity;
  const h = toField(home.x, home.y);
  for (const f of sim.raiders()) {
    if (!f.alive || (!hitsAir && isAirborne(sim, f))) continue;
    const d = tilesBetween(u.x, u.y, f.x, f.y);
    if (d >= bd || (d > reach && tilesBetween(h.x, h.y, f.x, f.y) > leash)) continue;
    bd = d;
    best = f;
  }
  return best;
}

/** Đồng đội biết đánh ở gần nhất, để lính hồi máu đi theo. */
function nearestMate(sim: AssaultSim, u: DefenseUnit): GuardFoe | null {
  let best: GuardFoe | null = null;
  let bd = Infinity;
  for (const f of sim.homeFolk()) {
    if (f === u || !f.alive || ('kind' in f && (f.shiki || (f.heal > 0 && f.atk === 0)))) continue;
    const d = tilesBetween(u.x, u.y, f.x, f.y);
    if (d >= bd) continue;
    bd = d;
    best = f;
  }
  return best;
}

function garrisonAct(sim: AssaultSim, u: DefenseUnit, dt: number): void {
  u.moving = false;
  if (sim.time < u.stunnedUntil) {
    u.impact = 0;
    return;
  }
  if (u.impact) {
    if (sim.time >= u.impact) {
      u.impact = 0;
      combat.resolve(sim, u);
    }
    return;
  }
  if (sim.time < u.actionEnd) return;
  const t = raidTraits(u.kind);
  const m = sim.mind(u.id);
  const at = toTile(u.x, u.y);
  const healer = u.heal > 0 && u.atk === 0;
  const walk = sim.flies(u.kind) ? 'fly' : 'guard';
  if (sim.time >= m.thinkAt) {
    m.thinkAt = sim.time + 240 + (u.id % 5) * 14;
    const home = (m.home ??= at);
    // Trên sân trống và với viện binh của làng: không gác chỗ nào cả, tìm địch khắp nơi.
    const free = !!sim.field || !!m.hunts;
    if (healer) m.foe = sim.army(u.side).filter((o) => o !== u && o.hp < o.maxHp && !(o.heal > 0 && o.atk === 0)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? null;
    else {
      const near = (leash: number, air = walk === 'fly' || t.range > 2) => nearestRaider(sim, u, home, leash, t.range, air);
      m.foe = combat.taunter(sim, u) ?? near(free ? Infinity : CHASE_TILES) ?? (free ? near(Infinity, true) : null);
      // Giữ làng: không còn đợt nào nữa thì khỏi gác, cả làng ra đuổi nốt kẻ còn sót.
      if (!m.foe && lastWaveIn(sim)) m.foe = near(Infinity);
    }
    // Lính hồi máu không có chỗ gác thì đi theo đồng đội gần nhất thay vì đứng chờ ở chỗ cũ.
    const mate = healer && !m.foe && free ? nearestMate(sim, u) : null;
    const goal = m.foe ? toTile(m.foe.x, m.foe.y) : mate ? (tilesBetween(u.x, u.y, mate.x, mate.y) > 2.6 ? toTile(mate.x, mate.y) : at) : home;
    m.way = walk === 'fly' ? goal : guardWay(sim, at, goal);
  }
  const f = m.foe;
  if (f?.alive) {
    const slack = u.target === targetId(f) && sim.time < u.next + 600 ? 0.95 : 0.45;
    if (tilesBetween(u.x, u.y, f.x, f.y) <= t.range + slack) {
      if (Math.abs(f.x - u.x) > 2) u.facing = f.x >= u.x ? 1 : -1;
      if (sim.time < u.next) return;
      const cd = moonCooldown(sim, u, u.cooldownMs);
      u.target = targetId(f);
      u.actionStart = sim.time;
      u.impact = sim.time + u.windupMs;
      u.actionEnd = sim.time + Math.min(u.actionMs, cd);
      u.next = sim.time + cd;
      m.hitX = f.x;
      m.hitY = f.y;
      return;
    }
  }
  if (!m.way || (u.rootedUntil !== undefined && sim.time < u.rootedUntil)) return;
  if (!f && Math.hypot(m.way.x - at.x, m.way.y - at.y) < 0.2) return;
  if (walkTo(sim, u, at, m.way, (t.speed * pace(sim, u) * dt) / 1000, walk) < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

/** Kael địch hóa rồng chạy Long Thần Truy Kích giữa hai nhịp đấm. Quanh đó hết người thì thu quyền. */
function chase(sim: AssaultSim, u: DefenseUnit): void {
  const g = u.guard!;
  const on = chaseTick(g, u, sim.time - u.actionStart, {
    foes: guards.guardFoes(sim).filter((f) => f.alive),
    wide: (f) => sim.bulkReach(u, f),
    fit: (p) => fitField(sim, p),
    lock: (f) => (g.foe = f),
    last: (f) => 'kind' in f && !!f.struct,
  });
  if (!on) u.impact = u.actionEnd = 0;
}

/** Đòn đang vung và trạng thái choáng của một tướng địch. Trả về true khi nhịp này tướng rảnh tay. */
export function heroReady(sim: AssaultSim, u: DefenseUnit): boolean {
  const g = u.guard!;
  u.moving = false;
  if (g.cast?.chase && sim.time < u.actionEnd) chase(sim, u);
  if (u.impact && sim.time >= u.impact) {
    u.impact = 0;
    guards.resolveGuardAction(sim, u);
  }
  if (!keepForm(g, sim.time, u.actionEnd, g.cast, g.cd) && sim.time < u.stunnedUntil) {
    u.impact = 0;
    u.actionEnd = 0;
    g.action = null;
    return false;
  }
  solo.tick(sim, solo.fighterOf(u));
  if (sim.time < u.actionEnd) return false;
  if (g.cast?.chase) unstick(sim, u, u.side === sim.homeSide);
  if (sim.cfg.foeFullKit) takeForm(g, u.level, g.cast, g.cd, sim.time);
  g.action = null;
  g.cast = null;
  return true;
}

/** Tướng địch đánh `foe`: tung chiêu khi hồi xong, không thì đánh thường. Trả về false khi còn phải đi tới. */
export function heroStrike(sim: AssaultSim, u: DefenseUnit, foe: GuardFoe, range: number, aspd: number, skills = true): boolean {
  const g = u.guard!;
  const dist = Math.hypot(foe.x - u.x, (foe.y - u.y) * 1.4);
  if (Math.abs(foe.x - u.x) > 3) u.facing = foe.x >= u.x ? 1 : -1;
  g.foe = foe;
  const free = skills && !isSilenced(u, sim.time);
  const body = { ...g, level: u.level };
  if (free && sim.time >= g.nextAssist) {
    const kit = sim.cfg.foeFullKit ? subKitFor(body, sim.time) : allyKitFor(g.heroId, u.level);
    const me = solo.fighterOf(u);
    const sk = solo.choose(sim, me, kit, foe, dist, (k) => !k.summon || megumiDef.canSubSummon(sim, k.summon, 'enemy'));
    if (sk) {
      g.cast = sk;
      g.hitsLeft = sk.hits ?? 1;
      g.action = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
      u.actionStart = sim.time;
      u.impact = sim.time + sk.impactMs;
      u.actionEnd = sim.time + sk.castMs;
      g.cd[sk.slot] = sim.time + sk.cooldownMs;
      g.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
      const from = u.x;
      if (sk.dash) {
        const gap = Math.max(sk.dashGap ?? 40, Math.abs(foe.x - u.x) - sk.dash);
        u.x = foe.x - u.facing * gap;
        u.y += (foe.y - u.y) * 0.5;
        if (gap < 0) u.facing = u.facing === 1 ? -1 : 1;
        unstick(sim, u, u.side === sim.homeSide);
      }
      solo.begin(sim, me, sk, foe, from);
      return true;
    }
  }
  if (dist > range + 14 + sim.bulkReach(u, foe)) return false;
  if (sim.time < u.next) return true;
  g.action = 'basic';
  u.actionStart = sim.time;
  u.impact = sim.time + u.windupMs;
  u.actionEnd = sim.time + u.actionMs;
  u.next = sim.time + Math.round(u.cooldownMs / (aspd + sim.rushAspd(u.side) + (sim.isFoeMoonActive() ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0)));
  u.swings++;
  return true;
}

/** Tướng giữ làng: cùng bộ chiêu với Phó tướng, gục là hết trận. */
function keeperAct(sim: AssaultSim, u: DefenseUnit, dt: number): void {
  if (!heroReady(sim, u)) return;
  const g = u.guard!;
  const m = sim.mind(u.id);
  const at = toTile(u.x, u.y);
  const home = toTile(g.homeX, g.homeY);
  const mods = formMods({ ...g, hp: u.hp, maxHp: u.maxHp }, sim.time);
  const range = u.range * mods.range;
  if (sim.time >= m.thinkAt) {
    m.thinkAt = sim.time + 200;
    m.foe = nearestRaider(sim, u, home, m.hunts ? Infinity : KEEPER_TILES, (range + 60) / 68, true);
    m.way = guardWay(sim, at, m.foe ? toTile(m.foe.x, m.foe.y) : home);
  }
  const foe = m.foe?.alive ? m.foe : null;
  const step = u.speed * mods.move * (sim.time < u.slowedUntil ? 0.55 : 1) * sim.tilesPerPx * dt;
  if (!foe) {
    if (m.way && Math.hypot(home.x - at.x, home.y - at.y) > 0.3) walkTo(sim, u, at, m.way, step, 'guard');
    return;
  }
  if (heroStrike(sim, u, foe, range, mods.aspd)) return;
  if (m.way && walkTo(sim, u, at, m.way, step, 'guard') < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

export function tickDefenders(sim: AssaultSim, dt: number): void {
  const list = sim.units.filter((u) => u.alive && u.side === sim.homeSide && !sim.structs.has(u.id) && (u.guard || (u.kind >= 0 && !u.shiki)));
  const heroes = list.filter((u) => u.guard);
  const before = heroes.map((u) => ({ x: u.x, y: u.y }));
  if (sim.isFoeMoonActive()) guards.tickFoeMoon(sim, sim.units.filter((u) => u.guard));
  for (const u of list) {
    if (!u.alive) continue;
    if (u.guard) keeperAct(sim, u, dt);
    else garrisonAct(sim, u, dt);
  }
  settleMoving(heroes, before, 0.012 * dt);
}
