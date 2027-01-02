/**
 * Thú triều: đồng hồ đợt quái, quái ra sân, đếm đợt đã quét sạch, và phần nghỉ giữa các đợt (sửa nhà, lính gác quay lại,
 * Ân Điển). Quái đi và đánh ở troops.ts, boss ở tideBoss.ts, vùng chiêu ở zones.ts. Số liệu ở config/tide.ts.
 */
import type { BlessingId } from '../../config/blessings';
import { isBossId } from '../../config/bosses';
import { HOLD } from '../../config/assault';
import { FOREST_UNITS } from '../../config/forest';
import { CHARGE } from '../../config/field';
import { BEASTS, isBossWave, TIDE, TIDE_BLESS, tideGifts, tideSpace, tideWave } from '../../config/tide';
import { mulberry32, type DefenseUnit } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { dropLine } from './autoRaid';
import { spawnBeast, willRise } from './beasts';
import { enroll } from './charge';
import { placeGuard } from './defenders';
import { toTile } from './grid';
import { risenBoss, spawnBoss } from './tideBoss';
import type { TideState } from './tideTypes';
import { landingPoint } from './waves';

/** Bao lâu xét một lần xem đợt nào đã sạch. */
const TALLY_MS = 200;
/** Hai con liền nhau trong một bầy ra cách nhau chừng này. */
const FILE_MS = 90;

/** `from`: đợt mở đầu. Các đợt trước nó coi như đã quét sạch. */
export function newTide(seed: number, from = 1): TideState {
  return {
    seed,
    rand: mulberry32((seed ^ 0x51ed270b) >>> 0),
    wave: from - 1,
    cleared: from - 1,
    next: tideWave(from, seed),
    nextAt: 0,
    warned: false,
    cameAt: 0,
    pace: 1,
    queue: [],
    waveOf: new Map(),
    risen: new Set(),
    counted: new Set(),
    kills: 0,
    bossKills: 0,
    bosses: [],
    zones: [],
    shoves: [],
    zoneSeq: 0,
    fleeing: new Map(),
    posts: [],
    tallyAt: 0,
  };
}

/** Bắt đầu trận: nhớ chỗ gác của từng lính và hẹn đợt đầu. Vào giữa chừng thì chọn bù Ân Điển của các đợt đã bỏ qua. */
export function beginTide(sim: AssaultSim): void {
  const t = sim.tide!;
  t.nextAt = sim.time + TIDE.firstMs;
  for (let i = tideGifts(t.next.n); i > 0; i--) sim.blessings?.owe(sim);
  t.posts = sim.units
    .filter((u) => u.alive && u.side === 'ally' && u.kind >= 0 && !u.shiki)
    .map((u) => ({ unit: u.id, post: { kind: u.kind, ...(sim.mind(u.id).home ?? toTile(u.x, u.y)) } }));
}

// ------------------------------------------------------------ quái ra sân

function spawnDue(sim: AssaultSim): void {
  const t = sim.tide!;
  if (!t.queue.length || sim.time < t.queue[0].at) return;
  let room = TIDE.fieldCap - sim.defenders().filter((u) => u.alive).length;
  while (t.queue.length && sim.time >= t.queue[0].at) {
    const s = t.queue[0];
    if (!s.boss && room <= 0) return;
    t.queue.shift();
    const at = dropLine(sim, s.angle, s.side);
    if (!at) continue;
    if (isBossId(s.id)) enroll(sim, 'enemy', [spawnBoss(sim, s.id, s.wave, at).unit], CHARGE.tideBoss);
    else enroll(sim, 'enemy', [spawnBeast(sim, s.id, s.wave, at)], (CHARGE.tide * BEASTS[s.id].traits.space) / tideSpace(s.wave));
    room--;
  }
}

/** Xác Ướp và Pharaoh đứng dậy một lần. */
export function raise(sim: AssaultSim): void {
  const t = sim.tide!;
  for (const u of sim.units) {
    if (u.alive || !willRise(sim, u)) continue;
    const { hpPct, delayMs } = FOREST_UNITS[u.beast!].rise!;
    if (sim.time - u.deadAt < delayMs) continue;
    t.risen.add(u.id);
    u.alive = true;
    u.hp = Math.max(1, Math.round(u.maxHp * hpPct));
    u.born = sim.time;
    u.impact = 0;
    u.actionEnd = 0;
    u.next = sim.time + 500;
    u.stunnedUntil = u.burnUntil = u.slowedUntil = u.wetUntil = u.weakenUntil = 0;
    u.rootedUntil = 0;
    sim.forgetMind(u.id);
    sim.raidQueue.push({ type: 'rise', t: sim.time, unit: u.id, x: u.x, y: u.y });
    risenBoss(sim, u);
  }
}

// ------------------------------------------------------------ đồng hồ đợt

function clock(sim: AssaultSim): void {
  const t = sim.tide!;
  const warn = TIDE.warnMs * t.pace;
  // Đợt trước chưa ra hết khỏi bìa rừng thì đợt sau chờ.
  if (t.queue.length) t.nextAt = Math.max(t.nextAt, sim.time + warn);
  const w = t.next;
  const points = () => w.packs.map((p) => landingPoint(sim, p.angle));
  if (!t.warned && sim.time >= t.nextAt - warn) {
    t.warned = true;
    t.nextAt = Math.max(t.nextAt, sim.time + warn);
    sim.raidQueue.push({ type: 'tideSoon', t: sim.time, n: w.n, leg: w.leg.name, bosses: [...w.bosses], points: points(), inMs: t.nextAt - sim.time });
  }
  if (sim.time < t.nextAt) return;
  t.wave = w.n;
  t.warned = false;
  t.cameAt = sim.time;
  t.pace = 1;
  t.nextAt = sim.time + (w.bosses.length ? TIDE.bossGapMs : TIDE.gapMs);
  for (const p of w.packs) {
    const row = Math.min(8, p.beasts.length);
    p.beasts.forEach((id, i) => t.queue.push({ at: sim.time + i * FILE_MS, id, boss: false, angle: p.angle, side: row > 1 ? ((i % row) / (row - 1)) * 8 - 4 : 0, wave: w.n }));
    if (p.boss) t.queue.push({ at: sim.time + 700, id: p.boss, boss: true, angle: p.angle, side: 0, wave: w.n });
  }
  t.queue.sort((a, b) => a.at - b.at);
  sim.raidQueue.push({ type: 'tideWave', t: sim.time, n: w.n, points: points() });
  t.next = tideWave(w.n + 1, t.seed);
}

/** Đếm quái và boss vừa gục, dọn boss đã chết hẳn. `standing` nhận từng con còn đứng hoặc sắp đứng dậy. */
export function tallyFallen(sim: AssaultSim, standing: (u: DefenseUnit) => void): void {
  const t = sim.tide!;
  for (const u of sim.units) {
    if (!u.beast) continue;
    if (u.alive || willRise(sim, u)) standing(u);
    else if (!t.counted.has(u.id)) {
      t.counted.add(u.id);
      t.kills++;
      if (!isBossId(u.beast)) continue;
      t.bossKills++;
      sim.raidQueue.push({ type: 'bossDown', t: sim.time, unit: u.id, boss: u.beast, x: u.x, y: u.y });
    }
  }
  t.bosses = t.bosses.filter((b) => b.unit.alive || willRise(sim, b.unit));
}

/** Xem những đợt nào không còn con nào: đợt thứ n chỉ tính khi mọi đợt trước nó cũng sạch. */
function tally(sim: AssaultSim): void {
  const t = sim.tide!;
  if (sim.time < t.tallyAt) return;
  t.tallyAt = sim.time + TALLY_MS;
  const busy = new Set(t.queue.map((s) => s.wave));
  tallyFallen(sim, (u) => busy.add(t.waveOf.get(u.id) ?? t.wave));
  while (t.cleared < t.wave && !busy.has(t.cleared + 1)) swept(sim, ++t.cleared);
}

/** Đợt `n` vừa sạch: sửa nhà, chọn Ân Điển. Sau boss thì lính gác và tướng đã gục cũng quay lại. */
function swept(sim: AssaultSim, n: number): void {
  const t = sim.tide!;
  const rest = isBossWave(n);
  mendVillage(sim, rest ? TIDE.restMend : TIDE.mend);
  if (rest) {
    recallGuards(sim);
    // Tướng đang nằm chờ thì đứng dậy ngay nhịp sau.
    for (const u of [sim.commander!, ...sim.allyHeroes]) if (!u.alive) u.deadAt = Math.min(u.deadAt, sim.time - HOLD.reviveMs);
  }
  sim.raidQueue.push({ type: 'tideClear', t: sim.time, n, rest });
  if (n === t.wave) {
    if (sim.time - t.cameAt < TIDE.swiftMs) t.pace = TIDE.hurry;
    t.nextAt = Math.min(t.nextAt, sim.time + (rest ? TIDE.restMs : TIDE.clearMs) * t.pace);
  }
  if (n % TIDE.blessEvery === 0) sim.blessings?.owe(sim);
}

/** Công trình và tường còn đứng hồi `share` máu. Thứ đã sập thì nằm yên tới hết trận. */
function mendVillage(sim: AssaultSim, share: number): void {
  const mend = (u: DefenseUnit): number => {
    if (!u.alive) return 0;
    const got = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * share));
    u.hp += got;
    return got;
  };
  for (const w of sim.walls) mend(w.unit);
  for (const b of sim.buildings) {
    const amount = mend(b.unit);
    if (amount > 0) sim.raidQueue.push({ type: 'mend', t: sim.time, x: b.x, y: b.y, amount });
  }
}

/** Lính gác đã gục quay lại đúng chỗ cũ. */
function recallGuards(sim: AssaultSim): void {
  for (const p of sim.tide!.posts) {
    if (sim.unit(p.unit)?.alive) continue;
    const u = placeGuard(sim, p.post);
    p.unit = u.id;
    u.maxHp = u.hp = Math.round(u.maxHp * (1 + TIDE_BLESS.hornHp * sim.bless('horn')));
    sim.raidQueue.push({ type: 'guardBack', t: sim.time, unit: u.id, x: u.x, y: u.y });
  }
}

/** Tác dụng tức thì của Ân Điển vừa chọn. Phần cộng dồn đọc lại từ `sim.bless` ở chỗ dùng. */
export function tideBlessed(sim: AssaultSim, id: BlessingId): void {
  if (id === 'wall') mendVillage(sim, TIDE_BLESS.wallHeal);
  if (id !== 'horn') return;
  const n = sim.bless('horn');
  const up = (1 + TIDE_BLESS.hornHp * n) / (1 + TIDE_BLESS.hornHp * (n - 1));
  for (const p of sim.tide!.posts) {
    const u = sim.unit(p.unit);
    if (!u?.alive) continue;
    const max = Math.round(u.maxHp * up);
    u.hp += max - u.maxHp;
    u.maxHp = max;
  }
  recallGuards(sim);
}

export function tickTide(sim: AssaultSim): void {
  spawnDue(sim);
  raise(sim);
  tally(sim);
  clock(sim);
}
