import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { pickTroopFrame, troopDef } from '../src/config/army';

function battle(heroId: 'kael' | 'wukong') {
  return new BattleSim({
    heroId,
    level: 1,
    seed: 5,
    drop: { x: 380, y: 450 },
    enemies: [{ name: 'Bia', look: 'shadow', hpMult: 100000, atkMult: 0, x: 470, y: 450 }],
  });
}

describe('quân đoàn triệu hồi (Kael & Ngộ Không)', () => {
  for (const id of ['kael', 'wukong'] as const) {
    const base = id === 'kael' ? 4 : 0;

    it(`${id} giới hạn 6 đơn vị, hồi 2 giây và đúng phe`, () => {
      const s = battle(id);
      expect(s.summon(4 - base)).toBe(false);
      for (let i = 0; i < 6; i++) {
        expect(s.summon(base + (i % 4))).toBe(true);
        expect(s.summon(base)).toBe(false);
        s.run(2100);
      }
      expect(s.summon(base)).toBe(false);
      s.abort();
      expect(s.summon(base)).toBe(false);
    });

    for (let k = base; k < base + 4; k++) {
      it(`đơn vị ${k} (${troopDef(k).name}) gây tác dụng đúng vai trò`, () => {
        const s = battle(id);
        const control = battle(id);
        s.hero.hp = control.hero.hp = Math.floor(s.hero.maxHp / 2);
        s.summon(k);
        s.run(3000);
        control.run(3000);
        if (k === 3) expect(s.hero.hp).toBeGreaterThan(control.hero.hp);
        else expect(s.enemies()[0].hp).toBeLessThan(control.enemies()[0].hp);
        if (k === 7) expect(s.weakened.size).toBe(1);
      });
    }
  }

  it('Linh Hầu hồi đúng đồng minh có tỉ lệ máu thấp nhất và phát sự kiện đúng vị trí đồng minh đó', () => {
    const s = battle('wukong');
    s.hero.hp = Math.floor(s.hero.maxHp * 0.85);
    expect(s.summon(0)).toBe(true); // Khiên Hầu
    s.run(2100);
    const shieldMonkey = s.troops[0];
    shieldMonkey.hp = Math.max(1, Math.floor(shieldMonkey.maxHp * 0.2));
    shieldMonkey.x = 420;
    shieldMonkey.y = 490;
    const beforeHp = shieldMonkey.hp;

    expect(s.summon(3)).toBe(true); // Linh Hầu
    s.run(1200);
    const evs = s.consumeTroopEvents().filter((e) => e.type === 'heal');
    expect(evs.length).toBeGreaterThan(0);
    expect(shieldMonkey.hp).toBeGreaterThan(beforeHp);
    expect(evs[0].x).toBeCloseTo(shieldMonkey.x, 0);
    expect(evs[0].y).toBeCloseTo(shieldMonkey.y, 0);
  });

  it('Khiên Hầu & Long Vệ đỡ 50% sát thương hộ tướng và phát sự kiện tan biến khi cạn máu', () => {
    const s = new BattleSim({
      heroId: 'kael',
      level: 1,
      seed: 9,
      drop: { x: 380, y: 450 },
      enemies: [{ name: 'Quái mạnh', look: 'shadowBoss', hpMult: 50, atkMult: 6, x: 440, y: 450 }],
    });
    expect(s.summon(4)).toBe(true); // Long Vệ
    s.troops[0].hp = 10;
    s.run(2000);
    const evs = s.consumeTroopEvents();
    expect(evs.some((e) => e.type === 'block')).toBe(true);
    expect(evs.some((e) => e.type === 'dissolve' && e.kind === 4)).toBe(true);
  });

  it('Hỏa Long phun lửa diện rộng trúng các mục tiêu trong bán kính 120px và bỏ qua mục tiêu ở xa', () => {
    const s = new BattleSim({
      heroId: 'kael',
      level: 1,
      seed: 3,
      drop: { x: 320, y: 450 },
      enemies: [
        { name: 'Gần 1', look: 'shadow', hpMult: 100, atkMult: 0, x: 470, y: 450 },
        { name: 'Gần 2', look: 'shadow', hpMult: 100, atkMult: 0, x: 530, y: 465 },
        { name: 'Rất xa', look: 'shadow', hpMult: 100, atkMult: 0, x: 920, y: 450 },
      ],
    });
    s.hero.atk = 0; // tách riêng sát thương của Hỏa Long
    expect(s.summon(6)).toBe(true);
    s.hero.atk = 120;
    // Khoá tướng không tự đánh bằng cách đẩy nextAttack ra xa
    s.hero.nextAttack = 99999;
    s.run(1200);
    const [e1, e2, eFar] = s.enemies();
    expect(e1.hp).toBeLessThan(e1.maxHp);
    expect(e2.hp).toBeLessThan(e2.maxHp);
    expect(eFar.hp).toBe(eFar.maxHp);
  });

  it('chọn khung 28 khung: 0..7 đứng, 8..15 chạy/bay, 16..27 hành động khớp mốc khung 22 tại thời điểm tác động', () => {
    const base = {
      id: 1,
      kind: 1,
      x: 300,
      y: 450,
      hp: 100,
      maxHp: 100,
      born: 0,
      next: 1000,
      impact: 0,
      actionStart: -1e9,
      actionEnd: 0,
      target: -1,
      aimX: 400,
      aimY: 450,
      moving: false,
      facing: 1 as const,
      hurtAt: -1e9,
      blockAt: -1e9,
    };
    const idleFrames = new Set(Array.from({ length: 8 }, (_, i) => pickTroopFrame(base, i * 112)));
    expect(idleFrames.size).toBe(8);
    expect([...idleFrames].every((f) => f >= 0 && f < 8)).toBe(true);

    const moveFrames = new Set(Array.from({ length: 8 }, (_, i) => pickTroopFrame({ ...base, moving: true }, i * 80)));
    expect(moveFrames.size).toBe(8);
    expect([...moveFrames].every((f) => f >= 8 && f < 16)).toBe(true);

    const act = { ...base, actionStart: 1000, impact: 1340, actionEnd: 1580 };
    expect(pickTroopFrame(act, 1000)).toBe(16);
    expect(pickTroopFrame(act, 1340)).toBe(22); // khung 6 của chuỗi 12 khung hành động (16 + 6)
    expect(pickTroopFrame(act, 1575)).toBe(27);
  });
});
