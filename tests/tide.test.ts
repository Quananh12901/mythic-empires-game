import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { spawnBeast } from '../src/battle/assault/beasts';
import { toField, toTile } from '../src/battle/assault/grid';
import { tideSide } from '../src/battle/assault/setup';
import { spawnBoss, startMove, TB } from '../src/battle/assault/tideBoss';
import type { AssaultConfig, RaidEvent } from '../src/battle/assault/types';
import { escapeTile, inZone, touchesRect } from '../src/battle/assault/zones';
import { HOLD } from '../src/config/assault';
import { BLESSING_IDS } from '../src/config/blessings';
import { BOSS_IDS, bossMove, isBossId, type BossId, type BossSkillId } from '../src/config/bosses';
import { FOREST_UNITS, type ForestUnitId } from '../src/config/forest';
import { BEASTS, isBeast, isBossWave, TIDE, TIDE_BLESSINGS, TIDE_BOSSES, TIDE_LEGS, tideGifts, tideLeg, tideLoot, tideReward, tideSpace, tideStarts, tideUnits, tideWave } from '../src/config/tide';
import type { PlacedBuilding } from '../src/systems/villageGen';

const HALL: PlacedBuilding = { type: 'townhall', x: 19, y: 19, level: 10 };
const HOUSE: PlacedBuilding = { type: 'house', x: 12, y: 12, level: 10 };
const TOWER: PlacedBuilding = { type: 'archertower', x: 28, y: 19, level: 10 };

function tide(more: Partial<AssaultConfig> = {}, buildings = [HALL, HOUSE, TOWER], level = 40): AssaultSim {
  return new AssaultSim({
    plan: { civ: 'tamquoc', name: 'Làng thử', level: 10, buildings },
    role: 'hold',
    ...tideSide(5),
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    garrison: { level: 10, posts: [] },
    troopLevels: Array(30).fill(10),
    squad: [{ heroId: 'lubu', level }],
    posts: [{ heroId: 'lubu', x: 27, y: 27 }],
    autoSkill: true,
    ...more,
  });
}

/** Chạy `ms`, tự lấy thẻ Ân Điển đầu tiên, gom sự kiện. */
function play(sim: AssaultSim, ms: number, each?: () => void): RaidEvent[] {
  const seen: RaidEvent[] = [];
  sim.begin();
  const end = sim.time + ms;
  while (!sim.ended && sim.time < end) {
    sim.run(100);
    each?.();
    if (sim.blessings!.offer) sim.pickBlessing(sim.blessings!.offer[0]);
    seen.push(...sim.consumeRaidEvents());
  }
  return seen;
}

/** Hạ mọi quái đang đứng trên sân. */
function wipe(sim: AssaultSim): void {
  for (const u of sim.defenders()) Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
}

/** Một boss đứng cạnh Nhà chính trong trận đã bắt đầu, không có đợt nào khác tới. */
function duel(id: BossId, more: Partial<AssaultConfig> = {}, at = { x: 29, y: 29 }) {
  const sim = tide({ autoSkill: false, ...more });
  sim.begin();
  sim.tide!.nextAt = Infinity;
  const b = spawnBoss(sim, id, 5, at);
  sim.consumeRaidEvents();
  return { sim, b, u: b.unit };
}
const place = (u: { x: number; y: number }, x: number, y: number) => Object.assign(u, toField(x, y));

describe('danh sách đợt quái', () => {
  it('mỗi năm đợt là một chặng, đợt thứ năm có boss của chặng', () => {
    for (let n = 1; n <= 60; n++) {
      const w = tideWave(n, 3);
      expect(w.leg.no).toBe(Math.ceil(n / TIDE.legWaves));
      expect(w.bosses.length > 0, `đợt ${n}`).toBe(isBossWave(n));
      expect(w.packs.filter((p) => p.boss).map((p) => p.boss)).toEqual([...w.bosses]);
      const pool = [...w.leg.light, ...w.leg.odd, ...w.leg.heavy];
      for (const p of w.packs) for (const id of p.beasts) expect(pool).toContain(id);
    }
    expect(new Set(Array.from({ length: TIDE_LEGS }, (_, i) => tideLeg(i * 5 + 1).bosses[0]))).toEqual(new Set(BOSS_IDS));
  });

  it('qua sáu chặng thì quay lại bầy đầu và boss đi theo cặp', () => {
    const again = tideLeg(TIDE_LEGS * TIDE.legWaves + 1);
    expect(again.name).toBe(tideLeg(1).name);
    expect(again.bosses).toHaveLength(2);
    expect(new Set(again.bosses).size).toBe(2);
  });

  it('đợt nào cũng có quái, số chỗ không vượt mức của đợt', () => {
    for (let n = 1; n <= 60; n++) {
      const list = tideWave(n, n).packs.flatMap((p) => p.beasts);
      expect(list.length, `đợt ${n}`).toBeGreaterThan(0);
      const space = list.reduce((s, id) => s + BEASTS[id].traits.space, 0);
      expect(space).toBeLessThanOrEqual(tideSpace(n) * 1.25 + 1);
      if (n > 1) expect(tideSpace(n)).toBeGreaterThanOrEqual(tideSpace(n - 1));
    }
  });

  it('hai đợt liền nhau tới từ hai phía khác nhau, các bầy trong một đợt tản ra', () => {
    const gap = (a: number, b: number) => {
      const d = Math.abs(a - b) % (Math.PI * 2);
      return Math.min(d, Math.PI * 2 - d);
    };
    for (let n = 2; n <= 40; n++) {
      const [a, b] = [tideWave(n - 1, 9), tideWave(n, 9)];
      if (a.packs.length === 1 && b.packs.length === 1) expect(gap(a.packs[0].angle, b.packs[0].angle), `đợt ${n}`).toBeGreaterThan(1);
      for (let i = 0; i < b.packs.length; i++) for (let j = i + 1; j < b.packs.length; j++) expect(gap(b.packs[i].angle, b.packs[j].angle)).toBeGreaterThan(1);
    }
  });

  it('cùng một ngày thì trận nào cũng gặp đúng những đợt đó', () => {
    expect(tideWave(12, 77)).toEqual(tideWave(12, 77));
    expect(tideWave(12, 77).packs[0].angle).not.toBe(tideWave(12, 78).packs[0].angle);
  });

  it('danh sách tranh tải sẵn có đủ mọi con sẽ ra sân, kể cả quân boss gọi', () => {
    const units = tideUnits(16, 25);
    for (const id of ['scarab', 'mummy', 'scorpion', 'pharaoh', 'shadowRunner', 'shadowSoldier', 'shadowBrute', 'shadowLord'] as ForestUnitId[]) expect(units).toContain(id);
    for (const id of Object.keys(FOREST_UNITS) as ForestUnitId[]) expect(isBeast(id) || isBossId(id), id).toBe(true);
  });

  it('thưởng tăng dần theo đợt, đợt boss được gấp đôi', () => {
    for (let n = 2; n <= 40; n++) expect(tideLoot(n).gold).toBeGreaterThan(tideLoot(n - 1).gold);
    expect(tideReward(5).resources.gold!).toBeGreaterThan(tideReward(6).resources.gold!);
    expect(tideLoot(0)).toEqual({ gold: 0, wood: 0, stone: 0, heroXp: 0 });
  });
});

describe('đồng hồ đợt', () => {
  it('đợt nào cũng báo hướng trước, đúng chỗ quái ra', () => {
    const sim = tide();
    const seen = play(sim, 60_000, () => wipe(sim));
    const soon = seen.filter((e) => e.type === 'tideSoon');
    const waves = seen.filter((e) => e.type === 'tideWave');
    expect(waves.length).toBeGreaterThan(3);
    waves.forEach((w, i) => {
      expect(w.n).toBe(i + 1);
      expect(w.t - soon[i].t).toBeGreaterThanOrEqual(TIDE.warnMs * (i ? TIDE.hurry : 1) - 10);
      expect(soon[i].points).toEqual(w.points);
    });
  });

  it('dọn nhanh thì đợt sau tới ngay, dọn chậm thì vẫn được nghỉ đủ', () => {
    const gap = (killAfter: number): number => {
      const sim = tide();
      let came = 0;
      let swept = 0;
      let next = 0;
      for (const e of play(sim, 40_000, () => {
        for (const u of sim.defenders()) Object.assign(u, { hp: 1e9, maxHp: 1e9, atk: 0 });
        if (sim.tide!.wave && sim.time - sim.tide!.cameAt >= killAfter) wipe(sim);
      })) {
        if (e.type === 'tideWave' && e.n === 1) came = e.t;
        if (e.type === 'tideClear' && e.n === 1) swept = e.t;
        if (e.type === 'tideWave' && e.n === 2) next = e.t;
      }
      expect(swept - came).toBeGreaterThanOrEqual(killAfter);
      return next - swept;
    };
    expect(gap(TIDE.swiftMs - 4000)).toBeLessThan(TIDE.clearMs * TIDE.hurry + 300);
    expect(gap(TIDE.swiftMs + 2000)).toBeGreaterThanOrEqual(TIDE.clearMs - 10);
  });

  it('kỷ lục đủ xa thì được bắt đầu từ chặng sau', () => {
    expect(tideStarts(0)).toEqual([1]);
    expect(tideStarts(10)).toEqual([1]);
    expect(tideStarts(11)).toEqual([1, 6]);
    expect(tideStarts(22)).toEqual([1, 6, 11, 16]);
    expect([1, 2, 3, 6, 16].map(tideGifts)).toEqual([0, 0, 1, 2, 7]);
  });

  it('bắt đầu từ đợt 16: chọn đủ Ân Điển rồi quái của đợt đó mới ra', () => {
    const sim = tide(tideSide(5, 16));
    sim.begin();
    const from = sim.time;
    let picks = 0;
    while (sim.blessings!.offer) {
      expect(sim.blessings!.waiting).toBe(tideGifts(16) - picks - 1);
      sim.run(500);
      expect(sim.time, 'trận đứng yên lúc chọn').toBe(from);
      sim.pickBlessing(sim.blessings!.offer![0]);
      picks++;
    }
    expect(picks).toBe(tideGifts(16));
    const seen: RaidEvent[] = [];
    for (let i = 0; i < 120; i++) {
      sim.run(100);
      wipe(sim);
      if (sim.blessings!.offer) sim.pickBlessing(sim.blessings!.offer[0]);
      seen.push(...sim.consumeRaidEvents());
    }
    expect(seen.find((e) => e.type === 'tideWave')).toMatchObject({ n: 16 });
    expect(seen.find((e) => e.type === 'tideClear')).toMatchObject({ n: 16 });
    expect(sim.tide!.cleared).toBeGreaterThanOrEqual(16);
  });

  it('quét sạch thì đợt sau tới sớm, chưa sạch thì vẫn tới sau một lúc', () => {
    const fast = tide();
    const a = play(fast, 40_000, () => wipe(fast)).filter((e) => e.type === 'tideWave');
    const slow = tide();
    const b = play(slow, 60_000, () => {
      for (const u of slow.defenders()) Object.assign(u, { hp: 1e9, maxHp: 1e9, atk: 0 });
    }).filter((e) => e.type === 'tideWave');
    expect(a[1].t - a[0].t).toBeLessThan(TIDE.clearMs + 2500);
    expect(b[1].t - b[0].t).toBeGreaterThanOrEqual(TIDE.gapMs - 100);
    expect(slow.tide!.cleared).toBe(0);
  });

  it('đợt sau chỉ tính là sạch khi mọi đợt trước cũng sạch', () => {
    const sim = tide();
    play(sim, 60_000, () => {
      for (const u of sim.defenders()) {
        if (sim.tide!.waveOf.get(u.id) === 1) Object.assign(u, { hp: 1e9, maxHp: 1e9, atk: 0 });
        else Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
      }
    });
    expect(sim.tide!.wave).toBeGreaterThan(1);
    expect(sim.tide!.cleared).toBe(0);
  });

  it('trên sân không bao giờ có quá đông quái, con dư chờ ngoài bìa rừng', () => {
    const sim = tide();
    sim.begin();
    sim.tide!.next = tideWave(38, 5);
    let most = 0;
    let waiting = 0;
    play(sim, 30_000, () => {
      for (const u of sim.defenders()) Object.assign(u, { hp: 1e9, maxHp: 1e9, atk: 0 });
      most = Math.max(most, sim.defenders().filter((u) => u.alive && isBeast(u.beast!)).length);
      waiting = Math.max(waiting, sim.tide!.queue.length);
    });
    expect(most).toBeLessThanOrEqual(TIDE.fieldCap);
    expect(waiting).toBeGreaterThan(0);
  });

  it('không có giờ kết thúc: trận chỉ khép khi Nhà chính sập hoặc người chơi rút', () => {
    const sim = tide();
    play(sim, HOLD.timeMs + 20_000, () => wipe(sim));
    expect(sim.ended).toBe(false);
    const { cleared } = sim.tide!;
    expect(cleared).toBeGreaterThan(5);
    sim.surrender();
    expect(sim.raidResult!.tide).toMatchObject({ cleared });
    const lost = tide();
    lost.begin();
    lost.buildings[0].unit.hp = 1;
    lost.buildings[0].unit.alive = false;
    lost.run(200);
    expect(lost.ended).toBe(true);
    expect(lost.raidResult!.townhall).toBe(true);
  });
});

describe('nghỉ giữa các đợt', () => {
  it('sạch một đợt thì công trình còn đứng hồi máu, nhà đã sập thì không', () => {
    const sim = tide();
    sim.begin();
    const [hall, house] = sim.buildings;
    hall.unit.hp = Math.round(hall.unit.maxHp / 2);
    Object.assign(house.unit, { alive: false, hp: 0 });
    play(sim, 12_000, () => wipe(sim));
    expect(sim.tide!.cleared).toBeGreaterThan(0);
    expect(hall.unit.hp).toBeGreaterThan(hall.unit.maxHp * (0.5 + TIDE.mend * 0.9));
    expect(house.unit.hp).toBe(0);
  });

  it('hạ xong boss thì lính gác đã gục quay lại đúng chỗ, tướng đang nằm đứng dậy', () => {
    const post = { kind: 0, x: 26.5, y: 19.5 };
    const sim = tide({ garrison: { level: 10, posts: [post] } });
    sim.begin();
    sim.tide!.next = tideWave(5, 5);
    sim.tide!.wave = sim.tide!.cleared = 4;
    sim.run(200);
    const guard = sim.units.find((u) => u.kind === 0)!;
    Object.assign(guard, { alive: false, hp: 0, deadAt: sim.time });
    const c = sim.commander!;
    const seen = play(sim, 20_000, () => {
      if (sim.tide!.wave < 5 || sim.tide!.cleared >= 5) return;
      if (sim.tide!.queue.length) Object.assign(c, { alive: false, hp: 0, deadAt: sim.time });
      wipe(sim);
    });
    expect(sim.tide!.cleared).toBeGreaterThanOrEqual(5);
    expect(sim.tide!.bossKills).toBe(1);
    const back = sim.units.find((u) => u.kind === 0 && u.alive)!;
    expect(back.id).not.toBe(guard.id);
    expect(sim.mind(back.id).home).toEqual({ x: post.x, y: post.y });
    expect(c.alive).toBe(true);
    expect(seen.filter((e) => e.type === 'tideClear' && e.rest)).toHaveLength(1);
  });

  it('cứ hai đợt thì chọn một Ân Điển, trận đứng yên tới khi chọn', () => {
    const sim = tide();
    sim.begin();
    while (!sim.blessings!.offer && sim.time < 60_000) {
      sim.run(100);
      wipe(sim);
    }
    expect(sim.tide!.cleared).toBe(TIDE.blessEvery);
    expect(sim.blessings!.offer).toHaveLength(3);
    for (const id of sim.blessings!.offer!) expect(TIDE_BLESSINGS).toContain(id);
    const t = sim.time;
    sim.run(500);
    sim.advance(500);
    expect(sim.time).toBe(t);
    expect(sim.pickBlessing('gold')).toBe(false);
    expect(sim.pickBlessing(sim.blessings!.offer![0])).toBe(true);
    sim.run(100);
    expect(sim.time).toBeGreaterThan(t);
  });

  it('không có thẻ vàng, vì ở đây không đào vàng', () => {
    expect(TIDE_BLESSINGS).not.toContain('gold');
    expect(BLESSING_IDS).toEqual(expect.arrayContaining([...TIDE_BLESSINGS]));
  });

  it('Vá Tường, Mưa Tên và Kèn Thúc Quân có tác dụng ngay', () => {
    const post = { kind: 0, x: 26.5, y: 19.5 };
    const sim = tide({ garrison: { level: 10, posts: [post] } });
    sim.begin();
    const give = (id: 'wall' | 'arrows' | 'horn') => {
      sim.blessings!.offer = [id];
      sim.pickBlessing(id);
    };
    const hall = sim.buildings[0].unit;
    hall.hp = 100;
    give('wall');
    expect(hall.hp).toBeGreaterThan(hall.maxHp * 0.29);
    const guard = sim.units.find((u) => u.kind === 0)!;
    const max = guard.maxHp;
    give('horn');
    expect(guard.maxHp).toBe(Math.round(max * 1.2));
    Object.assign(guard, { alive: false, hp: 0, deadAt: sim.time });
    give('horn');
    const back = sim.units.find((u) => u.kind === 0 && u.alive)!;
    expect(back.maxHp).toBe(Math.round(max * 1.4));
    give('arrows');
    expect(sim.bless('arrows')).toBe(1);
  });
});

describe('quái', () => {
  const alone = (id: Parameters<typeof spawnBeast>[1], at: { x: number; y: number }, more: Partial<AssaultConfig> = {}) => {
    const sim = tide({ posts: [{ heroId: 'lubu', x: 2, y: 42 }], autoSkill: false, ...more });
    sim.begin();
    sim.tide!.nextAt = Infinity;
    // Tướng đứng xa và không đánh, để xem riêng con quái làm gì.
    Object.assign(sim.commander!, { atk: 0, hp: 1e9, maxHp: 1e9, stunnedUntil: 1e9 });
    const u = spawnBeast(sim, id, 1, at);
    Object.assign(u, { hp: 1e8, maxHp: 1e8 });
    return { sim, u };
  };

  it('con chuyên phá tháp tìm tháp, con ham kho tìm kho', () => {
    const mine: PlacedBuilding = { type: 'farm', x: 6, y: 30, level: 5 };
    const golem = alone('lavaGolem', { x: 14, y: 40 }, { plan: { civ: null, name: '', level: 5, buildings: [HALL, HOUSE, TOWER, mine] } });
    golem.sim.run(3000);
    expect(golem.sim.buildings[golem.sim.mind(golem.u.id).aim].role).toBe('defense');
    const rat = alone('shadowRunner', { x: 40, y: 22 }, { plan: { civ: null, name: '', level: 5, buildings: [HALL, TOWER, mine] } });
    rat.sim.run(1500);
    expect(rat.sim.buildings[rat.sim.mind(rat.u.id).aim].type).toBe('farm');
  });

  it('quái đánh công trình đủ sát thương, không bị giảm như tướng', () => {
    const { sim, u } = alone('wolf', { x: 11.5, y: 13 });
    const house = sim.buildings[1].unit;
    const before = house.hp;
    sim.run(2600);
    const bites = Math.round((before - house.hp) / Math.round(u.atk));
    expect(bites).toBeGreaterThanOrEqual(2);
    expect(before - house.hp).toBe(bites * Math.round(u.atk));
  });

  it('Tinh Linh Băng làm tháp bắn thưa hơn', () => {
    const { sim } = alone('iceSprite', { x: 33, y: 20 });
    const tower = sim.buildings[2].unit;
    sim.run(3500);
    expect(tower.slowedUntil).toBeGreaterThan(0);
  });

  it('Bọ Cạp Vương chích độc: mất máu thêm vài nhịp sau cú chích', () => {
    const sim = tide({ autoSkill: false });
    sim.begin();
    sim.tide!.nextAt = Infinity;
    const c = sim.commander!;
    Object.assign(c, { hp: 1e6, maxHp: 1e6, atk: 0, stunnedUntil: 1e9 });
    const at = toTile(c.x, c.y);
    const u = spawnBeast(sim, 'scorpion', 1, { x: at.x + 0.8, y: at.y });
    Object.assign(u, { hp: 1e8, maxHp: 1e8, cooldownMs: 1e6 });
    sim.run(1200);
    const after = c.hp;
    expect(after).toBeLessThan(1e6);
    sim.run(3000);
    expect(c.hp).toBeLessThan(after);
    expect(sim.consumeRaidEvents().filter((e) => e.type === 'venom')).toHaveLength(3);
  });

  it('Xác Ướp gục lần đầu thì đứng dậy, đợt chưa tính là sạch', () => {
    const sim = tide({ autoSkill: false });
    sim.begin();
    const t = sim.tide!;
    t.nextAt = Infinity;
    t.wave = 1;
    const u = spawnBeast(sim, 'mummy', 1, { x: 40, y: 40 });
    Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
    sim.run(1000);
    expect([t.cleared, t.kills, u.alive]).toEqual([0, 0, false]);
    sim.run(1000);
    expect(u.alive).toBe(true);
    expect(u.hp).toBeLessThan(u.maxHp * 0.5);
    Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
    sim.run(2500);
    expect([t.cleared, t.kills]).toEqual([1, 1]);
    expect(sim.units).not.toContain(u);
  });
});

describe('vùng chiêu', () => {
  it('vòng, vành khăn, vệt thẳng và vòng an toàn', () => {
    const o = { x: 10, y: 10 };
    expect(inZone({ shape: 'circle', ...o, r: 2 }, { x: 11, y: 11 })).toBe(true);
    expect(inZone({ shape: 'circle', ...o, r: 2 }, { x: 12, y: 12 })).toBe(false);
    expect(inZone({ shape: 'ring', ...o, r: 4, inner: 2 }, { x: 11, y: 10 })).toBe(false);
    expect(inZone({ shape: 'ring', ...o, r: 4, inner: 2 }, { x: 13, y: 10 })).toBe(true);
    const line = { shape: 'line' as const, ...o, r: 0.5, len: 6, angle: Math.PI / 2 };
    expect(inZone(line, { x: 10.3, y: 15 })).toBe(true);
    expect(inZone(line, { x: 10.3, y: 9 })).toBe(false);
    expect(inZone(line, { x: 11, y: 15 })).toBe(false);
    const wide = { shape: 'circle' as const, ...o, r: 8, safe: [{ x: 13, y: 10, r: 1.5 }] };
    expect(inZone(wide, { x: 13.5, y: 10 })).toBe(false);
    expect(inZone(wide, { x: 9, y: 10 })).toBe(true);
    // Vòng an toàn chỉ che người.
    expect(touchesRect(wide, { x: 12, y: 9, size: 2 })).toBe(true);
    expect(touchesRect({ shape: 'ring', ...o, r: 9, inner: 7 }, { x: 9, y: 9, size: 2 })).toBe(false);
  });

  it('mọi chiêu của mọi boss tung được và tự tan', () => {
    for (const id of BOSS_IDS) {
      for (const move of TIDE_BOSSES[id].moves) {
        const { sim, b } = duel(id, { squad: [{ heroId: 'lubu', level: 40 }, { heroId: 'wukong', level: 40 }], posts: [{ heroId: 'lubu', x: 31, y: 29 }, { heroId: 'wukong', x: 29, y: 31 }] });
        Object.assign(b.unit, { hp: 1e8, maxHp: 1e8 });
        b.phase = 3;
        const at = toTile(sim.commander!.x, sim.commander!.y);
        const m = bossMove(move)!;
        startMove(sim, b, m, { key: sim.commander!.id, ...at });
        b.nextMove = Infinity;
        let zones = 0;
        let strikes = 0;
        for (let t = 0; t < 14_000; t += 100) {
          for (const a of sim.homeFolk()) a.hp = a.maxHp;
          for (const h of sim.buildings) h.unit.hp = h.unit.maxHp;
          sim.run(100);
          zones = Math.max(zones, sim.tide!.zones.length);
          strikes += sim.consumeRaidEvents().filter((e) => e.type === 'bossStrike').length;
          b.nextMove = Infinity;
        }
        const calls: BossSkillId[] = ['shadowLegion'];
        if (!calls.includes(move)) expect([zones > 0, strikes > 0], `${id}:${move}`).toEqual([true, true]);
        expect(sim.tide!.zones, `${id}:${move}`).toHaveLength(0);
        expect([b.act, b.hiddenUntil, !!b.unit.immune], `${id}:${move}`).toEqual([null, 0, false]);
      }
    }
  });

  it('bước ra khỏi vùng trước khi nổ thì không mất máu, đứng lại thì trúng', () => {
    for (const leave of [true, false]) {
      const { sim, b } = duel('treantBoss');
      const c = sim.commander!;
      place(c, 31, 31);
      Object.assign(c, { stunnedUntil: 0 });
      b.unit.next = Infinity;
      startMove(sim, b, bossMove('rootCage')!, { key: c.id, ...toTile(c.x, c.y) });
      if (leave) place(c, 35, 31);
      const hp = c.hp;
      while (sim.tide!.zones.length) {
        if (leave) place(c, 35, 31);
        else place(c, 31, 31);
        sim.run(20);
      }
      expect(c.hp < hp).toBe(!leave);
      if (!leave) expect(c.rootedUntil).toBeGreaterThan(sim.time);
    }
  });

  it('Phó tướng tự bước ra khỏi vùng, tướng dẫn đầu thì không', () => {
    const { sim, b } = duel('treantBoss', { squad: [{ heroId: 'lubu', level: 40 }, { heroId: 'kael', level: 40 }], posts: [{ heroId: 'lubu', x: 30.4, y: 30 }, { heroId: 'kael', x: 27, y: 29 }] });
    const c = sim.commander!;
    const [sub] = sim.allyHeroes;
    b.unit.next = Infinity;
    Object.assign(b.unit, { hp: 1e8, maxHp: 1e8 });
    startMove(sim, b, bossMove('rootCage')!, { key: c.id, ...toTile(c.x, c.y) });
    const zones = [...sim.tide!.zones];
    // Mỗi tướng một vùng dưới chân; vùng còn lại nhắm vào nhà.
    expect(zones.filter((z) => [c, sub].some((u) => inZone(z, toTile(u.x, u.y)))).length).toBeGreaterThanOrEqual(2);
    // Tướng dẫn đầu vẫn tự đánh, nhưng không ai lái thì đứng nguyên trong vùng.
    sim.run(zones[0].hitAt - sim.time - 40);
    expect(zones.some((z) => inZone(z, toTile(sub.x, sub.y)))).toBe(false);
    expect(zones.some((z) => inZone(z, toTile(c.x, c.y)))).toBe(true);
    sim.run(200);
    expect(sub.rootedUntil ?? 0).toBeLessThan(sim.time);
    expect(c.rootedUntil).toBeGreaterThan(sim.time);
  });

  it('người chơi đang cho tướng chạy khỏi vùng đỏ thì máy khoan tung chiêu, vùng tan rồi mới tung', () => {
    const { sim, b } = duel('treantBoss', { autoSkill: true, squad: [{ heroId: 'lubu', level: 40 }], posts: [{ heroId: 'lubu', x: 30.4, y: 30 }] });
    const c = sim.commander!;
    const cds = sim.cmdState!.cooldowns;
    b.unit.next = Infinity;
    Object.assign(b.unit, { hp: 1e8, maxHp: 1e8 });
    // Đứng sát boss để vùng đỏ dưới chân tướng trùm luôn cả boss.
    place(c, 30, 29.6);
    Object.assign(c, { stunnedUntil: 0 });
    Object.assign(cds, { skill1: 0, skill2: 0 });
    sim.cmdState!.cast = null;
    c.actionEnd = sim.time;
    startMove(sim, b, bossMove('rootCage')!, { key: c.id, ...toTile(c.x, c.y) });
    b.nextMove = Infinity;
    expect(sim.tide!.zones.some((z) => inZone(z, toTile(b.unit.x, b.unit.y)))).toBe(true);
    const out = toField(37, 31);
    sim.commandMoveTo(out.x, out.y);
    while (sim.tide!.zones.length) {
      sim.run(20);
      if (sim.tide!.zones.length) expect([cds.skill1, cds.skill2]).toEqual([0, 0]);
    }
    expect(sim.time >= (c.rootedUntil ?? 0)).toBe(true);
    for (let t = 0; t < 8000 && !cds.skill1 && !cds.skill2; t += 50) sim.run(50);
    expect(Math.max(cds.skill1, cds.skill2)).toBeGreaterThan(0);
  });

  it('Chuông Lặng làm tướng không tung được chiêu một lúc', () => {
    const { sim, b } = duel('voMinh', {}, { x: 31, y: 29 });
    const c = sim.commander!;
    b.unit.next = Infinity;
    place(c, 31, 31);
    c.stunnedUntil = 0;
    startMove(sim, b, bossMove('hushBell')!, { key: c.id, ...toTile(c.x, c.y) });
    b.nextMove = Infinity;
    sim.run(1200);
    expect(c.silenceUntil).toBeGreaterThan(sim.time);
    expect(sim.canSkill1().ok).toBe(false);
    sim.run(TB.hushMs);
    b.unit.alive = false;
    sim.run(200);
    expect(sim.canSkill1().ok).toBe(true);
  });

  it('chỗ né nằm ngoài mọi vùng, hoặc trong vòng an toàn', () => {
    const { sim, b } = duel('treantBoss');
    const c = sim.commander!;
    place(c, 31, 31);
    startMove(sim, b, bossMove('forestWrath')!, { key: c.id, ...toTile(c.x, c.y) });
    const [z] = sim.tide!.zones;
    expect(z.safe!.length).toBeGreaterThanOrEqual(2);
    sim.run(600);
    const to = escapeTile(sim, toTile(c.x, c.y), 999, 400)!;
    expect(to).not.toBeNull();
    expect(inZone(z, to)).toBe(false);
  });

  it('chiêu trúng công trình và tường; Hoa Băng làm tháp ngừng bắn', () => {
    const { sim, b } = duel('frostQueen', {}, { x: 31, y: 24 });
    b.unit.next = Infinity;
    place(sim.commander!, 2, 42);
    const tower = sim.buildings[2].unit;
    const hp = tower.hp;
    startMove(sim, b, bossMove('iceBloom')!, { key: 0, x: 29, y: 20 });
    sim.run(1300);
    expect(tower.hp).toBeLessThan(hp);
    expect(tower.stunnedUntil).toBeGreaterThan(sim.time + TB.towerFreezeMs - 1500);
  });
});

describe('boss', () => {
  it('đi về Nhà chính và phá được nó khi không ai cản', () => {
    const { sim, b } = duel('treantBoss', {}, { x: 42, y: 40 });
    Object.assign(sim.commander!, { alive: false, hp: 0, deadAt: 1e9 });
    const hall = sim.buildings[0].unit;
    for (let t = 0; t < 90_000 && !sim.ended; t += 500) {
      sim.commander!.deadAt = sim.time;
      sim.run(500);
    }
    expect(b.unit.alive).toBe(true);
    expect(hall.alive).toBe(false);
    expect(sim.ended).toBe(true);
  });

  it('còn chừng nào máu thì sang giai đoạn đó, có báo và có khiên lúc gồng', () => {
    const { sim, b, u } = duel('shadowLord');
    u.hp = Math.round(u.maxHp * 0.6);
    sim.run(20);
    expect(b.phase).toBe(2);
    expect(u.wardHp).toBeGreaterThan(0);
    expect(sim.consumeRaidEvents().some((e) => e.type === 'bossPhase' && e.phase === 2)).toBe(true);
    u.hp = Math.round(u.maxHp * 0.2);
    sim.run(20);
    expect(b.phase).toBe(3);
  });

  it('choáng chỉ làm boss khựng một nhịp ngắn, đang ra chiêu thì không ăn', () => {
    const { sim, b, u } = duel('infernoLord');
    u.stunnedUntil = sim.time + 5000;
    sim.run(20);
    expect(u.stunnedUntil - sim.time).toBeLessThanOrEqual(600);
    sim.run(700);
    u.stunnedUntil = sim.time + 5000;
    sim.run(20);
    expect(u.stunnedUntil).toBeLessThanOrEqual(sim.time);
    b.stunFreeAt = 0;
    startMove(sim, b, bossMove('lavaHammer')!, { key: 0, x: 25, y: 25 });
    u.stunnedUntil = sim.time + 5000;
    sim.run(20);
    expect(u.stunnedUntil).toBeLessThanOrEqual(sim.time);
    expect(b.act).not.toBeNull();
  });

  it('Pharaoh gục lần đầu thì đứng dậy ở giai đoạn cuối, gục lần hai mới tính là hạ', () => {
    const { sim, b, u } = duel('pharaoh', {}, { x: 42, y: 42 });
    const t = sim.tide!;
    t.wave = 5;
    t.cleared = 4;
    Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
    sim.run(1500);
    expect([t.bossKills, t.cleared, t.bosses.length]).toEqual([0, 4, 1]);
    sim.run(1200);
    expect([u.alive, b.phase]).toEqual([true, 3]);
    for (const e of [...sim.defenders()]) Object.assign(e, { alive: false, hp: 0, deadAt: sim.time });
    sim.run(600);
    expect([t.bossKills, t.cleared, t.bosses.length]).toEqual([1, 5, 0]);
  });

  it('boss gục thì vùng của nó tan, không nổ nữa', () => {
    const { sim, b, u } = duel('treantBoss');
    startMove(sim, b, bossMove('sporeField')!, { key: 0, x: 25, y: 25 });
    sim.run(300);
    expect(sim.tide!.zones.length).toBeGreaterThan(0);
    Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
    sim.run(100);
    expect(sim.tide!.zones).toHaveLength(0);
  });

  it('Sát Ấn không hạ được boss', () => {
    const { sim, u } = duel('treantBoss');
    expect(sim.isBossUnit(u)).toBe(true);
    expect(sim.controllable(u)).toBe(false);
    expect(sim.isBossUnit(spawnBeast(sim, 'wolf', 1, { x: 40, y: 40 }))).toBe(false);
  });
});
