/**
 * Vùng chiêu của boss trên sàn: hiện cảnh báo, nổ, đọng lại, kéo người vào giữa. Vùng khoá chỗ từ lúc cảnh báo
 * nên bước ra là tránh được. Phó tướng và tướng đang bật Tự động cũng tự bước ra, nhưng phản xạ chậm hơn người.
 */
import type { BattleSim } from '../../BattleSim';
import * as combat from '../combat';
import * as movement from '../movement';
import * as troops from '../troops';
import { BOSS_RULES, type BossMoveDef } from '../../../config/bosses';
import { ARENA, type AllyHeroUnit, type Unit } from '../types';
import type { BossZone, Pt, Victim, ZoneShot } from './types';

/** Khoảng cách trên sàn: chiều sâu nhân 2. */
export const floorDist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, (a.y - b.y) * 2);

export const onFloor = (p: Pt, pad = 40): Pt => ({
  x: Math.min(ARENA.width - pad, Math.max(pad, p.x)),
  y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y)),
});

/** Điểm có nằm trong vùng nguy hiểm không. `pad` nới vùng ra (người né chừa một khoảng). */
export function inZone(z: ZoneShot, p: Pt, pad = 0): boolean {
  switch (z.shape) {
    case 'circle':
      return floorDist(z, p) <= z.r + pad;
    case 'ring': {
      const d = floorDist(z, p);
      return d <= z.r + pad && d >= (z.inner ?? 0) - pad;
    }
    case 'line': {
      const dx = p.x - z.x;
      const dy = (p.y - z.y) * 2;
      const c = Math.cos(z.angle ?? 0);
      const s = Math.sin(z.angle ?? 0);
      const along = dx * c + dy * s;
      return along >= -pad && along <= (z.len ?? 0) + pad && Math.abs(dy * c - dx * s) <= z.r + pad;
    }
    case 'column':
      return Math.abs(p.x - z.x) <= z.r + pad;
    case 'field':
      if (z.gap && Math.abs(p.x - z.gap.x) <= z.gap.r - pad) return false;
      return !(z.safe ?? []).some((s) => s.right !== false && floorDist(s, p) <= s.r - pad);
  }
}

export const shotOf = (z: BossZone): ZoneShot => ({
  shape: z.shape,
  x: z.x,
  y: z.y,
  r: z.r,
  inner: z.inner,
  angle: z.angle,
  len: z.len,
  safe: z.safe?.map((s) => ({ ...s })),
  gap: z.gap ? { ...z.gap } : undefined,
});

type ZoneSpec = Partial<Omit<BossZone, 'id' | 'by' | 'skill' | 'struck' | 'ticks'>> & Pick<BossZone, 'shape' | 'r'>;

/** Đặt một vùng. Mặc định: cảnh báo ngay, nổ sau thời gian lấy đà của chiêu, hết ngay sau khi nổ. */
export function addZone(sim: BattleSim, u: Unit, m: BossMoveDef, spec: ZoneSpec): BossZone {
  const warnAt = spec.warnAt ?? sim.time;
  const hitAt = spec.hitAt ?? warnAt + m.windup;
  const z: BossZone = {
    x: u.x,
    y: u.y,
    mult: m.mult,
    ...spec,
    id: ++sim.zoneSeq,
    by: u.id,
    skill: m.id,
    warnAt,
    hitAt,
    endAt: Math.max(hitAt, spec.endAt ?? hitAt),
    struck: false,
    ticks: 0,
  };
  sim.bossZones.push(z);
  return z;
}

/** Tướng và Phó tướng còn sống, để boss nhắm. */
export function heroesAlive(sim: BattleSim): (Unit | AllyHeroUnit)[] {
  const out: (Unit | AllyHeroUnit)[] = [];
  if (sim.player.hero.alive) out.push(sim.player.hero);
  for (const a of sim.allyHeroes) if (a.alive) out.push(a);
  return out;
}

/** Chỗ đứng hiện tại của một người theo mã; người đó đã gục thì lấy người còn sống gần `near` nhất. */
export function spotOf(sim: BattleSim, id: number, near: Pt): Pt | null {
  const list = heroesAlive(sim);
  const it = list.find((h) => h.id === id) ?? list.sort((a, b) => floorDist(a, near) - floorDist(b, near))[0];
  return it ? { x: it.x, y: it.y } : null;
}

/**
 * Boss đánh một người với hệ số `mult`. Trả true khi đòn thật sự trúng: không bị né, đỡ hay gạt.
 */
export function strikeOne(sim: BattleSim, boss: Unit, who: Victim, mult: number, lingering: boolean): boolean {
  const v = who.u;
  // Mốc trúng đòn chỉ đổi khi đòn thật sự vào người: nhờ vậy phân biệt được với né, đỡ và gạt.
  const was = v.hurtAt;
  v.hurtAt = -2e9;
  if (who.kind === 'unit') combat.dealDamage(sim, boss, who.u, mult * (who.u.shiki ? BOSS_RULES.shikiTaken : 1), 'enemy', undefined, undefined, lingering);
  else troops.hitAlly(sim, boss, who.u, mult * BOSS_RULES.allyTaken);
  const landed = v.hurtAt > -1e9;
  if (!landed) v.hurtAt = was;
  return landed && v.alive;
}

function strike(sim: BattleSim, z: BossZone, boss: Unit): void {
  const tick = z.ticks;
  const mult = tick === 0 ? z.mult : (z.tickMult ?? 0);
  let hits = 0;
  const shot = shotOf(z);
  const hit = (who: Victim) => {
    if (sim.ended || !boss.alive || !inZone(z, who.u)) return;
    if (tick === 0 && z.seen) {
      if (z.seen.has(who.u.id)) return;
      z.seen.add(who.u.id);
    }
    if (mult > 0 && !strikeOne(sim, boss, who, mult, tick > 0)) return;
    hits++;
    if (who.u.alive) z.onHit?.(who, tick);
  };
  for (const o of [...sim.units]) if (o.alive && o.team !== boss.team && !o.untargetable) hit({ kind: 'unit', u: o });
  for (const a of sim.allyHeroes) if (a.alive) hit({ kind: 'ally', u: a });
  if (sim.ended) return;
  if (mult > 0) for (const g of [...sim.troops]) if (inZone(z, g)) troops.hurtTroop(sim, g, boss.atk * mult * BOSS_RULES.troopTaken);
  sim.emit({ type: 'bossStrike', t: sim.time, unit: boss.id, move: z.skill, tick, hits, zone: shot });
  if (tick === 0) z.onStrike?.();
}

/** Kéo một người về phía `to` với tốc độ `speed` px/giây. Đang lướt hay bay thì không kéo được. */
function drag(p: Unit | AllyHeroUnit, to: Pt, speed: number, dt: number): void {
  if ('action' in p && (p.action?.dash || p.action?.cloud || p.action?.kind === 'dragonGodFist')) return;
  const d = floorDist(p, to);
  if (d < 14) return;
  const k = Math.min(1, (speed * dt) / 1000 / d);
  p.x += (to.x - p.x) * k;
  p.y += (to.y - p.y) * k;
}

export function tickZones(sim: BattleSim, dt: number): void {
  if (!sim.bossZones.length) return;
  const drop = new Set<BossZone>();
  for (const z of [...sim.bossZones]) {
    const boss = sim.unit(z.by);
    // Boss gục, hoặc chiêu bị ngắt trước khi chạm: vùng tan.
    if (!boss?.alive || (!z.struck && z.act && sim.time < z.act.end && boss.action !== z.act)) {
      drop.add(z);
      continue;
    }
    if (sim.time < z.warnAt) continue;
    if (z.place) {
      const p = z.place();
      z.place = undefined;
      if (!p) {
        drop.add(z);
        continue;
      }
      z.x = p.x;
      z.y = p.y;
    }
    if (z.chase && sim.time < Math.max(z.hitAt, z.endAt)) {
      const to = spotOf(sim, z.chase.id, z);
      if (to) {
        const d = floorDist(z, to);
        const k = d < 1 ? 1 : Math.min(1, (z.chase.speed * dt) / 1000 / d);
        z.x += (to.x - z.x) * k;
        z.y += (to.y - z.y) * k;
      }
    }
    for (const s of z.safe ?? []) if (s.onBoss) Object.assign(s, { x: boss.x, y: boss.y });
    if (z.pull) for (const h of [...sim.units.filter((o) => o.alive && o.team !== boss.team && !o.untargetable), ...sim.allyHeroes.filter((a) => a.alive)]) {
      if (floorDist(h, z) <= z.pull.reach) drag(h, z, z.pull.speed, dt);
    }
    if (!z.struck) {
      if (sim.time < z.hitAt) continue;
      z.struck = true;
      strike(sim, z, boss);
      if (sim.ended) return;
      if (z.every) z.nextTick = sim.time + z.every;
    } else if (z.every && sim.time >= z.nextTick! && sim.time < z.endAt) {
      z.ticks++;
      z.nextTick! += z.every;
      strike(sim, z, boss);
      if (sim.ended) return;
    }
    if (sim.time >= z.endAt) drop.add(z);
  }
  if (drop.size) sim.bossZones = sim.bossZones.filter((z) => !drop.has(z));
}

/** Sân dừng hình (tuyệt kỹ của Kael): mọi vùng chờ thêm đúng chừng đó. */
export function shiftZones(sim: BattleSim, ms: number): void {
  for (const z of sim.bossZones) {
    if (z.warnAt > sim.time - ms) z.warnAt += ms;
    if (!z.struck) z.hitAt += ms;
    if (z.nextTick !== undefined) z.nextTick += ms;
    z.endAt += ms;
  }
}

// ------------------------------------------------------------ tránh vùng

/** Từ lúc vùng hiện tới lúc Phó tướng hoặc tướng tự động bắt đầu bước ra. */
export const REACT_MS = 420;

const visible = (sim: BattleSim, z: BossZone, react: number) =>
  sim.time >= z.warnAt + react && !z.place && (z.struck ? !!z.every && sim.time < z.endAt : true);

/**
 * Chỗ gần nhất để bước ra khỏi các vùng đang phủ `p`. null nếu không cần tránh hoặc không có đường.
 * Đã chọn chỗ thì giữ tới khi ra khỏi vùng, trừ khi có vùng mới phủ lên: đổi ý mỗi bước là đứng giật tại chỗ.
 * `self`: người đang bị vùng bám theo thì không né vùng đó (nó đi theo mình).
 */
export function escapeSpot(sim: BattleSim, p: Pt, self: number, react = REACT_MS): Pt | null {
  const list = sim.bossZones.filter((z) => visible(sim, z, react) && !(z.chase?.id === self && z.chase.speed === Infinity));
  const PAD = 12;
  const now = list.filter((z) => inZone(z, p, z.pull ? 45 : PAD));
  if (!now.length) {
    sim.fleeing.delete(self);
    return null;
  }
  const clear = (s: Pt) => s.x >= 50 && s.x <= ARENA.width - 50 && s.y >= ARENA.floorTop && s.y <= ARENA.floorBottom && !list.some((z) => inZone(z, s, PAD));
  const kept = sim.fleeing.get(self);
  if (kept && clear(kept) && Math.hypot(kept.x - p.x, kept.y - p.y) > 3) return kept;
  const spots: Pt[] = [];
  for (const z of now) {
    for (const s of z.safe ?? []) if (s.right !== false) spots.push({ x: s.x, y: s.y });
    if (z.gap) spots.push({ x: z.gap.x, y: p.y });
  }
  for (const d of [45, 80, 120, 170, 230, 300]) {
    for (let k = 0; k < 16; k++) {
      const ang = (k * Math.PI) / 8;
      spots.push({ x: p.x + Math.cos(ang) * d, y: p.y + (Math.sin(ang) * d) / 2 });
    }
  }
  let best: Pt | null = null;
  let cost = Infinity;
  for (const s of spots) {
    if (!clear(s)) continue;
    const c = Math.hypot(s.x - p.x, (s.y - p.y) * 1.2);
    if (c < cost) {
      cost = c;
      best = s;
    }
  }
  if (best) sim.fleeing.set(self, best);
  else sim.fleeing.delete(self);
  return best;
}

/** Bước này đi vào một vùng đang báo trong khi hiện đang đứng ngoài: tướng tự động dừng lại ở mép. */
export function stepsIntoZone(sim: BattleSim, from: Pt, to: Pt, react = REACT_MS): boolean {
  return sim.bossZones.some((z) => visible(sim, z, react) && !z.chase && inZone(z, to, 8) && !inZone(z, from, 8));
}

/** Phó tướng bước ra khỏi vùng nguy hiểm. Trả true nếu bước này đã dùng để né. */
export function evadeAlly(sim: BattleSim, a: AllyHeroUnit, idx: number, dt: number): boolean {
  if (!sim.bossZones.length || sim.time < (a.rootedUntil ?? 0)) return false;
  const to = escapeSpot(sim, a, a.id, REACT_MS + idx * 60);
  if (!to) return false;
  const dx = to.x - a.x;
  const dy = to.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return false;
  const k = Math.min(1, (a.moveSpeed * 1.1 * dt) / 1000 / d);
  a.x += dx * k;
  a.y += dy * k;
  if (Math.abs(dx) > 4) a.facing = dx > 0 ? 1 : -1;
  a.moving = true;
  return true;
}

/** Tướng người chơi có tự né vùng chiêu của boss lúc này không: đang bật Tự động và người chơi không tự đi. */
export const dodgesAlone = (sim: BattleSim, u: Unit): boolean =>
  u === sim.player.hero && sim.autoSkill && sim.bossZones.length > 0 && sim.pilotShikiId === null && sim.time >= sim.holdUntil;

/** Tướng người chơi đang bật Tự động: tự bước ra khi không vướng động tác nào. */
export function evadeHero(sim: BattleSim, u: Unit, dt: number): boolean {
  if (!sim.bossZones.length || (sim.time < u.rootedUntil && !u.frenzy)) return false;
  const to = escapeSpot(sim, u, u.id);
  if (!to) return false;
  const dx = to.x - u.x;
  const dy = to.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return false;
  const k = Math.min(1, (movement.effectiveMoveSpeed(sim, u) * 1.12 * dt) / 1000 / d);
  const at = onFloor({ x: u.x + dx * k, y: u.y + dy * k });
  u.x = at.x;
  u.y = at.y;
  sim.face(u, dx, 4);
  sim.setMoving(u, true);
  return true;
}
