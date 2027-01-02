/** Giữ làng: địch đổ bộ theo từng đợt. Mỗi đợt tới từ một hướng, báo trước vài giây để kịp dẫn tướng ra chặn. */
import { formMods, settleMoving } from '../../config/allyKit';
import { troopDef } from '../../config/army';
import { HOLD, raidTraits, type RaidArmy } from '../../config/assault';
import { CHARGE } from '../../config/field';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import * as guards from '../defense/guards';
import type { DefenseUnit } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { dropLine, edgeAt } from './autoRaid';
import { enroll } from './charge';
import { heroReady, heroStrike, spawnSoldier } from './defenders';
import { toField, toTile, type Pt } from './grid';
import { faceWall, thinkRaid, wallInReach } from './heroes';
import { walkTo } from './move';

/** Kẻ còn trên thuyền, chờ tới lượt nhảy xuống. */
interface Landing {
  at: number;
  kind: number;
  hero: TeamMemberSpec | null;
  side: number;
}

export interface WaveState {
  /** Số đợt đã đổ bộ. */
  landed: number;
  /** Lúc đợt kế tiếp đổ bộ. */
  nextAt: number;
  warned: boolean;
  /** Lúc đợt gần nhất đổ bộ, đã dọn sạch nó chưa, và hệ số của khoảng chờ sau nó (dọn nhanh thì ngắn lại). */
  cameAt: number;
  swept: boolean;
  pace: number;
  queue: Landing[];
  angle: number;
  /** Hạ một chỗ quân của đợt này được chừng này Khí thế. */
  worth: number;
}

export const newWaves = (): WaveState => ({ landed: 0, nextAt: 0, warned: false, cameAt: 0, swept: false, pace: 1, queue: [], angle: 0, worth: 0 });

/** Giữ làng: mọi đợt đã đổ bộ hết, không còn ai tới nữa. */
export const lastWaveIn = (sim: AssaultSim): boolean => sim.hold && !sim.field && !sim.tide && sim.waves.landed >= (sim.raid.waves?.length ?? 0) && !sim.waves.queue.length;

/** Điểm đổ bộ của một đợt (toạ độ sân). */
export function landingPoint(sim: AssaultSim, angle: number): Pt {
  const p = edgeAt(sim, angle) ?? { x: 0, y: 0 };
  return toField(p.x, p.y);
}

/** Ai bước ra trước: lính đỡ đòn và lính nổ tường trước, lính hồi máu sau cùng. */
export function landingRank(kind: number): number {
  const d = troopDef(kind);
  const t = raidTraits(kind);
  if (d.taunt || t.prefer === 'defense') return 0;
  if (t.blast) return 1;
  if (d.base.heal > 0 && d.base.atk === 0) return 4;
  return d.melee ? 2 : 3;
}

const order = (army: RaidArmy): number[] =>
  Object.entries(army)
    .flatMap(([k, n]) => Array<number>(n).fill(Number(k)))
    .sort((a, b) => landingRank(a) - landingRank(b) || a - b);

export function tickWaves(sim: AssaultSim): void {
  const list = sim.raid.waves ?? [];
  const w = sim.waves;
  while (w.queue.length && sim.time >= w.queue[0].at) land(sim, w.queue.shift()!, w.angle);
  if (w.landed >= list.length || w.queue.length) return;
  // Quét sạch đợt trước thì đợt sau tới sớm hơn, quét càng nhanh càng khỏi phải đợi.
  if (w.landed && !w.swept && sim.raiders().length === 0) {
    w.swept = true;
    if (sim.time - w.cameAt < HOLD.swiftMs) w.pace = HOLD.hurry;
    w.nextAt = Math.min(w.nextAt, sim.time + HOLD.clearMs * w.pace);
  }
  const next = list[w.landed];
  const warn = HOLD.warnMs * w.pace;
  if (!w.warned && sim.time >= w.nextAt - warn) {
    w.warned = true;
    w.nextAt = Math.max(w.nextAt, sim.time + warn);
    const p = landingPoint(sim, next.angle);
    sim.raidQueue.push({ type: 'waveSoon', t: sim.time, n: w.landed + 1, of: list.length, x: p.x, y: p.y, inMs: w.nextAt - sim.time, heroes: (next.heroes ?? []).map((h) => h.heroId) });
  }
  if (sim.time < w.nextAt) return;
  const kinds = order(next.army);
  w.angle = next.angle;
  w.worth = CHARGE.pack / Math.max(1, kinds.reduce((s, k) => s + raidTraits(k).space, 0));
  w.landed++;
  w.warned = w.swept = false;
  w.cameAt = sim.time;
  w.pace = 1;
  w.nextAt = sim.time + HOLD.gapMs;
  kinds.forEach((kind, i) => {
    const row = Math.min(9, kinds.length);
    w.queue.push({ at: sim.time + i * 70, kind, hero: null, side: ((i % row) / Math.max(1, row - 1)) * 9 - 4.5 });
  });
  (next.heroes ?? []).forEach((hero, i) => w.queue.push({ at: sim.time + 500 + i * 300, kind: -1, hero, side: (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 1.6 }));
  w.queue.sort((a, b) => a.at - b.at);
  const p = landingPoint(sim, next.angle);
  sim.raidQueue.push({ type: 'wave', t: sim.time, n: w.landed, of: list.length, x: p.x, y: p.y });
}

/** Tướng dẫn quân bước vào sân giữa trận. `hp`, `atk`: hệ số nhân. */
export function landCaptain(sim: AssaultSim, who: TeamMemberSpec, at: Pt, hp: number, atk: number): DefenseUnit {
  const f = toField(at.x, at.y);
  const from = sim.units.length;
  guards.spawnGuards(sim, [{ heroId: who.heroId, level: who.level, ...f }]);
  const u = sim.units[from];
  u.name = u.name.replace('trấn thủ', 'dẫn quân');
  u.maxHp = Math.round(u.maxHp * hp);
  u.hp = u.maxHp;
  u.atk = Math.round(u.atk * atk);
  // Đồng hồ chiêu của tướng trấn thủ tính từ đầu trận; người vừa tới phải chờ như người mới vào sân.
  u.guard!.cd = u.guard!.cd.map((v) => (v ? v + sim.time : 0));
  u.guard!.nextAssist += sim.time;
  sim.raidQueue.push({ type: 'captain', t: sim.time, heroId: who.heroId, x: f.x, y: f.y });
  return u;
}

function land(sim: AssaultSim, l: Landing, angle: number): void {
  const at = dropLine(sim, angle, l.side);
  if (!at) return;
  sim.used++;
  if (l.hero) {
    const power = sim.raid.keeperPower ?? 1;
    return enroll(sim, 'enemy', [landCaptain(sim, l.hero, at, power, power)], CHARGE.leadPack - CHARGE.pack);
  }
  const u = spawnSoldier(sim, 'enemy', l.kind, sim.raid.waveLevel ?? 1, sim.raid.wavePower ?? 0, at);
  enroll(sim, 'enemy', [u], sim.waves.worth * raidTraits(l.kind).space);
  sim.events.push({ type: 'foeSummon', t: sim.time, unit: u.id, kind: l.kind, x: u.x, y: u.y });
}

/** Tướng địch kéo quân vào làng: đánh người giữ làng ở gần, không có ai thì phá công trình, gặp tường thì phá tường. */
function captainAct(sim: AssaultSim, u: DefenseUnit, dt: number): void {
  const g = u.guard!;
  // Chiêu quét trúng công trình nào thì tính từ mép công trình đó.
  sim.look(u);
  sim.foeTurn = true;
  const free = heroReady(sim, u);
  sim.foeTurn = false;
  if (!free) return;
  const m = sim.mind(u.id);
  const at = toTile(u.x, u.y);
  const mods = formMods({ ...g, hp: u.hp, maxHp: u.maxHp }, sim.time);
  const range = u.range * mods.range;
  if (sim.time >= m.thinkAt) thinkRaid(sim, m, u, at, range, null);
  const wall = wallInReach(sim, m, at, range);
  const foe = wall >= 0 ? faceWall(sim, wall, at) : m.foe?.alive ? m.foe : m.aim >= 0 ? sim.buildings[m.aim].unit : null;
  if (!foe?.alive) {
    m.thinkAt = Math.min(m.thinkAt, sim.time);
    return;
  }
  if (heroStrike(sim, u, foe, range, mods.aspd, wall < 0)) return;
  if (!m.way) return;
  const step = u.speed * mods.move * (sim.time < u.slowedUntil ? 0.55 : 1) * sim.rushMove(u.side) * sim.tilesPerPx * dt;
  if (walkTo(sim, u, at, m.way, step, 'foot') < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

export function tickCaptains(sim: AssaultSim, dt: number): void {
  const list = sim.units.filter((u) => u.alive && u.guard && u.side === sim.raidSide);
  if (!list.length) return;
  const before = list.map((u) => ({ x: u.x, y: u.y }));
  for (const u of list) if (u.alive) captainAct(sim, u, dt);
  settleMoving(list, before, 0.012 * dt);
}
