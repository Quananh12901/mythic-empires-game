import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { civTroops, TROOP_DEFS } from '../src/config/army';
import { FIELD } from '../src/config/defense';
import { LANE, LANE_FIELD, laneFoeAi, laneFoeOfSiege, laneTroopCost, type LaneFoeUnit } from '../src/config/lane';
import { hitFoeCastle } from '../src/battle/defense/combat';
import type { DefenseUnit } from '../src/battle/defense/types';

const SHADOWS: LaneFoeUnit[] = [{ shadow: 'grunt' }, { shadow: 'runner' }, { shadow: 'brute' }];
const MONKEYS = civTroops('hoaquason').map((d) => d.kind);

function lane(level = 1, extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({ stage: 1, castleLevel: 5, seed: 3, lane: { level, roster: SHADOWS }, ...extra });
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
      const c = laneTroopCost(d.kind);
      expect(c).toBeGreaterThan(0);
      expect(c % 5).toBe(0);
    }
    expect(laneTroopCost(0)).toBe(80);
  });

  it('ô cấp cao thì AI địch có nhiều thợ mỏ hơn và đợi đông quân hơn mới đánh', () => {
    expect(laneFoeAi(100).maxMiners).toBeGreaterThan(laneFoeAi(1).maxMiners);
    expect(laneFoeAi(100).attackAt).toBeGreaterThan(laneFoeAi(1).attackAt);
  });
});

describe('công thành: trận', () => {
  it('lệnh Phòng thủ gọi được Phó tướng đang đánh xa về gần cổng', () => {
    const s = lane(1, { commander: { heroId: 'megumi', level: 60 }, allies: [{ heroId: 'lubu', level: 60 }, { heroId: 'kael', level: 60 }] });
    const limit = FIELD.gateX + LANE.defendZonePx + 260;
    s.setOrder('attack');
    s.run(12_000);
    expect(Math.max(...s.allyHeroes.map((a) => a.x))).toBeGreaterThan(limit);
    s.setOrder('defend');
    s.run(15_000);
    expect(s.ended).toBe(false);
    for (const a of s.allyHeroes) if (a.alive) expect(a.x).toBeLessThan(limit);
  });

  it('sân dài, mỗi bên có thợ mỏ từ đầu, không có đợt quái', () => {
    const s = lane();
    expect(s.fieldWidth).toBe(LANE_FIELD.width);
    expect(s.miners('ally').length).toBe(LANE.startMiners);
    expect(s.miners('enemy').length).toBe(LANE.startMiners);
    expect(s.gold).toBe(LANE.startGold);
    expect(s.foeCastle?.hp).toBeGreaterThan(0);
    s.run(20_000);
    expect(s.wave).toBe(0);
  });

  it('thợ mỏ mang vàng về cổng', () => {
    const s = lane();
    s.run(30_000);
    expect(s.goldMined).toBeGreaterThan(0);
    expect(s.gold).toBeGreaterThan(LANE.startGold + LANE.passiveGoldPerSec * 30);
    expect(s.consumeEvents().some((e) => e.type === 'gold' && e.side === 'ally')).toBe(true);
  });

  it('mua lính trừ vàng, thiếu vàng thì không mua được', () => {
    const s = lane();
    const cost = laneTroopCost(1);
    expect(s.summon(1)).toBe(true);
    expect(s.gold).toBeCloseTo(LANE.startGold - cost, 5);
    s.gold = cost - 1;
    s.run(LANE.summonCooldownMs);
    s.gold = cost - 1;
    expect(s.canSummon(1)).toBe(false);
    expect(s.summon(1)).toBe(false);
  });

  it('thuê thợ mỏ tốn vàng và có giới hạn', () => {
    const s = lane();
    s.gold = 10_000;
    while (s.hireMiner());
    expect(s.miners('ally').length).toBe(LANE.maxMiners);
    expect(s.gold).toBe(10_000 - (LANE.maxMiners - LANE.startMiners) * LANE.minerCost);
  });

  it('không có giới hạn thời gian: đứng yên thì trận kéo dài quá 90 giây và thua khi nhà chính bị phá', () => {
    const s = lane();
    s.run(600_000);
    expect(s.result?.outcome).toBe('defeat');
    expect(s.result!.time).toBeGreaterThan(90_000);
    expect(s.result!.castleHp).toBe(0);
    expect(s.result!.foeCastleHp).toBeGreaterThan(0);
  });

  it('đào vàng, mua quân và tấn công thì phá được nhà chính địch', () => {
    const r = playSmart(lane());
    expect(r?.outcome).toBe('victory');
    expect(r!.foeCastleHp).toBe(0);
    expect(r!.castleHp).toBeGreaterThan(0);
    expect(r!.goldMined).toBeGreaterThan(0);
  });

  it('cùng hạt giống và cùng cách chơi cho cùng kết quả', () => {
    expect(playSmart(lane(10))).toEqual(playSmart(lane(10)));
  });

  it('Phòng thủ giữ lính gần cổng, Tấn công đưa lính về phía nhà chính địch', () => {
    const s = lane();
    s.gold = 10_000;
    for (let i = 0; i < 3; i++) {
      s.summon(1);
      s.run(LANE.summonCooldownMs);
    }
    s.run(6_000);
    const nearGate = Math.max(...s.army('ally').map((u) => u.x));
    expect(nearGate).toBeLessThan(FIELD.gateX + LANE.defendRallyPx + 40);
    s.setOrder('attack');
    s.run(6_000);
    const advanced = Math.min(...s.army('ally').map((u) => u.x));
    expect(advanced).toBeGreaterThan(nearGate + 300);
  });

  it('Giữ vị trí: lính dừng ở hàng đầu lúc ra lệnh', () => {
    const s = lane();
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
    const s = lane(1, { commander: { heroId: 'kael', level: 10 } });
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
    const s = lane(1, { commander: { heroId: 'kael', level: 30 } });
    const c = s.commander!;
    // dọn sạch quân địch để tướng không bị cản
    for (const u of s.units) if (u.side === 'enemy') u.alive = false;
    c.x = s.fieldWidth - FIELD.gateX - 40;
    s.setCommanderMove(0, 0);
    const before = s.foeCastle!.hp;
    s.run(4_000);
    expect(s.foeCastle!.hp).toBeLessThan(before);
  });

  it('màn bảo vệ thành không có nhà chính địch và giữ sân cũ', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1 });
    expect(s.lane).toBeNull();
    expect(s.foeCastle).toBeNull();
    expect(s.fieldWidth).toBe(FIELD.width);
    expect(s.canHireMiner()).toBe(false);
  });
});

describe('Công Thành Chiến dùng trận đường thẳng', () => {
  it('pháo đài Hắc Ám dùng quái Bóng, càng về sau càng nhiều loại', () => {
    const a = laneFoeOfSiege(55, 1, null);
    const b = laneFoeOfSiege(100, 15, null);
    expect(a.level).toBe(55);
    expect(a.roster.every((u) => 'shadow' in u)).toBe(true);
    expect(b.roster.length).toBeGreaterThan(a.roster.length);
  });

  it('mặt trận văn minh dùng lính của nền đó và chạy được tới khi một nhà chính sập', () => {
    const foe = laneFoeOfSiege(70, 9, 'tamquoc');
    const kinds = new Set(civTroops('tamquoc').map((d) => d.kind));
    expect(foe.roster.length).toBe(4);
    expect(foe.roster.every((u) => 'troop' in u && kinds.has(u.troop))).toBe(true);
    const sim = new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 15, troopLevels: Array(20).fill(25), lane: foe, seed: 3 });
    expect(sim.foeCastle).not.toBeNull();
    sim.run(30_000);
    expect(sim.army('enemy').length + sim.miners('enemy').length).toBeGreaterThan(0);
  });
});

describe('Trụ Hộ Thành của phe địch trong Công Thành Chiến', () => {
  const mk = () =>
    new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 15, troopLevels: Array(20).fill(25), lane: laneFoeOfSiege(60, 2, null), seed: 7 });

  it('có trụ giữa đường, bắn tên vào quân ta trong tầm', () => {
    const sim = mk();
    const b = sim.bastion!;
    expect(b.alive).toBe(true);
    expect(b.x).toBe(sim.fieldWidth - LANE.towerFromEdge);
    sim.gold = 9999;
    sim.summon(0);
    const u = sim.troops()[0];
    u.x = b.x - 200;
    const hp = u.hp;
    sim.run(3000);
    expect(u.hp).toBeLessThan(hp);
  });

  it('trụ còn đứng thì nhà chính địch nhận ít sát thương hơn; lính Tấn công đánh trụ trước', () => {
    const shielded = mk();
    const open = mk();
    open.bastion!.alive = false;
    for (const s of [shielded, open]) {
      s.foeCastle!.hp = s.foeCastle!.maxHp;
      hitFoeCastle(s, s.commander ?? ({ id: 0 } as DefenseUnit), 1000);
    }
    const lostShielded = shielded.foeCastle!.maxHp - shielded.foeCastle!.hp;
    const lostOpen = open.foeCastle!.maxHp - open.foeCastle!.hp;
    expect(lostShielded).toBeLessThan(lostOpen * 0.5);

    const sim = mk();
    sim.gold = 99_999;
    sim.setOrder('attack');
    const towerHp = sim.bastion!.hp;
    for (let t = 0; t < 60_000 && !sim.ended; t += 500) {
      for (let k = 0; k < 4; k++) sim.summon(0);
      sim.run(500);
    }
    expect(sim.bastion!.hp).toBeLessThan(towerHp);
  });
});

describe('công thành: tướng đánh Trụ Hộ Thành', () => {
  const MID = (FIELD.laneTop + FIELD.laneBottom) / 2;
  function withHero(heroId: 'kael' | 'lubu' | 'diepham') {
    const s = new DefenseSim({
      stage: 1,
      castleLevel: 5,
      seed: 3,
      commander: { heroId, level: 60, unlockAllSkills: true },
      lane: { level: 120, roster: SHADOWS, tower: true },
    });
    s.setCommanderAuto(false);
    return s;
  }

  it('tướng đứng sát mép trụ (chưa tới tâm trụ) vẫn đánh trụ', () => {
    const s = withHero('kael');
    const c = s.commander!;
    const b = s.bastion!;
    c.x = b.x - LANE.towerHalfWidth - 10;
    c.y = MID;
    s.setCommanderMove(1, 0);
    s.setCommanderMove(0, 0);
    const hp0 = b.hp;
    s.run(4000);
    expect(b.hp).toBeLessThan(hp0);
  });

  it('chạm vào trụ từ xa thì tướng tự đi tới đánh trụ', () => {
    const s = withHero('kael');
    const c = s.commander!;
    const b = s.bastion!;
    c.x = b.x - 700;
    c.y = MID;
    s.commandFocusTarget(-10);
    const hp0 = b.hp;
    s.run(9000);
    expect(b.hp).toBeLessThan(hp0);
  });

  it('kỹ năng tướng 3 chiêu trúng cả trụ', () => {
    for (const heroId of ['lubu', 'diepham'] as const) {
      const s = withHero(heroId);
      const c = s.commander!;
      const b = s.bastion!;
      c.x = b.x - LANE.towerHalfWidth - 10;
      c.y = MID;
      // tách sát thương kỹ năng khỏi đòn thường: chỉ đếm đòn trúng trụ trong lúc tướng đang thi triển
      let skillHits = 0;
      for (let i = 0; i < 40; i++) {
        s.requestSkill1();
        s.run(100);
        for (const ev of s.consumeEvents()) if (ev.type === 'enemyStructure' && s.cmdState?.cast) skillHits++;
      }
      expect(skillHits, heroId).toBeGreaterThan(0);
    }
  });
});
