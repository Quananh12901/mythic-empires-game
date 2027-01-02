/**
 * Viện binh và lúc làng vỡ, chỉ có ở trận Đánh làng với làng máy. Người giữ làng đã ngã hết, hoặc làng đã mất nhiều nhà, thì quân
 * các làng bên kéo tới hai bên sườn và xông thẳng vào đội tấn công, không đứng gác. Hết viện binh mà không còn ai giữ thì làng vỡ:
 * lửa lan khắp làng, mọi đòn lên nhà mạnh gấp `RELIEF.rout` lần và Khí thế đầy ngay. Nhờ vậy trận nào cũng kết bằng cảnh cả làng
 * sập xuống, thay vì đứng gõ từng căn nhà trống.
 * Số đo ở `RELIEF` trong config/assault.ts, quân từng đợt soạn ở `villageRelief` (setup.ts).
 */
import { raidTraits, RELIEF } from '../../config/assault';
import { MAP_TILES } from '../../config/constants';
import { CHARGE } from '../../config/field';
import type { HeroId } from '../../config/heroes';
import * as combat from '../defense/combat';
import type { AssaultSim } from './AssaultSim';
import { dropLine } from './autoRaid';
import { enroll } from './charge';
import { spawnSoldier } from './defenders';
import { toField, toTile, type Pt } from './grid';
import { landCaptain, landingPoint, landingRank } from './waves';

/** Một lính của viện binh. `hp`, `atk`: hệ số nhân. */
interface ReliefTroop {
  kind: number;
  hp: number;
  atk: number;
}

export interface ReliefWave {
  level: number;
  troops: readonly ReliefTroop[];
  captain?: { heroId: HeroId; level: number; hp: number; atk: number };
}

export interface ReliefState {
  /** Số đợt đã ra sân. */
  sent: number;
  /** Lúc đợt vừa báo sẽ ra sân; 0 là chưa báo. */
  at: number;
  /** Hướng kéo tới, tính từ tâm làng. */
  angle: number;
  /** Người chờ tới lượt bước ra, `troop` null là tướng dẫn quân. `worth`: hạ được thì phe mình thêm chừng này Khí thế. */
  queue: { at: number; side: number; troop: ReliefTroop | null; worth: number }[];
  /** Làng đã vỡ. */
  routed: boolean;
  /** Nhịp cháy kế tiếp. */
  burnAt: number;
}

/** Lửa liếm vào nhà theo nhịp này. */
const BURN_MS = 250;

export const newRelief = (): ReliefState => ({ sent: 0, at: 0, angle: 0, queue: [], routed: false, burnAt: 0 });

/** Giữa làng, nơi viện binh đứng chờ khi chưa thấy ai để đánh. */
function center(sim: AssaultSim): Pt {
  const hall = sim.buildings.find((b) => b.role === 'townhall');
  return hall ? { x: hall.cx, y: hall.cy } : { x: MAP_TILES / 2, y: MAP_TILES / 2 };
}

/** Tới từ bên sườn của đội tấn công, mỗi đợt một bên, để hai phe gặp nhau sau vài giây. */
function flankOf(sim: AssaultSim, n: number): number {
  const list = sim.raiders();
  const mid = list.reduce((s, f) => ({ x: s.x + f.x / list.length, y: s.y + f.y / list.length }), { x: 0, y: 0 });
  const p = toTile(mid.x, mid.y);
  return Math.atan2(p.y - MAP_TILES / 2, p.x - MAP_TILES / 2) + (n % 2 ? -1 : 1) * RELIEF.flank;
}

/** Báo trước: đợt nào, tới từ đâu, ai dẫn. */
function call(sim: AssaultSim, w: ReliefWave, of: number): void {
  const r = sim.relief!;
  r.angle = flankOf(sim, r.sent);
  r.at = sim.time + RELIEF.warnMs;
  const p = landingPoint(sim, r.angle);
  sim.raidQueue.push({ type: 'waveSoon', t: sim.time, n: r.sent + 1, of, x: p.x, y: p.y, inMs: RELIEF.warnMs, heroes: w.captain ? [w.captain.heroId] : [], relief: true });
}

function send(sim: AssaultSim, w: ReliefWave, of: number): void {
  const r = sim.relief!;
  r.at = 0;
  r.sent++;
  const space = w.troops.reduce((s, t) => s + raidTraits(t.kind).space, 0);
  const row = Math.min(8, w.troops.length);
  [...w.troops]
    .sort((a, b) => landingRank(a.kind) - landingRank(b.kind))
    .forEach((troop, i) => r.queue.push({ at: sim.time + i * 80, side: ((i % row) / Math.max(1, row - 1)) * 9 - 4.5, troop, worth: (CHARGE.relief * raidTraits(troop.kind).space) / space }));
  if (w.captain) r.queue.push({ at: sim.time + 500, side: 0, troop: null, worth: CHARGE.reliefCaptain });
  r.queue.sort((a, b) => a.at - b.at);
  const p = landingPoint(sim, r.angle);
  sim.raidQueue.push({ type: 'wave', t: sim.time, n: r.sent, of, x: p.x, y: p.y });
}

function arrive(sim: AssaultSim, w: ReliefWave, l: ReliefState['queue'][number]): void {
  const at = dropLine(sim, sim.relief!.angle, l.side);
  if (!at) return;
  const home = center(sim);
  const t = l.troop;
  const u = t ? spawnSoldier(sim, 'enemy', t.kind, w.level, 0, at) : landCaptain(sim, w.captain!, at, w.captain!.hp, w.captain!.atk);
  if (t) {
    u.maxHp = u.hp = Math.round(u.maxHp * t.hp);
    u.atk = Math.round(u.atk * t.atk * 10) / 10;
    sim.events.push({ type: 'foeSummon', t: sim.time, unit: u.id, kind: t.kind, x: u.x, y: u.y });
  } else {
    const p = toField(home.x, home.y);
    Object.assign(u.guard!, { homeX: p.x, homeY: p.y });
  }
  Object.assign(sim.mind(u.id), { home, hunts: true });
  enroll(sim, 'enemy', [u], l.worth);
}

/** Nhà còn đứng cháy dần. Nhà nào bén lửa trước thì sập trước, để cả làng đổ nối nhau chứ không sập cùng một lúc. */
function burn(sim: AssaultSim): void {
  const r = sim.relief!;
  if (sim.time < r.burnAt) return;
  r.burnAt = sim.time + BURN_MS;
  sim.buildings.forEach((b, i) => {
    if (b.gone) return;
    const pace = 1 + 0.5 * ((i * 7) % 10) / 10;
    combat.damageUnit(sim, b.unit, (b.unit.maxHp * RELIEF.burn * pace * BURN_MS) / 1000 / RELIEF.rout, 0);
  });
}

function rout(sim: AssaultSim): void {
  sim.relief!.routed = true;
  const ours = sim.charge?.sides.ally;
  if (ours) ours.gauge = CHARGE.max;
  const p = center(sim);
  sim.raidQueue.push({ type: 'rout', t: sim.time, ...toField(p.x, p.y) });
}

export function tickRelief(sim: AssaultSim): void {
  const r = sim.relief!;
  const list = sim.raid.relief ?? [];
  while (r.queue.length && sim.time >= r.queue[0].at) arrive(sim, list[r.sent - 1], r.queue.shift()!);
  if (r.routed) return burn(sim);
  if (r.queue.length) return;
  if (r.at) {
    if (sim.time >= r.at) send(sim, list[r.sent], list.length);
    return;
  }
  // Người chơi chưa còn ai trên sân thì chưa có ai để đánh.
  if (!sim.raiders().length) return;
  const empty = !sim.defenders().some((u) => u.alive);
  const next = sim.percent < RELIEF.over ? list[r.sent] : undefined;
  if (next) {
    if (empty || sim.percent >= RELIEF.at[r.sent]) call(sim, next, list.length);
  } else if (empty) rout(sim);
}

/** Thời gian ngưng (tuyệt kỹ của Kael): lùi giờ của viện binh. */
export function shiftRelief(sim: AssaultSim, dt: number): void {
  const r = sim.relief;
  if (!r) return;
  if (r.at) r.at += dt;
  r.burnAt += dt;
  for (const l of r.queue) l.at += dt;
}
