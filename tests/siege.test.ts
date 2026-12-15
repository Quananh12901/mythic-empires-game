import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { civTroops, TROOP_DEFS } from '../src/config/army';
import { FIELD } from '../src/config/defense';
import { SIEGE, SIEGE_FIELD, siegeFoeAi, siegeTroopCost, type SiegeFoeUnit } from '../src/config/siege';

const SHADOWS: SiegeFoeUnit[] = [{ shadow: 'grunt' }, { shadow: 'runner' }, { shadow: 'brute' }];
const MONKEYS = civTroops('hoaquason').map((d) => d.kind);

function siege(level = 1, extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({ stage: 1, castleLevel: 5, seed: 3, siege: { level, roster: SHADOWS }, ...extra });
}

/** Người chơi đơn giản: đủ 4 thợ mỏ, rồi mua lính, đủ 8 lính thì tấn công, còn 2 thì lui về thủ. */
function playSmart(sim: DefenseSim, limitMs = 600_000) {
  let i = 0;
  while (!sim.ended && sim.time < limitMs) {
    if (sim.miners('ally').length < 4) {
      if (sim.canHireMiner()) sim.hireMiner();
    } else if (sim.canSummon(MONKEYS[i % 3])) {
      sim.summon(MONKEYS[i % 3]);
      i++;
    }
    const n = sim.army('ally').length;
    if (n >= 8 && sim.order !== 'attack') sim.setOrder('attack');
    if (n <= 2 && sim.order === 'attack') sim.setOrder('defend');
    sim.run(100);
  }
  return sim.result;
}

describe('công thành: giá và cấu hình', () => {
  it('lính nào cũng mua được bằng vàng, giá chẵn 5', () => {
    for (const d of TROOP_DEFS) {
      const c = siegeTroopCost(d.kind);
      expect(c).toBeGreaterThan(0);
      expect(c % 5).toBe(0);
    }
    expect(siegeTroopCost(0)).toBe(80);
  });

  it('ô cấp cao thì AI địch có nhiều thợ mỏ hơn và đợi đông quân hơn mới đánh', () => {
    expect(siegeFoeAi(100).maxMiners).toBeGreaterThan(siegeFoeAi(1).maxMiners);
    expect(siegeFoeAi(100).attackAt).toBeGreaterThan(siegeFoeAi(1).attackAt);
  });
});

describe('công thành: trận', () => {
  it('sân dài, mỗi bên có thợ mỏ từ đầu, không có đợt quái', () => {
    const s = siege();
    expect(s.fieldW).toBe(SIEGE_FIELD.width);
    expect(s.miners('ally').length).toBe(SIEGE.startMiners);
    expect(s.miners('enemy').length).toBe(SIEGE.startMiners);
    expect(s.gold).toBe(SIEGE.startGold);
    expect(s.foeCastle?.hp).toBeGreaterThan(0);
    s.run(20_000);
    expect(s.wave).toBe(0);
  });

  it('thợ mỏ mang vàng về cổng', () => {
    const s = siege();
    s.run(30_000);
    expect(s.goldMined).toBeGreaterThan(0);
    expect(s.gold).toBeGreaterThan(SIEGE.startGold + SIEGE.passiveGoldPerSec * 30);
    expect(s.consumeEvents().some((e) => e.type === 'gold' && e.side === 'ally')).toBe(true);
  });

  it('mua lính trừ vàng, thiếu vàng thì không mua được', () => {
    const s = siege();
    const cost = siegeTroopCost(1);
    expect(s.summon(1)).toBe(true);
    expect(s.gold).toBeCloseTo(SIEGE.startGold - cost, 5);
    s.gold = cost - 1;
    s.run(SIEGE.summonCooldownMs);
    s.gold = cost - 1;
    expect(s.canSummon(1)).toBe(false);
    expect(s.summon(1)).toBe(false);
  });

  it('thuê thợ mỏ tốn vàng và có giới hạn', () => {
    const s = siege();
    s.gold = 10_000;
    while (s.hireMiner());
    expect(s.miners('ally').length).toBe(SIEGE.maxMiners);
    expect(s.gold).toBe(10_000 - (SIEGE.maxMiners - SIEGE.startMiners) * SIEGE.minerCost);
  });

  it('không có giới hạn thời gian: đứng yên thì trận kéo dài quá 90 giây và thua khi nhà chính bị phá', () => {
    const s = siege();
    s.run(600_000);
    expect(s.result?.outcome).toBe('defeat');
    expect(s.result!.time).toBeGreaterThan(90_000);
    expect(s.result!.castleHp).toBe(0);
    expect(s.result!.foeCastleHp).toBeGreaterThan(0);
  });

  it('đào vàng, mua quân và tấn công thì phá được nhà chính địch', () => {
    const r = playSmart(siege());
    expect(r?.outcome).toBe('victory');
    expect(r!.foeCastleHp).toBe(0);
    expect(r!.castleHp).toBeGreaterThan(0);
    expect(r!.goldMined).toBeGreaterThan(0);
  });

  it('cùng hạt giống và cùng cách chơi cho cùng kết quả', () => {
    expect(playSmart(siege(10))).toEqual(playSmart(siege(10)));
  });

  it('Phòng thủ giữ lính gần cổng, Tấn công đưa lính về phía nhà chính địch', () => {
    const s = siege();
    s.gold = 10_000;
    for (let i = 0; i < 3; i++) {
      s.summon(1);
      s.run(SIEGE.summonCooldownMs);
    }
    s.run(6_000);
    const nearGate = Math.max(...s.army('ally').map((u) => u.x));
    expect(nearGate).toBeLessThan(FIELD.gateX + SIEGE.defendRallyPx + 40);
    s.setOrder('attack');
    s.run(6_000);
    const advanced = Math.min(...s.army('ally').map((u) => u.x));
    expect(advanced).toBeGreaterThan(nearGate + 300);
  });

  it('Giữ vị trí: lính dừng ở hàng đầu lúc ra lệnh', () => {
    const s = siege();
    s.gold = 10_000;
    s.summon(1);
    s.setOrder('attack');
    s.run(5_000);
    s.setOrder('hold');
    const line = s.holdX;
    s.run(5_000);
    const u = s.army('ally')[0];
    expect(Math.abs(u.x - line)).toBeLessThan(40);
  });

  it('tướng thống lĩnh đi theo phím bấm, thả tay thì đứng lại', () => {
    const s = siege(1, { commander: { heroId: 'kael', level: 10 } });
    const c = s.commander!;
    const x0 = c.x;
    s.setCommanderMove(1, 0);
    s.run(2_000);
    expect(c.x).toBeGreaterThan(x0 + 100);
    s.setCommanderMove(0, 0);
    const x1 = c.x;
    s.run(2_000);
    expect(Math.abs(c.x - x1)).toBeLessThan(10);
    s.setCommanderMove(-1, 0);
    s.run(1_000);
    expect(c.x).toBeLessThan(x1);
  });

  it('tướng đứng sát nhà chính địch thì đánh vào nhà chính', () => {
    const s = siege(1, { commander: { heroId: 'kael', level: 30 } });
    const c = s.commander!;
    // dọn sạch quân địch để tướng không bị cản
    for (const u of s.units) if (u.side === 'enemy') u.alive = false;
    c.x = s.fieldW - FIELD.gateX - 40;
    s.setCommanderMove(0, 0);
    const before = s.foeCastle!.hp;
    s.run(4_000);
    expect(s.foeCastle!.hp).toBeLessThan(before);
  });

  it('màn bảo vệ thành không có nhà chính địch và giữ sân cũ', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1 });
    expect(s.siege).toBeNull();
    expect(s.foeCastle).toBeNull();
    expect(s.fieldW).toBe(FIELD.width);
    expect(s.canHireMiner()).toBe(false);
  });
});
