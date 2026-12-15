import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { DEFENSE_SUMMON_COOLDOWN_MS, FIELD } from '../src/config/defense';
import { LANE, laneTroopCost, MINER_KIND } from '../src/config/lane';

const mkSim = (seed = 5, commander = true) =>
  new DefenseSim({
    mode: 'siege',
    stage: 1,
    castleLevel: 15,
    troopLevels: Array(20).fill(25),
    troopPower: 60,
    commander: commander ? { heroId: 'kael', level: 80 } : undefined,
    seed,
  });

describe('Công Thành Chiến: đào vàng, lệnh quân, dẫn tướng, không giới hạn thời gian', () => {
  it('bắt đầu với vàng và thợ mỏ phe ta; thành địch không có thợ mỏ', () => {
    const sim = mkSim();
    expect(sim.goldWar).toBe(true);
    expect(sim.gold).toBe(LANE.startGold);
    expect(sim.miners('ally')).toHaveLength(LANE.startMiners);
    expect(sim.miners('enemy')).toHaveLength(0);
    expect(sim.order).toBe('attack');
  });

  it('thợ mỏ mang vàng về và gọi lính tốn vàng', () => {
    const sim = mkSim();
    sim.run(20_000);
    expect(sim.goldMined).toBeGreaterThan(0);
    const before = sim.gold;
    const kind = 0;
    expect(sim.canSummon(kind)).toBe(before >= laneTroopCost(kind));
    if (sim.summon(kind)) expect(sim.gold).toBeCloseTo(before - laneTroopCost(kind), 5);
  });

  it('thiếu vàng thì không gọi được lính', () => {
    const sim = mkSim();
    sim.gold = 0;
    for (let k = 0; k < 4; k++) expect(sim.canSummon(k)).toBe(false);
  });

  it('thuê được thợ mỏ khi đủ vàng', () => {
    const sim = mkSim();
    sim.gold = LANE.minerCost;
    expect(sim.hireMiner()).toBe(true);
    expect(sim.miners('ally')).toHaveLength(LANE.startMiners + 1);
    expect(sim.units.filter((u) => u.kind === MINER_KIND && u.side === 'enemy')).toHaveLength(0);
  });

  it('không thua vì hết giờ: chạy quá 6 phút mà thành ta còn thì trận vẫn tiếp tục', () => {
    const sim = mkSim(9, false);
    sim.castle.hp = sim.castle.maxHp = 1e12;
    sim.run(400_000);
    expect(sim.ended).toBe(false);
  });

  it('lệnh Phòng thủ giữ lính gần cổng nhà, Giữ vị trí đứng yên, Tấn công thì lính tiến lên', () => {
    const sim = mkSim(3, false);
    sim.gold = 5000;
    // Dọn quân địch mỗi nhịp để chỉ xem lính đi theo lệnh thế nào
    const step = (ms: number) => {
      let far = 0;
      for (let t = 0; t < ms; t += 100) {
        sim.run(100);
        for (const e of sim.enemies()) {
          e.hp = 0;
          e.alive = false;
        }
        far = Math.max(far, ...sim.troops().map((u) => u.x));
      }
      return far;
    };
    sim.setOrder('defend');
    for (let i = 0; i < 4; i++) {
      sim.summon(0);
      step(DEFENSE_SUMMON_COOLDOWN_MS + 100);
    }
    expect(step(6000)).toBeLessThanOrEqual(FIELD.gateX + LANE.defendRallyPx + 4 * 34 + 10);
    sim.setOrder('attack');
    step(4000);
    sim.setOrder('hold');
    const held = Math.max(...sim.troops().map((u) => u.x));
    expect(step(4000)).toBeLessThanOrEqual(held + 5);
    sim.setOrder('attack');
    expect(step(10000)).toBeGreaterThan(FIELD.gateX + LANE.defendZonePx);
  });

  it('bấm di chuyển thì tướng đi theo hướng bấm, kể cả khi đang Tướng theo quân', () => {
    const sim = mkSim(4);
    sim.setCommanderAuto(true);
    const c = sim.commander!;
    sim.run(1000);
    const x0 = c.x;
    sim.setCommanderMove(-1, 0);
    sim.run(1500);
    expect(c.x).toBeLessThan(x0 - 50);
    sim.setCommanderMove(0, 0);
  });
});
