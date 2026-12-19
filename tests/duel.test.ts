import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { heroStats, type HeroId } from '../src/config/heroes';

const IDS: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong', 'megumi'];
const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

const duel = (me: HeroId, foe: HeroId, level = 100, foeLevel = level, shikigami: Partial<typeof ALL> = ALL) =>
  new BattleSim({ heroId: me, level, drop: { x: 320, y: 470 }, duel: true, autoSkill: true, shikigami, enemyHero: { heroId: foe, level: foeLevel, x: 860, y: 470 }, seed: 5 });

describe('Đối luyện', () => {
  it('đối thủ giữ đúng chỉ số của tướng, không được tăng sức', () => {
    const s = duel('kael', 'lubu', 100, 80);
    const st = heroStats('lubu', 80);
    expect(s.foeHero!.maxHp).toBe(st.hp);
    expect(s.foeHero!.atk).toBeCloseTo(st.atk, 1);
    expect(s.enemies().length).toBe(1);
  });

  // Mỗi tướng một kiểm thử riêng: gộp cả 49 cặp thì dễ quá 5 giây khi máy bận.
  it.each(IDS)('%s gặp mọi tướng đều đánh tới khi có kết quả, hai bên cùng gây sát thương', (a) => {
      for (const b of IDS) {
        const s = duel(a, b);
        s.run(181_000);
        expect(s.ended, `${a} - ${b}`).toBe(true);
        const ids = (hero: number) => new Set(s.units.filter((u) => u.id === hero || u.ownerId === hero).map((u) => u.id));
        for (const side of [ids(s.player.hero.id), ids(s.foeHero!.id)])
          expect(s.log.some((e) => e.type === 'hit' && side.has(e.attacker)), `${a} - ${b}`).toBe(true);
      }
  });

  it('Megumi phía đối thủ chỉ dùng thức thần người chơi đã thu phục, và biết Trấn Bóng', () => {
    const only = duel('kael', 'megumi', 100, 100, { divineDogs: true });
    only.run(40_000);
    expect(new Set(only.units.filter((u) => u.shiki).map((u) => u.shiki))).toEqual(new Set(['divineDogs']));

    const s = duel('kael', 'megumi');
    s.player.hero.hp = s.player.hero.maxHp = 1e8;
    s.foeHero!.hp = s.foeHero!.maxHp = 1e8;
    s.run(60_000);
    expect(s.log.some((e) => e.type === 'action' && e.unit === s.foeHero!.id && e.action === 'megumiChannel')).toBe(true);
  });
});
