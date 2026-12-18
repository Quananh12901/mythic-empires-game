import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import type { TeamMemberSpec } from '../src/config/teamSynergy';

const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

function arena(allies: TeamMemberSpec[], level = 100) {
  return new BattleSim({ heroId: 'lubu', level, enemyLevel: 100, allies, shikigami: ALL, drop: { x: 320, y: 470 }, seed: 33, timeLimit: 120_000 } as ConstructorParameters<typeof BattleSim>[0]);
}

function defense(allies: TeamMemberSpec[]) {
  return new DefenseSim({ mode: 'endless', stage: 1, castleLevel: 25, commander: { heroId: 'lubu', level: 100 }, allies, shikigami: ALL, seed: 3 } as ConstructorParameters<typeof DefenseSim>[0]);
}

describe('Megumi làm Phó tướng', () => {
  it('Đấu trường: gọi thức thần ra sân, thức thần là phe ta và tự đánh', () => {
    const s = arena([{ heroId: 'megumi', level: 100 }]);
    const seen = new Set<string>();
    for (let i = 0; i < 300 && !s.ended; i++) {
      s.run(100);
      for (const u of s.units) if (u.alive && u.shiki) seen.add(u.shiki);
    }
    expect(seen.size).toBeGreaterThanOrEqual(1);
    const ids = new Set(s.units.filter((u) => u.shiki).map((u) => u.id));
    expect(s.units.filter((u) => u.shiki).every((u) => u.team === 'hero' && u.ownerId !== s.hero.id)).toBe(true);
    expect(s.log.some((e) => e.type === 'hit' && ids.has(e.attacker))).toBe(true);
  });

  it('Bảo vệ thành: gọi thức thần, đủ cấp thì gọi cả Mahoraga, không vượt số ô', () => {
    const s = defense([{ heroId: 'megumi', level: 100 }]);
    const seen = new Set<string>();
    let most = 0;
    for (let i = 0; i < 400 && !s.ended; i++) {
      s.run(100);
      const live = s.shikiUnits();
      most = Math.max(most, live.length);
      for (const u of live) seen.add(u.shiki!.id);
    }
    expect(seen.has('mahoraga')).toBe(true);
    expect(most).toBe(3);
  });

  it('đổi vai thì thức thần ở lại sân và giữ tỉ lệ máu', () => {
    const s = defense([{ heroId: 'megumi', level: 100 }]);
    for (let i = 0; i < 400 && !s.shikiUnits().length; i++) s.run(100);
    const u = s.shikiUnits()[0];
    const [hp, max] = [u.hp, u.maxHp];
    expect(s.selectHero('megumi')).toBe(true);
    expect(u.alive).toBe(true);
    expect(u.maxHp).toBeGreaterThan(max);
    expect(u.hp / u.maxHp).toBeCloseTo(hp / max, 2);
    expect(s.selectHero('lubu')).toBe(true);
    expect(u.alive).toBe(true);
    expect(Math.abs(u.maxHp - max)).toBeLessThanOrEqual(2);
  });

  it('Đấu trường: đổi sang tướng thứ ba không đụng tới thức thần', () => {
    const s = arena([{ heroId: 'megumi', level: 100 }, { heroId: 'kael', level: 50 }]);
    for (let i = 0; i < 200 && !s.units.some((u) => u.alive && u.shiki); i++) s.run(100);
    const u = s.units.find((x) => x.alive && x.shiki)!;
    expect(s.selectHero('kael')).toBe(true);
    expect(u.alive).toBe(true);
    expect(s.selectHero('megumi')).toBe(true);
    expect(u.ownerId).toBe(s.hero.id);
    expect(s.shikiPanel()!.find((p) => p.id === u.shiki)!.status).toBe('active');
  });
});

describe('Kael làm Phó tướng', () => {
  it('cấp 100 thì hóa rồng và dùng chiêu rồng ở cả hai loại trận', () => {
    for (const s of [arena([{ heroId: 'kael', level: 100 }]), defense([{ heroId: 'kael', level: 100 }])]) {
      const used = new Set<string>();
      let turned = false;
      for (let i = 0; i < 600 && !s.ended && used.size < 2; i++) {
        s.run(100);
        for (const ev of s.consumeAllyEvents()) {
          if (ev.type === 'transform') turned = true;
          if (ev.type === 'assist' && ev.skillId) used.add(ev.skillId);
        }
      }
      expect(turned).toBe(true);
      expect(s.allyHeroes[0].dragon).toBe(true);
      expect([...used].every((k) => k === 'cuonglong' || k === 'longthan')).toBe(true);
      expect(used.size).toBeGreaterThanOrEqual(1);
    }
  });

  it('dưới cấp 100 thì giữ dạng người', () => {
    const s = arena([{ heroId: 'kael', level: 99 }]);
    s.run(6000);
    expect(s.allyHeroes[0].dragon).toBeFalsy();
  });

  it('đang là rồng thì đổi vai vẫn là rồng', () => {
    const s = defense([{ heroId: 'kael', level: 100 }]);
    for (let i = 0; i < 400 && !s.allyHeroes[0].dragon; i++) s.run(100);
    expect(s.selectHero('kael')).toBe(true);
    expect(s.cmdState!.dragon).toBe(true);
    expect(s.selectHero('lubu')).toBe(true);
    expect(s.allyHeroes[0].dragon).toBe(true);
  });
});
