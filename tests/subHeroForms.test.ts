import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { SKILL_TUNING } from '../src/config/heroes';
import type { TeamMemberSpec } from '../src/config/teamSynergy';

const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

function arena(allies: TeamMemberSpec[], level = 100) {
  return new BattleSim({ heroId: 'lubu', level, enemyLevel: 100, allies, shikigami: ALL, drop: { x: 320, y: 470 }, seed: 33, timeLimit: 120_000 } as ConstructorParameters<typeof BattleSim>[0]);
}

function defense(allies: TeamMemberSpec[]) {
  return new DefenseSim({ stage: 30, castleLevel: 25, commander: { heroId: 'lubu', level: 100 }, allies, shikigami: ALL, seed: 3 } as ConstructorParameters<typeof DefenseSim>[0]);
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
    expect(Math.abs(u.maxHp - max)).toBeLessThanOrEqual(2);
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
  it('cấp 100: đánh đủ Long Huyết thì hóa rồng rồi là rồng mãi, chỉ dùng chiêu của rồng, ở cả hai loại trận', () => {
    for (const s of [arena([{ heroId: 'kael', level: 100 }]), defense([{ heroId: 'kael', level: 100 }])]) {
      const used: string[] = [];
      for (let i = 0; i < 900 && !s.ended; i++) {
        // Địch trâu để trận đủ dài.
        for (const e of s.enemies()) e.hp = e.maxHp;
        s.allyHeroes[0].hp = s.allyHeroes[0].maxHp;
        s.run(100);
        for (const ev of s.consumeAllyEvents()) if (ev.type === 'assist' && ev.skillId) used.push(ev.skillId);
      }
      const on = used.indexOf('longhoa');
      expect(on).toBeGreaterThanOrEqual(0);
      expect(used.slice(0, on).every((k) => !['cuonglong', 'longthan'].includes(k))).toBe(true);
      expect(new Set(used.slice(on + 1))).toEqual(new Set(['cuonglong', 'longthan']));
      expect(s.allyHeroes[0].dragon).toBe(true);
    }
  });

  it('Đấu trường: chỉ còn một địch và Pháp Tướng Quyền đủ sức hạ nó thì mới tung, xong là về hình người', () => {
    const s = arena([{ heroId: 'kael', level: 100 }]);
    const sub = s.allyHeroes[0];
    s.hero.atk = 0;
    const used: string[] = [];
    const weak = sub.atk * (1 + SKILL_TUNING.longhoa.dmg) * 5.5;
    for (let i = 0; i < 6000 && !used.includes('phaptuongquyen'); i++) {
      const [last, ...rest] = s.enemies().filter((e) => e.alive);
      last.def = 0;
      last.hp = sub.dragon && !rest.length ? weak : last.maxHp;
      // Hóa rồng xong mới cho những kẻ khác gục, để biết chúng còn đứng thì Kael chưa tung.
      if (!sub.dragon) for (const e of rest) e.hp = e.maxHp;
      sub.hp = sub.maxHp;
      s.hero.hp = s.hero.maxHp;
      s.run(10);
      for (const ev of s.consumeAllyEvents()) if (ev.type === 'assist' && ev.skillId) {
        used.push(ev.skillId);
        if (ev.skillId === 'phaptuongquyen') expect(s.enemies().filter((e) => e.alive)).toHaveLength(1);
      }
    }
    expect(used.at(-1)).toBe('phaptuongquyen');
    for (const e of s.enemies()) if (e.alive) e.hp = e.maxHp = 1e9;
    s.run(4000);
    expect(sub.dragon).toBe(false);
    expect(sub.blood ?? 0).toBeLessThan(60);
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

describe('Công tắc tự chiêu', () => {
  const sims = () => [arena([{ heroId: 'kael', level: 100 }]), defense([{ heroId: 'kael', level: 100 }])];
  /** Chạy một phút, đếm chiêu của tướng dẫn đầu và của Phó tướng. */
  const count = (s: ReturnType<typeof arena> | ReturnType<typeof defense>) => {
    let sub = 0, lead = 0, basic = 0;
    for (let i = 0; i < 600 && !s.ended; i++) {
      s.run(100);
      for (const ev of s.consumeAllyEvents()) {
        if (ev.type === 'assist') sub++;
        else if (ev.type === 'hit' && !ev.isAssist) basic++;
      }
      if (s instanceof DefenseSim ? s.cmdState?.cast : /Skill\d/.test(s.hero.action?.kind ?? '')) lead++;
    }
    return { sub, lead, basic };
  };

  it('tắt cả hai thì không tướng nào tự tung chiêu, Phó tướng vẫn đánh thường', () => {
    for (const s of sims()) {
      s.setAutoSkill(false);
      s.setAutoSub(false);
      const n = count(s);
      expect(n.sub).toBe(0);
      expect(n.lead).toBe(0);
      expect(n.basic).toBeGreaterThan(0);
    }
  });

  it('bật lại thì cả hai tự tung chiêu', () => {
    for (const s of sims()) {
      s.setAutoSkill(true);
      expect(count(s).sub).toBeGreaterThan(0);
    }
    // Phó tướng cấp 100 hạ hết quái trước khi tới cổng, nên tướng dẫn đầu thử riêng.
    for (const s of [arena([]), defense([])]) {
      s.setAutoSkill(true);
      expect(count(s).lead).toBeGreaterThan(0);
    }
  });
});
