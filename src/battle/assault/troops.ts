/** Quân đổ bộ trong trận Đánh làng và quái của Thú triều: tự chọn mục tiêu, tìm đường, phá tường, đánh và chữa thương. Khoảng cách tính bằng ô lưới. */
import { WEAKEN_ATK_MULT } from '../../config/army';
import { raidTraits, type BuildingRole, type RaidTraits } from '../../config/assault';
import { healFactor } from '../../config/counters';
import { COMMANDER } from '../../config/defense';
import { BEASTS, isBeast, TIDE_BOSS } from '../../config/tide';
import * as combat from '../defense/combat';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { beastBite, houseTaken, tidePace } from './beasts';
import { moonCooldown, pace, targetId } from './defenders';
import { rectDist, tilesBetween, toField, toTile, type Pt } from './grid';
import { routeToBuilding, routeToFoe, stepTile, walkTo } from './move';
import { isAirborne } from './towers';
import type { Mind } from './types';
import { nearestBuilding } from './village';

const THINK_MS = 240;
/** Lính không có mục tiêu ưu tiên quay sang đánh quân giữ làng trong chừng này ô. */
const FOE_TILES = 4.5;
/** Giãn quân: hai lính cùng tầng đứng gần hơn chừng này thì đẩy nhau ra. */
const SPACING = 0.55;
/** Px trên một ô khi đổi bán kính nổ của lính phe sang ô. */
const PX_PER_TILE = 68;

/** Tính nết của một người bên tấn công: quái tra theo loài, lính tra theo loại. */
const traitsOf = (u: DefenseUnit): RaidTraits => (u.beast && isBeast(u.beast) ? BEASTS[u.beast].traits : raidTraits(u.kind));

const isHealer = (u: DefenseUnit): boolean => u.heal > 0 && u.atk === 0;
const wants = (t: RaidTraits): ((role: BuildingRole) => boolean) | undefined => (t.prefer === 'defense' || t.prefer === 'resource' ? (role) => role === t.prefer : undefined);

/** Điểm trên nền công trình gần (gx, gy) nhất, lùi vào trong một chút để đòn nhìn như trúng tường nhà. */
function facePoint(r: { x: number; y: number; size: number }, at: Pt): Pt {
  const k = Math.min(0.4, r.size * 0.35);
  return toField(Math.max(r.x + k, Math.min(r.x + r.size - k, at.x)), Math.max(r.y + k, Math.min(r.y + r.size - k, at.y)));
}

interface Mark {
  id: number;
  dist: number;
  /** Điểm nhắm (toạ độ sân). */
  x: number;
  y: number;
}

/** Thứ lính này có thể ra đòn ngay lúc này: kẻ đang nhắm, công trình trong tầm, hoặc đoạn tường chắn đường. */
export function mark(sim: AssaultSim, u: DefenseUnit, t: RaidTraits, m: Mind, at: Pt): Mark | null {
  // Đang đánh dở thì cho với xa hơn chút để không giật ra giật vào khi bị xô.
  const slack = (id: number) => (u.target === id && sim.time < u.next + 600 ? 0.6 : 0.12);
  if (m.foe?.alive) {
    const id = targetId(m.foe);
    const dist = tilesBetween(u.x, u.y, m.foe.x, m.foe.y);
    if (dist <= t.range + 0.35 + slack(id)) return { id, dist, x: m.foe.x, y: m.foe.y };
    if (isHealer(u)) return null;
  }
  const b = m.aim >= 0 ? sim.buildings[m.aim] : undefined;
  if (b && b.unit.alive) {
    const dist = rectDist(b.rect, at.x, at.y);
    if (dist <= t.range + slack(b.unit.id)) return { id: b.unit.id, dist, ...facePoint(b.rect, at) };
  }
  const w = m.wall >= 0 ? sim.walls[m.wall] : undefined;
  if (w && w.unit.alive) {
    const dist = rectDist(w.rect, at.x, at.y);
    if (dist <= Math.min(t.range, 2.5) + slack(w.unit.id)) return { id: w.unit.id, dist, ...facePoint(w.rect, at) };
  }
  return null;
}

/** Quân giữ làng gần nhất mà lính này đánh tới được mà không phải vòng qua tường. */
export function nearestDefender(sim: AssaultSim, from: { x: number; y: number }, at: Pt, reach: number, within: number, hitsAir: boolean): GuardFoe | null {
  let best: GuardFoe | null = null;
  let bd = within;
  for (const e of sim.homeFolk()) {
    if (!e.alive || (!hitsAir && isAirborne(sim, e))) continue;
    const d = tilesBetween(from.x, from.y, e.x, e.y);
    if (d >= bd) continue;
    if (d > reach + 0.3) {
      const p = toTile(e.x, e.y);
      if (!sim.grid.clear(at.x, at.y, p.x, p.y)) continue;
    }
    bd = d;
    best = e;
  }
  return best;
}

function think(sim: AssaultSim, u: DefenseUnit, t: RaidTraits, m: Mind, at: Pt): void {
  m.thinkAt = sim.time + THINK_MS + (u.id % 7) * 12;
  const flying = sim.flies(u.kind);
  if (isHealer(u)) {
    thinkHealer(sim, u, t, m, at);
    return;
  }
  if (sim.hunt) {
    // Cả quân công thành và Đạo Tặc đều dồn vào mục tiêu duy nhất. La Hầu đang ở trên trời thì đứng chờ.
    m.foe = sim.hunt.aloft ? null : sim.hunt.unit;
    m.way = m.foe && sim.hunt.berth(sim, u, Math.max(0.3, t.range - 0.2), false);
    return;
  }
  if (sim.field) {
    // Sân trống: loài nào, lính nào cũng tìm người gần nhất. Chỉ còn kẻ bay thì lính đánh gần vẫn nhảy lên với tới.
    m.aim = m.wall = -1;
    m.foe = nearestDefender(sim, u, at, t.range, Infinity, flying || t.range > 2) ?? nearestDefender(sim, u, at, t.range, Infinity, true);
    m.way = m.foe && toTile(m.foe.x, m.foe.y);
    return;
  }
  if (t.blast) {
    thinkBreaker(sim, u, m, at);
    return;
  }
  if (t.prefer === 'any') {
    if (m.foe && (!m.foe.alive || tilesBetween(u.x, u.y, m.foe.x, m.foe.y) > FOE_TILES + 2.5)) m.foe = null;
    m.foe ??= nearestDefender(sim, u, at, t.range, FOE_TILES + Math.max(0, t.range - 2), flying || t.range > 2);
    if (m.foe) {
      m.wall = -1;
      const p = toTile(m.foe.x, m.foe.y);
      if (flying || sim.grid.clear(at.x, at.y, p.x, p.y)) m.way = p;
      else if (tilesBetween(u.x, u.y, m.foe.x, m.foe.y) > t.range + 0.35) m.foe = null;
      if (m.foe) return;
    }
  }
  if (m.aim >= 0 && sim.buildings[m.aim].gone) m.aim = -1;
  if (m.aim < 0) {
    m.aim = nearestBuilding(sim, at.x, at.y, wants(t), 1 + (u.id % 9));
    m.way = null;
    m.wall = -1;
  }
  if (m.aim < 0) return;
  const b = sim.buildings[m.aim];
  if (flying) {
    m.wall = -1;
    m.way = { x: b.cx, y: b.cy };
    return;
  }
  if (!routeToBuilding(sim, m, at, m.aim, t.range)) {
    // Chưa tới lượt tính đường: tạm đi về phía mục tiêu, nghĩ lại ngay.
    m.way ??= { x: b.cx, y: b.cy };
    m.thinkAt = sim.time + 20 + (u.id % 5) * 10;
  } else if (!m.way && m.wall < 0) {
    m.way = { x: Math.max(b.rect.x, Math.min(b.rect.x + b.rect.size, at.x)), y: Math.max(b.rect.y, Math.min(b.rect.y + b.rect.size, at.y)) };
  }
}

/** Lính Thuốc Nổ: chạy tới đoạn tường đầu tiên chắn đường vào Nhà chính, hết tường thì nhà gần nhất. */
function thinkBreaker(sim: AssaultSim, u: DefenseUnit, m: Mind, at: Pt): void {
  const hall = sim.buildings.findIndex((b) => b.role === 'townhall' && !b.gone);
  if (m.aim < 0 || sim.buildings[m.aim].gone) m.aim = hall >= 0 ? hall : nearestBuilding(sim, at.x, at.y);
  if (m.aim < 0) return;
  if (!routeToBuilding(sim, m, at, m.aim, 0.8)) {
    m.way ??= { x: sim.buildings[m.aim].cx, y: sim.buildings[m.aim].cy };
    m.thinkAt = sim.time + 20 + (u.id % 5) * 10;
    return;
  }
  // Đường vào Nhà chính đã mở: khỏi chạy xa, nổ nhà gần nhất.
  if (m.wall < 0 && !sim.wallOnWay(m.aim, at)) {
    const near = nearestBuilding(sim, at.x, at.y);
    if (near >= 0 && near !== m.aim) {
      m.aim = near;
      routeToBuilding(sim, m, at, near, 0.6);
    }
  }
}

/** Lính hồi máu: tới chỗ đồng đội bị thương nặng nhất ở gần, không ai bị thương thì đi theo quân. */
function thinkHealer(sim: AssaultSim, u: DefenseUnit, t: RaidTraits, m: Mind, at: Pt): void {
  let best: GuardFoe | null = null;
  let score = Infinity;
  let front: GuardFoe | null = null;
  let fd = Infinity;
  for (const f of sim.raiders()) {
    if (!f.alive || f === u || ('kind' in f && (isHealer(f) || f.shiki))) continue;
    const d = tilesBetween(u.x, u.y, f.x, f.y);
    if (d < fd) {
      fd = d;
      front = f;
    }
    const r = f.hp / f.maxHp;
    if (r > 0.97) continue;
    const s = r + d * 0.04;
    if (s < score) {
      score = s;
      best = f;
    }
  }
  m.foe = best;
  const goal = best ?? front;
  m.way = null;
  if (!goal) return;
  const d = tilesBetween(u.x, u.y, goal.x, goal.y);
  if (d <= (best ? t.range : 2.6)) return;
  if (sim.flies(u.kind)) {
    m.way = toTile(goal.x, goal.y);
    return;
  }
  if (!routeToFoe(sim, m, at, goal, best ? t.range : 2.5)) m.thinkAt = sim.time + 60;
  // Lính hồi máu không phá tường: đứng chờ tường mở.
  m.wall = -1;
}

/** Bị khiêu khích: bỏ công trình đang nhắm, tìm đường tới tướng vừa gầm. */
function chase(sim: AssaultSim, u: DefenseUnit, t: RaidTraits, m: Mind, at: Pt, by: GuardFoe): void {
  m.lured = true;
  m.foe = by;
  m.aim = -1;
  m.wall = -1;
  m.thinkAt = sim.time + THINK_MS;
  if (sim.flies(u.kind)) m.way = toTile(by.x, by.y);
  else if (!routeToFoe(sim, m, at, by, t.range)) m.way ??= toTile(by.x, by.y);
}

function act(sim: AssaultSim, u: DefenseUnit, dt: number): void {
  u.moving = false;
  if (sim.time < u.stunnedUntil) {
    u.impact = 0;
    return;
  }
  const t = traitsOf(u);
  const m = sim.mind(u.id);
  sim.hunt?.face(u);
  if (u.impact) {
    if (sim.time >= u.impact) {
      u.impact = 0;
      strike(sim, u, t, m);
    }
    return;
  }
  if (sim.time < u.actionEnd) return;
  const at = toTile(u.x, u.y);
  const by = isHealer(u) || t.blast ? null : combat.taunter(sim, u);
  if (!by && m.lured) {
    m.lured = false;
    m.foe = m.way = null;
    m.thinkAt = 0;
  }
  if (by && !m.lured) m.thinkAt = 0;
  if (sim.time >= m.thinkAt) {
    if (by) chase(sim, u, t, m, at, by);
    else think(sim, u, t, m, at);
  }
  const goal = mark(sim, u, t, m, at);
  // Săn boss: đang khuất sau lưng La Hầu thì vòng ra hai bên rồi mới đánh.
  if (goal && !(m.way && sim.hunt?.hides(at))) return swing(sim, u, m, goal);
  if (!m.way || (u.rootedUntil !== undefined && sim.time < u.rootedUntil)) return;
  const speed = t.speed * pace(sim, u) * (u.beast ? tidePace(sim) : 1);
  if (walkTo(sim, u, at, m.way, (speed * dt) / 1000, sim.flies(u.kind) ? 'fly' : 'foot') < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

/** Quay về phía mục tiêu và vung đòn nếu đã hồi xong. */
export function swing(sim: AssaultSim, u: DefenseUnit, m: Mind, goal: Mark): void {
  if (Math.abs(goal.x - u.x) > 2) u.facing = goal.x >= u.x ? 1 : -1;
  if (sim.time < u.next) return;
  const cd = moonCooldown(sim, u, u.cooldownMs);
  u.target = goal.id;
  u.actionStart = sim.time;
  u.impact = sim.time + u.windupMs;
  u.actionEnd = sim.time + Math.min(u.actionMs, cd);
  u.next = sim.time + cd;
  m.hitX = goal.x;
  m.hitY = goal.y;
}

/** Đòn của lính chạm mục tiêu. Lính bay và lính phép đánh lan quanh điểm nhắm. */
export function strike(sim: AssaultSim, u: DefenseUnit, t: RaidTraits, m: Mind): void {
  if (isHealer(u)) {
    const p = m.foe;
    if (p?.alive) mend(sim, u, p);
    return;
  }
  // Mã âm là Phó tướng của người chơi, chỉ có khi địch đánh vào làng mình.
  const v: GuardFoe | undefined = u.target < 0 ? sim.allyHeroes.find((a) => a.id === -u.target) : sim.unit(u.target);
  if (!v?.alive && !t.blast) return;
  if (u.heal > 0) {
    // Lính vừa đánh vừa hồi máu: chữa cho người yếu nhất đứng gần.
    let weak: GuardFoe | null = null;
    for (const f of sim.raiders()) if (f.alive && f.hp < f.maxHp && tilesBetween(u.x, u.y, f.x, f.y) <= 5 && (!weak || f.hp / f.maxHp < weak.hp / weak.maxHp)) weak = f;
    if (weak) mend(sim, u, weak);
  }
  const raw = u.atk * (u.weakenUntil > sim.time ? WEAKEN_ATK_MULT : 1) * (sim.inAura(u) ? 1 + COMMANDER.auraAtk : 1);
  const splash = Math.max(t.splash, u.aoeRadius / PX_PER_TILE);
  const hits: { x: number; y: number }[] = [];
  let total = 0;
  // Quái Thú triều: boss đập nhà rất mạnh, Ân Điển Vá Tường giảm bớt.
  const house = u.beast ? houseTaken(sim) * (isBeast(u.beast) ? 1 : TIDE_BOSS.vsBuilding) : 1;
  const hurt = (o: GuardFoe, role: BuildingRole | null, x: number, y: number) => {
    const force = raw * (role ? house * (role === t.prefer ? t.preferMult : 1) : 1);
    const dealt = 'kind' in o ? combat.damageUnit(sim, o, force, undefined, u) : guards.hurtGuardFoe(sim, o, force, u);
    if (dealt <= 0) return;
    total += dealt;
    hits.push({ x, y });
    if (u.weakenMs && o.alive && 'kind' in o) o.weakenUntil = sim.time + u.weakenMs;
    if (u.beast) beastBite(sim, u, o);
  };
  if (!splash) {
    const i = sim.buildingIds.get(u.target);
    hurt(v!, i !== undefined ? sim.buildings[i].role : sim.structs.has(u.target) ? 'wall' : null, m.hitX, m.hitY);
  } else {
    const at = toTile(m.hitX, m.hitY);
    for (const b of sim.buildings) if (b.unit.alive && rectDist(b.rect, at.x, at.y) <= splash) hurt(b.unit, b.role, ...xy(facePoint(b.rect, at)));
    for (const e of sim.homeFolk()) if (e.alive && tilesBetween(m.hitX, m.hitY, e.x, e.y) <= splash) hurt(e, null, e.x, e.y);
    // Chỉ đòn nhắm vào tường mới làm vỡ tường quanh đó.
    if (t.blast || (sim.structs.has(u.target) && !sim.buildingIds.has(u.target))) {
      for (const w of sim.walls) if (w.unit.alive && rectDist(w.rect, at.x, at.y) <= splash) hurt(w.unit, 'wall', ...xy(facePoint(w.rect, at)));
    }
  }
  if (total > 0) sim.events.push({ type: 'hit', t: sim.time, attacker: u.id, target: u.target, damage: total, fromX: u.x, fromY: u.y, x: m.hitX, y: m.hitY, kind: u.kind, hits });
  if (t.blast) {
    sim.raidQueue.push({ type: 'blast', t: sim.time, x: m.hitX, y: m.hitY });
    u.hp = 0;
    u.alive = false;
    u.deadAt = sim.time;
    sim.events.push({ type: 'death', t: sim.time, unit: u.id, side: u.side, x: u.x, y: u.y });
  }
}

const xy = (p: Pt): [number, number] => [p.x, p.y];

function mend(sim: AssaultSim, u: DefenseUnit, p: GuardFoe): void {
  const amount = Math.min(p.maxHp - p.hp, Math.round(u.heal * healFactor(p, sim.time)));
  if (amount <= 0) return;
  p.hp += amount;
  sim.events.push({ type: 'heal', t: sim.time, unit: u.id, target: p.id, amount, fromX: u.x, fromY: u.y, x: p.x, y: p.y });
}

/** Đẩy nhẹ những lính đứng chồng lên nhau ra, không đẩy ai vào tường. */
function spread(sim: AssaultSim, list: readonly DefenseUnit[]): void {
  const at = list.map((u) => toTile(u.x, u.y));
  const push = list.map(() => ({ x: 0, y: 0 }));
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (sim.flies(list[i].kind) !== sim.flies(list[j].kind)) continue;
      let dx = at[i].x - at[j].x;
      let dy = at[i].y - at[j].y;
      if (Math.abs(dx) >= SPACING || Math.abs(dy) >= SPACING) continue;
      let d = Math.hypot(dx, dy);
      if (d >= SPACING) continue;
      if (d < 0.02) {
        const a = (list[i].id * 2.4) % (Math.PI * 2);
        dx = Math.cos(a);
        dy = Math.sin(a);
        d = 1;
      }
      const k = ((SPACING - Math.min(d, SPACING * 0.9)) * 0.3) / d;
      push[i].x += dx * k;
      push[i].y += dy * k;
      push[j].x -= dx * k;
      push[j].y -= dy * k;
    }
  }
  list.forEach((u, i) => {
    const p = push[i];
    const d = Math.min(0.22, Math.hypot(p.x, p.y));
    if (d < 0.01) return;
    const walk = sim.flies(u.kind) ? 'fly' : 'foot';
    const q = stepTile(sim, at[i], { x: at[i].x + p.x, y: at[i].y + p.y }, d, walk);
    if (walk === 'foot' && !sim.grid.openAt(q.x, q.y)) return;
    const f = toField(q.x, q.y);
    u.x = f.x;
    u.y = f.y;
  });
}

export function tickTroops(sim: AssaultSim, dt: number): void {
  const list = sim.units.filter((u) => u.alive && u.side === sim.raidSide && (u.kind >= 0 || (u.beast && isBeast(u.beast))));
  for (const u of list) act(sim, u, dt);
  if (sim.time < sim.spreadAt) return;
  sim.spreadAt = sim.time + 90;
  spread(sim, list.filter((u) => u.alive));
}
