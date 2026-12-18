import { describe, expect, it } from 'vitest';
import { DefenseSim, SHIKI_KIND, type DefenseEvent } from '../src/battle/DefenseSim';
import { laneFoeOfSiege, type LaneFoeUnit } from '../src/config/lane';
import { MEGUMI_SKILLS } from '../src/config/megumi';

const SHADOWS: LaneFoeUnit[] = [{ shadow: 'grunt' }, { shadow: 'runner' }, { shadow: 'brute' }];

function defense(extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'megumi', level: 60 }, ...extra });
}

function lane(extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({
    stage: 1,
    castleLevel: 10,
    seed: 3,
    commander: { heroId: 'megumi', level: 60 },
    lane: { level: 5, roster: SHADOWS },
    ...extra,
  });
}

/** Chạy đến khi có quái gần tướng. */
function runUntilFoes(s: DefenseSim, limit = 60_000) {
  while (!s.ended && s.time < limit && s.enemies().length === 0) s.run(100);
}

describe('Megumi ở Bảo vệ thành: thức thần đứng trên sân', () => {
  it('phím Q gọi Chó Ngọc ra sân, là quân phe mình nhưng không tính vào lính', () => {
    const s = defense();
    expect(s.canSkill2().ok).toBe(false); // chưa có thức thần thì chưa ra lệnh được
    expect(s.requestSkill1()).toBe(true);
    s.run(MEGUMI_SKILLS.summon.duration + 100);
    const shikis = s.shikiUnits();
    expect(shikis).toHaveLength(1);
    const dog = shikis[0];
    expect(dog.kind).toBe(SHIKI_KIND);
    expect(dog.shiki?.id).toBe('divineDogs');
    expect(dog.side).toBe('ally');
    expect(s.troops()).toHaveLength(0);
    expect(s.army('ally')).not.toContain(dog);
    expect(s.consumeEvents().some((e) => e.type === 'shiki' && e.on)).toBe(true);
    expect(s.shikiPanel()?.find((p) => p.id === 'divineDogs')?.status).toBe('active');
    expect(s.canSkill2().ok).toBe(true);
  });

  it('thức thần tự đánh quái', () => {
    const s = defense();
    s.setAutoSkill(true);
    runUntilFoes(s);
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 40_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    const shikiHits = evs.filter((e) => e.type === 'hit' && e.kind === SHIKI_KIND);
    expect(shikiHits.length).toBeGreaterThan(5);
  });

  it('đổi tướng khác thì thức thần về bóng', () => {
    const s = new DefenseSim({
      stage: 3,
      castleLevel: 10,
      seed: 4,
      commander: { heroId: 'megumi', level: 60 },
      allies: [{ heroId: 'kael', level: 60 }],
    });
    s.requestSkill1();
    s.run(1000);
    expect(s.shikiUnits().length).toBe(1);
    s.selectHero('kael');
    s.run(100);
    expect(s.shikiUnits().length).toBe(0);
  });

  it('bấm nút thức thần để gọi đúng con đó, bấm lại để thu về', () => {
    const s = defense({ shikigami: { divineDogs: true, nue: true } });
    expect(s.requestShiki('nue')).toBe(true);
    s.run(1000);
    expect(s.shikiUnits().map((u) => u.shiki?.id)).toEqual(['nue']);
    expect(s.requestShiki('nue')).toBe(true);
    s.run(500);
    expect(s.shikiUnits()).toHaveLength(0);
  });
});

describe('Megumi ở Công thành', () => {
  it('thức thần ra sân và đánh quân địch trên đường', () => {
    const s = lane();
    s.setAutoSkill(true);
    s.setOrder('attack');
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 90_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    expect(evs.some((e) => e.type === 'shiki' && e.on)).toBe(true);
    expect(evs.filter((e) => e.type === 'hit' && e.kind === SHIKI_KIND).length).toBeGreaterThan(0);
  });

  it('ở Công thành có tướng trấn thủ, gọi được thức thần ngay từ đầu', () => {
    const s = new DefenseSim({
      mode: 'defense',
      stage: 1,
      castleLevel: 15,
      seed: 5,
      commander: { heroId: 'megumi', level: 60 },
      lane: laneFoeOfSiege(40, 2, null),
    });
    expect(s.requestSkill1()).toBe(true);
    s.run(1000);
    expect(s.shikiUnits()).toHaveLength(1);
  });
});
