import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig, type BattleEvent } from '../src/battle/BattleSim';
import type { HeroId } from '../src/config/heroes';

const HERO_IDS: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong'];

const duel = (me: HeroId, foe: HeroId, level = 120, foeLevel = level, seed = 3): BattleConfig => ({
  heroId: me,
  level,
  drop: { x: 300, y: 470 },
  enemyHero: { heroId: foe, level: foeLevel, x: 900, y: 470 },
  seed,
});

const byFoe = (sim: BattleSim) => (e: BattleEvent) => 'unit' in e && e.unit === sim.foeHero!.id;

describe('tướng địch', () => {
  it('có tướng địch là đối thủ duy nhất, không thêm đối thủ tập luyện', () => {
    const sim = new BattleSim(duel('kael', 'lubu'));
    expect(sim.enemies().length).toBe(1);
    expect(sim.foeHero).toBe(sim.enemies()[0]);
    expect(sim.heroIdOf(sim.foeHero!)).toBe('lubu');
    expect(sim.heroIdOf(sim.hero)).toBe('kael');
    expect(sim.foeHero!.facing).toBe(-1);
  });

  for (const id of HERO_IDS) {
    it(`${id} đấu chính nó: trận chạy hết, cùng seed cùng kết quả`, () => {
      const a = new BattleSim(duel(id, id));
      const b = new BattleSim(duel(id, id));
      a.run(90_000);
      b.run(90_000);
      expect(a.ended).toBe(true);
      expect(a.result).toEqual(b.result);
      expect(a.log.length).toBe(b.log.length);
      // tướng địch có ra đòn trúng tướng người chơi
      expect(a.log.some((e) => e.type === 'hit' && e.attacker === a.foeHero!.id && e.target === a.player.hero.id)).toBe(true);
    });
  }

  it('Lữ Bố địch tự tung chiêu', () => {
    const sim = new BattleSim(duel('kael', 'lubu'));
    sim.hero.hp = sim.hero.maxHp = 1e8;
    sim.run(60_000);
    const skills = sim.log.filter((e) => e.type === 'heroSkill' && byFoe(sim)(e));
    expect(skills.length).toBeGreaterThan(0);
    // chiêu của tướng địch không trừ năng lượng hay hồi chiêu của tướng người chơi
    expect(sim.player.hero.cooldowns.skill1).toBe(0);
  });

  it('Kael địch đánh đủ Long Huyết thì hóa rồng và tung tuyệt kỹ', () => {
    const sim = new BattleSim(duel('lubu', 'kael'));
    sim.hero.hp = sim.hero.maxHp = 1e8;
    sim.run(90_000);
    expect(sim.log.some((e) => e.type === 'transform' && byFoe(sim)(e) && e.on)).toBe(true);
    expect(sim.log.some((e) => e.type === 'action' && byFoe(sim)(e) && (e.action === 'ultimate' || e.action === 'dragonChase'))).toBe(true);
  });

  it('tướng địch cấp thấp chỉ dùng chiêu đã mở', () => {
    const sim = new BattleSim(duel('lubu', 'kael', 120, 10));
    sim.hero.hp = sim.hero.maxHp = 1e8;
    sim.hero.atk = 1;
    sim.run(60_000);
    expect(sim.log.some((e) => e.type === 'transform' && byFoe(sim)(e))).toBe(false);
    expect(sim.log.some((e) => e.type === 'action' && byFoe(sim)(e) && e.action === 'ultimate')).toBe(false);
  });

  it('Ngộ Không địch gọi phân thân cùng phe địch', () => {
    const sim = new BattleSim(duel('kael', 'wukong'));
    sim.hero.hp = sim.hero.maxHp = 1e8;
    sim.run(60_000);
    const clones = sim.units.filter((u) => u.ownerId === sim.foeHero!.id);
    expect(clones.length).toBeGreaterThan(0);
    expect(clones.every((c) => c.team === 'enemy')).toBe(true);
  });

  it('Diệp Phàm người chơi bị tướng địch hạ lần đầu thì đứng dậy', () => {
    const sim = new BattleSim(duel('diepham', 'lubu', 120));
    sim.hero.atk = 1;
    sim.hero.hp = 1;
    sim.run(60_000);
    expect(sim.log.some((e) => e.type === 'revive' && e.unit === sim.player.hero.id)).toBe(true);
  });

  it('Long Hóa của Kael người chơi không bị tướng Kael địch tắt hộ', () => {
    const sim = new BattleSim({ ...duel('kael', 'kael'), unlockAllSkills: true });
    sim.hero.hp = sim.hero.maxHp = 1e8;
    Object.assign(sim.hero, { blood: 100, wake: true });
    sim.run(3000);
    expect(sim.player.hero.dragon).toBe(true);
    // Long Huyết hai bên cũng tách riêng: Kael địch còn đang tích
    expect(sim.foeHero!.dragon).toBe(false);
    // năng lượng hai bên tách riêng
    sim.foeHero!.energy = 0;
    sim.player.hero.energy = 100;
    expect(sim.foeHero!.energy).toBe(0);
  });

  it('tướng địch gục mà lính còn thì chưa thắng', () => {
    const sim = new BattleSim({ ...duel('kael', 'lubu'), enemyTroops: [{ kind: 8, level: 30, x: 1000, y: 430 }] });
    sim.hero.hp = sim.hero.maxHp = 1e8;
    sim.hero.atk = 1e7;
    const troop = sim.enemies()[1];
    troop.hp = troop.maxHp = 1e15;
    let i = 0;
    while (sim.foeHero!.alive && i++ < 300) sim.run(100);
    expect(sim.foeHero!.alive).toBe(false);
    expect(troop.alive).toBe(true);
    expect(sim.ended).toBe(false);
    troop.hp = 1;
    sim.run(60_000);
    expect(sim.result?.outcome).toBe('victory');
  });
});

describe('nghe sự kiện', () => {
  it('trong lúc tướng địch ra đòn, sim.hero vẫn là tướng người chơi', () => {
    const sim = new BattleSim(duel('kael', 'lubu'));
    const me = sim.hero;
    let wrong = 0;
    sim.on(() => {
      if (sim.hero !== me || sim.heroId !== 'kael') wrong++;
    });
    sim.run(20_000);
    expect(wrong).toBe(0);
  });
});
