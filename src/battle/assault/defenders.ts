/** Quân và tướng giữ làng: lính chạy ra từ Doanh trại khi địch tới gần, tướng trấn thủ đứng trước Nhà chính. */
import { troopDef, troopStats } from '../../config/army';
import { ALLY_SKILL_GAP_MS, allyKitFor, dragonMods, settleMoving } from '../../config/allyKit';
import { garrisonSize, raidTraits } from '../../config/assault';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { isSilenced } from '../../config/counters';
import * as combat from '../defense/combat';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { tilesBetween, toField, toTile, type Pt } from './grid';
import { guardWay, unstick, walkTo } from './move';
import { isAirborne } from './towers';

/** Lính trong Doanh trại xông ra khi có kẻ địch trong chừng này ô. */
const ALARM_TILES = 9;
/** Hai lính ra khỏi trại cách nhau chừng này ms. */
const RELEASE_MS = 350;
/** Lính giữ làng đuổi kẻ địch tối đa chừng này ô quanh trại, tướng trấn thủ quanh Nhà chính. */
const CHASE_TILES = 13;
const KEEPER_TILES = 10;

/** Đặt tướng giữ làng trước Nhà chính. */
export function setupKeepers(sim: AssaultSim): void {
  const list = sim.raid.keepers ?? [];
  if (!list.length) return;
  const hall = sim.buildings.find((b) => b.role === 'townhall') ?? sim.buildings[0];
  const r = hall.rect;
  const spots: Pt[] = [
    { x: r.x + r.size + 1, y: r.y + r.size + 1 },
    { x: r.x + r.size + 1.2, y: r.y + r.size / 2 - 1 },
    { x: r.x + r.size / 2 - 1, y: r.y + r.size + 1.2 },
  ];
  guards.spawnGuards(
    sim,
    list.slice(0, 3).map((k, i) => ({ heroId: k.heroId, level: k.level, ...toField(...xy(sim.grid.nearestOpen(spots[i].x, spots[i].y))) })),
  );
  for (const u of sim.units) if (u.guard) u.name = u.name.replace('trấn thủ', 'giữ làng');
}

const xy = (p: Pt): [number, number] => [p.x, p.y];

function release(sim: AssaultSim): void {
  const kinds = sim.raid.garrison.kinds;
  for (const b of sim.buildings) {
    if (!b.camp || b.gone || sim.time < b.campAt) continue;
    if (!sim.raiders().some((f) => f.alive && tilesBetween(b.x, b.y, f.x, f.y) <= ALARM_TILES)) {
      b.campAt = sim.time + 200;
      continue;
    }
    const n = sim.released++;
    const kind = kinds[n % kinds.length];
    const door = sim.grid.nearestOpen(b.rect.x + b.rect.size + 0.3, b.rect.y + b.rect.size - 0.6);
    const u = spawnDefender(sim, kind, door);
    sim.mind(u.id).home = { x: door.x + ((n % 3) - 1) * 0.6, y: door.y + (n % 2) * 0.6 };
    if (b.camp === garrisonSize(b.level)) sim.raidQueue.push({ type: 'garrison', t: sim.time, x: b.x, y: b.y, n: b.camp });
    b.camp--;
    b.campAt = sim.time + RELEASE_MS;
  }
}

function spawnDefender(sim: AssaultSim, kind: number, at: Pt): DefenseUnit {
  const def = troopDef(kind);
  const g = sim.raid.garrison;
  const st = troopStats(kind, g.level, g.power ?? 0);
  const p = toField(at.x, at.y);
  const u = sim.add({
    side: 'enemy',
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
  sim.events.push({ type: 'foeSummon', t: sim.time, unit: u.id, kind, x: u.x, y: u.y });
  return u;
}

/** Mã mục tiêu trong `DefenseUnit.target`: Phó tướng là số âm. */
const targetId = (f: GuardFoe): number => ('kind' in f ? f.id : -f.id);

/** Kẻ tấn công gần nhất mà người này đánh được, trong `leash` ô quanh chỗ gác. */
function nearestRaider(sim: AssaultSim, u: DefenseUnit, home: Pt, leash: number, reach: number, hitsAir: boolean): GuardFoe | null {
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
    const home = m.home ?? at;
    if (healer) m.foe = sim.army('enemy').filter((o) => o !== u && o.hp < o.maxHp && !(o.heal > 0 && o.atk === 0)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? null;
    else m.foe = nearestRaider(sim, u, home, CHASE_TILES, t.range, walk === 'fly' || t.range > 2);
    const goal = m.foe ? toTile(m.foe.x, m.foe.y) : home;
    m.way = walk === 'fly' ? goal : guardWay(sim, at, goal);
  }
  const f = m.foe;
  if (f?.alive) {
    const slack = u.target === targetId(f) && sim.time < u.next + 600 ? 0.95 : 0.45;
    if (tilesBetween(u.x, u.y, f.x, f.y) <= t.range + slack) {
      if (Math.abs(f.x - u.x) > 2) u.facing = f.x >= u.x ? 1 : -1;
      if (sim.time < u.next) return;
      const cd = sim.isMoonDomainActive() ? Math.round(u.cooldownMs / CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult) : u.cooldownMs;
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
  let speed = t.speed * (sim.time < u.slowedUntil ? CHUCUOI_TUNING.tramcanhda.slowFactor : 1);
  if (sim.isMoonDomainActive()) speed *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
  if (walkTo(sim, u, at, m.way, (speed * dt) / 1000, walk) < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

/** Tướng giữ làng: cùng bộ chiêu với tướng trấn thủ ở Công thành, gục là hết trận. */
function keeperAct(sim: AssaultSim, u: DefenseUnit, dt: number): void {
  const g = u.guard!;
  u.moving = false;
  if (u.impact && sim.time >= u.impact) {
    u.impact = 0;
    guards.resolveGuardAction(sim, u);
  }
  if (sim.time < u.stunnedUntil) {
    u.impact = 0;
    u.actionEnd = 0;
    g.action = null;
    return;
  }
  if (sim.time < u.actionEnd) return;
  g.action = null;
  g.cast = null;
  const m = sim.mind(u.id);
  const at = toTile(u.x, u.y);
  const home = toTile(g.homeX, g.homeY);
  const mods = dragonMods({ dragon: g.dragon, hp: u.hp, maxHp: u.maxHp });
  const range = u.range * mods.range;
  if (sim.time >= m.thinkAt) {
    m.thinkAt = sim.time + 200;
    m.foe = nearestRaider(sim, u, home, KEEPER_TILES, (range + 60) / 68, true);
    m.way = guardWay(sim, at, m.foe ? toTile(m.foe.x, m.foe.y) : home);
  }
  const foe = m.foe?.alive ? m.foe : null;
  const speed = u.speed * mods.move * (sim.time < u.slowedUntil ? 0.55 : 1) * sim.tilesPerPx;
  if (!foe) {
    if (m.way && Math.hypot(home.x - at.x, home.y - at.y) > 0.3) walkTo(sim, u, at, m.way, speed * dt, 'guard');
    return;
  }
  const dist = Math.hypot(foe.x - u.x, (foe.y - u.y) * 1.4);
  if (Math.abs(foe.x - u.x) > 3) u.facing = foe.x >= u.x ? 1 : -1;
  g.foe = foe;
  if (!isSilenced(u, sim.time) && sim.time >= g.nextAssist) {
    const sk = allyKitFor(g.heroId, u.level).find((k) => sim.time >= (g.cd[k.slot] ?? 0) && dist <= k.range && !k.summon);
    if (sk) {
      g.cast = sk;
      g.hitsLeft = sk.hits ?? 1;
      g.action = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
      u.actionStart = sim.time;
      u.impact = sim.time + sk.impactMs;
      u.actionEnd = sim.time + sk.castMs;
      g.cd[sk.slot] = sim.time + sk.cooldownMs;
      g.nextAssist = sim.time + sk.castMs + ALLY_SKILL_GAP_MS;
      if (sk.dash) {
        const gap = Math.max(40, Math.abs(foe.x - u.x) - sk.dash);
        u.x = foe.x - u.facing * gap;
        u.y += (foe.y - u.y) * 0.5;
        unstick(sim, u, true);
      }
      return;
    }
  }
  if (dist <= range + 14) {
    if (sim.time < u.next) return;
    g.action = 'basic';
    u.actionStart = sim.time;
    u.impact = sim.time + u.windupMs;
    u.actionEnd = sim.time + u.actionMs;
    u.next = sim.time + Math.round(u.cooldownMs / mods.aspd);
    u.swings++;
    return;
  }
  if (m.way && walkTo(sim, u, at, m.way, speed * dt, 'guard') < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

export function tickDefenders(sim: AssaultSim, dt: number): void {
  release(sim);
  const list = sim.defenders();
  const heroes = list.filter((u) => u.guard && u.alive);
  const before = heroes.map((u) => ({ x: u.x, y: u.y }));
  for (const u of list) {
    if (!u.alive) continue;
    if (u.guard) keeperAct(sim, u, dt);
    else if (u.kind >= 0) garrisonAct(sim, u, dt);
  }
  settleMoving(heroes, before, 0.012 * dt);
}
