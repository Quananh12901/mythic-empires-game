import { describe, expect, it } from 'vitest';
import { DefenseSim, type DefenseUnit } from '../src/battle/DefenseSim';
import { FORT_FIELD } from '../src/config/fort';
import { laneFoeOfSiege, laneTroopCost } from '../src/config/lane';
import { OUTPOST, OUTPOST_DEFS, type OutpostKind } from '../src/config/outposts';

const siege = (more: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) => {
  const sim = new DefenseSim({
    mode: 'defense', stage: 1, castleLevel: 6, troopLevels: Array(20).fill(10), seed: 5,
    lane: { ...laneFoeOfSiege(10, 3, null), towerFromEdge: 790 }, fort: { enemy: [], enemyLevel: 4, militia: [1, 2] }, ...more,
  });
  // Máy địch không mua quân để đo riêng từng điểm.
  sim.foeThinkAt = 1e9;
  return sim;
};
const at = (sim: DefenseSim, kind: OutpostKind) => sim.outposts.find((o) => o.kind === kind)!;
const run = (sim: DefenseSim, ms: number) => {
  const evs = [];
  for (let t = 0; t < ms; t += 50) {
    sim.advance(50);
    evs.push(...sim.consumeEvents());
  }
  return evs;
};
/** Đặt một lính đứng yên tại điểm. */
const stand = (sim: DefenseSim, side: 'ally' | 'enemy', kind: OutpostKind, over: Partial<DefenseUnit> = {}) => {
  const o = at(sim, kind);
  const u = sim.add({
    side, kind: 1, hero: null, enemyType: null, look: '', name: 'Lính thử', x: o.x, y: o.y, hp: 1e6, atk: 0, def: 0, heal: 0, level: 1,
    speed: 0, range: 1, cooldownMs: 1e6, windupMs: 200, actionMs: 400, aoeRadius: 0, weakenMs: 0, taunt: false,
  });
  return Object.assign(u, { routeY: o.y, next: 1e9 }, over);
};

describe('Điểm tranh chấp', () => {
  it('pháo đài máy thu vàng chậm hơn, Đấu người chơi thì hai bên như nhau', () => {
    const lane = laneFoeOfSiege(10, 3, null);
    const income = (l: typeof lane) => {
      const sim = siege({ lane: l });
      const [a, b] = [sim.gold, sim.foeGold];
      run(sim, 2000);
      return (sim.foeGold - b) / (sim.gold - a);
    };
    const pvp = { castleLevel: 6, troopLevels: {}, troopPower: 0, shikigami: [], garrison: [], timeLimitMs: 360_000 } as unknown as NonNullable<typeof lane.pvp>;
    expect(income({ ...lane, pvp }) / income(lane)).toBeCloseTo(1 / OUTPOST.siegeFoeShare, 1);
  });

  it('trận có công sự thì có ba điểm, mỗi ngả một điểm, và không có thợ mỏ', () => {
    const sim = siege();
    expect(sim.outposts.map((o) => o.y).sort((a, b) => a - b)).toEqual([...FORT_FIELD.rowY]);
    expect(sim.miners('ally').length + sim.miners('enemy').length).toBe(0);
    sim.gold = 9999;
    expect(sim.canHireMiner()).toBe(false);
    run(sim, 1000);
    expect(sim.miners('enemy').length).toBe(0);
  });

  it('Bảo vệ thành và trận đường thẳng cũ vẫn dùng mỏ', () => {
    const def = new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 3, seed: 1, economy: true, fort: { ally: [] } });
    const old = new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 3, seed: 1, lane: laneFoeOfSiege(10, 1, null) });
    for (const s of [def, old]) {
      expect(s.outposts).toEqual([]);
      expect(s.miners('ally').length).toBeGreaterThan(0);
    }
  });

  it('đứng ở Tháp Canh thì chiếm được và có vàng đều', () => {
    const sim = siege();
    stand(sim, 'ally', 'watch');
    run(sim, OUTPOST.captureMs - 300);
    expect(at(sim, 'watch').owner).toBeNull();
    const evs = run(sim, 600);
    expect(at(sim, 'watch').owner).toBe('ally');
    expect(evs.some((e) => e.type === 'outpost' && e.act === 'take')).toBe(true);
    const before = sim.goldMined;
    run(sim, OUTPOST.watchEveryMs * 3);
    expect(sim.goldMined - before).toBe(OUTPOST.watchGold * 3);
  });

  it('hai bên cùng đứng thì không ai chiếm, địch đứng một mình thì lấy lại', () => {
    const sim = siege();
    const mine = stand(sim, 'ally', 'watch');
    run(sim, OUTPOST.captureMs + 200);
    const foe = stand(sim, 'enemy', 'watch');
    run(sim, 3000);
    expect(at(sim, 'watch')).toMatchObject({ owner: 'ally', contested: true, progress: 1 });
    mine.alive = false;
    const evs = run(sim, OUTPOST.captureMs * 2 + 400);
    expect(at(sim, 'watch').owner).toBe('enemy');
    expect(evs.some((e) => e.type === 'outpost' && e.act === 'lose' && e.side === 'ally')).toBe(true);
    // Giữ được thì không cần ai đứng đó, Tháp Canh vẫn nộp vàng cho địch.
    foe.alive = false;
    const paid = run(sim, OUTPOST.watchEveryMs + 100).filter((e) => e.type === 'gold' && e.side === 'enemy');
    expect(paid.length).toBeGreaterThan(0);
  });

  it('Làng góp lính miễn phí, không vượt giới hạn quân', () => {
    const sim = siege();
    stand(sim, 'ally', 'village');
    run(sim, OUTPOST.captureMs + 1800);
    expect(sim.army('ally').length).toBe(2);
    expect(sim.goldMined).toBe(0);
    run(sim, OUTPOST.villageEveryMs);
    expect(sim.army('ally').length).toBe(3);
    while (sim.army('ally').length < 14) stand(sim, 'ally', 'village');
    run(sim, OUTPOST.villageEveryMs + 100);
    expect(sim.army('ally').length).toBe(14);
  });

  it('hạ Trại Lính thì ba lính theo phe hạ, sau đó trại mở lại', () => {
    const sim = siege();
    stand(sim, 'ally', 'camp', { atk: 4000, next: 0 });
    sim.setOrder('attack');
    run(sim, 1500);
    const camp = at(sim, 'camp');
    expect(camp.owner).toBe('ally');
    expect(sim.army('ally').length).toBe(1 + OUTPOST.campTroops);
    sim.units.forEach((u) => (u.alive = false));
    run(sim, OUTPOST.campResetMs);
    expect(camp).toMatchObject({ owner: null, hp: camp.maxHp });
  });

  it('trại chưa ai hạ thì bắn cả hai phe', () => {
    for (const side of ['ally', 'enemy'] as const) {
      const sim = siege();
      const u = stand(sim, side, 'camp');
      run(sim, 1500);
      expect(u.hp).toBeLessThan(u.maxHp);
    }
  });

  it('hạ lính địch được vàng, mất lính thì địch được vàng', () => {
    const sim = siege();
    const foe = stand(sim, 'enemy', 'watch', { hp: 1, x: OUTPOST_DEFS.watch.x - 500 });
    const ally = stand(sim, 'ally', 'watch', { x: foe.x - 20, atk: 500, range: 60, next: 0 });
    run(sim, 600);
    expect(foe.alive).toBe(false);
    expect(sim.goldMined).toBe(Math.round(laneTroopCost(1) * OUTPOST.killShare));
    const before = sim.foeGold;
    ally.hp = 1;
    stand(sim, 'enemy', 'watch', { x: ally.x + 20, atk: 5000, range: 60, next: 0, hp: 1e9 });
    run(sim, 600);
    expect(ally.alive).toBe(false);
    expect(sim.foeGold).toBeGreaterThan(before + 5);
  });

  it('máy địch tự cử quân ra chiếm điểm khi người chơi đứng yên', () => {
    const sim = siege();
    sim.foeThinkAt = 0;
    run(sim, 40_000);
    expect(sim.outposts.filter((o) => o.owner === 'enemy').length).toBeGreaterThan(0);
  });
});
