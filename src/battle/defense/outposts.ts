/** Điểm tranh chấp giữa sân (config/outposts.ts): chiếm, nộp vàng, góp lính, hạ trại lính trung lập. */
import type { DefenseSim } from '../DefenseSim';
import * as combat from './combat';
import * as fortMode from './fort';
import * as guards from './guards';
import * as laneMode from './lane';
import { KILL_GOLD } from '../../config/battleGold';
import { FORT_DEFS, routeOf } from '../../config/fort';
import { LANE, laneFoeAi, laneTroopCost } from '../../config/lane';
import { campScale, OUTPOST, OUTPOST_DEFS, type Outpost } from '../../config/outposts';
import { type DefenseSide, type DefenseUnit, type GuardFoe } from './types';

const other = (side: DefenseSide): DefenseSide => (side === 'ally' ? 'enemy' : 'ally');

/** Có đứng trong vùng của điểm không (cùng ngả). */
const inside = (o: Outpost, p: { x: number; y: number }): boolean => Math.abs(p.x - o.x) <= OUTPOST.radius && routeOf(p.y) === OUTPOST_DEFS[o.kind].route;

/** Người của một bên đang đứng trong vùng: lính, tướng, Phó tướng. Khí tài và công trình không tính. */
function hands(sim: DefenseSim, o: Outpost, side: DefenseSide): number {
  let n = 0;
  for (const u of sim.units) if (u.alive && u.side === side && !u.struct && !fortMode.isEngine(u.kind) && inside(o, u)) n += u.hero || u.guard ? 2 : 1;
  if (side === 'ally') for (const a of sim.allyHeroes) if (a.alive && inside(o, a)) n += 2;
  return n;
}

/** Hệ số vàng của phe địch. */
export const foeShare = (sim: DefenseSim): number => laneFoeAi(sim.lane!.level).goldMult * (sim.lane!.pvp ? 1 : OUTPOST.siegeFoeShare);

export function pay(sim: DefenseSim, side: DefenseSide, amount: number, x: number, y: number): void {
  const n = Math.round(side === 'ally' ? amount : amount * foeShare(sim));
  if (n <= 0) return;
  if (side === 'ally') {
    sim.gold += n;
    sim.goldMined += n;
  } else sim.foeGold += n;
  sim.events.push({ type: 'gold', t: sim.time, side, amount: n, x, y });
}

/** Hạ lính, tướng trấn thủ hoặc công sự: bên kia được vàng. */
export function bounty(sim: DefenseSim, v: DefenseUnit): void {
  let gold = 0;
  if (v.struct) gold = FORT_DEFS[v.struct.type].gold * OUTPOST.fortShare;
  else if (v.guard) gold = OUTPOST.guardGold;
  else if (v.enemyType) gold = KILL_GOLD[v.enemyType] * 1.5;
  else if (v.kind >= 0) gold = laneTroopCost(v.kind) * OUTPOST.killShare;
  pay(sim, other(v.side), gold, v.x, v.y);
}

/** Lính theo phe tại điểm. Trại có thể vượt giới hạn quân, làng thì không. */
function join(sim: DefenseSim, o: Outpost, side: DefenseSide, n: number): void {
  for (let i = 0; i < n; i++) {
    let u: DefenseUnit;
    if (side === 'ally') {
      const kinds = sim.cfg.fort?.militia ?? [1];
      u = sim.spawnTroop(kinds[sim.militiaSeq++ % kinds.length], o.x - 20 - i * 34, o.y);
    } else {
      const roster = sim.lane!.roster;
      laneMode.foeSummon(sim, roster[sim.foeMilitiaSeq++ % Math.max(1, roster.length)] ?? { shadow: 'grunt' });
      u = sim.units[sim.units.length - 1];
      u.x = o.x + 20 + i * 34;
      u.y = o.y;
    }
    u.routeY = o.y;
  }
  sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'troop', side, x: o.x, y: o.y });
}

/** Trại lính mất máu do quân của `side`. Hết máu thì lính trong trại theo bên đó. */
export function hitCamp(sim: DefenseSim, side: DefenseSide, raw: number, u?: DefenseUnit): void {
  const o = sim.outposts.find((p) => p.kind === 'camp');
  if (!o || o.owner || raw <= 0) return;
  const dmg = Math.min(o.hp, Math.max(1, Math.round(raw)));
  o.hp -= dmg;
  if (u) {
    o.hurtAt = sim.time;
    sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'hit', side, x: o.x, y: o.y, amount: dmg });
  }
  if (o.hp > 0) return;
  o.owner = side;
  o.progress = side === 'ally' ? 1 : -1;
  o.next = sim.time + OUTPOST.campResetMs;
  sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'take', side, x: o.x, y: o.y });
  join(sim, o, side, OUTPOST.campTroops);
}

function tickCamp(sim: DefenseSim, o: Outpost, dt: number): void {
  if (o.owner) {
    if (sim.time < o.next) return;
    o.owner = null;
    o.progress = 0;
    o.hp = o.maxHp;
    o.next = sim.time + OUTPOST.campShotMs;
    sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'open', side: 'enemy', x: o.x, y: o.y });
    return;
  }
  // Tướng đứng trong vùng đánh trại đều tay; lính thì vung đòn thật (laneAct).
  const c = sim.commander;
  let hero = c?.alive && inside(o, c) ? c.atk : 0;
  for (const a of sim.allyHeroes) if (a.alive && inside(o, a)) hero += a.atk * 0.5;
  if (hero) hitCamp(sim, 'ally', (hero * 0.4 * dt) / 1000);
  if (o.owner || sim.time < o.next) return;
  const near: GuardFoe[] = [...guards.guardFoes(sim).filter((f) => !('kind' in f) || (!f.struct && !f.immune)), ...sim.enemies().filter((e) => !e.struct && !e.guard)];
  const d = (f: GuardFoe) => Math.hypot(f.x - o.x, f.y - o.y);
  const tgt = near.filter((f) => f.alive && d(f) <= OUTPOST.campRange && routeOf(f.y) === 1).sort((p, q) => d(p) - d(q))[0];
  if (!tgt) return;
  o.next = sim.time + OUTPOST.campShotMs;
  const raw = OUTPOST.campDmg * campScale(sim.lane!.level);
  const { x, y } = tgt;
  let damage: number;
  if ('kind' in tgt) damage = combat.damageUnit(sim, tgt, raw);
  else {
    damage = Math.min(tgt.hp, Math.max(1, Math.round((raw * 100) / (100 + tgt.def))));
    tgt.hp -= damage;
    tgt.hurtAt = sim.time;
    if (tgt.hp <= 0) guards.subDown(sim, tgt);
  }
  sim.events.push({ type: 'enemyArrow', t: sim.time, target: tgt.id, damage, fromX: o.x, fromY: o.y - 80, x, y });
}

export function tickOutposts(sim: DefenseSim, dt: number): void {
  for (const o of sim.outposts) {
    if (o.kind === 'camp') {
      tickCamp(sim, o, dt);
      continue;
    }
    const a = hands(sim, o, 'ally');
    const e = hands(sim, o, 'enemy');
    o.contested = a > 0 && e > 0;
    if (!o.contested && (a || e)) {
      const n = Math.min(OUTPOST.maxHands, a || e);
      const goal = a ? 1 : -1;
      const before = o.progress;
      const step = ((1 + (n - 1) * OUTPOST.handBonus) * dt) / OUTPOST.captureMs;
      o.progress = goal > 0 ? Math.min(1, before + step) : Math.max(-1, before - step);
      // Kéo về tới giữa thì chủ cũ mất điểm.
      if (o.owner && (o.owner === 'ally' ? o.progress <= 0 : o.progress >= 0)) {
        sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'lose', side: o.owner, x: o.x, y: o.y });
        o.owner = null;
      }
      if (!o.owner && Math.abs(o.progress) >= 1) {
        o.owner = goal > 0 ? 'ally' : 'enemy';
        o.next = sim.time + (o.kind === 'watch' ? OUTPOST.watchEveryMs : 1500);
        sim.events.push({ type: 'outpost', t: sim.time, kind: o.kind, act: 'take', side: o.owner, x: o.x, y: o.y });
      }
    }
    if (!o.owner || sim.time < o.next) continue;
    if (o.kind === 'watch') {
      o.next = sim.time + OUTPOST.watchEveryMs;
      pay(sim, o.owner, OUTPOST.watchGold, o.x, o.y);
    } else {
      o.next = sim.time + OUTPOST.villageEveryMs;
      if (sim.army(o.owner).length < LANE.maxArmy) join(sim, o, o.owner, 1);
    }
  }
}

/** Điểm trong ngả của đơn vị mà phe đó còn phải chiếm và chưa đi qua. */
export function goalOf(sim: DefenseSim, side: DefenseSide, x: number, y: number): Outpost | null {
  const dir = side === 'ally' ? 1 : -1;
  const o = sim.outposts.find((p) => OUTPOST_DEFS[p.kind].route === routeOf(y));
  return o && o.owner !== side && !(o.kind === 'camp' && o.owner) && (o.x - x) * dir > -OUTPOST.radius ? o : null;
}

/** Điểm mà phe địch cử người giữ khi chưa kéo quân đi đánh. */
export const postOf = (sim: DefenseSim, y: number): Outpost | null => sim.outposts.find((p) => OUTPOST_DEFS[p.kind].route === routeOf(y)) ?? null;
