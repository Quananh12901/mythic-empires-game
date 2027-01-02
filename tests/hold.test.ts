import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { toTile } from '../src/battle/assault/grid';
import { holdSide, tilePlan, tileSide } from '../src/battle/assault/setup';
import type { AssaultConfig, RaidEvent } from '../src/battle/assault/types';
import { civTroops } from '../src/config/army';
import { HOLD, spaceUsed, VILLAGE_COUNT, villageSpec } from '../src/config/assault';
import { CIV_ORDER } from '../src/config/civilizations';
import { HEROES } from '../src/config/heroes';
import { holdArmy, holdSpace, holdStage } from '../src/config/hold';
import { buildTerritoryMap } from '../src/config/territory';
import type { PlacedBuilding } from '../src/systems/villageGen';

const HALL: PlacedBuilding = { type: 'townhall', x: 19, y: 19, level: 10 };
const HOUSE: PlacedBuilding = { type: 'house', x: 12, y: 12, level: 10 };
const LV = 40;

/** Một màn Giữ làng: làng nhỏ, một tướng mạnh đứng cạnh Nhà chính. */
function hold(stage: number, more: Partial<AssaultConfig> = {}, buildings = [HALL, HOUSE]): AssaultSim {
  return new AssaultSim({
    plan: { civ: 'tamquoc', name: 'Làng thử', level: 10, buildings },
    role: 'hold',
    ...holdSide(holdStage(stage, 'tamquoc')),
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    garrison: { level: 10, posts: [] },
    troopLevels: Array(30).fill(10),
    squad: [{ heroId: 'lubu', level: LV }],
    posts: [{ heroId: 'lubu', x: 27, y: 27 }],
    autoSkill: true,
    ...more,
  });
}
/** Chạy tới khi trận khép lại, gom mọi sự kiện riêng của sân làng. */
function play(sim: AssaultSim): RaidEvent[] {
  const seen: RaidEvent[] = [];
  sim.begin();
  while (!sim.ended) {
    sim.run(500);
    seen.push(...sim.consumeRaidEvents());
  }
  return seen;
}

/** Chạy `ms` mà kẻ địch nào đã đổ bộ cũng sống mãi và không đánh được ai. */
function calm(sim: AssaultSim, ms: number): void {
  for (let t = 0; t < ms && !sim.ended; t += 200) {
    sim.run(200);
    for (const u of sim.raiders()) Object.assign(u, { hp: 1e9, maxHp: 1e9, atk: 0 });
  }
}

describe('các màn Giữ làng', () => {
  it('màn n là quân của làng số n, chia ba đợt, tướng lĩnh chỉ tới ở đợt cuối', () => {
    for (let n = 1; n <= VILLAGE_COUNT; n++) {
      const s = holdStage(n, 'longtoc');
      expect(s.from).toEqual(villageSpec(n, 'longtoc'));
      expect(s.waves.map((w) => w.heroes.map((h) => h.heroId))).toEqual([[], [], [s.from.hero.heroId]]);
      for (const w of s.waves) expect(Object.keys(w.army).every((k) => k in s.from.mix)).toBe(true);
      expect(spaceUsed(holdArmy(s))).toBeLessThanOrEqual(holdSpace(n) + 6);
    }
  });

  it('hai đợt liền nhau tới từ hai phía khác hẳn nhau', () => {
    for (let n = 1; n <= 60; n++) {
      const a = holdStage(n, null).waves.map((w) => w.angle);
      for (let i = 1; i < a.length; i++) {
        const d = Math.abs(a[i] - a[i - 1]) % (Math.PI * 2);
        expect(Math.min(d, Math.PI * 2 - d), `màn ${n}`).toBeGreaterThan(Math.PI * 0.55);
      }
    }
  });

  it('màn sau không yếu hơn màn trước, qua màn 25 thì quay lại từ làng đầu với quân mạnh hơn', () => {
    for (let n = 2; n <= 60; n++) {
      const [a, b] = [holdStage(n - 1, null), holdStage(n, null)];
      expect(holdSpace(n)).toBeGreaterThanOrEqual(holdSpace(n - 1));
      expect([b.heroLevel >= a.heroLevel, b.troopLevel >= a.troopLevel, b.troopPower >= a.troopPower, b.heroPower >= a.heroPower], `màn ${n}`).toEqual([true, true, true, true]);
    }
    const again = holdStage(VILLAGE_COUNT + 1, null);
    expect(again.from.no).toBe(1);
    expect(again.troopPower).toBeGreaterThan(0);
  });
});

describe('trận Giữ làng', () => {
  it('ba đợt đổ bộ, đợt nào cũng được báo trước, quét sạch là giữ được', () => {
    const s = holdStage(1, 'tamquoc');
    const sim = hold(1);
    const seen = play(sim);
    const waves = seen.filter((e) => e.type === 'wave');
    const soon = seen.filter((e) => e.type === 'waveSoon');
    expect(waves.map((e) => e.n)).toEqual([1, 2, 3]);
    waves.forEach((w, i) => {
      expect(w.t - soon[i].t).toBeGreaterThanOrEqual(HOLD.warnMs * (i ? HOLD.hurry : 1) - 10);
      expect([soon[i].x, soon[i].y]).toEqual([w.x, w.y]);
    });
    expect(soon.map((e) => e.heroes)).toEqual([[], [], [s.from.hero.heroId]]);
    expect(seen.filter((e) => e.type === 'captain')).toHaveLength(1);
    const total = Object.values(holdArmy(s)).reduce((sum, n) => sum + n, 0) + 1;
    expect(sim.result!.outcome).toBe('victory');
    expect(sim.raidResult).toMatchObject({ used: total, lost: total, townhall: false });
  });

  it('địch đổ bộ ngoài làng, cách công trình vài ô', () => {
    const sim = hold(12, {}, [HALL, HOUSE, { type: 'cannon', x: 30, y: 8, level: 5 }]);
    for (const w of play(sim).filter((e) => e.type === 'wave')) {
      const p = toTile(w.x, w.y);
      for (const b of sim.buildings) {
        const dx = Math.max(b.rect.x - p.x, 0, p.x - b.rect.x - b.rect.size);
        const dy = Math.max(b.rect.y - p.y, 0, p.y - b.rect.y - b.rect.size);
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(HOLD.landGap - 1.5);
      }
    }
  });

  it('Nhà chính sập là thua', () => {
    const sim = hold(20, { squad: [{ heroId: 'lubu', level: 1 }] });
    play(sim);
    expect(sim.result!.outcome).toBe('defeat');
    expect(sim.raidResult!.townhall).toBe(true);
  });

  it('bỏ cuộc giữa chừng là thua, dù làng còn nguyên', () => {
    const sim = hold(1);
    sim.begin();
    sim.run(3000);
    sim.surrender();
    expect(sim.percent).toBe(0);
    expect(sim.result!.outcome).toBe('defeat');
  });

  it('hết giờ mà Nhà chính còn đứng là giữ được', () => {
    const sim = hold(1, { waves: [{ angle: 0, army: { 0: 1 } }] });
    sim.begin();
    calm(sim, HOLD.timeMs + 1000);
    expect(sim.result!.outcome).toBe('victory');
    expect(sim.raidResult!.timeMs).toBeGreaterThanOrEqual(HOLD.timeMs);
  });

  it('tướng gục thì đứng dậy ở chỗ gác sau 20 giây với một phần máu', () => {
    const squad = [{ heroId: 'lubu' as const, level: LV }, { heroId: 'wukong' as const, level: LV }];
    const sim = hold(1, { squad, posts: [{ heroId: 'lubu', x: 27, y: 27 }, { heroId: 'wukong', x: 16, y: 27 }], waves: [{ angle: 0, army: { 0: 1 } }] });
    sim.begin();
    calm(sim, 200);
    for (const [u, dx] of [[sim.commander!, 300], [sim.allyHeroes[0], -300]] as const) Object.assign(u, { hp: 0, alive: false, deadAt: sim.time, x: u.x + dx });
    calm(sim, HOLD.reviveMs - 400);
    expect(sim.squadRoster().map((s) => s.alive)).toEqual([false, false]);
    calm(sim, 600);
    const up = sim.squadRoster();
    expect(up.map((s) => s.alive)).toEqual([true, true]);
    for (const s of up) {
      const home = sim.homeOf.get(s.heroId)!;
      const p = toTile(s.x, s.y);
      expect(Math.hypot(p.x - home.x, p.y - home.y)).toBeLessThan(1.5);
      expect(s.hp / s.maxHp).toBeCloseTo(HOLD.reviveHp, 1);
    }
  });
});

describe('giữ ô đất bị phản công', () => {
  const { tiles } = buildTerritoryMap('tamquoc');

  it('ô nào cũng dựng được đồn có Nhà chính', () => {
    for (const t of Object.values(tiles)) expect(tilePlan(t, 'tamquoc').buildings.filter((b) => b.type === 'townhall'), t.id).toHaveLength(1);
  });

  it('kẻ kéo tới là quân của phe đang tranh ô đó', () => {
    const tile = Object.values(tiles)[3];
    for (const civ of CIV_ORDER) {
      const { waves } = tileSide(tile, civ);
      const kinds = civTroops(civ).map((d) => String(d.kind));
      expect(waves!.flatMap((w) => Object.keys(w.army)).every((k) => kinds.includes(k)), civ).toBe(true);
      expect(waves!.flatMap((w) => w.heroes ?? []).map((h) => HEROES[h.heroId].civ)).toEqual([civ]);
    }
    expect(tileSide(tile, 'wild').waves).toHaveLength(3);
  });
});
