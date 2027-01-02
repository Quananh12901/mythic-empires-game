import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { AutoRaid } from '../src/battle/assault/autoRaid';
import { toTile } from '../src/battle/assault/grid';
import { villageRelief, villageSide } from '../src/battle/assault/setup';
import type { AssaultConfig, RaidEvent } from '../src/battle/assault/types';
import { damageUnit } from '../src/battle/defense/combat';
import { civTroops } from '../src/config/army';
import { armySpace, raidTraits, RELIEF, suggestArmy, villageHeroLevel, villageSpec, villageTroopLevel } from '../src/config/assault';
import type { HeroId } from '../src/config/heroes';

const MATES: HeroId[] = ['vanlong', 'chucuoi', 'wukong', 'nhaiti'];
const kinds = civTroops('tamquoc').map((d) => d.kind);
const reliefOf = (no: number, mates: number, level = villageHeroLevel(no)) =>
  villageRelief(villageSpec(no, 'tamquoc'), 'lubu', MATES.slice(0, mates).map((heroId) => ({ heroId, level })), 'tamquoc');

/** Trận đánh làng máy số `no` với Lữ Bố và `mates` Phó tướng cùng cấp làng. */
function raid(no: number, mates: number, more: Partial<AssaultConfig> = {}): AssaultSim {
  const level = villageHeroLevel(no);
  return new AssaultSim({
    ...villageSide(villageSpec(no, 'tamquoc')),
    relief: reliefOf(no, mates),
    army: suggestArmy(kinds, armySpace([no, no])),
    loot: { gold: 0, wood: 0, stone: 0 },
    squad: (['lubu', ...MATES.slice(0, mates)] as HeroId[]).map((heroId) => ({ heroId, level })),
    troopLevels: Array(30).fill(villageTroopLevel(no)),
    autoSkill: true,
    seed: 3,
    ...more,
  } as AssaultConfig);
}

/** Thả hết quân rồi chạy từng nhịp 50 ms, gom sự kiện riêng của sân làng. */
function play(sim: AssaultSim, ms: number, each?: () => void): RaidEvent[] {
  const seen: RaidEvent[] = [];
  const ai = new AutoRaid(sim);
  ai.tick();
  const end = sim.time + ms;
  while (!sim.ended && sim.time < end) {
    sim.run(50);
    if (!ai.done) ai.tick();
    each?.();
    seen.push(...sim.consumeRaidEvents());
    sim.consumeEvents();
    sim.consumeAllyEvents();
    sim.consumeGuardEvents();
  }
  return seen;
}

/** Hạ hết người giữ làng đang đứng. */
const clearOut = (sim: AssaultSim) => {
  for (const u of sim.defenders()) Object.assign(u, { alive: false, hp: 0, deadAt: sim.time });
};

describe('quân viện binh của làng máy', () => {
  it('đi một mình thì không có, từ làng 3 có một đợt, từ làng 10 có hai đợt', () => {
    expect(reliefOf(20, 0)).toEqual([]);
    expect(reliefOf(RELIEF.from[0] - 1, 4)).toEqual([]);
    expect(reliefOf(RELIEF.from[0], 4)).toHaveLength(1);
    expect(reliefOf(RELIEF.from[1], 4)).toHaveLength(2);
  });

  it('càng nhiều Phó tướng thì quân càng mạnh, tướng dẫn quân chỉ tới ở đợt hai', () => {
    const might = [1, 2, 3, 4].map((n) => reliefOf(15, n)[0].troops.reduce((s, t) => s + raidTraits(t.kind).space * t.hp, 0));
    for (let i = 1; i < might.length; i++) expect(might[i]).toBeGreaterThan(might[i - 1]);
    const [a, b] = reliefOf(15, 4);
    expect([a.captain, !!b.captain]).toEqual([undefined, true]);
  });
});

describe('viện binh trong trận', () => {
  it('người giữ làng ngã hết thì viện binh tới, có báo hướng trước', () => {
    const sim = raid(8, 2);
    let wiped = 0;
    const seen = play(sim, 30_000, () => {
      if (wiped || sim.time - sim.startedAt < 4000) return;
      clearOut(sim);
      wiped = sim.time;
    });
    const soon = seen.find((e) => e.type === 'waveSoon')!;
    const wave = seen.find((e) => e.type === 'wave')!;
    expect(soon).toMatchObject({ relief: true, n: 1 });
    expect(soon.t - wiped).toBeLessThan(1500);
    expect(wave.t - soon.t).toBeGreaterThanOrEqual(RELIEF.warnMs - 20);
    expect([soon.x, soon.y]).toEqual([wave.x, wave.y]);
  });

  it('làng mất đủ nhà thì viện binh tới dù còn người giữ', () => {
    const sim = raid(8, 2);
    let next = 4000;
    let at = -1;
    play(sim, 30_000, () => {
      for (const u of sim.defenders()) Object.assign(u, { hp: u.maxHp });
      if (at < 0 && sim.relief!.at) at = sim.percent;
      if (at >= 0 || sim.time - sim.startedAt < next) return;
      // Mỗi giây sập một căn nhà.
      next += 1000;
      damageUnit(sim, sim.buildings.find((b) => !b.gone && b.role !== 'townhall')!.unit, 1e9, 0);
    });
    expect(at).toBeGreaterThanOrEqual(RELIEF.at[0]);
    expect(at).toBeLessThan(RELIEF.at[0] + 15);
  });

  it('quân viện binh đi tìm quân đổ bộ chứ không đứng chờ', () => {
    const sim = raid(8, 2);
    const from = new Map<number, { x: number; y: number }>();
    let wiped = false;
    let far = 0;
    play(sim, 30_000, () => {
      if (!wiped && sim.time - sim.startedAt > 4000) {
        clearOut(sim);
        wiped = true;
      }
      if (!sim.relief!.sent) return;
      for (const u of sim.defenders()) {
        const p = toTile(u.x, u.y);
        const s = from.get(u.id);
        if (!s) from.set(u.id, p);
        else far = Math.max(far, Math.hypot(p.x - s.x, p.y - s.y));
      }
    });
    expect(from.size).toBeGreaterThan(3);
    expect(far).toBeGreaterThan(4);
  });
});

describe('làng vỡ', () => {
  it('không còn ai giữ và không còn viện binh thì làng cháy cho tới hết', () => {
    const sim = raid(5, 2);
    const seen = play(sim, 120_000, () => {
      if (sim.time - sim.startedAt > 4000) clearOut(sim);
    });
    const rout = seen.filter((e) => e.type === 'rout');
    expect(rout).toHaveLength(1);
    expect(sim.result!.outcome).toBe('victory');
    expect(sim.raidResult).toMatchObject({ stars: 3, percent: 100 });
    // Nhà cháy nên không còn cảnh đi phá từng căn: từ lúc vỡ tới lúc sạch làng dưới nửa phút.
    expect(sim.startedAt + sim.raidResult!.timeMs - rout[0].t).toBeLessThan(30_000);
  });

  it('còn người giữ thì nhà không cháy, làng chưa vỡ', () => {
    const sim = raid(5, 2);
    play(sim, 20_000, () => {
      for (const u of sim.defenders()) Object.assign(u, { hp: u.maxHp });
    });
    expect(sim.relief!.routed).toBe(false);
  });

  it('đấu người chơi và đánh thử làng mình không có viện binh lẫn cảnh làng vỡ', () => {
    const sim = raid(5, 2, { noCharge: true });
    expect(sim.relief).toBeNull();
    const seen = play(sim, 20_000, () => {
      if (sim.time - sim.startedAt > 4000) clearOut(sim);
    });
    expect(seen.some((e) => e.type === 'rout' || e.type === 'waveSoon')).toBe(false);
  });
});
