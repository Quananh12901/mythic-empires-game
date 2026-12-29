/** Làng trong trận Đánh làng: dựng công trình, tường, bẫy; vùng cấm thả quân; của cải; theo dõi thứ gì vừa sập. */
import { durability } from '../../config/evolution';
import { ASSAULT, buildingRole, HOLD, starsFor, type BuildingRole } from '../../config/assault';
import { BUILDINGS } from '../../config/buildings';
import { MAP_TILES } from '../../config/constants';
import { SUN_FIGHT } from '../../config/hunt';
import { TOWERS, towerDamage, type TowerId } from '../../config/towers';
import type { BuildingTypeId } from '../../core/types';
import type { DefenseUnit } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { EDGE, toField, type Pt, type Rect } from './grid';
import type { Loot, RaidBuilding } from './types';

/** Mỗi loại của cải nằm ở đâu và chia theo phần nào. */
const LOOT_SPOTS: Record<keyof Loot, Partial<Record<BuildingTypeId, number>>> = {
  gold: { townhall: 3, goldvault: 3, house: 1, farm: 1.5 },
  wood: { townhall: 2, goldvault: 1, sawmill: 3 },
  stone: { townhall: 2, goldvault: 1, quarry: 3 },
};

function structure(sim: AssaultSim, type: BuildingTypeId, level: number, rect: Rect): DefenseUnit {
  const p = toField(rect.x + rect.size / 2, rect.y + rect.size / 2);
  const u = sim.add({
    side: sim.homeSide,
    kind: -1,
    hero: null,
    enemyType: null,
    look: `building:${type}`,
    name: BUILDINGS[type].name,
    x: p.x,
    y: p.y,
    hp: durability(BUILDINGS[type].baseDurability, level),
    atk: 0,
    def: 0,
    heal: 0,
    level,
    speed: 0,
    range: 0,
    cooldownMs: 0,
    windupMs: 0,
    actionMs: 0,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  u.troopTaken = type === 'wall' ? ASSAULT.troopVsWall : ASSAULT.troopVsBuilding;
  return u;
}

export function setupVillage(sim: AssaultSim): void {
  for (const b of sim.raid.plan.buildings) {
    const size = BUILDINGS[b.type].size;
    const rect: Rect = { x: b.x, y: b.y, size };
    const cx = b.x + size / 2;
    const cy = b.y + size / 2;
    const { x, y } = toField(cx, cy);
    const role = buildingRole(b.type);
    if (role === 'trap') {
      sim.traps.push({ level: b.level, cx, cy, x, y, fireAt: 0, sprung: false });
      continue;
    }
    const unit = structure(sim, b.type, b.level, rect);
    if (role === 'wall') {
      // Tường không nằm trong danh sách mục tiêu: chỉ ai bị chắn đường mới đánh tường.
      sim.units.pop();
      sim.grid.setWall(b.x, b.y, sim.walls.length);
      sim.walls.push({ unit, rect, level: b.level, gone: false });
      sim.structs.set(unit.id, unit);
    } else {
      sim.grid.setBuilding(rect, true);
      const id = b.type as TowerId;
      sim.buildings.push({
        unit,
        type: b.type,
        role,
        level: b.level,
        rect,
        cx,
        cy,
        x,
        y,
        loot: { gold: 0, wood: 0, stone: 0 },
        tower: role === 'defense' ? { id, def: TOWERS[id], dmg: towerDamage(id, b.level), next: 0, shotAt: -1e9, aimX: x, aimY: y + 60 } : null,
        gone: false,
      });
      sim.structs.set(unit.id, unit);
      sim.buildingIds.set(unit.id, sim.buildings.length - 1);
    }
    markZone(sim, rect, 1);
  }
  for (const k of ['gold', 'wood', 'stone'] as const) {
    const total = sim.buildings.reduce((s, b) => s + (LOOT_SPOTS[k][b.type] ?? 0), 0);
    if (total) for (const b of sim.buildings) b.loot[k] = (sim.raid.loot[k] * (LOOT_SPOTS[k][b.type] ?? 0)) / total;
  }
}

/** Cộng hoặc trừ vùng cấm thả quân (hoặc cấm địch đổ bộ) quanh một công trình hay đoạn tường. */
function markZone(sim: AssaultSim, r: Rect, d: 1 | -1): void {
  const n = sim.hold ? HOLD.landGap : ASSAULT.noDeploy;
  for (let y = Math.max(0, r.y - n); y < Math.min(MAP_TILES, r.y + r.size + n); y++) {
    for (let x = Math.max(0, r.x - n); x < Math.min(MAP_TILES, r.x + r.size + n); x++) sim.noDrop[y * MAP_TILES + x] += d;
  }
}

/** Thả quân xuống ô (gx, gy) được không: trong sân, không sát công trình hay tường còn đứng. */
export function canDrop(sim: AssaultSim, at: Pt): boolean {
  const lim = EDGE - 0.2;
  if (at.x < -lim || at.y < -lim || at.x > MAP_TILES + lim || at.y > MAP_TILES + lim) return false;
  // Săn boss: sân trống, chỉ không thả sát người La Hầu.
  if (sim.hunt) return Math.hypot(at.x - sim.hunt.at.x, at.y - sim.hunt.at.y) >= SUN_FIGHT.clear;
  const tx = Math.floor(at.x);
  const ty = Math.floor(at.y);
  if (tx < 0 || ty < 0 || tx >= MAP_TILES || ty >= MAP_TILES) return true;
  return sim.noDrop[ty * MAP_TILES + tx] === 0;
}

/** Của cải đã lấy: mất bao nhiêu phần máu thì lấy được bấy nhiêu phần trong công trình đó. */
export function lootTaken(sim: AssaultSim): Loot {
  const out: Loot = { gold: 0, wood: 0, stone: 0 };
  for (const b of sim.buildings) {
    const cut = 1 - Math.max(0, b.unit.hp) / b.unit.maxHp;
    if (cut <= 0) continue;
    out.gold += b.loot.gold * cut;
    out.wood += b.loot.wood * cut;
    out.stone += b.loot.stone * cut;
  }
  return { gold: Math.round(out.gold), wood: Math.round(out.wood), stone: Math.round(out.stone) };
}

/** Công trình gần (gx, gy) nhất trong các loại hợp với `want`; không còn loại đó thì lấy bất kỳ. */
export function nearestBuilding(sim: AssaultSim, gx: number, gy: number, want?: (role: BuildingRole) => boolean, jitter = 0): number {
  let best = -1;
  let bd = Infinity;
  let any = -1;
  let ad = Infinity;
  sim.buildings.forEach((b, i) => {
    if (b.gone) return;
    const dx = Math.max(b.rect.x - gx, 0, gx - b.rect.x - b.rect.size);
    const dy = Math.max(b.rect.y - gy, 0, gy - b.rect.y - b.rect.size);
    // Chênh nhẹ theo từng lính để cả đám không dồn vào đúng một nhà.
    const d = Math.hypot(dx, dy) + (jitter ? ((i * 7 + jitter * 13) % 10) * 0.08 : 0);
    if (d < ad) {
      ad = d;
      any = i;
    }
    if (want?.(b.role) && d < bd) {
      bd = d;
      best = i;
    }
  });
  return best >= 0 ? best : any;
}

function fell(sim: AssaultSim, b: RaidBuilding, index: number): void {
  b.gone = true;
  sim.grid.setBuilding(b.rect, false);
  sim.grid.forget(b.unit.id);
  markZone(sim, b.rect, -1);
  sim.fallen++;
  sim.raidQueue.push({ type: 'down', t: sim.time, index, role: b.role, x: b.x, y: b.y, size: b.rect.size });
  if (b.role === 'townhall') sim.townhallDown = true;
}

/** Mỗi nhịp: gỡ công trình và tường vừa sập khỏi đường đi, tính lại phần trăm và số sao. */
export function sweepVillage(sim: AssaultSim): void {
  const before = sim.fallen;
  sim.buildings.forEach((b, i) => {
    if (!b.gone && !b.unit.alive) fell(sim, b, i);
  });
  sim.walls.forEach((w, i) => {
    if (w.gone || w.unit.alive) return;
    w.gone = true;
    sim.grid.setWall(w.rect.x, w.rect.y, -1);
    markZone(sim, w.rect, -1);
    sim.wallsDown++;
    sim.raidQueue.push({ type: 'wallDown', t: sim.time, index: i, ...toField(w.rect.x + 0.5, w.rect.y + 0.5) });
  });
  if (sim.fallen === before) return;
  const stars = starsFor(sim.percent, sim.townhallDown);
  while (sim.stars < stars) {
    sim.stars++;
    if (!sim.hold) sim.raidQueue.push({ type: 'star', t: sim.time, stars: sim.stars });
  }
}
